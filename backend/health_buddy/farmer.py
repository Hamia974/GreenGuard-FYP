"""What a farmer sees of the Health buddy, one farm at a time.

No AI runs here. It reads the alerts the Health buddy saved, the run log (its
checks, step by step) and the dates of the tests it reads. Every timeline step
comes from a real event in a run; nothing is simulated.
"""

import json
import re
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from django.utils import timezone

from ai_services.groq_keys import groq_keys

from farms.models import Farm
from module2.models import Module2Analysis
from notifications.models import Notification
from predictions.models import Prediction

from . import runlog
from .data import _leaf_outcome
from .tools import ALERT_PREFIX, NEXT_STEPS

# The daily check runs at 07:00 Pakistan time (Windows Task Scheduler for now;
# a server cron job after deployment). Change both together.
DAILY_CHECK_AT = time(7, 0)
DAILY_CHECK_TZ = ZoneInfo("Asia/Karachi")

# Older than this, a test is suggested again.
SOIL_FRESH_DAYS = 30
LEAF_FRESH_DAYS = 14

# The timeline, in the order it is shown. Each step is matched to real run events below.
STEPS = ["triggered", "farm", "weather", "soil", "leaf", "evaluate", "assessment", "validate", "push"]
TOOL_STEP = {"get_weather": "weather", "get_latest_soil_test": "soil", "get_latest_leaf_tests": "leaf"}


def _parse(moment: str):
    return datetime.fromisoformat(moment)


def next_daily_check() -> str:
    now = timezone.now().astimezone(DAILY_CHECK_TZ)
    at = datetime.combine(now.date(), DAILY_CHECK_AT, tzinfo=DAILY_CHECK_TZ)
    if at <= now:
        at += timedelta(days=1)
    return at.isoformat()


def agent_status() -> dict:
    """Operational / processing / unavailable: about the agent, not about any farm."""
    running = runlog.running_run()
    if running:
        return {"state": "processing", "reason": None}
    if not groq_keys():
        return {"state": "unavailable", "reason": "not_configured"}
    last = next(iter(runlog.list_runs(limit=1)), None)
    if last and last.get("error") and ("API key" in last["error"] or "reach Groq" in last["error"]):
        return {"state": "unavailable", "reason": "service"}
    return {"state": "operational", "reason": None}


# ---------- runs that looked at this farm ----------
def _covers(run: dict, user_id: str, farm_id: str) -> bool:
    if run.get("dry_run") or run.get("farm_id") not in (None, farm_id):
        return False
    # The farmer's own check counts from its first moment, before any step is written.
    if run.get("for_user") == user_id:
        return True
    mine = [event for event in run.get("events", []) if event.get("farmer_id") == user_id]
    # Runs that check one farm at a time say which farm; then only a farm that was really
    # checked counts (not one added later, or one the run never reached).
    if any(event.get("for_farm") for event in mine):
        return any(event.get("for_farm") == farm_id for event in mine)
    return bool(mine)


def _recent_runs(limit: int = 60) -> list[dict]:
    return [run for run in (runlog._load(path) for path in runlog._recent_files(limit)) if run]


def _runs_for_farm(user_id: str, farm_id: str, limit: int = 60, recent: list[dict] | None = None) -> list[dict]:
    return [run for run in (recent if recent is not None else _recent_runs(limit)) if _covers(run, user_id, farm_id)]


def _farm_events(run: dict, user_id: str, farm_id: str) -> list[dict]:
    """This farmer's events in a run, without steps about their other farms."""
    events = []
    farm_of_call = {}
    for event in run.get("events", []):
        if event.get("farmer_id") != user_id and event["kind"] != "run_start":
            continue
        # Each farm has its own check in a full run: leave out the checks of the farmer's other farms.
        if event.get("for_farm") not in (None, farm_id):
            continue
        kind = event["kind"]
        if kind in ("tool_call", "tool_result"):
            key = (event.get("step"), event.get("tool"))
            if kind == "tool_call":
                try:
                    farm_of_call[key] = str(json.loads(event.get("args") or "{}").get("farm_id") or "")
                except ValueError:
                    farm_of_call[key] = ""
            called_for = farm_of_call.get(key, "")
            if called_for and called_for != farm_id:
                continue
        if kind == "alert" and event.get("farm_id") not in (None, farm_id):
            continue
        events.append(event)
    return events


def timeline(run: dict, user_id: str, farm_id: str) -> dict:
    """The run as the nine steps the farmer sees, each with its real state and time."""
    events = _farm_events(run, user_id, farm_id)
    single_farm = run.get("farm_id") == farm_id
    done = {}  # step -> {"at", "detail"}

    def mark(step, event, detail=None):
        done.setdefault(step, {"at": event["at"], "detail": detail})

    failed_error = None
    sent_alert = None
    refused = None
    for event in events:
        kind = event["kind"]
        if kind == "run_start":
            mark("triggered", event, run.get("trigger"))
        elif kind == "farmer_start":
            mark("farm", event)
        elif kind == "tool_result" and event.get("tool") in TOOL_STEP:
            mark(TOOL_STEP[event["tool"]], event, event.get("summary"))
        elif kind == "tool_result" and event.get("tool") == "get_recent_alerts":
            mark("validate", event, event.get("summary"))
        elif kind == "tool_result" and event.get("tool") == "send_alert" and str(event.get("summary", "")).startswith("Error"):
            refused = event.get("summary", "")[len("Error: "):]
        elif kind == "think":
            # The latest thought: the weighing that came after the reads.
            done["evaluate_started"] = {"at": event["at"], "detail": None}
        elif kind == "alert":
            sent_alert = event
        elif kind == "farmer_error":
            failed_error = event.get("error")
        elif kind == "farmer_done":
            if not failed_error:
                done["evaluate"] = done.get("evaluate_started") or {"at": event["at"], "detail": None}
                # A summary that covers several farms is only shown when it was about this farm alone.
                one_farm = single_farm or event.get("for_farm") == farm_id
                mark("assessment", event, event.get("summary") if one_farm else None)

    run_finished = run["status"] != "running"
    if sent_alert:
        push = sent_alert.get("push") or {}
        done["validate"] = {"at": sent_alert["at"], "detail": "accepted"}
        if push.get("sent"):
            done["push"] = {"at": sent_alert["at"], "detail": f"sent:{push['sent']}"}
        else:
            push_state = "no_devices" if not push.get("devices") else "failed"
            done["push"] = {"at": sent_alert["at"], "detail": push_state}
    elif refused and "validate" in done:
        done["validate"]["detail"] = "refused"

    steps = []
    current_found = False
    error = failed_error or (run.get("error") if run["status"] in ("error", "stopped") else None)
    if run["status"] == "stopped" and not error:
        error = "The check stopped before it finished."
    for name in STEPS:
        item = done.get(name)
        if item:
            state = "completed"
        elif not run_finished and not current_found:
            state = "in_progress"
            current_found = True
            item = done.get("evaluate_started") if name == "evaluate" else None
        elif not run_finished:
            state = "pending"
        elif error and not current_found:
            state = "failed"
            current_found = True
        else:
            state = "skipped"
        # A finished run that needed no alert: validation and push were not needed.
        if run_finished and not error and not sent_alert and name in ("push",):
            state = "skipped"
        steps.append(
            {
                "step": name,
                "state": state,
                "at": (item or {}).get("at"),
                "detail": (item or {}).get("detail"),
            }
        )

    if run_finished:
        status = "failed" if error else "completed"
    else:
        status = "running"
    return {
        "run_id": run["run_id"],
        "status": status,
        "trigger": run.get("trigger"),
        "started_at": run["started_at"],
        "finished_at": run.get("finished_at"),
        "alert_sent": bool(sent_alert),
        "error": error,
        "steps": steps,
    }


# ---------- trends: what the farmer's charts draw ----------
TREND_DAYS = 14
# Older run logs only have the one-line summary; their levels are read back from it.
_SUMMARY_RISKS = re.compile(r"risks: fungal disease (\w+), heat stress (\w+), drought (\w+)")
_SUMMARY_TOMORROW = re.compile(r"tomorrow: fungal disease (\w+), heat stress (\w+), drought (\w+)")
_SUMMARY_READING = re.compile(r"Today: (-?[\d.]+)[^,]*, humidity (-?[\d.]+)%, rain 7d (-?[\d.]+) mm")


def _local_day(moment) -> str:
    when = _parse(moment) if isinstance(moment, str) else moment
    return when.astimezone(DAILY_CHECK_TZ).date().isoformat()


def _risk_levels(event: dict) -> dict | None:
    risks = event.get("risks")
    if isinstance(risks, dict) and all(risks.get(k) for k in ("fungal", "heat", "drought")):
        return {k: risks[k] for k in ("fungal", "heat", "drought")}
    found = _SUMMARY_RISKS.search(str(event.get("summary") or ""))
    if found:
        return dict(zip(("fungal", "heat", "drought"), found.groups()))
    return None


def _reading(event: dict) -> dict | None:
    """The measured weather of one get_weather call: temperature (C), humidity (%) and the
    rain of the last 7 days (mm), as the Weather Module returned them."""
    reading = event.get("reading")
    if isinstance(reading, dict) and reading.get("temperature") is not None:
        return {k: reading.get(k) for k in ("temperature", "humidity", "rain_7d")}
    found = _SUMMARY_READING.search(str(event.get("summary") or ""))
    if found:
        return dict(zip(("temperature", "humidity", "rain_7d"), (float(v) for v in found.groups())))
    return None


def _forecast(event: dict) -> dict | None:
    """What the Weather Module predicted for the day after this reading: its three risk
    levels (and the forecast weather, on newer logs)."""
    tomorrow = event.get("tomorrow") if isinstance(event.get("tomorrow"), dict) else {}
    risks = tomorrow.get("risks") if isinstance(tomorrow.get("risks"), dict) else {}
    if not all(risks.get(k) for k in ("fungal", "heat", "drought")):
        found = _SUMMARY_TOMORROW.search(str(event.get("summary") or ""))
        risks = dict(zip(("fungal", "heat", "drought"), found.groups())) if found else {}
    if not risks and tomorrow.get("temperature") is None:
        return None
    next_day = _parse(event["at"]).astimezone(DAILY_CHECK_TZ).date() + timedelta(days=1)
    return {
        "for_day": next_day.isoformat(),
        "temperature": tomorrow.get("temperature"),
        "humidity": tomorrow.get("humidity"),
        "rain_mm": tomorrow.get("rain_mm"),
        "risks": risks or None,
    }


def trends(user, farm: Farm, runs: list[dict], alerts_since) -> dict:
    user_id, farm_id = str(user.id), str(farm.id)

    # The weather on each day the Health buddy read it (latest reading of the day), and
    # tomorrow's forecast from the newest reading.
    by_day = {}
    forecast = None
    for run in reversed(runs):  # oldest first, so a later reading replaces an earlier one
        for event in _farm_events(run, user_id, farm_id):
            if event["kind"] == "tool_result" and event.get("tool") == "get_weather":
                levels = _risk_levels(event)
                reading = _reading(event)
                if levels or reading:
                    by_day[_local_day(event["at"])] = {"at": event["at"], **(levels or {}), **(reading or {})}
                if levels or reading:
                    forecast = _forecast(event)
    weather = [by_day[day] for day in sorted(by_day)][-TREND_DAYS:]

    # The last 14 days: alert sent, checked with nothing to report, or not checked.
    today = timezone.now().astimezone(DAILY_CHECK_TZ).date()
    days = [(today - timedelta(days=offset)).isoformat() for offset in range(TREND_DAYS - 1, -1, -1)]
    alert_days = {_local_day(a.created_at) for a in alerts_since}
    checked_days = {
        _local_day(r["finished_at"])
        for r in runs
        if r.get("finished_at") and timeline(r, user_id, farm_id)["status"] == "completed"
    }
    watch = [
        {"day": day, "status": "needs_look" if day in alert_days else "clear" if day in checked_days else "none"}
        for day in days
    ]

    soil = [
        {
            "at": a.created_at.isoformat(),
            "score": (a.response_payload or {}).get("overall_soil_health_score"),
            "label": (a.response_payload or {}).get("overall_soil_health_label"),
        }
        for a in reversed(list(Module2Analysis.objects.filter(farm=farm).order_by("-created_at")[:12]))
    ]
    leaf = []
    for prediction in reversed(list(Prediction.objects.filter(farm=farm).order_by("-created_at")[:20])):
        outcome = _leaf_outcome(prediction)
        leaf.append({"at": prediction.created_at.isoformat(), "outcome": outcome["outcome"], "disease": outcome["disease"]})

    # What it told the farmer, dated, so the charts can mark each suggestion.
    suggestions = []
    for alert in Notification.objects.filter(user=user, title__startswith=f"{ALERT_PREFIX} · {farm.farm_name}:").order_by(
        "-created_at"
    )[:20]:
        parts = _alert_parts(user_id, farm_id, alert.title, runs)
        step = parts["next_step"] if parts and parts["next_step"] in NEXT_STEPS else None
        suggestions.append({"at": alert.created_at.isoformat(), "title": alert.title.split(":", 1)[-1].strip(), "next_step": step})

    return {
        "watch": watch,
        "weather": weather,
        "forecast": forecast,
        "soil": [p for p in soil if p["score"] is not None],
        "leaf": leaf,
        "suggestions": list(reversed(suggestions)),
    }


def live_calls(run: dict | None, user_id: str, farm_id: str) -> dict:
    """The tools the agent called in this run for this farm, in order, each with the answer it got."""
    if not run:
        return {"run_id": None, "thinking": False, "calls": []}
    events = _farm_events(run, user_id, farm_id)
    calls = []
    for event in events:
        if event["kind"] == "tool_call":
            calls.append({"tool": event.get("tool"), "at": event["at"], "state": "calling", "answer": None})
        elif event["kind"] == "tool_result":
            call = next((c for c in reversed(calls) if c["tool"] == event.get("tool") and c["state"] == "calling"), None)
            if call:
                call.update(state="done", answer=event.get("summary"), done_at=event["at"])
        elif event["kind"] == "alert" and calls and calls[-1]["tool"] == "send_alert":
            calls[-1]["answer"] = event.get("title", "").split(":", 1)[-1].strip() or calls[-1]["answer"]
    running = run.get("status") == "running"
    last = next((e["kind"] for e in reversed(events) if e["kind"] not in ("alert",)), None)
    # Between a tool's answer and its next move, the model is thinking.
    thinking = running and last in ("run_start", "farmer_start", "tool_result", "think") and not any(
        c["state"] == "calling" for c in calls
    )
    return {"run_id": run["run_id"], "thinking": thinking, "calls": calls}


# ---------- the farm ----------
def _alert_parts(user_id: str, farm_id: str, title: str, runs: list[dict]) -> dict | None:
    for run in runs:
        for event in run.get("events", []):
            if (
                event["kind"] == "alert"
                and event.get("farmer_id") == user_id
                and event.get("title") == title
                and event.get("noticed")
            ):
                return {"noticed": event["noticed"], "why": event.get("why"), "next_step": event.get("next_step")}
    return None


def _evidence(run: dict | None, user_id: str, farm_id: str) -> dict:
    """What the agent actually read about this farm in that run (its own summaries)."""
    found = {}
    if run:
        for event in _farm_events(run, user_id, farm_id):
            if event["kind"] == "tool_result" and event.get("tool") in TOOL_STEP:
                found.setdefault(TOOL_STEP[event["tool"]], {"at": event["at"], "summary": event.get("summary")})
    return found


def _last_check_at(runs: list[dict], user_id: str, farm_id: str) -> str | None:
    last_ok = next((r for r in runs if timeline(r, user_id, farm_id)["status"] == "completed"), None)
    return last_ok["finished_at"] if last_ok else None


def _current_alert(alerts: list, last_check_at: str | None):
    """The newest alert, if it came within a day of the last check: the farm still needs a look."""
    since = (_parse(last_check_at) if last_check_at else timezone.now()) - timedelta(hours=24)
    return alerts[0] if alerts and alerts[0].created_at >= since else None


def _health(current, last_check_at: str | None) -> str:
    if current:
        return "needs_look"
    return "clear" if last_check_at else "not_checked"


def farm_statuses(user, farms: list[Farm]) -> list[dict]:
    """Every farm at a glance, for the farmer's overview: its state after its last check."""
    user_id = str(user.id)
    recent = _recent_runs()
    statuses = []
    for farm in farms:
        farm_id = str(farm.id)
        last_check_at = _last_check_at(_runs_for_farm(user_id, farm_id, recent=recent), user_id, farm_id)
        latest = list(
            Notification.objects.filter(user=user, title__startswith=f"{ALERT_PREFIX} · {farm.farm_name}:")
            .order_by("-created_at")[:1]
        )
        current = _current_alert(latest, last_check_at)
        statuses.append(
            {
                "farm_id": farm_id,
                "farm_name": farm.farm_name,
                "health": _health(current, last_check_at),
                "last_check_at": last_check_at,
                "alert_title": current.title.split(":", 1)[-1].strip() if current else None,
            }
        )
    return statuses


def farm_detail(user, farm: Farm) -> dict:
    user_id, farm_id = str(user.id), str(farm.id)
    runs = _runs_for_farm(user_id, farm_id)
    last_check_at = _last_check_at(runs, user_id, farm_id)

    alerts = list(
        Notification.objects.filter(user=user, title__startswith=f"{ALERT_PREFIX} · {farm.farm_name}:")
        .order_by("-created_at")[:5]
    )
    current = _current_alert(alerts, last_check_at)

    recent_alerts = list(
        Notification.objects.filter(
            user=user,
            title__startswith=f"{ALERT_PREFIX} · {farm.farm_name}:",
            created_at__gte=timezone.now() - timedelta(days=TREND_DAYS),
        )
    )

    soil = Module2Analysis.objects.filter(farm=farm).order_by("-created_at").first()
    leaf = Prediction.objects.filter(farm=farm).order_by("-created_at").first()
    soil_info = leaf_info = None
    if soil:
        result = soil.response_payload or {}
        soil_info = {
            "tested_on": soil.created_at.isoformat(),
            "age_days": (timezone.now() - soil.created_at).days,
            "crop": (soil.request_payload or {}).get("crop"),
            "score": result.get("overall_soil_health_score"),
            "label": result.get("overall_soil_health_label"),
        }
    if leaf:
        outcome = _leaf_outcome(leaf)
        leaf_info = {
            "tested_on": leaf.created_at.isoformat(),
            "age_days": outcome["age_days"],
            "outcome": outcome["outcome"],
            "disease": outcome["disease"],
            "crop": outcome["crop"],
        }

    suggest = []
    if soil_info is None or soil_info["age_days"] > SOIL_FRESH_DAYS:
        suggest.append("soil")
    if leaf_info is None or leaf_info["age_days"] > LEAF_FRESH_DAYS:
        suggest.append("leaf")

    health = _health(current, last_check_at)

    observation = None
    if current:
        alert_run = next(
            (r for r in runs if any(e["kind"] == "alert" and e.get("title") == current.title for e in r.get("events", []))),
            None,
        )
        parts = _alert_parts(user_id, farm_id, current.title, runs)
        observation = {
            "title": current.title.split(":", 1)[-1].strip(),
            "message": current.message,
            "noticed": parts["noticed"] if parts else None,
            "why": parts["why"] if parts else None,
            "next_step": parts["next_step"] if parts and parts["next_step"] in NEXT_STEPS else None,
            "sent_at": current.created_at.isoformat(),
            "evidence": _evidence(alert_run, user_id, farm_id),
        }

    return {
        "farm_id": farm_id,
        "farm_name": farm.farm_name,
        "address": farm.address,
        "crop": (soil_info or {}).get("crop") or (leaf_info or {}).get("crop"),
        "health": health,
        "last_check_at": last_check_at,
        "observation": observation,
        "alerts": [
            {"title": a.title.split(":", 1)[-1].strip(), "message": a.message, "sent_at": a.created_at.isoformat()}
            for a in alerts
        ],
        "soil": soil_info,
        "leaf": leaf_info,
        "suggest": suggest,
        "trends": trends(user, farm, runs, recent_alerts),
        "latest_run": timeline(runs[0], user_id, farm_id) if runs else None,
        "live": live_calls(runs[0] if runs else None, user_id, farm_id),
        "runs": [
            {
                "run_id": r["run_id"],
                "started_at": r["started_at"],
                "trigger": r.get("trigger"),
                "status": timeline(r, user_id, farm_id)["status"],
            }
            for r in runs[:8]
        ],
    }


def overview_for(user, farm_id: str | None) -> dict:
    farms = list(Farm.objects.filter(user=user).order_by("created_at"))
    selected = next((f for f in farms if str(f.id) == farm_id), None) or (farms[0] if farms else None)
    return {
        "agent": agent_status(),
        "next_check_at": next_daily_check(),
        # Each farm's state after its last check, so all of them can be seen at once.
        "farms": farm_statuses(user, farms),
        "farm": farm_detail(user, selected) if selected else None,
    }


def summary_for(user) -> dict:
    """For the badge in the app's top bar: how many farms it watches, how many need a look, is it checking now."""
    user_id = str(user.id)
    farms = list(Farm.objects.filter(user=user))
    since = timezone.now() - timedelta(hours=24)
    alert_titles = list(
        Notification.objects.filter(user=user, title__startswith=ALERT_PREFIX, created_at__gte=since).values_list(
            "title", flat=True
        )
    )
    needs_look = sum(
        1 for farm in farms if any(t.startswith(f"{ALERT_PREFIX} · {farm.farm_name}:") for t in alert_titles)
    )
    running = runlog.running_run()
    checking = bool(
        running
        and (
            running.get("for_user") == user_id
            or any(event.get("farmer_id") == user_id for event in (runlog.read_run(running["run_id"]) or {}).get("events", []))
        )
    )
    last = runlog.last_check_for(user_id)
    return {
        "farms": len(farms),
        "needs_look": needs_look,
        "checking": checking,
        "last_check_at": last["at"] if last else None,
        "next_check_at": next_daily_check(),
    }


def run_timeline_for(user, farm_id: str, run_id: str) -> dict | None:
    """One past run, for the farmer's run history; only runs that looked at their own farm."""
    if not Farm.objects.filter(user=user, id=farm_id).exists():
        return None
    run = runlog.read_run(run_id)
    if not run or not _covers(run, str(user.id), farm_id):
        return None
    return timeline(run, str(user.id), farm_id)
