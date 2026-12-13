"""What the Health buddy can read about a farm, as plain dicts.

Every value comes from GreenGuard's own stored results or the Weather Risk
Module, read as-is: nothing here recalculates a risk level, a soil score or a
disease result (CLAUDE.md, "AI Contract"). These functions are also what the
`--show-data` mode of the management command prints, so the data the model
sees can be checked without calling any AI service.
"""

from django.utils import timezone

from farms.models import Farm
from module2.models import Module2Analysis
from predictions.models import Prediction
from weather.services import WeatherServiceError, fetch_weather_for_coordinates


def _age_days(moment) -> int:
    return (timezone.now() - moment).days


def farm_summary(farm: Farm) -> dict:
    # No address or coordinates: the model doesn't need them, so they are not sent to Groq.
    return {
        "farm_id": str(farm.id),
        "farm_name": farm.farm_name,
    }


def weather_for(farm: Farm) -> dict:
    """Today's weather and risks, plus tomorrow's forecast when the module has one."""
    try:
        report = fetch_weather_for_coordinates(farm.latitude, farm.longitude, farm_id=farm.id)
    except WeatherServiceError:
        return {"available": False, "note": "The weather service could not be reached."}

    risk = report.get("risk_assessment") or {}
    result = {
        "available": True,
        "checked_at": report.get("timestamp"),
        "today": {
            "weather": report.get("weather"),
            "units": report.get("units"),
            "risks": {
                "fungal_disease": {"level": risk.get("fungal_disease_risk"), "reason": risk.get("fungal_disease_reason")},
                "heat_stress": {"level": risk.get("heat_stress_risk"), "reason": risk.get("heat_stress_reason")},
                "drought": {"level": risk.get("drought_risk"), "reason": risk.get("drought_reason")},
            },
        },
        "tomorrow": None,
    }
    forecast = report.get("forecast")
    predicted = report.get("predicted_risk_assessment")
    if forecast or predicted:
        result["tomorrow"] = {
            "forecast": forecast,
            "risks": {
                "fungal_disease": (predicted or {}).get("fungal_disease_risk"),
                "heat_stress": (predicted or {}).get("heat_stress_risk"),
                "drought": (predicted or {}).get("drought_risk"),
            },
            "note": "A forecast, not a measurement; it can change.",
        }
    return result


def latest_soil_test(farm: Farm) -> dict:
    """The farm's most recent soil test (Module 2), as stored."""
    analysis = Module2Analysis.objects.filter(farm=farm).order_by("-created_at").first()
    if analysis is None:
        return {"available": False, "note": "No soil test has been done on this farm yet."}

    result = analysis.response_payload or {}
    request = analysis.request_payload or {}
    base = {
        "available": True,
        "tested_on": analysis.created_at.date().isoformat(),
        "age_days": _age_days(analysis.created_at),
        "crop": request.get("crop"),
        "growth_stage": request.get("growth_stage"),
    }
    if not result.get("crop_supported"):
        return {**base, "crop_supported": False, "message": result.get("message")}

    notes = result.get("recommendation_notes") or {}
    readings = result.get("module2b") or {}
    nutrients = result.get("module2a") or {}

    def reading(key: str) -> dict | None:
        metric = readings.get(key)
        if not isinstance(metric, dict):
            return None
        return {
            "current": metric.get("current"),
            "ideal_range": metric.get("ideal_range"),
            "status": metric.get("status"),
        }

    return {
        **base,
        "crop_supported": True,
        "soil_health_score": result.get("overall_soil_health_score"),
        "soil_health_label": result.get("overall_soil_health_label"),
        "headline": notes.get("headline"),
        "needs_attention": [
            {"nutrient": n.get("nutrient"), "risk": n.get("level"), "why": n.get("why")}
            for n in notes.get("needs_attention") or []
        ]
        or [
            # Older results have no notes: the risk levels themselves.
            {"nutrient": key.replace("_risk", "").title(), "risk": value.get("level")}
            for key, value in nutrients.items()
            if key.endswith("_risk") and isinstance(value, dict) and value.get("level") in ("high", "medium")
        ],
        "looking_fine": [n.get("nutrient") for n in notes.get("looking_fine") or []],
        "soil_condition_note": notes.get("soil_condition_note"),
        "readings": {
            "ph": reading("ph"),
            "soil_moisture_pct": reading("soil_moisture"),
            "light_lux": reading("light"),
        },
    }


def _leaf_outcome(prediction: Prediction) -> dict:
    module1 = (prediction.prediction_report or {}).get("module1") or {}
    found = module1.get("prediction") if isinstance(module1.get("prediction"), dict) else None
    if found is None:
        outcome = "could_not_tell"
    elif found.get("is_healthy"):
        outcome = "healthy"
    else:
        outcome = "disease_found"
    return {
        "tested_on": prediction.created_at.date().isoformat(),
        "age_days": _age_days(prediction.created_at),
        "outcome": outcome,
        "disease": found.get("display_name") if found and not found.get("is_healthy") else None,
        "confidence": found.get("confidence") if found else None,
        "crop": (found or {}).get("crop") or module1.get("detected_crop"),
        "photo_warnings": [w for w in module1.get("warnings") or [] if w],
    }


def latest_leaf_tests(farm: Farm, count: int = 3) -> dict:
    """The farm's most recent leaf tests (Module 1), newest first."""
    tests = list(Prediction.objects.filter(farm=farm).order_by("-created_at")[:count])
    if not tests:
        return {"available": False, "note": "No leaf test has been done on this farm yet."}
    return {"available": True, "latest": _leaf_outcome(tests[0]), "earlier": [_leaf_outcome(t) for t in tests[1:]]}
