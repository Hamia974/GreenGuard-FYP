"use client";

import { useTranslations } from "next-intl";

import type { BuddyFarmStatus } from "../api";
import s from "../health-buddy.module.css";

const ORDER: BuddyFarmStatus["health"][] = ["needs_look", "clear", "not_checked"];

/**
 * All of the farmer's farms at once, as a compact KPI strip: how many farms,
 * how many need a look, are clear, or are not checked yet, a thin bar of the
 * split, and one small pill per farm (problems first) that opens it. Only
 * farms that need a look get an alert; here the farmer sees the rest are fine.
 */
export function FarmsGlance({
  farms,
  selectedId,
  onSelect,
}: {
  farms: BuddyFarmStatus[];
  selectedId: string;
  onSelect: (farmId: string) => void;
}) {
  const t = useTranslations("healthBuddy.glance");
  const health = useTranslations("healthBuddy.health");
  const counts = { needs_look: 0, clear: 0, not_checked: 0 };
  for (const farm of farms) counts[farm.health] += 1;
  const present = ORDER.filter((state) => counts[state] > 0);
  const summary = [t("farms", { count: farms.length }), ...present.map((state) => `${counts[state]} ${health(state)}`)].join(" · ");
  const sorted = [...farms].sort((a, b) => ORDER.indexOf(a.health) - ORDER.indexOf(b.health));

  return (
    <section className={s.glance} aria-label={summary}>
      <dl className={s.glanceKpis}>
        <div>
          <dt>{t("farmsLabel")}</dt>
          <dd>{farms.length}</dd>
        </div>
        {ORDER.map((state) => (
          <div key={state} data-health={state}>
            <dt>
              <i className={s.glanceDot} aria-hidden="true" />
              {health(state)}
            </dt>
            <dd>{counts[state]}</dd>
          </div>
        ))}
      </dl>

      <div className={s.glanceBar} aria-hidden="true">
        {present.map((state) => (
          <i key={state} data-health={state} style={{ flexGrow: counts[state] }} />
        ))}
      </div>

      <ul className={s.glanceFarms}>
        {sorted.map((farm) => (
          <li key={farm.farm_id}>
            <button
              type="button"
              className={s.glanceFarm}
              data-health={farm.health}
              aria-pressed={farm.farm_id === selectedId}
              title={farm.alert_title ?? health(farm.health)}
              onClick={() => onSelect(farm.farm_id)}
            >
              <i className={s.glanceDot} aria-hidden="true" />
              <span dir="auto">{farm.farm_name}</span>
              <span className={s.srOnly}>{`, ${farm.alert_title ?? health(farm.health)}`}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
