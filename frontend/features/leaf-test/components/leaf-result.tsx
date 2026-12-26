"use client";

import {
  Camera,
  ChevronDown,
  ChevronRight,
  CloudSun,
  Download,
  History,
  Info,
  RotateCcw,
  Sprout,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useFormatter, useLocale, useMessages, useTranslations } from "next-intl";
import { useState } from "react";

import { ListenButton } from "@/components/listen-button";

import { Badge } from "@/features/dashboard/components/intel";
import { weatherRisks, type Status } from "@/features/dashboard/lib/home-status";
import { DiseaseName } from "@/features/module1/components/disease-name";
import type { DiseasePredictionItem } from "@/features/module1/types";
import type { Prediction } from "@/features/predictions/types";
import { CurrentConditionsCard } from "@/features/weather/components/current-conditions-card";
import { ForecastCard } from "@/features/weather/components/forecast-card";
import { SoilReport } from "@/features/soil-test/components/soil-report";
import { RiskAssessmentCard } from "@/features/weather/components/risk-assessment-card";
import { RiskOutlookChart } from "@/features/weather/components/risk-outlook-chart";
import { labelFor } from "@/lib/i18n/labels";
import { printAsPdf } from "@/lib/print-pdf";

import r from "../report.module.css";
import { LeafHeatmap } from "./leaf-heatmap";
import { LeafGuide } from "./leaf-test-flow";

const SW = 1.75;

/** 0.8812 -> 88. Display rounding only; the API value is never recalculated. */
const percent = (confidence: number) => Math.round(confidence * 100);

/** Module 1's confidence put into plain words, for reading at a glance. */
function sureWords(value: number): { key: "very" | "quite" | "fairly" | "low" } {
  if (value >= 90) return { key: "very" };
  if (value >= 75) return { key: "quite" };
  if (value >= 50) return { key: "fairly" };
  return { key: "low" };
}

function Ranks({ items }: { items: DiseasePredictionItem[] }) {
  const tUnits = useTranslations("units");
  return (
    <ul className={r.ranks}>
      {items.map((item) => (
        <li key={item.classId}>
          <span className={r.rankName}>
            <DiseaseName displayName={item.displayName} disease={item.disease} />
          </span>
          <em>{tUnits("percent", { value: percent(item.confidence) })}</em>
          <span className={r.rankBar} aria-hidden="true">
            <i style={{ width: `${percent(item.confidence)}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

interface LeafResultProps {
  prediction: Prediction;
  farmName: string | undefined;
}

/**
 * One saved leaf test as an answer band: the photo and one plain sentence
 * across the top, coloured by the result; then three columns for how sure,
 * what else it could be, and what was saved with the test; the full soil and
 * weather details below. Nothing is combined or invented.
 */
export function LeafResult({ prediction, farmName }: LeafResultProps) {
  const t = useTranslations("leafTest.result");
  const tReport = useTranslations("report.sections.weather");
  const tActions = useTranslations("dashboard.actions");
  const tFarm = useTranslations("dashboard.farmStatus");
  const tLevels = useTranslations("dashboard.levels");
  const tTests = useTranslations("dashboard.intel.tests");
  const messages = useMessages();
  const format = useFormatter();
  const locale = useLocale();
  const [photoFailed, setPhotoFailed] = useState(false);
  // The soil and the weather report open from their own buttons; both start closed.
  const [open, setOpen] = useState({ soil: false, weather: false });
  const { disease, soilNutrient, weather } = prediction;
  const photo = photoFailed ? null : prediction.uploadedImage;

  const saved = new Date(prediction.createdAt);
  const date = format.dateTime(saved, { day: "numeric", month: "short", year: "numeric" });
  const time = format.dateTime(saved, { hour: "numeric", minute: "2-digit" });

  const main = disease?.status === "ok" ? disease.prediction : null;
  let status: Status = "watch";
  let kind: "diseased" | "healthy" | "uncertain" = "uncertain";
  if (main) {
    kind = main.isHealthy ? "healthy" : "diseased";
    status = main.isHealthy ? "healthy" : "risk";
  }
  const sure = main ? percent(main.confidence) : null;
  const words = sure !== null ? sureWords(sure) : null;
  const others = disease ? (main ? disease.top3.filter((item) => item.classId !== main.classId) : disease.top3) : [];
  const warnings = disease?.warnings.filter((code) => code.trim() !== "") ?? [];
  const message = disease?.message?.trim() || null;
  const cropName = disease ? labelFor(messages.crops, disease.detectedCrop) : null;
  const heatmap = disease?.heatmap ?? null;
  const heatmapItem = heatmap ? disease?.top3.find((item) => item.classId === heatmap.classId) : undefined;
  const crop = cropName ? cropName.toLowerCase() : null;

  const soilScore = soilNutrient?.overallSoilHealthScore ?? null;
  const [worst] = weatherRisks(weather);
  const weatherLine =
    worst && worst.status !== "healthy"
      ? tActions("weatherWorst", { risk: tFarm(`riskNames.${worst.key}`), level: tLevels(worst.level) })
      : weather
        ? tActions("weatherAllLow")
        : t("strip.weatherNone");

  // "Download as PDF": the browser's own save dialog, on a print layout of this
  // report (no navigation, light page). The file is named after the test.
  const downloadPdf = () => printAsPdf(t("pdfName", { date: saved.toISOString().slice(0, 10) }));

  let sentence: React.ReactNode = t("sentence.unavailable");
  if (main && !main.isHealthy) {
    sentence = t.rich(crop ? "sentence.diseased" : "sentence.diseasedNoCrop", {
      crop: crop ?? "",
      name: () => (
        <b>
          <DiseaseName displayName={main.displayName} disease={main.disease} />
        </b>
      ),
    });
  } else if (main) {
    sentence = t.rich(crop ? "sentence.healthy" : "sentence.healthyNoCrop", { crop: crop ?? "", ok: (chunks) => <b>{chunks}</b> });
  } else if (disease) {
    sentence = t.rich("sentence.uncertain", { unsure: (chunks) => <b>{chunks}</b> });
  }

  // What the farmer should do now, in the module's own terms. Nothing is advised beyond that.
  const nextLine =
    kind === "diseased" ? t("treatmentNote") : kind === "healthy" ? t("healthyNext") : disease ? t("uncertainHelp") : t("unavailableHelp");

  // "Listen": the same answer as plain sentences, in the page's language.
  const nameOf = (item: DiseasePredictionItem) => labelFor(messages.diseases, item.disease, item.displayName);
  let spokenAnswer = t("sentence.unavailable");
  if (main && !main.isHealthy) {
    spokenAnswer = t.markup(crop ? "sentence.diseased" : "sentence.diseasedNoCrop", { crop: crop ?? "", name: () => nameOf(main) });
  } else if (main) {
    spokenAnswer = t.markup(crop ? "sentence.healthy" : "sentence.healthyNoCrop", { crop: crop ?? "", ok: (chunks) => chunks });
  } else if (disease) {
    spokenAnswer = t.markup("sentence.uncertain", { unsure: (chunks) => chunks });
  }
  const spoken = [
    spokenAnswer,
    sure !== null ? t("sureLine", { value: sure }) : null,
    !main && disease && others.length > 0
      ? `${t("mayBe")}: ${others.map(nameOf).join(locale === "ur" ? "، " : ", ")}${locale === "ur" ? "۔" : "."}`
      : null,
    nextLine,
    ...warnings.map((code) => labelFor(messages.disease.warnings, code)),
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={r.report} data-status={status}>
      {/* ---------- 1 · The result: photo, the answer, how sure ---------- */}
      <section className={r.band} aria-labelledby="leaf-verdict">
        <div className={r.photo}>
          {photo ? (
            // Report photos come from the API's media storage, so a plain img is used.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt={t("photoAlt")} onError={() => setPhotoFailed(true)} />
          ) : (
            <div className={r.noPhoto}>
              <LeafGuide />
              <span>{t("noPhoto")}</span>
            </div>
          )}
        </div>

        <div className={r.answer}>
          <p className={r.eyebrow}>
            <span className={r.step} aria-hidden="true">
              1
            </span>
            {farmName ? t("eyebrow", { farm: farmName, date }) : t("eyebrowNoFarm", { date })}
          </p>
          {disease && (
            <div className={r.labelRow}>
              <Badge status={status} />
              <span className={r.kind}>{t(kind)}</span>
            </div>
          )}
          <h2 id="leaf-verdict" className={r.sentence}>
            {sentence}
          </h2>
          <p className={r.plain}>{disease ? t("onePhoto") : t("unavailableHelp")}</p>
          <ListenButton text={spoken} className={`${r.btnGlass} ${r.listen}`} />
        </div>

        <div className={r.sureBox} aria-label={t("sureTitle")}>
          <p className={r.label}>{t("sureTitle")}</p>
          {sure !== null && words ? (
            <>
              {/* A small dial filled to how sure; the number stays small inside it. */}
              <span className={r.gauge} aria-hidden="true">
                <svg viewBox="0 0 120 66">
                  <path className={r.gaugeTrack} d="M10 60 A50 50 0 0 1 110 60" pathLength={100} />
                  <path
                    className={r.gaugeFill}
                    d="M10 60 A50 50 0 0 1 110 60"
                    pathLength={100}
                    strokeDasharray={`${sure} 100`}
                  />
                </svg>
                <small>{sure}%</small>
              </span>
              <b className={r.sureWord}>{t(`sureWords.${words.key}`)}</b>
              <span className={r.srOnly}>{t("sureLine", { value: sure })}</span>
            </>
          ) : (
            <>
              <b className={r.sureWord}>{t("notSure")}</b>
              <p className={r.small}>{disease ? t("uncertainLine") : t("unavailable")}</p>
            </>
          )}
        </div>
      </section>

      {/* ---------- 2 · What to do now ---------- */}
      <section className={r.next} aria-labelledby="leaf-next">
        <h3 id="leaf-next" className={r.sectionTitle}>
          <span className={r.step} aria-hidden="true">
            2
          </span>
          {t("nextTitle")}
        </h3>
        <p className={r.nextLine}>
          <Info strokeWidth={SW} aria-hidden="true" />
          <span>{nextLine}</span>
        </p>
        {warnings.map((code) => (
          <p key={code} className={r.note} data-tone="warn">
            <TriangleAlert strokeWidth={SW} aria-hidden="true" />
            <span>{labelFor(messages.disease.warnings, code)}</span>
          </p>
        ))}
        {message && (
          <p className={r.note}>
            <Info strokeWidth={SW} aria-hidden="true" />
            <span dir="auto">
              <b>{t("note")}</b> {message}
            </span>
          </p>
        )}
        {prediction.isLegacyReport && (
          <p className={r.note}>
            <Info strokeWidth={SW} aria-hidden="true" />
            <span>{t("legacy")}</span>
          </p>
        )}
        <div className={r.nextActions} data-print="hide">
          {!main || warnings.length > 0 ? (
            <>
              <Link href="/quick-scan" className={r.btnPrimary}>
                <RotateCcw strokeWidth={SW} aria-hidden="true" />
                {t("retake")}
              </Link>
              <Link href="/quick-scan" className={r.btnGlass}>
                <Camera strokeWidth={SW} aria-hidden="true" />
                {t("checkAnother")}
              </Link>
            </>
          ) : (
            <Link href="/quick-scan" className={r.btnPrimary}>
              <Camera strokeWidth={SW} aria-hidden="true" />
              {t("checkAnother")}
            </Link>
          )}
          <button type="button" className={r.btnGlass} onClick={downloadPdf}>
            <Download strokeWidth={SW} aria-hidden="true" />
            {t("download")}
          </button>
        </div>
      </section>

      {/* ---------- 3 · More detail: other possibilities, about this test ---------- */}
      <section className={r.detail} aria-labelledby="leaf-detail">
        <h3 id="leaf-detail" className={r.sectionTitle}>
          <span className={r.step} aria-hidden="true">
            3
          </span>
          {t("detailTitle")}
        </h3>
        {photo && heatmap && (
          <LeafHeatmap photo={photo} heatmap={heatmap} item={heatmapItem} isAnswer={main?.classId === heatmap.classId} />
        )}
        <div className={r.detailGrid}>
          <div className={r.detailPart}>
            <p className={r.label}>{main ? t("alsoBe") : t("mayBe")}</p>
            {disease && others.length > 0 ? <Ranks items={others} /> : <p className={r.small}>{t("nothingElse")}</p>}
          </div>
          <div className={r.detailPart}>
            <p className={r.label}>{t("aboutTitle")}</p>
            <p className={r.small}>
              {[
                disease
                  ? disease.cropSource === "user"
                    ? t("cropByYou", { crop: cropName ?? "" })
                    : t("cropDetected", { crop: cropName ?? "" })
                  : null,
                t("savedAt", { time }),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <Link href="/history" className={r.textLink} data-print="hide">
              <History strokeWidth={SW} aria-hidden="true" />
              {t("allTests")}
              <ChevronRight className="rtl:-scale-x-100" strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* ---------- The soil and weather report saved with this test, each behind its own button ---------- */}
      <section className={r.associated} aria-labelledby="leaf-associated">
        <header className={r.assocHead}>
          <h2 id="leaf-associated" className={r.sectionTitle}>
            <span className={r.step} aria-hidden="true">
              4
            </span>
            {t("associated.title")}
          </h2>
          <p>{t("associated.text")}</p>
        </header>
        <div className={r.assocButtons} data-print="hide">
          <button
            type="button"
            className={r.assocButton}
            aria-expanded={open.soil}
            aria-controls="leaf-associated-soil-panel"
            onClick={() => setOpen((now) => ({ ...now, soil: !now.soil }))}
          >
            <span className={r.linkIcon}>
              <Sprout strokeWidth={SW} aria-hidden="true" />
            </span>
            <span className={r.linkText}>
              <strong>{t(open.soil ? "associated.hideSoil" : "associated.showSoil")}</strong>
              <span>{soilScore !== null ? tTests("soilScore", { value: soilScore }) : t("associated.noSoilShort")}</span>
            </span>
            <ChevronDown strokeWidth={SW} aria-hidden="true" className={r.assocChevron} />
          </button>
          <button
            type="button"
            className={r.assocButton}
            aria-expanded={open.weather}
            aria-controls="leaf-associated-weather-panel"
            onClick={() => setOpen((now) => ({ ...now, weather: !now.weather }))}
          >
            <span className={r.linkIcon}>
              <CloudSun strokeWidth={SW} aria-hidden="true" />
            </span>
            <span className={r.linkText}>
              <strong>{t(open.weather ? "associated.hideWeather" : "associated.showWeather")}</strong>
              <span>{weatherLine.charAt(0).toUpperCase() + weatherLine.slice(1)}</span>
            </span>
            <ChevronDown strokeWidth={SW} aria-hidden="true" className={r.assocChevron} />
          </button>
        </div>

        {/* Closed panels stay in the page (not shown) so a saved PDF still has both reports. */}
        <section
          id="leaf-associated-soil-panel"
          className={r.assocPanel}
          aria-labelledby="leaf-associated-soil"
          data-open={open.soil ? "" : undefined}
        >
          <h3 id="leaf-associated-soil">
            <Sprout strokeWidth={SW} aria-hidden="true" />
            {t("associated.soil")}
          </h3>
          {soilNutrient ? <SoilReport result={soilNutrient} /> : <p className={r.small}>{t("associated.noSoil")}</p>}
        </section>

        <section
          id="leaf-associated-weather-panel"
          className={r.assocPanel}
          aria-labelledby="leaf-associated-weather"
          data-open={open.weather ? "" : undefined}
        >
          <h3 id="leaf-associated-weather">
            <CloudSun strokeWidth={SW} aria-hidden="true" />
            {t("associated.weather")}
          </h3>
          {weather ? (
            <>
              <p className={r.assocLine}>
                {worst && worst.status !== "healthy"
                  ? t("associated.weatherWorst", {
                      risk: tFarm(`riskNames.${worst.key}`),
                      level: tLevels(worst.level),
                    })
                  : t("associated.weatherAllLow")}
              </p>
              <RiskOutlookChart now={weather.riskAssessment} tomorrow={weather.predictedRiskAssessment} />
              <div className={r.weatherGrid}>
                {/* Now: what the weather was when the leaf was checked. */}
                <section className={r.weatherPart} data-when="now" aria-labelledby="leaf-weather-now">
                  <header className={r.weatherPartHead}>
                    <h4 id="leaf-weather-now">{t("associated.nowTitle")}</h4>
                    <p>{t("associated.nowText")}</p>
                  </header>
                  <CurrentConditionsCard weather={weather.weather} />
                  <RiskAssessmentCard title={tReport("environmentalRisk")} assessment={weather.riskAssessment} />
                </section>

                {/* Tomorrow: the forecast, set apart so it is never read as today. */}
                <section className={r.weatherPart} data-when="tomorrow" aria-labelledby="leaf-weather-tomorrow">
                  <header className={r.weatherPartHead}>
                    <h4 id="leaf-weather-tomorrow">
                      {t("associated.tomorrowTitle")}
                      <span className={r.forecastTag}>{t("associated.tomorrowTag")}</span>
                    </h4>
                    <p>{t("associated.tomorrowText")}</p>
                  </header>
                  {weather.forecast ? (
                    <ForecastCard forecast={weather.forecast} predictedRiskAssessment={weather.predictedRiskAssessment} />
                  ) : (
                    <p className={r.small}>{t("associated.noForecast")}</p>
                  )}
                </section>
              </div>
            </>
          ) : (
            <p className={r.small}>{t("associated.noWeather")}</p>
          )}
        </section>
      </section>
    </div>
  );
}
