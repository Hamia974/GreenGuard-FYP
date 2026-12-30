"""Keeps the hosted backend awake while a Health buddy run is going.

Render's free plan puts the server to sleep after about 15 minutes without a
visitor, and work in a background thread does not count as one, so a long
7 AM run could be cut off half way. While a run is going, this visits the
server's own public address (RENDER_EXTERNAL_URL, which Render sets by itself)
every few minutes, which Render counts as a visitor. Off the host (locally, in
CI) that variable is not set and this does nothing.
"""

import logging
import os
import threading
from contextlib import contextmanager

import requests

logger = logging.getLogger(__name__)

PING_EVERY_SECONDS = 240


def _public_url() -> str:
    return (os.environ.get("RENDER_EXTERNAL_URL") or "").strip().rstrip("/")


@contextmanager
def keep_awake():
    """While the block runs, ping the server's own /health/ every few minutes."""
    url = _public_url()
    if not url:
        yield
        return
    stop = threading.Event()

    def ping():
        while not stop.wait(PING_EVERY_SECONDS):
            try:
                requests.get(f"{url}/health/", timeout=30)
            except requests.RequestException as exc:
                logger.warning("Health buddy keep-awake ping failed (%s).", exc.__class__.__name__)

    thread = threading.Thread(target=ping, name="health-buddy-keep-awake", daemon=True)
    thread.start()
    try:
        yield
    finally:
        stop.set()
