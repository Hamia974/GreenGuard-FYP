"use client";

import { Droplets, FlaskConical, Sun } from "lucide-react";
import { useFormatter, useMessages, useTranslations } from "next-intl";

import { Badge } from "@/features/dashboard/components/intel";
import type { Status } from "@/features/dashboard/lib/home-status";
import l from "@/features/leaf-test/leaf-intel.module.css";
import type { ComparisonMetric, Module2Result } from "@/features/module2/types";
import { labelFor } from "@/lib/i18n/labels";

import s from "../soil-intel.module.css";
import { NutrientChart } from "./nutrient-chart";
import { LAYER_COLORS, LAYER_KEYS } from "./soil-test-flow";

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

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

/**
 * One meter reading in plain words: what it measures, the number, whether it
 * is too low, good or too high for this crop, and a bar of those zones with
 * the reading marked. The zones are this crop's ideal range from Module 2.
 */
function Reading({ readingKey, unit, metric }: { readingKey: ReadingKey; unit: string; metric: ComparisonMetric }) {
  const t = useTranslations("soil.results.plain");
  const tResults = useTranslations("soil.results");
  const messages = useMessages();
  const format = useFormatter();
  const Icon = READING_ICON[readingKey];
  const [low, high] = metric.idealRange;
  const current = metric.current;
  const show = (value: number) => format.number(value, { maximumFractionDigits: 1 });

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

  // Zones: too low | good | too high (no "too high" when the range has no top).
  const hasHigh = high !== null;
  const zone = hasHigh ? 100 / 3 : 50;
  let at: number | null = null;
  if (current !== null && low !== null && verdict) {
    if (verdict === "tooLow") at = zone * clamp(current / low, 0.06, 0.94);
    else if (verdict === "good")
      at = zone + zone * (hasHigh && high > low ? clamp((current - low) / (high - low), 0.1, 0.9) : clamp((current - low) / low, 0.1, 0.9));
    else if (hasHigh) at = 2 * zone + zone * clamp((current - high) / high, 0.1, 0.9);
  }
  const rangeText =
    low === null ? null : hasHigh ? `${show(low)} – ${show(high)}${unit}` : t("orMore", { value: `${show(low)}${unit}` });

  return (
    <div className={s.reading}>
      <div className={s.readingHead}>
        <span className={s.readingIcon} aria-hidden="true">
          <Icon strokeWidth={SW} />
        </span>
        <span>
          <b>{t(`${readingKey}.name`)}</b>
          <small>{t(`${readingKey}.help`)}</small>
        </span>
      </div>

      <div className={s.readingValue}>
        <b dir="ltr">{current !== null ? `${show(current)}${unit}` : tResults("notProvided")}</b>
        {verdict && (
          <span className={s.verdict} data-status={status}>
            {t(verdict)}
            {statusWord && <small> · {statusWord}</small>}
          </span>
        )}
      </div>

      {low !== null && (
        <div className={s.zones} aria-hidden="true">
          <div className={s.zoneBar} data-high={hasHigh ? "" : undefined}>
            <i data-zone="low" />
            <i data-zone="good" />
            {hasHigh && <i data-zone="high" />}
            {at !== null && <span className={s.zoneMark} style={{ insetInlineStart: `${at}%` }} />}
          </div>
          <div className={s.zoneLabels} data-high={hasHigh ? "" : undefined}>
            <span>{t("tooLow")}</span>
            <span>
              {t("good")}
              {rangeText && <b dir="ltr"> {rangeText}</b>}
            </span>
            {hasHigh && <span>{t("tooHigh")}</span>}
          </div>
        </div>
      )}

      {rangeText && <p className={s.srOnly}>{t("best", { range: rangeText })}</p>}

      {metric.nutrientLockoutNote && (
        <p className={s.readingNote} dir="auto">
          {metric.nutrientLockoutNote}
        </p>
      )}
    </div>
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
  const t = useTranslations("soilTest");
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
      <section className={s.resultCard} aria-label={tResults("soilHealth")}>
        <div className={s.resultScore}>
          <ScoreRing score={result.overallSoilHealthScore} status={status} />
          {label && <Badge status={status} label={labelFor(messages.soil.results.healthLabels, label)} />}
          {answers && answers.length > 0 && (
            <ul className={s.layers} aria-label={t("profile.label")}>
              {answers.map((answer, index) => (
                <li key={LAYER_KEYS[index]}>
                  <i style={{ background: LAYER_COLORS[index] }} aria-hidden="true" />
                  <span dir="auto">{answer}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={s.resultCopy}>
          {eyebrowLine}
          <h2 className={s.headline} dir={notes ? "auto" : undefined}>
            {notes ? notes.headline : tResults("soilHealth")}
          </h2>

          {notes?.soilConditionNote && (
            <p className={l.note} dir="auto">
              <span>
                <b>{tResults("soilConditionTitle")}.</b> {notes.soilConditionNote}
              </span>
            </p>
          )}

          <NutrientChart module2a={result.module2a} notes={notes} />

          {actions}
        </div>
      </section>

      <section className={s.readings} aria-labelledby="soil-readings-title">
        <header className={s.readingsHead}>
          <h3 id="soil-readings-title">{tPlain("title")}</h3>
          <p>{tPlain("text")}</p>
        </header>
        <div className={s.conditions}>
          <Reading readingKey="ph" unit="" metric={ph} />
          <Reading readingKey="soilMoisture" unit="%" metric={soilMoisture} />
          <Reading readingKey="light" unit=" lux" metric={light} />
        </div>
      </section>

      {notes && (
        <p className={s.foot} dir="auto">
          {[notes.reliabilityNote, notes.caveat].filter(Boolean).join(" ")}
        </p>
      )}
    </div>
  );
}
