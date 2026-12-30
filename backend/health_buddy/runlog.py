"""A record of each Health buddy run, step by step, for the admin's live monitor.

One JSON file per run in logs/health_buddy/ (git-ignored), rewritten after
every step so the admin screen can follow a run while it is happening. Files,
not a table, so the shared database needs no migration. A copy of each run is
kept in Supabase Storage (runstore.py), so the records survive a restart.
"""

import json
import os
import threading
import time
import uuid
from datetime import timedelta
from pathlib import Path

from django.conf import settings
from django.utils import timezone

from . import runstore

RUNS_DIR = Path(settings.LOGS_DIR) / "health_buddy"
# A "running" run that has not written anything for this long is treated as dead.
STALE_AFTER = timedelta(minutes=15)

_write_lock = threading.Lock()


def _now() -> str:
    return timezone.now().isoformat()


class RunRecorder:
    """Writes one run's events to logs/health_buddy/<run_id>.json as they happen."""

    def __init__(
        self, *, dry_run: bool, model: str, trigger: str, farm_id: str | None = None, for_user: str | None = None
    ):
        RUNS_DIR.mkdir(parents=True, exist_ok=True)
        self.run = {
            "run_id": uuid.uuid4().hex[:12],
            "started_at": _now(),
            "updated_at": _now(),
            "finished_at": None,
            "status": "running",
            "dry_run": dry_run,
            "model": model,
            "trigger": trigger,
            "farm_id": farm_id,
            # Set when a farmer pressed "Check my farms now" on their Health buddy page.
            "for_user": for_user,
            "farmers": 0,
            "tool_calls": 0,
            "alerts": 0,
            "error": None,
            "events": [],
        }
        self._farmers_seen: set[str | None] = set()
        self._save()

    @property
    def run_id(self) -> str:
        return self.run["run_id"]

    def event(self, kind: str, **data) -> None:
        self.run["events"].append({"at": _now(), "kind": kind, **data})
        if kind == "farmer_start" and data.get("farmer_id") not in self._farmers_seen:
            # Counted once per farmer, though each farm has its own check.
            self._farmers_seen.add(data.get("farmer_id"))
            self.run["farmers"] += 1
        elif kind == "tool_call":
            self.run["tool_calls"] += 1
        elif kind == "alert":
            self.run["alerts"] += 1
        self._save()
        # Kept in Supabase Storage after each farm and each alert, so a restart loses little.
        if kind in ("farmer_done", "alert"):
            self._keep()

    def finish(self, *, error: str | None = None) -> None:
        self.run["status"] = "error" if error else "done"
        self.run["error"] = error
        self.run["finished_at"] = _now()
        self._save()
        self._keep()

    def _keep(self) -> None:
        runstore.save(self.run_id, json.dumps(self.run, default=str))

    def _save(self) -> None:
        self.run["updated_at"] = _now()
        path = RUNS_DIR / f"{self.run_id}.json"
        tmp = path.with_suffix(".tmp")
        with _write_lock:
            tmp.write_text(json.dumps(self.run, default=str), encoding="utf-8")
            # On Windows the swap fails while the monitor is reading the file: retry briefly.
            for attempt in range(20):
                try:
                    os.replace(tmp, path)
                    break
                except PermissionError:
                    if attempt == 19:
                        raise
                    time.sleep(0.05)


def _load(path: Path) -> dict | None:
    run = None
    # The writer may be swapping the file in at this moment (Windows): try again briefly.
    for _ in range(5):
        try:
            run = json.loads(path.read_text(encoding="utf-8"))
            break
        except (OSError, ValueError):
            time.sleep(0.05)
    if run is None:
        return None
    # A run whose process died never wrote "done": show it as stopped.
    if run.get("status") == "running":
        updated = timezone.datetime.fromisoformat(run["updated_at"])
        if timezone.now() - updated > STALE_AFTER:
            run["status"] = "stopped"
    return run


def list_runs(limit: int = 30) -> list[dict]:
    runstore.restore(RUNS_DIR)
    if not RUNS_DIR.exists():
        return []
    files = sorted(RUNS_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)[:limit]
    runs = [run for run in (_load(path) for path in files) if run]
    for run in runs:
        run.pop("events", None)
    return runs


def read_run(run_id: str) -> dict | None:
    if not run_id.isalnum():
        return None
    runstore.restore(RUNS_DIR)
    path = RUNS_DIR / f"{run_id}.json"
    return _load(path) if path.exists() else None


def _recent_files(limit: int) -> list[Path]:
    runstore.restore(RUNS_DIR)
    if not RUNS_DIR.exists():
        return []
    return sorted(RUNS_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)[:limit]


def last_check_for(user_id: str, farm_id: str | None = None, limit: int = 100) -> dict | None:
    """When this farmer's farms (or this one farm) were last checked for real (not a dry run)."""
    for path in _recent_files(limit):
        run = _load(path)
        if not run or run.get("dry_run"):
            continue
        # A run limited to another farm did not look at this one.
        if farm_id and run.get("farm_id") not in (None, farm_id):
            continue
        failed = False
        for event in run.get("events", []):
            if event.get("farmer_id") != user_id:
                continue
            # A check of another of this farmer's farms says nothing about this one.
            if farm_id and event.get("for_farm") not in (None, farm_id):
                continue
            if event["kind"] == "farmer_start":
                failed = False
            elif event["kind"] == "farmer_error":
                failed = True
            elif event["kind"] == "farmer_done" and not failed:
                return {"at": event["at"], "trigger": run.get("trigger")}
    return None


def latest_run_for_user(user_id: str, farm_id: str | None = None, limit: int = 30) -> dict | None:
    """The newest run this farmer started themselves (for this farm, if given), with its events."""
    for path in _recent_files(limit):
        run = _load(path)
        if run and run.get("for_user") == user_id and (farm_id is None or run.get("farm_id") == farm_id):
            return run
    return None


def running_run() -> dict | None:
    """The run in progress, if any (only one runs at a time)."""
    return next((run for run in list_runs(limit=10) if run["status"] == "running"), None)
