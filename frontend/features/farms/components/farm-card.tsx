"use client";

import { Check, ChevronRight, MapPin, Pencil, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";

import { ConfirmStrip } from "@/components/layout/confirm-strip";
import { Badge } from "@/features/dashboard/components/intel";
import { LEAF_TO_STATUS } from "@/features/dashboard/lib/home-status";
import type { RecentCheck } from "@/features/dashboard/lib/leaf-status";
import type { Farm } from "@/features/farms/types";
import { isInPakistan } from "@/features/geo/geo";
import { DiseaseName } from "@/features/module1/components/disease-name";

import s from "../farms-intel.module.css";

const SW = 1.75;

interface FarmCardProps {
  farm: Farm;
  /** This farm's latest leaf test among the recent ones, if any. */
  lastCheck: RecentCheck | undefined;
  isLoadingChecks: boolean;
  isSelected: boolean;
  isConfirmingDelete: boolean;
  isDeleting: boolean;
  onSelect: () => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}

/** One farm: where it is, its last leaf test, and making it the farm every page uses. */
export function FarmCard({
  farm,
  lastCheck,
  isLoadingChecks,
  isSelected,
  isConfirmingDelete,
  isDeleting,
  onSelect,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}: FarmCardProps) {
  const t = useTranslations("farms.page");
  const tCard = useTranslations("farms.card");
  const tCommon = useTranslations("common");
  const tRecent = useTranslations("dashboard.recent");
  const format = useFormatter();

  let lastTest: React.ReactNode = <span className={s.factNone}>{isLoadingChecks ? "…" : t("noLeaf")}</span>;
  if (lastCheck) {
    const { row, detail, status } = lastCheck;
    const match = detail?.disease?.prediction;
    let title: React.ReactNode = tRecent("pendingTitle");
    if (status === "diseased") {
      title = <DiseaseName displayName={match?.displayName ?? row.diagnosis ?? ""} disease={match?.disease} />;
    } else if (status === "uncertain") {
      title = tRecent("uncertainTitle");
    } else if (status === "healthy") {
      title = tRecent("healthyTitle");
    }
    lastTest = (
      <Link href={`/predictions/${row.predictionId}`} className={s.lastTest}>
        {status && <Badge status={LEAF_TO_STATUS[status]} />}
        <span className={s.lastTestText}>
          <b>{title}</b>
          <small>{format.dateTime(new Date(row.createdAt), { day: "numeric", month: "short", year: "numeric" })}</small>
        </span>
        <ChevronRight strokeWidth={SW} aria-hidden="true" className="rtl:-scale-x-100" />
      </Link>
    );
  }

  return (
    <li className={s.farm} data-selected={isSelected || undefined}>
      <div className={s.farmTop}>
        <span className={s.farmPin} aria-hidden="true">
          <MapPin strokeWidth={SW} />
        </span>
        <div className={s.farmName}>
          <h3>{farm.farmName}</h3>
          {farm.address && <p className={s.address}>{farm.address}</p>}
          <p className={s.coords}>
            <span dir="ltr">
              {farm.latitude.toFixed(4)}° N · {farm.longitude.toFixed(4)}° E
            </span>
          </p>
        </div>
        {isSelected ? (
          <span className={s.inUse}>
            <Check strokeWidth={2} aria-hidden="true" />
            {t("inUse")}
          </span>
        ) : (
          <button type="button" className={s.useButton} onClick={onSelect}>
            {t("useFarm")}
          </button>
        )}
      </div>

      {!isInPakistan(farm.latitude, farm.longitude) && (
        <p className={s.outside}>
          <TriangleAlert strokeWidth={SW} aria-hidden="true" />
          {t("outsidePakistan")}
        </p>
      )}

      <dl className={s.facts}>
        <div>
          <dt>{t("lastLeaf")}</dt>
          <dd>{lastTest}</dd>
        </div>
        <div>
          <dt>{t("added")}</dt>
          <dd>{format.dateTime(new Date(farm.createdAt), { day: "numeric", month: "short", year: "numeric" })}</dd>
        </div>
      </dl>

      <div className={s.farmActions}>
        <Link href={`/farms/${farm.farmId}/edit`} className={s.textButton} aria-label={t("editFarm", { farm: farm.farmName })}>
          <Pencil strokeWidth={SW} aria-hidden="true" />
          {tCommon("edit")}
        </Link>
        <button
          type="button"
          className={s.textButton}
          data-danger=""
          onClick={onRequestDelete}
          aria-label={t("deleteFarm", { farm: farm.farmName })}
        >
          <Trash2 strokeWidth={SW} aria-hidden="true" />
          {tCommon("delete")}
        </button>
      </div>

      {isConfirmingDelete && (
        <ConfirmStrip message={tCard("confirmDelete")} isBusy={isDeleting} onConfirm={onConfirmDelete} onCancel={onCancelDelete} />
      )}
    </li>
  );
}
