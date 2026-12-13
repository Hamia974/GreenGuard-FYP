# Module 3 (Weather Risk): integration status

**Status: integrated and deployed** at `https://greenguard-weather.onrender.com`. The source is in `ai/Weather_Module/Weather_Module/`, a FastAPI service (port 8001 locally) that calls Open-Meteo itself and falls back to Visual Crossing when Open-Meteo's free daily limit is reached (needs `VISUAL_CROSSING_API_KEY` on the service). Its own documentation is in `docs/INTEGRATION_GUIDE.md` and `docs/MODEL_DOCUMENTATION.md`.

## How the app uses it

- **Client:** `backend/weather/services.py`, at `WEATHER_MODULE_URL` (default `http://localhost:8001`).
- **Endpoints:**
  - `GET /api/v1/weather/current/` returns the full response: `units`, the `*_reason` texts, and the nullable `forecast` and `predicted_risk_assessment`. It feeds the Weather page and the dashboard.
  - `GET /api/v1/dashboard/weather/` keeps its older flat shape, filled from the same call.
- **Leaf test:** the backend calls it for the farm's coordinates and saves the result as the report's `module3` section.
- **Health buddy:** it reads the same response each day. The run logs keep the readings and tomorrow's predicted risks for the trends graph.
- **Mock mode:** `ENABLE_MOCK_AI=True` returns `samples/sample_response.json`.

## Limits (from the module's documentation)

- The LSTM forecast covers one day ahead only. It was trained on 14 places, mostly in Punjab, so it is weaker in the north, on the coast and in Balochistan.
- For temperature it does worse than a simple "tomorrow = today" guess. For humidity and rain it does better.
- The risk thresholds are placeholders still waiting for agronomy review.
- The drought rule's "5+ dry days" High clause can never fire, because the lookback is 3 days. The AI team flagged this; the app does not change module logic.
- Reason texts are English only (`updations.md` row 13).
