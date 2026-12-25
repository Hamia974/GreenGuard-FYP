"""Test-only settings: local SQLite database and local file storage, so the test run
never touches the shared Supabase database or bucket. Not used in production."""
from pathlib import Path
from config.settings import *  # noqa

HERE = Path(__file__).resolve().parent
DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": str(HERE / "test.sqlite3")}}
MEDIA_ROOT = str(HERE / "test_media")
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage", "OPTIONS": {"location": MEDIA_ROOT}},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
