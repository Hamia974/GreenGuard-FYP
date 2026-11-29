"use client";

import { Droplets, FlaskConical, Info, Sun, TriangleAlert } from "lucide-react";
import { useFormatter, useMessages, useTranslations } from "next-intl";

import { Badge } from "@/features/dashboard/components/intel";
import type { Status } from "@/features/dashboard/lib/home-status";
import l from "@/features/leaf-test/leaf-intel.module.css";
import type { ComparisonMetric, Module2Result } from "@/features/module2/types";
import { labelFor } from "@/lib/i18n/labels";

import s from "../soil-intel.module.css";
import { NutrientChart } from "./nutrient-chart";

const SW = 1.75;

const LABEL_STATUS: Record<"good" | "moderate" | "poor", Status> = {
  good: "healthy",
  moderate: "watch",
  poor: "risk",
};
/** Module 2's own status for a reading. */
const METRIC_STATUS: Record<string, Status> = { ok: "healthy", moderate: "watch", critical: "risk" };

/** The soil score as a ring, coloured by the health label. */
function ScoreRing({ score, status }: { score: number | null; status: Status }) {
  const t = useTranslations("soilTest");
  const radius = 64;
  const length = 2 * Math.PI * radius;
  return (
    <div className={s.score}>
      <svg viewBox="0 0 150 150" aria-hidden="true">
        <circle className={s.scoreTrack} cx="75" cy="75" r={radius} />
        {score !== null && (
          <circle
            className={s.scoreFill}
            data-status={status}
            cx="75"
            cy="75"
            r={radius}
            strokeDasharray={length}
            strokeDashoffset={length * (1 - score / 100)}
          />
        )}
      </svg>
      <span className={s.scoreValue}>
        <b>{score ?? "—"}</b>
        <small>{t("profile.score")}</small>
      </span>
    </div>
  );
}

type ReadingKey = "ph" | "soilMoisture" | "light";
const READING_ICON = { ph: FlaskConical, soilMoisture: Droplets, light: Sun } as const;

const VERDICT_KEY = { tooLow: "low", good: "good", tooHigh: "high" } as const;

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

/** A point on the dial: f = 0 at the left end, 1 at the right end. */
const dialPoint = (f: number, radius: number) => {
  const angle = Math.PI * (1 - f);
  return [60 + radius * Math.cos(angle), 62 - radius * Math.sin(angle)] as const;
};
const dialArc = (from: number, to: number, radius = 48) => {
  const [x1, y1] = dialPoint(from, radius);
  const [x2, y2] = dialPoint(to, radius);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${radius} ${radius} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

/**
 * One meter reading as a small dial: the arc is split into this crop's zones
 * (too low, just right, too high; from Module 2's ideal range), a needle points
 * at the reading, the number sits in the middle and one short word says the
 * state. Nothing is added to Module 2's answer.
 */
function Reading({
  readingKey,
  unit,
  metric,
  shownAbove,
}: {
  readingKey: ReadingKey;
  unit: string;
  metric: ComparisonMetric;
  /** A note already shown in the report's Important box, so it is not repeated here. */
  shownAbove?: string;
}) {
  const t = useTranslations("soil.results.plain");
  const tResults = useTranslations("soil.results");
  const messages = useMessages();
  const format = useFormatter();
  const Icon = READING_ICON[readingKey];
  const [low, high] = metric.idealRange;
  const current = metric.current;
  const show = (value: number) =>
    format.number(value, value >= 10000 ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: 1 });

  let verdict: "tooLow" | "good" | "tooHigh" | null = null;
  if (current !== null && low !== null) {
    verdict = current < low ? "tooLow" : high !== null && current > high ? "tooHigh" : "good";
  }
  const status: Status =
    (metric.status && METRIC_STATUS[metric.status]) || (verdict === "good" ? "healthy" : "watch");
  const statusWord =
    metric.status && metric.status !== "ok"
      ? labelFor(messages.soil.results.metricStatuses, metric.status, metric.status)
      : null;

  // Zones along the dial: too low | just right | too high (no top zone when the range has no top).
  const hasHigh = high !== null;
  const zone = hasHigh ? 1 / 3 : 1 / 2;
  let at: number | null = null;
  if (current !== null && low !== null && verdict) {
    if (verdict === "tooLow") at = zone * clamp(current / low, 0.06, 0.94);
    else if (verdict === "good")
      at =
        zone +
        zone * (hasHigh && high > low ? clamp((current - low) / (high - low), 0.1, 0.9) : clamp((current - low) / low, 0.1, 0.9));
    else if (hasHigh) at = 2 * zone + zone * clamp((current - high) / high, 0.1, 0.9);
  }
  const gap = 0.012;
  const zones = hasHigh
    ? [
        { key: "low", from: 0, to: zone - gap },
        { key: "good", from: zone + gap, to: 2 * zone - gap },
        { key: "high", from: 2 * zone + gap, to: 1 },
      ]
    : [
        { key: "low", from: 0, to: zone - gap },
        { key: "good", from: zone + gap, to: 1 },
      ];
  const needle = at !== null ? dialPoint(at, 34) : null;
  const rangeText =
    low === null ? null : hasHigh ? `${show(low)}–${show(high)}${unit}` : t("orMore", { value: `${show(low)}${unit}` });
  const word = verdict ? t(`${readingKey}.${VERDICT_KEY[verdict]}`) : null;

  return (
    <li className={s.reading} title={t(`${readingKey}.help`)}>
      <span className={s.readingHead}>
        <Icon strokeWidth={SW} aria-hidden="true" />
        {t(`${readingKey}.name`)}
      </span>

      <span className={s.readingDial} dir="ltr" aria-hidden="true">
        <svg viewBox="0 0 120 70">
          {zones.map((part) => (
            <path key={part.key} className={s.dialZone} data-zone={part.key} d={dialArc(part.from, part.to)} />
          ))}
          {needle && (
            <>
              <line className={s.dialNeedle} x1="60" y1="62" x2={needle[0].toFixed(2)} y2={needle[1].toFixed(2)} />
              <circle className={s.dialHub} cx="60" cy="62" r="4" />
            </>
          )}
        </svg>
      </span>

      <b className={s.readingNumber} dir="ltr">
        {current !== null ? `${show(current)}${unit}` : tResults("notProvided")}
      </b>

      {word && (
        <span className={s.verdict} data-status={status}>
          {word}
          {metric.status === "critical" && ` · ${t("serious")}`}
        </span>
      )}

      {rangeText && (
        <span className={s.readingBest}>
          {t("bestShort")} <b dir="ltr">{rangeText}</b>
        </span>
      )}

      <span className={s.srOnly}>
        {[t(`${readingKey}.name`), current !== null ? `${show(current)}${unit}` : null, word, statusWord]
          .filter(Boolean)
          .join(" · ")}
      </span>

      {/* Module 2's own explanation, folded, unless the Important box already shows it. */}
      {metric.nutrientLockoutNote && metric.nutrientLockoutNote.trim() !== shownAbove?.trim() && (
        <details className={s.readingMore}>
          <summary>{t("whatThisMeans")}</summary>
          <p dir="auto">{metric.nutrientLockoutNote}</p>
        </details>
      )}
    </li>
  );
}

interface SoilReportProps {
  result: Module2Result;
  /** A line above the headline, e.g. "Soil test · farm · date". */
  eyebrow?: string;
  /** The farmer's answers, shown as small soil layers under the score. */
  answers?: string[];
  /** Buttons under the report's text (the soil test page only). */
  actions?: React.ReactNode;
}

/**
 * The soil report, the same wherever it is shown (the Soil test page and the
 * leaf test report): the score ring, Module 2's headline and the nutrient
 * risk graph, then the three meter readings in plain words, then Module 2's
 * own notes. Nothing is combined or invented.
 */
export function SoilReport({ result, eyebrow, answers, actions }: SoilReportProps) {
  const tResults = useTranslations("soil.results");
  const tPlain = useTranslations("soil.results.plain");
  const messages = useMessages();

  const eyebrowLine = eyebrow ? <p className={l.eyebrow}>{eyebrow}</p> : null;

  // The crop is not covered by the soil model: show the module's own message.
  if (!result.cropSupported || !result.module2a || !result.module2b) {
    return (
      <section className={s.resultCard} data-single="">
        <div className={s.resultCopy}>
          {eyebrowLine}
          <h2 className={s.headline}>{tResults("notSupportedTitle")}</h2>
          <p className={s.help} dir={result.message ? "auto" : undefined}>
            {result.message ?? tResults("notSupportedDescription")}
          </p>
          {actions}
        </div>
      </section>
    );
  }

  const notes = result.recommendationNotes;
  const label = result.overallSoilHealthLabel;
  const status: Status = label ? LABEL_STATUS[label] : "watch";
  const { ph, soilMoisture, light } = result.module2b;

  return (
    <div className={s.result}>
      {/* The answer first: score, label, Module 2's headline and its one action. */}
      <section className={s.summary} aria-label={tResults("soilHealth")}>
        <ScoreRing score={result.overallSoilHealthScore} status={status} />
        <div className={s.summaryText}>
          {eyebrow && (
            <p className={l.eyebrow} title={answers?.join(" · ")}>
              {[eyebrow, answers?.[0]].filter(Boolean).join(" · ")}
            </p>
          )}
          <div className={s.summaryLabel}>
            {label && <Badge status={status} label={labelFor(messages.soil.results.healthLabels, label)} />}
          </div>
          <h2 className={s.headline} dir={notes ? "auto" : undefined}>
            {notes ? notes.headline : tResults("soilHealth")}
          </h2>
          {/* The one action in Module 2's answer, shown once and in full. */}
          {notes?.soilConditionNote && (
            <div className={s.important}>
              <TriangleAlert strokeWidth={SW} aria-hidden="true" />
              <p dir="auto">
                <b>{tPlain("important")}</b> {notes.soilConditionNote}
              </p>
            </div>
          )}
          {/* Only when Module 2 found the answers unusual. */}
          {notes?.reliabilityNote && (
            <p className={s.reliability} dir="auto">
              <Info strokeWidth={SW} aria-hidden="true" />
              <span>{notes.reliabilityNote}</span>
            </p>
          )}
        </div>
        {actions && <div className={s.summaryActions}>{actions}</div>}
      </section>

      {/* Then the two things to look at, side by side. */}
      <div className={s.panels}>
        <section className={s.panel}>
          <NutrientChart module2a={result.module2a} notes={notes} />
        </section>
        <section className={s.panel} aria-labelledby="soil-readings-title">
          <h3 id="soil-readings-title" className={s.panelTitle}>
            {tPlain("title")}
          </h3>
          <ul className={s.readings}>
            <Reading readingKey="ph" unit="" metric={ph} shownAbove={notes?.soilConditionNote} />
            <Reading readingKey="soilMoisture" unit="%" metric={soilMoisture} shownAbove={notes?.soilConditionNote} />
            <Reading readingKey="light" unit=" lux" metric={light} shownAbove={notes?.soilConditionNote} />
          </ul>
        </section>
      </div>

      {notes?.caveat && (
        <p className={s.foot} dir="auto">
          {notes.caveat}
        </p>
      )}
    </div>
  );

}
