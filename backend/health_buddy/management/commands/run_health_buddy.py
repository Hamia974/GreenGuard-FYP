"""python manage.py run_health_buddy [--dry-run] [--email ...] [--farm ...] [--show-data] [--list-models]

Runs the Health buddy for every active farmer with farms (or one farmer /
one farm). --dry-run lets the agent decide but saves no notification.
--show-data prints what the agent would see, without calling Groq.
Schedule it once a day (Windows Task Scheduler or cron).
"""

import json
import sys

import groq
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

from farms.models import Farm
from health_buddy import data
from health_buddy.runner import run_all


class Command(BaseCommand):
    help = "Run the Health buddy agent: check each farm's weather, soil and leaf tests, and alert farmers."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Decide alerts but do not save them.")
        parser.add_argument("--email", help="Only this farmer.")
        parser.add_argument("--farm", help="Only this farm id.")
        parser.add_argument("--model", help=f"Groq model id (default: {settings.HEALTH_BUDDY_MODEL}).")
        parser.add_argument("--show-data", action="store_true", help="Print the data the agent would see; no AI call.")
        parser.add_argument("--list-models", action="store_true", help="List the Groq models your key can use.")
        parser.add_argument("--scheduled", action="store_true", help="Mark the run as the daily scheduled one.")

    def handle(self, *args, **options):
        # Windows consoles default to cp1252; alerts can hold any character.
        for stream in (sys.stdout, sys.stderr):
            if hasattr(stream, "reconfigure"):
                stream.reconfigure(encoding="utf-8", errors="replace")
        if options["list_models"]:
            try:
                models = groq.Groq().models.list()
            except groq.GroqError as exc:
                raise CommandError(f"Could not list Groq models: {exc}") from exc
            for model in sorted(m.id for m in models.data):
                self.stdout.write(model)
            return

        users = get_user_model().objects.filter(is_active=True, farms__isnull=False).distinct()
        if options["email"]:
            users = users.filter(email__iexact=options["email"])
            if not users.exists():
                raise CommandError("No active farmer with farms has that email.")
        if options["farm"]:
            users = users.filter(farms__id=options["farm"]).distinct()
            if not users.exists():
                raise CommandError("No active farmer owns that farm id.")

        if options["show_data"]:
            for user in users:
                farms = Farm.objects.filter(user=user)
                if options["farm"]:
                    farms = farms.filter(id=options["farm"])
                for farm in farms:
                    snapshot = {
                        "farmer": user.email,
                        "farm": data.farm_summary(farm),
                        "weather": data.weather_for(farm),
                        "soil": data.latest_soil_test(farm),
                        "leaf": data.latest_leaf_tests(farm),
                    }
                    self.stdout.write(json.dumps(snapshot, indent=2, default=str))
            return

        mode = "DRY RUN (nothing saved)" if options["dry_run"] else "LIVE (alerts are saved)"
        self.stdout.write(self.style.NOTICE(f"Health buddy - {mode} - model {options['model'] or settings.HEALTH_BUDDY_MODEL}"))
        counter = {"sent": 0}

        def report(outcome):
            self.stdout.write("")
            self.stdout.write(f"== {outcome.user_email} ({outcome.steps} steps)")
            if outcome.error:
                self.stdout.write(self.style.ERROR(f"   {outcome.error}"))
            for alert in outcome.alerts:
                counter["sent"] += 1
                self.stdout.write(self.style.SUCCESS(f"   ALERT {alert['title']}"))
                self.stdout.write(f"         {alert['message']}")
            if outcome.summary:
                for line in outcome.summary.splitlines():
                    self.stdout.write(f"   {line}")

        recorder = run_all(
            dry_run=options["dry_run"],
            trigger="schedule" if options["scheduled"] else "command",
            email=options["email"],
            farm_id=options["farm"],
            model=options["model"],
            on_farmer_done=report,
        )
        verb = "would be sent" if options["dry_run"] else "sent"
        self.stdout.write("")
        self.stdout.write(
            self.style.NOTICE(f"Done: {counter['sent']} alert(s) {verb}. Run {recorder.run_id} is on the admin monitor.")
        )
