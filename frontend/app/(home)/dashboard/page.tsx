"use client";

import { useQueries } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useMemo } from "react";

import { FarmMap } from "@/features/dashboard/components/farm-map";
import { Greeting, QuickActions } from "@/features/dashboard/components/quick-actions";
import { WeatherPanel } from "@/features/dashboard/components/weather-panel";
import styles from "@/features/dashboard/intel.module.css";
import { farmStatusOf } from "@/features/dashboard/lib/farm-status";
import { useRecentChecks } from "@/features/dashboard/use-recent-checks";
import { useFarms } from "@/features/farms/hooks";
import type { MapPin } from "@/features/geo/satellite-map";
import { fetchCurrentWeather } from "@/features/weather/api";
import { currentWeatherQueryKey } from "@/features/weather/hooks";
import { useActiveFarm } from "@/providers/active-farm-provider";

/** Enough recent checks to colour most farms by their latest leaf result. */
const RECENT_LIMIT = 8;
const WEATHER_STALE_MS = 5 * 60 * 1000;

export default function DashboardPage() {
  const tStatus = useTranslations("dashboard.status");
  const farms = useFarms();
  const { activeFarmId, setActiveFarmId } = useActiveFarm();
  const { checks, isLoading: recentLoading } = useRecentChecks(RECENT_LIMIT);

  const farmList = useMemo(() => farms.data ?? [], [farms.data]);
  const activeFarm = farmList.find((farm) => farm.farmId === activeFarmId);

  // With no farm chosen yet, start on the first one so the page has something to show.
  useEffect(() => {
    if (!activeFarm && farmList.length > 0) setActiveFarmId(farmList[0].farmId);
  }, [activeFarm, farmList, setActiveFarmId]);

  // Every farm's weather, so the map can colour each farm by the status rule.
  // One request per farm until the backend offers them together (updations.md row 14).
  const weatherByFarm = useQueries({
    queries: farmList.map((farm) => ({
      queryKey: currentWeatherQueryKey(farm.farmId),
      queryFn: () => fetchCurrentWeather(farm.farmId),
      staleTime: WEATHER_STALE_MS,
    })),
    combine: (results) =>
      Object.fromEntries(
        results.map((result, index) => [
          farmList[index]?.farmId,
          {
            data: result.data,
            isLoading: result.isLoading,
            isError: result.isError,
            refetch: result.refetch,
          },
        ]),
      ),
  });

  const selectedWeather = activeFarmId
    ? weatherByFarm[activeFarmId]
    : undefined;
  const selectedStatus = farmStatusOf(
    activeFarmId ?? "",
    checks,
    selectedWeather?.data,
  );
  const pins: MapPin[] = farmList.map((farm) => {
    const status =
      farmStatusOf(farm.farmId, checks, weatherByFarm[farm.farmId]?.data)
        .status ?? "unknown";
    return {
      id: farm.farmId,
      name: farm.farmName,
      lat: farm.latitude,
      lng: farm.longitude,
      status,
      description: tStatus(status),
    };
  });

  const hasFarm = !!activeFarm;
  const statusLoading =
    farms.isLoading ||
    recentLoading ||
    (hasFarm && (selectedWeather?.isLoading ?? true));
  const report = selectedWeather?.isError ? undefined : selectedWeather?.data;

  return (
    <div className={styles.page} data-intel-page="" data-home-page="" data-light-look="field">
      <Greeting />

      <div className={styles.main}>
        <FarmMap
          farms={farmList}
          pins={pins}
          activeFarm={activeFarm}
          status={selectedStatus}
          isLoading={statusLoading}
          isFarmsLoading={farms.isLoading}
          onSelect={setActiveFarmId}
        />
        <WeatherPanel
          hasFarm={hasFarm}
          report={report}
          isLoading={hasFarm && (selectedWeather?.isLoading ?? true)}
          isError={selectedWeather?.isError ?? false}
          onRetry={() => selectedWeather?.refetch()}
        />
      </div>
      <QuickActions hasFarm={hasFarm} />
    </div>
  );
}
