"use client";

import { ChevronDown, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";

import type { Farm } from "@/features/farms/types";

import styles from "../home.module.css";

interface FarmSwitcherProps {
  farms: Farm[];
  activeFarmId: string | null;
  onChange: (farmId: string) => void;
  /** The chosen farm as the Health buddy last saw it: a dot on the pin, with its name for screen readers. */
  status?: { tone: "watch" | "healthy"; label: string } | null;
}

/** Chooses which farm every page shows. */
export function FarmSwitcher({ farms, activeFarmId, onChange, status }: FarmSwitcherProps) {
  const t = useTranslations("dashboard.switcher");
  return (
    <div className={styles.switcher}>
      <span className={styles.switcherIcon} aria-hidden="true">
        <MapPin strokeWidth={1.75} />
        {status && <span className={styles.switcherDot} data-tone={status.tone} />}
      </span>
      <label htmlFor="home-farm" className="sr-only">
        {t("label")}
        {status && `, ${status.label}`}
      </label>
      <select
        id="home-farm"
        value={activeFarmId ?? ""}
        onChange={(event) => onChange(event.target.value)}
      >
        {farms.map((farm) => (
          <option key={farm.farmId} value={farm.farmId}>
            {farm.farmName}
          </option>
        ))}
      </select>
      <ChevronDown className={styles.switcherChevron} strokeWidth={1.75} aria-hidden="true" />
    </div>
  );
}
