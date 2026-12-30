"""Text to speech with Azure Speech, for "Listen" on devices with no voice of
their own for the page's language (Chrome on a computer has no Urdu voice).

The backend sends the text to Azure's REST API and returns the MP3 audio; the
key (AZURE_SPEECH_KEY) stays on the server. Nothing is stored except a short
in-memory cache, so the same sentence is not paid for twice in a row.
"""

import hashlib
import logging
import re
from xml.sax.saxutils import escape

import requests
from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger("greenguard")

LANGUAGES = {"ur": "ur-PK", "en": "en-US"}
CACHE_SECONDS = 24 * 60 * 60
OUTPUT_FORMAT = "audio-24khz-48kbitrate-mono-mp3"


class SpeechError(Exception):
    """Azure could not read the text aloud."""


def is_configured() -> bool:
    return bool(settings.AZURE_SPEECH_KEY and re.fullmatch(r"[a-z0-9]+", settings.AZURE_SPEECH_REGION or ""))


def _voice(lang: str) -> str:
    return settings.SPEECH_VOICE_UR if lang == "ur" else settings.SPEECH_VOICE_EN


def synthesize(text: str, lang: str) -> bytes:
    """The text read aloud, as MP3. Raises SpeechError when Azure does not answer with audio."""
    voice = _voice(lang)
    key = "speech:" + hashlib.sha256(f"{voice}\n{text}".encode("utf-8")).hexdigest()
    cached = cache.get(key)
    if cached:
        return cached
    ssml = (
        f"<speak version='1.0' xml:lang='{LANGUAGES[lang]}'>"
        f"<voice name='{escape(voice)}'><prosody rate='-5%'>{escape(text)}</prosody></voice></speak>"
    )
    try:
        response = requests.post(
            f"https://{settings.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1",
            data=ssml.encode("utf-8"),
            headers={
                "Ocp-Apim-Subscription-Key": settings.AZURE_SPEECH_KEY,
                "Content-Type": "application/ssml+xml",
                "X-Microsoft-OutputFormat": OUTPUT_FORMAT,
                "User-Agent": "GreenGuard",
            },
            timeout=settings.SPEECH_TIMEOUT_SECONDS,
        )
    except requests.RequestException as exc:
        logger.warning("Listen: Azure Speech could not be reached (%s).", exc.__class__.__name__)
        raise SpeechError("unreachable") from exc
    if response.status_code != 200 or not response.content:
        logger.warning("Listen: Azure Speech answered %s.", response.status_code)
        raise SpeechError(f"http {response.status_code}")
    cache.set(key, response.content, CACHE_SECONDS)
    return response.content
