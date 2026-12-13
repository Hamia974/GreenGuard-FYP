import logging

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Notification, PushSubscription
from .push import push_enabled, send_push
from .serializers import NotificationSerializer

logger = logging.getLogger("greenguard")


def _notification_not_found():
    return Response(
        {"success": False, "message": "Notification not found."},
        status=status.HTTP_404_NOT_FOUND,
    )


def _get_owned_notification(user, notification_id):
    """Same lookup shape as farms/history/predictions' local
    ``_get_owned_*`` helpers -- kept as a local copy, not a cross-app
    import, per the project's established app-isolation convention.
    """
    try:
        return Notification.objects.get(id=notification_id, user=user)
    except (Notification.DoesNotExist, ValueError, TypeError, DjangoValidationError):
        return None


class NotificationListView(APIView):
    """GET /api/v1/notifications/ per REST_API_SPEC.md section 7.

    Returns all of the authenticated user's notifications, newest first.
    No pagination/search/filter query parameters -- section 7 documents
    none, per explicit product decision not to add any beyond the contract.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        notifications = Notification.objects.filter(user=request.user)
        serializer = NotificationSerializer(notifications, many=True)
        return Response(
            {
                "success": True,
                "message": "Notifications retrieved successfully.",
                "data": serializer.data,
            }
        )


class NotificationMarkReadView(APIView):
    """PUT /api/v1/notifications/{notification_id}/read/ per
    REST_API_SPEC.md section 7. Owner-only -- no admin override, since
    section 7's Notification Rules define none.
    """

    permission_classes = [IsAuthenticated]

    def put(self, request, notification_id):
        notification = _get_owned_notification(request.user, notification_id)
        if notification is None:
            return _notification_not_found()

        notification.is_read = True
        notification.save(update_fields=["is_read", "updated_at"])

        return Response({"success": True, "message": "Notification marked as read."})


class NotificationDetailView(APIView):
    """DELETE /api/v1/notifications/{notification_id}/ per
    REST_API_SPEC.md section 7. Owner-only -- no admin override, since
    section 7's Notification Rules define none.
    """

    permission_classes = [IsAuthenticated]

    def delete(self, request, notification_id):
        notification = _get_owned_notification(request.user, notification_id)
        if notification is None:
            return _notification_not_found()

        notification.delete()
        logger.info(
            "Notification %s deleted by user %s", notification_id, request.user.email
        )

        return Response({"success": True, "message": "Notification deleted successfully."})


class PushPublicKeyView(APIView):
    """GET: the VAPID public key the browser needs to subscribe (not a secret)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(
            {
                "success": True,
                "message": "Push settings retrieved successfully.",
                "data": {
                    "enabled": push_enabled(),
                    "public_key": settings.VAPID_PUBLIC_KEY,
                    "devices": PushSubscription.objects.filter(user=request.user).count(),
                },
            }
        )


class PushSubscriptionView(APIView):
    """POST: save this browser's subscription. DELETE: remove it ({"endpoint": ...})."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        endpoint = (request.data.get("endpoint") or "").strip()
        keys = request.data.get("keys") or {}
        p256dh = (keys.get("p256dh") or "").strip()
        auth = (keys.get("auth") or "").strip()
        if not endpoint.startswith("https://") or not p256dh or not auth or len(endpoint) > 2000:
            return Response(
                {"success": False, "message": "This push subscription is not valid."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        PushSubscription.objects.update_or_create(
            endpoint=endpoint,
            defaults={
                "user": request.user,
                "p256dh": p256dh[:255],
                "auth": auth[:255],
                "user_agent": (request.headers.get("User-Agent") or "")[:255],
            },
        )
        return Response({"success": True, "message": "Push notifications turned on."}, status=status.HTTP_201_CREATED)

    def delete(self, request):
        endpoint = (request.data.get("endpoint") or "").strip()
        PushSubscription.objects.filter(user=request.user, endpoint=endpoint).delete()
        return Response({"success": True, "message": "Push notifications turned off."})


class PushTestView(APIView):
    """POST: send a test notification to the current user's own devices."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        result = send_push(
            request.user,
            title="Green Guard",
            body="Alerts are on. You will get Health buddy alerts on this device.",
            url="/notifications",
        )
        return Response({"success": True, "message": "Test notification sent.", "data": result})
