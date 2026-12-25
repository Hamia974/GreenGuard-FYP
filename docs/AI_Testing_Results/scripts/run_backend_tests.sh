#!/usr/bin/env bash
# Run from backend/. Put sqlite_test_settings.py on PYTHONPATH (here: this folder).
HERE="$(cd "$(dirname "$0")" && pwd)"
export PYTHONPATH="$HERE" ENABLE_MOCK_AI=True GROQ_API_KEY="" DEBUG=True \
       SUPABASE_S3_ENDPOINT="" SUPABASE_S3_REGION="" SUPABASE_S3_ACCESS_KEY_ID="" SUPABASE_S3_SECRET_ACCESS_KEY=""
.venv/Scripts/python manage.py test --noinput -v 2 --settings=sqlite_test_settings "$@"
