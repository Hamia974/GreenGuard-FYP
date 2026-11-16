"use client";

// Shared pieces of the AgriTech Intelligence home page: the status badge,
// status colours and coordinate format. The sections themselves live in
// test-summary, farm-map, weather-panel and recent-checks.
import { Eye, Leaf, OctagonAlert, TriangleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import styles from "../intel.module.css";
import type { Status } from "../lib/home-status";

export const SW = 1.75;
const BADGE_ICONS = { healthy: Leaf, watch: Eye, risk: TriangleAlert, critical: OctagonAlert } as const;

/** Status colours on the dark ground, also used for the 3D marker. */
export const STATUS_GLOW: Record<Status | "unknown", string> = {
  healthy: "#83c77a",
  watch: "#e8b94d",
  risk: "#ef6262",
  critical: "#ef6262",
  unknown: "#a8d66d",
};

export function formatCoords(lat: number, lng: number) {
  return `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? "N" : "S"} · ${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? "E" : "W"}`;
}

export const shortDate = (format: ReturnType<typeof useFormatter>, iso: string) =>
  format.dateTime(new Date(iso), { day: "numeric", month: "short" });

/** Status badge: colour, icon and word. Critical is filled, At risk outlined. */
export function Badge({ status, label }: { status: Status; label?: string }) {
  const t = useTranslations("dashboard.status");
  const Icon = BADGE_ICONS[status];
  return (
    <span className={styles.badge} data-status={status}>
      <Icon strokeWidth={2.25} aria-hidden="true" />
      {label ?? t(status)}
    </span>
  );
}
