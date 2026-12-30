"""A copy of each Health buddy run in Supabase Storage, so it survives restarts.

The run files in logs/health_buddy/ live on the server's own disk, which
Render's free plan wipes whenever the server sleeps or redeploys. Without a
copy, the farmer's page would say "Not checked yet" an hour after the 7 AM
check. So each run is also written to the same private bucket as the leaf
photos (key health_buddy_runs/<run_id>.json) after every farm, every alert and
at the end, and the first request after a restart brings the recent runs back
onto the disk. No database table, so the shared database needs no migration.

Only when Supabase Storage is configured (the SUPABASE_S3_* settings); locally
and in CI it does nothing, and a storage error never stops a run.
"""

import logging
import os
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from django.core.files.storage import default_storage

logger = logging.getLogger(__name__)

PREFIX = "health_buddy_runs/"
# As many as the farmer's page and the admin monitor ever read back.
RESTORE_LIMIT = 100

_restored = False
_restore_lock = threading.Lock()


def _bucket():
    """The storage bucket when files go to Supabase Storage, else None."""
    try:
        return getattr(default_storage, "bucket", None)
    except Exception:  # noqa: BLE001 - a storage problem must not break the page
        logger.warning("Health buddy: Supabase Storage is not reachable for run records.", exc_info=True)
        return None


def save(run_id: str, text: str) -> None:
    """Write (or overwrite) one run's copy. Errors are logged, never raised."""
    bucket = _bucket()
    if bucket is None:
        return
    try:
        bucket.put_object(Key=f"{PREFIX}{run_id}.json", Body=text.encode("utf-8"), ContentType="application/json")
    except Exception:  # noqa: BLE001 - the run itself must carry on
        logger.warning("Health buddy: could not save run %s to Supabase Storage.", run_id, exc_info=True)


def _download(obj, runs_dir: Path) -> None:
    name = obj.key[len(PREFIX):]
    run_id = name[: -len(".json")]
    if not name.endswith(".json") or not run_id.isalnum():
        return
    path = runs_dir / name
    if path.exists():
        return
    tmp = path.with_suffix(".restore")
    tmp.write_bytes(obj.get()["Body"].read())
    os.replace(tmp, path)
    # The run lists sort by file time, so keep the time the run was last saved.
    stamp = obj.last_modified.timestamp()
    os.utime(path, (stamp, stamp))


def restore(runs_dir: Path) -> None:
    """Once per server process: bring the recent runs back onto an empty disk."""
    global _restored
    if _restored:
        return
    with _restore_lock:
        if _restored:
            return
        _restored = True
        bucket = _bucket()
        if bucket is None:
            return
        try:
            objects = sorted(bucket.objects.filter(Prefix=PREFIX), key=lambda o: o.last_modified, reverse=True)
            runs_dir.mkdir(parents=True, exist_ok=True)
            with ThreadPoolExecutor(max_workers=8) as pool:
                list(pool.map(lambda obj: _download(obj, runs_dir), objects[:RESTORE_LIMIT]))
            logger.info("Health buddy: %d run records available from Supabase Storage.", min(len(objects), RESTORE_LIMIT))
        except Exception:  # noqa: BLE001 - the page still works with what is on disk
            logger.warning("Health buddy: could not restore run records from Supabase Storage.", exc_info=True)
