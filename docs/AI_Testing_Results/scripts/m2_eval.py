"""Module 2A evaluation of the SHIPPED models (no retraining).

Rebuilds the exact held-out split from training/module2a_nutrient_risk.ipynb
(StratifiedGroupKFold(5, shuffle=True, random_state=42), first fold, grouped by
input signature) and scores the served joblib models on it.
Usage: python m2_eval.py <data_csv> <models_dir> <out_json>
"""
import json, sys
from pathlib import Path
import joblib, numpy as np, pandas as pd
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.metrics import (accuracy_score, precision_recall_fscore_support, confusion_matrix)

data_csv, models_dir, out = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
schema = json.loads((models_dir / "module2a_schema.json").read_text(encoding="utf-8"))
card = json.loads((models_dir / "module2a_model_card.json").read_text(encoding="utf-8"))
FEATURES = schema["feature_columns_in_order"]; CAT = schema["categorical_features"]
TARGETS = schema["risk_targets"]; LEVEL = schema["level_map"]; INV = {v: k for k, v in LEVEL.items()}
NAMES = [INV[i] for i in range(3)]

df = pd.read_csv(data_csv)
enc = joblib.load(models_dir / "module2a_ordinal_encoder.joblib")
X = df[FEATURES].copy(); X[CAT] = enc.transform(df[CAT])
groups = df[schema["split_group_columns"]].astype(str).agg("|".join, axis=1).to_numpy()

res = {"dataset": {"rows": int(len(df)), "columns": int(df.shape[1]),
        "rows_per_crop": df["crop"].value_counts().sort_index().to_dict(),
        "distinct_input_signatures": int(len(np.unique(groups))),
        "class_balance_pct": {t: (df[t].value_counts(normalize=True).reindex(NAMES) * 100).round(1).to_dict() for t in TARGETS},
        "n_features": len(FEATURES), "features": FEATURES},
       "targets": {}}
for t in TARGETS:
    y = df[t].map(LEVEL)
    tr, te = next(StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42).split(X, y, groups=groups))
    assert not (set(groups[tr]) & set(groups[te]))
    model = joblib.load(models_dir / f"module2a_{t}.joblib")
    proba = model.predict_proba(X.iloc[te]); pred = proba.argmax(1); yt = y.iloc[te].to_numpy()
    p, r, f, s = precision_recall_fscore_support(yt, pred, labels=[0, 1, 2], zero_division=0)
    mp, mr, mf, _ = precision_recall_fscore_support(yt, pred, average="macro", zero_division=0)
    wp, wr, wf, _ = precision_recall_fscore_support(yt, pred, average="weighted", zero_division=0)
    acc = accuracy_score(yt, pred)
    conf = proba.max(1); correct = pred == yt
    buckets = []
    for lo, hi, lab in [(0, .5, "0-50%"), (.5, .7, "50-70%"), (.7, .9, "70-90%"), (.9, 1.0001, "90-100%")]:
        m = (conf >= lo) & (conf < hi)
        buckets.append({"bucket": lab, "n": int(m.sum()), "accuracy": float(correct[m].mean()) if m.sum() else None})
    # a few real error examples, worst kind first: true high predicted low
    test_rows = df.iloc[te].reset_index(drop=True)
    errs = []
    for true_l, pred_l in [(2, 0), (0, 2), (2, 1), (1, 0)]:
        idx = np.where((yt == true_l) & (pred == pred_l))[0][:2]
        for i in idx:
            row = test_rows.iloc[i]
            syms = [c.replace("symptom_", "") for c in FEATURES if c.startswith("symptom_") and row[c] == 1]
            errs.append({"record_id": row.get("record_id"), "crop": row["crop"], "growth_stage": row["growth_stage"],
                         "soil_type": row["soil_type"], "fertilizer": row["last_fertilizer_type"],
                         "days_since_fertilizer": row["days_since_fertilizer"], "irrigation": f'{row["irrigation_source"]}/{row["irrigation_adequacy"]}',
                         "symptoms": syms, "actual": INV[true_l], "predicted": INV[pred_l], "confidence": round(float(conf[i]), 2)})
    oks = []
    for lvl in [2, 0]:
        idx = np.where((yt == lvl) & (pred == lvl) & (conf > .6))[0][:1]
        for i in idx:
            row = test_rows.iloc[i]
            syms = [c.replace("symptom_", "") for c in FEATURES if c.startswith("symptom_") and row[c] == 1]
            oks.append({"record_id": row.get("record_id"), "crop": row["crop"], "growth_stage": row["growth_stage"], "soil_type": row["soil_type"],
                        "fertilizer": row["last_fertilizer_type"], "days_since_fertilizer": row["days_since_fertilizer"],
                        "irrigation": f'{row["irrigation_source"]}/{row["irrigation_adequacy"]}', "symptoms": syms,
                        "actual": INV[lvl], "predicted": INV[lvl], "confidence": round(float(conf[i]), 2)})
    cm = confusion_matrix(yt, pred, labels=[0, 1, 2])
    tc = card["test_metrics"][t]
    res["targets"][t] = {
        "train_rows": int(len(tr)), "test_rows": int(len(te)),
        "accuracy": acc, "macro": {"precision": mp, "recall": mr, "f1": mf}, "weighted": {"precision": wp, "recall": wr, "f1": wf},
        "per_class": {NAMES[i]: {"precision": float(p[i]), "recall": float(r[i]), "f1": float(f[i]), "support": int(s[i])} for i in range(3)},
        "confusion_matrix": cm.tolist(), "labels": NAMES, "calibration_buckets": buckets,
        "model_card_accuracy": tc["accuracy"], "model_card_macro_f1": tc["macro_f1"],
        "matches_model_card": bool(abs(acc - tc["accuracy"]) < 1e-9 and abs(mf - tc["macro_f1"]) < 1e-9),
        "error_examples": errs, "correct_examples": oks}
    print(f"{t:16s} acc={acc:.4f} macroF1={mf:.4f} weightedF1={wf:.4f} card_acc={tc['accuracy']:.4f} card_f1={tc['macro_f1']:.4f} match={res['targets'][t]['matches_model_card']} test={len(te)}")
out.write_text(json.dumps(res, indent=1, default=str), encoding="utf-8")
