"use client";

import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";

import { fetchPrediction } from "@/features/predictions/api";
import { predictionQueryKey } from "@/features/predictions/hooks";

import { useRecentPredictions } from "./hooks";
import { leafStatusOf, type RecentCheck } from "./lib/leaf-status";

/**
 * The latest leaf tests with their full reports. The summary rows only carry
 * the disease name; each report adds the photo, farm, Module 1 verdict and
 * the soil result saved with it. Shared by the home page (farm status, map
 * and test tiles) and the Leaf test page (recent tests).
 */
export function useRecentChecks(limit: number) {
  const recent = useRecentPredictions(limit);
  const details = useQueries({
    queries: (recent.data ?? []).map((row) => ({
      queryKey: predictionQueryKey(row.predictionId),
      queryFn: () => fetchPrediction(row.predictionId),
    })),
    combine: (results) => results.map((result) => result.data),
  });

  const checks: RecentCheck[] = useMemo(
    () =>
      (recent.data ?? []).map((row, index) => ({
        row,
        detail: details[index],
        status: leafStatusOf(row, details[index]),
      })),
    [recent.data, details],
  );

  return { checks, isLoading: recent.isLoading };
}
