"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import {
  deleteAdminPrediction,
  deleteAdminUser,
  fetchAdminDashboard,
  fetchAdminPredictions,
  fetchAdminUserDetail,
  fetchAdminUsers,
  fetchAiMonitoring,
  fetchAllAdminPredictions,
  fetchAllAdminUsers,
  fetchPlatformStatistics,
  fetchSystemHealth,
  updateAdminUserRole,
  updateAdminUserStatus,
} from "./api";
import type {
  AdminPredictionListParams,
  AdminUserListParams,
  UserStatus,
} from "./types";

export const adminDashboardQueryKey = ["admin", "dashboard"] as const;
export const adminUsersQueryKey = (params: AdminUserListParams) =>
  ["admin", "users", params] as const;
export const adminUserDetailQueryKey = (userId: string) => ["admin", "users", userId] as const;
export const adminPredictionsQueryKey = (params: AdminPredictionListParams) =>
  ["admin", "predictions", params] as const;
export const adminAiMonitoringQueryKey = ["admin", "ai-monitoring"] as const;
export const adminSystemHealthQueryKey = ["admin", "system-health"] as const;
export const adminStatisticsQueryKey = ["admin", "statistics"] as const;

export function useAdminDashboard() {
  return useQuery({ queryKey: adminDashboardQueryKey, queryFn: fetchAdminDashboard });
}

export function useAdminUsers(params: AdminUserListParams) {
  return useQuery({
    queryKey: adminUsersQueryKey(params),
    queryFn: () => fetchAdminUsers(params),
  });
}

export function useAdminUserDetail(userId: string | undefined) {
  return useQuery({
    queryKey: adminUserDetailQueryKey(userId ?? ""),
    queryFn: () => fetchAdminUserDetail(userId as string),
    enabled: !!userId,
  });
}

export function useUpdateAdminUserStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: UserStatus }) =>
      updateAdminUserStatus(userId, status),
    onSuccess: (_data, { userId }) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      queryClient.invalidateQueries({ queryKey: adminUserDetailQueryKey(userId) });
      queryClient.invalidateQueries({ queryKey: adminDashboardQueryKey });
    },
  });
}

export function useUpdateAdminUserRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: "Farmer" | "Admin" }) =>
      updateAdminUserRole(userId, role),
    onSuccess: (_data, { userId }) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      queryClient.invalidateQueries({ queryKey: adminUserDetailQueryKey(userId) });
    },
  });
}

export function useDeleteAdminUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => deleteAdminUser(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      queryClient.invalidateQueries({ queryKey: adminDashboardQueryKey });
      queryClient.invalidateQueries({ queryKey: adminStatisticsQueryKey });
    },
  });
}

export function useAdminPredictions(params: AdminPredictionListParams) {
  return useQuery({
    queryKey: adminPredictionsQueryKey(params),
    queryFn: () => fetchAdminPredictions(params),
  });
}

export function useDeleteAdminPrediction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (predictionId: string) => deleteAdminPrediction(predictionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "predictions"] });
      queryClient.invalidateQueries({ queryKey: adminDashboardQueryKey });
      queryClient.invalidateQueries({ queryKey: adminStatisticsQueryKey });
    },
  });
}

export function useAiMonitoring() {
  return useQuery({ queryKey: adminAiMonitoringQueryKey, queryFn: () => fetchAiMonitoring() });
}

export function useSystemHealth() {
  return useQuery({ queryKey: adminSystemHealthQueryKey, queryFn: () => fetchSystemHealth() });
}

/** "Check again": probe every service now, skipping the backend's short cache. */
export function useCheckServicesAgain() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.fetchQuery({
      queryKey: adminAiMonitoringQueryKey,
      queryFn: () => fetchAiMonitoring(true),
      staleTime: 0,
    }).catch(() => undefined); // the error shows through the query's own state
    void queryClient.fetchQuery({
      queryKey: adminSystemHealthQueryKey,
      queryFn: () => fetchSystemHealth(true),
      staleTime: 0,
    }).catch(() => undefined); // the error shows through the query's own state
  }, [queryClient]);
}

export function usePlatformStatistics() {
  return useQuery({ queryKey: adminStatisticsQueryKey, queryFn: fetchPlatformStatistics });
}

/** Every leaf test, for the overview's trends (under the "predictions" key, so deletes refresh it). */
export function useAllAdminPredictions() {
  return useQuery({ queryKey: ["admin", "predictions", "all"], queryFn: fetchAllAdminPredictions });
}

/** Every user account, for the overview's counts (under the "users" key, so changes refresh it). */
export function useAllAdminUsers() {
  return useQuery({ queryKey: ["admin", "users", "all"], queryFn: fetchAllAdminUsers });
}
