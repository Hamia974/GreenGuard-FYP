"use client";

import {
  ArrowRight,
  CloudOff,
  CloudRain,
  Droplets,
  DropletOff,
  Info,
  Minus,
  RefreshCw,
  ThermometerSun,
  TrendingDown,
  TrendingUp,
  Wind,
} from "lucide-react";
import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { ListenButton } from "@/components/listen-button";
import { weatherRisks, type RiskKey, type Status } from "@/features/dashboard/lib/home-status";
import { useCountUp } from "@/features/dashboard/lib/use-count-up";
import type { Farm } from "@/features/farms/types";
import { SatelliteMap } from "@/features/geo/satellite-map";
import { useAiText } from "@/lib/i18n/ai-text";
import type { RiskAssessment, RiskLevel, WeatherReport } from "@/features/weather/types";

import s from "../weather-intel.module.css";

const SW = 1.75;
const LEVEL_RANK: Record<RiskLevel, number> = { Low: 1, Moderate: 2, High: 3 };

const RISK_ICON: Record<RiskKey, typeof Droplets> = {
  fungal: Droplets,
  heat: ThermometerSun,
  drought: DropletOff,
};

/** The order the three risks are always shown in, so cards don't jump around. */
const RISK_ORDER: RiskKey[] = ["fungal", "heat", "drought"];

function levelFor(assessment: RiskAssessment, key: RiskKey): RiskLevel {
  if (key === "fungal") return assessment.fungalDiseaseRisk;
  if (key === "heat") return assessment.heatStressRisk;
  return assessment.droughtRisk;
}

/** Where a farmer can act on a risk: a leaf test for fungal disease, a soil test for drought. */
const RISK_ACTION: Partial<Record<RiskKey, { href: string; key: "leaf" | "soil" }>> = {
  fungal: { href: "/quick-scan", key: "leaf" },
  drought: { href: "/module2", key: "soil" },
};

interface WeatherViewProps {
  farm: Farm;
  report: WeatherReport;
  isChecking: boolean;
}

/** One farm's weather: today, what it means for the crops, and tomorrow. */
export function WeatherView({ farm, report, isChecking }: WeatherViewProps) {
  const t = useTranslations("weather.page");
  const aiText = useAiText();
  const tUnits = useTranslations("units");
  const risks = weatherRisks(report);
  const worst = risks[0];
  const temperature = useCountUp(Math.round(report.weather.temperature));
  const action = worst && worst.status !== "healthy" ? RISK_ACTION[worst.key] : undefined;
  const spoken = useSpokenWeather(farm, report);

  return (
    <div className={s.view}>
      <section className={s.hero} data-checking={isChecking || undefined} aria-labelledby="weather-today">
        <SatelliteMap
          className={s.heroMap}
          pins={[
            {
              id: farm.farmId,
              name: farm.farmName,
              lat: farm.latitude,
              lng: farm.longitude,
              status: worst?.status ?? "unknown",
              description: t("mapLabel", { farm: farm.farmName }),
            },
          ]}
          selectedId={farm.farmId}
          mode="farm"
          label={t("mapLabel", { farm: farm.farmName })}
        />
        <div className={s.heroShade} aria-hidden="true" />
        <span className={s.heroScan} aria-hidden="true" />

        <div className={s.today}>
          <p className={s.eyebrow} id="weather-today">
            {t("todayAt", { farm: farm.farmName })}
          </p>
          <p className={s.temp}>{tUnits("celsius", { value: temperature ?? 0 })}</p>
          <dl className={s.stats}>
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
                {t("rain7")}
              </dt>
              <dd>{tUnits("millimeters", { value: report.weather.rainfallLast7DaysMm })}</dd>
            </div>
          </dl>
        </div>

        <div className={s.verdict} data-status={worst?.status ?? "healthy"} role="status">
          <span className={s.verdictDot} aria-hidden="true" />
          <div className={s.verdictText}>
            <h2>
              {!worst || worst.status === "healthy"
                ? t("verdict.allLow")
                : t("verdict.risk", { risk: t(`riskNames.${worst.key}`), level: t(`levelWords.${worst.level}`) })}
            </h2>
            {!worst || worst.status === "healthy" ? (
              <p>{t("verdict.allLowText")}</p>
            ) : (
              <p dir="auto" lang={aiText(worst.reason).lang}>
                {aiText(worst.reason).text}
              </p>
            )}
          </div>
          <ListenButton text={spoken} className={`${s.checkButton} ${s.verdictListen}`} />
          {action && (
            <Link href={action.href} className={s.verdictAction}>
              {t(`actions.${action.key}`)}
              <ArrowRight strokeWidth={SW} className="rtl:-scale-x-100" aria-hidden="true" />
            </Link>
          )}
        </div>
      </section>

      <section aria-labelledby="weather-risks">
        <div className={s.sectionHead}>
          <h2 id="weather-risks" className={s.sectionTitle}>
            {t("risksTitle")}
          </h2>
          <p className={s.honest}>
            <Info strokeWidth={SW} aria-hidden="true" />
            {t("honest")}
          </p>
        </div>
        <ul className={s.risks}>
          {RISK_ORDER.map((key, index) => {
            const risk = risks.find((item) => item.key === key);
            if (!risk) return null;
            return (
              <RiskCard
                key={key}
                riskKey={key}
                level={risk.level}
                status={risk.status}
                reason={risk.reason}
                tomorrow={report.predictedRiskAssessment ? levelFor(report.predictedRiskAssessment, key) : null}
                index={index}
              />
            );
          })}
        </ul>
      </section>

      <section className={s.tomorrow} aria-labelledby="weather-tomorrow">
        <h2 id="weather-tomorrow" className={s.tomorrowTitle}>
          {t("tomorrowTitle")}
        </h2>
        {report.forecast ? (
          <dl className={s.tomorrowStats}>
            <div>
              <dt>{t("temperature")}</dt>
              <dd>{tUnits("celsius", { value: Math.round(report.forecast.temperature) })}</dd>
            </div>
            <div>
              <dt>{t("humidity")}</dt>
              <dd>{tUnits("percent", { value: Math.round(report.forecast.humidity) })}</dd>
            </div>
            <div>
              <dt>{t("rain")}</dt>
              <dd>{tUnits("millimeters", { value: report.forecast.rainfallMm })}</dd>
            </div>
          </dl>
        ) : (
          <p className={s.tomorrowNone}>{t("tomorrowUnavailable")}</p>
        )}
        {report.forecast && <p className={s.caveat}>{t("caveat")}</p>}
      </section>
    </div>
  );
}

/** What "Listen" reads: today, the verdict and tomorrow, in the page's language. */
function useSpokenWeather(farm: Farm, report: WeatherReport): string {
  const t = useTranslations("weather.page");
  const aiText = useAiText();
  const locale = useLocale();
  const worst = weatherRisks(report)[0];
  const allLow = !worst || worst.status === "healthy";
  const stop = locale === "ur" ? "۔" : ".";
  const sentence = (text: string) => (/[.!?۔؟]$/u.test(text.trim()) ? text.trim() : `${text.trim()}${stop}`);

  const parts = [
    t("spoken.today", {
      farm: farm.farmName,
      temp: Math.round(report.weather.temperature),
      humidity: Math.round(report.weather.humidity),
    }),
    allLow
      ? t("verdict.allLow")
      : t("verdict.risk", { risk: t(`riskNames.${worst.key}`), level: t(`levelWords.${worst.level}`) }),
  ];
  if (allLow) parts.push(t("verdict.allLowText"));
  else {
    // The reason only when it was put into the page's language ("en" marks one left in English),
    // so Urdu is never read with English words.
    const reason = aiText(worst.reason);
    if (!reason.lang || reason.lang === locale) parts.push(reason.text);
  }
  if (report.forecast) {
    parts.push(
      t("spoken.tomorrow", {
        temp: Math.round(report.forecast.temperature),
        humidity: Math.round(report.forecast.humidity),
        rain: report.forecast.rainfallMm,
      }),
    );
  }
  return parts.map(sentence).join(" ");
}

/** When the weather was checked, and a button to check it again. Sits in the page header. */
export function CheckAgain({ timestamp, isChecking, onCheck }: { timestamp: string; isChecking: boolean; onCheck: () => void }) {
  const t = useTranslations("weather.page");
  const format = useFormatter();
  return (
    <div className={s.check}>
      <span>{t("checkedAt", { time: format.dateTime(new Date(timestamp), { hour: "numeric", minute: "2-digit" }) })}</span>
      <button type="button" className={s.checkButton} onClick={onCheck} disabled={isChecking}>
        <RefreshCw strokeWidth={SW} data-spin={isChecking || undefined} aria-hidden="true" />
        {isChecking ? t("checking") : t("checkAgain")}
      </button>
    </div>
  );
}

interface RiskCardProps {
  riskKey: RiskKey;
  level: RiskLevel;
  status: Status;
  reason: string;
  tomorrow: RiskLevel | null;
  index: number;
}

function RiskCard({ riskKey, level, status, reason, tomorrow, index }: RiskCardProps) {
  const t = useTranslations("weather.page");
  const reasonText = useAiText()(reason);
  const Icon = RISK_ICON[riskKey];
  const change = tomorrow ? Math.sign(LEVEL_RANK[tomorrow] - LEVEL_RANK[level]) : 0;
  const TrendIcon = change > 0 ? TrendingUp : change < 0 ? TrendingDown : Minus;
  const trend = change > 0 ? "up" : change < 0 ? "down" : "same";

  return (
    <li className={s.risk} data-status={status} style={{ "--i": index } as React.CSSProperties}>
      <div className={s.riskHead}>
        <span className={s.riskIcon} aria-hidden="true">
          <Icon strokeWidth={SW} />
        </span>
        <h3>{t(`riskNames.${riskKey}`)}</h3>
        <span className={s.level}>{t(`levels.${level}`)}</span>
      </div>
      <span className={s.track} aria-hidden="true">
        {[1, 2, 3].map((step) => (
          <i key={step} data-on={step <= LEVEL_RANK[level] || undefined} />
        ))}
      </span>
      <p className={s.reason} dir="auto" lang={reasonText.lang}>
        {reasonText.text}
      </p>
      <p className={s.next}>
        {tomorrow ? (
          <>
            <TrendIcon strokeWidth={SW} aria-hidden="true" />
            {t("tomorrowRisk", { level: t(`levels.${tomorrow}`) })}
            <span>· {t(`trend.${trend}`)}</span>
          </>
        ) : (
          t("tomorrowRiskNone")
        )}
      </p>
    </li>
  );
}

/** Shown in place of the view when the check can't be made. */
export function WeatherProblem({ kind, onRetry }: { kind: "error" | "unavailable"; onRetry: () => void }) {
  const t = useTranslations("weather.page");
  return (
    <div className={s.problem} role="alert">
      <CloudOff strokeWidth={SW} aria-hidden="true" />
      <h2>{kind === "error" ? t("error.title") : t("unavailable.title")}</h2>
      <p>{kind === "error" ? t("error.text") : t("unavailable.text")}</p>
      <button type="button" className={s.checkButton} onClick={onRetry}>
        <RefreshCw strokeWidth={SW} aria-hidden="true" />
        {t("tryAgain")}
      </button>
    </div>
  );
}

/** Placeholder shapes while the weather is fetched. */
export function WeatherSkeleton() {
  return (
    <div className={s.view} aria-hidden="true">
      <div className={`${s.skeleton} ${s.skeletonHero}`} />
      <div className={s.risks}>
        {[0, 1, 2].map((key) => (
          <div key={key} className={`${s.skeleton} ${s.skeletonRisk}`} />
        ))}
      </div>
    </div>
  );
}
