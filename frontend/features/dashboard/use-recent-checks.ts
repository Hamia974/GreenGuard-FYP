"use client";

import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";

import { fetchPrediction } from "@/features/predictions/api";
import { predictionQueryKey } from "@/features/predictions/hooks";

import { useRecentPredictions } from "./hooks";
import { leafStatusOf, type RecentCheck } from "./lib/leaf-status";

/**
 * The latest leaf tests with their full reports (photo, farm, Module 1
 * verdict and the soil result saved with it). The recent list carries each
 * report itself; a row without one (an older backend) falls back to fetching
 * it. Shared by the home page (farm status, map and test tiles) and the Leaf
 * test page (recent tests).
 */
export function useRecentChecks(limit: number) {
  const recent = useRecentPredictions(limit);
  const fetched = useQueries({
    queries: (recent.data ?? []).map((row) => ({
      queryKey: predictionQueryKey(row.predictionId),
      queryFn: () => fetchPrediction(row.predictionId),
      enabled: !row.report,
    })),
    combine: (results) => results.map((result) => result.data),
  });

  const checks: RecentCheck[] = useMemo(
    () =>
      (recent.data ?? []).map((row, index) => {
        const detail = row.report ?? fetched[index];
        return { row, detail, status: leafStatusOf(row, detail) };
      }),
    [recent.data, fetched],
  );

  return { checks, isLoading: recent.isLoading };
}
