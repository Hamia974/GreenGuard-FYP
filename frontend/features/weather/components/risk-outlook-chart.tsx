"use client";

import { ChartNoAxesColumn } from "lucide-react";
import { useTranslations } from "next-intl";

import type { RiskAssessment, RiskLevel } from "@/features/weather/types";

import s from "./risk-outlook-chart.module.css";

const LEVELS: RiskLevel[] = ["Low", "Moderate", "High"];
const LEVEL_STATUS: Record<RiskLevel, string> = { Low: "healthy", Moderate: "watch", High: "risk" };

interface RiskOutlookChartProps {
  now: RiskAssessment;
  /** The weather module's risk for tomorrow; absent on older records. */
  tomorrow: RiskAssessment | null;
}

/**
 * The three weather risks on one Low → Moderate → High scale: a filled dot
 * for now and a ring for tomorrow's forecast, each with its word beside it.
 * The levels are the weather module's own; nothing is computed here.
 */
export function RiskOutlookChart({ now, tomorrow }: RiskOutlookChartProps) {
  const t = useTranslations("weather");
  const tChart = useTranslations("weather.outlook");

  const rows: { key: string; name: string; now: RiskLevel; tomorrow: RiskLevel | null }[] = [
    {
      key: "fungal",
      name: t("risks.fungalDisease"),
      now: now.fungalDiseaseRisk,
      tomorrow: tomorrow?.fungalDiseaseRisk ?? null,
    },
    { key: "heat", name: t("risks.heatStress"), now: now.heatStressRisk, tomorrow: tomorrow?.heatStressRisk ?? null },
    { key: "drought", name: t("risks.drought"), now: now.droughtRisk, tomorrow: tomorrow?.droughtRisk ?? null },
  ];
  // Centre of a level's third of the scale, nudged so now and tomorrow never cover each other.
  const at = (level: RiskLevel) => (LEVELS.indexOf(level) * 2 + 1) * (100 / 6);

  return (
    <figure className={s.chart}>
      <figcaption className={s.head}>
        <span className={s.title}>
          <ChartNoAxesColumn strokeWidth={1.75} aria-hidden="true" />
          {tChart("title")}
        </span>
        <span className={s.text}>{tChart(tomorrow ? "text" : "textNow")}</span>
      </figcaption>

      <div className={s.legend} aria-hidden="true">
        <span>
          <i className={s.dotNow} />
          {tChart("now")}
        </span>
        {tomorrow && (
          <span>
            <i className={s.dotTomorrow} />
            {tChart("tomorrow")}
          </span>
        )}
      </div>

      <ul className={s.rows} aria-hidden="true">
        {rows.map((row) => (
          <li key={row.key}>
            <span className={s.name}>{row.name}</span>
            <span className={s.scale}>
              {LEVELS.map((level) => (
                <b key={level} data-status={LEVEL_STATUS[level]} />
              ))}
              <i
                className={s.dotNow}
                data-pair={row.tomorrow ? "" : undefined}
                style={{ insetInlineStart: `${at(row.now)}%` }}
                title={`${tChart("now")}: ${t(`riskLevels.${row.now}`)}`}
              />
              {row.tomorrow && (
                <i
                  className={s.dotTomorrow}
                  data-pair=""
                  style={{ insetInlineStart: `${at(row.tomorrow)}%` }}
                  title={`${tChart("tomorrow")}: ${t(`riskLevels.${row.tomorrow}`)}`}
                />
              )}
            </span>
            <span className={s.words}>
              {tChart("nowIs", { level: t(`riskLevels.${row.now}`) })}
              {row.tomorrow && (
                <>
                  <br />
                  {tChart("tomorrowIs", { level: t(`riskLevels.${row.tomorrow}`) })}
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
      <div className={s.axis} aria-hidden="true">
        <span />
        <span className={s.ticks}>
          {LEVELS.map((level) => (
            <span key={level}>{t(`riskLevels.${level}`)}</span>
          ))}
        </span>
        <span />
      </div>

      {/* The same levels as a table, for screen readers. */}
      <table className={s.srOnly}>
        <caption>{tChart("title")}</caption>
        <thead>
          <tr>
            <th scope="col">{tChart("riskColumn")}</th>
            <th scope="col">{tChart("now")}</th>
            {tomorrow && <th scope="col">{tChart("tomorrow")}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row">{row.name}</th>
              <td>{t(`riskLevels.${row.now}`)}</td>
              {row.tomorrow && <td>{t(`riskLevels.${row.tomorrow}`)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
