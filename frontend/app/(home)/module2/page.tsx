"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

import { PageIntro } from "@/components/layout/page-intro";
import { PageTools } from "@/components/layout/page-tools";
import { useFarms } from "@/features/farms/hooks";
import l from "@/features/leaf-test/leaf-intel.module.css";
import { useSubmitModule2Analysis } from "@/features/module2/hooks";
import type { Module2FormValues } from "@/features/module2/schemas";
import type { Module2Result } from "@/features/module2/types";
import { SoilResult } from "@/features/soil-test/components/soil-result";
import { SoilTestFlow } from "@/features/soil-test/components/soil-test-flow";
import { useActiveFarm } from "@/providers/active-farm-provider";

export default function SoilTestPage() {
  const t = useTranslations("soilTest");
  const tPages = useTranslations("navigation.pages");
  const farms = useFarms();
  const { activeFarmId, setActiveFarmId } = useActiveFarm();
  const farmList = useMemo(() => farms.data ?? [], [farms.data]);
  const activeFarm = farmList.find((farm) => farm.farmId === activeFarmId);
  const submitAnalysis = useSubmitModule2Analysis(activeFarm?.farmId);
  const [done, setDone] = useState<{ result: Module2Result; values: Module2FormValues } | null>(null);

  // Like the dashboard: with no farm chosen yet, use the first one.
  useEffect(() => {
    if (!activeFarm && farmList.length > 0) setActiveFarmId(farmList[0].farmId);
  }, [activeFarm, farmList, setActiveFarmId]);

  return (
    <div className={l.page} data-intel-page="" data-fit="" data-narrow="" data-center="" data-middle="">
      <PageIntro title={tPages("soil.title")} subtitle={done ? undefined : tPages("soil.subtitle")} />
      <PageTools hideFarm={!!done} />

      {farms.isLoading && <div className={l.skeleton} aria-hidden="true" />}

      {!farms.isLoading && farmList.length === 0 && (
        <div className={l.emptyState}>
          <h2>{t("noFarm.title")}</h2>
          <p>{t("noFarm.description")}</p>
          <Link href="/farms/new" className={l.btnPrimary}>
            <Plus strokeWidth={1.75} aria-hidden="true" />
            {t("noFarm.action")}
          </Link>
        </div>
      )}

      {activeFarm && !done && (
        <SoilTestFlow
          key={activeFarm.farmId}
          farm={activeFarm}
          onSubmit={(values) => submitAnalysis.mutateAsync(values)}
          onComplete={(result, values) => setDone({ result, values })}
        />
      )}

      {activeFarm && done && (
        <SoilResult
          result={done.result}
          values={done.values}
          farmName={activeFarm.farmName}
          onRestart={() => {
            setDone(null);
            submitAnalysis.reset();
          }}
        />
      )}
    </div>
  );
}
