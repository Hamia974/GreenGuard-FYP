"use client";

import Link from "next/link";
import { useFormatter, useMessages, useTranslations } from "next-intl";
import { useState } from "react";

import { Badge } from "@/features/dashboard/components/intel";
import { LEAF_TO_STATUS, type Status } from "@/features/dashboard/lib/home-status";
import type { RecentCheck } from "@/features/dashboard/lib/leaf-status";
import type { Farm } from "@/features/farms/types";
import { DiseaseName } from "@/features/module1/components/disease-name";
import { labelFor } from "@/lib/i18n/labels";

import styles from "../recent-leaf-tests.module.css";

const LEAF_FALLBACK = "/images/crops/cucumber.jpg";
const FILTERS = ["all", "risk", "watch", "healthy"] as const;
type Filter = (typeof FILTERS)[number];

function Thumb({ src }: { src: string | null | undefined }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const shown = src && src !== failedSrc ? src : null;
  return (
    // Report photos come from the API's media storage, so a plain img is used.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={shown ?? LEAF_FALLBACK} alt="" onError={() => shown && setFailedSrc(shown)} />
  );
}

interface RecentLeafTestsProps {
  checks: RecentCheck[];
  farms: Farm[];
  activeFarmId: string | null;
  isLoading: boolean;
}

/**
 * The latest leaf tests across all farms, filterable by status. Each row
 * names the crop, the farm and the exact time, so separate tests of the same
 * result stay easy to tell apart. Sits beside the Leaf test card.
 */
export function RecentLeafTests({ checks, farms, activeFarmId, isLoading }: RecentLeafTestsProps) {
  const t = useTranslations("dashboard.recent");
  const tLeaf = useTranslations("leafTest.recent");
  const tFilters = useTranslations("dashboard.intel.recentFilters");
  const tStatus = useTranslations("dashboard.status");
  const messages = useMessages();
  const format = useFormatter();
  const [filter, setFilter] = useState<Filter>("all");

  const statusOf = (check: RecentCheck): Status | null => (check.status ? LEAF_TO_STATUS[check.status] : null);
  const countOf = (value: Filter) =>
    value === "all" ? checks.length : checks.filter((check) => statusOf(check) === value).length;
  const shown = filter === "all" ? checks : checks.filter((check) => statusOf(check) === filter);

  return (
    <section className={styles.card} aria-labelledby="leaf-recent-title">
      <header className={styles.head}>
        <h2 id="leaf-recent-title" className={styles.title}>
          {tLeaf("title")}
        </h2>
        <Link href="/history" className={styles.headLink}>
          {t("seeAll")}
        </Link>
      </header>

      <div className={styles.filters} role="group" aria-label={tFilters("label")}>
        {FILTERS.map((value) => (
          <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
            {value === "all" ? tFilters("all") : tStatus(value)}
            <span>{countOf(value)}</span>
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className={styles.skeleton} aria-hidden="true" />
      ) : checks.length === 0 ? (
        <p className={styles.none}>{tLeaf("empty")}</p>
      ) : shown.length === 0 ? (
        <p className={styles.none}>{tFilters("none")}</p>
      ) : (
        <ul className={styles.list}>
          {shown.map((check) => {
            const { row, detail, status } = check;
            const farm = farms.find((item) => item.farmId === detail?.farmId);
            const farmLabel = detail?.farmId === activeFarmId ? t("thisFarm") : farm?.farmName;
            const disease = detail?.disease;
            const match = disease?.prediction;
            const crop = match?.crop ?? disease?.detectedCrop;
            let title: React.ReactNode = t("pendingTitle");
            let href = `/predictions/${row.predictionId}`;
            if (status === "diseased") {
              title = <DiseaseName displayName={match?.displayName ?? row.diagnosis ?? ""} disease={match?.disease} />;
            } else if (status === "uncertain") {
              title = t("uncertainTitle");
              href = "/quick-scan";
            } else if (status === "healthy") {
              title = t("healthyTitle");
            }
            const when = format.dateTime(new Date(row.createdAt), {
              day: "numeric",
              month: "short",
              hour: "numeric",
              minute: "2-digit",
            });
            const itemStatus = statusOf(check);
            return (
              <li key={row.predictionId}>
                <Link href={href} className={styles.item}>
                  <Thumb src={detail?.uploadedImage} />
                  <span className={styles.text}>
                    <strong>{title}</strong>
                    <small>{[crop ? labelFor(messages.crops, crop) : null, farmLabel].filter(Boolean).join(" · ")}</small>
                    <small className={styles.when}>{when}</small>
                  </span>
                  {itemStatus && <Badge status={itemStatus} />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
