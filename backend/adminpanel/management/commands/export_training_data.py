"""python manage.py export_training_data [--since 2026-12-01] [--until ...] [--only leaf|soil] [--no-images] [--limit N] [--out DIR]

Exports the stored leaf tests (with their photos) and soil tests into a
folder, ready for an expert to relabel and for retraining. Read-only: the
database and storage are not changed. Default: the last 28 days, into
backend/exports/training-data-<date> (kept out of git: it holds farmers' data).
"""

from datetime import datetime, time, timedelta
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from adminpanel.training_export import export_training_data


def _day(text: str, option: str):
    try:
        day = datetime.strptime(text, "%Y-%m-%d").date()
    except ValueError as exc:
        raise CommandError(f"{option} must be a date like 2026-12-01.") from exc
    return timezone.make_aware(datetime.combine(day, time.min), timezone.get_default_timezone())


class Command(BaseCommand):
    help = "Export stored leaf and soil tests (with leaf photos) for relabelling and retraining. Read-only."

    def add_arguments(self, parser):
        parser.add_argument("--since", help="First day to include, YYYY-MM-DD (default: 28 days ago).")
        parser.add_argument("--until", help="Last day to include, YYYY-MM-DD (default: today).")
        parser.add_argument("--only", choices=["leaf", "soil"], help="Export only leaf or only soil tests.")
        parser.add_argument("--no-images", action="store_true", help="Leave out the leaf photos (CSV only).")
        parser.add_argument("--limit", type=int, help="At most this many rows of each kind, most useful first.")
        parser.add_argument("--out", help="Folder to write (default: backend/exports/training-data-<date>).")

    def handle(self, *args, **options):
        now = timezone.now()
        until = _day(options["until"], "--until") + timedelta(days=1) if options["until"] else now
        since = _day(options["since"], "--since") if options["since"] else now - timedelta(days=28)
        if since >= until:
            raise CommandError("--since must be before --until.")
        if options["limit"] is not None and options["limit"] < 1:
            raise CommandError("--limit must be 1 or more.")

        stamp = timezone.localtime(now).strftime("%Y%m%d-%H%M")
        folder = Path(options["out"]) if options["out"] else Path(settings.BASE_DIR) / "exports" / f"training-data-{stamp}"
        if folder.exists() and any(folder.iterdir()):
            raise CommandError(f"{folder} already has files in it; choose another --out.")

        self.stdout.write(f"Exporting tests from {since:%Y-%m-%d %H:%M} to {until:%Y-%m-%d %H:%M} ...")
        result = export_training_data(
            since,
            until,
            folder,
            leaf=options["only"] != "soil",
            soil=options["only"] != "leaf",
            images=not options["no_images"],
            limit=options["limit"],
        )

        leaf = result.summary["leaf"]
        if options["only"] != "soil":
            share = leaf["uncertain_share"]
            self.stdout.write(
                f"  Leaf tests: {result.leaf_rows} ({leaf['uncertain']} unsure"
                + (f", {share:.1%}" if share is not None else "")
                + ")"
                + ("" if options["no_images"] else f", photos saved: {result.images_saved}")
            )
            if result.image_errors:
                self.stdout.write(self.style.WARNING(f"  Photos that could not be read: {result.image_errors}"))
        if options["only"] != "leaf":
            self.stdout.write(f"  Soil tests: {result.soil_rows} ({result.summary['soil']['atypical']} atypical)")
        self.stdout.write(self.style.SUCCESS(f"Done: {folder}"))
        self.stdout.write("It holds farmers' photos and answers: keep it private, never commit or share it.")
