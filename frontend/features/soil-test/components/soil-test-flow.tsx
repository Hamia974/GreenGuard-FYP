"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, Check, CloudSun, Sprout } from "lucide-react";
import Image from "next/image";
import { useMessages, useTranslations } from "next-intl";
import { useState } from "react";
import { createPortal } from "react-dom";
import { type FieldError, useForm } from "react-hook-form";

import { FieldError as FieldErrorText } from "@/components/ui/field-error";
import type { Farm } from "@/features/farms/types";
import l from "@/features/leaf-test/leaf-intel.module.css";
import {
  CROP_VALUES,
  DAYS_SINCE_FERTILIZER_VALUES,
  FERTILIZER_TYPE_VALUES,
  GROWTH_STAGE_VALUES,
  IRRIGATION_ADEQUACY_VALUES,
  IRRIGATION_SOURCE_VALUES,
  NONE_VISIBLE_KEY,
  NOT_APPLICABLE_VALUE,
  NO_FERTILIZER_VALUE,
  SOIL_TYPE_VALUES,
  SYMPTOM_KEYS,
  cropImageSrc,
  defaultSymptoms,
  irrigationSourceImageSrc,
  soilTypeImageSrc,
  symptomImageSrc,
} from "@/features/module2/field-options";
import { type Module2FormValues, module2Schema } from "@/features/module2/schemas";
import type { VoiceField, VoiceFillResult } from "@/features/module2/api";
import type { Module2Result } from "@/features/module2/types";
import { labelFor } from "@/lib/i18n/labels";
import { useParseApiError } from "@/lib/i18n/use-api-error";

import s from "../soil-intel.module.css";
import { VoiceFill } from "./voice-fill";

const SW = 1.75;

/** The seven steps, top to bottom like layers of soil. */
export const LAYER_KEYS = ["crop", "soil", "fertilizer", "water", "leaves", "weather", "meter"] as const;

/** One soil colour per step, from the crop above ground down to the deepest layer. */
export const LAYER_COLORS = ["#7f9356", "#cfbb99", "#a8956c", "#889063", "#8a6f3d", "#6b5530", "#4c3d19"];

const STEP_COUNT = LAYER_KEYS.length;

/** The fields each step validates before the next one (same as before the redesign). */
const STEP_FIELDS: Record<number, (keyof Module2FormValues)[]> = {
  1: ["crop", "growthStage"],
  2: ["soilType"],
  3: ["lastFertilizerType", "daysSinceFertilizer"],
  4: ["irrigationSource", "irrigationAdequacy"],
  5: ["symptoms"],
  6: [],
  7: ["phValue", "soilMoisturePct", "lightIntensityLux"],
};

/** What the farmer can say on each step (none on the weather step: the server fetches it). */
const STEP_VOICE_FIELDS: Record<number, VoiceField[]> = {
  1: ["crop", "growth_stage"],
  2: ["soil_type"],
  3: ["last_fertilizer_type", "days_since_fertilizer"],
  4: ["irrigation_source", "irrigation_adequacy"],
  5: ["symptoms"],
  7: ["ph_value", "soil_moisture_pct", "light_intensity_lux"],
};

/** The speech service's field names in the form's own names. */
const VOICE_TO_FORM: Record<VoiceField, keyof Module2FormValues> = {
  crop: "crop",
  growth_stage: "growthStage",
  soil_type: "soilType",
  last_fertilizer_type: "lastFertilizerType",
  days_since_fertilizer: "daysSinceFertilizer",
  irrigation_source: "irrigationSource",
  irrigation_adequacy: "irrigationAdequacy",
  symptoms: "symptoms",
  ph_value: "phValue",
  soil_moisture_pct: "soilMoisturePct",
  light_intensity_lux: "lightIntensityLux",
};

/** Every answer the farmer can speak except the leaf signs, which are a set of ticks. */
const VOICE_FORM_FIELDS = [
  "crop",
  "growthStage",
  "soilType",
  "lastFertilizerType",
  "daysSinceFertilizer",
  "irrigationSource",
  "irrigationAdequacy",
  "phValue",
  "soilMoisturePct",
  "lightIntensityLux",
] as const;

/** Meter readings are required: an empty box becomes undefined so the schema's "required" error fires. */
function parseRequiredNumber(raw: string): number | undefined {
  return raw === "" ? undefined : Number(raw);
}

/** The seven steps as a thin strip of soil layers: answered ones take their colour. */
function LayerStrip({ step, summaries }: { step: number; summaries: (string | null)[] }) {
  const t = useTranslations("soilTest");
  return (
    <ol className={s.strip} aria-label={t("profile.label")}>
      {LAYER_KEYS.map((key, index) => {
        const state = index < step - 1 ? "done" : index === step - 1 ? "now" : "todo";
        return (
          <li
            key={key}
            data-state={state}
            aria-current={state === "now" ? "step" : undefined}
            title={summaries[index] ?? undefined}
          >
            <i style={state === "done" ? { background: LAYER_COLORS[index] } : undefined} aria-hidden="true" />
            <span>{t(`layers.${key}`)}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** A sprout that grows while the soil check runs. Decoration only. */
export function GrowingSprout() {
  return (
    <svg className={s.sprout} viewBox="0 0 116 116" aria-hidden="true">
      <path className={s.sproutSoil} d="M24 100H92" />
      <path className={s.sproutStem} d="M58 100C58 80 58 64 58 40" />
      <path className={`${s.sproutLeaf} ${s.sproutLeafStart}`} d="M58 58C40 58 28 48 26 30C44 30 56 40 58 58Z" />
      <path className={`${s.sproutLeaf} ${s.sproutLeafEnd}`} d="M58 44C60 28 72 18 90 16C90 34 76 44 58 44Z" />
    </svg>
  );
}

interface SoilTestFlowProps {
  farm: Farm;
  onSubmit: (values: Module2FormValues) => Promise<Module2Result>;
  onComplete: (result: Module2Result, values: Module2FormValues) => void;
}

/**
 * The 7-step soil questionnaire, one question at a time in one card, with a
 * thin strip of soil layers as progress. The questions, rules and submitted
 * values are unchanged; weather (step 6) is fetched by the server, never asked.
 */
export function SoilTestFlow({ farm, onSubmit, onComplete }: SoilTestFlowProps) {
  const t = useTranslations("soilTest");
  const tWizard = useTranslations("soil.wizard");
  const messages = useMessages();
  const parseApiError = useParseApiError();
  const options = messages.soil.options;
  const [step, setStep] = useState(1);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    watch,
    getValues,
    setValue,
    trigger,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Module2FormValues>({
    resolver: zodResolver(module2Schema),
    defaultValues: { symptoms: defaultSymptoms() },
  });

  const values = watch();
  const symptoms = values.symptoms ?? defaultSymptoms();
  const isNoFertilizer = values.lastFertilizerType === NO_FERTILIZER_VALUE;
  const symptomsError = errors.symptoms as unknown as FieldError | undefined;

  const goNext = async () => {
    const fields = STEP_FIELDS[step];
    const valid = fields.length === 0 || (await trigger(fields));
    if (valid) setStep((current) => Math.min(current + 1, STEP_COUNT));
  };
  const goBack = () => setStep((current) => Math.max(current - 1, 1));

  const submit = async (formValues: Module2FormValues) => {
    setFormError(null);
    try {
      const result = await onSubmit(formValues);
      onComplete(result, formValues);
    } catch (error) {
      setFormError(parseApiError(error).message);
    }
  };

  // Answers heard in the farmer's voice go into the form; nothing is sent until
  // the farmer checks each layer and taps the last button, as when tapping.
  // Returns this step's fields that are still empty, so the farmer is told what to add.
  const applyVoiceAnswers = (answers: VoiceFillResult["answers"]): VoiceField[] => {
    for (const field of VOICE_FORM_FIELDS) {
      const value = answers[field];
      if (value === undefined || value === null) continue;
      setValue(field, value as never, { shouldValidate: true });
    }
    if (answers.symptoms?.length) {
      const next = defaultSymptoms();
      for (const key of answers.symptoms) if (key in next) next[key] = true;
      setValue("symptoms", next, { shouldValidate: true });
    }
    const now = getValues();
    return (STEP_VOICE_FIELDS[step] ?? []).filter((field) => {
      const name = VOICE_TO_FORM[field];
      if (name === "symptoms") return !SYMPTOM_KEYS.some((key) => now.symptoms?.[key]);
      const value = now[name];
      return value === undefined || value === "" || (typeof value === "number" && Number.isNaN(value));
    });
  };

  // The question on screen, for the "Listen" button.
  const stepQuestion: Record<number, string> = {
    1: `${tWizard("questions.crop")} ${tWizard("questions.growthStage")}`,
    2: tWizard("questions.soilType"),
    3: `${tWizard("questions.lastFertilizerType")} ${tWizard("questions.daysSinceFertilizer")}`,
    4: `${tWizard("questions.irrigationSource")} ${tWizard("questions.irrigationAdequacy")}`,
    5: tWizard("questions.symptoms"),
    7: `${t("meter.title")} ${t("meter.intro")}`,
  };

  const toggleSymptom = (key: string) => {
    const checked = !symptoms[key];
    const next =
      key === NONE_VISIBLE_KEY
        ? checked
          ? { ...defaultSymptoms(), [NONE_VISIBLE_KEY]: true }
          : { ...symptoms, [NONE_VISIBLE_KEY]: false }
        : {
            ...symptoms,
            [key]: checked,
            [NONE_VISIBLE_KEY]: checked ? false : symptoms[NONE_VISIBLE_KEY],
          };
    setValue("symptoms", next, { shouldValidate: true });
  };

  // What each answered step shows when you point at its layer.
  const signCount = SYMPTOM_KEYS.filter((key) => key !== NONE_VISIBLE_KEY && symptoms[key]).length;
  const summaries: (string | null)[] = [
    values.crop && values.growthStage
      ? `${labelFor(messages.crops, values.crop)} · ${labelFor(options.growthStage, values.growthStage)}`
      : null,
    values.soilType ? labelFor(options.soilType, values.soilType) : null,
    values.lastFertilizerType ? labelFor(options.lastFertilizerType, values.lastFertilizerType) : null,
    values.irrigationSource ? labelFor(options.irrigationSource, values.irrigationSource) : null,
    step > 5 ? (signCount === 0 ? t("summary.leavesNone") : t("summary.leavesCount", { count: signCount })) : null,
    step > 6 ? t("summary.weather") : null,
    null,
  ];

  const chips = (field: keyof Module2FormValues, list: string[], labels: Record<string, string>) => (
    <div className={s.chips} role="radiogroup">
      {list.map((value) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={values[field] === value}
          className={s.chip}
          onClick={() => {
            setValue(field, value as never, { shouldValidate: true });
            if (field === "lastFertilizerType") {
              if (value === NO_FERTILIZER_VALUE) {
                setValue("daysSinceFertilizer", NOT_APPLICABLE_VALUE, { shouldValidate: true });
              } else if (values.daysSinceFertilizer === NOT_APPLICABLE_VALUE) {
                setValue("daysSinceFertilizer", "" as never, { shouldValidate: false });
              }
            }
          }}
        >
          {labelFor(labels, value)}
        </button>
      ))}
    </div>
  );

  const photos = (
    field: "soilType" | "irrigationSource",
    list: string[],
    labels: Record<string, string>,
    image: (value: string) => string,
    hints?: Record<string, string>
  ) => (
    <div className={s.photos} role="radiogroup">
      {list.map((value) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={values[field] === value}
          className={s.photo}
          onClick={() => setValue(field, value, { shouldValidate: true })}
        >
          <Image src={image(value)} alt="" width={84} height={84} />
          <span>
            <b>{labelFor(labels, value)}</b>
            {hints && <small>{labelFor(hints, value, "")}</small>}
          </span>
        </button>
      ))}
    </div>
  );

  // ---------- Checking: the whole screen, nothing else in view (as the leaf test) ----------
  if (isSubmitting) {
    return createPortal(
      <div className={`${l.page} ${l.checkingWrap}`} data-intel-page="">
        <div className={l.checking} role="status" aria-live="polite">
          <GrowingSprout />
          <p className={l.checkingTitle}>{t("checking.title")}</p>
          <p className={l.checkingText}>{t("checking.text")}</p>
        </div>
      </div>,
      document.body
    );
  }

  // ---------- Questions ----------
  return (
    <form className={s.card} onSubmit={handleSubmit(submit)} noValidate>
      <LayerStrip step={step} summaries={summaries} />

      <div className={s.body}>
        <p className={s.stepLabel}>{t("layerOf", { step, name: t(`layers.${LAYER_KEYS[step - 1]}`) })}</p>

        {STEP_VOICE_FIELDS[step] && (
          <VoiceFill key={step} fields={STEP_VOICE_FIELDS[step]} question={stepQuestion[step]} onAnswers={applyVoiceAnswers} />
        )}

        {formError && (
          <p className={l.error} role="alert">
            {formError}
          </p>
        )}

        {step === 1 && (
          <>
            <div className={s.group}>
              <h2 className={s.question}>{tWizard("questions.crop")}</h2>
              <div className={s.dial} role="radiogroup">
                {CROP_VALUES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={values.crop === value}
                    className={s.dialOption}
                    onClick={() => setValue("crop", value, { shouldValidate: true })}
                  >
                    <span className={s.dialPhoto}>
                      <Image src={cropImageSrc(value)} alt="" width={56} height={56} />
                    </span>
                    {labelFor(messages.crops, value)}
                  </button>
                ))}
              </div>
              <FieldErrorText message={errors.crop?.message} />
            </div>
            <div className={s.group}>
              <h3 className={s.subQuestion}>{tWizard("questions.growthStage")}</h3>
              {chips("growthStage", GROWTH_STAGE_VALUES, options.growthStage)}
              <FieldErrorText message={errors.growthStage?.message} />
            </div>
          </>
        )}

        {step === 2 && (
          <div className={s.group}>
            <h2 className={s.question}>{tWizard("questions.soilType")}</h2>
            {photos("soilType", SOIL_TYPE_VALUES, options.soilType, soilTypeImageSrc, options.soilTypeHint)}
            <FieldErrorText message={errors.soilType?.message} />
          </div>
        )}

        {step === 3 && (
          <>
            <div className={s.group}>
              <h2 className={s.question}>{tWizard("questions.lastFertilizerType")}</h2>
              {chips("lastFertilizerType", FERTILIZER_TYPE_VALUES, options.lastFertilizerType)}
              <FieldErrorText message={errors.lastFertilizerType?.message} />
            </div>
            {!isNoFertilizer && (
              <div className={s.group}>
                <h3 className={s.subQuestion}>{tWizard("questions.daysSinceFertilizer")}</h3>
                {chips(
                  "daysSinceFertilizer",
                  DAYS_SINCE_FERTILIZER_VALUES.filter((value) => value !== NOT_APPLICABLE_VALUE),
                  options.daysSinceFertilizer
                )}
                <FieldErrorText message={errors.daysSinceFertilizer?.message} />
              </div>
            )}
          </>
        )}

        {step === 4 && (
          <>
            <div className={s.group}>
              <h2 className={s.question}>{tWizard("questions.irrigationSource")}</h2>
              {photos("irrigationSource", IRRIGATION_SOURCE_VALUES, options.irrigationSource, irrigationSourceImageSrc)}
              <FieldErrorText message={errors.irrigationSource?.message} />
            </div>
            <div className={s.group}>
              <h3 className={s.subQuestion}>{tWizard("questions.irrigationAdequacy")}</h3>
              {chips("irrigationAdequacy", IRRIGATION_ADEQUACY_VALUES, options.irrigationAdequacy)}
              <FieldErrorText message={errors.irrigationAdequacy?.message} />
            </div>
          </>
        )}

        {step === 5 && (
          <div className={s.group}>
            <h2 className={s.question}>{tWizard("questions.symptoms")}</h2>
            <p className={s.help}>{tWizard("symptomsHint")}</p>
            <div className={s.signs}>
              {SYMPTOM_KEYS.filter((key) => key !== NONE_VISIBLE_KEY).map((key) => {
                const label = labelFor(options.symptoms, key);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={!!symptoms[key]}
                    className={s.sign}
                    onClick={() => toggleSymptom(key)}
                  >
                    <Image src={symptomImageSrc(key)} alt={tWizard("symptomPhotoAlt", { symptom: label })} width={200} height={150} />
                    <i aria-hidden="true">
                      <Check strokeWidth={3} />
                    </i>
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
            <div className={s.chips}>
              <button
                type="button"
                aria-pressed={!!symptoms[NONE_VISIBLE_KEY]}
                className={s.chip}
                onClick={() => toggleSymptom(NONE_VISIBLE_KEY)}
              >
                {tWizard("noneOfThese")}
              </button>
            </div>
            <FieldErrorText message={symptomsError?.message} />
          </div>
        )}

        {step === 6 && (
          <div className={s.weather}>
            <CloudSun strokeWidth={SW} aria-hidden="true" />
            <h2 className={s.question}>{tWizard("weatherStep.title", { farm: farm.farmName })}</h2>
            <p className={s.help}>{tWizard("weatherStep.description")}</p>
          </div>
        )}

        {step === 7 && (
          <div className={s.group}>
            <h2 className={s.question}>{t("meter.title")}</h2>
            <p className={s.help}>{t("meter.intro")}</p>
            <div className={s.probe}>
              <label htmlFor="phValue">
                <span>{t("meter.ph")}</span>
                <input
                  id="phValue"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  dir="ltr"
                  placeholder="6.5"
                  {...register("phValue", { setValueAs: parseRequiredNumber })}
                />
                <small>{t("meter.phHint")}</small>
                <FieldErrorText message={errors.phValue?.message} />
              </label>
              <label htmlFor="soilMoisturePct">
                <span>{t("meter.moisture")}</span>
                <input
                  id="soilMoisturePct"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  dir="ltr"
                  placeholder="30"
                  {...register("soilMoisturePct", { setValueAs: parseRequiredNumber })}
                />
                <small>{t("meter.moistureHint")}</small>
                <FieldErrorText message={errors.soilMoisturePct?.message} />
              </label>
              <label htmlFor="lightIntensityLux">
                <span>{t("meter.light")}</span>
                <input
                  id="lightIntensityLux"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  dir="ltr"
                  placeholder="40000"
                  {...register("lightIntensityLux", { setValueAs: parseRequiredNumber })}
                />
                <small>{t("meter.lightHint")}</small>
                <FieldErrorText message={errors.lightIntensityLux?.message} />
              </label>
            </div>
          </div>
        )}
      </div>

      <div className={s.nav}>
        <button type="button" className={l.btnGlass} onClick={goBack} disabled={step === 1}>
          <ArrowLeft strokeWidth={SW} aria-hidden="true" className="rtl:-scale-x-100" />
          {t("back")}
        </button>
        {step < STEP_COUNT ? (
          <button type="button" className={l.btnPrimary} onClick={goNext}>
            {t("next")}
            <ArrowRight strokeWidth={SW} aria-hidden="true" className="rtl:-scale-x-100" />
          </button>
        ) : (
          <button type="submit" className={l.btnPrimary}>
            <Sprout strokeWidth={SW} aria-hidden="true" />
            {t("submit")}
          </button>
        )}
      </div>
    </form>
  );
}
