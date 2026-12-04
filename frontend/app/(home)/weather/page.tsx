"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

import { PageIntro } from "@/components/layout/page-intro";
import { PageTools } from "@/components/layout/page-tools";
import { useFarms } from "@/features/farms/hooks";
import l from "@/features/leaf-test/leaf-intel.module.css";
import { CheckAgain, WeatherProblem, WeatherSkeleton, WeatherView } from "@/features/weather/components/weather-intel";
import { WeatherLoading } from "@/features/weather/components/weather-loading";
import { useCurrentWeather } from "@/features/weather/hooks";
import { useActiveFarm } from "@/providers/active-farm-provider";

export default function WeatherPage() {
  const t = useTranslations("weather.page");
  const tPages = useTranslations("navigation.pages");
  const farms = useFarms();
  const { activeFarmId, setActiveFarmId } = useActiveFarm();
  const farmList = useMemo(() => farms.data ?? [], [farms.data]);
  const activeFarm = farmList.find((farm) => farm.farmId === activeFarmId);
  const weather = useCurrentWeather(activeFarm?.farmId);

  // Like the dashboard: with no farm chosen yet, use the first one.
  useEffect(() => {
    if (!activeFarm && farmList.length > 0) setActiveFarmId(farmList[0].farmId);
  }, [activeFarm, farmList, setActiveFarmId]);

  const retry = () => weather.refetch();

  // Opening the page shows the weather check full screen for at least 3.5 s
  // (longer if the weather is still on its way), like the leaf and soil checks.
  const [shownLongEnough, setShownLongEnough] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShownLongEnough(true), 3500);
    return () => window.clearTimeout(timer);
  }, []);
  const checking =
    (farms.isLoading || !!activeFarm) && (!shownLongEnough || farms.isLoading || weather.isLoading);

  return (
    <div className={l.page} data-intel-page="" data-narrow="" data-center="">
      {checking && <WeatherLoading farmName={activeFarm?.farmName} />}
      <PageIntro title={tPages("weather.title")} subtitle={tPages("weather.subtitle")} />
      {weather.data && (
        <PageTools>
          <CheckAgain timestamp={weather.data.timestamp} isChecking={weather.isFetching} onCheck={retry} />
        </PageTools>
      )}

      {(farms.isLoading || (activeFarm && weather.isLoading)) && <WeatherSkeleton />}

      {!farms.isLoading && farmList.length === 0 && (
        <div className={l.emptyState}>
          <h2>{t("noFarm.title")}</h2>
          <p>{t("noFarm.text")}</p>
          <Link href="/farms/new" className={l.btnPrimary}>
            <Plus strokeWidth={1.75} aria-hidden="true" />
            {t("noFarm.action")}
          </Link>
        </div>
      )}

      {activeFarm && !weather.isLoading && weather.isError && !weather.data && (
        <WeatherProblem kind="error" onRetry={retry} />
      )}

      {activeFarm && !weather.isLoading && !weather.isError && !weather.data && (
        <WeatherProblem kind="unavailable" onRetry={retry} />
      )}

      {activeFarm && weather.data && (
        <WeatherView
          key={activeFarm.farmId}
          farm={activeFarm}
          report={weather.data}
          isChecking={weather.isFetching}
        />
      )}
    </div>
  );
}
