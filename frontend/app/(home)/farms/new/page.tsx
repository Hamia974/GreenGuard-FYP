"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { FarmForm } from "@/features/farms/components/farm-form";
import { FarmFormCard } from "@/features/farms/components/farm-form-card";
import { useCreateFarm } from "@/features/farms/hooks";
import type { FarmPayload } from "@/features/farms/types";
import l from "@/features/leaf-test/leaf-intel.module.css";

export default function NewFarmPage() {
  const t = useTranslations("farms");
  const router = useRouter();
  const createFarm = useCreateFarm();

  const handleSubmit = async (values: FarmPayload) => {
    const farm = await createFarm.mutateAsync(values);
    router.push(`/farms?created=${farm.farmId}`);
  };

  return (
    <div className={l.page} data-intel-page="">
      <FarmFormCard title={t("addFarm")} description={t("create.description")}>
        <FarmForm onSubmit={handleSubmit} submitLabel={t("create.submit")} submittingLabel={t("create.submitting")} />
      </FarmFormCard>
    </div>
  );
}
