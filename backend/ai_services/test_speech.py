"""Tests for "Listen" read aloud by Azure Speech (ai_services/speech.py, SpeechView).

Azure is never called: requests.post is replaced with a fake. No database.
"""

from unittest import mock

from django.core.cache import cache
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APIRequestFactory, force_authenticate

from users.models import User

from .views import SpeechView

CONFIGURED = {"AZURE_SPEECH_KEY": "test-key", "AZURE_SPEECH_REGION": "southeastasia"}


class SpeechViewTests(SimpleTestCase):
    def setUp(self):
        cache.clear()

    def call(self, method="post", data=None, user=True):
        factory = APIRequestFactory()
        request = factory.post("/api/v1/speech/", data or {}, format="json") if method == "post" else factory.get("/api/v1/speech/")
        if user:
            force_authenticate(request, user=User(email="listen@example.com"))
        return SpeechView.as_view()(request)

    def test_needs_login(self):
        self.assertEqual(self.call(data={"text": "سلام", "lang": "ur"}, user=False).status_code, 401)

    @override_settings(AZURE_SPEECH_KEY="", AZURE_SPEECH_REGION="")
    def test_says_when_it_is_not_set_up(self):
        self.assertEqual(self.call("get").data["data"], {"available": False, "languages": []})
        self.assertEqual(self.call(data={"text": "سلام", "lang": "ur"}).status_code, 503)

    @override_settings(**CONFIGURED)
    def test_rejects_missing_text_or_unknown_language(self):
        self.assertEqual(self.call(data={"text": "", "lang": "ur"}).status_code, 400)
        self.assertEqual(self.call(data={"text": "hi", "lang": "fr"}).status_code, 400)

    @override_settings(**CONFIGURED, SPEECH_MAX_CHARS=10)
    def test_rejects_text_that_is_too_long(self):
        self.assertEqual(self.call(data={"text": "x" * 11, "lang": "en"}).status_code, 400)

    @override_settings(**CONFIGURED)
    def test_returns_mp3_and_sends_urdu_voice_and_escaped_text(self):
        reply = mock.Mock(status_code=200, content=b"ID3mp3")
        with mock.patch("ai_services.speech.requests.post", return_value=reply) as post:
            response = self.call(data={"text": "پتا <صحت مند> ہے", "lang": "ur"})
            again = self.call(data={"text": "پتا <صحت مند> ہے", "lang": "ur"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "audio/mpeg")
        self.assertEqual(response.content, b"ID3mp3")
        self.assertEqual(again.content, b"ID3mp3")
        post.assert_called_once()  # the second time comes from the cache
        self.assertTrue(post.call_args.args[0].startswith("https://southeastasia.tts.speech.microsoft.com/"))
        ssml = post.call_args.kwargs["data"].decode("utf-8")
        self.assertIn("ur-PK-UzmaNeural", ssml)
        self.assertIn("&lt;صحت مند&gt;", ssml)
        self.assertEqual(post.call_args.kwargs["headers"]["Ocp-Apim-Subscription-Key"], "test-key")

    @override_settings(**CONFIGURED)
    def test_azure_error_is_a_friendly_502(self):
        with mock.patch("ai_services.speech.requests.post", return_value=mock.Mock(status_code=401, content=b"")):
            response = self.call(data={"text": "hello", "lang": "en"})
        self.assertEqual(response.status_code, 502)
        self.assertNotIn("test-key", str(response.data))

    @override_settings(**CONFIGURED)
    def test_status_lists_languages(self):
        self.assertEqual(self.call("get").data["data"], {"available": True, "languages": ["ur", "en"]})
