"""The Health buddy's tools: read-only data, plus one action (send an alert).

Tools are bound to one farmer, so the model can only ever see and act on that
farmer's own farms. The guardrails on alerts (own farm only, one per farm per
day, short text) are enforced here in code, not only in the prompt.
"""

import json
from datetime import timedelta

from django.db import OperationalError, connection
from django.utils import timezone

from farms.models import Farm
from notifications.models import Notification
from notifications.push import send_push

from . import data

ALERT_PREFIX = "Health buddy"
TITLE_MAX = 80
PART_MAX = 300
MESSAGE_MAX = 600

# The only next steps an alert may suggest: chosen from this list, so the agent
# cannot give treatment, pesticide, fertilizer or irrigation advice.
NEXT_STEPS = {
    "leaf_test": "Do a leaf test on this crop.",
    "new_photo": "Take a new leaf photo in daylight.",
    "soil_test": "Do a new soil test.",
    "inspect_crop": "Look closely at the crop.",
    "agri_officer": "Talk to your local agriculture officer.",
}

TOOL_SPECS = [
    {
        "type": "function",
        "function": {
            "name": "list_farms",
            "description": "List this farmer's farms (id and name). Call this first.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_weather",
            "description": (
                "Today's weather at a farm with the Weather Risk Module's fungal disease, heat stress "
                "and drought risk levels and reasons, plus tomorrow's forecast and risk levels when available."
            ),
            "parameters": {
                "type": "object",
                "properties": {"farm_id": {"type": "string", "description": "A farm id from list_farms."}},
                "required": ["farm_id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_latest_soil_test",
            "description": (
                "The farm's most recent soil test: date and age, soil health score and label, nutrients that "
                "need attention (with the soil module's reason), and the pH, moisture and light readings "
                "against the crop's ideal range."
            ),
            "parameters": {
                "type": "object",
                "properties": {"farm_id": {"type": "string", "description": "A farm id from list_farms."}},
                "required": ["farm_id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_latest_leaf_tests",
            "description": (
                "The farm's most recent leaf tests (newest first): date and age, outcome "
                "(disease_found, healthy or could_not_tell), disease name, how sure, crop and photo warnings."
            ),
            "parameters": {
                "type": "object",
                "properties": {"farm_id": {"type": "string", "description": "A farm id from list_farms."}},
                "required": ["farm_id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_recent_alerts",
            "description": "Health buddy alerts already sent to this farmer in the last 7 days, newest first.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "send_alert",
            "description": (
                "Send the farmer one in-app alert about one farm. Only when something needs their attention. "
                "At most one alert per farm per day."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "farm_id": {"type": "string", "description": "The farm this alert is about."},
                    "title": {"type": "string", "description": f"Short headline, at most {TITLE_MAX} characters."},
                    "noticed": {
                        "type": "string",
                        "description": "One or two short sentences: what you noticed, with how old each test is.",
                    },
                    "why_it_matters": {
                        "type": "string",
                        "description": "One short sentence: why this combination may matter for the crop.",
                    },
                    "next_step": {
                        "type": "string",
                        "enum": list(NEXT_STEPS),
                        "description": "The one next step to suggest.",
                    },
                },
                "required": ["farm_id", "title", "noticed", "why_it_matters", "next_step"],
            },
        },
    },
]


class HealthBuddyTools:
    """Runs the model's tool calls for one farmer."""

    def __init__(self, user, *, dry_run: bool = False, only_farm_id: str | None = None):
        self.user = user
        self.dry_run = dry_run
        farms = Farm.objects.filter(user=user).order_by("created_at")
        if only_farm_id:
            farms = farms.filter(id=only_farm_id)
        self.farms = {str(farm.id): farm for farm in farms}
        self.sent: list[dict] = []

    # ---------- dispatch ----------
    def run(self, name: str, arguments: str | None) -> str:
        try:
            args = json.loads(arguments or "{}")
        except json.JSONDecodeError:
            return self._error("The tool arguments were not valid JSON.")
        handler = getattr(self, f"_tool_{name}", None)
        if handler is None:
            return self._error(f"There is no tool called {name}.")
        # The agent can wait a minute between steps (Groq's rate limit), and the
        # database pooler drops idle connections: reconnect once if it did.
        for attempt in range(2):
            try:
                return json.dumps(handler(**args), default=str)
            except TypeError:
                return self._error(f"Wrong arguments for {name}.")
            except OperationalError:
                connection.close()
                if attempt == 1:
                    return self._error("The database could not be reached; try this tool later.")
        return self._error("unreachable")

    @staticmethod
    def _error(text: str) -> str:
        return json.dumps({"error": text})

    def _farm(self, farm_id: str) -> Farm | None:
        return self.farms.get(str(farm_id))

    # ---------- read-only tools ----------
    def _tool_list_farms(self):
        return {"farms": [data.farm_summary(farm) for farm in self.farms.values()]}

    def _tool_get_weather(self, farm_id: str):
        farm = self._farm(farm_id)
        return data.weather_for(farm) if farm else {"error": "Unknown farm id."}

    def _tool_get_latest_soil_test(self, farm_id: str):
        farm = self._farm(farm_id)
        return data.latest_soil_test(farm) if farm else {"error": "Unknown farm id."}

    def _tool_get_latest_leaf_tests(self, farm_id: str):
        farm = self._farm(farm_id)
        return data.latest_leaf_tests(farm) if farm else {"error": "Unknown farm id."}

    def _tool_get_recent_alerts(self):
        since = timezone.now() - timedelta(days=7)
        alerts = Notification.objects.filter(
            user=self.user, title__startswith=ALERT_PREFIX, created_at__gte=since
        ).order_by("-created_at")[:20]
        # Only alerts about the farms in this check: an alert about another farm
        # must not make the agent think this farm was already warned.
        prefixes = tuple(f"{ALERT_PREFIX} · {farm.farm_name}:" for farm in self.farms.values())
        alerts = [alert for alert in alerts if alert.title.startswith(prefixes)]
        return {
            "alerts": [
                {"sent_at": a.created_at.isoformat(), "title": a.title, "message": a.message} for a in alerts
            ]
        }

    # ---------- the one action ----------
    def _tool_send_alert(self, farm_id: str, title: str, noticed: str, why_it_matters: str, next_step: str):
        farm = self._farm(farm_id)
        if farm is None:
            return {"error": "Unknown farm id; alerts can only be about this farmer's own farms."}
        if next_step not in NEXT_STEPS:
            return {"error": f"next_step must be one of: {', '.join(NEXT_STEPS)}."}
        title = " ".join(str(title).split())[:TITLE_MAX]
        noticed = " ".join(str(noticed).split())[:PART_MAX]
        why = " ".join(str(why_it_matters).split())[:PART_MAX]
        if not title or not noticed or not why:
            return {"error": "An alert needs a title, what you noticed and why it matters."}
        # The in-app notification keeps one message; the parts stay in the run log.
        message = f"{noticed} {why} {NEXT_STEPS[next_step]}"[:MESSAGE_MAX]

        full_title = f"{ALERT_PREFIX} · {farm.farm_name}: {title}"[:255]
        today = timezone.localdate()
        already = any(item["farm_id"] == str(farm.id) for item in self.sent) or Notification.objects.filter(
            user=self.user,
            title__startswith=f"{ALERT_PREFIX} · {farm.farm_name}:",
            created_at__date=today,
        ).exists()
        if already:
            return {"error": "An alert about this farm was already sent today; do not send another."}

        record = {
            "farm_id": str(farm.id),
            "farm": farm.farm_name,
            "title": full_title,
            "message": message,
            "noticed": noticed,
            "why": why,
            "next_step": next_step,
        }
        if not self.dry_run:
            Notification.objects.create(
                user=self.user,
                title=full_title,
                message=message,
                notification_type=Notification.NotificationType.WEATHER,
            )
            # Also to the farmer's phone or browser, if they turned push alerts on.
            try:
                record["push"] = send_push(self.user, title=full_title, body=message, url="/notifications")
            except Exception as exc:  # noqa: BLE001 - the in-app alert is already saved
                record["push"] = {"sent": 0, "failed": 0, "devices": 0, "error": exc.__class__.__name__}
        self.sent.append(record)
        return {"sent": not self.dry_run, "dry_run": self.dry_run}
