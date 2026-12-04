"""Sends web push notifications to a user's subscribed browsers and phones."""

import json
import logging

from django.conf import settings
from pywebpush import WebPushException, webpush

from .models import PushSubscription

logger = logging.getLogger(__name__)


def push_enabled() -> bool:
    return bool(settings.VAPID_PUBLIC_KEY and settings.VAPID_PRIVATE_KEY)


def send_push(user, *, title: str, body: str, url: str = "/notifications") -> dict:
    """Push one notification to every device the user turned alerts on for.

    Returns {"sent": n, "failed": n, "devices": n}. Subscriptions the push
    service says no longer exist (404/410) are removed.
    """
    result = {"sent": 0, "failed": 0, "devices": 0}
    if not push_enabled():
        return result
    payload = json.dumps({"title": title, "body": body, "url": url})
    for subscription in PushSubscription.objects.filter(user=user):
        result["devices"] += 1
        try:
            webpush(
                subscription_info={
                    "endpoint": subscription.endpoint,
                    "keys": {"p256dh": subscription.p256dh, "auth": subscription.auth},
                },
                data=payload,
                vapid_private_key=settings.VAPID_PRIVATE_KEY,
                vapid_claims={"sub": settings.VAPID_SUBJECT},
                ttl=24 * 60 * 60,
                timeout=10,
            )
            result["sent"] += 1
        except WebPushException as exc:
            status = getattr(exc.response, "status_code", None)
            if status in (404, 410):
                subscription.delete()
            else:
                logger.warning("Web push failed for user %s (status %s): %s", user.id, status, exc)
            result["failed"] += 1
        except Exception as exc:  # noqa: BLE001 - one bad device must not stop the others
            logger.warning("Web push failed for user %s: %s", user.id, exc)
            result["failed"] += 1
    return result
