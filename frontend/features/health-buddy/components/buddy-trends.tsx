"use client";

import { CalendarCheck2, CloudSun, FlaskConical, Leaf } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import type { BuddyFarmDetail, Level } from "../api";
import s from "../health-buddy.module.css";

const SW = 1.75;
const LEVELS: Level[] = ["Low", "Moderate", "High"];

/** What the Health buddy has been watching on this farm: four small charts, all from real records. */
export function BuddyTrends({ farm }: { farm: BuddyFarmDetail }) {
  const t = useTranslations("healthBuddy.trends");
  const { watch, weather, soil, leaf } = farm.trends;

  return (
    <section className={s.trends} aria-labelledby="buddy-trends">
      <h2 id="buddy-trends" className={s.trendsTitle}>
        {t("title")}
      </h2>
      <div className={s.trendGrid}>
        <WatchLog watch={watch} />
        <WeatherTrend weather={weather} />
        <SoilTrend soil={soil} />
        <LeafTrend leaf={leaf} />
      </div>
    </section>
  );
}

function Panel({
  icon: Icon,
  title,
  note,
  children,
}: {
  icon: typeof Leaf;
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <article className={s.panel}>
      <header className={s.panelHead}>
        <Icon strokeWidth={SW} aria-hidden="true" />
        <h3>{title}</h3>
      </header>
      {children}
      {note && <p className={s.panelNote}>{note}</p>}
    </article>
  );
}

/** The last 14 days: one dot each - alert, checked and fine, or no check. */
function WatchLog({ watch }: { watch: BuddyFarmDetail["trends"]["watch"] }) {
  const t = useTranslations("healthBuddy.trends");
  const format = useFormatter();
  const alerts = watch.filter((day) => day.status === "needs_look").length;
  const checked = watch.filter((day) => day.status !== "none").length;

  return (
    <Panel icon={CalendarCheck2} title={t("watch.title")} note={t("watch.note", { checked, alerts })}>
      <ol className={s.watch}>
        {watch.map((day, index) => {
          const date = new Date(`${day.day}T12:00:00`);
          const label = format.dateTime(date, { weekday: "short", day: "numeric", month: "short" });
          return (
            <li key={day.day} data-status={day.status} data-today={index === watch.length - 1 || undefined}>
              <span className={s.watchDot} title={`${label}: ${t(`watch.${day.status}`)}`} />
              <span className={s.watchDay} aria-hidden="true">
                {format.dateTime(date, { weekday: "narrow" })}
              </span>
              <span className="sr-only">
                {label}: {t(`watch.${day.status}`)}
              </span>
            </li>
          );
        })}
      </ol>
      <ul className={s.legend} aria-hidden="true">
        <li data-status="needs_look">{t("watch.needs_look")}</li>
        <li data-status="clear">{t("watch.clear")}</li>
        <li data-status="none">{t("watch.none")}</li>
      </ul>
    </Panel>
  );
}

/** Fungal, heat and drought on each day it checked: a strip of coloured cells per risk. */
function WeatherTrend({ weather }: { weather: BuddyFarmDetail["trends"]["weather"] }) {
  const t = useTranslations("healthBuddy.trends");
  const tRisk = useTranslations("healthBuddy.risks");
  const format = useFormatter();

  return (
    <Panel icon={CloudSun} title={t("weather.title")} note={t("weather.note")}>
      {weather.length === 0 ? (
        <p className={s.panelEmpty}>{t("weather.empty")}</p>
      ) : (
        <div className={s.strips}>
          {(["fungal", "heat", "drought"] as const).map((key) => (
            <div key={key} className={s.strip}>
              <span className={s.stripName}>{tRisk(key)}</span>
              <ol className={s.cells}>
                {weather.map((point) => (
                  <li
                    key={point.at}
                    data-level={point[key]}
                    title={`${format.dateTime(new Date(point.at), { day: "numeric", month: "short" })}: ${tRisk(`level.${point[key]}`)}`}
                  >
                    <span className="sr-only">
                      {format.dateTime(new Date(point.at), { day: "numeric", month: "short" })}: {tRisk(`level.${point[key]}`)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
          <div className={s.strip} aria-hidden="true">
            <span />
            <ol className={s.cellDates}>
              {weather.map((point) => (
                <li key={point.at}>{format.dateTime(new Date(point.at), { day: "numeric", month: "short" })}</li>
              ))}
            </ol>
          </div>
          <ul className={s.legend} aria-hidden="true">
            {LEVELS.map((level) => (
              <li key={level} data-level={level}>
                {tRisk(`level.${level}`)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

/** The soil health score (0-100) from each soil test. */
function SoilTrend({ soil }: { soil: BuddyFarmDetail["trends"]["soil"] }) {
  const t = useTranslations("healthBuddy.trends");
  const format = useFormatter();
  const data = soil.map((point) => ({
    ...point,
    label: format.dateTime(new Date(point.at), { day: "numeric", month: "short" }),
  }));
  const latest = soil[soil.length - 1];

  return (
    <Panel icon={FlaskConical} title={t("soil.title")}>
      {soil.length === 0 ? (
        <div className={s.panelEmpty}>
          <p>{t("soil.empty")}</p>
          <Link href="/module2">{t("soil.start")}</Link>
        </div>
      ) : (
        <>
          <p className={s.bigNumber}>
            {Math.round(latest.score)}
            <span>/100</span>
            <small>{t("soil.latest")}</small>
          </p>
          <div className={s.chart}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -24 }}>
                <defs>
                  <linearGradient id="soilFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--ng-accent)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--ng-accent)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" tick={{ fill: "rgba(238,242,230,0.6)", fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tick={{ fill: "rgba(238,242,230,0.6)", fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip
                  cursor={{ stroke: "rgba(238,242,230,0.2)" }}
                  contentStyle={{ background: "#141d10", border: "1px solid rgba(214,226,190,0.2)", borderRadius: 10, color: "#eef2e6" }}
                  labelStyle={{ color: "rgba(238,242,230,0.7)" }}
                  formatter={(value) => [`${Math.round(Number(value))}/100`, t("soil.score")]}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke="var(--ng-accent)"
                  strokeWidth={2}
                  fill="url(#soilFill)"
                  dot={{ r: 3, fill: "var(--ng-accent)", strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Panel>
  );
}

/** Each leaf test as a dot: healthy, disease found, or unclear photo. */
function LeafTrend({ leaf }: { leaf: BuddyFarmDetail["trends"]["leaf"] }) {
  const t = useTranslations("healthBuddy.trends");
  const format = useFormatter();
  const count = (outcome: string) => leaf.filter((test) => test.outcome === outcome).length;

  return (
    <Panel icon={Leaf} title={t("leaf.title")}>
      {leaf.length === 0 ? (
        <div className={s.panelEmpty}>
          <p>{t("leaf.empty")}</p>
          <Link href="/quick-scan">{t("leaf.start")}</Link>
        </div>
      ) : (
        <>
          <div className={s.leafCounts}>
            <p data-outcome="healthy">
              <strong>{count("healthy")}</strong>
              {t("leaf.healthy")}
            </p>
            <p data-outcome="disease_found">
              <strong>{count("disease_found")}</strong>
              {t("leaf.disease")}
            </p>
            {count("could_not_tell") > 0 && (
              <p data-outcome="could_not_tell">
                <strong>{count("could_not_tell")}</strong>
                {t("leaf.unclear")}
              </p>
            )}
          </div>
          <ol className={s.leafDots}>
            {leaf.map((test) => {
              const when = format.dateTime(new Date(test.at), { day: "numeric", month: "short" });
              const what = test.outcome === "disease_found" ? (test.disease ?? t("leaf.disease")) : test.outcome === "healthy" ? t("leaf.healthy") : t("leaf.unclear");
              return (
                <li key={test.at} data-outcome={test.outcome} title={`${when}: ${what}`}>
                  <span className="sr-only">
                    {when}: {what}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className={s.panelNote}>{t("leaf.note")}</p>
        </>
      )}
    </Panel>
  );
}
