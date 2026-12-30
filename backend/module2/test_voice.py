"""Tests for the soil test voice answers (module2/voice.py and Module2VoiceFillView).

Groq is never called: transcription and extraction are replaced with fakes.
No database is used (SimpleTestCase, an unsaved user).
"""

from unittest import mock

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APIRequestFactory, force_authenticate

from users.models import User

from .views import Module2VoiceFillView
from .voice import REQUIRED_FIELDS, VoiceFillError, clean_answers, fill_from_speech


class CleanAnswersTests(SimpleTestCase):
    def test_keeps_valid_values(self):
        raw = {
            "crop": "wheat",
            "growth_stage": "flowering",
            "soil_type": "loamy",
            "last_fertilizer_type": "Urea",
            "days_since_fertilizer": "15_30_days",
            "irrigation_source": "tube_well",
            "irrigation_adequacy": "insufficient",
            "symptoms": ["yellowing_older_leaves"],
            "ph_value": 7.2,
            "soil_moisture_pct": "35",
            "light_intensity_lux": 40000,
        }
        answers = clean_answers(raw)
        self.assertEqual(answers["crop"], "wheat")
        self.assertEqual(answers["symptoms"], ["yellowing_older_leaves"])
        self.assertEqual(answers["soil_moisture_pct"], 35.0)
        self.assertEqual(set(answers), set(REQUIRED_FIELDS))

    def test_drops_values_outside_the_form(self):
        answers = clean_answers(
            {
                "crop": "banana",
                "soil_type": "Loamy",
                "irrigation_source": ["canal"],
                "symptoms": ["leaf_spots", 3, "weak_stems"],
                "ph_value": 15,
                "soil_moisture_pct": -1,
                "light_intensity_lux": True,
                "farm_id": "x",
            }
        )
        self.assertEqual(answers, {"symptoms": ["weak_stems"]})

    def test_no_fertilizer_means_days_not_applicable(self):
        answers = clean_answers({"last_fertilizer_type": "No_Fertilizer", "days_since_fertilizer": "lt_15_days"})
        self.assertEqual(answers["days_since_fertilizer"], "not_applicable")

    def test_not_applicable_days_dropped_when_fertilizer_used(self):
        answers = clean_answers({"last_fertilizer_type": "DAP", "days_since_fertilizer": "not_applicable"})
        self.assertNotIn("days_since_fertilizer", answers)

    def test_named_problem_wins_over_none_visible(self):
        answers = clean_answers({"symptoms": ["none_visible", "stunted_growth"]})
        self.assertEqual(answers["symptoms"], ["stunted_growth"])

    def test_not_a_dict_reply_is_ignored_upstream(self):
        with mock.patch("module2.voice.transcribe", return_value="text"), mock.patch(
            "module2.voice.extract", return_value={}
        ):
            result = fill_from_speech(SimpleUploadedFile("a.webm", b"x"))
        self.assertEqual(result["answers"], {})
        self.assertEqual(result["missing"], list(REQUIRED_FIELDS))

    def test_missing_lists_only_the_asked_fields_but_keeps_other_answers(self):
        with mock.patch("module2.voice.transcribe", return_value="text"), mock.patch(
            "module2.voice.extract", return_value={"crop": "wheat", "soil_type": "sandy"}
        ) as extract:
            result = fill_from_speech(SimpleUploadedFile("a.webm", b"x"), ["crop", "growth_stage"])
        self.assertEqual(result["answers"], {"crop": "wheat", "soil_type": "sandy"})
        self.assertEqual(result["missing"], ["growth_stage"])
        self.assertEqual(extract.call_args.args[1], ["crop", "growth_stage"])


class TranscribeTests(SimpleTestCase):
    def transcribe_with(self, detected):
        from .voice import transcribe

        client = mock.Mock()
        client.audio.transcriptions.create.side_effect = [
            mock.Mock(text="first pass", language=detected),
            mock.Mock(text="urdu pass"),
        ]
        with mock.patch("module2.voice._client", return_value=client):
            text = transcribe(SimpleUploadedFile("a.webm", b"x"))
        return text, client.audio.transcriptions.create.call_args_list

    def test_english_is_kept(self):
        text, calls = self.transcribe_with("English")
        self.assertEqual(text, "first pass")
        self.assertEqual(len(calls), 1)

    def test_anything_else_is_redone_as_urdu(self):
        text, calls = self.transcribe_with("Hindi")
        self.assertEqual(text, "urdu pass")
        self.assertEqual(calls[1].kwargs["language"], "ur")


@override_settings(VOICE_MAX_AUDIO_BYTES=1000)
class VoiceFillViewTests(SimpleTestCase):
    def post(self, audio=None, fields=None, user=True):
        data = {} if fields is None else {"fields": fields}
        if audio is not None:
            data["audio"] = audio
        request = APIRequestFactory().post("/api/v1/module2/voice-fill/", data, format="multipart")
        if user:
            force_authenticate(request, user=User(email="farmer@example.com"))
        return Module2VoiceFillView.as_view()(request)

    def recording(self, size=100, content_type="audio/webm"):
        return SimpleUploadedFile("speech.webm", b"x" * size, content_type=content_type)

    def test_needs_login(self):
        self.assertEqual(self.post(self.recording(), user=False).status_code, 401)

    def test_needs_a_recording(self):
        self.assertEqual(self.post().status_code, 400)

    def test_rejects_a_long_recording(self):
        self.assertEqual(self.post(self.recording(size=2000)).status_code, 413)

    def test_rejects_a_file_that_is_not_audio(self):
        self.assertEqual(self.post(self.recording(content_type="image/png")).status_code, 400)

    def test_returns_transcript_answers_and_missing(self):
        found = {"transcript": "meri gandum", "answers": {"crop": "wheat"}, "missing": ["growth_stage"]}
        with mock.patch("module2.views.fill_from_speech", return_value=found) as fill:
            response = self.post(self.recording())
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["success"])
        self.assertEqual(response.data["data"], found)
        self.assertIsNone(fill.call_args.args[1])

    def test_passes_the_asked_fields(self):
        found = {"transcript": "t", "answers": {}, "missing": []}
        with mock.patch("module2.views.fill_from_speech", return_value=found) as fill:
            self.post(self.recording(), fields="crop, growth_stage")
        self.assertEqual(fill.call_args.args[1], ["crop", "growth_stage"])

    def test_rejects_unknown_fields(self):
        self.assertEqual(self.post(self.recording(), fields="crop,farm_id").status_code, 400)

    def test_no_speech_is_422(self):
        with mock.patch("module2.views.fill_from_speech", side_effect=VoiceFillError("no_speech")):
            response = self.post(self.recording())
        self.assertEqual(response.status_code, 422)

    def test_service_trouble_is_503(self):
        with mock.patch("module2.views.fill_from_speech", side_effect=VoiceFillError("transcription")):
            response = self.post(self.recording())
        self.assertEqual(response.status_code, 503)
        self.assertNotIn("transcription", response.data["message"])


class VoiceKeyFallbackTests(SimpleTestCase):
    """The voice starts with GROQ_API_KEY_BACKUP and falls back to GROQ_API_KEY when it is refused."""

    KEYS = {"GROQ_API_KEY": "agent-key", "GROQ_API_KEY_BACKUP": "voice-key"}

    @staticmethod
    def refused():
        import groq
        import httpx

        return groq.AuthenticationError(
            "refused", response=httpx.Response(401, request=httpx.Request("POST", "https://x")), body=None
        )

    def test_voice_uses_its_own_key_first(self):
        from .voice import _with_key_fallback

        with mock.patch.dict("os.environ", self.KEYS), mock.patch("module2.voice._client") as client:
            client.return_value.ping.return_value = "ok"
            self.assertEqual(_with_key_fallback(lambda c: c.ping()), "ok")
        self.assertEqual([call.args[0] for call in client.call_args_list], ["voice-key"])

    def test_refused_key_falls_back_to_the_other(self):
        from .voice import _with_key_fallback

        def make(key):
            fake = mock.Mock()
            if key == "voice-key":
                fake.ping.side_effect = self.refused()
            else:
                fake.ping.return_value = "ok"
            return fake

        with mock.patch.dict("os.environ", self.KEYS), mock.patch("module2.voice._client", side_effect=make) as client:
            self.assertEqual(_with_key_fallback(lambda c: c.ping()), "ok")
        self.assertEqual([call.args[0] for call in client.call_args_list], ["voice-key", "agent-key"])

    def test_with_one_key_both_features_share_it(self):
        from ai_services.groq_keys import groq_keys

        with mock.patch.dict("os.environ", {"GROQ_API_KEY": "only", "GROQ_API_KEY_BACKUP": ""}):
            self.assertEqual(groq_keys(), ["only"])
            self.assertEqual(groq_keys(backup_first=True), ["only"])
