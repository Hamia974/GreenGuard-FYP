# Module 1 (Disease Detection): integration status

**Status: integrated and live.** The AI team hosts Module 1 as a FastAPI service on Render. Its contract is `ai/API_CONTRACT.md`.

## How the app uses it

- **Client:** `backend/ai_services/disease_module_client.py`, set up with `DISEASE_MODULE_URL`, `DISEASE_MODULE_REQUEST_TIMEOUT_SECONDS` (60) and `GREENGUARD_API_KEY`. The key is sent as `X-API-Key` and never reaches the frontend. The client retries once on a timeout or HTTP 503 only.
- **Leaf test:** `POST /api/v1/predictions/analyze/` saves the service response unchanged as the report's `module1` section, including `status: "uncertain"` with `prediction: null`.
- **Standalone endpoint:** `POST /api/v1/module1/analyze/` (REST_API_SPEC.md §8B) saves a `DiseaseCheck`. The old Disease Check page now redirects to the Leaf test.
- **Mock mode:** `ENABLE_MOCK_AI=True` returns the contract's "confident" example.

## Limits (from `ai/API_CONTRACT.md`)

- It covers 7 crops: wheat, rice, cotton, maize, sugarcane, tomato and potato.
- With a crop chosen, confidence is a share within that crop, so it is only comparable with other answers for the same crop.
- How good the top 3 is varies a lot by crop. For rice it is barely better than chance.
- The crop-mismatch check is turned off, because it rejected more correct crops than real mistakes.
- On the free Render plan, a cold start can take 30 seconds or more, so the app warns that a check may take up to a minute.

The September 2026 integration record, including the retired Fusion pipeline, is in git history.
