"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import type { HistorySort } from "@/features/history/types";

import s from "../history-intel.module.css";

interface HistoryToolbarProps {
  search: string;
  sort: HistorySort;
  fromDate: string;
  toDate: string;
  onSearchChange: (value: string) => void;
  onSortChange: (value: HistorySort) => void;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
}

/** Search, order and dates for the history list, in one bar. */
export function HistoryToolbar({
  search,
  sort,
  fromDate,
  toDate,
  onSearchChange,
  onSortChange,
  onFromDateChange,
  onToDateChange,
}: HistoryToolbarProps) {
  const t = useTranslations("history.filters");
  const tCommon = useTranslations("common");
  const [searchInput, setSearchInput] = useState(search);

  // The list (and the request behind it) follows the typing after a short pause.
  useEffect(() => {
    const timeout = setTimeout(() => onSearchChange(searchInput), 400);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  return (
    <div className={s.toolbar} role="search">
      <label className={s.search}>
        <Search strokeWidth={1.75} aria-hidden="true" />
        <span className="sr-only">{tCommon("search")}</span>
        <input
          type="search"
          placeholder={t("searchPlaceholder")}
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
        />
      </label>

      <div className={s.order} role="group" aria-label={tCommon("sort")}>
        {(["newest", "oldest"] as const).map((value) => (
          <button key={value} type="button" aria-pressed={sort === value} onClick={() => onSortChange(value)}>
            {tCommon(value)}
          </button>
        ))}
      </div>

      <label className={s.date}>
        <span>{t("from")}</span>
        <input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => onFromDateChange(event.target.value)} />
      </label>
      <label className={s.date}>
        <span>{t("to")}</span>
        <input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => onToDateChange(event.target.value)} />
      </label>
    </div>
  );
}
