"use client";

import { useFormatter, useMessages, useTranslations } from "next-intl";

import { slugFromDisplayName } from "@/features/module1/components/disease-name";
import { labelFor } from "@/lib/i18n/labels";

import type { BuddyFarmDetail, Level } from "../api";
import type { ChartTab } from "./buddy-chart";

const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * The open tab of the Health buddy's graph, explained in words for the "Listen" button,
 * in the page's language: what the graph shows, how to read it, the newest point and how
 * it changed. Only the modules' own values are read out; nothing is added or judged.
 */
export function useChartSpeech(farm: BuddyFarmDetail, tab: ChartTab): string {
  const t = useTranslations("healthBuddy.chart");
  const format = useFormatter();
  const messages = useMessages();
  const { soil, weather, leaf, forecast } = farm.trends;

  const today = localDay(new Date().toISOString());
  const dayName = (iso: string) => {
    const day = localDay(iso);
    return day === today
      ? t("speak.today")
      : t("speak.onDay", { date: format.dateTime(new Date(`${day}T12:00:00`), { day: "numeric", month: "long" }) });
  };
  const level = (value: Level) => t(`speak.level.${value}`);
  const disease = (name: string) => labelFor(messages.diseases, slugFromDisplayName(name), name);

  const parts: string[] = [t(`speak.intro.${tab}`)];

  if (tab === "soil") {
    if (soil.length === 0) return `${parts[0]} ${t("empty.soil")}`;
    const latest = soil[soil.length - 1];
    const score = Math.round(latest.score);
    const band = score >= 80 ? "good" : score >= 50 ? "moderate" : "poor";
    parts.push(t("speak.soil.count", { count: soil.length }));
    parts.push(t("speak.soil.latest", { day: dayName(latest.at), score, band: t(`speak.band.${band}`) }));
    if (soil.length > 1) {
      const previous = Math.round(soil[soil.length - 2].score);
      const change = score > previous ? "up" : score < previous ? "down" : "same";
      parts.push(t(`speak.soil.${change}`, { previous }));
    }
  } else if (tab === "weather") {
    const checks = weather.filter((p) => p.fungal && p.heat && p.drought);
    if (checks.length === 0) return `${parts[0]} ${t("empty.weather")}`;
    const latest = checks[checks.length - 1];
    parts.push(
      t("speak.weather.latest", {
        day: dayName(latest.at),
        fungal: level(latest.fungal as Level),
        heat: level(latest.heat as Level),
        drought: level(latest.drought as Level),
      })
    );
    if (forecast?.risks && forecast.for_day > localDay(latest.at)) {
      const risks = forecast.risks;
      parts.push(
        t("speak.weather.tomorrow", {
          fungal: level(risks.fungal),
          heat: level(risks.heat),
          drought: level(risks.drought),
        })
      );
    }
  } else {
    if (leaf.length === 0) return `${parts[0]} ${t("empty.disease")}`;
    const latest = leaf[leaf.length - 1];
    parts.push(t("speak.disease.count", { count: leaf.length }));
    parts.push(
      latest.outcome === "disease_found" && latest.disease
        ? t("speak.disease.latestFound", { day: dayName(latest.at), disease: disease(latest.disease) })
        : t(`speak.disease.latest.${latest.outcome}`, { day: dayName(latest.at) })
    );
    const found = leaf.filter((p) => p.outcome === "disease_found" && p.disease);
    if (found.length > 0) {
      const names = [...new Set(found.map((p) => disease(p.disease as string)))];
      parts.push(t("speak.disease.found", { count: found.length, names: names.join(t("speak.separator")) }));
    }
  }

  return parts.join(" ");
}
