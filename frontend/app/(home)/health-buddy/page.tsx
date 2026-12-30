"use client";

import { isAxiosError } from "axios";
import { Clock, Eye, FlaskConical, HeartPulse, Leaf, ListChecks, Loader2, RefreshCw, UserRound } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { PageIntro } from "@/components/layout/page-intro";
import { useFarms } from "@/features/farms/hooks";
import { type NextStep, type ToolName, useBuddyFarm, useCheckFarm } from "@/features/health-buddy/api";
import { AgentStage } from "@/features/health-buddy/components/agent-stage";
import { BuddyAlerts } from "@/features/health-buddy/components/buddy-alerts";
import { BuddyChart, type ChartTab } from "@/features/health-buddy/components/buddy-chart";
import { FarmsGlance } from "@/features/health-buddy/components/farms-glance";
import s from "@/features/health-buddy/health-buddy.module.css";
import { useLiveCalls } from "@/features/health-buddy/use-live-calls";
import l from "@/features/leaf-test/leaf-intel.module.css";
import { useParseApiError } from "@/lib/i18n/use-api-error";
import { useActiveFarm } from "@/providers/active-farm-provider";

const SW = 1.75;

// The one next step, as a button where it is a test in the app.
const STEP_LINK: Partial<Record<NextStep, string>> = {
  soil_test: "/module2",
  leaf_test: "/quick-scan",
  new_photo: "/quick-scan",
};
const STEP_ICON: Record<NextStep, typeof Leaf> = {
  soil_test: FlaskConical,
  leaf_test: Leaf,
  new_photo: Leaf,
  inspect_crop: Eye,
  agri_officer: UserRound,
};
// Open the graph on what the latest suggestion was about.
const STEP_TAB: Partial<Record<NextStep, ChartTab>> = { soil_test: "soil", leaf_test: "disease", new_photo: "disease" };
// The graph follows the tool being called, and a click on a tool opens its graph.
const TOOL_TAB: Partial<Record<ToolName, ChartTab>> = {
  get_weather: "weather",
  get_latest_soil_test: "soil",
  get_latest_leaf_tests: "disease",
};

export default function HealthBuddyPage() {
  const t = useTranslations("healthBuddy");
  const format = useFormatter();
  const parseApiError = useParseApiError();

  // The farm chosen in the header's farm switcher (the same farm as the rest of the app).
  const farms = useFarms();
  const { activeFarmId, setActiveFarmId } = useActiveFarm();
  const farmList = farms.data ?? [];
  const farmId = farmList.find((farm) => farm.farmId === activeFarmId)?.farmId ?? farmList[0]?.farmId ?? null;

  const buddy = useBuddyFarm(farmId);
  const checkFarm = useCheckFarm(farmId);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => setCheckError(null), [farmId]);
  const [picked, setPicked] = useState<{ tab: ChartTab; at: number } | null>(null);
  // The agent fills the screen; once a check finishes, what it said takes its place.
  const [view, setView] = useState<"agent" | "report">("agent");

  // Only the selected farm's answer is ever shown.
  const data = buddy.data?.farm?.farm_id === farmId ? buddy.data : undefined;
  const farm = data?.farm ?? null;
  const running = farm?.latest_run?.status === "running";
  const obs = farm?.observation ?? null;
  const live = useLiveCalls(farm?.live, running);
  const busy = running || live.playing;

  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !busy) setView("report");
    wasBusy.current = busy;
  }, [busy]);
  useEffect(() => setView("agent"), [farmId]);
  const shown = busy ? "agent" : view;
  // Older backends list farms without their state; the all-farms view waits for one that sends it.
  const glance = (data?.farms.length ?? 0) > 1 && (data?.farms ?? []).every((item) => Boolean(item.health));

  const start = async () => {
    setCheckError(null);
    try {
      await checkFarm.mutateAsync();
    } catch (error) {
      // One manual check per farm every 10 minutes (it keeps the agent inside its free quota).
      const wait =
        isAxiosError(error) && error.response?.status === 429 ? error.response.data?.data?.retry_in_seconds : null;
      setCheckError(
        typeof wait === "number"
          ? t("cooldown", { minutes: Math.max(1, Math.ceil(wait / 60)) })
          : parseApiError(error).message,
      );
    }
  };

  const ago = (iso: string) => format.relativeTime(new Date(iso), Math.max(now, Date.parse(iso)));
  // The daily check's time of day, from the next scheduled check (7:00 AM).
  const dailyTime = data ? format.dateTime(new Date(data.next_check_at), { hour: "numeric", minute: "2-digit" }) : "";
  const nextCheck = data
    ? format.dateTime(new Date(data.next_check_at), { weekday: "long", hour: "numeric", minute: "2-digit" })
    : "";

  const caption = !busy
    ? t("stage.onDuty")
    : live.active
      ? t("stage.calling", { tool: t(`tools.names.${live.active.tool}`) })
      : live.thinking
        ? t("stage.thinking")
        : t("progress.title");

  return (
    <div className={`${l.page} ${s.page}`} data-intel-page="" data-wide="">
      {/* No subtitle: the schedule line under the agent says what it does. */}
      <PageIntro title={t("title")} />

      {farms.isSuccess && farmList.length === 0 && (
        <section className={s.empty}>
          <p>{t("noFarms")}</p>
          <Link href="/farms" className={l.btnPrimary}>
            {t("addFarm")}
          </Link>
        </section>
      )}

      {(farms.isLoading || (farmId && !data && !buddy.isError)) && <div className={s.skeleton} aria-hidden="true" />}

      {buddy.isError && !data && (
        <p className={s.error} role="alert">
          {parseApiError(buddy.error).message}
        </p>
      )}

      {farm && data && (
        <>
          {/* Every farm at once: only the ones that need a look get an alert, here the farmer sees the rest are fine. */}
          {glance && (
            <FarmsGlance farms={data.farms} selectedId={farm.farm_id} onSelect={setActiveFarmId} />
          )}

          {/* One screen: the agent; once a check finishes, one card with what it said and what it has seen. */}
          <section
            className={s.hero}
            aria-label={t("title")}
            data-with-glance={glance ? "" : undefined}
          >
            <div key={shown} className={s.screen}>
              {shown === "agent" ? (
                <div className={s.stageWrap}>
                  <AgentStage
                    calls={live.calls}
                    active={live.active}
                    thinking={live.thinking}
                    running={busy}
                    health={farm.health}
                    caption={caption}
                    onPick={(tool) => {
                      const tab = TOOL_TAB[tool];
                      if (tab && !busy) {
                        setPicked({ tab, at: Date.now() });
                        setView("report");
                      }
                    }}
                  />
                </div>
              ) : (
                <div className={s.report}>
                  <section className={s.verdict} data-health={farm.health}>
                    <p className={s.farm}>{farm.farm_name}</p>
                    <h2 className={s.status}>
                      <span className={s.dot} aria-hidden="true" />
                      {t(`health.${farm.health}`)}
                    </h2>
                    {obs ? (
                      <div className={s.message}>
                        <p className={s.headline}>{obs.title}</p>
                        <p>{obs.noticed ?? obs.message}</p>
                      </div>
                    ) : (
                      <p className={s.message}>{farm.health === "clear" ? t("clearText") : t("notCheckedText")}</p>
                    )}
                    {obs?.next_step &&
                      (() => {
                        const Icon = STEP_ICON[obs.next_step];
                        const href = STEP_LINK[obs.next_step];
                        return (
                          <div className={s.actions}>
                            {href ? (
                              <Link href={href} className={l.btnPrimary}>
                                <Icon strokeWidth={SW} aria-hidden="true" />
                                {t(`step.${obs.next_step}`)}
                              </Link>
                            ) : (
                              <p className={s.nextText}>
                                <Icon strokeWidth={SW} aria-hidden="true" />
                                {t(`step.${obs.next_step}`)}
                              </p>
                            )}
                          </div>
                        );
                      })()}
                  </section>
                  <BuddyChart
                    bare
                    key={farm.farm_id}
                    farm={farm}
                    initialTab={(obs?.next_step && STEP_TAB[obs.next_step]) || "weather"}
                    focus={picked?.tab ?? null}
                    focusAt={picked?.at ?? 0}
                    fresh={null}
                  />
                </div>
              )}
            </div>

            <div className={s.heroFoot}>
              <p className={s.schedule}>
                <Clock strokeWidth={SW} aria-hidden="true" />
                {t("schedule", { time: dailyTime })}
              </p>
              <p className={s.when}>
                {farm.last_check_at ? t("checked", { when: ago(farm.last_check_at) }) : t("notCheckedShort")}
                {" · "}
                {t("next", { when: nextCheck })}
              </p>

              <div className={s.controls}>
                {!busy && (shown === "report" || farm.last_check_at) && (
                  <button
                    type="button"
                    className={s.toggle}
                    onClick={() => setView(shown === "agent" ? "report" : "agent")}
                  >
                    {shown === "agent" ? (
                      <ListChecks strokeWidth={SW} aria-hidden="true" />
                    ) : (
                      <HeartPulse strokeWidth={SW} aria-hidden="true" />
                    )}
                    {shown === "agent" ? t("showReport") : t("showAgent")}
                  </button>
                )}
                <button
                  type="button"
                  className={l.btnPrimary}
                  disabled={busy || checkFarm.isPending || data.agent.state !== "operational"}
                  onClick={start}
                >
                  {busy || checkFarm.isPending ? (
                    <Loader2 strokeWidth={2} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw strokeWidth={SW} aria-hidden="true" />
                  )}
                  {busy ? t("checking") : t("checkNow")}
                </button>
              </div>

              <BuddyAlerts />
              {checkError && (
                <p className={s.error} role="alert">
                  {checkError}
                </p>
              )}
              {!busy && farm.latest_run?.status === "failed" && <p className={s.error}>{t("failed")}</p>}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
