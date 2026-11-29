"use client";

import {
  AlertCircle,
  Camera,
  Check,
  HelpCircle,
  ImageUp,
  Images,
  Leaf,
  Lightbulb,
  RefreshCw,
  X,
} from "lucide-react";
import Image from "next/image";
import { useFormatter, useMessages, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { Farm } from "@/features/farms/types";
import { SUPPORTED_CROPS, type SupportedCrop } from "@/features/module1/types";
import {
  MIN_HEIGHT,
  MIN_WIDTH,
  validateImage,
  type UploadError,
} from "@/features/predictions/components/upload-card";
import { useAnalyzePrediction } from "@/features/predictions/hooks";
import type { Prediction } from "@/features/predictions/types";
import { labelFor } from "@/lib/i18n/labels";
import { useParseApiError } from "@/lib/i18n/use-api-error";

import s from "../leaf-intel.module.css";
import u from "../leaf-upload.module.css";

const ACCEPT = "image/jpeg,image/jpg,image/png";
/** "unsure" is the farmer saying they don't know; null is no answer yet. Both let Module 1 find the crop. */
type CropChoice = SupportedCrop | "unsure";
const CROP_CHOICES: CropChoice[] = [...SUPPORTED_CROPS, "unsure"];
const SW = 1.75;

/** The dashed leaf outline, shown where no photo was saved. */
export function LeafGuide() {
  return (
    <svg viewBox="0 0 150 170" aria-hidden="true" className={s.leafGuide}>
      <path d="M75 12 C 122 34 140 86 120 130 C 106 158 75 162 75 162 C 75 162 44 158 30 130 C 10 86 28 34 75 12 Z" />
      <path d="M75 160 C 75 120 75 80 75 36" />
    </svg>
  );
}

/** A leaf inside scan brackets with a slow line passing over it. Decoration only. */
function ScanMark() {
  return (
    <span className={u.mark} aria-hidden="true">
      <ImageUp strokeWidth={1.5} />
      <i className={u.markLine} />
    </span>
  );
}

interface CropPickerProps {
  value: CropChoice | null;
  onChange: (value: CropChoice) => void;
}

/** The eight answers to "Which crop is this leaf from?", as a radio group. */
function CropPicker({ value, onChange }: CropPickerProps) {
  const t = useTranslations("leafTest");
  const messages = useMessages();
  const focusIndex = value ? CROP_CHOICES.indexOf(value) : 0;

  return (
    <section className={u.cropCard} aria-labelledby="leaf-crop-question">
      <div className={u.cropHead}>
        <h2 id="leaf-crop-question">
          {t("crop.question")} <span className={u.optional}>{t("crop.optional")}</span>
        </h2>
        <p>{t("crop.hint")}</p>
      </div>
      <div
        className={u.crops}
        role="radiogroup"
        aria-labelledby="leaf-crop-question"
        onKeyDown={(event) => {
          // Arrow keys move the choice, as in any radio group.
          const step = {
            ArrowRight: 1,
            ArrowDown: 1,
            ArrowLeft: -1,
            ArrowUp: -1,
          }[event.key];
          if (!step) return;
          event.preventDefault();
          const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
          const sideways =
            event.key === "ArrowRight" || event.key === "ArrowLeft";
          const move = sideways && rtl ? -step : step;
          const index = value ? CROP_CHOICES.indexOf(value) : -1;
          const next =
            CROP_CHOICES[
              (index + move + CROP_CHOICES.length) % CROP_CHOICES.length
            ];
          onChange(next);
          const buttons =
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              "[role=radio]",
            );
          buttons[CROP_CHOICES.indexOf(next)]?.focus();
        }}
      >
        {CROP_CHOICES.map((item, index) => {
          const checked = value === item;
          return (
            <button
              key={item}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={index === focusIndex ? 0 : -1}
              className={u.crop}
              onClick={() => onChange(item)}
            >
              <span className={u.cropPhoto}>
                {item === "unsure" ? (
                  <span className={u.cropUnsure}>
                    <HelpCircle strokeWidth={1.5} aria-hidden="true" />
                  </span>
                ) : (
                  <Image
                    src={`/images/crops/${item}.jpg`}
                    alt=""
                    width={144}
                    height={144}
                  />
                )}
              </span>
              <span className={u.cropTick} aria-hidden="true">
                <Check strokeWidth={3} />
              </span>
              <span className={u.cropName}>
                {item === "unsure"
                  ? t("crop.notSure")
                  : labelFor(messages.crops, item)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

interface LeafTestFlowProps {
  farm: Farm;
  onComplete: (prediction: Prediction) => void;
  /** Shown beside the work card on wide screens (the recent leaf tests). */
  aside?: React.ReactNode;
}

/**
 * Leaf test in one card: drop or take a photo, say which crop it is
 * (optional), then check it. One honest checking state while the single
 * analyze request runs; the result itself is shown on the saved report page.
 */
export function LeafTestFlow({ farm, onComplete, aside }: LeafTestFlowProps) {
  const t = useTranslations("leafTest");
  const tUpload = useTranslations("upload");
  const messages = useMessages();
  const format = useFormatter();
  const parseApiError = useParseApiError();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [cropChoice, setCropChoice] = useState<CropChoice | null>(null);
  const [image, setImage] = useState<{ file: File; previewUrl: string } | null>(
    null,
  );
  const [error, setError] = useState<UploadError | null>(null);
  const [dragging, setDragging] = useState(false);
  const analyze = useAnalyzePrediction(farm.farmId);
  const crop = cropChoice && cropChoice !== "unsure" ? cropChoice : undefined;

  useEffect(() => {
    return () => {
      if (image) URL.revokeObjectURL(image.previewUrl);
    };
  }, [image]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    analyze.reset();
    const problem = await validateImage(file);
    if (problem) {
      setError(problem);
      return;
    }
    setImage({ file, previewUrl: URL.createObjectURL(file) });
  }

  function removeImage() {
    setImage(null);
    setError(null);
    analyze.reset();
  }

  const cropLabel = crop ? labelFor(messages.crops, crop) : null;

  // ---------- Checking: the whole screen, nothing else in view ----------
  if (analyze.isPending && image) {
    return createPortal(
      <div className={`${s.page} ${s.checkingWrap}`} data-intel-page="">
        <div className={s.checking} role="status" aria-live="polite">
          <span className={s.shield} aria-hidden="true">
            <Image
              src="/images/brand/shield.png"
              alt=""
              width={168}
              height={198}
              priority
            />
            <i className={s.shieldScan} />
          </span>
          <p className={s.checkingTitle}>{t("checking.title")}</p>
          <p className={s.checkingText}>
            {cropLabel
              ? t("checking.withCrop", { crop: cropLabel.toLowerCase() })
              : t("checking.detectCrop")}{" "}
            {t("checking.wait")}
          </p>
        </div>
      </div>,
      document.body,
    );
  }

  const problems = (
    <>
      {error && (
        <p className={s.error} role="alert">
          <AlertCircle strokeWidth={SW} aria-hidden="true" />
          {tUpload(`errors.${error}`, { width: MIN_WIDTH, height: MIN_HEIGHT })}
        </p>
      )}
      {analyze.isError && (
        <p className={s.error} role="alert">
          <AlertCircle strokeWidth={SW} aria-hidden="true" />
          {parseApiError(analyze.error).message}
        </p>
      )}
    </>
  );

  const submit = () => {
    if (!image) return;
    analyze
      .mutateAsync({ image: image.file, crop })
      .then(onComplete)
      .catch(() => {});
  };

  // ---------- Photo, crop, then check ----------
  return (
    <div className={u.flow} data-solo={aside ? undefined : ""}>
      <section className={u.work} aria-labelledby="leaf-photo-title">
        <div
          className={u.drop}
          data-dragging={dragging || undefined}
          data-has-photo={image ? "" : undefined}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void handleFile(event.dataTransfer.files?.[0]);
          }}
        >
          {image ? (
            <div className={u.chosen}>
              <figure className={u.preview}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the chosen file */}
                <img src={image.previewUrl} alt={t("photo.previewAlt")} />
              </figure>
              <div className={u.chosenText}>
                <p className={u.ready}>
                  <Check strokeWidth={2.5} aria-hidden="true" />
                  {t("photo.ready")}
                </p>
                <h2 id="leaf-photo-title" className={u.title}>
                  {cropLabel ? t("photo.readyTitleCrop", { crop: cropLabel.toLowerCase() }) : t("photo.readyTitle")}
                </h2>
                <p className={u.file} dir="ltr">
                  {image.file.name} · {format.number(image.file.size / (1024 * 1024), { maximumFractionDigits: 1 })} MB
                </p>
                <div className={u.smallButtons}>
                  <button type="button" className={u.smallButton} onClick={() => galleryRef.current?.click()}>
                    <RefreshCw strokeWidth={SW} aria-hidden="true" />
                    {t("photo.replace")}
                  </button>
                  <button type="button" className={u.smallButton} onClick={removeImage}>
                    <X strokeWidth={SW} aria-hidden="true" />
                    {t("photo.remove")}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className={u.empty}>
              <ScanMark />
              <h2 id="leaf-photo-title" className={u.title}>
                {t("photo.dropTitle")}
              </h2>
              <p className={u.text}>{t("photo.dropOr")}</p>
              <div className={u.buttons}>
                <button type="button" className={s.btnGlass} onClick={() => cameraRef.current?.click()}>
                  <Camera strokeWidth={SW} aria-hidden="true" />
                  {t("photo.take")}
                </button>
                <button type="button" className={s.btnGlass} onClick={() => galleryRef.current?.click()}>
                  <Images strokeWidth={SW} aria-hidden="true" />
                  {t("photo.choose")}
                </button>
              </div>
              <p className={u.hint}>{t("photo.hint")}</p>
            </div>
          )}
        </div>

        <CropPicker value={cropChoice} onChange={setCropChoice} />

        <div className={u.proceed}>
          <div className={u.proceedText}>
            {problems}
            {!error && !analyze.isError &&
              (image ? (
                <p>{t("photo.readyText", { farm: farm.farmName })}</p>
              ) : (
                <p className={u.tip}>
                  <Lightbulb strokeWidth={SW} aria-hidden="true" />
                  <span>
                    <b>{t("photo.tipLabel")}</b> {t("photo.tip")}
                  </span>
                </p>
              ))}
          </div>
          <button type="button" className={s.btnPrimary} onClick={submit} disabled={!image}>
            <Leaf strokeWidth={SW} aria-hidden="true" />
            {t("photo.submit")}
          </button>
        </div>
      </section>

      {aside && <div className={u.aside}>{aside}</div>}

      <input
        ref={cameraRef}
        type="file"
        accept={ACCEPT}
        capture="environment"
        hidden
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <input
        ref={galleryRef}
        type="file"
        accept={ACCEPT}
        hidden
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </div>
  );
}
