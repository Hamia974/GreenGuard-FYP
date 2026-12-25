"""Re-score the SHIPPED Module 3 LSTM (no retraining) on its original held-out windows.

Re-fetches the same Open-Meteo archive range train_lstm.py used (2024-08-25 .. 2026-08-25,
same 14 coordinates, same chronological 80/20 split per location), loads models/weather_lstm.pt
and models/scaler.json, and scores the LSTM, persistence and climatology baselines.
Also compares the forecast-based risk labels (assess_risk on the forecast day, exactly as
lstm_forecast.forecast_and_assess does) with the labels the same rules give for the ACTUAL next day.
Usage: python m3_eval.py <weather_module_dir> <out_json>
"""
import json, sys, time, os
import requests, torch
MOD = sys.argv[1]; OUT = sys.argv[2]
sys.path.insert(0, os.path.join(MOD, "api")); sys.path.insert(0, os.path.join(MOD, "training"))
import train_lstm as T                       # constants + split/window helpers (main() not run)
from lstm_model import WeatherLSTM, SEQUENCE_LENGTH
from weather_service import assess_risk, _consecutive_days, _is_fungal_conducive, _is_hot_day, _is_dry_day

NAMES = {(31.5204, 74.3587): "Lahore", (30.1575, 71.5249): "Multan", (31.4187, 73.0791): "Faisalabad",
         (30.8081, 73.4534): "Okara", (30.6682, 73.1114): "Sahiwal", (32.9425, 73.7257): "Jhelum",
         (31.1156, 74.4502): "Kasur", (31.7167, 73.9853): "Sheikhupura", (32.1877, 74.1945): "Gujranwala",
         (32.0836, 72.6711): "Sargodha", (29.3956, 71.6836): "Bahawalpur", (34.0151, 71.5249): "Peshawar",
         (33.6844, 73.0479): "Islamabad", (25.3960, 68.3578): "Hyderabad"}

def fetch(lat, lon):
    p = {"latitude": lat, "longitude": lon, "start_date": T.START_DATE, "end_date": T.END_DATE,
         "daily": "temperature_2m_mean,relative_humidity_2m_mean,precipitation_sum", "timezone": "auto"}
    for attempt in range(4):
        r = requests.get(T.ARCHIVE_URL, params=p, timeout=60)
        if r.status_code == 429: time.sleep(10 * (attempt + 1)); continue
        r.raise_for_status(); break
    d = r.json()["daily"]; out = []
    for day, t, h, rain in zip(d["time"], d["temperature_2m_mean"], d["relative_humidity_2m_mean"], d["precipitation_sum"]):
        if t is None or h is None: continue      # same rule as train_lstm.fetch_daily_series
        out.append((day, [t, h, rain or 0.0]))
    return out

scaler = json.load(open(os.path.join(MOD, "models", "scaler.json")))
model = WeatherLSTM(); model.load_state_dict(torch.load(os.path.join(MOD, "models", "weather_lstm.pt"), map_location="cpu")); model.eval()
mean = torch.tensor(scaler["mean"]); std = torch.tensor(scaler["std"])
records = []; n_train = 0
for (lat, lon) in T.TRAIN_COORDINATES:
    dated = fetch(lat, lon); series = [v for _, v in dated]; dates = [d for d, _ in dated]
    cut = int(len(series) * (1 - T.TEST_FRACTION))
    n_train += len(T.build_windows(series[:cut]))
    start = max(0, cut - SEQUENCE_LENGTH)
    test_series = series[start:]; test_dates = dates[start:]
    for i in range(len(test_series) - SEQUENCE_LENGTH):
        x = test_series[i:i + SEQUENCE_LENGTH]; y = test_series[i + SEQUENCE_LENGTH]
        records.append({"location": NAMES[(lat, lon)], "target_date": test_dates[i + SEQUENCE_LENGTH], "x": x, "actual": y})
    time.sleep(0.5)

X = torch.tensor([[T.normalize(day, scaler) for day in r["x"]] for r in records], dtype=torch.float32)
with torch.no_grad(): P = model(X) * std + mean
A = torch.tensor([r["actual"] for r in records]); PERS = torch.tensor([r["x"][-1] for r in records]); CLIM = mean.repeat(len(records), 1)
def scores(pred):
    diff = pred - A
    return {"mae": diff.abs().mean(0).tolist(), "rmse": diff.pow(2).mean(0).sqrt().tolist()}
res = {"test_windows": len(records), "train_windows": n_train, "features": ["temperature_c", "humidity_pct", "rainfall_mm"],
       "lstm": scores(P), "persistence_baseline": scores(PERS), "climatology_baseline": scores(CLIM),
       "lstm_raw_unclamped": True}

def to_day(v): return {"avg_temp": v[0], "avg_humidity": v[1], "rainfall": v[2]}
def risk_for(window_days, next_day):
    rolled = window_days[-(SEQUENCE_LENGTH - 1):] + [next_day]
    return assess_risk(temperature=round(next_day["avg_temp"], 1), humidity=round(next_day["avg_humidity"], 1),
                       rainfall_7d=round(sum(d["rainfall"] for d in rolled), 1),
                       consecutive_conducive_days=_consecutive_days(rolled, _is_fungal_conducive),
                       consecutive_heat_days=_consecutive_days(rolled, _is_hot_day),
                       consecutive_dry_days=_consecutive_days(rolled, _is_dry_day))
LV = ["Low", "Moderate", "High"]; KEYS = ["fungal_disease_risk", "heat_stress_risk", "drought_risk"]
cms = {k: [[0] * 3 for _ in range(3)] for k in KEYS}
for r, p in zip(records, P.tolist()):
    win = [to_day(d) for d in r["x"]]
    # the service clamps humidity to 0..100 and rainfall to >= 0 before assessing risk
    fd = {"avg_temp": p[0], "avg_humidity": min(100.0, max(0.0, p[1])), "rainfall": max(0.0, p[2])}
    pr = risk_for(win, fd); ar = risk_for(win, to_day(r["actual"]))
    r["pred"] = [fd["avg_temp"], fd["avg_humidity"], fd["rainfall"]]; r["persistence"] = r["x"][-1]
    r["pred_risk"] = {k: pr[k] for k in KEYS}; r["actual_risk"] = {k: ar[k] for k in KEYS}
    for k in KEYS: cms[k][LV.index(ar[k])][LV.index(pr[k])] += 1
res["risk_agreement"] = {k: {"labels": LV, "rows_actual_cols_predicted": cms[k],
                             "agreement": sum(cms[k][i][i] for i in range(3)) / len(records)} for k in KEYS}
for r in records: r.pop("x")
res["records"] = records
json.dump(res, open(OUT, "w", encoding="utf-8"), indent=1)
ref = json.load(open(os.path.join(MOD, "models", "eval_report.json")))
print("windows", len(records), "train", n_train, "| report", ref["test_windows"], ref["train_windows"])
for name in ["lstm", "persistence_baseline", "climatology_baseline"]:
    print(name, "MAE", [round(v, 3) for v in res[name]["mae"]], "report", [round(v, 3) for v in ref[name]["mae"]])
for k in KEYS: print(k, "agreement", round(res["risk_agreement"][k]["agreement"], 4), res["risk_agreement"][k]["rows_actual_cols_predicted"])
