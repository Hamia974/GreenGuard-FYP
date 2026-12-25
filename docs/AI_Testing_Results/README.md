# AI Testing Results — evidence files

Supporting files for [`../AI_Testing_and_Evaluation_Report.md`](../AI_Testing_and_Evaluation_Report.md) and [`../AI_Test_Cases.md`](../AI_Test_Cases.md). All were produced or re-run on 25 December 2026; the Module 1 files on 26 December 2026. No model was retrained or changed.

Local folder paths in the logs are replaced with `<repo>` and `<workdir>`. Farmer and farm names are replaced with labels.

## figures/

| File | Shows | Report section |
|---|---|---|
| `m1_top3_by_crop.png` | Module 1: right disease in the top 3, by crop (AI team's 508-photo evaluation) | 3 |
| `m1_display_strategy.png` | Module 1: how often each display strategy is right | 3 |
| `m1_confusion_matrices.png` | Module 1: confusion matrix per crop on 508 web photos | 3 |
| `m1_per_class_f1.png` | Module 1: F1 per disease class on 508 web photos | 3 |
| `m2_confusion_matrices.png` | Module 2: confusion matrix for each of the 6 nutrients (test set) | 4 |
| `m2_per_nutrient_metrics.png` | Module 2: accuracy and macro F1 per nutrient against a random guess | 4 |
| `m2_class_balance.png` | Module 2: low / medium / high counts in the test set | 4 |
| `m2_confidence_vs_accuracy.png` | Module 2: calibration (confidence against accuracy) | 4 |
| `m2_model_comparison.png` | Module 2: XGBoost against other model types (AI team) | 6 |
| `m2_ablation.png` | Module 2: F1 change when each feature group is removed | 6 |
| `m3_forecast_mae_vs_baselines.png` | Module 3: LSTM error against the persistence and climatology baselines | 5 |
| `m3_forecast_vs_actual_lahore.png` | Module 3: forecast against the real weather, Lahore test period | 5 |
| `m3_temperature_error_histogram.png` | Module 3: spread of temperature errors | 5 |
| `m3_forecast_risk_agreement.png` | Module 3: risk from the forecast against risk from the real next day | 5 |
| `hb_tool_usage.png` | Health Buddy: tool calls in 31 runs | 9 |
| `hb_check_duration.png` | Health Buddy: time per check | 9 |

## data/

| File | Contents |
|---|---|
| `m1_results.json` | Module 1 re-scoring of the AI team's per-photo results: overall, per crop, per class (precision, recall, F1), confusion matrices, most common mistakes |
| `m2_results.json` | Module 2 re-evaluation: confusion matrices, class-wise precision, recall and F1, calibration bins, example predictions |
| `m3_results.json` | Module 3 re-evaluation: errors, baselines, risk agreement, daily forecasts for the test period |
| `model_comparison.csv` | Module 2 model comparison (copy of the AI team's file) |
| `hb_summary.json` | Health Buddy counts: tool use, arguments, order checks, timings |
| `hb_runs_anonymised.json` | All 31 Health Buddy runs, step by step, with names removed |
| `stored_usage_aggregates.txt` | Counts of stored results from real use (database backup, 19 Dec 2026). No personal data. |

## logs/

| File | Contents |
|---|---|
| `backend_tests.log` | Backend test run, final: 489 of 489 passed |
| `backend_tests_run1_storage_env.log` | Earlier backend run: 1 failure caused by the cloud-storage setting (see report, section 8.1) |
| `stress_tests.log`, `stress_junit.xml` | Module 2 service tests: 88 passed, 1 skipped |
| `stress_leakfree_test.log` | The skipped Module 2 test, run with the training data: passed |
| `weather_tests.log`, `weather_junit.xml` | Module 3 service tests: 29 passed |
| `m2_verify_generalization.log` | Module 2 leakage, noise and textbook-case checks (AI team's script, re-run) |
| `m2_feature_ablation.log` | Module 2 feature ablation (AI team's script, re-run) |
| `service_health.log` | Live `GET /health` checks of the three hosted AI services |

## scripts/

| File | Purpose |
|---|---|
| `m1_eval.py` | Scores the AI team's Module 1 per-photo results (`gg-module1/test_results/`) |
| `m2_eval.py` | Scores the shipped Module 2 models on the rebuilt original test split |
| `m3_eval.py` | Scores the shipped Module 3 LSTM on its original held-out days |
| `hb_analyze.py` | Counts from the Health Buddy run logs |
| `hb_anonymise.py` | Writes the anonymised Health Buddy runs |
| `make_figures.py` | Draws all figures from the `data/` files |
| `sqlite_test_settings.py`, `run_backend_tests.sh` | Run the backend tests on a local database and local file storage |

## Screenshots

These stay in the project's `screenshots/` folder and are not copied here:

- `screenshots/english/05-weather.png`, `02-health-buddy.png`, `02b-health-buddy-answer.png`
- `screenshots/leaf-results/` (photos and `results.md` for the Module 1 checks)
