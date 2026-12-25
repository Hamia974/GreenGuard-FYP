# Green Guard — AI Module Testing and Evaluation Report

**Final Year Project, Phase IV** · Report date: 25 December 2026 · Code version: commit `94f807a` (branch `main`)

This report covers how Green Guard's AI parts were tested and evaluated:

- Module 1: Plant Disease Detection
- Module 2: Soil and Nutrient Analysis
- Module 3: Weather and Environmental Risk
- The Health Buddy agent

It is separate from the general software testing report (574 automated tests). Every number here comes from a file in the project, a script that was run on 25 December 2026, or a saved log. When a result does not exist, the report says **Not Available** or **Not Evaluated**. No model was retrained or changed for this report.

Supporting files are in [`AI_Testing_Results/`](AI_Testing_Results/), and every test case is listed in [`AI_Test_Cases.md`](AI_Test_Cases.md).

---

## Contents

1. [Summary](#1-summary)
2. [Scope, evidence and method](#2-scope-evidence-and-method)
3. [Plant Disease Detection (Module 1)](#3-plant-disease-detection-module-1)
4. [Soil and Nutrient Analysis (Module 2)](#4-soil-and-nutrient-analysis-module-2)
5. [Weather and Environmental Risk (Module 3)](#5-weather-and-environmental-risk-module-3)
6. [Model comparison and ablation studies](#6-model-comparison-and-ablation-studies)
7. [AI error analysis](#7-ai-error-analysis)
8. [AI integration testing](#8-ai-integration-testing)
9. [Health Buddy agent testing](#9-health-buddy-agent-testing)
10. [AI testing summary](#10-ai-testing-summary)
11. [What was and was not tested](#11-what-was-and-was-not-tested)
12. [Conclusions and limitations](#12-conclusions-and-limitations)
13. [Appendix: how to reproduce](#13-appendix-how-to-reproduce)

---

## 1. Summary

| AI component | What it is | Main result | Main limitation |
|---|---|---|---|
| Plant Disease Detection | EfficientNet-B0 image classifier, 38 diseases on 7 crops | On 508 web photos with the crop given, the right disease is in the top-3 list for **84%** of photos and is the confident first answer for **64%** (AI team's evaluation) | Training dataset, confusion matrix, precision/recall/F1 and training graphs are **Not Available** in the project files. Rice is barely better than chance. |
| Soil and Nutrient Analysis | 6 XGBoost classifiers (one per nutrient) plus a rule engine | Test accuracy **54.0–65.8%** and macro F1 **0.524–0.656** per nutrient, against 33% for a random guess. Confidence is well calibrated (ECE 0.012–0.023). | Trained and tested on **synthetic** (rule-generated) data, not on real farm data. |
| Weather and Environmental Risk | Live weather from Open-Meteo, a rule engine for risk, and an LSTM for tomorrow's weather | LSTM next-day error (MAE): temperature **1.40 °C**, humidity **5.25%**, rainfall **2.31 mm**. It beats the "same as today" baseline on humidity and rain but **not on temperature**. | Risk rules are not validated by an agronomist. The forecast misses extreme days (sudden heat, heavy rain). |
| Health Buddy agent | Groq `openai/gpt-oss-120b` with 6 tools; checks farms daily and sends alerts | In 31 real runs (283 tool calls): every tool call had valid JSON arguments, the required tool order was followed in 40 of 40 checks, and every alert used an allowed next step | It is not a chat assistant, so chat-type tests (questions, follow-ups) **do not apply**. Farmers with many farms hit the 12-step limit. |
| AI integration | Backend connects the modules and saves their results | 278 of 278 AI-related backend tests passed on 25 Dec 2026 (489 of 489 for the whole backend). The module service tests also passed: Module 2 88 of 88 plus 1 skipped, which was run separately with its data and passed; Module 3 29 of 29. | Runs against mocked AI services. There are no automated frontend display tests. |

---

## 2. Scope, evidence and method

### 2.1 Four kinds of testing, kept separate

| Kind | Question it answers | Where in this report |
|---|---|---|
| **Model evaluation** | How accurate is the trained model on data it has not seen? | Sections 3, 4, 5, 6 |
| **Unit tests of the AI services** | Does each AI service follow its rules and contract? | Sections 4.10, 5.7 |
| **AI integration testing** | Does the Green Guard backend send the right input, handle failures and save results correctly? | Section 8 |
| **Agent testing** | Does the Health Buddy pick the right tools, use their results and follow its safety rules? | Section 9 |

### 2.2 Evidence used

| Evidence | Source | Produced by | Date |
|---|---|---|---|
| Module 1 contract and evaluation summary | `ai/API_CONTRACT.md` | AI team | Sept–Nov 2026 |
| Module 1 manual photo checks | `screenshots/leaf-results/results.md` and the photos next to it | Project team, using the live app | 4–29 Nov 2026 |
| Module 2 model card, model comparison | `ai/Stress_Module/models/module2a_model_card.json`, `model_comparison.csv` | AI team | Sept 2026 |
| Module 2 training notebook, data and scripts | AI team repository `Minahil501/GreenGuardAI` (`Stress_Module/`) | AI team | Sept 2026 |
| Module 2 re-evaluation (confusion matrices, class-wise scores, examples) | `AI_Testing_Results/data/m2_results.json` | **New for this report**: shipped models scored again on the original test split (`scripts/m2_eval.py`) | 25 Dec 2026 |
| Module 2 generalisation and ablation | `AI_Testing_Results/logs/m2_verify_generalization.log`, `m2_feature_ablation.log` | AI team's scripts, **re-run** for this report | 25 Dec 2026 |
| Module 3 evaluation report | `ai/Weather_Module/Weather_Module/models/eval_report.json` | AI team | Sept 2026 |
| Module 3 re-evaluation (examples, risk agreement) | `AI_Testing_Results/data/m3_results.json` | **New for this report**: shipped LSTM scored again on its original held-out days (`scripts/m3_eval.py`) | 25 Dec 2026 |
| AI service test suites | `AI_Testing_Results/logs/stress_tests.log`, `weather_tests.log` | pytest, run for this report | 25 Dec 2026 |
| Backend integration tests | `AI_Testing_Results/logs/backend_tests.log` | Django test runner, run for this report | 25 Dec 2026 |
| Health Buddy run logs | `backend/logs/health_buddy/*.json` (31 runs); anonymised copy in `AI_Testing_Results/data/hb_runs_anonymised.json` | Real runs of the agent | 4–22 Dec 2026 |
| Stored results from real use | Database backup of 19 Dec 2026 (counts only; no personal data copied) | The live app | 30 Aug–12 Dec 2026 |
| Live service health | `AI_Testing_Results/logs/service_health.log` | `GET /health` on the three hosted services | 25 Dec 2026 |
| Screenshots | `screenshots/english/` | Project team | Dec 2026 |

### 2.3 Rules followed

- No model was retrained, tuned or replaced. The re-evaluations load the **shipped** model files.
- The re-evaluations rebuild the **original** test split exactly. For Module 2 the re-computed accuracy and macro F1 match the model card **exactly** for all six nutrients. For Module 3 the MAE matches `eval_report.json` to within 0.02 (Open-Meteo has slightly revised a few archive values since training).
- The shared (Supabase) database was not written to. Backend tests ran on a temporary local database, and the final run also used local file storage (section 8.1).
- Names of farmers and farms are removed from all evidence in this report.
- API keys and passwords are not shown anywhere.

---

## 3. Plant Disease Detection (Module 1)

### 3.1 Model

| Item | Value |
|---|---|
| Model name | `efficientnet_b0-1.0` |
| Architecture | EfficientNet-B0 convolutional neural network (image classifier) |
| Built and hosted by | AI team; FastAPI service on Render (`DISEASE_MODULE_URL`) |
| Input | One leaf photo (JPG, PNG and other formats Pillow can open; max 10 MB; min 100 px per side), optional crop name, optional farm id |
| Output | `status` (`ok` or `uncertain`), best class with confidence, a **top-3 list**, the crop the model thinks it sees, photo-quality warnings |
| Number of classes | 40 trained; **38 can be returned**. `wheat_black_point` and `wheat_fusarium_foot_rot` are switched off because they are not visible on a leaf. |
| Crops | Wheat, rice, cotton, maize, sugarcane, tomato, potato |
| Decision rule | No crop given: the top class must reach **0.70**, otherwise `uncertain`. Crop given: probabilities are limited to that crop's classes and rescaled, and the top class must reach **0.35**. |
| Live check, 25 Dec 2026 | `GET /health` → `{"status":"ok","model_version":"efficientnet_b0-1.0","num_classes":38}`, 12.8 s (cold start) |

**Classes per crop** (from `ai/API_CONTRACT.md`):

| Crop | Classes | | Crop | Classes |
|---|---:|---|---|---:|
| Tomato | 9 | | Maize | 4 |
| Wheat | 7 (2 more switched off) | | Cotton | 4 |
| Rice | 6 | | Potato | 3 |
| Sugarcane | 5 | | **Total** | **38** |

### 3.2 Dataset, split and preprocessing

| Item | Status |
|---|---|
| Dataset name and source | **Not Available.** The training code and data belong to the AI team and are not in either project repository. |
| Total dataset size | **Not Available** |
| Training / validation / test split | **Not Available** |
| Training augmentation | **Not Available** |
| Preprocessing at prediction time (from the contract) | EXIF rotation applied · transparency flattened onto white · 16-bit and float images rescaled · first frame of animated images used · photo-quality checks for blur, low light and over-exposure |
| Independent test set | 508 photos collected from the web, with the crop supplied (AI team). Raw per-photo results are in the AI team's `test_results/` folder, which is **not** in this repository. |

### 3.3 Evaluation results (AI team, 508 web photos, crop supplied)

| What the app shows the farmer | How often the right disease is shown |
|---|---:|
| Only the first answer, and only when `status = ok` | **64%** |
| The top-3 list, only when `status = ok` | 77% |
| The top-3 list, always (what Green Guard does) | **84%** |

Other reported figures:

- The model says `uncertain` for about **13%** of photos. In **56%** of those, the right disease is still in the top-3 list.
- Top-1 accuracy: rice **34%**, potato **77%**. Other crops were not reported separately.
- The model's own guess of the crop disagreed with the farmer's choice on **38%** of test photos. Because of this, the crop-mismatch check was switched off (see 6.3).

**Top-3 accuracy per crop:**

| Crop | Classes | Top-3 accuracy | By chance alone | Useful? |
|---|---:|---:|---:|---|
| Maize | 4 | 96% | 75% | Some value |
| Cotton | 4 | 93% | 75% | Some value |
| Sugarcane | 5 | 92% | 60% | Yes |
| Tomato | 9 | 80% | 33% | Yes |
| Wheat | 7 | 63% | 43% | Some value |
| Rice | 6 | 62% | 50% | **Barely better than chance** |
| Potato | 3 | 100% | 100% | No (the list always holds all 3 classes) |

![Module 1 top-3 accuracy by crop](AI_Testing_Results/figures/m1_top3_by_crop.png)

![Module 1 display strategy](AI_Testing_Results/figures/m1_display_strategy.png)

| Metric | Status |
|---|---|
| Accuracy (top-1 over all photos) | Not reported as one number. "Confident and correct" = 64%. |
| Precision, recall, F1 | **Not Available** |
| Macro and weighted F1 | **Not Available** |
| Confusion matrix | **Not Available** |
| Class-wise performance | **Not Available** (only the per-crop top-3 table above) |
| Training and validation graphs | **Not Available** |

These could not be calculated for this report: that needs the labelled test photos and the per-photo predictions, and neither is in the project files.

### 3.4 Manual photo checks in the live app

Five leaf photos were checked through the Green Guard leaf test in November 2026 (`screenshots/leaf-results/results.md`).

| ID | Photo | Actual disease | Status | Model's top 3 | Result |
|---|---|---|---|---|---|
| M1-P01 | `1-wheat-septoria.jpg` | Wheat Septoria | ok | Wheat Septoria 88.2% · Maize Gray leaf spot 0.5% · Tomato Target spot 0.5% | **Correct** (1st) |
| M1-P02 | `2-tomato-virus.png` | Tomato viral disease | uncertain | Tomato Yellow leaf curl virus 27.9% · Tomato Leaf mold 15.0% · Tomato Mosaic virus 13.5% | **Correct** (1st), but uncertain |
| M1-P03 | `3-sugarcane-mosaic.jpg` | Sugarcane Mosaic | ok | Sugarcane Mosaic 60.5% · Sugarcane Rust 22.1% · Sugarcane Red rot 8.3% | **Correct** (1st) |
| M1-P04 | `wrong-wheat-septoria-as-maize-rust.jpg` | Wheat Septoria | ok | Maize Common rust 82.8% · Maize Northern leaf blight 1.7% · Rice Sheath blight 1.0% | **Wrong**: wrong crop, confident |
| M1-P05 | `second-tomato-virus.jpg` | Tomato leaf curl virus | uncertain | Tomato Late blight 29.0% · Tomato Yellow leaf curl virus 15.6% · Tomato Bacterial spot 10.5% | **Partly correct** (2nd place) |

Result: 3 of 5 correct in first place, 4 of 5 in the top 3, 1 complete miss. A sixth photo (`maize-northern-leaf-blight-CHECK.jpg`) has no recorded result and is counted as **Not Tested**. Five photos are far too few to measure accuracy; they are examples only.

### 3.5 Behaviour in real use (no ground truth)

From the 19 Dec 2026 database backup: 62 leaf-test reports, of which 6 were made in mock mode and are excluded.

| Measure (56 real responses, 30 Aug–12 Dec 2026) | Value |
|---|---|
| `status = ok` / `uncertain` | 29 / 27 (**48% uncertain**) |
| Crop chosen by farmer / not chosen | 28 / 28 |
| Confidence when `ok`, median (minimum) | 0.892 (0.365) |
| Server time per prediction (`inference_ms`), median / 90th percentile / max | 237 ms / 384 ms / 697 ms |
| Photo-quality warnings returned | 0 |

Real users got `uncertain` far more often (48%) than on the AI team's test photos (13%). Real photos are probably harder: whole plants, poor light, crops the model was not trained on. Without the true disease for these photos, accuracy in real use **cannot be measured**.

### 3.6 Known limitations

1. Training data, split and full metrics are not available to the project team, so the model cannot be checked independently.
2. Rice (top-1 34%) is not reliable. Wheat is weak.
3. A photo of a plant outside the 7 crops still gets an answer; only the thresholds protect against this.
4. With a crop selected, confidence is a share within that crop, not a true probability (a raw 0.30 can be shown as 0.95).
5. Confident wrong answers happen (M1-P04: 82.8% for the wrong crop).
6. The free hosting needs a cold start of 30 s or more after idle time.

---

## 4. Soil and Nutrient Analysis (Module 2)

### 4.1 Model

| Part | Type | Output |
|---|---|---|
| Module 2A: nutrient risk | **6 XGBoost classifiers**, one each for N, P, K, Mg, Zn, B (`module2a-v5`) | `low` / `medium` / `high` risk plus confidence for each nutrient |
| Module 2A: input typicality | Isolation Forest (unsupervised) | `typical` / `unusual` flag |
| Module 2B: growing conditions | Rule engine (no trained model) | pH, soil moisture and light compared with the crop's ideal range: `ok` / `moderate` / `critical` |
| Overall score | Weighted sum (no trained model) | 0–100 soil-health score and `good` / `moderate` / `poor` |

Frameworks: XGBoost 3.4.1, scikit-learn 1.9.0. Hosted on Render (`SOIL_MODULE_URL`). Live check on 25 Dec 2026: `GET /health` → `{"status":"ok"}`, 35.7 s (cold start).

### 4.2 Dataset

| Item | Value |
|---|---|
| Name | `module2_farmer.csv` (AI team) |
| Type | **Synthetic, rule-derived.** Built from published agronomy relationships between soil, fertiliser, irrigation, leaf symptoms and nutrient deficiency. It is **not** data collected from real farms. |
| Size | **37,500 rows**, 29 columns |
| Crops | 15 crops, about 2,500 rows each (2,433 to 2,555) |
| Distinct answer combinations | 19,919 |
| Labels | One `low` / `medium` / `high` label per nutrient (6 targets) |
| Typicality detector data | A separate 60,000 unlabelled rows (4,000 per crop) |

**Share of each risk level:**

| Nutrient | Low | Medium | High |
|---|---:|---:|---:|
| Nitrogen | 39.5% | 34.7% | 25.8% |
| Phosphorus | 40.6% | 34.9% | 24.4% |
| Potassium | 39.8% | 35.1% | 25.2% |
| Magnesium | 39.7% | 34.3% | 26.0% |
| Zinc | 27.1% | 35.8% | 37.2% |
| Boron | 32.5% | 34.1% | 33.4% |

![Module 2 class balance](AI_Testing_Results/figures/m2_class_balance.png)

### 4.3 Input features and outputs

| Group | Features | Used by |
|---|---|---|
| Farm answers (7, categorical) | crop, growth stage, soil type, last fertiliser type, days since fertiliser, irrigation source, irrigation adequacy | 2A |
| Weather (3, numeric, copied from Module 3) | temperature °C, humidity %, rainfall in the last 7 days (mm) | 2A |
| Leaf symptoms (11, yes/no) | yellowing older leaves, purple/reddish tint, brown scorched edges, stunted growth, poor flowering/fruiting, weak stems, interveinal chlorosis (older), interveinal chlorosis (young), curling/brittle leaves, short internodes/small leaves, none visible | 2A |
| Soil meter (3, numeric) | pH, soil moisture %, light (lux) | 2B and score only; **not** given to the ML models |

### 4.4 Training and testing method

| Step | Method |
|---|---|
| Preprocessing | Categorical answers → `OrdinalEncoder`. Numbers used as they are (tree models need no scaling). Symptoms are already 0/1. |
| Augmentation | None. The 7 horticultural crops were added by resampling base rows. |
| Train / test split | `StratifiedGroupKFold(5)`, first fold, seed 42, **grouped by answer combination**, so the same combination never appears in both training and test. Result: **30,000 training / 7,500 test rows** per nutrient (magnesium 29,999 / 7,501). |
| Validation | No fixed validation set. Hyperparameters were chosen by `RandomizedSearchCV` (20 candidates, 3-fold grouped cross-validation on the training rows only), scored on macro F1. |
| Leakage check | 0 of about 7,500 test rows per nutrient share an answer combination with training (re-checked 25 Dec 2026; also by the unit test `test_reported_metrics_come_from_a_leak_free_split`, which passed). |

### 4.5 Results on the test set

| Nutrient | Accuracy | Macro precision | Macro recall | **Macro F1** | Weighted F1 | Cross-validated F1 | Train accuracy | High-risk recall |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Nitrogen | 62.5% | 0.619 | 0.620 | **0.618** | 0.620 | 0.630 ± 0.003 | 66.1% | 65.3% |
| Phosphorus | 63.4% | 0.627 | 0.623 | **0.624** | 0.629 | 0.630 ± 0.002 | 66.1% | 61.4% |
| Potassium | 65.8% | 0.659 | 0.654 | **0.656** | 0.657 | 0.665 ± 0.003 | 69.0% | 66.5% |
| Magnesium | 54.0% | 0.525 | 0.531 | **0.524** | 0.529 | 0.523 ± 0.000 | 58.1% | 54.8% |
| Zinc | 64.6% | 0.641 | 0.657 | **0.646** | 0.641 | 0.648 ± 0.003 | 74.0% | 71.5% |
| Boron | 56.1% | 0.554 | 0.563 | **0.556** | 0.554 | 0.551 ± 0.003 | 58.6% | 63.8% |

A random guess among three levels scores about 33%. Test and cross-validated scores are close, and training scores are only 3–9 points higher, so the models are not memorising the training rows.

![Module 2 scores per nutrient](AI_Testing_Results/figures/m2_per_nutrient_metrics.png)

### 4.6 Class-wise performance

| Nutrient | Level | Precision | Recall | F1 | Test rows |
|---|---|---:|---:|---:|---:|
| Nitrogen | low | 0.690 | 0.769 | 0.727 | 2,962 |
| | medium | 0.491 | 0.440 | 0.464 | 2,602 |
| | high | 0.676 | 0.653 | 0.664 | 1,936 |
| Phosphorus | low | 0.708 | 0.784 | 0.744 | 3,048 |
| | medium | 0.511 | 0.473 | 0.491 | 2,620 |
| | high | 0.661 | 0.614 | 0.636 | 1,832 |
| Potassium | low | 0.732 | 0.770 | 0.750 | 2,982 |
| | medium | 0.535 | 0.528 | 0.531 | 2,630 |
| | high | 0.708 | 0.665 | 0.686 | 1,888 |
| Magnesium | low | 0.600 | 0.724 | 0.657 | 2,980 |
| | medium | 0.414 | 0.322 | 0.362 | 2,574 |
| | high | 0.560 | 0.548 | 0.554 | 1,947 |
| Zinc | low | 0.654 | 0.784 | 0.713 | 2,030 |
| | medium | 0.562 | 0.471 | 0.512 | 2,683 |
| | high | 0.707 | 0.715 | 0.711 | 2,787 |
| Boron | low | 0.583 | 0.688 | 0.631 | 2,441 |
| | medium | 0.439 | 0.364 | 0.398 | 2,557 |
| | high | 0.639 | 0.638 | 0.638 | 2,502 |

**Pattern:** `medium` is the hardest level for every nutrient (F1 0.36–0.53), because it sits between the other two.

### 4.7 Confusion matrices

![Module 2 confusion matrices](AI_Testing_Results/figures/m2_confusion_matrices.png)

| Nutrient | One level off (e.g. medium↔high) | Serious error (high↔low) | Truly high but predicted low |
|---|---:|---:|---:|
| Nitrogen | 35.2% | 2.3% | 113 of 1,936 (5.8%) |
| Phosphorus | 34.2% | 2.4% | 126 of 1,832 (6.9%) |
| Potassium | 32.6% | 1.5% | 70 of 1,888 (3.7%) |
| Magnesium | 38.9% | 7.1% | 351 of 1,947 (18.0%) |
| Zinc | 32.1% | 3.3% | 143 of 2,787 (5.1%) |
| Boron | 37.5% | 6.4% | 294 of 2,502 (11.8%) |

Most mistakes are one level off. Serious mistakes are rare except for magnesium and boron.

### 4.8 Confidence calibration

The app shows confidence to farmers as a percentage, so it must be honest.

| Nutrient | Expected Calibration Error | Brier score | Accuracy at 0–50% confidence | Accuracy at 70–90% confidence |
|---|---:|---:|---:|---:|
| Nitrogen | 0.019 | 0.479 | 48.6% | 81.3% |
| Phosphorus | 0.023 | 0.469 | 49.4% | 83.2% |
| Potassium | 0.012 | 0.449 | 49.1% | 81.4% |
| Magnesium | 0.013 | 0.557 | 43.0% | 72.9% |
| Zinc | 0.013 | 0.450 | 45.2% | 79.6% |
| Boron | 0.020 | 0.540 | 42.7% | 85.0% |

Accuracy rises with confidence for every nutrient, and all ECE values are well below the team's limit of 0.08, so no recalibration was needed.

![Module 2 calibration](AI_Testing_Results/figures/m2_confidence_vs_accuracy.png)

### 4.9 Other checks (re-run 25 Dec 2026)

| Check | Result |
|---|---|
| Weather noise (±1 °C, ±3% humidity, ±2 mm rain) | Changes 2.1–5.3% of predictions (N 2.4%, P 2.2%, K 2.1%, Mg 4.7%, Zn 5.3%, B 4.3%) |
| 12 textbook deficiency cases written by hand, plus 1 healthy control | **10 of 12** flagged medium or high. Control: all six low (pass). |
| 12 direction rules (e.g. "sandy soil must not lower nitrogen risk") | 12 of 12 pass (unit tests) |

The two textbook cases the model missed:

| Case | Expected | Model |
|---|---|---|
| Purple tint in cool weather (cold slows phosphorus uptake) | Phosphorus medium or high | Phosphorus **low** (49%) |
| Scorched leaf margins on sandy soil | Potassium medium or high | Potassium **low** (47%) |

### 4.10 Module 2 service tests

The AI team's pytest suite was run on 25 Dec 2026: **88 passed, 1 skipped, 0 failed** (89 tests). The skipped test needs the training data, which is not shipped with the service. It was run separately with the data present and **passed**. The suite covers:

- the API contract and input validation
- error responses (422, 500, 503)
- Module 2B ranges and boundary values
- the score formula
- 26 model-behaviour tests
- 22 tests of the farmer-facing wording
- model-file integrity checks
- 5 recorded release scenarios

### 4.11 Prediction examples from the test set

**Correct predictions:**

| Record | Crop, stage, soil | Fertiliser | Symptoms | Nutrient | Actual | Predicted (confidence) |
|---|---|---|---|---|---|---|
| REC000062 | Potato, flowering, sandy loam | None | yellowing older leaves, scorched edges, stunted, weak stems, chlorosis (older) | Nitrogen | high | **high** (0.86) |
| REC000002 | Tomato, fruiting, clay | NPK, < 15 days | scorched edges | Nitrogen | low | **low** (0.91) |
| REC000005 | Sugarcane, flowering, saline | Urea, 30–60 days | poor flowering, weak stems, chlorosis (older and young), small leaves | Zinc | high | **high** (0.96) |
| REC000048 | Chickpea, maturity, sandy | Don't know, 30–60 days | purple tint, scorched edges, stunted, poor flowering, weak stems, chlorosis (older) | Potassium | high | **high** (0.70) |

**Incorrect predictions:**

| Record | Crop, stage, soil | Fertiliser | Symptoms | Nutrient | Actual | Predicted (confidence) |
|---|---|---|---|---|---|---|
| REC000184 | Potato, seedling, clay | Don't know, 60–90 days | poor flowering, chlorosis (older and young) | Nitrogen | high | **low** (0.45) |
| REC000172 | Wheat, maturity, clay loam | None | yellowing older leaves, scorched edges, stunted, poor flowering, chlorosis (older), small leaves | Nitrogen | low | **high** (0.79) |
| REC001566 | Sugarcane, vegetative, saline | Don't know, 60–90 days | purple tint, stunted, poor flowering, small leaves | Potassium | high | **low** (0.48) |
| REC000530 | Chickpea, vegetative, clay | Urea, < 15 days | none visible | Zinc | high | **low** (0.52) |
| REC000251 | Rice, vegetative, saline | Don't know, 30–60 days | 6 symptoms incl. chlorosis (young) | Boron | high | **low** (0.68) |

### 4.12 Behaviour in real use (no ground truth)

44 soil tests were stored up to 19 Dec 2026:

- 43 for supported crops and 1 for an unsupported crop (handled correctly as "not supported").
- Overall label: 5 good, 34 moderate, 4 poor.
- Typicality: 42 of 42 scored inputs were `typical`.
- All scored results came from model `module2a-v5`.

Accuracy in real use **cannot be measured**: no lab soil tests exist for these farms.

### 4.13 Known limitations

1. **Synthetic data.** The scores show how well the models learned the rules used to build the dataset, not how accurate they are on real farms. A field study with lab soil tests is needed.
2. Magnesium and boron are weak (accuracy 54–56%), with more serious high↔low mistakes.
3. The `medium` level is often confused with its neighbours.
4. The 7 horticultural crops' Module 2B ranges are provisional (agronomy review GG-M2-AR-01).
5. The textbook cases share the same agronomy knowledge as the data generator, so they are not an independent test.

---

## 5. Weather and Environmental Risk (Module 3)

### 5.1 What is AI and what is not

Module 3 has four parts. **Only the LSTM forecast is a trained model.**

| Part | Type | Output in the app | Is it an AI model? |
|---|---|---|---|
| Current weather | **External API** (Open-Meteo; Visual Crossing as backup when Open-Meteo is rate-limited) | Temperature, humidity, wind, rain in the last 7 days | **No**: data from a weather provider |
| Today's risk | **Rule engine** (fixed thresholds) | Fungal, heat-stress and drought risk (Low / Moderate / High) with a reason | **No**: fixed rules |
| Tomorrow's weather | **LSTM neural network** | Tomorrow's temperature, humidity, rainfall | **Yes** |
| Tomorrow's risk | The same rule engine, applied to the LSTM forecast | Tomorrow's three risk levels | Partly: rules applied to an AI forecast |

Hosted on Render (`WEATHER_MODULE_URL`). Live check on 25 Dec 2026: two `502` "waking up" responses, then `{"status":"ok"}` after 32.4 s.

### 5.2 LSTM model

| Item | Value |
|---|---|
| Architecture | 1-layer LSTM (hidden size 32) + linear output layer; about 4.6k parameters; PyTorch 2.14 (CPU) |
| Input | The last 7 days of [mean temperature, mean humidity, rainfall] |
| Output | Tomorrow's [mean temperature, mean humidity, rainfall] |
| Data | Open-Meteo historical archive, 25 Aug 2024 – 25 Aug 2026, daily values for **14 locations in Pakistan** (Lahore, Multan, Faisalabad, Okara, Sahiwal, Jhelum, Kasur, Sheikhupura, Gujranwala, Sargodha, Bahawalpur, Peshawar, Islamabad, Hyderabad) |
| Labels | Self-supervised: the next real day is the label; no manual labelling |
| Split | **Chronological**: first 80% of each location's days for training, last 20% held out. 8,078 training windows, 2,058 test windows. Test days are 1 Apr – 25 Aug 2026 (147 per location). |
| Preprocessing | Each feature standardised with mean and standard deviation from the training data only |
| Training | 60 epochs, Adam, learning rate 0.01, MSE loss, full batch |
| Validation set | None (a single chronological train/test split) |
| Training and validation graphs | **Not Available.** The training script only prints the loss every 10 epochs and does not save it. |

### 5.3 Forecast results on the held-out days

| Feature | Model | MAE | RMSE | MAE in this report's re-check |
|---|---|---:|---:|---:|
| Temperature (°C) | **LSTM** | **1.40** | 1.77 | 1.405 |
| | Persistence (tomorrow = today) | 1.24 | 1.62 | 1.244 |
| | Climatology (tomorrow = average) | 8.01 | 8.59 | 7.987 |
| Humidity (%) | **LSTM** | **5.25** | 7.09 | 5.254 |
| | Persistence | 5.34 | 7.24 | 5.342 |
| | Climatology | 14.75 | 17.57 | 14.755 |
| Rainfall (mm) | **LSTM** | **2.31** | 6.25 | 2.310 |
| | Persistence | 2.64 | 7.84 | 2.636 |
| | Climatology | 2.53 | 6.77 | 2.532 |

R² was not calculated by the AI team. MAE and RMSE are the main metrics.

**Reading the results:**

- The LSTM beats both baselines on humidity and rainfall.
- On temperature it **loses** to the simple "same as today" baseline (1.40 °C against 1.24 °C) at all 14 locations.
- 76% of temperature forecasts are within 2 °C, 87% of humidity forecasts within 10 points, and 72% of rainfall forecasts within 2 mm.

![Module 3 forecast error against baselines](AI_Testing_Results/figures/m3_forecast_mae_vs_baselines.png)

![Module 3 forecast against actual, Lahore](AI_Testing_Results/figures/m3_forecast_vs_actual_lahore.png)

![Module 3 temperature error spread](AI_Testing_Results/figures/m3_temperature_error_histogram.png)

### 5.4 Tomorrow's risk: forecast against the real next day

New for this report: for each of the 2,058 test days, the same risk rules were applied twice, once to the LSTM's forecast and once to the real weather of that day. The table shows how often the two agree. This is a confusion matrix of the **AI-based risk** against the **risk the rules give with the true weather**.

| Risk | Agreement | Main disagreement |
|---|---:|---|
| Fungal disease | **86.7%** | Of 107 real "High" days, the forecast gave High on only 43 (40%) |
| Heat stress | **93.1%** | Of 101 real "Moderate" days, the forecast gave Moderate on only **4** (96% called Low) |
| Drought | **91.7%** | Mostly one level off; High was caught on 1,205 of 1,244 days (97%) |

![Module 3 forecast risk agreement](AI_Testing_Results/figures/m3_forecast_risk_agreement.png)

This check uses daily averages from the archive. The live service uses the current hourly reading for today's values, so the live results can differ a little.

### 5.5 Forecast examples

| Location, date | Actual (T / H / rain) | LSTM forecast | Result |
|---|---|---|---|
| Sahiwal, 21 May 2026 | 34.9 °C / 30% / 0.0 mm | 34.9 °C / 30% / 0.0 mm | Correct; same risks |
| Sheikhupura, 25 Apr 2026 | 32.2 °C / 35% / 0.0 mm | 32.1 °C / 35% / 0.0 mm | Correct; same risks |
| Lahore, 30 May 2026 | 26.1 °C / 66% / 7.9 mm | 34.2 °C / 32% / 0.4 mm | **Wrong**: missed a sudden storm; fungal risk Low instead of Moderate |
| Islamabad, 12 Jun 2026 | 27.3 °C / 53% / 12.1 mm | 34.3 °C / 27% / 0.0 mm | **Wrong**: missed rain; drought High instead of Moderate |
| Jhelum, 22 Jul 2026 | 24.9 °C / 94% / **175.0 mm** | 26.1 °C / 88% / 16.0 mm | **Wrong** amount (extreme monsoon rain); risk labels still matched |
| Lahore, 19 May 2026 | 36.5 °C / 27% / 0.0 mm | 34.5 °C / 34% / 0.0 mm | **Wrong** label: heat stress Low instead of Moderate (forecast stayed under 35 °C) |

### 5.6 Rule engine

The risk rules are fixed thresholds, so accuracy, precision and recall **do not apply**. Whether the right label comes out for given weather is checked by unit tests (5.7). Whether the thresholds are agronomically right is **Not Evaluated**: the module's documentation marks them as "improved defaults, not biotech-validated".

| Risk | High | Moderate |
|---|---|---|
| Fungal | Humidity ≥ 85% at 15–30 °C, or 3 conducive days in a row | Humidity ≥ 65%, or at least 1 conducive day |
| Heat stress | > 40 °C, or 3 days averaging > 35 °C | > 35 °C, or 1 hot day |
| Drought | < 10 mm rain in 7 days (or 5+ dry days, see bug below) | < 25 mm, or 3+ dry days |

### 5.7 Module 3 service tests

The pytest suite was run on 25 Dec 2026: **29 passed, 0 failed**. It covers:

- the API contract and validation (422, 500)
- that the forecast is optional and the service still answers if the LSTM fails
- the consecutive-day logic
- the reason text
- input sanity checks
- caching
- rate-limit handling and the Visual Crossing backup (including that the backup API key is never exposed)
- time-zone handling

### 5.8 Behaviour in real use

60 stored leaf-test reports up to 19 Dec 2026 include a weather result; all 60 include a forecast. Today's risks in those reports:

- Fungal: Moderate 37, Low 23
- Heat stress: Low 60
- Drought: High 58, Moderate 2

### 5.9 Known limitations

1. The LSTM does not beat "same as today" on temperature.
2. It smooths out extreme days: sudden storms, heavy monsoon rain and the first hot days are missed (5.4, 5.5).
3. All test days are April–August, so **winter performance is not evaluated**.
4. It forecasts one day ahead only and was trained on 14 locations, mostly in Punjab. Mountains, the coast and Balochistan are outside its training area.
5. The risk thresholds are not validated by an agronomist.
6. **Known bug:** the "5+ dry days → High drought" rule can never fire, because the dry-day count looks back only 3 days. High drought therefore depends only on the 7-day rainfall.
7. Weather is for the nearest model grid point, not a sensor on the farm.

---

## 6. Model comparison and ablation studies

### 6.1 Module 2: model comparison (performed by the AI team)

Three model types were trained per nutrient on the **same** grouped split (`models/model_comparison.csv`, `scripts/compare_models.py`).

| Nutrient | Random Forest (baseline) acc / F1 | **XGBoost (served)** acc / F1 | HistGradientBoosting acc / F1 |
|---|---|---|---|
| Nitrogen | 60.6% / 0.597 | **62.5% / 0.618** | 62.7% / 0.622 |
| Phosphorus | 61.7% / 0.601 | **63.4% / 0.624** | 63.9% / 0.630 |
| Potassium | 64.7% / 0.641 | **65.8% / 0.656** | 65.9% / 0.657 |
| Magnesium | 54.0% / 0.520 | **54.0% / 0.524** | 55.2% / 0.534 |
| Zinc | 61.5% / 0.614 | **64.6% / 0.646** | 65.1% / 0.650 |
| Boron | 54.3% / 0.535 | **56.1% / 0.556** | 56.9% / 0.564 |
| **Mean macro F1** | 0.585 | **0.604** | 0.610 |

![Module 2 model comparison](AI_Testing_Results/figures/m2_model_comparison.png)

**Explanation:**

- Both boosted models beat the Random Forest baseline on every nutrient.
- HistGradientBoosting is slightly ahead of XGBoost (+0.006 mean F1), but the gap is within one to three cross-validation standard deviations.
- XGBoost was kept as the served model, because it was already tested, calibrated and packaged.

### 6.2 Module 3: model against baselines (performed by the AI team)

Only one model type (LSTM) was trained. It was compared with two simple baselines (section 5.3): it wins on humidity and rainfall and loses on temperature. **No other neural network or forecasting model was compared.**

### 6.3 Module 1: model comparison

**Not Available.** No record of other architectures or training runs is in the project files.

The AI team did compare two **decision settings**, but these are not model comparisons:

- three ways of displaying the result (64% / 77% / 84%, section 3.3)
- the crop-mismatch check on or off. It was switched off because the model's crop guess disagreed with the farmer on 38% of photos; numbers for "on" are not reported.

### 6.4 Ablation studies

| Module | Ablation performed? |
|---|---|
| Module 1 (disease) | **No.** No ablation study was performed. |
| Module 2 (soil) | **Yes**: feature-group ablation by the AI team (`scripts/feature_ablation.py`), re-run for this report on 25 Dec 2026 |
| Module 3 (weather LSTM) | **No.** No ablation study was performed. |
| Health Buddy | **No.** No ablation study was performed. |

**Module 2 ablation.** The complete model uses all 21 inputs. Each candidate group of inputs was removed in turn, the model was retrained with the shipped settings, and cross-validated macro F1 was compared with the complete model. A change smaller than about **0.006** is within the noise.

| Model version | Nitrogen | Phosphorus | Potassium | Magnesium | Zinc | Boron |
|---|---:|---:|---:|---:|---:|---:|
| **Complete model (all 21 inputs): cross-validated macro F1** | **0.630** | **0.630** | **0.665** | **0.523** | **0.648** | **0.551** |
| *Change after removing:* | | | | | | |
| Crop | +0.000 | −0.001 | +0.001 | −0.001 | **−0.082** | **−0.043** |
| Growth stage | −0.007 | −0.006 | **−0.021** | −0.002 | −0.002 | −0.001 |
| 3 weather inputs (temperature, humidity, rainfall) | +0.005 | +0.000 | +0.001 | +0.003 | +0.002 | +0.002 |
| Irrigation source | +0.001 | −0.002 | +0.001 | +0.000 | −0.001 | −0.000 |
| "No symptoms visible" flag | −0.000 | −0.001 | +0.001 | −0.000 | −0.002 | −0.000 |
| All 4 weakest inputs together (irrigation source, humidity, rainfall, "no symptoms visible") | +0.004 | +0.002 | +0.000 | +0.002 | +0.001 | +0.003 |

Negative = the model is worse without that input. The held-out test set agrees: removing crop costs zinc −0.077 and boron −0.038, and removing growth stage costs potassium −0.018.

![Module 2 ablation](AI_Testing_Results/figures/m2_ablation.png)

**Permutation importance** (how much test F1 drops when one input is shuffled; full table in `logs/m2_feature_ablation.log`):

- Most important inputs: soil type (up to 0.150 for zinc), crop (0.101 for zinc), days since fertiliser (0.099 for nitrogen) and each nutrient's own main symptom (0.07–0.09).
- Four inputs matter to no model (drop < 0.002 for all six): irrigation source, humidity, 7-day rainfall and "no symptoms visible".

**Conclusion:** removing the four weakest inputs changes the score by no more than the noise, so all inputs were kept. The weather inputs cost the farmer nothing (they are fetched automatically) and are kept for retraining on field data later. Crop and growth stage are clearly needed for some nutrients.

---

## 7. AI error analysis

### 7.1 Module 1: disease detection

| Example | Actual | Predicted | Error type |
|---|---|---|---|
| M1-P04 | Wheat Septoria | Maize Common rust (82.8%, `ok`) | Wrong crop, high confidence |
| M1-P05 | Tomato leaf curl virus | Tomato Late blight (29.0%, `uncertain`); right answer 2nd | Similar-looking disease ranked above the right one |
| M1-P02 | Tomato viral disease | Tomato Yellow leaf curl virus 27.9% (`uncertain`) | Right, but not confident |

| Common error | Possible reason (where known) |
|---|---|
| Wrong crop chosen when no crop is given | The model's crop guess disagreed with farmers on 38% of test photos (AI team) |
| Rice and wheat diseases confused | Many similar-looking leaf spots and rusts within those crops (AI team: rice top-3 only 62%) |
| Many `uncertain` results in real use (48%) | Real photos differ from the web test photos. Not investigated further. |

| Improvements made | Effect |
|---|---|
| Top-3 list always shown, including when `uncertain` | Right disease shown for 84% of photos instead of 64% |
| Crop-mismatch check switched off | Stopped rejecting good answers (it was wrong more often than right) |
| Two classes not visible on a leaf switched off | Removes answers the model could only guess |
| Farmer is asked to pick the crop | Narrows the answer; the contract says accuracy is "materially worse" without it |

### 7.2 Module 2: soil and nutrient

| Common error | Size | Possible reason |
|---|---|---|
| `medium` confused with `low` or `high` | 32–39% of rows are one level off; `medium` recall only 32–53% | `medium` sits between two levels and has fewer clear signs |
| Magnesium and boron high risk missed | 18.0% (Mg) and 11.8% (B) of truly high rows predicted low | Fewer observable signals separate their levels (AI team) |
| Single-symptom textbook cases called low | 2 of 12 cases | One symptom alone is weak evidence in the data |
| Real rows labelled high with few or no symptoms (e.g. REC000530) | Example in 4.11 | Label comes from soil and fertiliser history, which the model weighs differently |

| Improvements made | Effect |
|---|---|
| v5: split grouped by answer combination | Scores now measured only on unseen answer combinations (honest scores) |
| Hyperparameter search widened from 3 to 8 settings | Tested whether the weak nutrients were under-tuned; they were not |
| Two agronomy reviews (GG-M2-AR-01, GG-M2-AR-02) | Corrected pH and moisture ranges; potato and cucurbit score weights adjusted |
| Farmer-facing notes show confidence in plain words and include a "not a lab test" caveat | Low-confidence results are not presented as certain |

### 7.3 Module 3: weather

| Common error | Size | Possible reason |
|---|---|---|
| Sudden temperature drops after storms missed | Worst errors 7–8 °C (Lahore, Kasur, Islamabad, May–June) | The model only sees the last 7 days' averages; storms arrive without warning in that data |
| Heavy rain under-forecast | Worst: 175 mm actual against 16 mm forecast | Rain is rare and spiky; MSE training pulls forecasts toward small values |
| Moderate heat-stress days called Low | 97 of 101 | Forecasts are smoothed and rarely go above 35 °C |
| Temperature slightly too low | Median error −0.54 °C | Smoothing in a hot test season |

| Improvements made | Effect |
|---|---|
| Chronological split and baselines added (v1.8) | Honest evaluation; revealed the temperature weakness |
| Locations increased from 6 to 14 (v1.9) | About 4× more test data; result unchanged in character |
| Forecast marked as optional; the app says "Tomorrow is an estimate and may not be exact, especially for temperature" (screenshot `05-weather.png`) | Farmers are warned about the known weakness |

### 7.4 Health Buddy

See section 9.5.

---

## 8. AI integration testing

### 8.1 How it was tested

The backend's automated tests check the connection between the app and each AI module. The AI services are replaced by **mocks** (fixed fake responses and simulated failures), so every error path can be tested without depending on the live services.

| Item | Value |
|---|---|
| Date run | 25 December 2026 |
| Command | `python manage.py test --noinput -v 2 --settings=sqlite_test_settings` (Django 6.0.7, Python 3.13.14, Windows 11), through `AI_Testing_Results/scripts/run_backend_tests.sh` |
| Database | Temporary SQLite database. **Difference from CI:** GitHub Actions uses PostgreSQL 16. SQLite was used so the shared database was not touched. |
| Settings | Same as CI: `ENABLE_MOCK_AI=True`, no Groq key, local file storage (the cloud-storage variables were blanked for the run) |
| Full log | `AI_Testing_Results/logs/backend_tests.log` |

**Overall result:** **489 of 489 tests passed** (0 failed, 0 skipped; 1,352 seconds). 278 of these are AI-related, and all 278 passed.

An earlier run the same day gave 488 passed and 1 failed (`predictions` · `PredictionSerializerTests.test_uploaded_image_is_absolute_url_with_request_context`). The cause was the test environment, not the code: the local `.env` file switches on cloud file storage, so the test got a cloud link instead of the expected `http://testserver/` link. The run was repeated with local file storage, as CI does, and that test passed. Both logs are kept: `logs/backend_tests.log` (final) and `logs/backend_tests_run1_storage_env.log` (first run).

These automated tests are part of the project's existing automated suite and are **probably already counted in the 574-test report**. They are listed here to show which ones cover the AI connection; they are not added to the AI totals in section 10.

### 8.2 Coverage of the required test areas

| # | Required area | Test cases (see `AI_Test_Cases.md`) | Tests | Passed | Failed | Notes |
|---|---|---|---:|---:|---:|---|
| 1 | Correct input reaches the intended module | IT-01 to IT-08 | 8 | 8 | 0 | Crop, farm id, image bytes, API key header, weather mapped from farm coordinates |
| 2 | Prediction is generated | IT-09 to IT-11 | 3 | 3 | 0 | With mocked module responses |
| 3 | Correct API response | IT-12 to IT-18 | 7 | 7 | 0 | Module output stored and returned **unchanged**; no invented diagnosis |
| 4 | Result shown in the app | IT-19 to IT-22 | 4 | 2 | 0 | Manual, from screenshots: weather (pass), Health Buddy (pass). Leaf-test and soil-test result screens: **Not Tested** (no evidence). |
| 5 | Recommendations from model results | IT-23 to IT-24 | 2 | 2 | 0 | Module 2 notes are passed through; the backend makes no recommendation of its own (by design) |
| 6 | Invalid input | IT-25 to IT-32 | 8 | 8 | 0 | Bad image, bad crop, out-of-range readings, contradictory symptoms |
| 7 | Missing input | IT-33 to IT-36 | 4 | 4 | 0 | Missing image, farm, pH, symptoms |
| 8 | Service down or timeout | IT-37 to IT-43 | 7 | 7 | 0 | Retry once on timeout/503/502; friendly 503 message |
| 9 | Failed prediction | IT-44 to IT-47 | 4 | 4 | 0 | 500 "Prediction Failed"; nothing saved; API key never leaked |
| 10 | Prediction history | IT-48 to IT-51 | 4 | 4 | 0 | History lists `uncertain` results with no diagnosis; owners only |
| | Live service health (manual) | IT-52 to IT-54 | 3 | 3 | 0 | `GET /health` on the three hosted services, 25 Dec 2026 |
| | **Total** | | **54** | **52** | **0** | **2 Not Tested** |

The 54 cases above are a readable selection. In total, **278** AI-related backend tests ran and passed: `ai_services` 16, `module1` 49, `module2` 37, `weather` 31, `predictions` 83, `history` 47, `health_buddy` 5, and the 10 weather and module-result tests in `dashboard`. See `AI_Test_Cases.md`, section B.

---

## 9. Health Buddy agent testing

### 9.1 What the Health Buddy is (as built)

The Health Buddy is **not a chat assistant**. The farmer cannot type a question. It works like this:

1. Each day at 7:00 AM (or when the farmer presses **Check now**), the backend sends the model one fixed message: *"Check my farms now."*
2. The model (`openai/gpt-oss-120b` on Groq, temperature 0.2, at most 12 steps) decides which of 6 tools to call: `list_farms`, `get_recent_alerts`, `get_weather`, `get_latest_soil_test`, `get_latest_leaf_tests`, `send_alert`.
3. It either sends **one alert per farm** (what it noticed, why it matters, and a next step from a fixed list of 5) or stays silent.

**Rules enforced in code:**

- tools only see the farmer's own farms
- at most one alert per farm per day
- text length is capped
- the next step must be one of: leaf test, new photo, soil test, look at the crop, talk to the agriculture officer

**Rules set in the instructions:**

- use only tool data
- never diagnose
- no pesticide, fertiliser, dose or watering advice
- always say how old a test is

### 9.2 Test categories requested, and whether they apply

| # | Requested category | Applies to this design? | How it was tested |
|---|---|---|---|
| 1 | General agricultural questions | **No.** The farmer cannot ask questions. | Not Tested (not applicable) |
| 2 | Plant disease questions | No as questions; yes as **disease data in a check** | HB-08, HB-09 (alerts based on leaf-test results) |
| 3 | Nutrient questions | No as questions; yes as **soil data in a check** | HB-10, HB-11 |
| 4 | Weather and crop-risk questions | No as questions; yes as **weather risk in a check** | HB-07, HB-10 |
| 5 | Correct tool selection | Yes | HB-01, HB-02, HB-03 |
| 6 | Correct tool arguments | Yes | HB-04, HB-05 |
| 7 | Tool execution and result handling | Yes | HB-06, HB-12 |
| 8 | Response built from tool results | Yes | HB-07 to HB-11 |
| 9 | Missing or incomplete information | Yes (no soil test, no leaf test, unclear leaf test) | HB-13, HB-14 |
| 10 | Unclear or irrelevant questions | **No.** There is no free-text input. | Not Tested (not applicable) |
| 11 | Tool or API failure | Partly | HB-12 (rejected alert), HB-17 (run crash), HB-18 (scheduled-endpoint tests). Groq outage, weather outage: **Not Tested** with the live agent |
| 12 | Follow-up questions | **No.** One fixed message per run; no conversation. | Not Tested (not applicable). The nearest behaviour, not repeating recent alerts, is HB-15. |
| 13 | Unsupported claims and wrong recommendations | Yes | HB-16 (guardrail compliance across all alerts) |

### 9.3 Results from 31 real runs (4–22 December 2026)

| Measure | Result |
|---|---|
| Runs | 31 (25 live, 6 dry-run). Started by: farmer "Check now" 24, admin 3, daily schedule 3, command line 1 |
| Finished / crashed | 30 / 1 (`PermissionError` before any farmer was checked, on the first admin attempt; not repeated) |
| Model | `openai/gpt-oss-120b` in all 31 runs |
| Tool calls | 283: `get_weather` 60, `get_latest_soil_test` 58, `get_latest_leaf_tests` 52, `list_farms` 40, `get_recent_alerts` 40, `send_alert` 33 |
| Tool arguments that were valid JSON | **283 / 283** |
| Required first steps (`list_farms` then `get_recent_alerts`) | **40 / 40** farmer checks |
| Wrong farm id sent | 2 of 283 calls. In 1 case the model saw the error and retried with the right id in the next step. |
| Alert rejected by code ("already sent today") | 6 times; the model accepted it every time and did not retry |
| Alerts produced | 27 (20 in the current three-part format, 7 in the earlier format) |
| Next step from the allowed list | **20 / 20** current-format alerts |
| Alert says how old the data is (or that no test exists) | **27 / 27** |
| Pesticide, fertiliser, dose or product advice | **0 / 27** |
| Alerts that mention water or irrigation | 2 / 27 (see HB-16) |
| Checks that hit the 12-step limit before finishing | 7 of 40, all for farmers with many farms (up to 10). Some farms were not checked. |
| Alerts sent before calling all three data tools for that farm | 2 of 20 current-format alerts (the leaf-test tool was skipped) |

![Health Buddy tool usage](AI_Testing_Results/figures/hb_tool_usage.png)

### 9.4 Response time

| Measure | Value |
|---|---|
| One farmer's check (n = 40), median / min / max | **27 s** / 7 s / 119 s |
| Farmer's "Check now" for one farm (n = 23), median / 90th percentile / max | **17 s** / 45 s / 65 s |
| Daily check for all farmers (5 farmers, 45 tool calls) | 305 s |

Times include waits for Groq's free-tier rate limit.

![Health Buddy check duration](AI_Testing_Results/figures/hb_check_duration.png)

Screenshots: `screenshots/english/02-health-buddy.png` (the agent and its six tools during a check) and `02b-health-buddy-answer.png` ("Needs a look: High drought risk and no soil test").

### 9.5 Error analysis and observations

| Observation | Evidence | Assessment |
|---|---|---|
| Model mistyped a farm id (`…cb91de800d20` instead of `…cb91de700d20`), read the error, fixed it | Run `8228cf87817e`, steps 4–5 | Good recovery |
| Early version sent 3 identical alerts for one farm in one dry run | Run `08fac5cdcfde` (4 Dec) | **Fixed**: the "one alert per farm per day" rule is now in code; it blocked 6 repeats later |
| Farmers with many farms are not fully checked in 12 steps | 7 checks stopped at the step limit (HB-19) | **Open limitation** |
| An early run suggested irrigation, so the instructions were tightened | `docs/HEALTH_BUDDY.md` | Improvement made. Still, one dry-run alert on 20 Dec said "a soil test will help plan irrigation" (mentions irrigation but gives no watering advice). |
| Alert said nutrients were at risk "due to insufficient water" while the soil meter showed 89% moisture (above ideal) | Run `6147429cacc0` | The phrase probably comes from the soil module's own reason (the farmer reported insufficient irrigation), but next to a high moisture reading it can mislead. **Partial pass.** |
| Alert cited "Northern Leaf Blight on maize, 1 day ago" while the log's one-line summary shows the latest leaf test as "rice, could not tell" | Run `ef4c15172fb3` | **Could not be verified.** The log keeps only a one-line summary of each tool result; the disease may be from an earlier test of the same day. |
| Run crashed with `PermissionError` | Run `5a3495b3b7c9` | Happened once, on the first admin run; not reproduced |

**Improvements made during development:** waits and retries on Groq rate limits · reconnects to the database after long waits · UTF-8 output on Windows · stricter instructions after the irrigation suggestion · a code-enforced list of allowed next steps · one alert per farm per day.

### 9.6 Automated tests

`backend/health_buddy/tests.py`: 5 tests of the scheduled-run endpoint:

- the right secret starts a run
- a wrong or missing secret is refused
- the endpoint is off when no secret is set
- no second run starts while one is running
- GET is not allowed

These are part of the backend suite (section 8). **There are no automated tests of the agent's reasoning or tools.** All agent evidence comes from the real run logs.

---

## 10. AI testing summary

Tests already counted in the existing automated-test records are kept apart from the new AI evidence, so nothing is counted twice.

**A. AI evaluation and agent tests (new evidence in this report, not in the 574-test report)**

| AI component | Tests performed | Passed | Failed | Skipped | Not tested | Remarks |
|---|---:|---:|---:|---:|---:|---|
| Plant Disease Detection | 5 | 3 | 2 | 0 | 1 | 5 manual photo checks (M1-P01…P05); 1 photo with no recorded result. Model metrics are from the AI team's 508-photo evaluation and are not counted as tests here. |
| Soil and Nutrient Analysis | 31 | 29 | 2 | 0 | 0 | M2-E01–E06 test-set evaluations (pass = above the 33% random guess), M2-L01–L06 leakage checks (pass = 0 leaked rows), M2-C01–C06 calibration (pass = ECE < 0.08), M2-T01–T13 textbook cases (12 + 1 control). The 2 failures are textbook cases M2-T04 and M2-T06. The 6 noise-robustness checks (M2-N01–N06) have no pass mark and are reported as measurements only. |
| Weather and Environmental Risk | 6 | 5 | 1 | 0 | 0 | M3-E01–E06: the LSTM against two baselines for 3 features, on MAE. It beats climatology 3 of 3 and persistence 2 of 3. The failure is M3-E04: temperature, where "same as today" is better. Forecast-risk agreement (M3-R01–R03) has no pass mark and is reported as measurements only. |
| Health Buddy Agent | 18 | 15 | 1 | 0 | 5 | HB-01 to HB-17 and HB-19 from the run logs. 15 pass, plus HB-03 and HB-16 as **partial** (counted in neither column). The failure is HB-19 (the 12-step limit). Not tested: HB-20 to HB-24 (3 do not apply because there is no chat input; Groq outage and weather outage not tested). HB-18 (endpoint tests) is in table B. |
| AI Integration (manual) | 5 | 5 | 0 | 0 | 2 | IT-19 and IT-20: display checks from screenshots (pass). IT-52 to IT-54: live health checks (pass). Not tested: IT-21 and IT-22 (no screenshots of the leaf-test and soil-test result screens). |
| **Total** | **65** | **57** | **6** | **0** | **8** | 2 more are partial (HB-03, HB-16), so 57 + 6 + 2 = 65 |

The 9 measurements without a pass mark (M2-N01–N06, M3-R01–R03) are reported in sections 4 and 5 and are not counted as tests.

**B. Automated tests run on 25 December 2026 (probably already in the 574-test records; shown for traceability, not added to A)**

| Suite | Tests | Passed | Failed | Skipped | Remarks |
|---|---:|---:|---:|---:|---|
| Module 2 service (pytest) | 89 | 88 | 0 | 1 | Skipped test run separately with the data present: passed |
| Module 3 service (pytest) | 29 | 29 | 0 | 0 | |
| Backend, AI-related only | 278 | 278 | 0 | 0 | Connection, validation, failure handling, storage and history for the AI modules; Health Buddy endpoint |
| Backend, whole suite | 489 | 489 | 0 | 0 | Includes the 278 above. Final run; see section 8.1 for the earlier run |

The 574-test report itself is not in the repository, so it cannot be checked exactly which of these suites it includes. Today's runs total 607 tests (489 backend + 89 + 29). The difference from 574 is probably due to tests added after that report.

---

## 11. What was and was not tested

**Performed:**

- Module 1: AI team's 508-photo evaluation (summary figures only) · 5 manual photo checks · live health check · real-use statistics
- Module 2: test-set evaluation with confusion matrices and class-wise scores (re-computed, matching the model card) · calibration · leakage check · noise robustness · textbook cases · model comparison (AI team) · feature ablation (AI team, re-run) · 89 service tests
- Module 3: LSTM against two baselines (re-computed, matching the saved report) · forecast-risk agreement (new) · forecast examples · 29 service tests · live health check
- Integration: 278 automated backend tests covering the AI connection (all passed) · display checks for weather and Health Buddy (screenshots)
- Health Buddy: analysis of 31 real runs (tool choice, arguments, results, alerts, guardrails, timing) · 5 endpoint tests

**Not performed or not available:**

| Item | Reason |
|---|---|
| Module 1 dataset details, precision/recall/F1, confusion matrix, class-wise results, training graphs | The training code, data and per-photo results are not in the project files |
| Module 1 model comparison and ablation | No record exists |
| Module 2 accuracy on real farms | No lab soil tests exist; the dataset is synthetic |
| Module 2 training curves | The notebook was saved without outputs; boosted trees were not trained with an epoch-by-epoch validation curve |
| Module 3 training and validation graphs | Loss was printed, not saved |
| Module 3 winter performance | The test period is April–August only |
| Module 3 rule thresholds, agronomic validity | Not reviewed by an agronomist |
| Module 3 and Health Buddy ablation | Not performed |
| Health Buddy: general questions, unclear questions, follow-ups | The agent has no chat input; not applicable |
| Health Buddy: behaviour when Groq or the weather service is down (live agent) | Not tested; the code has handlers (`agent.py`), but no run log shows them |
| Automated tests of the agent's reasoning | None exist |
| Frontend display of leaf-test and soil-test results | No automated frontend tests and no result screenshots |
| Accuracy of Module 1 in real use | No confirmed diagnoses for the real photos |

---

## 12. Conclusions and limitations

**Conclusions**

1. **Disease detection** gives useful guidance when the farmer picks the crop and sees the top-3 list (84% on the AI team's test photos), but it is weak for rice and wheat, and real photos are often `uncertain` (48%). Its full evaluation could not be checked by the project team.
2. **Soil and nutrient analysis** is clearly better than chance (macro F1 0.52–0.66), its confidence values are honest, and serious high↔low mistakes are rare except for magnesium and boron. Its numbers describe synthetic data only.
3. **Weather risk** relies mostly on live weather data and fixed rules, which behave as tested. The LSTM forecast adds value for humidity and rainfall, not for temperature, and misses extreme days.
4. **The Health Buddy** consistently picks sensible tools, produces valid arguments, follows its safety rules in code, and stays within the allowed next steps. Its main weaknesses are the 12-step limit for farmers with many farms and occasional wording that can mislead.
5. **The integration between the app and the AI modules** is well covered by automated tests, including failures, timeouts and invalid input. The frontend display of leaf-test and soil-test results lacks test evidence.

**Limitations of this testing**

- Module 2's evaluation uses synthetic data, and Module 1's raw evaluation data is not available.
- No real-world ground truth exists for any module.
- Integration tests use mocked AI services. Live end-to-end runs are covered only by the real-use statistics and the Health Buddy logs.
- The backend tests ran on SQLite instead of PostgreSQL.
- Health Buddy evidence comes from real runs, not from a planned test set, so it cannot cover every situation.
- Five manual photos are examples, not a measurement.

**Recommended next steps:** obtain the Module 1 test data and per-photo results from the AI team · collect real farm samples with lab soil tests and confirmed diagnoses · add winter data and an "extreme day" check for the LSTM · fix the drought dead-code bug · add automated agent tests with fixed tool data (including Groq and weather failures) · add frontend tests for the result screens.

---

## 13. Appendix: how to reproduce

All scripts are in `AI_Testing_Results/scripts/`. None of them change a model or the database.

| What | Command (run from the folder shown) |
|---|---|
| Module 2 re-evaluation | `ai/Stress_Module`: `.venv/Scripts/python <scripts>/m2_eval.py <data>/module2_farmer.csv models out.json` (data from the AI team repository) |
| Module 2 generalisation, ablation | AI team repository `Stress_Module`: `python scripts/verify_generalization.py`, `python scripts/feature_ablation.py` |
| Module 3 re-evaluation | `ai/Weather_Module/Weather_Module`: `.venv/Scripts/python <scripts>/m3_eval.py . out.json` (needs internet for the Open-Meteo archive) |
| Module 2 / 3 service tests | `.venv/Scripts/python -m pytest tests -v` in each module folder |
| Backend tests | `backend`: `bash <scripts>/run_backend_tests.sh` (runs `python manage.py test` with `scripts/sqlite_test_settings.py`: local SQLite database and local file storage, so nothing shared is touched; CI uses PostgreSQL) |
| Health Buddy statistics | `python <scripts>/hb_analyze.py backend/logs/health_buddy out.json` |
| Figures | `python <scripts>/make_figures.py <data folder> <figures folder>` |
