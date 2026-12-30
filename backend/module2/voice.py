"""Fill the soil test form from what the farmer says.

The farmer answers one layer's question out loud (Urdu, Punjabi, English or a
mix). Groq's Whisper model turns the recording into text: it first detects the
language, keeps English as it is, and transcribes anything else as Urdu (with
farming words as a hint), which is far more accurate for Urdu and Punjabi speech
than letting it guess. A Groq-hosted language model then picks out only the
answers the farmer clearly gave, as values of the soil test form. Answers to
other layers are kept too, in case the farmer says more than was asked. Every value
is checked against module2_field_options.json here, so nothing outside the
form's own options can come back. The farmer then checks the filled form and
sends it as usual: this never sends a soil test by itself, and never saves the
recording or the text.
"""

import json
import logging

import groq
from django.conf import settings

from ai_services.groq_keys import KEY_REFUSED, groq_keys

from .field_options import categorical_choices, symptom_keys

logger = logging.getLogger("greenguard")

CATEGORICAL_FIELDS = (
    "crop",
    "growth_stage",
    "soil_type",
    "last_fertilizer_type",
    "days_since_fertilizer",
    "irrigation_source",
    "irrigation_adequacy",
)
# (field, lowest, highest or None): the same limits as Module2RequestSerializer.
NUMERIC_FIELDS = (
    ("ph_value", 0.0, 14.0),
    ("soil_moisture_pct", 0.0, 100.0),
    ("light_intensity_lux", 0.0, None),
)
REQUIRED_FIELDS = CATEGORICAL_FIELDS + ("symptoms",) + tuple(name for name, _, _ in NUMERIC_FIELDS)
NO_FERTILIZER = "No_Fertilizer"
NOT_APPLICABLE = "not_applicable"
NONE_VISIBLE = "none_visible"

# Plain-language meanings, including the words farmers in Pakistan use, so the
# model can match speech to the form's values. Only these values are allowed.
VALUE_HINTS = {
    "crop": {
        "wheat": "gandum, گندم",
        "rice": "chawal, dhaan, munji, چاول، دھان، مونجی",
        "cotton": "kapas, narma, کپاس، نرما",
        "maize": "makai, corn, مکئی، چھلی",
        "sugarcane": "ganna, کماد، گنا",
        "tomato": "tamatar, ٹماٹر",
        "potato": "aloo, آلو",
        "chickpea": "chana, چنا",
        "cucumber": "kheera, کھیرا",
        "eggplant": "baingan, brinjal, بینگن",
        "bitter_gourd": "karela, کریلا",
        "bottle_gourd": "lauki, ghiya, کدو، گھیا، لوکی",
        "ridge_gourd": "tori, turai, توری",
        "snake_gourd": "chichinda, چچنڈا",
        "ash_gourd": "petha, پیٹھا",
    },
    "growth_stage": {
        "seedling": "just sown or sprouted, young plants, پنیری، چھوٹے پودے",
        "vegetative": "growing leaves and stems, before flowers, بڑھوتری",
        "flowering": "flowers have come, پھول",
        "fruiting_grain_filling": "fruit or grain forming, cobs, bolls, پھل لگ رہا، دانہ بن رہا، سٹے، ٹینڈے",
        "maturity": "ripe, ready to harvest, پک گئی، کٹائی",
    },
    "soil_type": {
        "clay": "heavy sticky soil, چکنی مٹی، بھاری زمین",
        "clay_loam": "between clay and loam, چکنی میرا",
        "loamy": "loam, normal good soil, میرا زمین",
        "sandy": "sand, ریتلی زمین",
        "sandy_loam": "sandy loam, ریتلی میرا",
        "saline_affected": "salty soil, white crust, کلر، شور زدہ، کلراٹھی",
    },
    "last_fertilizer_type": {
        "Urea": "urea, یوریا",
        "DAP": "DAP, ڈی اے پی",
        "NPK_blend": "NPK or mixed fertilizer, nitrophos, این پی کے",
        "MOP_SOP": "potash, MOP, SOP, پوٹاش",
        "FYM_compost": "farmyard manure, cow dung, compost, گوبر، دیسی کھاد، روڑی",
        "No_Fertilizer": "no fertilizer was used, کوئی کھاد نہیں ڈالی",
        "Dont_know": "the farmer says they do not know, معلوم نہیں",
    },
    "days_since_fertilizer": {
        "lt_15_days": "less than 15 days ago (this week, last week)",
        "15_30_days": "15 to 30 days ago (two to four weeks)",
        "30_60_days": "31 to 60 days ago (one to two months)",
        "60_90_days": "61 to 90 days ago (two to three months)",
        "gt_90_days": "more than 90 days ago (over three months)",
    },
    "irrigation_source": {
        "canal": "canal water, نہری پانی، نہر",
        "tube_well": "tube well, bore, motor, ٹیوب ویل، بور",
        "drip": "drip irrigation, ڈرپ",
        "flood_basin": "flood or basin irrigation, field filled with water",
        "rain_fed": "only rain, no irrigation, بارانی",
    },
    "irrigation_adequacy": {
        "adequate": "enough water, کافی، ٹھیک",
        "insufficient": "not enough water, dry, پانی کم، کمی",
        "excessive": "too much water, standing water, پانی زیادہ، کھڑا پانی",
    },
}
SYMPTOM_HINTS = {
    "yellowing_older_leaves": "older or lower leaves turning yellow, پرانے پتے پیلے",
    "purple_reddish_tint": "purple or reddish leaves, پتے جامنی یا لال",
    "brown_scorched_leaf_edges": "brown, burnt-looking leaf edges, کنارے جلے ہوئے",
    "stunted_growth": "plants small, not growing, پودا چھوٹا رہ گیا",
    "poor_flowering_or_fruiting": "few flowers or fruit, پھول یا پھل کم",
    "weak_stems": "weak or falling stems, تنا کمزور",
    "interveinal_chlorosis_older_leaves": "yellow between the veins on older leaves",
    "interveinal_chlorosis_young_leaves": "yellow between the veins on new leaves",
    "leaf_curling_brittle": "curled or brittle leaves, پتے مڑ گئے",
    "short_internodes_small_leaves": "short gaps between leaves, small leaves",
    "none_visible": "the farmer says the leaves look fine, no problems, کوئی مسئلہ نہیں",
}

SYSTEM_PROMPT = """You fill in a soil test form for a farmer in Pakistan from what the farmer said.
The farmer may speak Urdu, Punjabi, English or a mix, and the text may have speech-to-text mistakes.

Return one JSON object with only these keys, and only for answers the farmer clearly gave:
{fields}
"symptoms": a list of keys from: {symptoms}
"ph_value": a number from 0 to 14 (soil meter pH reading)
"soil_moisture_pct": a number from 0 to 100 (soil meter moisture %)
"light_intensity_lux": a number, 0 or more (light meter reading in lux)

Rules:
- Leave a key out when the farmer did not say it. Never guess, never fill a default.
- Use only the exact values listed. Convert times into the day ranges given.
- Numbers only when the farmer said them. Do not invent readings. Urdu number words:
  saadhe/ساڑھے X = X.5, sawa/سوا X = X.25, pone/پونے X = X - 0.25, dedh/ڈیڑھ = 1.5,
  dhai/ڈھائی = 2.5, aashariya/اعشاریہ = decimal point, hazaar/ہزار = 1000.
  Speech-to-text often writes ساڑھے as سالے, ساڑے or سارے when it comes just before a number:
  read those as ساڑھے (so "سالے سات" = 7.5).
- Return JSON only, no other text."""


# The question each field answers, so the model knows what the farmer was asked.
FIELD_QUESTIONS = {
    "crop": "Which crop is it?",
    "growth_stage": "What stage is the crop at?",
    "soil_type": "What kind of soil is it?",
    "last_fertilizer_type": "Which fertilizer was used last?",
    "days_since_fertilizer": "How long ago was it used?",
    "irrigation_source": "Where does the water come from?",
    "irrigation_adequacy": "Does the crop get enough water?",
    "symptoms": "What do the leaves look like?",
    "ph_value": "What is the soil meter's pH reading?",
    "soil_moisture_pct": "What is the soil meter's moisture reading?",
    "light_intensity_lux": "What is the light reading in lux?",
}
# Whisper's language names for speech kept as it is; anything else is redone as Urdu.
KEEP_AS_DETECTED = {"english", "en"}
# Farming words in Urdu script, so Whisper spells them the way farmers say them.
URDU_HINT = (
    "گندم، کپاس، مکئی، چاول، دھان، گنا، کماد، ٹماٹر، آلو، چنا۔ "
    "میرا، ریتلی، چکنی، کلر۔ یوریا، ڈی اے پی، پوٹاش، گوبر کی کھاد۔ "
    "ٹیوب ویل، نہری پانی، بارانی۔ پی ایچ ساڑھے چھ، پونے سات، سوا سات، ڈیڑھ، اعشاریہ، نمی فیصد، روشنی ہزار لکس۔"
)


class VoiceFillError(Exception):
    """The recording could not be turned into answers (service down, no speech, bad reply)."""


def _hint_lines() -> str:
    lines = []
    for field in CATEGORICAL_FIELDS:
        allowed = [value for value in categorical_choices(field) if value != NOT_APPLICABLE]
        hints = VALUE_HINTS.get(field, {})
        options = "; ".join(f"{value} ({hints[value]})" if value in hints else value for value in allowed)
        lines.append(f'"{field}": one of: {options}')
    return "\n".join(lines)


def _symptom_line() -> str:
    return "; ".join(f"{key} ({SYMPTOM_HINTS[key]})" if key in SYMPTOM_HINTS else key for key in symptom_keys())


def _client(api_key: str | None = None) -> groq.Groq:
    return groq.Groq(api_key=api_key, timeout=settings.VOICE_FILL_TIMEOUT_SECONDS, max_retries=1)


def _with_key_fallback(call):
    """Run `call(client)` with the voice's main key (GROQ_API_KEY_BACKUP), and with
    GROQ_API_KEY if that key is refused (expired, revoked or out of quota). See
    ai_services/groq_keys.py for why the two features start from different keys."""
    keys = groq_keys(backup_first=True)
    if not keys:
        return call(_client())  # raises Groq's "no API key" error, handled by the caller
    for index, key in enumerate(keys):
        try:
            return call(_client(key))
        except KEY_REFUSED:
            if index == len(keys) - 1:
                raise
            logger.warning("Voice fill: a Groq key was refused; trying the other key.")
    raise RuntimeError("unreachable")


def transcribe(audio_file) -> str:
    """The recording as text (Whisper). Raises VoiceFillError when nothing usable came back.

    Pass 1 detects the language. English is kept. Anything else (Urdu, and Punjabi
    or Urdu that Whisper often calls Hindi) is transcribed again as Urdu, in Urdu
    script, with farming words as a hint.
    """
    audio_file.seek(0)
    audio = (audio_file.name or "speech.webm", audio_file.read())

    def run(client):
        first = client.audio.transcriptions.create(
            file=audio, model=settings.VOICE_TRANSCRIBE_MODEL, temperature=0, response_format="verbose_json"
        )
        if str(getattr(first, "language", "") or "").strip().lower() in KEEP_AS_DETECTED:
            return first
        return client.audio.transcriptions.create(
            file=audio,
            model=settings.VOICE_TRANSCRIBE_MODEL,
            language="ur",
            prompt=URDU_HINT,
            temperature=0,
            response_format="json",
        )

    try:
        result = _with_key_fallback(run)
    except groq.GroqError as exc:
        logger.warning("Voice fill: transcription failed (%s).", exc.__class__.__name__)
        raise VoiceFillError("transcription") from exc
    text = (getattr(result, "text", "") or "").strip()
    if not text:
        raise VoiceFillError("no_speech")
    return text


def extract(transcript: str, asked: list[str] | None = None) -> dict:
    """The model's raw answers for the transcript (not yet checked).

    `asked` are the fields of the question the farmer was answering; the model is
    told the question, and still keeps anything else the farmer clearly said.
    """
    prompt = SYSTEM_PROMPT.format(fields=_hint_lines(), symptoms=_symptom_line())
    if asked:
        questions = " ".join(FIELD_QUESTIONS[field] for field in asked if field in FIELD_QUESTIONS)
        prompt += f"\n\nThe farmer was asked: {questions} The answer is most likely about that."
    try:
        reply = _with_key_fallback(
            lambda client: client.chat.completions.create(
                model=settings.VOICE_FILL_MODEL,
                messages=[{"role": "system", "content": prompt}, {"role": "user", "content": transcript}],
                temperature=0,
                response_format={"type": "json_object"},
            )
        )
        content = reply.choices[0].message.content or "{}"
        raw = json.loads(content)
    except (groq.GroqError, json.JSONDecodeError, IndexError, AttributeError) as exc:
        logger.warning("Voice fill: extraction failed (%s).", exc.__class__.__name__)
        raise VoiceFillError("extraction") from exc
    return raw if isinstance(raw, dict) else {}


def _number(value, low: float, high: float | None) -> float | None:
    if isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if number != number or number < low or (high is not None and number > high):
        return None
    return number


def clean_answers(raw: dict) -> dict:
    """Only the answers that are valid soil test values; everything else is dropped."""
    answers: dict = {}
    for field in CATEGORICAL_FIELDS:
        value = raw.get(field)
        if isinstance(value, str) and value in categorical_choices(field):
            answers[field] = value

    # The form's own rule: "not applicable" days only (and always) with no fertilizer.
    if answers.get("last_fertilizer_type") == NO_FERTILIZER:
        answers["days_since_fertilizer"] = NOT_APPLICABLE
    elif answers.get("days_since_fertilizer") == NOT_APPLICABLE:
        answers.pop("days_since_fertilizer")

    symptoms = raw.get("symptoms")
    if isinstance(symptoms, list):
        allowed = set(symptom_keys())
        chosen = [key for key in dict.fromkeys(symptoms) if isinstance(key, str) and key in allowed]
        if NONE_VISIBLE in chosen and len(chosen) > 1:
            chosen.remove(NONE_VISIBLE)  # a named problem wins over "no problems"
        if chosen:
            answers["symptoms"] = chosen

    for field, low, high in NUMERIC_FIELDS:
        number = _number(raw.get(field), low, high)
        if number is not None:
            answers[field] = number
    return answers


def fill_from_speech(audio_file, asked: list[str] | None = None) -> dict:
    """Transcript, the answers found, and which asked fields are still missing.

    `asked` defaults to the whole form. "missing" lists only asked fields; answers to
    other layers the farmer happened to give are returned too.
    """
    asked = list(asked or REQUIRED_FIELDS)
    transcript = transcribe(audio_file)
    answers = clean_answers(extract(transcript, asked))
    return {
        "transcript": transcript,
        "answers": answers,
        "missing": [field for field in asked if field not in answers],
    }
