"use client";

import { CloudDrizzle, Sun, Thermometer } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { useCurrentWeather } from "@/features/weather/hooks";

import s from "../health-buddy.module.css";

const SW = 1.75;

/** Today's three weather risks for this farm, from the Weather Risk Module, in one small row. */
export function RiskSignals({ farmId }: { farmId: string }) {
  const t = useTranslations("healthBuddy.risks");
  const weather = useCurrentWeather(farmId);
  const report = weather.data && weather.data.farmId === farmId ? weather.data : null;

  if (weather.isError) return null;

  const risks = report
    ? ([
        { key: "fungal", icon: CloudDrizzle, level: report.riskAssessment.fungalDiseaseRisk },
        { key: "heat", icon: Thermometer, level: report.riskAssessment.heatStressRisk },
        { key: "drought", icon: Sun, level: report.riskAssessment.droughtRisk },
      ] as const)
    : [];

  return (
    <section className={s.weather} aria-label={t("title")}>
      <span className={s.weatherLabel}>{t("title")}</span>
      {weather.isLoading && <span className={s.weatherLoading}>{t("loading")}</span>}
      {risks.map(({ key, icon: Icon, level }) => (
        <span key={key} className={s.riskPill} data-level={level}>
          <Icon strokeWidth={SW} aria-hidden="true" />
          {t(key)} <strong>{t(`level.${level}`)}</strong>
        </span>
      ))}
      <Link href="/weather" className={s.weatherLink}>
        {t("more")}
      </Link>
    </section>
  );
}
