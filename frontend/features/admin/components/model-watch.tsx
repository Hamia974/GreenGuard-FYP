"use client";

import { useFormatter, useTranslations } from "next-intl";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import a from "../admin-intel.module.css";
import type { WatchWeek } from "../lib/insights";
import { Panel } from "./insights";

/**
 * Module 1 scored on 508 independent web photos (crop given, live settings),
 * from the AI testing and evaluation report. Fixed results of that one test,
 * shown as measured; nothing here is computed in the browser.
 */
const TEST = { photos: 508, top1: 58.1, top3: 84.1, unsure: 12.6, f1Top1: 0.531, f1Top3: 0.804 };

const BY_CROP = [
  { crop: "potato", top1: 77.1, top3: 100, chance: 100 },
  { crop: "cotton", top1: 73.3, top3: 93.3, chance: 75 },
  { crop: "maize", top1: 73.0, top3: 95.9, chance: 75 },
  { crop: "sugarcane", top1: 61.2, top3: 91.8, chance: 60 },
  { crop: "tomato", top1: 47.7, top3: 79.5, chance: 33 },
  { crop: "wheat", top1: 41.7, top3: 63.3, chance: 43 },
  { crop: "rice", top1: 33.8, top3: 61.5, chance: 50 },
] as const;

const UNSURE_COLOR = "var(--watch)";
const CONFIDENCE_COLOR = "var(--accent)";

/** How the disease model did in testing: headline numbers and each crop as a bullet bar. */
export function ModelTestPanel() {
  const t = useTranslations("admin.model");
  const crops = useTranslations("crops");
  const format = useFormatter();
  const percent = (value: number) => `${format.number(value, { maximumFractionDigits: 1 })}%`;
  return (
    <Panel title={t("testTitle")} text={t("testText", { photos: TEST.photos })}>
      <dl className={a.modelStats}>
        <div>
          <dt>{t("top1")}</dt>
          <dd>{percent(TEST.top1)}</dd>
        </div>
        <div>
          <dt>{t("top3")}</dt>
          <dd>{percent(TEST.top3)}</dd>
        </div>
        <div>
          <dt>{t("f1")}</dt>
          <dd>{format.number(TEST.f1Top3, { minimumFractionDigits: 3 })}</dd>
          <small>{t("f1Note", { top1: format.number(TEST.f1Top1, { minimumFractionDigits: 3 }) })}</small>
        </div>
        <div>
          <dt>{t("unsure")}</dt>
          <dd>{percent(TEST.unsure)}</dd>
        </div>
      </dl>

      <div className={a.chart}>
        <h3 className={a.subTitle}>{t("byCrop")}</h3>
        <ul className={a.legend}>
          <li>
            <i style={{ background: CONFIDENCE_COLOR }} aria-hidden="true" />
            {t("legendTop1")}
          </li>
          <li>
            <i className={a.top3Swatch} aria-hidden="true" />
            {t("legendTop3")}
          </li>
          <li>
            <i className={a.chanceSwatch} aria-hidden="true" />
            {t("legendChance")}
          </li>
        </ul>
        <ul className={a.cropBars}>
          {BY_CROP.map((row) => (
            <li key={row.crop}>
              <span className={a.rankName}>{crops(row.crop)}</span>
              <span className={a.bullet} aria-hidden="true" dir="ltr">
                <i className={a.bulletTop3} style={{ width: `${row.top3}%` }} />
                <i className={a.bulletTop1} style={{ width: `${row.top1}%` }} />
                <i className={a.bulletChance} style={{ left: `${row.chance}%` }} />
              </span>
              <b className={a.rankCount}>{t("cropValues", { top1: Math.round(row.top1), top3: Math.round(row.top3) })}</b>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}

interface TooltipEntry {
  payload?: { label: string; tests: number; unsure: number | null; confidence: number | null };
}

function WatchTooltip({ active, payload }: { active?: boolean; payload?: TooltipEntry[] }) {
  const t = useTranslations("admin.model");
  const overview = useTranslations("admin.overview");
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className={a.tooltip}>
      <b>{overview("weekOf", { date: row.label })}</b>
      <span>
        <i style={{ background: UNSURE_COLOR }} aria-hidden="true" />
        {t("lineUnsure")}
        <em>{row.unsure === null ? "–" : `${row.unsure}%`}</em>
      </span>
      <span>
        <i style={{ background: CONFIDENCE_COLOR }} aria-hidden="true" />
        {t("lineConfidence")}
        <em>{row.confidence === null ? "–" : `${row.confidence}%`}</em>
      </span>
      <span className={a.tooltipTotal}>
        {overview("total")}
        <em>{t("testCount", { count: row.tests })}</em>
      </span>
    </div>
  );
}

/**
 * The live drift watch: each week's share of unsure answers and the average
 * confidence of the answered ones, both on one 0-100% scale, with the unsure
 * share from testing as a dashed line for comparison.
 */
export function ModelWatchPanel({
  weeks,
  recent,
}: {
  weeks: WatchWeek[];
  recent: { tests: number; unsureShare: number | null; avgConfidence: number | null };
}) {
  const t = useTranslations("admin.model");
  const overview = useTranslations("admin.overview");
  const format = useFormatter();
  const data = weeks.map((week) => ({
    label: format.dateTime(week.start, { day: "numeric", month: "short" }),
    tests: week.tests,
    unsure: week.unsureShare,
    confidence: week.avgConfidence,
  }));
  const summary =
    recent.tests === 0
      ? t("recentNone")
      : t("recent", {
          tests: recent.tests,
          unsure: recent.unsureShare ?? 0,
          confidence: recent.avgConfidence === null ? "–" : recent.avgConfidence,
        });
  return (
    <Panel title={t("watchTitle")} text={t("watchText")}>
      <figure className={a.chart}>
        <p className={a.watchSummary}>{summary}</p>
        <ul className={a.legend}>
          <li>
            <i style={{ background: UNSURE_COLOR }} aria-hidden="true" />
            {t("lineUnsure")}
          </li>
          <li>
            <i style={{ background: CONFIDENCE_COLOR }} aria-hidden="true" />
            {t("lineConfidence")}
          </li>
          <li>
            <i className={a.dashSwatch} aria-hidden="true" />
            {t("lineTesting", { value: TEST.unsure })}
          </li>
        </ul>
        <div className={a.watchChart} dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--edge)" />
              <XAxis dataKey="label" tick={{ fill: "var(--ink-3)", fontSize: 11 }} axisLine={false} tickLine={false} interval={1} />
              <YAxis
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tickFormatter={(value: number) => `${value}%`}
                tick={{ fill: "var(--ink-3)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={40}
              />
              <ReferenceLine y={TEST.unsure} stroke={UNSURE_COLOR} strokeDasharray="4 4" strokeOpacity={0.7} />
              <Tooltip cursor={{ stroke: "var(--edge-strong)" }} content={<WatchTooltip />} />
              <Line
                type="linear"
                dataKey="unsure"
                stroke={UNSURE_COLOR}
                strokeWidth={2}
                dot={{ r: 4, strokeWidth: 0, fill: UNSURE_COLOR }}
                activeDot={{ r: 5 }}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                type="linear"
                dataKey="confidence"
                stroke={CONFIDENCE_COLOR}
                strokeWidth={2}
                dot={{ r: 4, strokeWidth: 0, fill: CONFIDENCE_COLOR }}
                activeDot={{ r: 5 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        {/* The same numbers as a table, for screen readers. */}
        <div className={a.srOnly}>
          <table>
            <caption>{t("watchTitle")}</caption>
            <thead>
              <tr>
                <th scope="col">{overview("week")}</th>
                <th scope="col">{overview("total")}</th>
                <th scope="col">{t("lineUnsure")}</th>
                <th scope="col">{t("lineConfidence")}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  <td>{row.tests}</td>
                  <td>{row.unsure === null ? "–" : `${row.unsure}%`}</td>
                  <td>{row.confidence === null ? "–" : `${row.confidence}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </figure>
    </Panel>
  );
}
