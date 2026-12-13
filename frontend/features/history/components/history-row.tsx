"use client";

import { ArrowRight, Leaf, Trash2 } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import { ConfirmStrip } from "@/components/layout/confirm-strip";
import type { HistoryListItem } from "@/features/history/types";
import { DiseaseName } from "@/features/module1/components/disease-name";
import type { Prediction } from "@/features/predictions/types";

import s from "../history-intel.module.css";

const SW = 1.75;

export type CheckStatus = "healthy" | "diseased" | "uncertain";

/** Module 1's own verdict; before the full report loads only "unclear" can be told apart. */
export function checkStatusOf(record: HistoryListItem, detail: Prediction | undefined): CheckStatus | null {
  const disease = detail?.disease;
  if (disease) {
    if (disease.status === "uncertain" || !disease.prediction) return "uncertain";
    return disease.prediction.isHealthy ? "healthy" : "diseased";
  }
  return record.diagnosis === null ? "uncertain" : null;
}

function Photo({ src }: { src: string | null | undefined }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || src === failed) {
    return (
      <span className={s.photo} data-empty="">
        <Leaf strokeWidth={SW} aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className={s.photo}>
      {/* Report photos come from the API's media storage, so a plain img is used. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" onError={() => setFailed(src)} />
    </span>
  );
}

interface HistoryRowProps {
  record: HistoryListItem;
  detail: Prediction | undefined;
  farmName: string | undefined;
  isConfirmingDelete: boolean;
  isDeleting: boolean;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  index: number;
}

/** One saved leaf test: photo, result, farm and date, with its report a tap away. */
export function HistoryRow({
  record,
  detail,
  farmName,
  isConfirmingDelete,
  isDeleting,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
  index,
}: HistoryRowProps) {
  const t = useTranslations("history.page");
  const tCard = useTranslations("history.card");
  const tDisease = useTranslations("disease");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const status = checkStatusOf(record, detail);
  const match = detail?.disease?.prediction;
  const confidence = record.confidence;

  return (
    <li className={s.row} data-status={status ?? "loading"} style={{ "--i": index } as React.CSSProperties}>
      <Link href={`/predictions/${record.predictionId}`} className={s.rowLink}>
        <Photo src={detail?.uploadedImage} />
        <span className={s.rowText}>
          <span className={s.result}>
            {record.diagnosis ? (
              <DiseaseName displayName={match?.displayName ?? record.diagnosis} disease={match?.disease} />
            ) : (
              tDisease("noConfidentResult")
            )}
          </span>
          <span className={s.meta}>
            {status && <span className={s.status}>{t(`status.${status}`)}</span>}
            {farmName && <span>{farmName}</span>}
            <span>{format.dateTime(new Date(record.createdAt), "dateTimeMedium")}</span>
          </span>
        </span>
        {confidence !== null && (
          <span className={s.sure}>
            <span className={s.sureValue}>{t("sure", { value: Math.round(confidence * 100) })}</span>
            <span className={s.sureTrack} aria-hidden="true">
              <i style={{ width: `${Math.round(confidence * 100)}%` }} />
            </span>
          </span>
        )}
        <span className={s.open}>
          {t("open")}
          <ArrowRight strokeWidth={SW} className="rtl:-scale-x-100" aria-hidden="true" />
        </span>
      </Link>

      <button
        type="button"
        className={s.delete}
        onClick={onRequestDelete}
        aria-label={t("delete")}
        title={tCommon("delete")}
      >
        <Trash2 strokeWidth={SW} aria-hidden="true" />
      </button>

      {isConfirmingDelete && (
        <ConfirmStrip message={tCard("confirmDelete")} isBusy={isDeleting} onConfirm={onConfirmDelete} onCancel={onCancelDelete} />
      )}
    </li>
  );
}
