import type { Metadata } from "next";
import { getFormatter, getMessages, getTranslations } from "next-intl/server";

import { LegalPageLayout, LegalSectionBlock, legalRichValues } from "@/components/legal-page-layout";
import { LEGAL_LAST_UPDATED, TERMS_SECTION_IDS } from "@/lib/legal";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata");
  return { title: t("termsTitle") };
}

export default async function TermsPage() {
  const t = await getTranslations("legal.terms");
  const format = await getFormatter();
  const { sections } = (await getMessages()).legal.terms;

  return (
    <LegalPageLayout
      title={t("title")}
      intro={t("intro")}
      lastUpdated={format.dateTime(LEGAL_LAST_UPDATED, "dateLong")}
    >
      {TERMS_SECTION_IDS.map((id) => {
        const section = sections[id];
        return (
          <LegalSectionBlock
            key={id}
            title={t(`sections.${id}.title`)}
            body={t.rich(`sections.${id}.body`, legalRichValues)}
            items={"items" in section ? section.items : undefined}
          />
        );
      })}
    </LegalPageLayout>
  );
}
