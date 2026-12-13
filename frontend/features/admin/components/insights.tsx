"use client";

import { RefreshCw } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { cn } from "@/lib/utils";

import a from "../admin-intel.module.css";
import { OUTCOMES, type Outcome, type Ranked, type WeekBucket } from "../lib/insights";
import { StatusBadge } from "./status-badge";

/** Each outcome's colour: the app's status colours (a result's state, always labelled). */
export const OUTCOME_COLOR: Record<Outcome, string> = {
  disease: "var(--risk)",
  healthy: "var(--healthy)",
  unclear: "var(--watch)",
};

export function KpiTile({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "up" | "down" }) {
  return (
    <div className={a.kpi}>
      <span className={a.kpiLabel}>{label}</span>
      <b className={a.kpiValue}>{value}</b>
      {note && (
        <span className={a.kpiNote} data-tone={tone}>
          {note}
        </span>
      )}
    </div>
  );
}

export function Panel({
  title,
  text,
  action,
  className,
  children,
}: {
  title: string;
  text?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn(a.panel, className)}>
      <header className={a.panelHead}>
        <div>
          <h2 className={a.panelTitle}>{title}</h2>
          {text && <p className={a.panelText}>{text}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

/** The three outcomes as a legend: colour, name and (optionally) a count. */
export function OutcomeLegend({ counts }: { counts?: Record<Outcome, number> }) {
  const t = useTranslations("admin.overview.outcomes");
  return (
    <ul className={a.legend}>
      {OUTCOMES.map((outcome) => (
        <li key={outcome}>
          <i style={{ background: OUTCOME_COLOR[outcome] }} aria-hidden="true" />
          {t(outcome)}
          {counts && <b>{counts[outcome]}</b>}
        </li>
      ))}
    </ul>
  );
}

interface TooltipEntry {
  dataKey?: string | number;
  value?: number | string;
}

function TrendTooltip({ active, payload, label }: { active?: boolean; payload?: TooltipEntry[]; label?: string }) {
  const t = useTranslations("admin.overview");
  if (!active || !payload?.length) return null;
  const total = payload.reduce((sum, entry) => sum + Number(entry.value ?? 0), 0);
  return (
    <div className={a.tooltip}>
      <b>{t("weekOf", { date: label ?? "" })}</b>
      {[...payload].reverse().map((entry) => (
        <span key={String(entry.dataKey)}>
          <i style={{ background: OUTCOME_COLOR[entry.dataKey as Outcome] }} aria-hidden="true" />
          {t(`outcomes.${entry.dataKey as Outcome}`)}
          <em>{entry.value}</em>
        </span>
      ))}
      <span className={a.tooltipTotal}>
        {t("total")}
        <em>{total}</em>
      </span>
    </div>
  );
}

/** Leaf tests per week, stacked by outcome. */
export function TrendChart({ weeks }: { weeks: WeekBucket[] }) {
  const format = useFormatter();
  const t = useTranslations("admin.overview");
  const data = weeks.map((week) => ({
    label: format.dateTime(week.start, { day: "numeric", month: "short" }),
    disease: week.disease,
    healthy: week.healthy,
    unclear: week.unclear,
  }));
  return (
    <figure className={a.chart}>
      <OutcomeLegend />
      <div className={a.trend} dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -20 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--edge)" />
            <XAxis dataKey="label" tick={{ fill: "var(--ink-3)", fontSize: 11 }} axisLine={false} tickLine={false} interval={1} />
            <YAxis allowDecimals={false} tick={{ fill: "var(--ink-3)", fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
            <Tooltip cursor={{ fill: "rgba(238, 242, 230, 0.05)" }} content={<TrendTooltip />} />
            {OUTCOMES.map((outcome, index) => (
              <Bar
                key={outcome}
                dataKey={outcome}
                stackId="tests"
                fill={OUTCOME_COLOR[outcome]}
                stroke="var(--night, #0b110a)"
                strokeWidth={1}
                radius={index === OUTCOMES.length - 1 ? [4, 4, 0, 0] : 0}
                maxBarSize={28}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* The same numbers as a table, for screen readers. */}
      <div className={a.srOnly}>
      <table>
        <caption>{t("trendTitle")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("week")}</th>
            {OUTCOMES.map((outcome) => (
              <th key={outcome} scope="col">
                {t(`outcomes.${outcome}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              {OUTCOMES.map((outcome) => (
                <td key={outcome}>{row[outcome]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </figure>
  );
}

/** The results split as a ring, the total in the middle, the counts beside it. */
export function OutcomeDonut({ split }: { split: Record<Outcome, number> }) {
  const t = useTranslations("admin.overview");
  const total = OUTCOMES.reduce((sum, outcome) => sum + split[outcome], 0);
  const data = OUTCOMES.filter((outcome) => split[outcome] > 0).map((outcome) => ({ outcome, value: split[outcome] }));
  return (
    <div className={a.donutWrap}>
      <div className={a.donut} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="outcome"
              innerRadius="68%"
              outerRadius="100%"
              paddingAngle={data.length > 1 ? 2 : 0}
              stroke="none"
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
            >
              {data.map((entry) => (
                <Cell key={entry.outcome} fill={OUTCOME_COLOR[entry.outcome]} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <span className={a.donutCenter}>
          <b>{total}</b>
          <small>{t("tests")}</small>
        </span>
      </div>
      <ul className={a.splitList}>
        {OUTCOMES.map((outcome) => (
          <li key={outcome}>
            <i style={{ background: OUTCOME_COLOR[outcome] }} aria-hidden="true" />
            <span>{t(`outcomes.${outcome}`)}</span>
            <b>{split[outcome]}</b>
            <em>{total ? Math.round((split[outcome] / total) * 100) : 0}%</em>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A short ranked list as bars, longest first. */
export function RankBars({ items, empty, color }: { items: Ranked[]; empty: string; color: string }) {
  const t = useTranslations("admin.overview");
  if (items.length === 0) return <p className={a.empty}>{empty}</p>;
  const top = items[0].count;
  return (
    <ul className={a.ranks}>
      {items.map((item) => (
        <li key={item.name}>
          <span className={a.rankName} dir="auto" title={item.name}>
            {item.name}
          </span>
          <span className={a.rankTrack} aria-hidden="true">
            <i style={{ width: `${(item.count / top) * 100}%`, background: color }} />
          </span>
          <b className={a.rankCount}>{t("testCount", { count: item.count })}</b>
        </li>
      ))}
    </ul>
  );
}

export interface ServiceRow {
  key: string;
  name: string;
  status: string | undefined;
}

const UP = new Set(["Healthy", "Online", "Connected", "Active"]);
const DOWN = new Set(["Unhealthy", "Unreachable", "Degraded", "Inactive"]);

/** Each service's live status, with a way to check again. */
export function ServicesPanel({
  services,
  checking,
  checkedAt,
  onCheck,
}: {
  services: ServiceRow[];
  checking: boolean;
  checkedAt: number | null;
  onCheck: () => void;
}) {
  const t = useTranslations("admin.overview");
  const format = useFormatter();
  const known = services.filter((service) => service.status);
  const up = known.filter((service) => UP.has(service.status as string)).length;
  return (
    <Panel
      title={t("servicesTitle")}
      text={
        checkedAt
          ? t("servicesUp", { up, total: services.length, time: format.dateTime(checkedAt, { hour: "numeric", minute: "2-digit", second: "2-digit" }) })
          : t("servicesChecking")
      }
      action={
        <button type="button" className={a.checkButton} onClick={onCheck} disabled={checking}>
          <RefreshCw strokeWidth={1.75} aria-hidden="true" data-spin={checking ? "" : undefined} />
          {checking ? t("checking") : t("checkAgain")}
        </button>
      }
    >
      <ul className={a.services}>
        {services.map((service) => {
          const state = !service.status ? "pending" : UP.has(service.status) ? "up" : DOWN.has(service.status) ? "down" : "other";
          return (
            <li key={service.key} className={a.service} data-state={state}>
              <i className={a.serviceDot} aria-hidden="true" />
              <span className={a.serviceName}>{service.name}</span>
              {service.status ? <StatusBadge status={service.status} /> : <span className={a.servicePending}>…</span>}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
