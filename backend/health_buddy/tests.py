from unittest import mock

from django.test import SimpleTestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from health_buddy import views

NO_THROTTLE = {"DEFAULT_THROTTLE_CLASSES": (), "DEFAULT_THROTTLE_RATES": {}}


@override_settings(REST_FRAMEWORK=NO_THROTTLE, HEALTH_BUDDY_CRON_SECRET="test-cron-secret")
class ScheduledRunEndpointTests(SimpleTestCase):
    """POST /api/v1/health-buddy/scheduled-run/ -- the daily 7:00 AM check started by the cron."""

    def setUp(self):
        self.client = APIClient()
        self.url = reverse("health-buddy-scheduled-run")
        start = mock.patch.object(views, "start_in_background", return_value="run123")
        running = mock.patch.object(views.runlog, "running_run", return_value=None)
        self.start = start.start()
        self.running = running.start()
        self.addCleanup(start.stop)
        self.addCleanup(running.stop)

    def test_right_secret_starts_a_live_scheduled_run(self):
        response = self.client.post(self.url, HTTP_X_CRON_SECRET="test-cron-secret")
        self.assertEqual(response.status_code, 202)
        self.assertEqual(response.json()["data"]["run_id"], "run123")
        self.start.assert_called_once_with(dry_run=False, trigger="schedule")

    def test_wrong_or_missing_secret_is_refused(self):
        for headers in ({"HTTP_X_CRON_SECRET": "wrong"}, {}):
            response = self.client.post(self.url, **headers)
            self.assertEqual(response.status_code, 403)
        self.start.assert_not_called()

    def test_off_when_no_secret_is_configured(self):
        with override_settings(HEALTH_BUDDY_CRON_SECRET=""):
            response = self.client.post(self.url, HTTP_X_CRON_SECRET="")
        self.assertEqual(response.status_code, 404)
        self.start.assert_not_called()

    def test_does_not_start_a_second_run(self):
        self.running.return_value = {"run_id": "busy"}
        response = self.client.post(self.url, HTTP_X_CRON_SECRET="test-cron-secret")
        self.assertEqual(response.status_code, 409)
        self.start.assert_not_called()

    def test_get_is_not_allowed(self):
        response = self.client.get(self.url, HTTP_X_CRON_SECRET="test-cron-secret")
        self.assertEqual(response.status_code, 405)
