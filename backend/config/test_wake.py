from unittest import mock

from django.test import SimpleTestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from config import views


@override_settings(
    REST_FRAMEWORK={
        "DEFAULT_THROTTLE_CLASSES": (),
        "DEFAULT_THROTTLE_RATES": {},
    }
)
class WakeEndpointTests(SimpleTestCase):
    def setUp(self):
        views._last_wake = None
        self.client = APIClient()
        self.started = []
        patcher = mock.patch.object(
            views.threading, "Thread", side_effect=self._fake_thread
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def _fake_thread(self, target, daemon):
        self.started.append(target)
        return mock.Mock()

    def test_open_to_anyone_and_wakes_each_module(self):
        response = self.client.get(reverse("wake"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "awake"})
        self.assertEqual(
            self.started,
            [
                views.check_weather_module_health,
                views.check_stress_module_health,
                views.check_disease_module_health,
            ],
        )

    def test_ignores_a_stale_session_cookie(self):
        self.client.cookies["gg_access"] = "expired"

        self.assertEqual(self.client.get(reverse("wake")).status_code, 200)

    def test_modules_are_pinged_once_per_cooldown(self):
        self.client.get(reverse("wake"))
        self.client.get(reverse("wake"))

        self.assertEqual(len(self.started), 3)

    def test_modules_are_pinged_again_after_the_cooldown(self):
        with mock.patch.object(views.time, "monotonic", return_value=1000.0):
            self.client.get(reverse("wake"))
        later = 1000.0 + views.WAKE_COOLDOWN_SECONDS
        with mock.patch.object(views.time, "monotonic", return_value=later):
            self.client.get(reverse("wake"))

        self.assertEqual(len(self.started), 6)

    def test_only_get_is_allowed(self):
        self.assertEqual(self.client.post(reverse("wake")).status_code, 405)
