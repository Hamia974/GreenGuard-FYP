"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "@/lib/api-client";

/**
 * The farmer's Health buddy page, one farm at a time:
 * GET  /api/v1/health-buddy/?farm_id=          the farm as the Health buddy sees it
 * GET  /api/v1/health-buddy/runs/{id}/?farm_id= one past check of that farm
 * POST /api/v1/health-buddy/check/ {farm_id}    a real agent run for that farm
 * Every query is keyed by farm id, so one farm's data never shows under another.
 */

export type StepName =
  "triggered" | "farm" | "weather" | "soil" | "leaf" | "evaluate" | "assessment" | "validate" | "push";
export type StepState = "pending" | "in_progress" | "completed" | "failed" | "skipped";

export interface BuddyStep {
  step: StepName;
  state: StepState;
  at: string | null;
  /** The agent's own one-line summary of what it read, or a short code (validate/push). */
  detail: string | null;
}

export interface BuddyRunTimeline {
  run_id: string;
  status: "running" | "completed" | "failed";
  trigger: string | null;
  started_at: string;
  finished_at: string | null;
  alert_sent: boolean;
  error: string | null;
  steps: BuddyStep[];
}

export type NextStep = "leaf_test" | "new_photo" | "soil_test" | "inspect_crop" | "agri_officer";

export interface BuddyObservation {
  title: string;
  message: string;
  /** Present on alerts written since the three-part format; older ones have only `message`. */
  noticed: string | null;
  why: string | null;
  next_step: NextStep | null;
  sent_at: string;
  evidence: Partial<Record<"weather" | "soil" | "leaf", { at: string; summary: string | null }>>;
}

export interface BuddyFarmDetail {
  farm_id: string;
  farm_name: string;
  address: string;
  crop: string | null;
  health: "needs_look" | "clear" | "not_checked";
  last_check_at: string | null;
  observation: BuddyObservation | null;
  alerts: { title: string; message: string; sent_at: string }[];
  soil: { tested_on: string; age_days: number; crop: string | null; score: number | null; label: string | null } | null;
  leaf: {
    tested_on: string;
    age_days: number;
    outcome: "disease_found" | "healthy" | "could_not_tell";
    disease: string | null;
    crop: string | null;
  } | null;
  suggest: ("soil" | "leaf")[];
  trends: BuddyTrends;
  latest_run: BuddyRunTimeline | null;
  /** The latest check's tool calls for this farm, in order, each with the answer it got. */
  live: BuddyLive;
  runs: { run_id: string; started_at: string; trigger: string | null; status: BuddyRunTimeline["status"] }[];
}

export type ToolName =
  "list_farms" | "get_recent_alerts" | "get_weather" | "get_latest_soil_test" | "get_latest_leaf_tests" | "send_alert";

export interface BuddyCall {
  tool: ToolName;
  at: string;
  state: "calling" | "done";
  /** The tool's own one-line summary of what it returned. */
  answer: string | null;
  done_at?: string;
}

export interface BuddyLive {
  run_id: string | null;
  /** The model is working out its next move (between a tool's answer and its next call). */
  thinking: boolean;
  calls: BuddyCall[];
}

export type Level = "Low" | "Moderate" | "High";

/** What the farmer's charts draw; all from stored tests and the Health buddy's own checks. */
export interface BuddyTrends {
  /** The last 14 days (oldest first): an alert that day, checked with nothing to report, or no check. */
  watch: { day: string; status: "needs_look" | "clear" | "none" }[];
  /** The weather it read, one per day it checked: risk levels and the measured values
   *  (temperature in C, humidity in %, rain of the 7 days before in mm). */
  weather: {
    at: string;
    fungal?: Level;
    heat?: Level;
    drought?: Level;
    temperature?: number | null;
    humidity?: number | null;
    rain_7d?: number | null;
  }[];
  /** What the Weather Module predicted for the day after the newest reading. */
  forecast: {
    for_day: string;
    temperature: number | null;
    humidity: number | null;
    rain_mm: number | null;
    /** The three risk levels it predicted for that day. */
    risks: { fungal: Level; heat: Level; drought: Level } | null;
  } | null;
  soil: { at: string; score: number; label: string | null }[];
  leaf: { at: string; outcome: "disease_found" | "healthy" | "could_not_tell"; disease: string | null }[];
  /** Every alert it sent about this farm (oldest first), so the charts can mark them. */
  suggestions: { at: string; title: string; next_step: NextStep | null }[];
}

export interface BuddySummary {
  farms: number;
  needs_look: number;
  checking: boolean;
  last_check_at: string | null;
  next_check_at: string;
}

/** The badge in the app's top bar, on every page. */
export function useBuddySummary(enabled: boolean) {
  return useQuery({
    queryKey: ["health-buddy", "summary"],
    queryFn: async () => (await apiClient.get<Envelope<BuddySummary>>("/health-buddy/summary/")).data.data,
    enabled,
    refetchInterval: (query) => (query.state.data?.checking ? 3000 : 60_000),
  });
}

export interface BuddyFarmStatus {
  farm_id: string;
  farm_name: string;
  health: "needs_look" | "clear" | "not_checked";
  last_check_at: string | null;
  /** The alert's title when the farm needs a look, else null. */
  alert_title: string | null;
}

export interface BuddyOverview {
  agent: { state: "operational" | "processing" | "unavailable"; reason: string | null };
  next_check_at: string;
  /** Every farm with its state after its last check, for the all-farms view. */
  farms: BuddyFarmStatus[];
  farm: BuddyFarmDetail | null;
}

interface Envelope<T> {
  success: boolean;
  message: string;
  data: T;
}

export const buddyFarmKey = (farmId: string) => ["health-buddy", "farm", farmId] as const;

export function useBuddyFarm(farmId: string | null) {
  return useQuery({
    queryKey: buddyFarmKey(farmId ?? ""),
    queryFn: async () =>
      (await apiClient.get<Envelope<BuddyOverview>>("/health-buddy/", { params: { farm_id: farmId } })).data.data,
    enabled: !!farmId,
    // Follow a check call by call while it runs (the run log is rewritten after every event).
    refetchInterval: (query) => {
      const data = query.state.data;
      return data?.farm?.latest_run?.status === "running" || data?.agent.state === "processing" ? 1000 : 60_000;
    },
  });
}

export function useBuddyRun(farmId: string | null, runId: string | null) {
  return useQuery({
    queryKey: ["health-buddy", "run", farmId ?? "", runId ?? ""],
    queryFn: async () =>
      (
        await apiClient.get<Envelope<BuddyRunTimeline>>(`/health-buddy/runs/${runId}/`, {
          params: { farm_id: farmId },
        })
      ).data.data,
    enabled: !!farmId && !!runId,
  });
}

export function useCheckFarm(farmId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      (await apiClient.post<Envelope<{ run_id: string }>>("/health-buddy/check/", { farm_id: farmId })).data.data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: buddyFarmKey(farmId ?? "") });
      queryClient.invalidateQueries({ queryKey: ["health-buddy", "summary"] });
    },
  });
}
