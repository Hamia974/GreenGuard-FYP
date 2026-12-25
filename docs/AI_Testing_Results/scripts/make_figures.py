"""Draws the report figures from the evaluation JSON files (static PNG, light surface).
Usage: python make_figures.py <eval_dir> <out_dir>"""
import json, sys, os, statistics as st
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
EV, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
S1, S2, S3 = "#257de0", "#f47230", "#00b894"           # validated categorical slots 1-3
TXT, TXT2, GRID = "#191919", "#666666", "#e6e6e6"
SEQ = LinearSegmentedColormap.from_list("blue", ["#f4f8fe", "#cce3fd", "#84b9f3", "#338ced", "#1b64be", "#0e3d7e"])
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 10, "text.color": TXT, "axes.labelcolor": TXT,
    "axes.edgecolor": "#bdbdbd", "xtick.color": TXT2, "ytick.color": TXT2, "axes.spines.top": False,
    "axes.spines.right": False, "axes.grid": True, "grid.color": GRID, "grid.linewidth": 0.8, "axes.axisbelow": True,
    "figure.dpi": 150, "savefig.bbox": "tight", "axes.titleweight": "bold", "axes.titlesize": 11})
def save(fig, name, src):
    fig.text(0.01, -0.02, "Source: " + src, fontsize=8, color=TXT2, ha="left", va="top")
    fig.savefig(os.path.join(OUT, name), facecolor="white"); plt.close(fig); print("wrote", name)
def heat(ax, cm, labels, title, xlab="Predicted", ylab="Actual"):
    tot = sum(map(sum, cm)); vmax = max(max(r) for r in cm)
    ax.imshow(cm, cmap=SEQ, vmin=0, vmax=vmax); ax.grid(False)
    for i, row in enumerate(cm):
        rs = sum(row)
        for j, v in enumerate(row):
            pct = f"\n{100*v/rs:.0f}% of row" if rs else ""
            ax.text(j, i, f"{v:,}{pct}", ha="center", va="center", fontsize=8.5, color="white" if v > vmax * 0.55 else TXT)
    ax.set_xticks(range(len(labels)), labels); ax.set_yticks(range(len(labels)), labels)
    ax.set_xlabel(xlab); ax.set_ylabel(ylab); ax.set_title(title)
    for s in ax.spines.values(): s.set_visible(False)

# ---------------- Module 2 ----------------
m2 = json.load(open(os.path.join(EV, "m2_results.json"), encoding="utf-8"))
T = ["nitrogen_risk", "phosphorus_risk", "potassium_risk", "magnesium_risk", "zinc_risk", "boron_risk"]
N = [t.replace("_risk", "").capitalize() for t in T]
fig, axes = plt.subplots(2, 3, figsize=(14, 9))
for ax, t, n in zip(axes.flat, T, N):
    r = m2["targets"][t]; heat(ax, r["confusion_matrix"], r["labels"], f"{n} (test rows: {r['test_rows']:,})")
fig.suptitle("Module 2A: confusion matrices on the held-out test set (shipped XGBoost models)", fontsize=13, fontweight="bold")
fig.tight_layout(); save(fig, "m2_confusion_matrices.png", "shipped models scored on the notebook's grouped 80/20 split (scripts/m2_eval.py)")

fig, ax = plt.subplots(figsize=(10, 4.6)); w = 0.26; xs = range(len(T))
vals = [[m2["targets"][t]["accuracy"] for t in T], [m2["targets"][t]["macro"]["f1"] for t in T], [m2["targets"][t]["weighted"]["f1"] for t in T]]
for k, (v, c, lab) in enumerate(zip(vals, [S1, S2, S3], ["Accuracy", "Macro F1", "Weighted F1"])):
    bars = ax.bar([x + (k - 1) * w for x in xs], v, w - 0.03, color=c, label=lab)
ax.axhline(1/3, color=TXT2, lw=1, ls="--", label="Random guess (3 levels) ≈ 0.33")
for x, v in zip(xs, vals[1]): ax.text(x, v + 0.012, f"{v:.3f}", ha="center", fontsize=8, color=TXT)
ax.set_xticks(list(xs), N); ax.set_ylim(0, 0.85); ax.set_ylabel("Score (0–1)"); ax.legend(frameon=False, ncol=4, loc="upper left", fontsize=8.5)
ax.set_title("Module 2A: test-set scores per nutrient (labels above bars = macro F1)")
save(fig, "m2_per_nutrient_metrics.png", "scripts/m2_eval.py; numbers equal models/module2a_model_card.json")

import csv
rows = list(csv.DictReader(open(os.path.join(EV, "model_comparison.csv"), encoding="utf-8")))
fig, ax = plt.subplots(figsize=(10, 4.6))
for k, (key, c, lab) in enumerate([("rf_f1", S1, "Random Forest (baseline)"), ("xgb_f1", S2, "XGBoost (served)"), ("hgb_f1", S3, "HistGradientBoosting")]):
    ax.bar([x + (k - 1) * w for x in xs], [float(r[key]) for r in rows], w - 0.03, color=c, label=lab)
ax.set_xticks(list(xs), N); ax.set_ylim(0.45, 0.70); ax.set_ylabel("Macro F1 (test set)"); ax.legend(frameon=False, ncol=3, loc="upper left")
ax.set_title("Module 2A: model comparison on the same split (y-axis starts at 0.45)")
save(fig, "m2_model_comparison.png", "Stress_Module/models/model_comparison.csv (AI team)")

fig, axes = plt.subplots(2, 3, figsize=(13, 7), sharey=True)
for ax, t, n in zip(axes.flat, T, N):
    b = [x for x in m2["targets"][t]["calibration_buckets"] if x["n"]]
    ax.bar([x["bucket"] for x in b], [x["accuracy"] for x in b], 0.6, color=S1)
    for i, x in enumerate(b): ax.text(i, x["accuracy"] + 0.02, f"{x['accuracy']:.2f}\n(n={x['n']:,})", ha="center", fontsize=7.5)
    ax.set_title(n); ax.set_ylim(0, 1.15); ax.set_xlabel("Model confidence")
for ax in axes[:, 0]: ax.set_ylabel("Share correct")
fig.suptitle("Module 2A: accuracy rises with confidence (calibration check)", fontsize=12, fontweight="bold"); fig.tight_layout()
save(fig, "m2_confidence_vs_accuracy.png", "scripts/m2_eval.py")

fig, ax = plt.subplots(figsize=(10, 4.2)); bal = m2["dataset"]["class_balance_pct"]
for k, (lvl, c) in enumerate(zip(["low", "medium", "high"], [S1, S2, S3])):
    ax.bar([x + (k - 1) * w for x in xs], [bal[t][lvl] for t in T], w - 0.03, color=c, label=lvl)
ax.set_xticks(list(xs), N); ax.set_ylabel("% of 37,500 rows"); ax.legend(frameon=False, ncol=3, title=None, loc="upper left"); ax.set_ylim(0, 65)
ax.set_title("Module 2A dataset: share of each risk level per nutrient")
save(fig, "m2_class_balance.png", "Stress_Module/data/module2_farmer.csv (synthetic, rule-derived)")

# ---------------- Module 3 ----------------
m3 = json.load(open(os.path.join(EV, "m3_results.json"), encoding="utf-8"))
F = ["Temperature (°C)", "Humidity (%)", "Rainfall (mm)"]
fig, axes = plt.subplots(1, 3, figsize=(13, 4.2))
for i, ax in enumerate(axes):
    v = [m3["lstm"]["mae"][i], m3["persistence_baseline"]["mae"][i], m3["climatology_baseline"]["mae"][i]]
    ax.bar(["LSTM", "Persistence\n(tomorrow = today)", "Climatology\n(average)"], v, 0.55, color=[S1, S2, S3])
    for j, x in enumerate(v): ax.text(j, x * 1.02 + 0.02, f"{x:.2f}", ha="center", fontsize=9)
    ax.set_title(F[i]); ax.set_ylabel("MAE (lower is better)")
fig.suptitle(f"Module 3 LSTM: next-day forecast error on {m3['test_windows']:,} held-out days", fontsize=12, fontweight="bold"); fig.tight_layout()
save(fig, "m3_forecast_mae_vs_baselines.png", "shipped weather_lstm.pt re-scored on its original held-out window (scripts/m3_eval.py)")

recs = [r for r in m3["records"] if r["location"] == "Lahore"]
d = [r["target_date"] for r in recs]
fig, axes = plt.subplots(3, 1, figsize=(12, 8.5), sharex=True)
for i, ax in enumerate(axes):
    ax.plot(range(len(d)), [r["actual"][i] for r in recs], color=S1, lw=2, label="Actual (Open-Meteo archive)")
    ax.plot(range(len(d)), [r["pred"][i] for r in recs], color=S2, lw=2, label="LSTM forecast")
    ax.set_ylabel(F[i])
    if i == 0: ax.legend(frameon=False, ncol=2, loc="upper right")
step = max(1, len(d) // 8); axes[-1].set_xticks(range(0, len(d), step), [d[k] for k in range(0, len(d), step)], rotation=0, fontsize=8)
fig.suptitle(f"Module 3 LSTM: forecast vs actual, Lahore held-out period ({d[0]} to {d[-1]})", fontsize=12, fontweight="bold"); fig.tight_layout()
save(fig, "m3_forecast_vs_actual_lahore.png", "scripts/m3_eval.py")

fig, axes = plt.subplots(1, 3, figsize=(15, 4.8))
for ax, k, n in zip(axes, ["fungal_disease_risk", "heat_stress_risk", "drought_risk"], ["Fungal disease", "Heat stress", "Drought"]):
    ra = m3["risk_agreement"][k]; heat(ax, ra["rows_actual_cols_predicted"], ra["labels"], f"{n}: {100*ra['agreement']:.1f}% agree",
                                       xlab="From forecast", ylab="From actual next day")
fig.suptitle("Module 3: tomorrow's risk from the LSTM forecast vs risk from the actual next-day weather (same rules)", fontsize=12, fontweight="bold")
fig.tight_layout(); save(fig, "m3_forecast_risk_agreement.png", "scripts/m3_eval.py (daily means from the archive; not the live hourly reading)")

errs = [r["pred"][0] - r["actual"][0] for r in m3["records"]]
fig, ax = plt.subplots(figsize=(9, 4)); ax.hist(errs, bins=40, color=S1, edgecolor="white", linewidth=0.6)
ax.axvline(0, color=TXT2, lw=1); ax.set_xlabel("Forecast − actual temperature (°C)"); ax.set_ylabel("Number of days")
ax.set_title(f"Module 3 LSTM: temperature error spread (median {st.median(errs):+.2f} °C)")
save(fig, "m3_temperature_error_histogram.png", "scripts/m3_eval.py")

# ---------------- Module 1 (AI team's reported numbers) ----------------
crops = ["Maize", "Cotton", "Sugarcane", "Tomato", "Wheat", "Rice", "Potato"]
top3 = [96, 93, 92, 80, 63, 62, 100]; chance = [75, 75, 60, 33, 43, 50, 100]
fig, ax = plt.subplots(figsize=(10, 4.4)); x = range(len(crops))
ax.bar([i - 0.2 for i in x], top3, 0.38, color=S1, label="Top-3 accuracy (model)")
ax.bar([i + 0.2 for i in x], chance, 0.38, color=S2, label="By chance alone")
for i, v in enumerate(top3): ax.text(i - 0.2, v + 1.5, f"{v}%", ha="center", fontsize=8)
ax.set_xticks(list(x), crops); ax.set_ylim(0, 125); ax.set_ylabel("% of photos"); ax.legend(frameon=False, ncol=2, loc="upper left")
ax.set_title("Module 1: top-3 accuracy per crop vs chance (508 web photos, crop supplied)")
save(fig, "m1_top3_by_crop.png", "ai/API_CONTRACT.md (AI team's evaluation; raw per-photo data not in this repository)")
fig, ax = plt.subplots(figsize=(8, 3.4))
lab = ["Prediction only, when status = ok", "Top-3, only when status = ok", "Top-3, always"]; v = [64, 77, 84]
ax.barh(lab[::-1], v[::-1], 0.5, color=S1); ax.set_xlim(0, 100); ax.set_xlabel("% of photos where the farmer sees the right disease")
for i, x in enumerate(v[::-1]): ax.text(x + 1, i, f"{x}%", va="center", fontsize=9)
ax.set_title("Module 1: effect of how the result is displayed (508 photos)")
save(fig, "m1_display_strategy.png", "ai/API_CONTRACT.md (AI team's evaluation)")

# ---------------- Health buddy ----------------
hb = json.load(open(os.path.join(EV, "hb_stats.json"), encoding="utf-8"))
tc = hb["tool_counts"]; order = ["list_farms", "get_recent_alerts", "get_weather", "get_latest_soil_test", "get_latest_leaf_tests", "send_alert"]
fig, ax = plt.subplots(figsize=(9, 3.8)); ax.barh(order[::-1], [tc[t] for t in order[::-1]], 0.55, color=S1)
for i, t in enumerate(order[::-1]): ax.text(tc[t] + 0.6, i, str(tc[t]), va="center", fontsize=9)
ax.set_xlabel("Tool calls"); ax.set_title(f"Health buddy: tool calls chosen by the model ({hb['args_total']} calls, {hb['n_runs']} runs)")
save(fig, "hb_tool_usage.png", "backend/logs/health_buddy/*.json, 4–22 Dec 2026")
fd = hb["farmer_durations_s"]
fig, ax = plt.subplots(figsize=(9, 3.6)); ax.hist(fd, bins=15, color=S1, edgecolor="white", linewidth=0.6)
ax.axvline(st.median(fd), color=S2, lw=2); ax.text(st.median(fd) + 1, ax.get_ylim()[1] * 0.9, f"median {st.median(fd):.0f} s", color=TXT, fontsize=9)
ax.set_xlabel("Seconds to finish one farmer's check (includes Groq waits)"); ax.set_ylabel("Checks")
ax.set_title(f"Health buddy: time per farmer check (n = {len(fd)})")
save(fig, "hb_check_duration.png", "backend/logs/health_buddy/*.json")

# ---------------- Module 2 ablation (parsed from the re-run log) ----------------
import re
log = open(os.path.join(EV, "m2_feature_ablation.log"), encoding="utf-8").read()
blk = log.split("Change in CROSS-VALIDATED macro-F1")[1].split("Change in HELD-OUT")[0]
rows = {}
for line in blk.splitlines():
    m = re.match(r"^(.+?)\s+(-?\d\.\d{4})\s+(-?\d\.\d{4})\s+(-?\d\.\d{4})\s+(-?\d\.\d{4})\s+(-?\d\.\d{4})\s+(-?\d\.\d{4})\s*$", line)
    if m and not m.group(1).startswith("none (all"): rows[m.group(1).strip()] = [float(x) for x in m.groups()[1:]]
labels = {"crop": "Remove crop", "growth_stage": "Remove growth stage", "weather": "Remove 3 weather inputs",
          "irrigation_source": "Remove irrigation source", "none_visible": "Remove 'no symptoms visible'",
          "all unused (from section 1)": "Remove all 4 weakest inputs"}
order = ["crop", "growth_stage", "weather", "irrigation_source", "none_visible", "all unused (from section 1)"]
M = [rows[k] for k in order]
from matplotlib.colors import TwoSlopeNorm
DIV = LinearSegmentedColormap.from_list("div", ["#c43a3b", "#ec8a8b", "#efefef", "#84b9f3", "#1b64be"])
fig, ax = plt.subplots(figsize=(11, 4.6)); ax.grid(False)
ax.imshow(M, cmap=DIV, norm=TwoSlopeNorm(vmin=-0.09, vcenter=0, vmax=0.09), aspect="auto")
for i, r in enumerate(M):
    for j, v in enumerate(r):
        ax.text(j, i, f"{v:+.3f}", ha="center", va="center", fontsize=9, color="white" if abs(v) > 0.05 else TXT)
ax.set_xticks(range(6), N); ax.set_yticks(range(len(order)), [labels[k] for k in order])
for s in ax.spines.values(): s.set_visible(False)
ax.set_title("Module 2A ablation: change in cross-validated macro F1 after removing inputs\n(red = worse without it; |change| < 0.006 is noise)")
save(fig, "m2_ablation.png", "AI team's scripts/feature_ablation.py, re-run 25 Dec 2026")
