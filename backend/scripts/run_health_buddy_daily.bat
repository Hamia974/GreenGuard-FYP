@echo off
REM Daily Health buddy run, for Windows Task Scheduler (7:00 AM).
REM Wakes the weather service the backend uses (WEATHER_MODULE_URL in .env),
REM runs the agent (live), and appends everything to
REM backend\logs\health_buddy_schedule.log.
REM The run also appears on the admin's Health buddy monitor as "Daily schedule".

setlocal
set "BACKEND=%~dp0.."
set "WEATHER=%BACKEND%\..\ai\Weather_Module\Weather_Module\api"
set "LOG=%BACKEND%\logs\health_buddy_schedule.log"
set "WEATHER_LOG=%BACKEND%\logs\weather_service.log"
set DATABASE_PORT=6543
set PYTHONIOENCODING=utf-8

echo ==== %DATE% %TIME% ==== >> "%LOG%"

REM Which weather service the backend uses (default: the local one).
set "WEATHER_URL=http://localhost:8001"
for /f "usebackq tokens=1,* delims==" %%A in (`findstr /b /c:"WEATHER_MODULE_URL=" "%BACKEND%\.env"`) do set "WEATHER_URL=%%B"

REM The agent needs live weather. A local service is started when it is down;
REM its output goes to its own log, because a running process keeps its log
REM file locked and would stop this script from writing to the main log.
echo %WEATHER_URL% | findstr /i "localhost 127.0.0.1" > nul
if not errorlevel 1 (
    curl -s -o nul -m 5 "%WEATHER_URL%/health"
    if errorlevel 1 (
        echo Starting the local weather service... >> "%LOG%"
        start "" /b /d "%WEATHER%" "%WEATHER%\..\.venv\Scripts\python.exe" -m uvicorn main:app --host 127.0.0.1 --port 8001 >> "%WEATHER_LOG%" 2>&1
        timeout /t 20 /nobreak > nul
    )
) else (
    REM A hosted service may be asleep: wake it first (up to 90 s).
    echo Waking %WEATHER_URL% ... >> "%LOG%"
    curl -s -o nul -m 90 "%WEATHER_URL%/health"
)

cd /d "%BACKEND%"
"%BACKEND%\.venv\Scripts\python.exe" manage.py run_health_buddy --scheduled %* >> "%LOG%" 2>&1
echo Exit code %ERRORLEVEL% >> "%LOG%"
endlocal
