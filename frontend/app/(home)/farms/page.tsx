"use client";

import { Plus, Sprout } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { PageIntro } from "@/components/layout/page-intro";
import { PageTools } from "@/components/layout/page-tools";
import type { RecentCheck } from "@/features/dashboard/lib/leaf-status";
import { useRecentChecks } from "@/features/dashboard/use-recent-checks";
import { FarmCard } from "@/features/farms/components/farm-card";
import f from "@/features/farms/farms-intel.module.css";
import { useDeleteFarm, useFarms } from "@/features/farms/hooks";
import l from "@/features/leaf-test/leaf-intel.module.css";
import { useParseApiError } from "@/lib/i18n/use-api-error";
import { useActiveFarm } from "@/providers/active-farm-provider";

/** How many recent leaf tests to look through for each farm's latest. */
const RECENT_LIMIT = 20;

export default function FarmsPage() {
  const t = useTranslations("farms");
  const tPages = useTranslations("navigation.pages");
  const parseApiError = useParseApiError();
  const { data: farms, isLoading, isError, refetch } = useFarms();
  const deleteFarm = useDeleteFarm();
  const { activeFarmId, setActiveFarmId } = useActiveFarm();
  const [confirmingFarmId, setConfirmingFarmId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const confirmDelete = async (farmId: string) => {
    setDeleteError(null);
    try {
      await deleteFarm.mutateAsync(farmId);
      if (activeFarmId === farmId) setActiveFarmId(null);
      setConfirmingFarmId(null);
    } catch (error) {
      setDeleteError(parseApiError(error).message);
    }
  };

  const list = farms ?? [];

  // Each farm's latest leaf test, from the recent ones (newest first).
  const { checks: recentChecks, isLoading: recentLoading } = useRecentChecks(RECENT_LIMIT);
  const lastCheckByFarm = useMemo(() => {
    const byFarm = new Map<string, RecentCheck>();
    for (const check of recentChecks) {
      const farmId = check.detail?.farmId;
      if (farmId && !byFarm.has(farmId)) byFarm.set(farmId, check);
    }
    return byFarm;
  }, [recentChecks]);

  return (
    <div className={l.page} data-intel-page="" data-narrow="" data-center="">
      <PageIntro title={tPages("farms.title")} subtitle={tPages("farms.subtitle")} />
      <PageTools>
        <Link href="/farms/new" className={f.addButton}>
          <Plus strokeWidth={2} aria-hidden="true" />
          {t("addFarm")}
        </Link>
      </PageTools>

      {deleteError && (
        <p className={f.error} role="alert">
          {deleteError}
        </p>
      )}

      {isLoading && <div className={l.skeleton} aria-hidden="true" />}

      {isError && (
        <div className={l.emptyState} role="alert">
          <h2>{t("page.loadErrorTitle")}</h2>
          <p>{t("list.loadError")}</p>
          <button type="button" className={l.btnGlass} onClick={() => refetch()}>
            {t("page.tryAgain")}
          </button>
        </div>
      )}

      {!isLoading && !isError && list.length === 0 && (
        <div className={l.emptyState}>
          <Sprout strokeWidth={1.75} className={f.emptyIcon} aria-hidden="true" />
          <h2>{t("list.emptyTitle")}</h2>
          <p>{t("list.emptyDescription")}</p>
          <Link href="/farms/new" className={l.btnPrimary}>
            <Plus strokeWidth={1.75} aria-hidden="true" />
            {t("addFarm")}
          </Link>
        </div>
      )}

      {list.length > 0 && (
        <section className={f.farms} aria-labelledby="farms-list-title">
          <header className={f.listHead}>
            <h2 id="farms-list-title">
              {t("page.yourFarms")} <span>· {t("page.count", { count: list.length })}</span>
            </h2>
            <p>{t("page.hint")}</p>
          </header>
          <ul className={f.grid}>
            {list.map((farm) => (
              <FarmCard
                key={farm.farmId}
                farm={farm}
                lastCheck={lastCheckByFarm.get(farm.farmId)}
                isLoadingChecks={recentLoading}
                isSelected={farm.farmId === activeFarmId}
                isConfirmingDelete={confirmingFarmId === farm.farmId}
                isDeleting={deleteFarm.isPending && confirmingFarmId === farm.farmId}
                onSelect={() => setActiveFarmId(farm.farmId)}
                onRequestDelete={() => setConfirmingFarmId(farm.farmId)}
                onCancelDelete={() => setConfirmingFarmId(null)}
                onConfirmDelete={() => confirmDelete(farm.farmId)}
              />
            ))}
            <li>
              <Link href="/farms/new" className={f.addCard}>
                <span className={f.addIcon} aria-hidden="true">
                  <Plus strokeWidth={2} />
                </span>
                <b>{t("addFarm")}</b>
                <small>{t("page.addText")}</small>
              </Link>
            </li>
          </ul>
        </section>
      )}
    </div>
  );
}
