from django.urls import path

from .views import (
    NotificationDetailView,
    NotificationListView,
    NotificationMarkReadView,
    PushPublicKeyView,
    PushSubscriptionView,
    PushTestView,
)

urlpatterns = [
    path("notifications/", NotificationListView.as_view(), name="notification-list"),
    path("notifications/push/key/", PushPublicKeyView.as_view(), name="push-key"),
    path("notifications/push/subscribe/", PushSubscriptionView.as_view(), name="push-subscribe"),
    path("notifications/push/test/", PushTestView.as_view(), name="push-test"),
    path(
        "notifications/<str:notification_id>/read/",
        NotificationMarkReadView.as_view(),
        name="notification-mark-read",
    ),
    path(
        "notifications/<str:notification_id>/",
        NotificationDetailView.as_view(),
        name="notification-detail",
    ),
]
