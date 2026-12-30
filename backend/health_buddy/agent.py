"""The Health buddy agent: Groq-hosted model + GreenGuard's own tools.

For one farmer, the model decides which farms and which data to look at,
reasons across the weather, the latest soil test and the latest leaf tests,
and sends an alert only when something needs attention. The tool loop is
written out here (Groq's chat completions API with function calling).
"""

import logging
import os
import time
from dataclasses import dataclass, field

import groq
from django.conf import settings
from django.db import close_old_connections

from .summaries import summarize_tool_result, weather_snapshot
from .tools import TOOL_SPECS, HealthBuddyTools

logger = logging.getLogger(__name__)

MAX_STEPS = 12
# Groq's free tier limits tokens per minute; on a 429 wait and try again.
RATE_LIMIT_RETRIES = 3
RATE_LIMIT_WAIT_MAX = 60

SYSTEM_PROMPT = """You are Green Guard's Health buddy, a careful helper for a small farmer in Pakistan.

Your job: look at each of this farmer's farms and decide whether anything needs their attention in the next day or two. If it does, send one short alert for that farm. If nothing needs attention, send nothing - silence is a good result.

How to work:
1. Call list_farms, then get_recent_alerts.
2. For each farm, call get_weather, get_latest_soil_test and get_latest_leaf_tests.
3. Reason across the three together. Useful patterns:
   - A disease was found recently and tomorrow's fungal risk is Moderate or High: suggest checking that crop again with a leaf test.
   - The last leaf test could not tell, or had photo warnings: suggest a new photo in daylight.
   - Soil moisture was below its ideal range and drought risk is Moderate or High: say so and suggest checking the soil again.
   - Heat stress is High: say so plainly.
   - The soil test is older than 60 days, or there is none: suggest a soil test, only if something else makes it relevant now.
   - Data is old: say how old it is ("your leaf test from 12 days ago").
4. Do not send an alert that repeats one from the last 3 days unless something has changed.

Rules you must follow:
- Use only what the tools return. Never invent readings, dates, diseases or risk levels.
- Never change or second-guess a module's result. Never diagnose a disease yourself.
- Never give farming advice of your own: no pesticide, fungicide, fertilizer, product, chemical, dose, watering or irrigation advice. The ONLY next steps you may suggest are exactly these: do a leaf test, take a new leaf photo, do a soil test, look closely at the crop, or talk to the local agriculture officer.
- When you mention a test result, say how old it is ("your soil test from 17 days ago").
- Alerts are in simple English a farmer can read quickly. Title: a few words. noticed: what you saw, with how old each test is. why_it_matters: one short sentence. next_step: pick one from the list send_alert offers (it maps to the steps above).
- Call send_alert at most once per farm. If send_alert returns an error, do not try again for that farm.

Example of a good alert:
title: Dry soil and high drought risk
noticed: Your soil test from 17 days ago showed moisture at 30%, below the 50-75% your crop needs, and drought risk is high today and tomorrow.
why_it_matters: Dry soil can stress the crop.
next_step: soil_test

When you are done, reply with one line per farm: the farm name, whether you sent an alert, and the reason in a few words."""


def groq_keys() -> list[str]:
    """The Groq keys to try, in order: GROQ_API_KEY, then GROQ_API_KEY_BACKUP if set."""
    keys = []
    for name in ("GROQ_API_KEY", "GROQ_API_KEY_BACKUP"):
        key = (os.environ.get(name) or "").strip()
        if key and key not in keys:
            keys.append(key)
    return keys


# Which key last worked, so later farms in the same run start from it.
_working_key = 0


class GroqClients:
    """The main key, and the backup when the main one is refused (expired, revoked or out of quota)."""

    def __init__(self, keys: list[str]):
        if not keys:
            raise groq.GroqError("No Groq API key is set.")
        self.keys = keys
        self.index = _working_key if _working_key < len(keys) else 0
        self.client = groq.Groq(api_key=keys[self.index])

    def switch(self) -> bool:
        """Move to the other key; False when there is none left to try."""
        global _working_key
        others = [i for i in range(len(self.keys)) if i != self.index]
        if not others:
            return False
        self.index = others[0]
        _working_key = self.index
        self.client = groq.Groq(api_key=self.keys[self.index])
        logger.warning("Health buddy: a Groq key was refused; switching to the %s key.", "backup" if self.index else "main")
        return True


def _complete(clients: GroqClients, **params):
    """One chat completion. If the key is refused or its quota is used up, try the other key once."""
    tried = 1
    while True:
        try:
            return _complete_once(clients.client, **params)
        except (groq.AuthenticationError, groq.PermissionDeniedError, groq.RateLimitError):
            if tried >= len(clients.keys) or not clients.switch():
                raise
            tried += 1


def _complete_once(client, **params):
    """One chat completion, waiting out Groq's free-tier rate limit a few times."""
    for attempt in range(RATE_LIMIT_RETRIES + 1):
        try:
            return client.chat.completions.create(**params)
        except groq.RateLimitError as exc:
            if attempt == RATE_LIMIT_RETRIES:
                raise
            try:
                wait = float(exc.response.headers.get("retry-after", "20"))
            except (TypeError, ValueError):
                wait = 20.0
            wait = min(max(wait, 2.0), RATE_LIMIT_WAIT_MAX)
            logger.info("Groq rate limit reached; waiting %.0f s before trying again.", wait)
            time.sleep(wait)
    raise RuntimeError("unreachable")


@dataclass
class BuddyResult:
    user_email: str
    alerts: list = field(default_factory=list)
    summary: str = ""
    steps: int = 0
    error: str | None = None


def run_for_user(
    user,
    *,
    dry_run: bool = False,
    only_farm_id: str | None = None,
    model: str | None = None,
    recorder=None,
) -> BuddyResult:
    """Run the Health buddy once for one farmer.

    With a recorder (health_buddy.runlog.RunRecorder), every step is written
    down as it happens, for the admin's live monitor.
    """
    tools = HealthBuddyTools(user, dry_run=dry_run, only_farm_id=only_farm_id)
    result = BuddyResult(user_email=user.email)
    farmer = user.full_name or user.email

    def record(kind: str, **data):
        if recorder is not None:
            # A one-farm check says which farm, so each farm's timeline shows only its own steps.
            scope = {"for_farm": str(only_farm_id)} if only_farm_id else {}
            recorder.event(kind, farmer=farmer, farmer_id=str(user.id), **scope, **data)

    if not tools.farms:
        result.summary = "No farms."
        return result
    if only_farm_id and len(tools.farms) == 1:
        record("farmer_start", farms=1, farm=next(iter(tools.farms.values())).farm_name)
    else:
        record("farmer_start", farms=len(tools.farms))

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": "Check my farms now."},
    ]

    try:
        # GROQ_API_KEY from the environment, with GROQ_API_KEY_BACKUP as the fallback.
        client = GroqClients(groq_keys())
        for step in range(1, MAX_STEPS + 1):
            result.steps = step
            response = _complete(
                client,
                model=model or settings.HEALTH_BUDDY_MODEL,
                messages=messages,
                tools=TOOL_SPECS,
                tool_choice="auto",
                temperature=0.2,
                max_completion_tokens=2048,
            )
            reply = response.choices[0].message
            # A long wait for Groq can leave a dead database connection behind.
            close_old_connections()
            # The model's own reasoning (some Groq models return it) and any text it wrote.
            thought = (getattr(reply, "reasoning", None) or "").strip()
            if thought or (reply.content or "").strip():
                record("think", step=step, reasoning=thought[:1500], text=(reply.content or "").strip()[:1500])
            if not reply.tool_calls:
                result.summary = (reply.content or "").strip()
                break

            messages.append(
                {
                    "role": "assistant",
                    "content": reply.content or "",
                    "tool_calls": [
                        {
                            "id": call.id,
                            "type": "function",
                            "function": {"name": call.function.name, "arguments": call.function.arguments},
                        }
                        for call in reply.tool_calls
                    ],
                }
            )
            for call in reply.tool_calls:
                record("tool_call", step=step, tool=call.function.name, args=call.function.arguments)
                sent_before = len(tools.sent)
                output = tools.run(call.function.name, call.function.arguments)
                messages.append({"role": "tool", "tool_call_id": call.id, "content": output})
                record(
                    "tool_result",
                    step=step,
                    tool=call.function.name,
                    summary=summarize_tool_result(call.function.name, output),
                    **weather_snapshot(call.function.name, call.function.arguments, output),
                )
                for alert in tools.sent[sent_before:]:
                    record(
                        "alert",
                        farm=alert["farm"],
                        title=alert["title"],
                        message=alert["message"],
                        farm_id=alert["farm_id"],
                        noticed=alert["noticed"],
                        why=alert["why"],
                        next_step=alert["next_step"],
                        saved=not dry_run,
                        push=alert.get("push"),
                    )
        else:
            result.summary = "Stopped after the step limit."
    except groq.AuthenticationError:
        result.error = "The Groq API key is missing or wrong (GROQ_API_KEY / GROQ_API_KEY_BACKUP)."
    except groq.RateLimitError:
        result.error = "Groq's free-tier rate limit was reached; try again later."
    except groq.BadRequestError as exc:
        # e.g. the model produced a malformed tool call, or the model name is wrong.
        logger.warning("Health buddy request rejected for user %s: %s", user.id, exc)
        result.error = f"Groq rejected the request: {exc.message}"
    except groq.APIConnectionError:
        result.error = "Could not reach Groq. Check the internet connection."
    except groq.APIStatusError as exc:
        result.error = f"Groq error {exc.status_code}."
    except groq.GroqError:
        # Raised before any request when GROQ_API_KEY is not set.
        result.error = "No Groq API key: set GROQ_API_KEY (and optionally GROQ_API_KEY_BACKUP)."

    result.alerts = tools.sent
    if result.error:
        record("farmer_error", error=result.error)
    record("farmer_done", summary=result.summary[:1500], steps=result.steps)
    return result
