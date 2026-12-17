"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { FarmSwitcher } from "@/features/dashboard/components/farm-switcher";
import { useBuddyFarm } from "@/features/health-buddy/api";
import { useFarms } from "@/features/farms/hooks";
import { useActiveFarm } from "@/providers/active-farm-provider";

import s from "./page-farm-picker.module.css";

/** Pages about one saved report or about the person, where choosing a farm means nothing. */
const NO_FARM_PICKER = ["/predictions", "/profile", "/notifications", "/admin"];

/**
 * Which farm the page works on, shown beside the page's title (Home's
 * greeting or a page's PageIntro). A page showing one farm's finished
 * result hides it with PageTools' `hideFarm`.
 */
export function PageFarmPicker() {
  const tBuddy = useTranslations("healthBuddy.health");
  const pathname = usePathname();
  const farms = useFarms();
  const { activeFarmId, setActiveFarmId } = useActiveFarm();
  const show = !NO_FARM_PICKER.some((prefix) => pathname.startsWith(prefix)) && (farms.data?.length ?? 0) > 0;

  const buddy = useBuddyFarm(show ? activeFarmId : null);
  const health = buddy.data?.farm?.farm_id === activeFarmId ? buddy.data?.farm?.health : undefined;
  const status =
    health === "needs_look"
      ? { tone: "watch" as const, label: tBuddy("needs_look") }
      : health === "clear"
        ? { tone: "healthy" as const, label: tBuddy("clear") }
        : null;

  if (!show) return null;
  return (
    <div className={s.picker} data-print="hide">
      <FarmSwitcher
        farms={farms.data ?? []}
        activeFarmId={activeFarmId}
        onChange={setActiveFarmId}
        status={status}
      />
    </div>
  );
}
