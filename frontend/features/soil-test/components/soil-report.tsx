"use client";

import { Info, TriangleAlert } from "lucide-react";
import { useFormatter, useMessages, useTranslations } from "next-intl";

import { Badge } from "@/features/dashboard/components/intel";
import type { Status } from "@/features/dashboard/lib/home-status";
import l from "@/features/leaf-test/leaf-intel.module.css";
import type { ComparisonMetric, Module2Result } from "@/features/module2/types";
import { useAiText } from "@/lib/i18n/ai-text";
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
const VERDICT_KEY = { tooLow: "low", good: "good", tooHigh: "high" } as const;

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

/**
 * One meter reading as a plain row: name, number and one word, then a thin
 * line with this crop's best range marked (from Module 2's ideal range) and a
 * dot at the reading. Nothing is added to Module 2's answer.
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
  const aiText = useAiText();
  const messages = useMessages();
  const format = useFormatter();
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
  // The best range on the line: the middle third (or the right half when there is no top).
  const best = hasHigh ? { from: zone, to: 2 * zone } : { from: zone, to: 1 };
  const rangeText =
    low === null ? null : hasHigh ? `${show(low)}–${show(high)}${unit}` : t("orMore", { value: `${show(low)}${unit}` });
  const word = verdict ? t(`${readingKey}.${VERDICT_KEY[verdict]}`) : null;

  return (
    <li className={s.reading} title={t(`${readingKey}.help`)}>
      <div className={s.readingTop}>
        <span className={s.readingName}>{t(`${readingKey}.name`)}</span>
        <b className={s.readingNumber} dir="ltr">
          {current !== null ? `${show(current)}${unit}` : tResults("notProvided")}
        </b>
        {word && (
          <span className={s.readingWord} data-status={status}>
            {word}
            {metric.status === "critical" && ` · ${t("serious")}`}
          </span>
        )}
      </div>

      {low !== null && (
        <span className={s.line} dir="ltr" aria-hidden="true">
          <i style={{ left: `${best.from * 100}%`, width: `${(best.to - best.from) * 100}%` }} />
          {at !== null && <b data-status={status} style={{ left: `${at * 100}%` }} />}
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
          <p dir="auto" lang={aiText(metric.nutrientLockoutNote).lang}>
            {aiText(metric.nutrientLockoutNote).text}
          </p>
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
  const aiText = useAiText();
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
          <h2 className={s.headline} dir={notes ? "auto" : undefined} lang={notes ? aiText(notes.headline).lang : undefined}>
            {notes ? aiText(notes.headline).text : tResults("soilHealth")}
          </h2>
          {/* The one action in Module 2's answer, shown once and in full. */}
          {notes?.soilConditionNote && (
            <div className={s.important}>
              <TriangleAlert strokeWidth={SW} aria-hidden="true" />
              <p dir="auto">
                <b>{tPlain("important")}</b>{" "}
                <span lang={aiText(notes.soilConditionNote).lang}>{aiText(notes.soilConditionNote).text}</span>
              </p>
            </div>
          )}
          {/* Only when Module 2 found the answers unusual. */}
          {notes?.reliabilityNote && (
            <p className={s.reliability} dir="auto">
              <Info strokeWidth={SW} aria-hidden="true" />
              <span lang={aiText(notes.reliabilityNote).lang}>{aiText(notes.reliabilityNote).text}</span>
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
        <p className={s.foot} dir="auto" lang={aiText(notes.caveat).lang}>
          {aiText(notes.caveat).text}
        </p>
      )}
    </div>
  );

}
