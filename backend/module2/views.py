import logging

from django.core.exceptions import ValidationError as DjangoValidationError
from django.conf import settings
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from ai_services.module2_client import Module2ServiceError, call_module2_orchestrator
from farms.models import Farm
from weather.services import WeatherServiceError, fetch_weather_for_coordinates

from .field_options import crop_model_support
from .models import Module2Analysis
from .serializers import Module2RequestSerializer
from .voice import REQUIRED_FIELDS, VoiceFillError, fill_from_speech

logger = logging.getLogger("greenguard")

UNSUPPORTED_CROP_MESSAGE = "Nutrient and soil-condition analysis isn't available yet for this crop."


def _get_owned_farm(user, farm_id):
    try:
        return Farm.objects.get(id=farm_id, user=user)
    except (Farm.DoesNotExist, ValueError, TypeError, DjangoValidationError):
        return None


def _unsupported_crop_data():
    return {
        "crop_supported": False,
        "message": UNSUPPORTED_CROP_MESSAGE,
        "module2a": None,
        "module2b": None,
        "overall_soil_health_score": None,
        "overall_soil_health_label": None,
        "recommendation_notes": None,
    }


def _serializable_request_payload(validated_data):
    """Copy of the validated request with non-JSON types (UUID) made plain.

    Stored as Module2Analysis.request_payload -- the values themselves are
    exactly what was validated, only the Python type is adjusted so it can
    round-trip through a JSONField.
    """
    payload = dict(validated_data)
    payload["farm_id"] = str(payload["farm_id"])
    return payload


def _persist_analysis(farm, *, crop_supported, request_payload, response_payload):
    """Append-only side effect: never affects the HTTP response returned above."""
    Module2Analysis.objects.create(
        farm=farm,
        crop_supported=crop_supported,
        request_payload=request_payload,
        response_payload=response_payload,
    )


class Module2AnalyzeView(APIView):
    """POST /api/v1/module2/analyze/ per REST_API_SPEC.md section 8A.

    Runs a Soil & Nutrient Health Check for a farm from a farmer
    questionnaire. Standalone: independent of the image-based prediction
    workflow (Quick Scan only reads the latest persisted result, never
    calls this live). The request/response
    contract is frozen. Every successful run (supported or unsupported
    crop) is additionally persisted as a Module2Analysis row -- see
    DATABASE_SPECIFICATION.md section 6A -- as an internal side effect that
    does not alter the response below.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = Module2RequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Validation failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )

        data = serializer.validated_data

        farm = _get_owned_farm(request.user, data["farm_id"])
        if farm is None:
            return Response(
                {"success": False, "message": "Farm not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        crop = data["crop"]
        if crop not in crop_model_support()["trained_and_supported"]:
            logger.info(
                "Module 2 check for unsupported crop=%s (farm_id=%s) -- short-circuiting.",
                crop,
                farm.id,
            )
            response_data = _unsupported_crop_data()
            _persist_analysis(
                farm,
                crop_supported=False,
                request_payload=_serializable_request_payload(data),
                response_payload=response_data,
            )
            return Response(
                {
                    "success": True,
                    "message": "Soil & nutrient health check completed.",
                    "data": response_data,
                }
            )

        try:
            weather = fetch_weather_for_coordinates(
                farm.latitude, farm.longitude, farm_id=str(farm.id)
            )
        except WeatherServiceError:
            logger.warning("Module 2 weather resolution failed for farm_id=%s", farm.id)
            return Response(
                {"success": False, "message": "Weather service is temporarily unavailable."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        orchestrator_payload = {
            "crop": crop,
            "growth_stage": data["growth_stage"],
            "soil_type": data["soil_type"],
            "last_fertilizer_type": data["last_fertilizer_type"],
            "days_since_fertilizer": data["days_since_fertilizer"],
            "irrigation_source": data["irrigation_source"],
            "irrigation_adequacy": data["irrigation_adequacy"],
            # Resolved server-side from farm_id via the Module 3 (Weather
            # Risk) service, per REST_API_SPEC.md section 8A -- the farmer
            # never enters these, and the frontend never sends them. Pulled
            # from the nested `weather` object of the Module 3 contract
            # (see weather/services.py) -- field access only, no
            # recalculation.
            "temperature_c": weather["weather"]["temperature"],
            "humidity_pct": weather["weather"]["humidity"],
            "rainfall_mm_last_7_days": weather["weather"]["rainfall_last_7_days_mm"],
            "ph_value": data.get("ph_value"),
            "soil_moisture_pct": data.get("soil_moisture_pct"),
            "light_intensity_lux": data.get("light_intensity_lux"),
            "symptoms": data["symptoms"],
        }

        try:
            result = call_module2_orchestrator(orchestrator_payload)
        except Module2ServiceError:
            logger.error("Module 2 Orchestrator call failed for farm_id=%s", farm.id)
            return Response(
                {"success": False, "message": "AI module is currently unavailable."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        logger.info("Module 2 check completed for farm_id=%s crop=%s", farm.id, crop)

        _persist_analysis(
            farm,
            crop_supported=result["crop_supported"],
            request_payload=_serializable_request_payload(data),
            response_payload=result,
        )

        return Response(
            {
                "success": True,
                "message": "Soil & nutrient health check completed successfully.",
                "data": result,
            }
        )


_VOICE_ERRORS = {
    "no_speech": (
        status.HTTP_422_UNPROCESSABLE_ENTITY,
        "We could not hear any words. Please speak closer to the phone and try again.",
    ),
}
_VOICE_UNAVAILABLE = (
    status.HTTP_503_SERVICE_UNAVAILABLE,
    "Voice answers are not available right now. Please fill the form by tapping.",
)


class Module2VoiceFillView(APIView):
    """POST /api/v1/module2/voice-fill/ -- the soil test form's answers from
    the farmer's voice.

    Multipart: `audio` (a short recording, required) and `fields` (optional,
    comma-separated analyze field names: the question the farmer is answering;
    default the whole form). The speech language is detected. Returns the
    transcript, the answers found (only valid module2_field_options.json values,
    under the same field names as POST /api/v1/module2/analyze/, for any layer
    the farmer spoke about) and the asked fields still missing. It
    runs no soil test and saves nothing: the farmer checks the filled form and
    sends it as usual.
    """

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [] if settings.TESTING else [ScopedRateThrottle]
    throttle_scope = "voice"

    def post(self, request):
        audio = request.FILES.get("audio")
        if audio is None or audio.size == 0:
            return Response(
                {"success": False, "message": "Please record your answers first."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if audio.size > settings.VOICE_MAX_AUDIO_BYTES:
            return Response(
                {"success": False, "message": "The recording is too long. Please keep it under one minute."},
                status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            )
        content_type = (audio.content_type or "").split(";")[0].strip().lower()
        if content_type and not content_type.startswith(("audio/", "video/webm", "video/mp4")):
            return Response(
                {"success": False, "message": "That file is not a voice recording."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        asked = [field.strip() for field in str(request.data.get("fields", "")).split(",") if field.strip()]
        unknown = [field for field in asked if field not in REQUIRED_FIELDS]
        if unknown:
            return Response(
                {"success": False, "message": f"Unknown fields: {', '.join(unknown)}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            data = fill_from_speech(audio, asked or None)
        except VoiceFillError as exc:
            http_status, message = _VOICE_ERRORS.get(str(exc), _VOICE_UNAVAILABLE)
            return Response({"success": False, "message": message}, status=http_status)

        logger.info(
            "Voice fill for user %s: %d answers found, %d missing.",
            request.user.id,
            len(data["answers"]),
            len(data["missing"]),
        )
        return Response({"success": True, "message": "Answers read from your voice.", "data": data})
