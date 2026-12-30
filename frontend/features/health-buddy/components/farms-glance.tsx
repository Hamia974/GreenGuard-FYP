"use client";

import { useTranslations } from "next-intl";

import type { BuddyFarmStatus } from "../api";
import s from "../health-buddy.module.css";

const ORDER: BuddyFarmStatus["health"][] = ["needs_look", "clear", "not_checked"];

/**
 * All of the farmer's farms at once, as a compact KPI strip: how many farms,
 * and for each state (needs a look, all clear, not checked yet) how many and
 * which ones, plus a thin bar of the split. Only farms that need a look get an
 * alert; here the farmer sees the rest are fine. The header's farm switcher
 * opens a farm.
 */
export function FarmsGlance({ farms }: { farms: BuddyFarmStatus[] }) {
  const t = useTranslations("healthBuddy.glance");
  const health = useTranslations("healthBuddy.health");
  const names = { needs_look: [] as string[], clear: [] as string[], not_checked: [] as string[] };
  for (const farm of farms) names[farm.health].push(farm.farm_name);
  const present = ORDER.filter((state) => names[state].length > 0);

  return (
    <section className={s.glance} aria-label={t("farms", { count: farms.length })}>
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
            <dd>{names[state].length}</dd>
            {names[state].length > 0 && (
              <dd className={s.glanceNames} dir="auto" title={names[state].join(", ")}>
                {names[state].join(", ")}
              </dd>
            )}
          </div>
        ))}
      </dl>

      <div className={s.glanceBar} aria-hidden="true">
        {present.map((state) => (
          <i key={state} data-health={state} style={{ flexGrow: names[state].length }} />
        ))}
      </div>
    </section>
  );
}
