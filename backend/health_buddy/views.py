"""Health buddy API: the admin monitor (list runs, follow one live, start one) and the
farmer's own page (how their farms are, and "Check my farms now")."""

import hmac
from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from adminpanel.permissions import IsAdminRole
from farms.models import Farm

from . import runlog
from .farmer import overview_for, run_timeline_for, summary_for
from .runner import start_farmer_check, start_in_background

# A farmer can ask for a new check this often (Groq's free tier has a daily limit).
FARMER_CHECK_EVERY = timedelta(minutes=10)


class HealthBuddyRunListView(APIView):
    """GET: recent runs (newest first). POST: start a run ({"dry_run": bool, "farm_id": optional})."""

    permission_classes = [IsAuthenticated, IsAdminRole]

    def get(self, request):
        return Response(
            {
                "success": True,
                "message": "Health buddy runs retrieved successfully.",
                "data": {"runs": runlog.list_runs(limit=30), "running": bool(runlog.running_run())},
            }
        )

    def post(self, request):
        if runlog.running_run():
            return Response(
                {"success": False, "message": "A Health buddy run is already in progress."},
                status=status.HTTP_409_CONFLICT,
            )
        dry_run = request.data.get("dry_run", True) is not False
        farm_id = request.data.get("farm_id") or None
        if farm_id and not Farm.objects.filter(id=farm_id).exists():
            return Response({"success": False, "message": "Farm not found."}, status=status.HTTP_404_NOT_FOUND)
        run_id = start_in_background(dry_run=dry_run, farm_id=farm_id)
        return Response(
            {"success": True, "message": "Health buddy run started.", "data": {"run_id": run_id}},
            status=status.HTTP_202_ACCEPTED,
        )


class HealthBuddyScheduledRunView(APIView):
    """POST: start the daily check of every farm (the 7:00 AM schedule).

    Called by a cron job (the Vercel cron), not by people: there is no login,
    only the shared secret in the X-Cron-Secret header. Answers 404 while no
    secret is configured, so the endpoint stays off by default.
    """

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        secret = settings.HEALTH_BUDDY_CRON_SECRET
        if not secret:
            return Response({"success": False, "message": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        given = request.headers.get("X-Cron-Secret", "")
        if not hmac.compare_digest(given.encode(), secret.encode()):
            return Response({"success": False, "message": "Not allowed."}, status=status.HTTP_403_FORBIDDEN)
        if runlog.running_run():
            return Response(
                {"success": False, "message": "A Health buddy run is already in progress."},
                status=status.HTTP_409_CONFLICT,
            )
        run_id = start_in_background(dry_run=False, trigger="schedule")
        return Response(
            {"success": True, "message": "Daily Health buddy check started.", "data": {"run_id": run_id}},
            status=status.HTTP_202_ACCEPTED,
        )


class HealthBuddyRunDetailView(APIView):
    """GET: one run with every step so far (poll it while the run is going)."""

    permission_classes = [IsAuthenticated, IsAdminRole]

    def get(self, request, run_id: str):
        run = runlog.read_run(run_id)
        if run is None:
            return Response({"success": False, "message": "Run not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response({"success": True, "message": "Health buddy run retrieved successfully.", "data": run})


class MyHealthBuddyView(APIView):
    """GET ?farm_id=: one of the farmer's farms as the Health buddy sees it (default: their first farm)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        data = overview_for(request.user, request.query_params.get("farm_id"))
        return Response({"success": True, "message": "Health buddy status retrieved successfully.", "data": data})


class MyHealthBuddySummaryView(APIView):
    """GET: the badge in the app's top bar (farms watched, how many need a look, checking now)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({"success": True, "message": "Health buddy summary retrieved successfully.", "data": summary_for(request.user)})


class MyHealthBuddyRunView(APIView):
    """GET ?farm_id=: one past check of that farm, as timeline steps (the farmer's own farms only)."""

    permission_classes = [IsAuthenticated]

    def get(self, request, run_id: str):
        data = run_timeline_for(request.user, str(request.query_params.get("farm_id") or ""), run_id)
        if data is None:
            return Response({"success": False, "message": "Check not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response({"success": True, "message": "Health buddy check retrieved successfully.", "data": data})


class MyHealthBuddyCheckView(APIView):
    """POST {"farm_id"}: "Check this farm now" -- a live run for one of this farmer's farms."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        farm_id = str(request.data.get("farm_id") or "")
        farm = Farm.objects.filter(user=request.user, id=farm_id).first() if farm_id else None
        if farm is None:
            return Response(
                {"success": False, "message": "Choose one of your farms to check."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if runlog.running_run():
            return Response(
                {"success": False, "message": "The Health buddy is busy checking farms. Try again in a few minutes."},
                status=status.HTTP_409_CONFLICT,
            )
        own = runlog.latest_run_for_user(str(request.user.id), farm_id=str(farm.id))
        since = timezone.now() - timezone.datetime.fromisoformat(own["started_at"]) if own else None
        if since is not None and since < FARMER_CHECK_EVERY:
            # Saves the free Groq quota: one manual check per farm every 10 minutes.
            wait = int((FARMER_CHECK_EVERY - since).total_seconds())
            return Response(
                {
                    "success": False,
                    "message": "This farm was just checked. You can check it again in a few minutes.",
                    "data": {"retry_in_seconds": wait},
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
                headers={"Retry-After": str(wait)},
            )
        run_id = start_farmer_check(request.user, str(farm.id))
        return Response(
            {"success": True, "message": "Checking this farm.", "data": {"run_id": run_id}},
            status=status.HTTP_202_ACCEPTED,
        )
