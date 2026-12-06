"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchCurrentWeather } from "./api";

export const currentWeatherQueryKey = (farmId?: string) =>
  ["weather", "current", farmId ?? null] as const;

export function useCurrentWeather(farmId?: string) {
  return useQuery({
    queryKey: currentWeatherQueryKey(farmId),
    queryFn: () => fetchCurrentWeather(farmId),
    enabled: !!farmId,
  });
}
