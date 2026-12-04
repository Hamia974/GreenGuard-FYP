"use client";

import { CheckCircle2, CircleDashed, Eye, FlaskConical, Leaf, Loader2, RefreshCw, UserRound } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { PageIntro } from "@/components/layout/page-intro";
import { useFarms } from "@/features/farms/hooks";
import { type BuddyRunTimeline, type NextStep, useBuddyFarm, useCheckFarm } from "@/features/health-buddy/api";
import { BuddyTrends } from "@/features/health-buddy/components/buddy-trends";
import { RiskSignals } from "@/features/health-buddy/components/risk-signals";
import s from "@/features/health-buddy/health-buddy.module.css";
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

export default function HealthBuddyPage() {
  const t = useTranslations("healthBuddy");
  const format = useFormatter();
  const parseApiError = useParseApiError();

  // The farm chosen in the header's farm switcher (the same farm as the rest of the app).
  const farms = useFarms();
  const { activeFarmId } = useActiveFarm();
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

  // Only the selected farm's answer is ever shown.
  const data = buddy.data?.farm?.farm_id === farmId ? buddy.data : undefined;
  const farm = data?.farm ?? null;
  const running = farm?.latest_run?.status === "running";
  const obs = farm?.observation ?? null;

  const start = async () => {
    setCheckError(null);
    try {
      await checkFarm.mutateAsync();
    } catch (error) {
      setCheckError(parseApiError(error).message);
    }
  };

  const ago = (iso: string) => format.relativeTime(new Date(iso), Math.max(now, Date.parse(iso)));
  const nextCheck = data ? format.dateTime(new Date(data.next_check_at), { weekday: "long", hour: "numeric", minute: "2-digit" }) : "";

  return (
    <div className={`${l.page} ${s.page}`} data-intel-page="">
      <PageIntro title={t("title")} subtitle={t("subtitle")} />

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
        <div className={s.column}>
          <section className={s.card} data-health={running ? "checking" : farm.health} aria-live="polite">
            <p className={s.farm}>{farm.farm_name}</p>

            {running && farm.latest_run ? (
              <CheckingNow run={farm.latest_run} />
            ) : (
              <>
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

                {obs?.next_step && (
                  <div className={s.next}>
                    {STEP_LINK[obs.next_step] ? (
                      <Link href={STEP_LINK[obs.next_step] as string} className={l.btnPrimary}>
                        {(() => {
                          const Icon = STEP_ICON[obs.next_step];
                          return <Icon strokeWidth={SW} aria-hidden="true" />;
                        })()}
                        {t(`step.${obs.next_step}`)}
                      </Link>
                    ) : (
                      <p className={s.nextText}>
                        {(() => {
                          const Icon = STEP_ICON[obs.next_step];
                          return <Icon strokeWidth={SW} aria-hidden="true" />;
                        })()}
                        {t(`step.${obs.next_step}`)}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}

            <div className={s.foot}>
              <p className={s.when}>
                {farm.last_check_at ? t("checked", { when: ago(farm.last_check_at) }) : t("notCheckedShort")}
                {" · "}
                {t("next", { when: nextCheck })}
              </p>
              <button
                type="button"
                className={l.btnGlass}
                disabled={running || checkFarm.isPending || data.agent.state !== "operational"}
                onClick={start}
              >
                {running || checkFarm.isPending ? (
                  <Loader2 strokeWidth={2} className="animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw strokeWidth={SW} aria-hidden="true" />
                )}
                {running ? t("checking") : t("checkNow")}
              </button>
            </div>
            {checkError && (
              <p className={s.error} role="alert">
                {checkError}
              </p>
            )}
            {!running && farm.latest_run?.status === "failed" && <p className={s.error}>{t("failed")}</p>}
          </section>

          <RiskSignals farmId={farm.farm_id} />

          <BuddyTrends farm={farm} />
        </div>
      )}
    </div>
  );
}

/** While a check runs: four plain steps, ticked as the agent really does them. */
function CheckingNow({ run }: { run: BuddyRunTimeline }) {
  const t = useTranslations("healthBuddy.progress");
  const state = (names: string[]) => {
    const steps = run.steps.filter((step) => names.includes(step.step));
    if (steps.some((step) => step.state === "completed")) return "done";
    if (steps.some((step) => step.state === "in_progress")) return "now";
    return "wait";
  };
  const items = [
    { key: "weather", state: state(["weather"]) },
    { key: "soil", state: state(["soil"]) },
    { key: "leaf", state: state(["leaf"]) },
    { key: "deciding", state: state(["assessment"]) === "done" ? "done" : state(["evaluate", "assessment", "validate", "push"]) === "wait" ? "wait" : "now" },
  ] as const;

  return (
    <div className={s.checking}>
      <h2 className={s.status}>
        <Loader2 strokeWidth={2} className="animate-spin" aria-hidden="true" />
        {t("title")}
      </h2>
      <ul className={s.ticks}>
        {items.map((item) => (
          <li key={item.key} data-state={item.state}>
            {item.state === "done" ? (
              <CheckCircle2 strokeWidth={SW} aria-hidden="true" />
            ) : item.state === "now" ? (
              <Loader2 strokeWidth={2} className="animate-spin" aria-hidden="true" />
            ) : (
              <CircleDashed strokeWidth={SW} aria-hidden="true" />
            )}
            {t(item.key)}
          </li>
        ))}
      </ul>
    </div>
  );
}
