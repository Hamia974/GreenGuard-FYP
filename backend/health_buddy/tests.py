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


class PerFarmRunTests(SimpleTestCase):
    """The daily run checks each farm in its own conversation, so many farms never run out of steps."""

    def test_each_farm_gets_its_own_check(self):
        from health_buddy import runner
        from health_buddy.agent import BuddyResult

        farmer_a, farmer_b = mock.Mock(email="a@x"), mock.Mock(email="b@x")
        farms = {farmer_a: ["f1", "f2", "f3", "f4"], farmer_b: ["f5"]}
        recorder = mock.Mock(run_id="r1")
        with (
            mock.patch.object(runner, "farmers_to_check", return_value=[farmer_a, farmer_b]),
            mock.patch.object(runner, "farm_ids_to_check", side_effect=lambda user, farm_id=None: farms[user]),
            mock.patch.object(runner, "run_for_user", side_effect=lambda user, **kw: BuddyResult(user_email=user.email)) as run,
            mock.patch.object(runner, "close_old_connections"),
        ):
            runner.run_all(dry_run=True, trigger="schedule", recorder=recorder, model="m")
        self.assertEqual([call.kwargs["only_farm_id"] for call in run.call_args_list], ["f1", "f2", "f3", "f4", "f5"])
        recorder.event.assert_any_call("run_start", farmers_total=2, farms_total=5)
        recorder.finish.assert_called_once_with(error=None)

    def test_a_key_problem_stops_the_whole_run(self):
        from health_buddy import runner
        from health_buddy.agent import BuddyResult

        farmer = mock.Mock(email="a@x")
        failed = BuddyResult(user_email="a@x", error="The Groq API key is missing or wrong.")
        recorder = mock.Mock(run_id="r1")
        with (
            mock.patch.object(runner, "farmers_to_check", return_value=[farmer, mock.Mock(email="b@x")]),
            mock.patch.object(runner, "farm_ids_to_check", return_value=["f1", "f2"]),
            mock.patch.object(runner, "run_for_user", return_value=failed) as run,
            mock.patch.object(runner, "close_old_connections"),
        ):
            runner.run_all(dry_run=True, trigger="schedule", recorder=recorder, model="m")
        self.assertEqual(run.call_count, 1)
        recorder.finish.assert_called_once_with(error=failed.error)


class PerFarmRunLogTests(SimpleTestCase):
    """A farm's last check and timeline come only from that farm's own conversation."""

    RUN = {
        "run_id": "r1",
        "status": "done",
        "dry_run": False,
        "trigger": "schedule",
        "farm_id": None,
        "events": [
            {"at": "t0", "kind": "run_start"},
            {"at": "t1", "kind": "farmer_start", "farmer_id": "u1", "for_farm": "f1"},
            {"at": "t2", "kind": "farmer_done", "farmer_id": "u1", "for_farm": "f1", "summary": "Farm one fine."},
            {"at": "t3", "kind": "farmer_start", "farmer_id": "u1", "for_farm": "f2"},
            {"at": "t4", "kind": "farmer_error", "farmer_id": "u1", "for_farm": "f2", "error": "Groq error 500."},
            {"at": "t5", "kind": "farmer_done", "farmer_id": "u1", "for_farm": "f2", "summary": ""},
        ],
    }

    def last_check(self, farm_id):
        from health_buddy import runlog

        with (
            mock.patch.object(runlog, "_recent_files", return_value=["r1.json"]),
            mock.patch.object(runlog, "_load", return_value=self.RUN),
        ):
            return runlog.last_check_for("u1", farm_id)

    def test_last_check_is_per_farm(self):
        self.assertEqual(self.last_check("f1"), {"at": "t2", "trigger": "schedule"})
        self.assertIsNone(self.last_check("f2"))

    def test_timeline_leaves_out_other_farms(self):
        from health_buddy.farmer import _farm_events

        kinds = [(event["kind"], event.get("for_farm")) for event in _farm_events(self.RUN, "u1", "f1")]
        self.assertEqual(kinds, [("run_start", None), ("farmer_start", "f1"), ("farmer_done", "f1")])
