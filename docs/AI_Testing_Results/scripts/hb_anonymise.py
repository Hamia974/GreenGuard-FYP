"""Writes anonymised Health buddy evidence: farmer and farm names -> labels, UUIDs and emails removed.
Usage: python hb_anonymise.py <logdir> <out_json>"""
import json, glob, re, sys
LOGDIR, OUT = sys.argv[1], sys.argv[2]
farmers, farms = {}, {}
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
def farmer(n): return farmers.setdefault(n, f"Farmer {len(farmers)+1}")
runs_raw = sorted((json.load(open(f, encoding="utf-8")) for f in glob.glob(LOGDIR + "/*.json")), key=lambda d: d["started_at"])
# collect farm names from list_farms summaries and alerts
for d in runs_raw:
    for e in d["events"]:
        if e["kind"] == "tool_result" and e["tool"] == "list_farms":
            m = re.match(r"\d+ farm\(s\): (.*)", e.get("summary") or "")
            if m:
                for name in [x.strip() for x in m.group(1).split(",")]:
                    if name and not name.startswith("and "): farms.setdefault(name, None)
        if e["kind"] == "alert" and e.get("farm"): farms.setdefault(e["farm"], None)
for i, name in enumerate(sorted(farms, key=len, reverse=True)): farms[name] = f"Farm {chr(65 + i % 26)}{'' if i < 26 else i // 26}"
HEXFRAG = re.compile(r"\b[0-9a-f]{6,}(?:-[0-9a-f]*)?\.{2,}|\b[0-9a-f]{6,}-[0-9a-f-]*")
def scrub(t):
    if t is None: return None
    t = str(t)
    for name in sorted(farms, key=len, reverse=True): t = t.replace(name, farms[name])
    for name in sorted(farms, key=len, reverse=True):
        words = name.split()
        if len(words) >= 2:   # truncated mentions such as "SANDHU FARM..." or "Heaven View"
            t = re.sub(re.escape(" ".join(words[:2])) + r"[\w .-]*?(?=[,.;:)\n]|$)", farms[name], t, flags=re.I)
    t = HEXFRAG.sub("<farm-id>", t)
    for name, lab in farmers.items(): t = t.replace(name, lab)
    return EMAIL.sub("<email>", UUID.sub("<farm-id>", t))
runs = []
for d in runs_raw:
    for e in d["events"]:
        if "farmer" in e: farmer(e["farmer"])
    ev = []
    for e in d["events"]:
        k = e["kind"]; x = {"at": e["at"], "kind": k}
        if "farmer" in e: x["farmer"] = farmers[e["farmer"]]
        for key in ("step", "tool", "args", "summary", "reasoning", "text", "title", "noticed", "why", "message", "next_step", "saved", "error", "farms", "steps", "farmers_total"):
            if key in e: x[key] = scrub(e[key]) if isinstance(e[key], str) else e[key]
        if k == "alert" and e.get("push"): x["push"] = {kk: e["push"].get(kk) for kk in ("sent", "failed", "devices")}
        ev.append(x)
    runs.append({"run_id": d["run_id"], "started_at": d["started_at"], "finished_at": d.get("finished_at"), "status": d["status"],
                 "dry_run": d["dry_run"], "model": d["model"], "trigger": d["trigger"], "single_farm_check": bool(d.get("farm_id")),
                 "farmers": d["farmers"], "tool_calls": d["tool_calls"], "alerts": d["alerts"], "error": d.get("error"), "events": ev})
json.dump({"note": "Anonymised copy of backend/logs/health_buddy/*.json (4-22 Dec 2026). Farmer and farm names replaced with labels; farm ids and emails removed. Text is otherwise unchanged.",
           "runs": runs}, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
blob = json.dumps(runs, ensure_ascii=False)
left = [n for n in list(farms) + list(farmers) if n and n in blob and len(n) > 3]
print("runs", len(runs), "farmers", len(farmers), "farms", len(farms), "names left:", left[:5])
