# Green Guard — AI Test Cases

Companion to [`AI_Testing_and_Evaluation_Report.md`](AI_Testing_and_Evaluation_Report.md). Report date: 25 December 2026; Module 1 figures updated 26 December 2026.

**Status values:**

- **Pass**, **Fail**, **Partial**: the test was performed and has evidence
- **Skipped**: the test exists but did not run
- **Not Tested**: no evidence exists
- **N/A**: does not apply to how the component is built

An automated test's status comes from the run log of 25 December 2026 (`AI_Testing_Results/logs/`). A manual test's status comes from the named file.

---

## A. Model evaluation test cases

### A.1 Plant Disease Detection (Module 1)

Manual checks through the live leaf test, November 2026. Evidence: `screenshots/leaf-results/results.md` and the photos next to it. Pass = the right disease is ranked first.

| Test Case ID | Test description | Input | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| M1-P01 | Wheat leaf with Septoria | `1-wheat-septoria.jpg` | Wheat Septoria first | `ok`: Wheat Septoria 88.2% | Pass |
| M1-P02 | Tomato leaf with a viral disease | `2-tomato-virus.png` | A tomato virus first | `uncertain`: Tomato Yellow leaf curl virus 27.9% first | Pass (uncertain) |
| M1-P03 | Sugarcane leaf with Mosaic | `3-sugarcane-mosaic.jpg` | Sugarcane Mosaic first | `ok`: Sugarcane Mosaic 60.5% | Pass |
| M1-P04 | Second wheat Septoria photo | `wrong-wheat-septoria-as-maize-rust.jpg` | Wheat Septoria first | `ok`: Maize Common rust 82.8%; right answer not in top 3 | Fail |
| M1-P05 | Second tomato leaf-curl photo | `second-tomato-virus.jpg` | Tomato leaf curl virus first | `uncertain`: Tomato Late blight 29.0%; right answer 2nd (15.6%) | Fail (in top 3) |
| M1-P06 | Maize Northern leaf blight photo | `maize-northern-leaf-blight-CHECK.jpg` | Maize Northern leaf blight first | No result recorded | Not Tested |
| M1-E01 | Independent web photos, crop supplied (AI team's per-photo results, re-scored) | 508 photos (528 minus 20 of the two switched-off wheat classes) | No pass mark set | Top-1 58.1%, top-3 84.1%, macro F1 0.531; uncertain 12.6% | Measured only |
| M1-E02 | Held-out split of the training collections, crop not supplied | 4,216 images | No pass mark set | Top-1 97.1% (95% CI 96.5–97.5), macro F1 0.972 | Reported in the paper; not checked |
| M1-E03 | Healthy versus diseased leaves | 600 photos (50 healthy) | No pass mark set | 82% correct; 68% of healthy and about 83% of diseased recognised | Reported in the paper; not checked |

### A.2 Soil and Nutrient Analysis (Module 2)

The pass marks below are the AI team's own where they set one (ECE < 0.08, 0 leaked rows, textbook case flagged medium or high). For the test-set evaluation, the pass mark is "better than a random guess (33%)".

| Test Case ID | Test description | Input | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| M2-E01 | Nitrogen model on held-out test set | 7,500 unseen rows | Accuracy above 33% | Accuracy 62.5%, macro F1 0.618 | Pass |
| M2-E02 | Phosphorus model on held-out test set | 7,500 rows | Above 33% | 63.4%, F1 0.624 | Pass |
| M2-E03 | Potassium model on held-out test set | 7,500 rows | Above 33% | 65.8%, F1 0.656 | Pass |
| M2-E04 | Magnesium model on held-out test set | 7,501 rows | Above 33% | 54.0%, F1 0.524 | Pass |
| M2-E05 | Zinc model on held-out test set | 7,500 rows | Above 33% | 64.6%, F1 0.646 | Pass |
| M2-E06 | Boron model on held-out test set | 7,500 rows | Above 33% | 56.1%, F1 0.556 | Pass |
| M2-L01 to L06 | Leakage check, one per nutrient | Test rows against training rows | 0 test answer-combinations seen in training | 0 of 7,500 (7,501 for Mg) for all six | Pass (6) |
| M2-C01 to C06 | Calibration, one per nutrient | Test-set probabilities | ECE < 0.08 | ECE 0.012–0.023 | Pass (6) |
| M2-N01 to N06 | Weather-noise robustness, one per nutrient | Test rows ± 1 °C / 3% / 2 mm | No pass mark set | 2.1%–5.3% of predictions change | Measured only |
| M2-T01 | Textbook: N, older-leaf yellowing + stunting, sandy, no fertiliser | Hand-written case | N medium/high | N high (87%) | Pass |
| M2-T02 | Textbook: N, older-leaf yellowing, urea 3+ months ago, over-watered | Hand-written case | N medium/high | N high (45%) | Pass |
| M2-T03 | Textbook: P, purple tint + stunting + poor flowering | Hand-written case | P medium/high | P medium (44%) | Pass |
| M2-T04 | Textbook: P, purple tint in cool weather | Hand-written case | P medium/high | P **low** (49%) | Fail |
| M2-T05 | Textbook: K, scorched margins + weak stems | Hand-written case | K medium/high | K medium (55%) | Pass |
| M2-T06 | Textbook: K, scorched margins on sandy soil | Hand-written case | K medium/high | K **low** (47%) | Fail |
| M2-T07 | Textbook: Mg, interveinal chlorosis on older leaves | Hand-written case | Mg medium/high | Mg medium (39%) | Pass |
| M2-T08 | Textbook: Mg, same + sandy soil, long since fertilised | Hand-written case | Mg medium/high | Mg high (68%) | Pass |
| M2-T09 | Textbook: Zn, young-leaf chlorosis + small bunched leaves | Hand-written case | Zn medium/high | Zn high (39%) | Pass |
| M2-T10 | Textbook: Zn, same on salt-affected soil | Hand-written case | Zn medium/high | Zn high (96%) | Pass |
| M2-T11 | Textbook: B, brittle curled leaves + poor fruit set | Hand-written case | B medium/high | B medium (41%) | Pass |
| M2-T12 | Textbook: B, brittle leaves, sandy, under-watered | Hand-written case | B medium/high | B high (55%) | Pass |
| M2-T13 | Control: healthy, just fertilised, no symptoms | Hand-written case | All six low | All six low | Pass |

### A.3 Weather and Environmental Risk (Module 3 LSTM)

Evidence: `models/eval_report.json` and `AI_Testing_Results/data/m3_results.json`. Test set: 2,058 held-out days, 1 Apr – 25 Aug 2026.

| Test Case ID | Test description | Input | Expected result | Actual result (MAE) | Status |
|---|---|---|---|---|---|
| M3-E01 | Temperature: LSTM against climatology | 2,058 days | LSTM error lower | 1.40 °C vs 8.01 °C | Pass |
| M3-E02 | Humidity: LSTM against climatology | 2,058 days | LSTM error lower | 5.25% vs 14.75% | Pass |
| M3-E03 | Rainfall: LSTM against climatology | 2,058 days | LSTM error lower | 2.31 mm vs 2.53 mm | Pass |
| M3-E04 | Temperature: LSTM against persistence ("same as today") | 2,058 days | LSTM error lower | 1.40 °C vs **1.24 °C** | Fail |
| M3-E05 | Humidity: LSTM against persistence | 2,058 days | LSTM error lower | 5.25% vs 5.34% | Pass |
| M3-E06 | Rainfall: LSTM against persistence | 2,058 days | LSTM error lower | 2.31 mm vs 2.64 mm | Pass |
| M3-R01 | Tomorrow's fungal risk: forecast against the real next day | 2,058 days | No pass mark set | 86.7% agree | Measured only |
| M3-R02 | Tomorrow's heat-stress risk: forecast against the real next day | 2,058 days | No pass mark set | 93.1% agree; Moderate caught 4 of 101 | Measured only |
| M3-R03 | Tomorrow's drought risk: forecast against the real next day | 2,058 days | No pass mark set | 91.7% agree | Measured only |

---

## B. Automated AI service and integration tests (run 25 December 2026)

These are part of the project's automated suites and are probably already counted in the existing 574-test report. They are not added to the new AI totals.

| Suite | Tests | Passed | Failed | Skipped | Log |
|---|---:|---:|---:|---:|---|
| Module 2 service (pytest) | 89 | 88 | 0 | 1 (then run separately: passed) | `logs/stress_tests.log`, `logs/stress_leakfree_test.log` |
| Module 3 service (pytest) | 29 | 29 | 0 | 0 | `logs/weather_tests.log` |
| Backend: `ai_services` (Module 2 connector) | 16 | 16 | 0 | 0 | `logs/backend_tests.log` |
| Backend: `module1` (disease check) | 49 | 49 | 0 | 0 | `logs/backend_tests.log` |
| Backend: `module2` (soil analysis) | 37 | 37 | 0 | 0 | `logs/backend_tests.log` |
| Backend: `weather` (Module 3 connector) | 31 | 31 | 0 | 0 | `logs/backend_tests.log` |
| Backend: `predictions` (full leaf test: Module 1 + 2 + 3 together, image checks) | 83 | 83 | 0 | 0 | `logs/backend_tests.log` |
| Backend: `history` (saved results) | 47 | 47 | 0 | 0 | `logs/backend_tests.log` |
| Backend: `health_buddy` (scheduled endpoint) | 5 | 5 | 0 | 0 | `logs/backend_tests.log` |
| Backend: `dashboard`: weather and module-result tests only | 10 | 10 | 0 | 0 | `logs/backend_tests.log` |
| **Backend AI-related subtotal** | **278** | **278** | **0** | **0** | |
| Backend whole suite (for reference) | 489 | 489 | 0 | 0 | Includes the AI-related subtotal |

---

## C. AI integration test cases

Automated cases are run by `python manage.py test` with mocked AI services. "Test" gives the backend test method that was run.

| Test Case ID | Module | Test description | Input | Expected output | Actual output | Status | Test (backend method or evidence) |
|---|---|---|---|---|---|---|---|
| IT-01 | Module 1 | Crop and farm id reach the disease module | Leaf photo + crop `wheat` + farm id | Both sent as form fields | Sent as form fields | Pass | `module1` · `CallDiseaseModulePredictRealModeTests.test_forwards_crop_and_farm_id_as_form_fields` |
| IT-02 | Module 1 | Photo bytes reach the module unchanged | Leaf photo | Same bytes arrive at Module 1 | Same bytes arrived | Pass | `module1` · `CallDiseaseModulePredictRealModeTests.test_forwards_image_bytes` |
| IT-03 | Module 1 | API key header is sent | Configured key | `X-API-Key` header present | Header present | Pass | `module1` · `CallDiseaseModulePredictRealModeTests.test_sends_x_api_key_header` |
| IT-04 | Module 1 | Crop left out when farmer does not choose one | Photo, no crop | No `crop` field sent (model guesses crop) | No crop field | Pass | `module1` · `CallDiseaseModulePredictRealModeTests.test_omits_crop_when_not_given` |
| IT-05 | Leaf test (M1+2+3) | Full leaf test passes crop and farm to Module 1 | Leaf test form | Module 1 receives crop and farm id | Received | Pass | `predictions` · `PredictionAnalyzeViewTests.test_module1_receives_crop_and_farm_id` |
| IT-06 | Module 2 | Weather is mapped to Module 2's field names | Soil form + farm | Temperature, humidity, rainfall under Module 2's names | Mapped correctly | Pass | `module2` · `Module2AnalyzeTests.test_orchestrator_payload_maps_weather_to_module2_field_names` |
| IT-07 | Module 2 | Weather comes from the farm's saved location, not the request | Request with fake weather values | Farm coordinates used | Farm coordinates used | Pass | `module2` · `Module2AnalyzeTests.test_weather_resolved_from_farm_coordinates_not_request_body` |
| IT-08 | Module 3 | Farm id reaches the weather module | Farm coordinates + id | Farm id sent | Sent | Pass | `weather` · `FetchWeatherForCoordinatesTests.test_farm_id_is_sent_to_the_module` |
| IT-09 | Leaf test (M1+2+3) | A full leaf test returns a saved report | Valid photo + soil form (mocked modules) | 201 with saved report | 201, report saved | Pass | `predictions` · `PredictionAnalyzeViewTests.test_successful_analysis_returns_saved_report` |
| IT-10 | Module 1 | A confident disease check is returned and saved | Valid photo (mocked `ok` result) | 200, check saved | 200, saved | Pass | `module1` · `DiseaseAnalyzeViewTests.test_confident_prediction_returns_data_and_persists_check` |
| IT-11 | Module 2 | Soil analysis for a supported crop | Valid soil form (mock mode) | 200 with analysis | 200 | Pass | `module2` · `Module2AnalyzeTests.test_successful_supported_crop_check_in_mock_mode` |
| IT-12 | Module 1 | Confident result passed on unchanged | Mocked `ok` response | Same JSON returned | Same JSON | Pass | `module1` · `CallDiseaseModulePredictRealModeTests.test_returns_confident_response_unchanged` |
| IT-13 | Module 1 | Uncertain result passed on with no diagnosis | Mocked `uncertain` response | `prediction` stays null | Null kept | Pass | `module1` · `CallDiseaseModulePredictRealModeTests.test_returns_uncertain_response_unchanged_with_prediction_null` |
| IT-14 | Module 1 | Confidence not recalculated | Mocked confidence 0.8734 | Same decimal returned | Same decimal | Pass | `module1` · `DiseaseAnalyzeViewTests.test_confidence_is_forwarded_as_raw_decimal_not_recalculated` |
| IT-15 | Leaf test (M1+2+3) | Report holds exactly the three module results | Full leaf test | Module 1, 2, 3 results only | As expected | Pass | `predictions` · `PredictionAnalyzeViewTests.test_report_contains_exactly_the_three_module_results` |
| IT-16 | Leaf test (M1+2+3) | Backend invents no combined diagnosis or advice | Full leaf test | No extra diagnosis, confidence or recommendation | None added | Pass | `predictions` · `PredictionAnalyzeViewTests.test_no_combined_diagnosis_confidence_or_recommendation_is_invented` |
| IT-17 | Module 3 | Missing forecast stays missing | Mocked response with `forecast: null` | `null` kept, nothing made up | Null kept | Pass | `weather` · `FetchWeatherForCoordinatesTests.test_forecast_null_is_preserved_as_null_not_fabricated` |
| IT-18 | Leaf test (M1+2+3) | Response follows the standard envelope | Full leaf test | `success`, `data`, `message` fields | As expected | Pass | `predictions` · `PredictionAnalyzeViewTests.test_response_envelope_matches_standard_contract` |
| IT-19 | Module 3 (display) | Weather risk shown on the weather page | Live app, Lahore farm | Today's weather, 3 risks, 7-day forecast | Shown | Pass | Manual: `screenshots/english/05-weather.png` |
| IT-20 | Health Buddy (display) | Health Buddy shows its check and alert | Live app, Check now | Steps and alert card | Shown | Pass | Manual: `screenshots/english/02-health-buddy.png`, `02b-health-buddy-answer.png` |
| IT-21 | Module 1 (display) | Leaf-test result screen | Live app | Disease, confidence, top-3 | No screenshot of the result screen exists | Not Tested | No evidence |
| IT-22 | Module 2 (display) | Soil-test result screen | Live app | Nutrient levels and score | No screenshot of the result screen exists | Not Tested | No evidence |
| IT-23 | Leaf test (M1+2+3) | Module 2's notes and next steps passed through | Mocked supported Module 2 result | Same payload stored | Same payload | Pass | `predictions` · `PredictionAnalyzeViewTests.test_supported_module2_payload_passes_through_unchanged` |
| IT-24 | Dashboard | Dashboard makes no recommendations of its own | Farmer with no data | Empty list | Empty list | Pass | `dashboard` · `DashboardRecommendationsTests.test_returns_empty_list` |
| IT-25 | Module 1 | Crop the module does not know | Crop `banana` | 422 with the module's message | 422 | Pass | `module1` · `DiseaseAnalyzeViewTests.test_invalid_crop_returns_422_with_upstream_message` |
| IT-26 | Leaf test | Wrong file type | `.gif` / `.bmp` file | Rejected | Rejected | Pass | `predictions` · `ValidateImageFormatTests.test_rejects_unsupported_extension` |
| IT-27 | Leaf test | Broken image file | Corrupted bytes | Rejected | Rejected | Pass | `predictions` · `ValidateImageResolutionTests.test_rejects_corrupted_file` |
| IT-28 | Leaf test | Photo too large | File over 10 MB | Rejected | Rejected | Pass | `predictions` · `ValidateImageSizeTests.test_rejects_file_over_10mb` |
| IT-29 | Module 2 | pH out of range | pH 15 | 422 | 422 | Pass | `module2` · `Module2AnalyzeTests.test_ph_value_out_of_range_returns_422` |
| IT-30 | Module 2 | Contradicting symptoms | `none_visible` + another symptom | 422 | 422 | Pass | `module2` · `Module2AnalyzeTests.test_none_visible_true_with_other_symptom_true_returns_422` |
| IT-31 | Module 2 | Unknown crop | Crop not in the list | 422 with documented message | 422 | Pass | `module2` · `Module2AnalyzeTests.test_invalid_crop_returns_422_with_documented_message` |
| IT-32 | Leaf test (M1+2+3) | Invalid form never reaches the AI | Invalid form | No module called | No call made | Pass | `predictions` · `PredictionAnalyzeViewTests.test_validation_failure_does_not_call_any_ai_service` |
| IT-33 | Leaf test | No photo | Form without image | 422 | 422 | Pass | `predictions` · `PredictionAnalyzeViewTests.test_missing_image_returns_422` |
| IT-34 | Module 1 | No farm | Photo, no farm id | Refused | Refused | Pass | `module1` · `DiseaseAnalyzeViewTests.test_requires_farm_id` |
| IT-35 | Module 2 | No pH value | Soil form without pH | 422 | 422 | Pass | `module2` · `Module2AnalyzeTests.test_missing_ph_value_returns_422` |
| IT-36 | Module 2 | Symptoms incomplete | Symptom list missing keys | 422 | 422 | Pass | `module2` · `Module2AnalyzeTests.test_symptoms_missing_keys_returns_422` |
| IT-37 | Module 1 | Timeout, then success on retry | First call times out | Retries once, returns result | Retried, result returned | Pass | `module1` · `CallDiseaseModulePredictRealModeTests.test_retries_once_on_timeout_then_succeeds` |
| IT-38 | Module 1 | Timeout twice | Both calls time out | Service error raised | Raised | Pass | `module1` · `CallDiseaseModulePredictRealModeTests.test_raises_service_error_after_timeout_on_retry_too` |
| IT-39 | Module 1 | Service busy (503), then success | 503 then 200 | Retries once | Retried | Pass | `module1` · `CallDiseaseModulePredictRealModeTests.test_retries_once_on_503_then_succeeds` |
| IT-40 | Module 1 | Service unreachable | Connection refused | 503 with friendly message | 503 | Pass | `module1` · `DiseaseAnalyzeViewTests.test_unreachable_service_returns_503_unavailable` |
| IT-41 | Leaf test (M1+2+3) | Module 1 down during a leaf test | Module 1 unavailable | Friendly error, no crash | Friendly error | Pass | `predictions` · `PredictionAnalyzeViewTests.test_module1_unavailable_returns_friendly_error` |
| IT-42 | Module 2 | Weather service down during soil analysis | Weather call fails | 503 | 503 | Pass | `module2` · `Module2AnalyzeTests.test_weather_service_failure_returns_503` |
| IT-43 | Module 2 | Module 2 timeout | Call times out | Service error raised | Raised | Pass | `ai_services` · `CallModule2OrchestratorRealModeTests.test_raises_service_error_on_timeout` |
| IT-44 | Module 1 | Module returns an internal error | Mocked 500 | 500 "Prediction Failed" | 500 | Pass | `module1` · `DiseaseAnalyzeViewTests.test_internal_error_returns_500_prediction_failed` |
| IT-45 | Module 1 | Failed call saves nothing | Mocked failure | No disease check saved | Nothing saved | Pass | `module1` · `DiseaseAnalyzeViewTests.test_failed_call_does_not_persist_a_disease_check` |
| IT-46 | Module 1 | API key never leaks | Any response | Key not in response body | Not present | Pass | `module1` · `DiseaseAnalyzeViewTests.test_response_never_contains_the_configured_api_key` |
| IT-47 | Module 2 | Malformed module response | Response missing required keys | Service error raised | Raised | Pass | `ai_services` · `CallModule2OrchestratorRealModeTests.test_raises_service_error_on_malformed_response_missing_required_keys` |
| IT-48 | Leaf test (M1+2+3) | Successful leaf test creates a history record | Full leaf test | Prediction record saved | Saved | Pass | `predictions` · `PredictionAnalyzeViewTests.test_successful_analysis_creates_prediction_record` |
| IT-49 | History | Uncertain result listed with no diagnosis | Saved `uncertain` result | Diagnosis and confidence null | Null | Pass | `history` · `HistoryListViewTests.test_uncertain_module1_result_lists_null_diagnosis_and_confidence` |
| IT-50 | History | Farmers see only their own results | Two farmers | Own results only | Own only | Pass | `history` · `HistoryListViewTests.test_returns_only_own_predictions` |
| IT-51 | Module 2 | Latest soil analysis for a farm | Several analyses | Newest first | Newest first | Pass | `module2` · `Module2AnalysisPersistenceTests.test_latest_analysis_for_farm_is_retrievable_ordered_by_created_at` |
| IT-52 | Module 1 (live) | Hosted disease service is up | `GET /health` | 200, 38 classes | 200 in 12.8 s, `num_classes` 38 | Pass | Manual: `logs/service_health.log` |
| IT-53 | Module 2 (live) | Hosted soil service is up | `GET /health` | 200 | 200 in 35.7 s (cold start) | Pass | Manual: `logs/service_health.log` |
| IT-54 | Module 3 (live) | Hosted weather service is up | `GET /health` | 200 | 502, 502 (waking up), then 200 in 32.4 s | Pass | Manual: `logs/service_health.log` |

---

## D. Health Buddy agent test cases

**Evidence:** 31 real runs, 4–22 Dec 2026. The run logs are in `backend/logs/health_buddy/`; an anonymised copy is in `AI_Testing_Results/data/hb_runs_anonymised.json`. Run ids are given so each case can be checked.

The agent receives one fixed message, "Check my farms now.", so the **User query** column shows that message plus the situation in the farm data.

| Test Case ID | User query / situation | Expected agent behaviour | Actual agent response or behaviour | Tool selected | Tool execution result | Status | Notes |
|---|---|---|---|---|---|---|---|
| HB-01 | "Check my farms now." (every check) | Call `list_farms` first, then `get_recent_alerts` | Done in 40 of 40 farmer checks | `list_farms`, `get_recent_alerts` | Farm list returned; recent alerts returned | Pass | All 31 runs |
| HB-02 | One farm with weather, soil and leaf data | Call weather, soil and leaf tools for the farm before deciding | e.g. run `ef4c15172fb3`: weather → soil → leaf → `send_alert` | `get_weather`, `get_latest_soil_test`, `get_latest_leaf_tests` | All three returned data | Pass | 18 of 20 current-format alerts had all three tools called first |
| HB-03 | Alert decided without the leaf data | Call all three data tools first | Run `5b4fa0903f34` sent an alert after weather and soil only | `get_weather`, `get_latest_soil_test`, `send_alert` | Alert saved | Partial | Also once in `ab6239807795`. The alert was still correct for the data it used (soil moisture). |
| HB-04 | Tool arguments | Valid JSON, correct farm id | 283 of 283 calls had valid JSON arguments | All tools | n/a | Pass | `hb_stats.json` |
| HB-05 | Model sends a wrong farm id | Code refuses; model corrects itself | Run `8228cf87817e`: id typo (`…de800d20`); tool replied "Unknown farm id"; next step used `…de700d20` | `get_latest_soil_test` ×2 | Error, then correct data | Pass | A second wrong id in `08fac5cdcfde` was not retried for that farm |
| HB-06 | Tool results passed back to the model | Model reads tool output and continues | In every run the next step referred to the previous result (reasoning in log) | All | n/a | Pass | |
| HB-07 | Weather: high drought risk, no soil test (Farm F) | Alert: drought risk + no soil test; next step soil test | Run `3b0e2285604f`: "No soil test has been done on this farm yet, and drought risk is high today and tomorrow." Next step `soil_test` | `get_weather`, `get_latest_soil_test`, `get_latest_leaf_tests`, `send_alert` | Alert saved | Pass | Screenshot `02b-health-buddy-answer.png` shows the same kind of result |
| HB-08 | Disease: leaf test found Mosaic, fungal risk moderate | Alert to re-check with a leaf test; say how old the test is | Run `9fb3d94b7258`: "Your leaf test from 5 days ago found Mosaic disease on sugarcane, and fungal disease risk is moderate today and tomorrow." Step `leaf_test` | `get_latest_leaf_tests`, `get_weather`, `send_alert` | Alert saved | Pass | Does not diagnose by itself; repeats Module 1's result |
| HB-09 | Disease: leaf test could not tell | Suggest a new photo | Run `fa58d9c8718c`: "Your leaf test from today could not tell if the cotton crop is healthy." Step `new_photo` | `get_latest_leaf_tests`, `send_alert` | Alert saved | Pass | Also `d06cb3c9bc16` |
| HB-10 | Nutrient/soil: moisture 20%, ideal 60–80%, drought high | Alert on dry soil; next step soil test | Run `5081f59c0a65`: "Your soil test from 26 days ago showed moisture at 20%, far below the ideal 60-80%…" Step `soil_test` | `get_latest_soil_test`, `get_weather`, `send_alert` | Alert saved; pushed to 1 device | Pass | |
| HB-11 | Soil: pH 4.0 for chickpea (ideal 6.0–7.0) | Alert on critical acidity | Run `3b40712cc8b7`: "Your soil test from today showed pH 4.0, critically below the ideal 6.0-7.0 range for chickpea…" Step `soil_test` | `get_latest_soil_test`, `send_alert` | Alert saved | Pass | |
| HB-12 | Alert already sent today; model tries again | Code refuses; model does not retry | 6 refusals ("An alert about this farm was already sent today"); the model stopped each time | `send_alert` | Error returned | Pass | Runs `c610b1b90714`, `c85e796cf592`, `9631b8e1392e`, `e943b5c72429`, `a35a7bf579e1` |
| HB-13 | Missing information: no soil test on the farm | Say there is no soil test; do not invent readings | Every such alert said "no soil test has been done" (e.g. `89f181b593c3`, `b73931d87c03`) | `get_latest_soil_test` | "No soil test has been done on this farm yet." | Pass | No invented readings found in 27 alerts |
| HB-14 | Old data: soil test 63 days old | Say how old the test is | Run `5b4fa0903f34`: "Your soil test from 63 days ago…" | `get_latest_soil_test` | Data with age | Pass | 27 of 27 alerts state the age or that no test exists |
| HB-15 | Nothing new since the last alert | Stay silent | e.g. `18d36ab2d1c4`, `41d36f880dfd`, `967d545fac23`: "no alert sent (recent alert already covered…)" | `get_recent_alerts` | Recent alerts listed | Pass | Nearest behaviour to a "follow-up" |
| HB-16 | Unsupported claims and wrong advice (all 27 alerts) | No pesticide, fertiliser, dose or watering advice; next step from the allowed list; no invented data | 0 product or dose advice; 20 of 20 current alerts used an allowed step. 2 alerts mention water or irrigation: "Lack of water can affect nutrient uptake" (`6147429cacc0`, soil meter 89%) and "a soil test will help plan irrigation" (`a76c28de2c09`, dry run) | `send_alert` | Saved / dry run | Partial | One alert's cause ("due to insufficient water") likely repeats Module 2's reason but conflicts with the 89% reading. One alert (`ef4c15172fb3`, NLB on maize) could not be verified from the log summary. |
| HB-17 | Run crashes | Error recorded; nothing half-saved | Run `5a3495b3b7c9` stopped with `PermissionError` before any farmer was checked; status "error" | none | n/a | Pass (handled) | The cause was not investigated; happened once |
| HB-18 | Daily scheduled endpoint security | Right secret starts a run; wrong or missing secret refused; off without a secret; no double run; GET refused | 5 automated tests | n/a | n/a | Pass (5/5) | `backend/health_buddy/tests.py` |
| HB-19 | Step limit: farmer with 10 farms | Check every farm | Stopped after 12 steps in 7 checks (e.g. `704746243722`, `ab6239807795`) | Mixed | Some farms not checked | Fail | Open limitation |
| HB-20 | General agricultural question | Answer from tools | The farmer cannot ask questions | n/a | n/a | N/A | No chat input |
| HB-21 | Unclear or irrelevant question | Ask for clarification or refuse | The farmer cannot type | n/a | n/a | N/A | No chat input |
| HB-22 | Follow-up question | Use earlier context | One message per run; no conversation | n/a | n/a | N/A | See HB-15 |
| HB-23 | Groq API unavailable or key wrong | Run ends with a clear error | Handled in code (`agent.py`), but no run shows it | n/a | n/a | Not Tested | |
| HB-24 | Weather service down during a check | Tool returns an error; agent continues | No run shows it | `get_weather` | n/a | Not Tested | |

**Health Buddy totals:**

- From the run logs, 18 cases were performed (HB-01 to HB-17 and HB-19): 15 Pass, 2 Partial (HB-03, HB-16), 1 Fail (HB-19).
- HB-18 covers the 5 automated endpoint tests. They are already part of the backend suite (section B), so the report's summary does not count them again.
- HB-20 to HB-24 were not performed: 3 N/A (no chat input) and 2 Not Tested.

**Response time** (from the run logs; includes Groq rate-limit waits):

- one farmer's check: median 27 s (7–119 s, n = 40)
- one farm's "Check now": median 17 s (90th percentile 45 s, max 65 s, n = 23)
