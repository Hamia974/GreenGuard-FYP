# Health Buddy — GreenGuard's farm-checking agent

**Status:** working, first live alert sent 2026-12-04 · **Code:** `backend/health_buddy/` · **Run:** `python manage.py run_health_buddy`

## What it does
Health Buddy is an AI agent that checks each farmer's farms every morning and sends an alert (in the app and as a phone push notification) only when something needs attention. For every farm it reads three things GreenGuard already has: **today's and tomorrow's weather risk** (Module 3), the **latest soil test** (Module 2) and the **latest leaf tests** (Module 1). It then reasons across them together. For example, it can tell that dry soil on the last test plus high drought risk tomorrow means the farmer should check the crop. If nothing needs attention, it stays silent.

**First live alert (BT Farm Multan):**
> *Dry soil and high drought risk.* Your soil test from 19 days ago shows moisture at 30%, below the 50–75% your chickpea needs, and drought risk is high today and tomorrow. Dry soil can stress the crop. Look closely at the crop and do a new soil test.

## How it works
1. The command loads each active farmer who has farms. **Each farm is checked in its own conversation with the model**, so a farmer with many farms has every farm checked in full (the 12-step limit applies per farm, not per farmer).
2. A language model (Groq API, `openai/gpt-oss-120b`) receives the agent's instructions and a set of tools. **The model decides which tools to call and in what order.**
3. Tools read GreenGuard's own data; results go back to the model; the loop repeats (up to 12 steps).
   Keys (`backend/ai_services/groq_keys.py`): the agent's main key is `GROQ_API_KEY`; the soil test's voice input uses `GROQ_API_KEY_BACKUP` first. Each uses the other key as its backup when Groq refuses its own (expired, revoked or out of quota); the agent then keeps the working key for the rest of the run. With keys from two Groq accounts, heavy voice use cannot use up the agent's quota. Two keys from the same account share one quota, so they only cover a bad key. With one key set, both features use it.
4. The model either calls `send_alert` (one notification per farm) or finishes without alerting, then writes a one-line summary per farm.

| Tool | What it returns / does |
|---|---|
| `list_farms` | The farmer's farms (id and name only, with no address or coordinates) |
| `get_weather` | Today's weather and fungal, heat and drought risk with reasons; tomorrow's forecast risk |
| `get_latest_soil_test` | Date and age, soil score and label, nutrients needing attention, pH, moisture and light against the ideal range |
| `get_latest_leaf_tests` | Last 3 tests: outcome (disease found, healthy or could not tell), disease, confidence, crop, photo warnings |
| `get_recent_alerts` | Alerts already sent in the last 7 days, so it doesn't repeat itself |
| `send_alert` | **The only action:** one alert in three parts (what it noticed, why it matters, a next step chosen from a fixed list). Saved in the farmer's bell and pushed to their devices |

## Guardrails
- **Enforced in code:** tools only see the farmer's own farms (and, in a one-farm check, only that farm's past alerts). At most one alert per farm per day. Alert length is capped. The next step must be one of: do a leaf test, take a new photo, do a soil test, look at the crop, or talk to the agriculture officer; anything else is rejected. No tool can change data or any AI module's result.
- **Enforced in the instructions:** use only tool data; never diagnose or second-guess a module. No pesticide, fertiliser, dose or watering advice. Always say how old a test result is.
- **Safety while testing:** `--dry-run` decides alerts but saves nothing.

## How it was built
- **A new Django app,** `health_buddy`, with `data.py` (reads stored results and the weather service), `tools.py` (tool definitions and guardrails), `agent.py` (the tool loop) and `management/commands/run_health_buddy.py`.
- **Provider:** Groq's free API (`groq==1.7.0`). The tool-calling loop is written by hand. The key is read from `GROQ_API_KEY` in `backend/.env`, never committed. The model can be changed with `HEALTH_BUDDY_MODEL`.
- **Database:** alerts reuse the existing `notifications` table. Phone alerts added one table, `push_subscriptions` (migration `notifications/0002`), which stores each device a farmer turned alerts on for.
- **Hardened during testing:**
  - It waits and retries on Groq's free-tier rate limit.
  - It reconnects to the database after long waits.
  - It prints UTF-8 output on Windows.
  - Its instructions were tightened after an early run suggested irrigation.

## Live monitor (Admin → Health buddy)
**Admin Dashboard → Health buddy** shows:
- every run: daily schedule, command line, or started from the screen
- for the selected run, a live timeline that updates every 1.5 s: the model's reasoning, each tool call, a one-line summary of what it returned, every alert, and the outcome for each farmer
- **Run now**, with **Dry run** (saves nothing) or **Live**

Each run is logged to `backend/logs/health_buddy/<run_id>.json` (git-ignored, so the shared database stays untouched). The admin-only API is `GET/POST /api/v1/admin/health-buddy/runs/` and `GET /api/v1/admin/health-buddy/runs/<run_id>/`. **Example:** a dry run over 4 farmers made 37 tool calls and decided 5 alerts in about 4 minutes. The agent also skipped a farm on its own because it had already alerted that farmer earlier the same day.

## Phone alerts (web push)
A farmer turns alerts on per device in **Profile → Alerts on this phone** or on the Health buddy page. The device is re-linked to whoever is signed in each time the page checks, so a shared browser sends alerts to the current account. Every alert the Health buddy saves is also pushed to those devices (free, using `pywebpush` and VAPID keys from `backend/.env`). Phones need the site on `https://`; Chrome does not allow push in incognito windows.

## The farmer's page (Health buddy)
One screen for the farm chosen in the header, without scrolling:
- **All your farms** (when the farmer has more than one): a bar split by state and one button per farm with **Needs a look / All clear / Not checked yet**. Only farms that need a look get an alert; this is where the farmer sees that the rest are fine. Tapping a farm opens it. A farm counts as checked only if a run really checked it.
- **The agent** is shown first: a heart in the centre with its six tools around it (your farms, weather, soil test, leaf tests, past alerts, send alert). While a check runs, each tool lights up as it is called, and its answer appears beside it in one line.
- **Once the check finishes,** that space changes to one card: on the left, **Needs a look / All clear** with what it noticed and one button for the next step; on the right, a graph of what it has seen. The graph has three tabs: soil score per soil test, weather risks per day with tomorrow's forecast dashed, and the leaf test result per test. Higher on the graph is always better. **Watch the agent / See what it found** switches between the two views. Clicking a tool opens its graph.
- **Under both views:** "Checks your farm every day at 7:00 AM and alerts you if something needs a look", when it last checked and when it checks next, **Check now** (a real check of that farm, at most every 10 minutes, otherwise it says how long to wait), and the alerts switch for this device.

API: `GET /api/v1/health-buddy/?farm_id=` (`farms` lists every farm with `health`, `last_check_at` and `alert_title`; includes `trends` with past weather readings and tomorrow's forecast from the run logs), `POST /api/v1/health-buddy/check/`.

## Running it
```
python manage.py run_health_buddy --dry-run --farm <farm_id>   # test one farm, save nothing
python manage.py run_health_buddy                               # all farmers, saves alerts
python manage.py run_health_buddy --show-data --farm <farm_id> # print what the agent sees (no AI call)
python manage.py run_health_buddy --list-models                # models the Groq key can use
```
The weather service (port 8001) must be running. **Daily:** Windows Task Scheduler runs `backend/scripts/run_health_buddy_daily.bat`. It wakes the weather service in `WEATHER_MODULE_URL` (or starts the local one on port 8001 when that URL is local and down, logging it to `backend/logs/weather_service.log`), runs the agent with `--scheduled`, and appends to `backend/logs/health_buddy_schedule.log`. To create the task: `schtasks /create /tn "GreenGuard Health Buddy" /tr "<repo>\backend\scripts\run_health_buddy_daily.bat" /sc daily /st 07:00 /f`; to check it: `schtasks /query /tn "GreenGuard Health Buddy" /v /fo list`. In production the Vercel cron runs the check instead, so the task is only a laptop backup.

**Daily, hosted (Vercel + Render):** Vercel Cron calls the website's `/api/cron/health-buddy` route every day at 02:00 UTC (7:00 AM in Pakistan; on Vercel's free plan it can start any time in that hour). The route calls the backend's `POST /api/v1/health-buddy/scheduled-run/` with a shared secret, and the backend runs the check in the background. Setup: the same random secret as `CRON_SECRET` on Vercel and `HEALTH_BUDDY_CRON_SECRET` on Render, plus `GROQ_API_KEY` (and the VAPID keys for phone alerts) on Render. Turn off the Windows task once the hosted one works, so farms are not checked twice. Render's free plan wipes the server's disk when it sleeps, so each run record is also copied to Supabase Storage (`health_buddy_runs/<run_id>.json` in the media bucket) after every farm, every alert and at the end, and the first request after a restart brings the recent 100 back (`health_buddy/runstore.py`). While a run is going, the backend visits its own `RENDER_EXTERNAL_URL/health/` every 4 minutes so Render does not put it to sleep half way (`health_buddy/keepawake.py`).

## Limits and next steps
- **Groq's free tier** limits tokens per minute; a full run over many farmers will be slow. Farm data (without names or addresses) is sent to Groq.
- **Alerts are English only;** the modules' reason texts are English too (see `updations.md` rows 13 and 15).
- **Next:**
  1. Show a "Health buddy" badge on its notifications in the app.
  2. Optional: Urdu alerts.
  3. After deployment: a server cron job instead of Windows Task Scheduler, and run logs in a database table instead of files.
