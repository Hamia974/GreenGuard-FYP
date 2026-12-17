"use client";

import { ArrowRight, CloudSun, Leaf, Sprout } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { PageFarmPicker } from "@/components/layout/page-farm-picker";
import { useAuth } from "@/providers/auth-provider";

import styles from "../intel.module.css";
import { SW } from "./intel";

function greetingKey(hour: number) {
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

/** The top of Home, straight on the page: the greeting and one line under it. */
export function Greeting() {
  const tHome = useTranslations("dashboard");
  const tPages = useTranslations("navigation.pages");
  const { user } = useAuth();
  return (
    <div className={styles.greeting}>
      <PageFarmPicker />
      <h1 className={styles.greetingTitle}>
        {tHome(`greeting.${greetingKey(new Date().getHours())}`, {
          name: user?.fullName.split(" ")[0] ?? tHome("fallbackName"),
        })}
      </h1>
      <p className={styles.greetingText}>{tPages("home.subtitle")}</p>
    </div>
  );
}

const ACTIONS = [
  { key: "leaf", href: "/quick-scan", icon: Leaf },
  { key: "soil", href: "/module2", icon: Sprout },
  { key: "weather", href: "/weather", icon: CloudSun },
] as const;

/** Green Guard's three tests as compact rows: icon, name, one short line, arrow. */
export function QuickActions({ hasFarm }: { hasFarm: boolean }) {
  const t = useTranslations("dashboard.intel.quick");

  return (
    <section className={styles.quick} aria-labelledby="quick-title">
      <header className={styles.quickHead}>
        <h2 id="quick-title" className={styles.quickTitle}>
          {t("heading")}
        </h2>
        <p className={styles.quickText}>{t("sub")}</p>
      </header>

      <ul className={styles.quickList}>
        {ACTIONS.map((action) => (
          <li key={action.key}>
            <Link
              href={hasFarm || action.key === "weather" ? action.href : "/farms"}
              className={styles.quickCard}
            >
              <span className={styles.quickIcon} aria-hidden="true">
                <action.icon strokeWidth={SW} />
              </span>
              <span className={styles.quickBody}>
                <strong>{t(`${action.key}.name`)}</strong>
                <span>{hasFarm || action.key === "weather" ? t(`${action.key}.desc`) : t("addFarm")}</span>
              </span>
              <ArrowRight strokeWidth={SW} className={`${styles.quickGo} rtl:-scale-x-100`} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
