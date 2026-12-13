"use client";

import { AlertCircle } from "lucide-react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";

import { PageIntro } from "@/components/layout/page-intro";
import { useFarms } from "@/features/farms/hooks";
import { LeafResult } from "@/features/leaf-test/components/leaf-result";
import s from "@/features/leaf-test/leaf-intel.module.css";
import { usePrediction } from "@/features/predictions/hooks";

export default function LeafTestResultPage() {
  const t = useTranslations("leafTest");
  const tPages = useTranslations("navigation.pages");
  const params = useParams<{ predictionId: string }>();
  const prediction = usePrediction(params.predictionId);
  const farms = useFarms();
  const farmName = farms.data?.find((farm) => farm.farmId === prediction.data?.farmId)?.farmName;

  return (
    <div className={s.page} data-intel-page="" data-narrow="" data-center="">
      <PageIntro title={tPages("result.title")} />

      {prediction.isLoading && <div className={s.skeleton} aria-hidden="true" />}

      {!prediction.isLoading && prediction.isError && (
        <p className={s.note} role="alert">
          <AlertCircle strokeWidth={1.75} aria-hidden="true" />
          <span>{t("result.notFound")}</span>
        </p>
      )}

      {prediction.data && <LeafResult prediction={prediction.data} farmName={farmName} />}
    </div>
  );
}
