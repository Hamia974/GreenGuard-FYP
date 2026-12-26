"use client";

import {
  AlertCircle,
  Camera,
  Check,
  ChevronDown,
  HelpCircle,
  ImageUp,
  Images,
  Leaf,
  Lightbulb,
  Sprout,
  RefreshCw,
  X,
} from "lucide-react";
import Image from "next/image";
import { useFormatter, useMessages, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { Farm } from "@/features/farms/types";
import { SUPPORTED_CROPS, type SupportedCrop } from "@/features/module1/types";
import { MIN_HEIGHT, MIN_WIDTH, validateImage, type UploadError } from "@/features/predictions/components/upload-card";
import { useAnalyzePrediction } from "@/features/predictions/hooks";
import { normalizeImage } from "@/features/predictions/normalize-image";
import type { Prediction } from "@/features/predictions/types";
import { labelFor } from "@/lib/i18n/labels";
import { useParseApiError } from "@/lib/i18n/use-api-error";

import s from "../leaf-intel.module.css";
import u from "../leaf-upload.module.css";

// WebP is accepted here and sent as a JPEG (normalizeImage).
const ACCEPT = "image/jpeg,image/jpg,image/png,image/webp";
/** "unsure" is the farmer saying they don't know; null is no answer yet. Both let Module 1 find the crop. */
type CropChoice = SupportedCrop | "unsure";
const CROP_CHOICES: CropChoice[] = [...SUPPORTED_CROPS, "unsure"];
const SW = 1.75;

/** The backend's reason for refusing the photo (e.g. its format), when it gave one, else its message. */
function analyzeErrorText(error: { message: string; fieldErrors: Record<string, string> }): string {
  return error.fieldErrors.image ?? error.message;
}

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

/**
 * "Which crop is this leaf from?" as a dropdown: the chosen crop's photo and name, and
 * a list of the eight answers (with their photos) when opened. Works by keyboard like a
 * select: arrows move, Enter or Space picks, Escape closes.
 */
function CropPicker({ value, onChange }: CropPickerProps) {
  const t = useTranslations("leafTest");
  const messages = useMessages();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const name = (item: CropChoice) => (item === "unsure" ? t("crop.notSure") : labelFor(messages.crops, item));

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus();
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const show = () => {
    setActive(value ? CROP_CHOICES.indexOf(value) : 0);
    setOpen(true);
  };
  const pick = (item: CropChoice) => {
    onChange(item);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const photo = (item: CropChoice) => (
    <span className={u.cropPhoto}>
      {item === "unsure" ? (
        <span className={u.cropUnsure}>
          <HelpCircle strokeWidth={1.5} aria-hidden="true" />
        </span>
      ) : (
        <Image src={`/images/crops/${item}.jpg`} alt="" width={96} height={96} loading="eager" />
      )}
    </span>
  );

  return (
    <section className={u.cropCard} aria-labelledby="leaf-crop-question">
      {/* The full question (and that it can be skipped) is in the title, for hover and screen readers. */}
      <h2 id="leaf-crop-question" className={u.cropHead} title={`${t("crop.question")} ${t("crop.hint")}`}>
        {t("crop.questionShort")} <span className={u.optional}>{t("crop.optional")}</span>
      </h2>

      <div ref={rootRef} className={u.select}>
        <button
          ref={triggerRef}
          type="button"
          className={u.selectButton}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby="leaf-crop-question leaf-crop-value"
          data-empty={value ? undefined : ""}
          onClick={() => (open ? setOpen(false) : show())}
          onKeyDown={(event) => {
            if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
              event.preventDefault();
              show();
            }
          }}
        >
          {value ? (
            photo(value)
          ) : (
            <span className={u.cropPhoto} aria-hidden="true">
              <Sprout strokeWidth={1.75} />
            </span>
          )}
          <span id="leaf-crop-value" className={u.selectValue}>
            {value ? name(value) : t("crop.choose")}
          </span>
          <ChevronDown strokeWidth={2} aria-hidden="true" className={u.selectChevron} />
        </button>

        {open && (
          <ul
            ref={listRef}
            className={u.options}
            role="listbox"
            tabIndex={-1}
            aria-labelledby="leaf-crop-question"
            aria-activedescendant={`leaf-crop-${CROP_CHOICES[active]}`}
            onKeyDown={(event) => {
              const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
              if (step) {
                event.preventDefault();
                setActive((active + step + CROP_CHOICES.length) % CROP_CHOICES.length);
              } else if (event.key === "Home" || event.key === "End") {
                event.preventDefault();
                setActive(event.key === "Home" ? 0 : CROP_CHOICES.length - 1);
              } else if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                pick(CROP_CHOICES[active]);
              } else if (event.key === "Escape") {
                event.preventDefault();
                setOpen(false);
                triggerRef.current?.focus();
              } else if (event.key === "Tab") {
                setOpen(false);
              }
            }}
          >
            {CROP_CHOICES.map((item, index) => (
              <li
                key={item}
                id={`leaf-crop-${item}`}
                role="option"
                aria-selected={value === item}
                data-index={index}
                data-active={index === active || undefined}
                className={u.option}
                onPointerEnter={() => setActive(index)}
                onClick={() => pick(item)}
              >
                {photo(item)}
                <span className={u.cropName}>{name(item)}</span>
                {value === item && <Check strokeWidth={2.5} aria-hidden="true" className={u.optionTick} />}
              </li>
            ))}
          </ul>
        )}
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
 * Leaf test: drop or take a photo and check it, with the crop question (optional)
 * as a small bar under it. One honest checking state while the single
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
  const [image, setImage] = useState<{ file: File; previewUrl: string } | null>(null);
  const [error, setError] = useState<UploadError | null>(null);
  const [dragging, setDragging] = useState(false);
  const analyze = useAnalyzePrediction(farm.farmId);
  const crop = cropChoice && cropChoice !== "unsure" ? cropChoice : undefined;

  useEffect(() => {
    return () => {
      if (image) URL.revokeObjectURL(image.previewUrl);
    };
  }, [image]);

  async function handleFile(picked: File | undefined) {
    if (!picked) return;
    setError(null);
    analyze.reset();
    const file = await normalizeImage(picked);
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
            <Image src="/images/brand/shield.png" alt="" width={168} height={198} priority />
            <i className={s.shieldScan} />
          </span>
          <p className={s.checkingTitle}>{t("checking.title")}</p>
          <p className={s.checkingText}>
            {cropLabel ? t("checking.withCrop", { crop: cropLabel.toLowerCase() }) : t("checking.detectCrop")}{" "}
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
          {analyzeErrorText(parseApiError(analyze.error))}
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
      <div className={u.main}>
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
                    {image.file.name} · {format.number(image.file.size / (1024 * 1024), { maximumFractionDigits: 1 })}{" "}
                    MB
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

          <div className={u.proceed}>
            <div className={u.proceedText}>
              {problems}
              {!error &&
                !analyze.isError &&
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

        {/* Under the photo: which crop it is (optional). */}
        <CropPicker value={cropChoice} onChange={setCropChoice} />
      </div>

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
