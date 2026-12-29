"""One Health buddy run over many farmers, recorded for the live monitor.

Used by the management command (by hand or from the daily schedule) and by
the admin's "Run now" button, so every run appears on the monitor screen.
"""

import logging
import threading

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import close_old_connections

from .agent import run_for_user
from .runlog import RunRecorder

logger = logging.getLogger(__name__)


def farmers_to_check(*, email: str | None = None, farm_id: str | None = None):
    users = get_user_model().objects.filter(is_active=True, farms__isnull=False).distinct()
    if email:
        users = users.filter(email__iexact=email)
    if farm_id:
        users = users.filter(farms__id=farm_id).distinct()
    return users


def run_all(
    *,
    dry_run: bool,
    trigger: str,
    email: str | None = None,
    farm_id: str | None = None,
    model: str | None = None,
    on_farmer_done=None,
    recorder: RunRecorder | None = None,
) -> RunRecorder:
    """Run the agent for each farmer in turn; returns the finished run's recorder."""
    model = model or settings.HEALTH_BUDDY_MODEL
    if recorder is None:
        recorder = RunRecorder(dry_run=dry_run, model=model, trigger=trigger, farm_id=farm_id)
    error = None
    checked = alerts = failed = 0
    try:
        users = list(farmers_to_check(email=email, farm_id=farm_id))
        recorder.event("run_start", farmers_total=len(users))
        # One line at the start and one at the end, so the hosting log shows every run
        # even where the run's own file does not survive a restart (Render's free plan).
        logger.info(
            "Health buddy run %s started (trigger=%s, dry_run=%s, farmers=%d).",
            recorder.run_id, trigger, dry_run, len(users),
        )
        for user in users:
            outcome = run_for_user(user, dry_run=dry_run, only_farm_id=farm_id, model=model, recorder=recorder)
            checked += 1
            alerts += len(outcome.alerts)
            failed += bool(outcome.error)
            if on_farmer_done:
                on_farmer_done(outcome)
            # Stop the whole run when the key or the service is the problem, not this farmer.
            if outcome.error and ("API key" in outcome.error or "reach Groq" in outcome.error):
                error = outcome.error
                break
    except Exception as exc:  # noqa: BLE001 - the run must always be marked finished
        logger.exception("Health buddy run %s failed", recorder.run_id)
        error = f"The run stopped: {exc.__class__.__name__}."
    finally:
        recorder.finish(error=error)
        logger.info(
            "Health buddy run %s finished (trigger=%s): %d farmers checked, %d alerts, %d farmer errors%s.",
            recorder.run_id, trigger, checked, alerts, failed, f"; stopped: {error}" if error else "",
        )
        close_old_connections()
    return recorder


def start_farmer_check(user, farm_id: str) -> str:
    """A farmer's own "Check this farm now": a live run for one of their farms, in the background."""
    recorder = RunRecorder(
        dry_run=False,
        model=settings.HEALTH_BUDDY_MODEL,
        trigger="farmer",
        farm_id=farm_id,
        for_user=str(user.id),
    )

    def target():
        try:
            run_all(dry_run=False, trigger="farmer", email=user.email, farm_id=farm_id, recorder=recorder)
        finally:
            close_old_connections()

    threading.Thread(target=target, name=f"health-buddy-{recorder.run_id}", daemon=True).start()
    return recorder.run_id


def start_in_background(*, dry_run: bool, farm_id: str | None = None, trigger: str = "admin") -> str:
    """Start a run in a background thread (the admin's "Run now", or the daily
    schedule with trigger="schedule"); returns its run id."""
    recorder = RunRecorder(
        dry_run=dry_run, model=settings.HEALTH_BUDDY_MODEL, trigger=trigger, farm_id=farm_id
    )

    def target():
        try:
            run_all(dry_run=dry_run, trigger=trigger, farm_id=farm_id, recorder=recorder)
        finally:
            close_old_connections()

    threading.Thread(target=target, name=f"health-buddy-{recorder.run_id}", daemon=True).start()
    return recorder.run_id
