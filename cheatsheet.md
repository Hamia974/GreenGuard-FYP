# Demo day cheatsheet

All commands are for **PowerShell** on the project laptop. Run them from the project folder:

```powershell
cd D:\Python\nnn\GreenGuard-FYP
```

The live site is https://green-guard-fyp.vercel.app. Its backend and AI services sleep on Render's free plan after about 15 minutes.

---

## 1. Before the demo (5 minutes before)

Open the live site once. Opening the home or login page wakes every service. To wake them by hand and see if they answer:

```powershell
foreach ($u in "https://greenguard-api-zch1.onrender.com/health/",
               "https://greenguard-weather.onrender.com/health",
               "https://greenguardai-gba4.onrender.com/health",
               "https://gg-module1.onrender.com/health") {
  try { $r = Invoke-WebRequest $u -UseBasicParsing -TimeoutSec 90; "$($r.StatusCode)  $u" } catch { "DOWN  $u" }
}
```

All four should say `200`. The first call can take up to a minute while the servers wake up. Then run one leaf test and one soil test yourself.

---

## 2. If the live site fails: run everything on the laptop

The laptop uses the same database as the live site, so all accounts, farms and reports are there.

Open **two PowerShell windows** and keep both open during the demo.

**Window 1: backend (port 8000)**

```powershell
cd D:\Python\nnn\GreenGuard-FYP\backend
$env:PYTHONUTF8 = 1
.\.venv\Scripts\python.exe manage.py runserver 8000
```

**Window 2: website (port 3000)**

```powershell
cd D:\Python\nnn\GreenGuard-FYP\frontend
npm run dev
```

Then open **http://localhost:3000** (use `localhost`, not `127.0.0.1`, or login will fail).

The first time you open each page, `npm run dev` takes a few seconds to build it. To make every page fast, build it once instead (takes a few minutes):

```powershell
cd D:\Python\nnn\GreenGuard-FYP\frontend
npm run build
npm start
```

### If one AI service on Render is down: run it on the laptop

Weather and soil have local copies. Start the one you need in a **new window**, then point the backend at it (see below).

**Weather (port 8001)**

```powershell
cd D:\Python\nnn\GreenGuard-FYP\ai\Weather_Module\Weather_Module\api
..\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001
```

**Soil (port 8002)**

```powershell
cd D:\Python\nnn\GreenGuard-FYP\ai\Stress_Module\api
..\.venv\Scripts\python.exe main.py
```

Then in `backend\.env` change the line for that service, save, and restart the backend (Ctrl+C in Window 1, then run it again):

```
WEATHER_MODULE_URL=http://localhost:8001
STRESS_MODULE_URL=http://localhost:8002
```

Change them back to the `onrender.com` addresses after the demo.

The leaf service has **no local copy**. If it is down, use mock AI (next section).

---

## 3. Turn on mock AI (if the AI services are down)

With mock AI on, the backend gives a **fixed example answer** instead of calling the AI services. This is the same for every leaf, soil and weather check: every leaf photo gets the same disease. The results are still saved like normal ones, and the admin page shows "Mock mode". Say so if asked.

**On the laptop:** in `backend\.env` set

```
ENABLE_MOCK_AI=True
```

Save, then restart the backend (Ctrl+C in Window 1, run it again).

**On the live site:** Render dashboard → the backend service (the one at `greenguard-api-zch1.onrender.com`) → **Environment** → set `ENABLE_MOCK_AI` to `True` → **Save changes**. Render redeploys in a few minutes.

**Turn it off afterwards:** set it back to `False` the same way.

---

## 4. Health buddy 7:00 AM daily check

Windows Task Scheduler runs `backend\scripts\run_health_buddy_daily.bat` every day at 7:00 AM. It wakes the weather service, checks every farm, and sends alerts. It only runs when the laptop is **on and you are logged in**. If the laptop was off at 7:00, it runs as soon as you log in.

**See when it runs next and if the last run worked** (`Last Result: 0` means it worked):

```powershell
schtasks /query /tn "GreenGuard Health Buddy" /v /fo list | Select-String "Next Run|Last Run|Last Result"
```

**Set it up again** (if the task is missing, or on another laptop; change the path if needed):

```powershell
schtasks /create /tn "GreenGuard Health Buddy" /tr "D:\Python\nnn\GreenGuard-FYP\backend\scripts\run_health_buddy_daily.bat" /sc daily /st 07:00 /f
```

**Run the check now** (sends real alerts to farmers):

```powershell
schtasks /run /tn "GreenGuard Health Buddy"
```

**Test it without sending anything** (dry run, prints the alerts it would send):

```powershell
cd D:\Python\nnn\GreenGuard-FYP\backend
$env:PYTHONUTF8 = 1
.\.venv\Scripts\python.exe manage.py run_health_buddy --dry-run
```

**What happened in the last runs:**

```powershell
Get-Content D:\Python\nnn\GreenGuard-FYP\backend\logs\health_buddy_schedule.log -Tail 30
```

Every run also shows on the admin's **Health buddy** page. Farmers can also press **Check now** on their own Health buddy page (once every 10 minutes).

---

## 5. Quick fixes

| Problem | Fix |
|---|---|
| Login works on the laptop but pages say "not signed in" | Open `http://localhost:3000`, not `127.0.0.1:3000` |
| "Port 8000 / 3000 is already in use" | That server is already running. Use it, or close its window first |
| First leaf test is slow on the live site | The leaf service was asleep. Wait up to a minute, or wake it first (section 1) |
| Leaf test says "prediction failed" on the live site | On Render, check the backend has `DISEASE_MODULE_URL` and `GREENGUARD_API_KEY` set, or turn on mock AI |
| Weather page says "unavailable" | Wake the weather service (section 1) and press **Check again** |
