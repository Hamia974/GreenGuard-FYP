"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { use } from "react";

import { FarmForm } from "@/features/farms/components/farm-form";
import { FarmFormCard } from "@/features/farms/components/farm-form-card";
import f from "@/features/farms/farms-intel.module.css";
import { useFarm, useUpdateFarm } from "@/features/farms/hooks";
import type { FarmPayload } from "@/features/farms/types";
import l from "@/features/leaf-test/leaf-intel.module.css";

interface EditFarmPageProps {
  params: Promise<{ farmId: string }>;
}

export default function EditFarmPage({ params }: EditFarmPageProps) {
  const t = useTranslations("farms");
  const tCommon = useTranslations("common");
  const { farmId } = use(params);
  const router = useRouter();
  const { data: farm, isLoading, isError } = useFarm(farmId);
  const updateFarm = useUpdateFarm(farmId);

  const handleSubmit = async (values: FarmPayload) => {
    await updateFarm.mutateAsync(values);
    router.push("/farms");
  };

  return (
    <div className={l.page} data-intel-page="">
      <FarmFormCard title={t("edit.title")} description={t("edit.description")}>
        {isLoading && <div className={f.formSkeleton} aria-hidden="true" />}
        {isError && (
          <p className={f.error} role="alert">
            {t("edit.notFound")}
          </p>
        )}
        {farm && (
          <FarmForm
            farm={farm}
            onSubmit={handleSubmit}
            submitLabel={tCommon("saveChanges")}
            submittingLabel={tCommon("saving")}
          />
        )}
      </FarmFormCard>
    </div>
  );
}
