"use client";

import { Download, Leaf, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useFormatter, useMessages, useTranslations } from "next-intl";
import { useState } from "react";

import l from "@/features/leaf-test/leaf-intel.module.css";
import type { Module2FormValues } from "@/features/module2/schemas";
import type { Module2Result } from "@/features/module2/types";
import { labelFor } from "@/lib/i18n/labels";
import { printAsPdf } from "@/lib/print-pdf";

import { SoilReport } from "./soil-report";

const SW = 1.75;

interface SoilResultProps {
  result: Module2Result;
  values: Module2FormValues;
  farmName: string | undefined;
  onRestart: () => void;
}

/** The soil test page's result: the shared soil report with the page's buttons. */
export function SoilResult({ result, values, farmName, onRestart }: SoilResultProps) {
  const t = useTranslations("soilTest");
  const messages = useMessages();
  const format = useFormatter();
  const [saved] = useState(() => new Date());
  const date = format.dateTime(saved, { day: "numeric", month: "short", year: "numeric" });
  const options = messages.soil.options;

  const answers = [
    `${labelFor(messages.crops, values.crop)} · ${labelFor(options.growthStage, values.growthStage)}`,
    labelFor(options.soilType, values.soilType),
    labelFor(options.lastFertilizerType, values.lastFertilizerType),
    labelFor(options.irrigationSource, values.irrigationSource),
  ];

  const actions = (
    <div className={l.actions} data-align="start" data-print="hide">
      <button type="button" className={l.btnPrimary} onClick={onRestart}>
        <RotateCcw strokeWidth={SW} aria-hidden="true" />
        {t("result.another")}
      </button>
      <Link href="/quick-scan" className={l.btnGlass}>
        <Leaf strokeWidth={SW} aria-hidden="true" />
        {t("result.leafTest")}
      </Link>
      <button
        type="button"
        className={l.btnGlass}
        onClick={() => printAsPdf(t("result.pdfName", { date: saved.toISOString().slice(0, 10) }))}
      >
        <Download strokeWidth={SW} aria-hidden="true" />
        {t("result.download")}
      </button>
    </div>
  );

  return (
    <SoilReport
      result={result}
      eyebrow={farmName ? t("result.eyebrow", { farm: farmName, date }) : t("result.eyebrowNoFarm", { date })}
      answers={answers}
      actions={actions}
    />
  );
}
