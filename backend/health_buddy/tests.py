from unittest import mock

from django.test import SimpleTestCase, TestCase, override_settings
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


class BackupKeyTests(SimpleTestCase):
    """When the main Groq key is refused, the agent carries on with GROQ_API_KEY_BACKUP."""

    def setUp(self):
        from health_buddy import agent

        self.agent = agent
        agent._working_key = 0
        self.addCleanup(setattr, agent, "_working_key", 0)

    def refused(self, kind):
        import httpx

        response = httpx.Response(401 if kind is self.agent.groq.AuthenticationError else 429, request=httpx.Request("POST", "https://x"))
        return kind("refused", response=response, body=None)

    def test_keys_come_from_both_settings_in_order(self):
        with mock.patch.dict("os.environ", {"GROQ_API_KEY": "main", "GROQ_API_KEY_BACKUP": "spare"}):
            self.assertEqual(self.agent.groq_keys(), ["main", "spare"])
        with mock.patch.dict("os.environ", {"GROQ_API_KEY": "main", "GROQ_API_KEY_BACKUP": ""}):
            self.assertEqual(self.agent.groq_keys(), ["main"])

    def test_refused_main_key_switches_to_backup_and_stays_there(self):
        made = []

        def fake_client(api_key):
            client = mock.Mock(name=api_key)
            if api_key == "main":
                client.chat.completions.create.side_effect = self.refused(self.agent.groq.AuthenticationError)
            else:
                client.chat.completions.create.return_value = "answer"
            made.append(api_key)
            return client

        with mock.patch.object(self.agent.groq, "Groq", side_effect=fake_client):
            clients = self.agent.GroqClients(["main", "spare"])
            self.assertEqual(self.agent._complete(clients, model="m"), "answer")
            # The next farm in the run starts from the key that worked.
            self.assertEqual(self.agent.GroqClients(["main", "spare"]).index, 1)
        self.assertEqual(made, ["main", "spare", "spare"])

    def test_without_a_backup_the_error_is_raised(self):
        client = mock.Mock()
        client.chat.completions.create.side_effect = self.refused(self.agent.groq.AuthenticationError)
        with mock.patch.object(self.agent.groq, "Groq", return_value=client):
            with self.assertRaises(self.agent.groq.AuthenticationError):
                self.agent._complete(self.agent.GroqClients(["main"]), model="m")


class FarmStatusesTests(TestCase):
    """The farmer's all-farms view: each farm's state after its own last check."""

    def setUp(self):
        from django.contrib.auth import get_user_model

        from farms.models import Farm

        self.user = get_user_model().objects.create_user(
            email="glance@example.com", password="Glance@12345", first_name="Glance", last_name="Farmer"
        )
        make = lambda name: Farm.objects.create(user=self.user, farm_name=name, address="Kasur", latitude=31.1, longitude=74.4)
        self.fine, self.sick, self.new = make("Fine farm"), make("Sick farm"), make("New farm")

    def test_each_farm_has_its_own_state(self):
        from notifications.models import Notification

        from health_buddy import farmer
        from health_buddy.tools import ALERT_PREFIX

        user_id = str(self.user.id)
        run = {
            "run_id": "r1", "status": "done", "dry_run": False, "trigger": "schedule", "farm_id": None,
            "finished_at": "2026-12-30T02:05:00+00:00", "started_at": "2026-12-30T02:00:00+00:00",
            "events": [
                {"at": "2026-12-30T02:00:00+00:00", "kind": "run_start"},
                *[
                    event
                    for farm in (self.fine, self.sick)
                    for event in (
                        {"at": "2026-12-30T02:01:00+00:00", "kind": "farmer_start", "farmer_id": user_id, "for_farm": str(farm.id)},
                        {"at": "2026-12-30T02:02:00+00:00", "kind": "farmer_done", "farmer_id": user_id, "for_farm": str(farm.id)},
                    )
                ],
            ],
        }
        Notification.objects.create(
            user=self.user, title=f"{ALERT_PREFIX} · Sick farm: High fungal risk", message="m",
            notification_type=Notification.NotificationType.WEATHER,
        )
        with mock.patch.object(farmer, "_recent_runs", return_value=[run]):
            statuses = {s["farm_name"]: s for s in farmer.farm_statuses(self.user, [self.fine, self.sick, self.new])}
        self.assertEqual(statuses["Fine farm"]["health"], "clear")
        self.assertEqual(statuses["Sick farm"]["health"], "needs_look")
        self.assertEqual(statuses["Sick farm"]["alert_title"], "High fungal risk")
        self.assertEqual(statuses["New farm"]["health"], "not_checked")
        self.assertIsNone(statuses["New farm"]["last_check_at"])


class RunStoreTests(SimpleTestCase):
    """Run records are copied to Supabase Storage and come back after the disk is wiped."""

    def setUp(self):
        import tempfile
        from pathlib import Path

        from health_buddy import runstore

        self.runstore = runstore
        self.dir = Path(tempfile.mkdtemp())
        runstore._restored = False
        self.addCleanup(setattr, runstore, "_restored", False)

    def fake_object(self, key, body, when):
        from datetime import datetime, timezone

        obj = mock.Mock(key=key, last_modified=datetime(2026, 12, 30, when, tzinfo=timezone.utc))
        obj.get.return_value = {"Body": mock.Mock(read=mock.Mock(return_value=body))}
        return obj

    def test_save_writes_one_object_per_run(self):
        bucket = mock.Mock()
        with mock.patch.object(self.runstore, "_bucket", return_value=bucket):
            self.runstore.save("abc123", '{"run_id": "abc123"}')
        bucket.put_object.assert_called_once_with(
            Key="health_buddy_runs/abc123.json", Body=b'{"run_id": "abc123"}', ContentType="application/json"
        )

    def test_save_never_raises(self):
        bucket = mock.Mock()
        bucket.put_object.side_effect = RuntimeError("storage down")
        with mock.patch.object(self.runstore, "_bucket", return_value=bucket):
            self.runstore.save("abc123", "{}")  # no exception

    def test_restore_brings_runs_back_once_newest_first(self):
        bucket = mock.Mock()
        bucket.objects.filter.return_value = [
            self.fake_object("health_buddy_runs/old1.json", b'{"run_id": "old1"}', 1),
            self.fake_object("health_buddy_runs/new2.json", b'{"run_id": "new2"}', 7),
            self.fake_object("health_buddy_runs/../evil.json", b"{}", 8),
        ]
        with mock.patch.object(self.runstore, "_bucket", return_value=bucket):
            self.runstore.restore(self.dir)
            self.runstore.restore(self.dir)  # the second call does nothing
        self.assertEqual(sorted(p.name for p in self.dir.iterdir()), ["new2.json", "old1.json"])
        self.assertGreater((self.dir / "new2.json").stat().st_mtime, (self.dir / "old1.json").stat().st_mtime)
        bucket.objects.filter.assert_called_once()

    def test_nothing_happens_without_supabase_storage(self):
        with mock.patch.object(self.runstore, "_bucket", return_value=None):
            self.runstore.restore(self.dir)
            self.runstore.save("abc123", "{}")
        self.assertEqual(list(self.dir.iterdir()), [])


class KeepAwakeTests(SimpleTestCase):
    """During a run on Render, the server visits its own /health/ so it does not fall asleep."""

    def test_pings_own_health_while_running_then_stops(self):
        import threading

        from health_buddy import keepawake

        pinged = threading.Event()
        with (
            mock.patch.dict("os.environ", {"RENDER_EXTERNAL_URL": "https://api.example.com/"}),
            mock.patch.object(keepawake, "PING_EVERY_SECONDS", 0.01),
            mock.patch.object(keepawake.requests, "get", side_effect=lambda *a, **k: pinged.set()) as get,
        ):
            with keepawake.keep_awake():
                self.assertTrue(pinged.wait(2))
            calls = get.call_count
            threading.Event().wait(0.1)
            self.assertEqual(get.call_count, calls)  # stopped once the run ended
        self.assertEqual(get.call_args.args[0], "https://api.example.com/health/")

    def test_does_nothing_off_render(self):
        from health_buddy import keepawake

        with mock.patch.dict("os.environ", {"RENDER_EXTERNAL_URL": ""}), mock.patch.object(keepawake.requests, "get") as get:
            with keepawake.keep_awake():
                pass
        get.assert_not_called()
