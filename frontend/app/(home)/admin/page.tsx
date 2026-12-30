"use client";

import { AlertCircle } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useMemo } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import a from "@/features/admin/admin-intel.module.css";
import {
  KpiTile,
  OutcomeDonut,
  Panel,
  RankBars,
  ServicesPanel,
  TrendChart,
  type ServiceRow,
} from "@/features/admin/components/insights";
import { ModelTestPanel, ModelWatchPanel } from "@/features/admin/components/model-watch";
import {
  useAdminDashboard,
  useAiMonitoring,
  useAllAdminPredictions,
  useAllAdminUsers,
  useCheckServicesAgain,
  useSystemHealth,
} from "@/features/admin/hooks";
import {
  lastTwoWeeks,
  modelWatch,
  outcomeSplit,
  recentWatch,
  topDiseases,
  topFarmers,
  weeklyTrend,
} from "@/features/admin/lib/insights";
import { useParseApiError } from "@/lib/i18n/use-api-error";

/**
 * The admin overview as a small BI board: headline numbers, leaf tests over
 * the last 12 weeks, the results split, the top diseases and most active
 * farmers, a live check of each service, and the disease model's test
 * results beside a weekly drift watch. Every live number is counted from the
 * admin API's own data; the test results are the measured ones from the AI
 * testing report. Nothing is estimated.
 */
export default function AdminOverviewPage() {
  const t = useTranslations("admin.overview");
  const format = useFormatter();
  const parseApiError = useParseApiError();
  const dashboard = useAdminDashboard();
  const predictions = useAllAdminPredictions();
  const users = useAllAdminUsers();
  const aiMonitoring = useAiMonitoring();
  const systemHealth = useSystemHealth();

  const rows = useMemo(() => predictions.data ?? [], [predictions.data]);
  const weeks = useMemo(() => weeklyTrend(rows), [rows]);
  const split = useMemo(() => outcomeSplit(rows), [rows]);
  const diseases = useMemo(() => topDiseases(rows), [rows]);
  const farmers = useMemo(() => topFarmers(rows), [rows]);
  const recent = useMemo(() => lastTwoWeeks(rows), [rows]);
  const watch = useMemo(() => modelWatch(rows), [rows]);
  const watchRecent = useMemo(() => recentWatch(rows), [rows]);

  const accounts = users.data ?? [];
  const admins = accounts.filter((user) => user.role === "Admin").length;
  const activeUsers = dashboard.data?.activeUsers ?? accounts.filter((user) => user.status === "Active").length;
  const totalUsers = dashboard.data?.totalUsers ?? accounts.length;
  const totalTests = dashboard.data?.totalPredictions ?? rows.length;
  const diseaseShare = rows.length ? Math.round((split.disease / rows.length) * 100) : 0;
  const weekDiff = recent.thisWeek - recent.lastWeek;

  // The services to watch. Module 4 is left out on purpose (it is not a service).
  const services: ServiceRow[] = [
    { key: "disease", name: t("services.disease"), status: aiMonitoring.data?.imageModule },
    { key: "soil", name: t("services.soil"), status: aiMonitoring.data?.soilModule },
    { key: "weather", name: t("services.weather"), status: aiMonitoring.data?.weatherModule },
    { key: "backend", name: t("services.backend"), status: systemHealth.data?.backend },
    { key: "database", name: t("services.database"), status: systemHealth.data?.database },
    { key: "ai", name: t("services.ai"), status: systemHealth.data?.aiServices },
  ];
  const checking = aiMonitoring.isFetching || systemHealth.isFetching;
  const checkedAt =
    aiMonitoring.dataUpdatedAt && systemHealth.dataUpdatedAt
      ? Math.max(aiMonitoring.dataUpdatedAt, systemHealth.dataUpdatedAt)
      : null;
  const checkAgain = useCheckServicesAgain();

  const loadError = dashboard.error ?? predictions.error ?? users.error;
  const loading = dashboard.isLoading || predictions.isLoading;
  // While the tests are on their way, show placeholders, never "0" or "no tests".
  const placeholder = (height: number) => <div className={a.skeleton} style={{ height }} aria-hidden="true" />;

  return (
    <div className={a.board}>
      {loadError && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{parseApiError(loadError).message}</AlertDescription>
        </Alert>
      )}

      {/* ---------- Headline numbers ---------- */}
      <div className={a.kpis} aria-busy={loading}>
        <KpiTile
          label={t("kpiUsers")}
          value={loading ? "–" : format.number(totalUsers)}
          note={loading || users.isLoading ? undefined : t("kpiUsersNote", { active: activeUsers, admins })}
        />
        <KpiTile label={t("kpiTests")} value={loading ? "–" : format.number(totalTests)} note={loading ? undefined : t("kpiTestsNote")} />
        <KpiTile
          label={t("kpiWeek")}
          value={loading ? "–" : format.number(recent.thisWeek)}
          note={
            loading
              ? undefined
              : weekDiff > 0
              ? t("weekUp", { count: weekDiff })
              : weekDiff < 0
                ? t("weekDown", { count: -weekDiff })
                : t("weekSame")
          }
          tone={weekDiff > 0 ? "up" : weekDiff < 0 ? "down" : undefined}
        />
        <KpiTile
          label={t("kpiDisease")}
          value={loading ? "–" : `${diseaseShare}%`}
          note={loading ? undefined : t("kpiDiseaseNote", { found: split.disease, total: rows.length })}
        />
      </div>

      {/* ---------- Services ---------- */}
      <ServicesPanel services={services} checking={checking} checkedAt={checkedAt} onCheck={checkAgain} />

      {/* ---------- Trend and split ---------- */}
      <div className={a.rowWide}>
        <Panel title={t("trendTitle")} text={t("trendText")}>
          {predictions.isLoading ? placeholder(250) : <TrendChart weeks={weeks} />}
        </Panel>
        <Panel title={t("splitTitle")} text={t("splitText")}>
          {predictions.isLoading ? placeholder(250) : <OutcomeDonut split={split} />}
        </Panel>
      </div>

      {/* ---------- Top lists ---------- */}
      <div className={a.rowHalves}>
        <Panel title={t("topDiseasesTitle")}>
          {predictions.isLoading ? placeholder(150) : <RankBars items={diseases} empty={t("noDiseases")} color="var(--risk)" />}
        </Panel>
        <Panel title={t("topFarmersTitle")}>
          {predictions.isLoading ? placeholder(150) : <RankBars items={farmers} empty={t("noTests")} color="var(--accent)" />}
        </Panel>
      </div>

      {/* ---------- Disease model (Module 1): tested, then watched ---------- */}
      <div className={a.rowHalves}>
        <ModelTestPanel />
        {predictions.isLoading ? placeholder(360) : <ModelWatchPanel weeks={watch} recent={watchRecent} />}
      </div>
    </div>
  );
}
