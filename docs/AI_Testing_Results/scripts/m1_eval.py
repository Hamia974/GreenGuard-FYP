"""Module 1: precision, recall, F1 and confusion matrices from the AI team's per-photo results.
Reads test_results/t035_crop_suppressed.csv (current live settings: crop sent, threshold 0.35, two wheat classes switched off; the file named DEPLOYED predates the switch-off) and model/config.json
from the gg-module1 repository. Scores the first item of `top3` (the model's best class within the chosen crop),
so uncertain answers are scored too. Photos whose true class the service never reports (the two suppressed wheat
classes) are counted separately.
Usage: python m1_eval.py <gg-module1 repo> <out_json> <figures_dir>"""
import csv, json, sys, os, collections
REPO, OUT, FIG = sys.argv[1], sys.argv[2], sys.argv[3]
rows = list(csv.DictReader(open(os.path.join(REPO, "test_results", "t035_crop_suppressed.csv"), encoding="utf-8")))
cfg = json.load(open(os.path.join(REPO, "model", "config.json")))
labels = json.load(open(os.path.join(REPO, "model", "labels.json")))
sup = set(cfg["suppressed_classes"])
excluded = [r for r in rows if r["true_class"] in sup]
R = [r for r in rows if r["true_class"] not in sup]
first = lambda r: r["top3"].split()[0]
top = lambda r, k: r["true_class"] in r["top3"].split()[:k]
pct = lambda a, b: round(100 * a / b, 1) if b else None

res = {"source": "gg-module1 test_results/t035_crop_suppressed.csv (AI team, 26 Sept 2026)",
       "settings": {k: cfg[k] for k in ("crop_filtered_threshold", "confidence_threshold", "crop_mismatch_threshold", "suppressed_classes")},
       "photos_in_file": len(rows), "photos_scored": len(R), "photos_excluded_suppressed_class": len(excluded),
       "excluded_note": "True class is wheat black point or Fusarium foot rot; the service never reports these, so they cannot be right."}
res["overall"] = {"top1": pct(sum(first(r) == r["true_class"] for r in R), len(R)), "top2": pct(sum(top(r, 2) for r in R), len(R)),
                  "top3": pct(sum(top(r, 3) for r in R), len(R)),
                  "uncertain": pct(sum(r["status"] == "uncertain" for r in R), len(R))}
unc = [r for r in R if r["status"] == "uncertain"]; ok = [r for r in R if r["status"] == "ok"]
res["display"] = {"first_answer_only_when_ok": pct(sum(r["pred_class"] == r["true_class"] for r in ok), len(R)),
                  "top3_only_when_ok": pct(sum(top(r, 3) for r in ok), len(R)), "top3_always": res["overall"]["top3"],
                  "top3_right_among_uncertain": pct(sum(top(r, 3) for r in unc), len(unc)),
                  "first_answer_right_when_ok": pct(sum(r["pred_class"] == r["true_class"] for r in ok), len(ok))}
mis = [r for r in rows if r["detected_crop"] and r["detected_crop"] != r["true_crop"]]
res["model_crop_guess_wrong"] = pct(len(mis), len(rows))

crops = sorted({r["true_crop"] for r in R}, key=lambda c: -len([x for x in R if x["true_crop"] == c]))
res["per_crop"] = {}; res["confusion"] = {}
for c in crops:
    rs = [r for r in R if r["true_crop"] == c]
    reportable = [l for l in labels if l.startswith(c + "_") and l not in sup]
    res["per_crop"][c] = {"photos": len(rs), "classes": len(reportable), "top1": pct(sum(first(r) == r["true_class"] for r in rs), len(rs)),
                          "top3": pct(sum(top(r, 3) for r in rs), len(rs)), "top3_by_chance": pct(min(3, len(reportable)), len(reportable)),
                          "uncertain": sum(r["status"] == "uncertain" for r in rs)}
    true_cls = [l for l in reportable if any(r["true_class"] == l for r in rs)]
    cm = [[sum(1 for r in rs if r["true_class"] == t and first(r) == p) for p in reportable] for t in true_cls]
    res["confusion"][c] = {"rows_actual": true_cls, "cols_predicted": reportable, "matrix": cm}

classes = sorted({r["true_class"] for r in R})
pc = {}
for k in classes:
    tp = sum(1 for r in R if r["true_class"] == k and first(r) == k)
    fp = sum(1 for r in R if r["true_class"] != k and first(r) == k)
    fn = sum(1 for r in R if r["true_class"] == k and first(r) != k)
    p = tp / (tp + fp) if tp + fp else 0.0; rc = tp / (tp + fn) if tp + fn else 0.0
    pc[k] = {"support": tp + fn, "precision": round(p, 3), "recall": round(rc, 3), "f1": round(2 * p * rc / (p + rc), 3) if p + rc else 0.0}
n = sum(v["support"] for v in pc.values())
res["per_class"] = pc
res["macro"] = {m: round(sum(v[m] for v in pc.values()) / len(pc), 3) for m in ("precision", "recall", "f1")}
res["weighted"] = {m: round(sum(v[m] * v["support"] for v in pc.values()) / n, 3) for m in ("precision", "recall", "f1")}
res["note_healthy"] = "The test set has no healthy leaves, so false alarms on healthy plants are not measured here. Predictions of a healthy class on a diseased photo count as errors."
pred_healthy = sum(1 for r in R if first(r).endswith("_healthy"))
res["diseased_photos_called_healthy"] = {"count": pred_healthy, "percent": pct(pred_healthy, len(R))}
pairs = collections.Counter((r["true_class"], first(r)) for r in R if first(r) != r["true_class"])
res["top_confusions"] = [{"actual": a, "predicted": b, "photos": v} for (a, b), v in pairs.most_common(10)]
json.dump(res, open(OUT, "w", encoding="utf-8"), indent=1)
print(json.dumps({k: res[k] for k in ("photos_scored", "overall", "display", "macro", "weighted", "diseased_photos_called_healthy", "model_crop_guess_wrong")}, indent=1))
print({c: (v["top1"], v["top3"]) for c, v in res["per_crop"].items()})

# ---- figures (same style as make_figures.py) ----
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
TXT, TXT2, GRID, S1 = "#191919", "#666666", "#e6e6e6", "#257de0"
SEQ = LinearSegmentedColormap.from_list("blue", ["#f4f8fe", "#cce3fd", "#84b9f3", "#338ced", "#1b64be", "#0e3d7e"])
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 9, "text.color": TXT, "axes.labelcolor": TXT, "axes.edgecolor": "#bdbdbd",
    "xtick.color": TXT2, "ytick.color": TXT2, "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 150,
    "savefig.bbox": "tight", "axes.titleweight": "bold", "axes.titlesize": 10.5})
short = lambda l: l.split("_", 1)[1].replace("_", " ")
def save(fig, name, src):
    fig.text(0.01, -0.01, "Source: " + src, fontsize=8, color=TXT2, ha="left", va="top")
    fig.savefig(os.path.join(FIG, name), facecolor="white"); plt.close(fig); print("wrote", name)
fig, axes = plt.subplots(2, 4, figsize=(17, 9.2), gridspec_kw={"width_ratios": [1.6, 1.4, 1, 1]})
order = ["tomato", "wheat", "maize", "cotton", "sugarcane", "rice", "potato"]
for ax, c in zip(axes.flat, order):
    d = res["confusion"][c]; cm = d["matrix"]; vmax = max(max(r) for r in cm) or 1
    ax.imshow(cm, cmap=SEQ, vmin=0, vmax=vmax, aspect="auto")
    for i, row in enumerate(cm):
        for j, v in enumerate(row):
            if v: ax.text(j, i, str(v), ha="center", va="center", fontsize=8, color="white" if v > vmax * 0.55 else TXT)
    ax.set_xticks(range(len(d["cols_predicted"])), [short(l) for l in d["cols_predicted"]], rotation=40, ha="right", fontsize=7.5)
    ax.set_yticks(range(len(d["rows_actual"])), [short(l) for l in d["rows_actual"]], fontsize=7.5)
    pcd = res["per_crop"][c]
    ax.set_title(f"{c.capitalize()}: {pcd['photos']} photos, top-1 {pcd['top1']:.0f}%")
    for s in ax.spines.values(): s.set_visible(False)
axes.flat[-1].axis("off")
axes.flat[-1].text(0, 0.6, "Rows: actual disease\nColumns: model's first answer\n(within the crop the farmer chose)\n\nNo healthy leaves in the test set,\nso the healthy row is absent.", fontsize=9.5, color=TXT2, va="center")
fig.suptitle(f"Module 1: confusion matrices on {len(R)} web photos, crop supplied (deployed settings)", fontsize=13, fontweight="bold")
fig.tight_layout(); save(fig, "m1_confusion_matrices.png", "gg-module1 test_results/t035_crop_suppressed.csv (AI team); scored by scripts/m1_eval.py")

items = sorted(pc.items(), key=lambda kv: kv[1]["f1"])
fig, ax = plt.subplots(figsize=(9, 9.5))
ax.barh(range(len(items)), [v["f1"] for _, v in items], color=S1, height=0.7)
for i, (k, v) in enumerate(items): ax.text(v["f1"] + 0.01, i, f"{v['f1']:.2f}  (n={v['support']})", va="center", fontsize=7.5, color=TXT)
ax.set_yticks(range(len(items)), [k.replace("_", " ") for k, _ in items], fontsize=7.5)
ax.axvline(res["macro"]["f1"], color=TXT2, ls="--", lw=1); ax.text(res["macro"]["f1"] + 0.01, len(items) - 0.4, f"macro F1 {res['macro']['f1']:.2f}", fontsize=8, color=TXT2)
ax.set_xlim(0, 1.12); ax.set_xlabel("F1 score of the first answer (0–1)"); ax.grid(axis="x", color=GRID); ax.set_axisbelow(True)
ax.set_title(f"Module 1: F1 per disease class on {len(R)} web photos")
save(fig, "m1_per_class_f1.png", "gg-module1 test_results/t035_crop_suppressed.csv (AI team); scored by scripts/m1_eval.py")
