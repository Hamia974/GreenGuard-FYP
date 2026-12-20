import threading
import time

from django.db import connection
from django.db.utils import OperationalError
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from ai_services.disease_module_client import check_disease_module_health
from ai_services.module2_client import check_stress_module_health
from weather.services import check_weather_module_health

# The AI services are woken at most this often, however many visitors arrive.
WAKE_COOLDOWN_SECONDS = 300
_WAKE_CHECKS = (
    check_weather_module_health,
    check_stress_module_health,
    check_disease_module_health,
)
_wake_lock = threading.Lock()
_last_wake = None


@api_view(["GET"])
@permission_classes([AllowAny])
def health_check(request):
    """Liveness/readiness probe for orchestration (Docker healthcheck, CI,
    a future hosting platform) -- deliberately separate from the
    authenticated, business-facing `/api/v1/admin/system-health/` endpoint.
    Checks real database connectivity, not just process liveness.
    """
    try:
        connection.ensure_connection()
        database_status = "connected"
        healthy = True
    except OperationalError:
        database_status = "unreachable"
        healthy = False

    return Response(
        {"status": "ok" if healthy else "error", "database": database_status},
        status=200 if healthy else 503,
    )


def _wake_due() -> bool:
    """True at most once per WAKE_COOLDOWN_SECONDS (per worker process)."""
    global _last_wake
    now = time.monotonic()
    with _wake_lock:
        if _last_wake is not None and now - _last_wake < WAKE_COOLDOWN_SECONDS:
            return False
        _last_wake = now
        return True


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def wake(request):
    """Called by the website when someone opens the landing or sign-in pages,
    so the hosted services start waking from sleep while the visitor reads or
    types. Reaching this view wakes this backend; it then sends each AI
    module's /health a request in the background (results are ignored) so
    those wake too. Returns at once and never waits for the modules.
    Separate from /health/, which the host polls and must not wake the
    modules.
    """
    if _wake_due():
        for check in _WAKE_CHECKS:
            threading.Thread(target=check, daemon=True).start()
    return Response({"status": "awake"})
