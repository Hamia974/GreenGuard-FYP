"use client";

import { useTranslations } from "next-intl";

import type { BuddyFarmStatus } from "../api";
import s from "../health-buddy.module.css";

const ORDER: BuddyFarmStatus["health"][] = ["needs_look", "clear", "not_checked"];

/**
 * All of the farmer's farms at once, after the morning check: one bar split by
 * state, then each farm with its own state. Only farms that need a look get an
 * alert; this is where the farmer sees that the rest are fine. Tapping a farm
 * opens it below.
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
  const t = useTranslations("healthBuddy");
  const counts = { needs_look: 0, clear: 0, not_checked: 0 };
  for (const farm of farms) counts[farm.health] += 1;
  const parts = ORDER.filter((health) => counts[health] > 0).map((health) => t(`glance.count.${health}`, { count: counts[health] }));
  const summary = parts.join(" · ");
  const sorted = [...farms].sort((a, b) => ORDER.indexOf(a.health) - ORDER.indexOf(b.health));

  return (
    <section className={s.glance} aria-label={t("glance.title", { count: farms.length })}>
      <div className={s.glanceHead}>
        <h2 className={s.glanceTitle}>{t("glance.title", { count: farms.length })}</h2>
        <p className={s.glanceSummary}>{summary}</p>
      </div>

      <div className={s.glanceBar} role="img" aria-label={summary}>
        {ORDER.filter((health) => counts[health] > 0).map((health) => (
          <i key={health} data-health={health} style={{ flexGrow: counts[health] }} />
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
              onClick={() => onSelect(farm.farm_id)}
            >
              <span className={s.glanceDot} aria-hidden="true" />
              <span className={s.glanceText}>
                <b dir="auto">{farm.farm_name}</b>
                <small dir="auto">{farm.alert_title ?? t(`health.${farm.health}`)}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
