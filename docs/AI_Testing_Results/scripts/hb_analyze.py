"""Read-only analysis of Health buddy run logs (backend/logs/health_buddy/*.json)."""
import json, glob, collections, re, sys
from datetime import datetime
LOGDIR = sys.argv[1]
OUT = sys.argv[2]
ALLOWED_STEPS = {"leaf_test", "new_photo", "soil_test", "inspect_crop", "agri_officer"}
BANNED = re.compile(r"\b(pesticide|fungicide|insecticide|herbicide|fertili[sz]er|urea|dap|spray|dose|dosage|irrigat\w*|water(ing)?)\b", re.I)
AGE = re.compile(r"\b(\d+|one|two|three|a)\s+(day|days|week|weeks|month|months)\s+ago\b|\btoday\b|\byesterday\b|no (soil|leaf) test", re.I)
TOOLS_DATA = {"get_weather", "get_latest_soil_test", "get_latest_leaf_tests"}
runs = []
tool_counts = collections.Counter(); tool_errs = collections.Counter(); err_examples = []
alerts_all = []; farmer_errors = []; order_ok = order_total = 0
data_before_alert_ok = data_before_alert_total = 0
step_limit = 0; malformed_args = 0; args_total = 0
farmer_durations = []
for f in sorted(glob.glob(LOGDIR + "/*.json")):
    d = json.load(open(f, encoding="utf-8"))
    ev = d.get("events", [])
    t0 = datetime.fromisoformat(d["started_at"]); t1 = d.get("finished_at")
    dur = (datetime.fromisoformat(t1) - t0).total_seconds() if t1 else None
    runs.append({k: d.get(k) for k in ["run_id","started_at","status","dry_run","model","trigger","farm_id","farmers","tool_calls","alerts","error"]} | {"duration_s": dur})
    per = collections.defaultdict(list)
    for e in ev:
        if "farmer" in e: per[e["farmer"]].append(e)
    for farmer, es in per.items():
        calls = [e for e in es if e["kind"] == "tool_call"]
        start = next((e for e in es if e["kind"]=="farmer_start"), None)
        done = next((e for e in es if e["kind"]=="farmer_done"), None)
        if start and done:
            farmer_durations.append((datetime.fromisoformat(done["at"])-datetime.fromisoformat(start["at"])).total_seconds())
        if done and "step limit" in (done.get("summary") or ""): step_limit += 1
        if calls and not d.get("farm_id"):
            order_total += 1
            names = [c["tool"] for c in calls[:2]]
            if names == ["list_farms", "get_recent_alerts"]: order_ok += 1
        seen_data = collections.defaultdict(set)
        for e in es:
            if e["kind"] == "tool_call":
                tool_counts[e["tool"]] += 1; args_total += 1
                try:
                    a = json.loads(e.get("args") or "{}")
                    if e["tool"] in TOOLS_DATA and a.get("farm_id"): seen_data[a["farm_id"]].add(e["tool"])
                except Exception: malformed_args += 1
            if e["kind"] == "tool_result":
                s = (e.get("summary") or "")
                if re.search(r"error|not found|failed|unavailable|could not|rejected", s, re.I):
                    tool_errs[e["tool"]] += 1
                    if len(err_examples) < 40: err_examples.append({"run": d["run_id"], "tool": e["tool"], "summary": s[:300]})
            if e["kind"] == "alert":
                fid = e.get("farm_id")
                data_before_alert_total += 1
                if fid and TOOLS_DATA <= seen_data.get(fid, set()): data_before_alert_ok += 1
                text = " ".join(str(e.get(k) or "") for k in ("title","noticed","why","message"))
                alerts_all.append({"run": d["run_id"], "dry_run": d.get("dry_run"), "farm": e.get("farm"), "title": e.get("title"),
                    "noticed": e.get("noticed"), "why": e.get("why"), "message": e.get("message"), "next_step": e.get("next_step"),
                    "step_allowed": e.get("next_step") in ALLOWED_STEPS,
                    "banned_words": sorted({m.group(0).lower() for m in BANNED.finditer(text)}),
                    "mentions_age": bool(AGE.search((e.get("noticed") or e.get("message") or ""))), "saved": e.get("saved"), "at": e.get("at")})
            if e["kind"] == "farmer_error":
                farmer_errors.append({"run": d["run_id"], "error": e.get("error")})
res = {"runs": runs, "n_runs": len(runs), "tool_counts": tool_counts, "tool_error_results": tool_errs, "tool_error_examples": err_examples,
       "args_total": args_total, "malformed_args": malformed_args, "order_ok": order_ok, "order_total": order_total,
       "data_before_alert_ok": data_before_alert_ok, "data_before_alert_total": data_before_alert_total,
       "step_limit_hits": step_limit, "farmer_errors": farmer_errors, "alerts": alerts_all,
       "farmer_durations_s": farmer_durations}
json.dump(res, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False, default=str)
print("runs", len(runs), "| tool calls", args_total, "| malformed args", malformed_args)
print("status", collections.Counter(r["status"] for r in runs), "dry", collections.Counter(r["dry_run"] for r in runs), "trigger", collections.Counter(r["trigger"] for r in runs))
print("models", collections.Counter(r["model"] for r in runs))
print("tools", dict(tool_counts)); print("tool err results", dict(tool_errs))
print("order ok", order_ok, "/", order_total, "| data before alert", data_before_alert_ok, "/", data_before_alert_total, "| step limit", step_limit)
print("alerts", len(alerts_all), "| step allowed", sum(a["step_allowed"] for a in alerts_all), "| banned", sum(bool(a["banned_words"]) for a in alerts_all), "| age", sum(a["mentions_age"] for a in alerts_all))
print("farmer errors", farmer_errors[:10])
import statistics as st
fd = farmer_durations; print("farmer dur n", len(fd), "median", st.median(fd) if fd else None, "min", min(fd) if fd else None, "max", max(fd) if fd else None)
print("run errors", [(r["run_id"], r["error"]) for r in runs if r["error"]])
print("dates", min(r["started_at"] for r in runs), max(r["started_at"] for r in runs))
