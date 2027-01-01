# GreenGuard

AI-assisted plant health monitoring for farmers, built as a Final Year Project.

A farmer gets three independent checks from a phone or browser: what disease a leaf photo most likely shows, how healthy the soil looks, and what risks the weather poses to the farm. A **Health buddy** agent checks every farm each morning and alerts the farmer when something needs a look. The app is in English and Urdu (right to left).

## Modules

Each AI module has one job and returns its own JSON. The backend stores the outputs unchanged and never combines them into one diagnosis.

| Module | What it does | Where it runs |
|---|---|---|
| **1 Disease Detection** | Top 3 diseases from one leaf photo; `status: "uncertain"` when not confident | Hosted by the AI team (`DISEASE_MODULE_URL`, `X-API-Key`) |
| **2 Soil & Nutrient Health** | Risk for 6 nutrients from a questionnaire, pH/moisture/light check, 0–100 soil score | Hosted, or `ai/Stress_Module` (port 8002) |
| **3 Weather Risk** | Fungal, heat and drought risk from farm coordinates (Open-Meteo + rules) | `ai/Weather_Module/Weather_Module` (port 8001) |
| **4 Integrated Report** | Shows the three results side by side. Not an AI model. | Backend + frontend |
| **Health buddy** | Daily agent (Groq) that checks each farm separately from its latest results and alerts only when something needs a look | Backend, see [docs/HEALTH_BUDDY.md](docs/HEALTH_BUDDY.md) |

Contracts: [ai/API_CONTRACT.md](ai/API_CONTRACT.md) (Module 1), [ai/BACKEND_HANDOFF.md](ai/BACKEND_HANDOFF.md) (Modules 2 and 3), [docs/REST_API_SPEC.md](docs/REST_API_SPEC.md).

## Architecture

```
Browser (Next.js) ──cookies──▶ Django REST API ──▶ Modules 1, 2, 3
                                     │          ──▶ Groq (Health buddy, voice fill)
                                     │          ──▶ Azure Speech (Listen in Urdu)
                                     ▼
                               PostgreSQL (Supabase)
```

- The frontend talks only to `/api/v1/`, never to an AI service.
- **Leaf test:** the backend calls Module 1, attaches the farm's latest soil result, calls Module 3, and saves one report.
- Login uses JWTs in HttpOnly cookies with CSRF protection ([docs/AUTHENTICATION.md](docs/AUTHENTICATION.md)).
- Roles: **Farmer** and **Admin**.
- **Listen** reads results aloud (leaf result, weather, Health buddy, voice fill). The backend gets the audio from Azure Speech when it is set up; otherwise the device's own voice is used ([REST_API_SPEC.md, Read Aloud](docs/REST_API_SPEC.md)).

**Pages:** Home, Health buddy, Leaf test, Soil test, Weather, Farms, History, Notifications, Profile, and Admin (overview, users, leaf tests, Health buddy runs).

## Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS 4, Base UI, TanStack Query, React Hook Form, Zod, Axios, next-intl, Recharts, Three.js, Lucide |
| Backend | Django 6, Django REST Framework, Simple JWT, django-filter, Pillow, Gunicorn, Groq SDK, Azure Speech (REST), django-storages + boto3, pywebpush |
| Database | PostgreSQL 17 on Supabase (shared); PostgreSQL 16 locally and in CI |
| AI services | FastAPI (scikit-learn/XGBoost for Module 2; rules plus an LSTM forecast for Module 3) |

## Layout

```
frontend/   Next.js app (app/, features/, components/, lib/, messages/en + ur)
backend/    Django apps: authentication, users, farms, module1, module2, weather,
            predictions, history, dashboard, notifications, adminpanel,
            ai_services, health_buddy
ai/         AI team deliveries (Module 2, Module 3) and contracts
docs/       Specifications and notes
```

Specifications, in priority order: `GREEN_GUARD_SYSTEM_SPECIFICATION_V2.md`, `REST_API_SPEC.md`, `DATABASE_SPECIFICATION.md`, `UI_SPECIFICATION.md`, `AI_MODULE_DELIVERY_SPECIFICATION.md` (all in `docs/`).

## Running locally

Needs Node.js 22, Python 3.12+, and PostgreSQL (local or the shared Supabase database).

**Database.** `backend/.env` has two blocks; only one may be active.
- **Local** (default in `.env.example`): an empty `greenguard_db`. Always use this for tests.
- **Shared Supabase:** Session Pooler, port 5432, `DATABASE_SSLMODE=require`. Get the password privately from the database owner. Only one person runs migrations on it, after telling the team. Never run `flush`, `test`, `loaddata` or bulk deletes against it. Keep `ENABLE_MOCK_AI=False` while connected to it, so fake mock results are never saved as real ones.

**Backend**
```bash
cd backend
python -m venv .venv && .venv\Scripts\activate   # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # fill in real values
python manage.py migrate    # local database only
python manage.py runserver  # http://localhost:8000, health check at /health/
```

**AI services** (only when `ENABLE_MOCK_AI=False`)
```bash
cd ai/Weather_Module/Weather_Module/api && python -m uvicorn main:app --port 8001   # Module 3
cd ai/Stress_Module/api && uvicorn main:app --port 8002                           # Module 2, if not hosted
```
Module 1 is always the hosted service; ask the AI team for `GREENGUARD_API_KEY`.

**Frontend**
```bash
cd frontend
npm ci
cp .env.local.example .env.local
npm run dev                 # http://localhost:3000
```
Use `localhost`, not `127.0.0.1`, for both apps; mixing them breaks the login cookies.

**Health buddy.** Set `GROQ_API_KEY` (and the `VAPID_*` keys for phone alerts) in `backend/.env`; `GROQ_API_KEY_BACKUP`, from a second account, is the fallback key. In production the daily 7:00 AM (Pakistan time) run is a Vercel cron job (`frontend/vercel.json`, 02:00 UTC); on a Windows machine `backend/scripts/run_health_buddy_daily.bat` with Task Scheduler does the same. See [docs/HEALTH_BUDDY.md](docs/HEALTH_BUDDY.md).

**Listen (optional).** Set `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` (for example `eastasia`) in `backend/.env`. `SPEECH_VOICE_UR` picks the Urdu voice (default `ur-PK-UzmaNeural`; `ur-PK-AsadNeural` is the male voice). Without them, Listen uses the device's own voice.

## Training data export

Every leaf test (photo, top 3, confidence, model version) and soil test (all answers and the result) is stored. To collect them for relabelling and retraining:

```bash
cd backend
python manage.py export_training_data --since 2026-12-01      # also: --until, --only leaf|soil, --no-images, --limit N, --out DIR
```

It writes `backend/exports/training-data-<date>/`: `leaf/leaf_tests.csv` with the photos in `leaf/images/` (unsure and low-confidence tests first, an empty `confirmed_class` column for the expert), `soil/soil_tests.csv` (empty `lab_*` columns for lab results), `summary.json` and a README. It only reads: nothing in the database or storage changes. The folder holds farmers' data, so `backend/exports/` is in `.gitignore`.

## Settings

Every variable is listed and explained in `backend/.env.example`, `frontend/.env.local.example` and the root `.env.example` (Docker only). Never commit real values. With `DEBUG=False` the backend refuses to start if `SECRET_KEY` or `DATABASE_PASSWORD` is missing.

**Mock mode:** `ENABLE_MOCK_AI=True` returns fixed responses that match the AI contracts, so no AI service needs to run. Use it only with a local database, never the shared Supabase one.

## Checks

```bash
cd backend && python manage.py check && python manage.py test --noinput   # local database only
cd frontend && npm run check:i18n && npm run typecheck && npm run lint
```
`npm run build` uses the same `.next` folder as `npm run dev`, so stop the dev server first. CI (`.github/workflows/ci.yml`) runs these on every push with its own throwaway database. When a push to `main` changes `backend/` and the checks pass, it starts a Render deploy through the `RENDER_DEPLOY_HOOK_URL` repository secret. The frontend has no automated tests yet.

## Docker

`docker-compose.yml` runs PostgreSQL, the backend, the frontend and Modules 2 and 3 (`cp .env.example .env`, then `docker compose up --build -d` and `docker compose exec backend python manage.py migrate`). It validates but has not been run end to end. `docker compose down -v` deletes the database and uploads.

## Deployment

| Part | Where |
|---|---|
| Frontend | Vercel; also runs the daily 7:00 AM Health buddy cron and forwards `/api/v1` to the backend |
| Backend (Django) | Render, Docker, Singapore |
| AI services (Modules 1, 2, 3) | Render |
| Database and files | Supabase Postgres; leaf photos and Health buddy run records in Supabase Storage |
| Read aloud | Azure Speech (optional) |

Render's free plan sleeps a service after about 15 minutes idle, so the first request after a quiet spell is slow. For a demo on one laptop, everything can run locally against the same database.

## Known limits

- Rate limits are counted per server process, not in a shared cache.
- Verification and password-reset emails need the `EMAIL_*` settings for a real mail service (Brevo notes in `backend/.env.example`); without them the emails only go to the backend log.
- Logout does not revoke an access token that was already issued; it expires within 10 minutes.
- Open-Meteo's free tier is for non-commercial use only.
- Backend and database notes from the frontend work are in [updations.md](updations.md).

## Credits

Crop, soil, irrigation and symptom photos in `frontend/public/images/` are from Wikimedia Commons; see [CREDITS.json](frontend/public/images/CREDITS.json). The AI modules were built by the GreenGuard AI team.
