"use client";

import { useMessages, useTranslations } from "next-intl";

import type {
  Module2AResult,
  NutrientNote,
  RecommendationNotes,
} from "@/features/module2/types";
import { labelFor } from "@/lib/i18n/labels";

import s from "../soil-intel.module.css";

type Level = NutrientNote["level"];
type Nutrient = NutrientNote["nutrient"];

const LEVEL_STATUS: Record<Level, string> = {
  high: "risk",
  medium: "watch",
  low: "healthy",
};
const LEVEL_STEPS: Record<Level, number> = { low: 1, medium: 2, high: 3 };
const LEVEL_ORDER: Level[] = ["high", "medium", "low"];

interface Row {
  nutrient: Nutrient;
  level: Level;
  /** Module 2's own confidence, 0-100. */
  pct: number;
  why?: string;
}

interface NutrientChartProps {
  module2a: Module2AResult;
  /** Module 2's notes: they say which nutrients need attention. Older results have none. */
  notes: RecommendationNotes | null;
}

/**
 * The nutrients as a risk graph a farmer can read at a glance: each nutrient
 * has a three-step meter (Low, Medium, High), filled and coloured by Module
 * 2's own risk level, with the level in words. When Module 2 sent its notes,
 * the rows are grouped the way it grouped them: needs attention, looking fine.
 */
export function NutrientChart({ module2a, notes }: NutrientChartProps) {
  const t = useTranslations("soil.results.nutrientOverview");
  const tResults = useTranslations("soil.results");
  const messages = useMessages();

  const fromModel: Row[] = (
    [
      ["Nitrogen", module2a.nitrogenRisk],
      ["Phosphorus", module2a.phosphorusRisk],
      ["Potassium", module2a.potassiumRisk],
      ["Magnesium", module2a.magnesiumRisk],
      ["Zinc", module2a.zincRisk],
      ["Boron", module2a.boronRisk],
    ] as const
  ).map(([nutrient, risk]) => ({
    nutrient,
    level: risk.level,
    pct: Math.round(risk.confidence * 100),
  }));

  const fromNote = (note: NutrientNote): Row => ({
    nutrient: note.nutrient,
    level: note.level,
    pct: note.confidencePct,
    why: note.why,
  });
  const byLevel = (rows: Row[]) =>
    [...rows].sort(
      (a, b) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level),
    );

  const groups: { key: string; title: string | null; rows: Row[] }[] = notes
    ? [
        {
          key: "attention",
          title: tResults("needsAttention"),
          rows: notes.needsAttention.map(fromNote),
        },
        {
          key: "fine",
          title: tResults("lookingFine"),
          rows: notes.lookingFine.map(fromNote),
        },
      ].filter((group) => group.rows.length > 0)
    : [{ key: "all", title: null, rows: byLevel(fromModel) }];

  const name = (nutrient: Nutrient) =>
    labelFor(messages.soil.results.nutrients, nutrient);
  // Module 2 often gives every nutrient in a group the same reason: say it once.
  const sharedWhy = (rows: Row[]) => {
    const reasons = new Set(rows.map((row) => row.why?.trim()).filter(Boolean));
    return reasons.size === 1 && rows.every((row) => row.why?.trim())
      ? [...reasons][0]
      : null;
  };

  return (
    <figure className={s.chart}>
      <figcaption className={s.panelTitle}>{t("title")}</figcaption>

      {groups.map((group) => (
        <div key={group.key} className={s.group} data-group={group.key}>
          {group.title && (
            <p className={s.groupTitle}>
              {group.title} <span>{group.rows.length}</span>
            </p>
          )}
          {sharedWhy(group.rows) && (
            <p className={s.groupWhy} dir="auto">
              {t("why", { reason: sharedWhy(group.rows) ?? "" })}
            </p>
          )}
          <ul className={s.meters}>
            {group.rows.map((row) => (
              <li key={row.nutrient} title={t("sure", { value: row.pct })}>
                <span className={s.meterName}>{name(row.nutrient)}</span>
                <span
                  className={s.meter}
                  data-status={LEVEL_STATUS[row.level]}
                  aria-hidden="true"
                >
                  {[1, 2, 3].map((step) => (
                    <i
                      key={step}
                      data-on={step <= LEVEL_STEPS[row.level] ? "" : undefined}
                    />
                  ))}
                </span>
                <span
                  className={s.meterLevel}
                  data-status={LEVEL_STATUS[row.level]}
                >
                  {tResults(`riskLevels.${row.level}`)}
                </span>
                {/* Different reasons per nutrient: each under its own row. */}
                {row.why && !sharedWhy(group.rows) && (
                  <span className={s.meterWhy} dir="auto">
                    {t("why", { reason: row.why })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}

      {/* The same as a table, for screen readers. */}
      <div className={s.srOnly}>
        <table>
          <caption>{t("tableCaption")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("nutrientColumn")}</th>
              <th scope="col">{t("riskColumn")}</th>
              <th scope="col">{t("confidenceColumn")}</th>
            </tr>
          </thead>
          <tbody>
            {groups.flatMap((group) =>
              group.rows.map((row) => (
                <tr key={row.nutrient}>
                  <th scope="row">{name(row.nutrient)}</th>
                  <td>
                    {tResults(`riskLevels.${row.level}`)}
                    {group.title ? ` (${group.title})` : ""}
                  </td>
                  <td>
                    {t("sure", { value: row.pct })}
                    {row.why ? ` · ${row.why}` : ""}
                  </td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
