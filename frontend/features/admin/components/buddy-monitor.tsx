"use client";

import { AlertCircle, Bell, Brain, CheckCircle2, CircleDot, Loader2, Play, Sprout, UserRound, Wrench } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";

import { useParseApiError } from "@/lib/i18n/use-api-error";

import a from "../admin-intel.module.css";
import { type BuddyEvent, type BuddyRun, useBuddyRun, useBuddyRuns, useStartBuddyRun } from "../buddy";

const SW = 1.75;
const TOOL_KEYS = [
  "list_farms",
  "get_recent_alerts",
  "get_weather",
  "get_latest_soil_test",
  "get_latest_leaf_tests",
  "send_alert",
] as const;

function seconds(run: BuddyRun) {
  const end = run.finished_at ? new Date(run.finished_at) : new Date(run.updated_at);
  return Math.max(0, Math.round((end.getTime() - new Date(run.started_at).getTime()) / 1000));
}

function StatusTag({ status }: { status: BuddyRun["status"] }) {
  const t = useTranslations("admin.buddy.status");
  return (
    <span className={a.runStatus} data-status={status}>
      {status === "running" ? <Loader2 strokeWidth={2} aria-hidden="true" data-spin="" /> : <i aria-hidden="true" />}
      {t(status)}
    </span>
  );
}

/** Reasoning can be long: three lines, then "Show more". */
function Thought({ text }: { text: string }) {
  const t = useTranslations("admin.buddy");
  const [open, setOpen] = useState(false);
  return (
    <div className={a.thought} data-open={open ? "" : undefined}>
      <p dir="auto">{text}</p>
      {text.length > 220 && (
        <button type="button" onClick={() => setOpen((value) => !value)}>
          {open ? t("showLess") : t("showMore")}
        </button>
      )}
    </div>
  );
}

function EventRow({ event }: { event: BuddyEvent }) {
  const t = useTranslations("admin.buddy");
  const format = useFormatter();
  const time = format.dateTime(new Date(event.at), { hour: "numeric", minute: "2-digit", second: "2-digit" });
  const toolName = (tool?: string) =>
    tool && (TOOL_KEYS as readonly string[]).includes(tool) ? t(`tools.${tool as (typeof TOOL_KEYS)[number]}`) : tool;

  switch (event.kind) {
    case "run_start":
      return (
        <li className={a.event} data-kind="start">
          <span className={a.eventIcon}><Play strokeWidth={SW} aria-hidden="true" /></span>
          <div><b>{t("events.runStart", { count: event.farmers_total ?? 0 })}</b><small>{time}</small></div>
        </li>
      );
    case "farmer_start":
      return (
        <li className={a.event} data-kind="farmer">
          <span className={a.eventIcon}><UserRound strokeWidth={SW} aria-hidden="true" /></span>
          <div><b>
                {event.farm
                  ? t("events.farmerStartFarm", { farmer: event.farmer ?? "", farm: event.farm })
                  : t("events.farmerStart", { farmer: event.farmer ?? "", count: event.farms ?? 0 })}
              </b><small>{time}</small></div>
        </li>
      );
    case "think":
      return (
        <li className={a.event} data-kind="think">
          <span className={a.eventIcon}><Brain strokeWidth={SW} aria-hidden="true" /></span>
          <div>
            <b>{t("events.think")}</b>
            <small>{time}</small>
            {event.reasoning && <Thought text={event.reasoning} />}
            {event.text && <Thought text={event.text} />}
          </div>
        </li>
      );
    case "tool_call":
      return (
        <li className={a.event} data-kind="tool">
          <span className={a.eventIcon}><Wrench strokeWidth={SW} aria-hidden="true" /></span>
          <div><b>{toolName(event.tool)}</b><small>{time}</small></div>
        </li>
      );
    case "tool_result":
      return (
        <li className={a.event} data-kind="result">
          <span className={a.eventIcon} aria-hidden="true"><CircleDot strokeWidth={SW} /></span>
          <div><p className={a.resultText} dir="auto">{event.summary}</p></div>
        </li>
      );
    case "alert":
      return (
        <li className={a.event} data-kind="alert">
          <span className={a.eventIcon}><Bell strokeWidth={SW} aria-hidden="true" /></span>
          <div className={a.alertCard}>
            <span className={a.alertTag}>{event.saved ? t("events.alertSaved") : t("events.alertDry")}</span>
            <b dir="auto">{event.title}</b>
            <p dir="auto">{event.message}</p>
            {event.saved && event.push && (
              <span className={a.pushLine}>
                {event.push.devices === 0
                  ? t("events.noDevices")
                  : t("events.pushed", { sent: event.push.sent, devices: event.push.devices })}
              </span>
            )}
          </div>
        </li>
      );
    case "farmer_error":
      return (
        <li className={a.event} data-kind="error">
          <span className={a.eventIcon}><AlertCircle strokeWidth={SW} aria-hidden="true" /></span>
          <div><b>{t("events.error")}</b><p className={a.resultText}>{event.error}</p></div>
        </li>
      );
    case "farmer_done":
      return (
        <li className={a.event} data-kind="done">
          <span className={a.eventIcon}><CheckCircle2 strokeWidth={SW} aria-hidden="true" /></span>
          <div>
            <b>{t("events.done", { steps: event.steps ?? 0 })}</b>
            <small>{time}</small>
            {event.summary && <p className={a.resultText} dir="auto">{event.summary}</p>}
          </div>
        </li>
      );
    default:
      return null;
  }
}

/** The Health buddy's live monitor: start a run, pick one, watch its steps come in. */
export function BuddyMonitor() {
  const t = useTranslations("admin.buddy");
  const format = useFormatter();
  const parseApiError = useParseApiError();
  const runs = useBuddyRuns();
  const start = useStartBuddyRun();
  const [dryRun, setDryRun] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const list = useMemo(() => runs.data?.runs ?? [], [runs.data]);
  const runId = selected ?? list[0]?.run_id ?? null;
  const run = useBuddyRun(runId);
  const isRunning = runs.data?.running ?? false;
  const timelineRef = useRef<HTMLOListElement>(null);
  const detail = run.data;

  // Follow the newest step while the run is live (scroll the timeline box only, not the page).
  useEffect(() => {
    const box = timelineRef.current;
    if (box && detail?.status === "running") box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
  }, [detail?.events.length, detail?.status]);

  const runNow = () =>
    start.mutate(dryRun, {
      onSuccess: (newRunId) => setSelected(newRunId),
    });

  const when = (iso: string) => format.dateTime(new Date(iso), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  return (
    <div className={a.buddy}>
      {/* ---------- What it is, and run it ---------- */}
      <section className={a.panel}>
        <header className={a.panelHead}>
          <div className={a.buddyIntro}>
            <span className={a.buddyIcon} aria-hidden="true"><Sprout strokeWidth={SW} /></span>
            <div>
              <h2 className={a.panelTitle}>{t("title")}</h2>
              <p className={a.panelText}>{t("text")}</p>
            </div>
          </div>
          <span className={a.liveState} data-live={isRunning ? "" : undefined}>
            <i aria-hidden="true" />
            {isRunning ? t("working") : t("idle")}
          </span>
        </header>
        <div className={a.runBar}>
          <div className={a.modeSwitch} role="radiogroup" aria-label={t("mode")}>
            <button type="button" role="radio" aria-checked={dryRun} onClick={() => setDryRun(true)}>
              {t("dryRun")}
            </button>
            <button type="button" role="radio" aria-checked={!dryRun} onClick={() => setDryRun(false)}>
              {t("live")}
            </button>
          </div>
          <p className={a.modeNote}>{dryRun ? t("dryRunNote") : t("liveNote")}</p>
          <button type="button" className={a.runButton} onClick={runNow} disabled={isRunning || start.isPending}>
            {start.isPending || isRunning ? <Loader2 strokeWidth={2} aria-hidden="true" data-spin="" /> : <Play strokeWidth={2} aria-hidden="true" />}
            {isRunning ? t("runningNow") : dryRun ? t("runDry") : t("runLive")}
          </button>
        </div>
        {start.isError && <p className={a.formError}>{parseApiError(start.error).message}</p>}
      </section>

      <div className={a.buddyGrid}>
        {/* ---------- Runs ---------- */}
        <section className={a.panel}>
          <h2 className={a.panelTitle}>{t("runs")}</h2>
          {runs.isLoading ? (
            <div className={a.skeleton} style={{ height: 220 }} aria-hidden="true" />
          ) : list.length === 0 ? (
            <p className={a.empty}>{t("noRuns")}</p>
          ) : (
            <ul className={a.runList}>
              {list.map((item) => (
                <li key={item.run_id}>
                  <button
                    type="button"
                    className={a.runItem}
                    aria-pressed={item.run_id === runId}
                    onClick={() => setSelected(item.run_id)}
                  >
                    <span className={a.runItemTop}>
                      <b>{when(item.started_at)}</b>
                      <StatusTag status={item.status} />
                    </span>
                    <span className={a.runItemMeta}>
                      {t(`trigger.${item.trigger}`)} · {item.dry_run ? t("dryRun") : t("live")} ·{" "}
                      {t("alertCount", { count: item.alerts })}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ---------- One run, step by step ---------- */}
        <section className={a.panel}>
          {!detail ? (
            run.isLoading ? <div className={a.skeleton} style={{ height: 320 }} aria-hidden="true" /> : <p className={a.empty}>{t("pickRun")}</p>
          ) : (
            <>
              <header className={a.panelHead}>
                <div>
                  <h2 className={a.panelTitle}>{t("runTitle", { time: when(detail.started_at) })}</h2>
                  <p className={a.panelText}>
                    {t(`trigger.${detail.trigger}`)} · {detail.dry_run ? t("dryRun") : t("live")} · {detail.model}
                  </p>
                </div>
                <StatusTag status={detail.status} />
              </header>
              <div className={a.runStats}>
                <span><b>{detail.farmers}</b>{t("stats.farmers")}</span>
                <span><b>{detail.tool_calls}</b>{t("stats.toolCalls")}</span>
                <span><b>{detail.alerts}</b>{t("stats.alerts")}</span>
                <span><b>{seconds(detail)}s</b>{t("stats.duration")}</span>
              </div>
              {detail.error && <p className={a.formError}>{detail.error}</p>}
              <ol className={a.timeline} aria-live="polite" ref={timelineRef}>
                {detail.events.map((event, index) => (
                  <EventRow key={`${event.at}-${index}`} event={event} />
                ))}
                {detail.status === "running" && (
                  <li className={a.event} data-kind="working">
                    <span className={a.eventIcon}><Loader2 strokeWidth={2} aria-hidden="true" data-spin="" /></span>
                    <div><b>{t("working")}</b></div>
                  </li>
                )}
              </ol>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
