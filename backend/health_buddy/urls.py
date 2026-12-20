from django.urls import path

from .views import (
    HealthBuddyRunDetailView,
    HealthBuddyRunListView,
    HealthBuddyScheduledRunView,
    MyHealthBuddyCheckView,
    MyHealthBuddyRunView,
    MyHealthBuddySummaryView,
    MyHealthBuddyView,
)

urlpatterns = [
    path("health-buddy/", MyHealthBuddyView.as_view(), name="health-buddy-mine"),
    path("health-buddy/summary/", MyHealthBuddySummaryView.as_view(), name="health-buddy-summary"),
    path("health-buddy/check/", MyHealthBuddyCheckView.as_view(), name="health-buddy-check"),
    path("health-buddy/runs/<str:run_id>/", MyHealthBuddyRunView.as_view(), name="health-buddy-my-run"),
    path("health-buddy/scheduled-run/", HealthBuddyScheduledRunView.as_view(), name="health-buddy-scheduled-run"),
    path("admin/health-buddy/runs/", HealthBuddyRunListView.as_view(), name="health-buddy-runs"),
    path("admin/health-buddy/runs/<str:run_id>/", HealthBuddyRunDetailView.as_view(), name="health-buddy-run"),
]
