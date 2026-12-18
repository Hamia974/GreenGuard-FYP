"use client";

import { ArrowRight, CloudOff, CloudRain, CloudSun, Droplets, Thermometer, Wind } from "lucide-react";
import Link from "next/link";
import { useFormatter, useMessages, useTranslations } from "next-intl";

import type { RiskLevel, WeatherReport } from "@/features/weather/types";
import { useAiText } from "@/lib/i18n/ai-text";
import { labelFor } from "@/lib/i18n/labels";

import styles from "../intel.module.css";
import { weatherRisks } from "../lib/home-status";
import { useCountUp } from "../lib/use-count-up";
import { Badge, SW } from "./intel";

/** Module 3's three levels as steps on one fixed scale. */
const LEVEL_STEPS: Record<RiskLevel, number> = { Low: 1, Moderate: 2, High: 3 };

interface WeatherPanelProps {
  hasFarm: boolean;
  report: WeatherReport | null | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

/**
 * The selected farm's weather beside the map, in two parts: today's
 * conditions as four equal readings, then the crop risks on Module 3's
 * Low / Moderate / High scale, with tomorrow's estimate below.
 */
export function WeatherPanel({ hasFarm, report, isLoading, isError, onRetry }: WeatherPanelProps) {
  const t = useTranslations("dashboard.weather");
  const tIntel = useTranslations("dashboard.intel.weather");
  const tUnits = useTranslations("units");
  const aiText = useAiText();
  const format = useFormatter();
  const messages = useMessages();
  const risks = weatherRisks(report);
  const temperature = useCountUp(report ? Math.round(report.weather.temperature) : null);
  const failed = hasFarm && !isLoading && (isError || !report);

  return (
    <section className={styles.weather} aria-labelledby="intel-weather-title">
      <header className={styles.panelHead}>
        <h2 id="intel-weather-title" className={styles.cardTitle}>
          {tIntel("title")}
        </h2>
        {report && (
          <Link href="/weather" className={styles.headLink}>
            {tIntel("more")}
            <ArrowRight strokeWidth={SW} className="rtl:-scale-x-100" aria-hidden="true" />
          </Link>
        )}
      </header>

      {!hasFarm && (
        <div className={styles.empty}>
          <CloudSun strokeWidth={SW} aria-hidden="true" />
          <p>{t("noFarm")}</p>
        </div>
      )}
      {hasFarm && isLoading && <div className={styles.skeleton} style={{ minHeight: 220 }} />}
      {failed && (
        <div className={styles.empty}>
          <CloudOff strokeWidth={SW} aria-hidden="true" />
          <p>{t("unavailable")}</p>
          <button type="button" className={styles.btnGlass} onClick={onRetry}>
            {t("retry")}
          </button>
        </div>
      )}

      {report && (
        <>
          <div>
            <p className={styles.subhead}>
              {tIntel("conditions")}
              <span>
                {tIntel("updated", {
                  time: format.dateTime(new Date(report.timestamp), { hour: "numeric", minute: "2-digit" }),
                })}
              </span>
            </p>
            <dl className={styles.metrics}>
              <div>
                <dt>
                  <Thermometer strokeWidth={SW} aria-hidden="true" />
                  {tIntel("temperature")}
                </dt>
                <dd>{tUnits("celsius", { value: temperature ?? 0 })}</dd>
              </div>
              <div>
                <dt>
                  <Droplets strokeWidth={SW} aria-hidden="true" />
                  {t("humidity")}
                </dt>
                <dd>{tUnits("percent", { value: Math.round(report.weather.humidity) })}</dd>
              </div>
              <div>
                <dt>
                  <Wind strokeWidth={SW} aria-hidden="true" />
                  {t("wind")}
                </dt>
                <dd>{tUnits("metersPerSecond", { value: report.weather.windSpeed })}</dd>
              </div>
              <div>
                <dt>
                  <CloudRain strokeWidth={SW} aria-hidden="true" />
                  {t("rain")}
                </dt>
                <dd>{tUnits("millimeters", { value: report.weather.rainfallLast7DaysMm })}</dd>
              </div>
            </dl>
          </div>

          <div>
            <p className={styles.subhead}>
              {tIntel("cropRisk")}
              <span aria-hidden="true">{tIntel("scale")}</span>
            </p>
            <ul className={styles.risks}>
              {risks.map((risk) => (
                <li key={risk.key} data-status={risk.status}>
                  <span className={styles.riskName}>{t(`risks.${risk.key}`)}</span>
                  <span
                    className={styles.riskTrack}
                    role="img"
                    aria-label={tIntel("stepOf", { step: LEVEL_STEPS[risk.level] })}
                  >
                    {[1, 2, 3].map((step) => (
                      <i key={step} data-on={step <= LEVEL_STEPS[risk.level]} />
                    ))}
                  </span>
                  <span className={styles.riskBadge}>
                    <Badge status={risk.status} label={labelFor(messages.weather.riskLevels, risk.level)} />
                  </span>
                  {/* Module 3's own reason for each level, in the farmer's language. */}
                  <p className={styles.riskReason} dir="auto" lang={aiText(risk.reason).lang}>
                    {aiText(risk.reason).text}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          {report.forecast && (
            <div className={styles.tomorrow}>
              <span className={styles.tomorrowLabel}>
                {tIntel("tomorrow")}
                <em>{tIntel("estimate")}</em>
              </span>
              <span>
                <Thermometer strokeWidth={SW} aria-hidden="true" />
                {tUnits("celsius", { value: Math.round(report.forecast.temperature) })}
              </span>
              <span>
                <Droplets strokeWidth={SW} aria-hidden="true" />
                {tUnits("percent", { value: Math.round(report.forecast.humidity) })}
              </span>
              <span>
                <CloudRain strokeWidth={SW} aria-hidden="true" />
                {tUnits("millimeters", { value: report.forecast.rainfallMm })}
              </span>
            </div>
          )}
        </>
      )}
    </section>
  );
}
