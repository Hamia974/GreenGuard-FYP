from django.conf import settings
from django.http import HttpResponse
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from . import speech


class SpeechView(APIView):
    """ "Listen" read aloud by Azure Speech, for devices with no voice of their own.

    GET  /api/v1/speech/                      whether it is set up, and for which languages
    POST /api/v1/speech/ {"text", "lang"}     the text as MP3 audio (lang "ur" or "en")
    """

    permission_classes = [IsAuthenticated]
    throttle_scope = "speech"

    def get_throttles(self):
        # Only reading aloud costs anything; asking whether it is available does not.
        if self.request.method == "POST" and not settings.TESTING:
            return [ScopedRateThrottle()]
        return []

    def get(self, request):
        available = speech.is_configured()
        return Response(
            {
                "success": True,
                "message": "Speech status loaded.",
                "data": {"available": available, "languages": list(speech.LANGUAGES) if available else []},
            }
        )

    def post(self, request):
        text = str(request.data.get("text") or "").strip()
        lang = str(request.data.get("lang") or "").strip().lower()
        if not text or lang not in speech.LANGUAGES:
            return Response(
                {"success": False, "message": "Send the text to read and its language (ur or en)."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(text) > settings.SPEECH_MAX_CHARS:
            return Response(
                {"success": False, "message": "That text is too long to read aloud."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not speech.is_configured():
            return Response(
                {"success": False, "message": "Reading aloud in this language is not set up."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        try:
            audio = speech.synthesize(text, lang)
        except speech.SpeechError:
            return Response(
                {"success": False, "message": "Could not read this aloud right now. Please try again."},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        response = HttpResponse(audio, content_type="audio/mpeg")
        response["Cache-Control"] = "private, max-age=86400"
        return response
