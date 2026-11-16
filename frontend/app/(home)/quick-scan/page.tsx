"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo } from "react";

import { PageIntro } from "@/components/layout/page-intro";
import { useRecentChecks } from "@/features/dashboard/use-recent-checks";
import { useFarms } from "@/features/farms/hooks";
import { LeafTestFlow } from "@/features/leaf-test/components/leaf-test-flow";
import { RecentLeafTests } from "@/features/leaf-test/components/recent-leaf-tests";
import s from "@/features/leaf-test/leaf-intel.module.css";
import { useActiveFarm } from "@/providers/active-farm-provider";

export default function LeafTestPage() {
  const t = useTranslations("leafTest");
  const tPages = useTranslations("navigation.pages");
  const router = useRouter();
  const farms = useFarms();
  const { activeFarmId, setActiveFarmId } = useActiveFarm();
  const farmList = useMemo(() => farms.data ?? [], [farms.data]);
  const activeFarm = farmList.find((farm) => farm.farmId === activeFarmId);
  const recent = useRecentChecks(8);

  // Like the dashboard: with no farm chosen yet, use the first one.
  useEffect(() => {
    if (!activeFarm && farmList.length > 0) setActiveFarmId(farmList[0].farmId);
  }, [activeFarm, farmList, setActiveFarmId]);

  return (
    <div className={s.page} data-intel-page="" data-wide="">
      <PageIntro title={tPages("quickScan.title")} subtitle={tPages("quickScan.subtitle")} />

      {farms.isLoading && <div className={s.skeleton} aria-hidden="true" />}

      {!farms.isLoading && farmList.length === 0 && (
        <div className={s.emptyState}>
          <h2>{t("noFarm.title")}</h2>
          <p>{t("noFarm.description")}</p>
          <Link href="/farms/new" className={s.btnPrimary}>
            <Plus strokeWidth={1.75} aria-hidden="true" />
            {t("noFarm.action")}
          </Link>
        </div>
      )}

      {activeFarm && (
        <LeafTestFlow
          key={activeFarm.farmId}
          farm={activeFarm}
          onComplete={(prediction) => router.push(`/predictions/${prediction.predictionId}`)}
          aside={
            <RecentLeafTests
              checks={recent.checks}
              farms={farmList}
              activeFarmId={activeFarmId}
              isLoading={recent.isLoading}
            />
          }
        />
      )}
    </div>
  );
}
