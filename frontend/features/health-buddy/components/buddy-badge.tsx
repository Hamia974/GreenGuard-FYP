"use client";

import { HeartPulse, Loader2 } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { useAuth } from "@/providers/auth-provider";

import { useBuddySummary } from "../api";
import s from "./buddy-badge.module.css";

/**
 * The Health buddy on duty, in the top bar of every page: watching the
 * farmer's farms, checking one right now, or pointing at a farm that needs a look.
 */
export function BuddyBadge() {
  const t = useTranslations("healthBuddy.badge");
  const { user } = useAuth();
  const summary = useBuddySummary(!!user);
  const data = summary.data;

  if (!data || data.farms === 0) return null;

  const state = data.checking ? "checking" : data.needs_look > 0 ? "needs_look" : "watching";
  const label = data.checking
    ? t("checking")
    : data.needs_look > 0
      ? t("needsLook", { count: data.needs_look })
      : t("watching", { count: data.farms });

  return (
    <Link href="/health-buddy" className={s.badge} data-state={state} aria-label={`${t("name")}: ${label}`}>
      <span className={s.icon} aria-hidden="true">
        {data.checking ? <Loader2 strokeWidth={2} className="animate-spin" /> : <HeartPulse strokeWidth={1.9} />}
        <span className={s.pulse} />
      </span>
      <span className={s.text}>{label}</span>
    </Link>
  );
}
