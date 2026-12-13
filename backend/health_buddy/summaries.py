"""One-line, human-readable summaries of what each tool returned.

Shown on the admin's live monitor so a person can follow what the agent saw
at each step without reading raw JSON. Field access only; nothing is judged.
"""

import json


def _range(value) -> str:
    if not isinstance(value, (list, tuple)) or len(value) != 2:
        return "?"
    low, high = value
    return f"{low}+" if high is None else f"{low}–{high}"


def summarize_tool_result(tool: str, output: str) -> str:
    try:
        data = json.loads(output)
    except (TypeError, ValueError):
        return "Unreadable result."
    if isinstance(data, dict) and data.get("error"):
        return f"Error: {data['error']}"

    if tool == "list_farms":
        names = [farm.get("farm_name") for farm in data.get("farms", [])]
        return f"{len(names)} farm(s): " + ", ".join(n for n in names if n)[:300]

    if tool == "get_recent_alerts":
        count = len(data.get("alerts", []))
        return "No alerts in the last 7 days." if count == 0 else f"{count} alert(s) in the last 7 days."

    if tool == "get_weather":
        if not data.get("available"):
            return data.get("note", "Weather not available.")
        risks = (data.get("today") or {}).get("risks") or {}
        today = ", ".join(
            f"{name.replace('_', ' ')} {(risk or {}).get('level')}" for name, risk in risks.items()
        )
        weather = (data.get("today") or {}).get("weather") or {}
        text = f"Today: {weather.get('temperature')}°C, humidity {weather.get('humidity')}%, rain 7d {weather.get('rainfall_last_7_days_mm')} mm · risks: {today}"
        tomorrow = data.get("tomorrow")
        if tomorrow and tomorrow.get("risks"):
            text += " · tomorrow: " + ", ".join(
                f"{name.replace('_', ' ')} {level}" for name, level in tomorrow["risks"].items()
            )
        return text

    if tool == "get_latest_soil_test":
        if not data.get("available"):
            return data.get("note", "No soil test.")
        if not data.get("crop_supported"):
            return f"Soil test from {data.get('age_days')} days ago: crop not supported."
        readings = data.get("readings") or {}
        moisture = readings.get("soil_moisture_pct") or {}
        ph = readings.get("ph") or {}
        attention = ", ".join(n.get("nutrient") for n in data.get("needs_attention", []) if n.get("nutrient"))
        return (
            f"From {data.get('age_days')} days ago ({data.get('crop')}): score {data.get('soil_health_score')} "
            f"({data.get('soil_health_label')}) · moisture {moisture.get('current')}% (ideal {_range(moisture.get('ideal_range'))}) "
            f"· pH {ph.get('current')} (ideal {_range(ph.get('ideal_range'))})"
            + (f" · needs attention: {attention}" if attention else "")
        )

    if tool == "get_latest_leaf_tests":
        if not data.get("available"):
            return data.get("note", "No leaf test.")
        latest = data.get("latest") or {}
        outcome = {"disease_found": f"{latest.get('disease')} found", "healthy": "healthy", "could_not_tell": "could not tell"}.get(
            latest.get("outcome"), latest.get("outcome")
        )
        sure = latest.get("confidence")
        sure_text = f", {round(sure * 100)}% sure" if isinstance(sure, (int, float)) else ""
        return f"Latest from {latest.get('age_days')} days ago ({latest.get('crop')}): {outcome}{sure_text} · {len(data.get('earlier', []))} earlier"

    if tool == "send_alert":
        return "Alert saved for the farmer." if data.get("sent") else "Alert decided (dry run, not saved)."

    return "Done."


def weather_snapshot(tool: str, arguments: str | None, output: str) -> dict:
    """For get_weather: the farm, today's three risk levels, the measured weather and
    tomorrow's forecast, kept in the run log so the farmer's page can draw the weather the
    daily checks read (GreenGuard does not store weather anywhere else)."""
    if tool != "get_weather":
        return {}
    try:
        data = json.loads(output)
        farm_id = json.loads(arguments or "{}").get("farm_id")
    except (TypeError, ValueError):
        return {}
    if not isinstance(data, dict) or not data.get("available"):
        return {}
    today = data.get("today") or {}
    risks = today.get("risks") or {}
    weather = today.get("weather") or {}
    forecast = (data.get("tomorrow") or {}).get("forecast") or {}
    predicted = (data.get("tomorrow") or {}).get("risks") or {}
    return {
        "farm_id": str(farm_id or ""),
        "risks": {
            "fungal": (risks.get("fungal_disease") or {}).get("level"),
            "heat": (risks.get("heat_stress") or {}).get("level"),
            "drought": (risks.get("drought") or {}).get("level"),
        },
        # The measured weather, as the Weather Module returned it, for the farmer's graph.
        "reading": {
            "temperature": weather.get("temperature"),
            "humidity": weather.get("humidity"),
            "rain_7d": weather.get("rainfall_last_7_days_mm"),
        },
        "tomorrow": {
            "temperature": forecast.get("temperature"),
            "humidity": forecast.get("humidity"),
            "rain_mm": forecast.get("rainfall_mm"),
            "risks": {
                "fungal": predicted.get("fungal_disease"),
                "heat": predicted.get("heat_stress"),
                "drought": predicted.get("drought"),
            },
        }
        if forecast or predicted
        else None,
    }
