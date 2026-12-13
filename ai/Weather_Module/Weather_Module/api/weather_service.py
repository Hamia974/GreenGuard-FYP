"""
weather_service.py
-------------------
Fetches real-time weather from Open-Meteo and turns it into risk
assessments. No machine learning here on purpose — Module 3 is
rule-based per the architecture doc.

On top of the basic fetch, this adds:
  - A simple in-memory TTL CACHE, so repeated requests for the same
    farm within a few minutes don't re-hit the network.
  - Input/output VALIDATION (sanity-checks provider values, checks
    hourly arrays are well-formed before using them).
  - HTTP RETRY with backoff for transient failures / rate limits.
  - CONSECUTIVE-DAY analysis for ALL THREE risk types (fungal, heat,
    drought), not just fungal, since sustained conditions matter for
    heat stress and drought too.
"""

import logging
import os
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"

# Backup provider. Open-Meteo's free tier has a daily request limit per IP
# address, and shared hosts (e.g. Render free) can hit it because of other
# tenants' traffic. When VISUAL_CROSSING_API_KEY is set, an Open-Meteo
# failure falls back to Visual Crossing (free plan: 1000 records/day; one
# request here costs ~10 records). Without the key, behaviour is unchanged.
VISUAL_CROSSING_URL = (
    "https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline"
)

# After Open-Meteo says "rate limited", skip it for a while and go straight
# to the backup instead of spending a doomed request on every call.
OPEN_METEO_PAUSE_SECONDS = 30 * 60
_open_meteo_paused_until = 0.0

# uvicorn configures this logger at INFO, so these lines show up in the
# host's logs (e.g. Render) without any extra logging setup.
log = logging.getLogger("uvicorn.error")

# (connect, read) seconds per attempt. With one retry the worst case stays
# around 20 s, well under the backend's 45 s WEATHER_MODULE_REQUEST_TIMEOUT.
HTTP_TIMEOUT = (4, 8)

# ---------------------------------------------------------------------
# CACHE
# ---------------------------------------------------------------------
CACHE_TTL_SECONDS = 15 * 60  # how long a cache entry is "fresh"

_weather_cache: dict = {}  # key -> (saved_at_timestamp, result_dict)

# NOTE for production: this is a single-process in-memory cache — fine
# for this FYP/demo deployment. If this module ever runs as multiple
# server processes, replace with a shared cache like Redis.


def _cache_key(latitude: float, longitude: float) -> tuple:
    return (round(latitude, 2), round(longitude, 2))


# ---------------------------------------------------------------------
# HTTP SESSION WITH RETRY + RATE-LIMIT HANDLING
# ---------------------------------------------------------------------
def _build_session() -> requests.Session:
    # 429 is NOT retried: Open-Meteo's Retry-After can be minutes long and
    # urllib3 sleeps for all of it, which made /predict hang with no log
    # line. Failing fast lets the backend show "weather unavailable".
    retry_strategy = Retry(
        total=1,
        backoff_factor=0.5,
        status_forcelist=[500, 502, 503, 504],
        respect_retry_after_header=False,
        allowed_methods=["GET"],
    )
    session = requests.Session()
    session.mount("https://", HTTPAdapter(max_retries=retry_strategy))
    return session


# ---------------------------------------------------------------------
# VALIDATION
# ---------------------------------------------------------------------
def _validate_current_reading(temperature, humidity, wind_speed) -> None:
    """Sanity-check the provider's numbers are physically plausible.
    Protects us from silently passing through garbage/corrupted data."""
    if not (-60 <= temperature <= 60):
        raise ValueError(f"Implausible temperature from weather provider: {temperature}°C")
    if not (0 <= humidity <= 100):
        raise ValueError(f"Implausible humidity from weather provider: {humidity}%")
    if not (0 <= wind_speed <= 150):
        raise ValueError(f"Implausible wind speed from weather provider: {wind_speed} m/s")


def _validate_hourly_arrays(hourly: dict) -> None:
    """Ensure the hourly time/temperature/humidity arrays are the same
    length before we zip them together — a mismatch (partial outage on
    the provider's end) would otherwise silently produce wrong daily
    averages instead of failing loudly."""
    lengths = {
        "time": len(hourly.get("time", [])),
        "temperature_2m": len(hourly.get("temperature_2m", [])),
        "relative_humidity_2m": len(hourly.get("relative_humidity_2m", [])),
    }
    if len(set(lengths.values())) != 1:
        raise ValueError(f"Weather provider returned mismatched hourly data arrays: {lengths}")


# ---------------------------------------------------------------------
# PUBLIC ENTRY POINT
# ---------------------------------------------------------------------
def fetch_weather(latitude: float, longitude: float) -> dict:
    """
    Returns weather data for Backend, plus internal-only keys
    (prefixed with `_`) that main.py strips before building the
    response. Serves from the TTL cache when fresh, otherwise fetches
    live from Open-Meteo.
    """
    key = _cache_key(latitude, longitude)

    cached = _weather_cache.get(key)
    if cached and (time.time() - cached[0]) < CACHE_TTL_SECONDS:
        return dict(cached[1])

    result = _fetch_live(latitude, longitude)
    _weather_cache[key] = (time.time(), result)
    return dict(result)


class RateLimitError(RuntimeError):
    """Open-Meteo answered 429 (daily or minutely request limit)."""


def _visual_crossing_key() -> str:
    # Read at call time: main.py runs load_dotenv() after importing us.
    return os.getenv("VISUAL_CROSSING_API_KEY", "").strip()


def _fetch_live(latitude: float, longitude: float) -> dict:
    """Live fetch: Open-Meteo first, Visual Crossing as the backup when a
    key is configured. Raises on failure — caller decides how to handle it."""
    global _open_meteo_paused_until
    vc_key = _visual_crossing_key()

    if vc_key and time.monotonic() < _open_meteo_paused_until:
        log.info("Open-Meteo: paused after a rate limit; using Visual Crossing")
        return _fetch_visual_crossing(latitude, longitude, vc_key)

    try:
        return _fetch_open_meteo(latitude, longitude)
    except Exception as exc:
        if not vc_key:
            raise
        if isinstance(exc, RateLimitError):
            _open_meteo_paused_until = time.monotonic() + OPEN_METEO_PAUSE_SECONDS
        log.warning("Open-Meteo failed (%s); falling back to Visual Crossing", type(exc).__name__)
        return _fetch_visual_crossing(latitude, longitude, vc_key)


def _build_result(temperature, humidity, wind_speed, rainfall_last_7_days_mm, daily_summary) -> dict:
    """Validates the current reading and packs the result dict, the same
    shape for either provider."""
    _validate_current_reading(temperature, humidity, wind_speed)
    if rainfall_last_7_days_mm < 0:
        raise ValueError(f"Implausible negative rainfall total: {rainfall_last_7_days_mm}mm")

    return {
        "temperature": round(temperature, 1),
        "humidity": round(humidity, 1),
        "rainfall_last_7_days_mm": round(rainfall_last_7_days_mm, 1),
        "wind_speed": round(wind_speed, 1),
        "_consecutive_conducive_days": _consecutive_days(daily_summary, _is_fungal_conducive),
        "_consecutive_heat_days": _consecutive_days(daily_summary, _is_hot_day),
        "_consecutive_dry_days": _consecutive_days(daily_summary, _is_dry_day),
        "_daily_summary": daily_summary,
    }


def _fetch_open_meteo(latitude: float, longitude: float) -> dict:
    """Calls Open-Meteo and builds the result dict. Raises on any failure
    or implausible data."""
    session = _build_session()
    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": "temperature_2m,relative_humidity_2m,wind_speed_10m",
        "hourly": "temperature_2m,relative_humidity_2m",
        "daily": "precipitation_sum",
        "past_days": 7,
        "forecast_days": 1,
        "wind_speed_unit": "ms",
        "timezone": "auto",
    }

    started = time.monotonic()
    log.info("Open-Meteo: requesting weather for %.2f,%.2f", latitude, longitude)
    try:
        response = session.get(OPEN_METEO_URL, params=params, timeout=HTTP_TIMEOUT)
        response.raise_for_status()
    except requests.exceptions.HTTPError as exc:
        status = exc.response.status_code if exc.response is not None else None
        body = exc.response.text[:200] if exc.response is not None else ""
        log.error(
            "Open-Meteo: HTTP %s after %.1fs: %s",
            status, time.monotonic() - started, body,
        )
        if status == 429:
            raise RateLimitError(
                "Weather provider rate limit reached. Try again shortly."
            ) from exc
        raise
    except requests.exceptions.RequestException as exc:
        log.error(
            "Open-Meteo: could not get a reply after %.1fs: %s: %s",
            time.monotonic() - started, type(exc).__name__, exc,
        )
        raise
    finally:
        session.close()
    log.info("Open-Meteo: HTTP %s in %.1fs", response.status_code, time.monotonic() - started)

    data = response.json()

    current = data["current"]
    temperature = current["temperature_2m"]
    humidity = current["relative_humidity_2m"]
    wind_speed = current["wind_speed_10m"]
    _validate_current_reading(temperature, humidity, wind_speed)

    daily_precip = data["daily"]["precipitation_sum"][:-1]  # drop today (partial day)
    rainfall_last_7_days_mm = sum(v for v in daily_precip if v is not None)

    _validate_hourly_arrays(data["hourly"])
    daily_summary = _build_daily_summary(data["hourly"], data["daily"])

    return _build_result(temperature, humidity, wind_speed, rainfall_last_7_days_mm, daily_summary)


def _fetch_visual_crossing(latitude: float, longitude: float, api_key: str) -> dict:
    """Backup provider. Visual Crossing's daily rows already carry the
    day's mean temperature and humidity, which is what _build_daily_summary
    derives from Open-Meteo's hourly data, so days-only data is enough."""
    # UTC today -8 .. +1 (10 days). The farm's local "today" is always
    # within a day of UTC's, so it is always in range (Visual Crossing
    # only sends currentConditions when the range covers the location's
    # today), and at least 7 full past days remain before it. Hourly data
    # is not requested, keeping each call ~10 records.
    utc_today = datetime.now(timezone.utc).date()
    start = (utc_today - timedelta(days=8)).isoformat()
    end = (utc_today + timedelta(days=1)).isoformat()
    url = f"{VISUAL_CROSSING_URL}/{latitude},{longitude}/{start}/{end}"
    params = {
        "key": api_key,
        "unitGroup": "metric",  # °C, mm, km/h
        "include": "days,current",
        "elements": "datetime,temp,humidity,precip,windspeed",
        "contentType": "json",
    }

    def redact(text: str) -> str:
        # requests puts the full URL, key included, in its error messages.
        return text.replace(api_key, "***")

    session = _build_session()
    started = time.monotonic()
    log.info("Visual Crossing: requesting weather for %.2f,%.2f", latitude, longitude)
    try:
        response = session.get(url, params=params, timeout=HTTP_TIMEOUT)
        response.raise_for_status()
    except requests.exceptions.HTTPError as exc:
        status = exc.response.status_code if exc.response is not None else None
        body = exc.response.text[:200] if exc.response is not None else ""
        log.error(
            "Visual Crossing: HTTP %s after %.1fs: %s",
            status, time.monotonic() - started, redact(body),
        )
        raise RuntimeError(f"Visual Crossing returned HTTP {status}") from None
    except requests.exceptions.RequestException as exc:
        log.error(
            "Visual Crossing: could not get a reply after %.1fs: %s: %s",
            time.monotonic() - started, type(exc).__name__, redact(str(exc)),
        )
        raise RuntimeError(f"Visual Crossing request failed: {type(exc).__name__}") from None
    finally:
        session.close()

    data = response.json()
    log.info("Visual Crossing: HTTP %s in %.1fs", response.status_code, time.monotonic() - started)

    tz_offset_hours = float(data.get("tzoffset") or 0)
    local_today = (datetime.now(timezone.utc) + timedelta(hours=tz_offset_hours)).date().isoformat()
    days = [d for d in data.get("days") or [] if d.get("datetime")]
    # Rows after local today are forecasts; never treat them as past.
    past_days = [d for d in days if d["datetime"] < local_today][-7:]
    today = next((d for d in days if d["datetime"] == local_today), None)

    current = data.get("currentConditions") or {}

    def current_value(field):
        value = current.get(field)
        if value is None and today is not None:
            value = today.get(field)
        if value is None:
            raise ValueError(f"Visual Crossing returned no current {field}")
        return value

    temperature = current_value("temp")
    humidity = current_value("humidity")
    wind_speed = current_value("windspeed") / 3.6  # km/h -> m/s, matching Open-Meteo

    daily_summary = [
        {
            "date": d["datetime"],
            "avg_temp": d["temp"],
            "avg_humidity": d["humidity"],
            "rainfall": d.get("precip") or 0,
        }
        for d in past_days
        if d.get("temp") is not None and d.get("humidity") is not None
    ]
    rainfall_last_7_days_mm = sum(d.get("precip") or 0 for d in past_days)

    return _build_result(temperature, humidity, wind_speed, rainfall_last_7_days_mm, daily_summary)


# ---------------------------------------------------------------------
# DAILY SUMMARY + CONSECUTIVE-DAY LOGIC (shared by all 3 risk types)
# ---------------------------------------------------------------------
def _build_daily_summary(hourly: dict, daily: dict, lookback_days: int = 7) -> list:
    """
    Combines hourly temp/humidity averages with the daily rainfall
    totals into one list of {date, avg_temp, avg_humidity, rainfall}
    dicts, sorted oldest -> newest, EXCLUDING today (incomplete day).
    """
    times = hourly["time"]
    temps = hourly["temperature_2m"]
    humidities = hourly["relative_humidity_2m"]

    daily_temps = defaultdict(list)
    daily_humidities = defaultdict(list)
    for t, temp, hum in zip(times, temps, humidities):
        date_str = t.split("T")[0]
        if temp is not None:
            daily_temps[date_str].append(temp)
        if hum is not None:
            daily_humidities[date_str].append(hum)

    all_dates_sorted = sorted(daily_temps.keys())
    if not all_dates_sorted:
        return []

    today_str = all_dates_sorted[-1]
    past_full_dates = [d for d in all_dates_sorted if d != today_str][-lookback_days:]

    # Map rainfall totals (from the `daily` block) to the same dates.
    # Open-Meteo's daily.time array should line up with past_days+forecast_days.
    daily_dates = daily.get("time", [])
    daily_rain = daily.get("precipitation_sum", [])
    rain_by_date = dict(zip(daily_dates, daily_rain))

    summary = []
    for date_str in past_full_dates:
        if not daily_temps[date_str] or not daily_humidities[date_str]:
            continue
        summary.append({
            "date": date_str,
            "avg_temp": sum(daily_temps[date_str]) / len(daily_temps[date_str]),
            "avg_humidity": sum(daily_humidities[date_str]) / len(daily_humidities[date_str]),
            "rainfall": rain_by_date.get(date_str, 0) or 0,
        })
    return summary


def _is_fungal_conducive(day: dict) -> bool:
    return (15 <= day["avg_temp"] <= 30) and (day["avg_humidity"] >= 80)


def _is_hot_day(day: dict) -> bool:
    return day["avg_temp"] > 35


def _is_dry_day(day: dict) -> bool:
    return day["rainfall"] < 1


def _consecutive_days(daily_summary: list, predicate, lookback_days: int = 3) -> int:
    """Counts how many of the most recent `lookback_days` full days, in
    a row (most recent first), satisfy `predicate`. Stops at the first
    day that doesn't qualify."""
    recent = daily_summary[-lookback_days:]
    consecutive = 0
    for day in reversed(recent):
        if predicate(day):
            consecutive += 1
        else:
            break
    return consecutive


# ---------------------------------------------------------------------
# RISK RULES
# ---------------------------------------------------------------------
def assess_risk(
    temperature: float,
    humidity: float,
    rainfall_7d: float,
    consecutive_conducive_days: int = 0,
    consecutive_heat_days: int = 0,
    consecutive_dry_days: int = 0,
) -> dict:
    """
    IMPROVED DEFAULT thresholds — still PLACEHOLDERS pending your
    biotech-validated numbers. All three risk types now consider both
    today's snapshot AND recent multi-day trends, since sustained
    conditions matter more than a single reading for all of them:

    - Fungal: needs sustained humidity + moderate temp over days to
      establish, not just one humid moment.
    - Heat stress: cumulative heat exposure over consecutive hot days
      causes more crop damage than one hot day.
    - Drought: consecutive dry days is a stronger signal than a 7-day
      rainfall sum alone (a sum can hide "one shower, then bone dry").
    """
    # Fungal disease risk
    today_very_humid = (15 <= temperature <= 30) and humidity >= 85
    if today_very_humid or consecutive_conducive_days >= 3:
        fungal_disease_risk = "High"
        if today_very_humid:
            fungal_disease_reason = (
                f"Today's temperature ({temperature}°C) and humidity ({humidity}%) both fall in the "
                f"fungal-conducive range (15-30°C, humidity 85% or higher)."
            )
        else:
            fungal_disease_reason = (
                f"The last {consecutive_conducive_days} days in a row have had conducive conditions "
                f"(15-30°C, humidity 80% or higher), long enough for fungal pathogens to establish."
            )
    elif humidity >= 65 or consecutive_conducive_days >= 1:
        fungal_disease_risk = "Moderate"
        if humidity >= 65:
            fungal_disease_reason = (
                f"Humidity is {humidity}%, above the 65% threshold that raises fungal risk, though "
                f"today's temperature/humidity combination isn't in the high-risk range."
            )
        else:
            fungal_disease_reason = (
                f"{consecutive_conducive_days} of the last 3 days had fungal-conducive conditions "
                f"(15-30°C, humidity 80% or higher)."
            )
    else:
        fungal_disease_risk = "Low"
        fungal_disease_reason = (
            f"Humidity ({humidity}%) is below the 65% risk threshold and no day in the last 3 was "
            f"fungal-conducive."
        )

    # Heat stress risk
    if temperature > 40 or consecutive_heat_days >= 3:
        heat_stress_risk = "High"
        if temperature > 40:
            heat_stress_reason = f"Current temperature ({temperature}°C) exceeds 40°C, the high heat-stress threshold."
        else:
            heat_stress_reason = (
                f"The last {consecutive_heat_days} days in a row averaged above 35°C, indicating "
                f"sustained heat exposure."
            )
    elif temperature > 35 or consecutive_heat_days >= 1:
        heat_stress_risk = "Moderate"
        if temperature > 35:
            heat_stress_reason = f"Current temperature ({temperature}°C) exceeds 35°C, the moderate heat-stress threshold."
        else:
            heat_stress_reason = f"{consecutive_heat_days} of the last 3 days averaged above 35°C."
    else:
        heat_stress_risk = "Low"
        heat_stress_reason = (
            f"Current temperature ({temperature}°C) is at or below 35°C and no recent day averaged "
            f"above that threshold."
        )

    # Drought risk
    if rainfall_7d < 10 or consecutive_dry_days >= 5:
        drought_risk = "High"
        if rainfall_7d < 10:
            drought_reason = f"Only {rainfall_7d}mm of rain fell in the last 7 days, below the 10mm high-drought threshold."
        else:
            # NOTE: consecutive_dry_days can currently reach at most 3 (see
            # _consecutive_days' lookback_days default below), so this branch
            # is unreachable as written -- flagged, not fixed, since changing
            # the threshold changes real behavior and needs a call on intent.
            drought_reason = (
                f"{consecutive_dry_days} of the last 3 days in a row were dry (under 1mm each), "
                f"indicating sustained drought."
            )
    elif rainfall_7d < 25 or consecutive_dry_days >= 3:
        drought_risk = "Moderate"
        if rainfall_7d < 25:
            drought_reason = f"{rainfall_7d}mm of rain fell in the last 7 days, below the 25mm moderate-drought threshold."
        else:
            drought_reason = (
                f"All of the last 3 days were dry (under 1mm rain each), even though the 7-day total "
                f"({rainfall_7d}mm) is at or above 25mm."
            )
    else:
        drought_risk = "Low"
        drought_reason = (
            f"{rainfall_7d}mm of rain fell in the last 7 days, at or above the 25mm threshold, with "
            f"no sustained dry streak."
        )

    return {
        "fungal_disease_risk": fungal_disease_risk,
        "fungal_disease_reason": fungal_disease_reason,
        "heat_stress_risk": heat_stress_risk,
        "heat_stress_reason": heat_stress_reason,
        "drought_risk": drought_risk,
        "drought_reason": drought_reason,
    }
