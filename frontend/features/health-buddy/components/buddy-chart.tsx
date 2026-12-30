"use client";

import Link from "next/link";
import { useFormatter, useMessages, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ListenButton } from "@/components/listen-button";
import l from "@/features/leaf-test/leaf-intel.module.css";
import { slugFromDisplayName } from "@/features/module1/components/disease-name";
import { labelFor } from "@/lib/i18n/labels";

import type { BuddyFarmDetail, Level } from "../api";
import s from "./buddy-chart.module.css";
import { useChartSpeech } from "./use-chart-speech";

export type ChartTab = "soil" | "weather" | "disease";
const TABS: ChartTab[] = ["soil", "weather", "disease"];

/*
 * Every tab reads the same way: up is good, down is bad, and the faint background says
 * which band a point is in (green, amber, red).
 */
// The soil module's own bands for its health score (80+ good, 50-79 moderate, under 50 poor).
const SOIL_BANDS = [
  { key: "good", from: 80, to: 100, color: "var(--healthy)" },
  { key: "moderate", from: 50, to: 80, color: "var(--watch)" },
  { key: "poor", from: 0, to: 50, color: "var(--risk)" },
] as const;
const soilBand = (score: number) => (score >= 80 ? SOIL_BANDS[0] : score >= 50 ? SOIL_BANDS[1] : SOIL_BANDS[2]);
// Three steps for weather risk and leaf results, best at the top.
const STEP_BANDS = [
  { from: 2.5, to: 3.5, color: "var(--healthy)" },
  { from: 1.5, to: 2.5, color: "var(--watch)" },
  { from: 0.5, to: 1.5, color: "var(--risk)" },
] as const;
const OUTCOMES = [
  { key: "healthy", v: 3, color: "var(--healthy)" },
  { key: "could_not_tell", v: 2, color: "var(--watch)" },
  { key: "disease_found", v: 1, color: "var(--risk)" },
] as const;
const LEVEL_V: Record<Level, number> = { Low: 3, Moderate: 2, High: 1 };
const LEVELS: Level[] = ["Low", "Moderate", "High"];
// The ring around each point: the page's ground (light mode sets --buddy-ground).
const GROUND = "var(--buddy-ground, #121a10)";
// The weather module's three risks, each its own colour (checked for colour-blind separation),
// nudged apart a little so equal levels never hide one another.
const RISKS = [
  { key: "fungal", color: "#3d9ee0", nudge: 0.12 },
  { key: "heat", color: "#c98a2e", nudge: 0 },
  { key: "drought", color: "#9479e8", nudge: -0.12 },
] as const;
type RiskKey = (typeof RISKS)[number]["key"];

type Row = {
  key: string;
  day: string;
  v?: number;
  text?: string;
  color?: string;
  forecast?: boolean;
  levels?: Record<RiskKey, Level>;
  [series: string]: unknown;
};

const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * What the Health buddy has seen on this farm, one tab per module, each a line from left
 * (oldest) to right (newest):
 *   Soil     the soil module's health score of each soil test, on its good / moderate / poor bands;
 *   Weather  the three risks the weather module predicted at each check, and its prediction for
 *            tomorrow, dashed;
 *   Disease  each leaf test's result, healthy at the top, disease found at the bottom.
 * Values are the modules' own. During a check the graph follows the agent: it opens what is
 * being read and the new point pulses.
 */
export function BuddyChart({
  farm,
  initialTab = "weather",
  focus = null,
  focusAt = 0,
  fresh = null,
  bare = false,
}: {
  farm: BuddyFarmDetail;
  initialTab?: ChartTab;
  /** The tab the agent is reading right now, or the one asked for from the agent. */
  focus?: ChartTab | null;
  /** Changes each time the same tab is asked for again (a click on the agent). */
  focusAt?: number;
  /** The tab whose newest point the agent has just read. */
  fresh?: ChartTab | null;
  /** Drawn inside another card: no box of its own. */
  bare?: boolean;
}) {
  const t = useTranslations("healthBuddy.chart");
  const format = useFormatter();
  const messages = useMessages();
  const [tab, setTab] = useState<ChartTab>(initialTab);
  const { soil, weather, leaf, forecast } = farm.trends;
  // The open tab explained aloud; a new tab stops the old explanation.
  const spoken = useChartSpeech(farm, tab);

  useEffect(() => {
    if (focus) setTab(focus);
  }, [focus, focusAt]);

  const today = localDay(new Date().toISOString());
  const dayName = (day: string, ahead = false) =>
    ahead && day > today
      ? t("tomorrow")
      : day === today
        ? t("today")
        : format.dateTime(new Date(`${day}T12:00:00`), { day: "numeric", month: "short" });

  let rows: Row[];
  if (tab === "soil") {
    rows = soil.map((p) => ({
      key: p.at,
      day: localDay(p.at),
      v: p.score,
      text: String(Math.round(p.score)),
      color: soilBand(p.score).color,
    }));
  } else if (tab === "disease") {
    rows = leaf.map((p) => {
      const outcome = OUTCOMES.find((o) => o.key === p.outcome) ?? OUTCOMES[1];
      return {
        key: p.at,
        day: localDay(p.at),
        v: outcome.v,
        // The disease in the page's language (the module sends its English name).
        text: p.disease
          ? labelFor(messages.diseases, slugFromDisplayName(p.disease), p.disease)
          : t(`outcome.${outcome.key}`),
        color: outcome.color,
      };
    });
  } else {
    rows = weather
      .filter((p) => p.fungal && p.heat && p.drought)
      .map((p) => {
        const levels = { fungal: p.fungal, heat: p.heat, drought: p.drought } as Record<RiskKey, Level>;
        const row: Row = { key: p.at, day: localDay(p.at), levels };
        for (const risk of RISKS) row[risk.key] = LEVEL_V[levels[risk.key]] + risk.nudge;
        return row;
      });
    // Tomorrow's prediction, dashed on from the newest check.
    const lastRow = rows[rows.length - 1];
    if (lastRow && forecast?.risks && forecast.for_day > lastRow.day) {
      const levels = forecast.risks;
      const ahead: Row = { key: "forecast", day: forecast.for_day, forecast: true, levels };
      for (const risk of RISKS) {
        lastRow[`f_${risk.key}`] = lastRow[risk.key];
        ahead[`f_${risk.key}`] = LEVEL_V[levels[risk.key]] + risk.nudge;
      }
      rows.push(ahead);
    }
  }

  const isWeather = tab === "weather";
  const measured = rows.filter((row) => !row.forecast);
  const latest = measured[measured.length - 1];
  const values = rows.map((row) => row.v ?? 0);
  const low = Math.min(...values);
  const high = Math.max(...values);
  // Leaf tests: the newest result and every disease found (the axis already names the rest).
  // Soil: every score while there are few, then the newest, highest and lowest.
  const labelled = (row: Row) =>
    tab === "disease"
      ? row === latest || row.v === 1
      : rows.length <= 8 || row === latest || row.v === low || row.v === high;
  // Dates under the line: about seven, counted back from the right so the newest always shows.
  const step = Math.ceil(rows.length / 7);
  const ticks = rows.filter((_, i) => (rows.length - 1 - i) % step === 0).map((row) => row.key);
  const rowOf = (key: string) => rows.find((row) => row.key === key);
  const justRead = fresh === tab;

  // Labels that would run into each other on a narrow graph (a phone): keep the newest,
  // then, going left, each one that still has room. The others stay in the tooltip.
  type Point = { x?: number | null; payload?: Row };
  const roomy = new WeakMap<readonly Point[], Set<number>>();
  const fitting = (points: readonly Point[]) => {
    let kept = roomy.get(points);
    if (kept) return kept;
    kept = new Set<number>();
    let leftEdge = Infinity;
    for (let i = points.length - 1; i >= 0; i--) {
      const { x, payload: row } = points[i];
      if (x == null || !row || row.v === undefined || !row.text || !labelled(row)) continue;
      // About one character of the 13 px label (15 px for the newest), plus a gap.
      const half = (row.text.length * (row === latest ? 8.4 : 7.2)) / 2 + 4;
      if (x + half <= leftEdge) {
        kept.add(i);
        leftEdge = x - half;
      }
    }
    roomy.set(points, kept);
    return kept;
  };

  // Soil and leaf points: their band's colour, the newest labelled (and pulsing when just read).
  const Dot = (props: { cx?: number; cy?: number; payload?: Row; index?: number; points?: readonly Point[] }) => {
    const { cx = 0, cy = 0, payload, index, points } = props;
    if (!payload || payload.v === undefined) return <g key={index} />;
    const newest = payload === latest;
    const color = payload.color ?? "var(--ink)";
    const hasRoom = !points || index === undefined || fitting(points).has(index);
    return (
      <g key={`${index}-${payload.key}`}>
        {newest && justRead && <circle cx={cx} cy={cy} r={8} className={s.pulse} style={{ stroke: color }} />}
        <circle cx={cx} cy={cy} r={newest ? 6 : 5} className={s.dot} style={{ fill: color }} strokeWidth={2} />
        {labelled(payload) && hasRoom && payload.text && (
          <text x={cx} y={cy - 14} textAnchor="middle" className={newest ? s.valueNow : s.value}>
            {payload.text}
          </text>
        )}
      </g>
    );
  };
  // Weather points: the risk's colour; tomorrow's as a hollow ring.
  const riskDot = (color: string, dashed: boolean) =>
    function RiskDot(props: { cx?: number; cy?: number; payload?: Row; index?: number }) {
      const { cx = 0, cy = 0, payload, index } = props;
      if (!payload || (dashed ? !payload.forecast : payload.forecast)) return <g key={index} />;
      const newest = payload === latest;
      return (
        <g key={`${index}-${payload.key}`}>
          {newest && justRead && <circle cx={cx} cy={cy} r={7} className={s.pulse} style={{ stroke: color }} />}
          <circle
            cx={cx}
            cy={cy}
            r={4.5}
            style={dashed ? { fill: GROUND, stroke: color } : { fill: color, stroke: GROUND }}
            strokeWidth={2}
          />
        </g>
      );
    };

  const bands = tab === "soil" ? SOIL_BANDS : STEP_BANDS;

  return (
    <section className={bare ? `${s.card} ${s.bare}` : s.card} aria-labelledby="buddy-chart">
      <header className={s.head}>
        <h2 id="buddy-chart" className={s.title}>
          {t("title")}
          {justRead && <span className={s.fresh}>{t("justRead")}</span>}
        </h2>
        <div className={s.tabs} role="tablist" aria-label={t("title")}>
          {TABS.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={s.tab}
              onClick={() => setTab(key)}
            >
              {t(`tabs.${key}`)}
            </button>
          ))}
        </div>
      </header>

      <div className={s.subRow}>
        <p className={s.sub}>{t(`sub.${tab}`)}</p>
        {isWeather && measured.length > 0 && (
          <ul className={s.legend}>
            {RISKS.map((risk) => (
              <li key={risk.key} style={{ "--series": risk.color } as React.CSSProperties}>
                {t(`risks.${risk.key}`)}
              </li>
            ))}
          </ul>
        )}
        <ListenButton key={tab} text={spoken} className={`${l.btnGlass} ${s.listen}`} />
      </div>

      {measured.length === 0 ? (
        <div className={s.empty}>
          <p>{t(`empty.${tab}`)}</p>
          {tab !== "weather" && <Link href={tab === "soil" ? "/module2" : "/quick-scan"}>{t(`start.${tab}`)}</Link>}
        </div>
      ) : (
        <>
          <div className={s.chart}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows} margin={{ top: 24, right: 36, bottom: 4, left: 8 }}>
                {bands.map((b) => (
                  <ReferenceArea
                    key={b.from}
                    y1={b.from}
                    y2={b.to}
                    fill={b.color}
                    fillOpacity={0.08}
                    stroke="none"
                    ifOverflow="hidden"
                  />
                ))}
                <XAxis
                  dataKey="key"
                  ticks={ticks}
                  interval={0}
                  tickFormatter={(key: string) => {
                    const row = rowOf(key);
                    return row ? dayName(row.day, row.forecast) : "";
                  }}
                  tick={{ fill: "var(--buddy-axis-text, rgba(238,242,230,0.65))", fontSize: 13 }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--buddy-axis-line, rgba(238,242,230,0.14))" }}
                />
                <YAxis
                  domain={tab === "soil" ? [0, 100] : [0.5, 3.5]}
                  ticks={tab === "soil" ? [90, 65, 25] : [3, 2, 1]}
                  tickFormatter={(v: number) =>
                    tab === "soil"
                      ? t(`band.${soilBand(v).key}`)
                      : isWeather
                        ? t(`level.${LEVELS[3 - v]}`)
                        : t(`outcome.${OUTCOMES.find((o) => o.v === v)?.key ?? "could_not_tell"}`)
                  }
                  tick={{ fill: "var(--buddy-axis-text, rgba(238,242,230,0.7))", fontSize: 12, fontWeight: 600 }}
                  tickLine={false}
                  axisLine={false}
                  width={tab === "soil" ? 74 : 100}
                />
                <Tooltip
                  cursor={{ stroke: "var(--buddy-axis-line, rgba(238,242,230,0.2))" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as Row;
                    return (
                      <div className={s.tip}>
                        <p className={s.tipDay}>
                          {dayName(row.day, row.forecast)}
                          {row.forecast && ` · ${t("forecast")}`}
                        </p>
                        {row.levels ? (
                          RISKS.map((risk) => (
                            <p
                              key={risk.key}
                              className={s.tipRisk}
                              style={{ "--series": risk.color } as React.CSSProperties}
                            >
                              {t(`risks.${risk.key}`)}: <strong>{t(`level.${row.levels![risk.key]}`)}</strong>
                            </p>
                          ))
                        ) : (
                          <p>
                            <strong>{row.text}</strong>
                            {tab === "soil" && row.v !== undefined && ` / 100 · ${t(`band.${soilBand(row.v).key}`)}`}
                          </p>
                        )}
                      </div>
                    );
                  }}
                />
                {isWeather ? (
                  RISKS.flatMap((risk) => [
                    <Line
                      key={risk.key}
                      type="linear"
                      dataKey={risk.key}
                      stroke={risk.color}
                      strokeWidth={2}
                      dot={riskDot(risk.color, false)}
                      activeDot={false}
                      isAnimationActive={false}
                    />,
                    <Line
                      key={`f_${risk.key}`}
                      type="linear"
                      dataKey={`f_${risk.key}`}
                      stroke={risk.color}
                      strokeOpacity={0.7}
                      strokeWidth={2}
                      strokeDasharray="4 5"
                      dot={riskDot(risk.color, true)}
                      activeDot={false}
                      isAnimationActive={false}
                    />,
                  ])
                ) : (
                  <Line
                    type="linear"
                    dataKey="v"
                    stroke="var(--buddy-line, rgba(238,242,230,0.55))"
                    strokeWidth={2}
                    dot={Dot}
                    activeDot={false}
                    isAnimationActive={false}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
          {measured.length === 1 && <p className={s.note}>{t(`one.${tab}`)}</p>}

          {/* For screen readers. A table ignores sr-only's 1px size, so the div holds it. */}
          <div className="sr-only">
            <table>
              <caption>{t("table")}</caption>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key}>
                    <th scope="row">
                      {dayName(row.day, row.forecast)}
                      {row.forecast && ` (${t("forecast")})`}
                    </th>
                    <td>
                      {row.levels
                        ? RISKS.map((risk) => `${t(`risks.${risk.key}`)}: ${t(`level.${row.levels![risk.key]}`)}`).join(
                            ", ",
                          )
                        : row.text}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
