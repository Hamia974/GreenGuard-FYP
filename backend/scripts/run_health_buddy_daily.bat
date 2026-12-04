@echo off
REM Daily Health buddy run, for Windows Task Scheduler.
REM Starts the weather service if it is not running, runs the agent (live),
REM and appends everything to backend\logs\health_buddy_schedule.log.
REM The run also appears on the admin's Health buddy monitor as "Daily schedule".

setlocal
set "BACKEND=%~dp0.."
set "WEATHER=%BACKEND%\..\ai\Weather_Module\Weather_Module\api"
set "LOG=%BACKEND%\logs\health_buddy_schedule.log"
set DATABASE_PORT=6543
set PYTHONIOENCODING=utf-8

echo ==== %DATE% %TIME% ==== >> "%LOG%"

REM The agent needs live weather: start the weather service when it is down.
curl -s -o nul http://127.0.0.1:8001/docs
if errorlevel 1 (
    echo Starting the weather service... >> "%LOG%"
    start "" /b /d "%WEATHER%" "%WEATHER%\..\.venv\Scripts\python.exe" -m uvicorn main:app --host 127.0.0.1 --port 8001 >> "%LOG%" 2>&1
    timeout /t 20 /nobreak > nul
)

cd /d "%BACKEND%"
"%BACKEND%\.venv\Scripts\python.exe" manage.py run_health_buddy --scheduled %* >> "%LOG%" 2>&1
echo Exit code %ERRORLEVEL% >> "%LOG%"
endlocal
