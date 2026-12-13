"use client";

import { useQueries } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, History as HistoryIcon, ScanLine } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { PageIntro } from "@/components/layout/page-intro";
import { useFarms } from "@/features/farms/hooks";
import { HistoryRow } from "@/features/history/components/history-row";
import { HistoryToolbar } from "@/features/history/components/history-toolbar";
import h from "@/features/history/history-intel.module.css";
import { useDeleteHistoryPrediction, useHistory } from "@/features/history/hooks";
import type { HistorySort } from "@/features/history/types";
import l from "@/features/leaf-test/leaf-intel.module.css";
import { fetchPrediction } from "@/features/predictions/api";
import { predictionQueryKey } from "@/features/predictions/hooks";
import { useParseApiError } from "@/lib/i18n/use-api-error";

// REST_API_SPEC.md section 6 gives no default page size; 10 matches
// UI_SPECIFICATION.md 13.18 ("10 reports per page").
const LIMIT = 10;

export default function HistoryPage() {
  const t = useTranslations("history");
  const tPages = useTranslations("navigation.pages");
  const tCommon = useTranslations("common");
  const parseApiError = useParseApiError();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<HistorySort>("newest");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const history = useHistory({ page, limit: LIMIT, search, sort, fromDate, toDate });
  const deleteHistory = useDeleteHistoryPrediction();
  const farms = useFarms();
  const records = history.data ?? [];

  // Each row's full report, for its photo, farm and verdict (shared with the report page's cache).
  const details = useQueries({
    queries: records.map((record) => ({
      queryKey: predictionQueryKey(record.predictionId),
      queryFn: () => fetchPrediction(record.predictionId),
      staleTime: 5 * 60 * 1000,
    })),
    combine: (results) => results.map((result) => result.data),
  });

  function updateFilter<T>(setter: (value: T) => void) {
    return (value: T) => {
      setPage(1);
      setter(value);
    };
  }

  const confirmDelete = async (predictionId: string) => {
    setDeleteError(null);
    try {
      await deleteHistory.mutateAsync(predictionId);
      setConfirmingId(null);
    } catch (error) {
      setDeleteError(parseApiError(error).message);
    }
  };

  // The list response has no total count, so a full page is the only sign of another one.
  const hasNextPage = records.length === LIMIT;
  const filtered = Boolean(search || fromDate || toDate);

  return (
    <div className={l.page} data-intel-page="">
      <PageIntro title={tPages("history.title")} subtitle={tPages("history.subtitle")} />
      <HistoryToolbar
        search={search}
        sort={sort}
        fromDate={fromDate}
        toDate={toDate}
        onSearchChange={updateFilter(setSearch)}
        onSortChange={updateFilter(setSort)}
        onFromDateChange={updateFilter(setFromDate)}
        onToDateChange={updateFilter(setToDate)}
      />

      {deleteError && (
        <p className={h.error} role="alert">
          {deleteError}
        </p>
      )}

      {history.isLoading && (
        <div className={h.list} aria-hidden="true">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className={h.skeletonRow} />
          ))}
        </div>
      )}

      {!history.isLoading && history.isError && (
        <div className={l.emptyState} role="alert">
          <h2>{t("page.loadErrorTitle")}</h2>
          <p>{parseApiError(history.error).message}</p>
          <button type="button" className={l.btnGlass} onClick={() => history.refetch()}>
            {t("page.tryAgain")}
          </button>
        </div>
      )}

      {!history.isLoading && !history.isError && records.length === 0 && (
        <div className={l.emptyState}>
          <HistoryIcon strokeWidth={1.75} className={h.emptyIcon} aria-hidden="true" />
          <h2>{filtered ? t("page.noMatchTitle") : t("emptyTitle")}</h2>
          <p>{filtered ? t("page.noMatchText") : t("emptyDescription")}</p>
          {!filtered && (
            <Link href="/quick-scan" className={l.btnPrimary}>
              <ScanLine strokeWidth={1.75} aria-hidden="true" />
              {t("emptyAction")}
            </Link>
          )}
        </div>
      )}

      {!history.isLoading && !history.isError && records.length > 0 && (
        <section aria-label={t("page.listLabel")}>
          <ul className={h.list}>
            {records.map((record, index) => (
              <HistoryRow
                key={record.predictionId}
                record={record}
                detail={details[index]}
                farmName={farms.data?.find((farm) => farm.farmId === details[index]?.farmId)?.farmName}
                isConfirmingDelete={confirmingId === record.predictionId}
                isDeleting={deleteHistory.isPending && confirmingId === record.predictionId}
                onRequestDelete={() => setConfirmingId(record.predictionId)}
                onCancelDelete={() => setConfirmingId(null)}
                onConfirmDelete={() => confirmDelete(record.predictionId)}
                index={index}
              />
            ))}
          </ul>

          {(page > 1 || hasNextPage) && (
            <nav className={h.pager} aria-label={t("page.pages")}>
              <button type="button" disabled={page === 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>
                <ArrowLeft strokeWidth={1.75} className="rtl:-scale-x-100" aria-hidden="true" />
                {tCommon("previous")}
              </button>
              <span>{tCommon("page", { page })}</span>
              <button type="button" disabled={!hasNextPage} onClick={() => setPage((current) => current + 1)}>
                {tCommon("next")}
                <ArrowRight strokeWidth={1.75} className="rtl:-scale-x-100" aria-hidden="true" />
              </button>
            </nav>
          )}
        </section>
      )}
    </div>
  );
}
