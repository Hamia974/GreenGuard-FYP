"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "@/lib/api-client";

/** One Health buddy run, as the admin API returns it (logs/health_buddy/<run_id>.json). */
export interface BuddyRun {
  run_id: string;
  started_at: string;
  updated_at: string;
  finished_at: string | null;
  status: "running" | "done" | "error" | "stopped";
  dry_run: boolean;
  model: string;
  trigger: "admin" | "command" | "schedule" | "farmer";
  farm_id: string | null;
  farmers: number;
  tool_calls: number;
  alerts: number;
  error: string | null;
}

/** One step of a run, in the order the agent took it. */
export interface BuddyEvent {
  at: string;
  kind: "run_start" | "farmer_start" | "think" | "tool_call" | "tool_result" | "alert" | "farmer_error" | "farmer_done";
  farmer?: string;
  farms?: number;
  farmers_total?: number;
  step?: number;
  reasoning?: string;
  text?: string;
  tool?: string;
  args?: string;
  summary?: string;
  farm?: string;
  title?: string;
  message?: string;
  saved?: boolean;
  /** Live alerts only: the web push to the farmer's devices. */
  push?: { sent: number; failed: number; devices: number; error?: string } | null;
  error?: string;
  steps?: number;
}

export interface BuddyRunDetail extends BuddyRun {
  events: BuddyEvent[];
}

interface Envelope<T> {
  success: boolean;
  message: string;
  data: T;
}

export const buddyRunsKey = ["admin", "health-buddy", "runs"] as const;
export const buddyRunKey = (runId: string) => ["admin", "health-buddy", "run", runId] as const;

/** GET /api/v1/admin/health-buddy/runs/ */
export async function fetchBuddyRuns(): Promise<{ runs: BuddyRun[]; running: boolean }> {
  const { data } = await apiClient.get<Envelope<{ runs: BuddyRun[]; running: boolean }>>("/admin/health-buddy/runs/");
  return data.data;
}

/** GET /api/v1/admin/health-buddy/runs/{run_id}/ */
export async function fetchBuddyRun(runId: string): Promise<BuddyRunDetail> {
  const { data } = await apiClient.get<Envelope<BuddyRunDetail>>(`/admin/health-buddy/runs/${runId}/`);
  return data.data;
}

/** POST /api/v1/admin/health-buddy/runs/ */
export async function startBuddyRun(dryRun: boolean): Promise<string> {
  const { data } = await apiClient.post<Envelope<{ run_id: string }>>("/admin/health-buddy/runs/", { dry_run: dryRun });
  return data.data.run_id;
}

/** The run list; refreshes every few seconds while a run is going. */
export function useBuddyRuns() {
  return useQuery({
    queryKey: buddyRunsKey,
    queryFn: fetchBuddyRuns,
    refetchInterval: (query) => (query.state.data?.running ? 3000 : 15000),
  });
}

/** One run's steps; polled every 1.5 s while it is running, so the timeline fills in live. */
export function useBuddyRun(runId: string | null) {
  return useQuery({
    queryKey: buddyRunKey(runId ?? ""),
    queryFn: () => fetchBuddyRun(runId as string),
    enabled: !!runId,
    refetchInterval: (query) => (query.state.data?.status === "running" ? 1500 : false),
  });
}

export function useStartBuddyRun() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dryRun: boolean) => startBuddyRun(dryRun),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: buddyRunsKey }),
  });
}
