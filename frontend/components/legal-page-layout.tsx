import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { LanguageSwitcher } from "@/components/layout/language-switcher";
import night from "@/components/layout/night-ground.module.css";
import { LEGAL_CONTACT_EMAIL } from "@/lib/legal";

interface LegalPageLayoutProps {
  title: string;
  intro: string;
  lastUpdated: string;
  children: React.ReactNode;
}

const linkClass = "font-medium text-primary underline underline-offset-4 hover:text-foreground";

/** Values and tags the legal text may use: {email}, <mail>, <privacy> and <terms>. */
export const legalRichValues = {
  email: LEGAL_CONTACT_EMAIL,
  mail: (chunks: React.ReactNode) => (
    <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className={linkClass} dir="ltr">
      {chunks}
    </a>
  ),
  privacy: (chunks: React.ReactNode) => (
    <Link href="/privacy" className={linkClass}>
      {chunks}
    </Link>
  ),
  terms: (chunks: React.ReactNode) => (
    <Link href="/terms" className={linkClass}>
      {chunks}
    </Link>
  ),
};

interface LegalSectionBlockProps {
  title: string;
  body: React.ReactNode;
  items?: string[];
  after?: string;
}

export function LegalSectionBlock({ title, body, items, after }: LegalSectionBlockProps) {
  return (
    <section className="flex flex-col gap-3">
      <h2>{title}</h2>
      <p>{body}</p>
      {items && items.length > 0 && (
        <ul className="flex list-disc flex-col gap-2 ps-5 marker:text-primary">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      {after && <p>{after}</p>}
    </section>
  );
}

export async function LegalPageLayout({ title, intro, lastUpdated, children }: LegalPageLayoutProps) {
  const t = await getTranslations("legal");
  const tCommon = await getTranslations("common");

  return (
    <div className={night.ground}>

      <header className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-6 sm:px-6">
        <Link href="/" className="font-heading text-lg font-bold text-primary">
          {tCommon("appName")}
        </Link>
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4 rtl:-scale-x-100" />
            {t("backToSignUp")}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-20 sm:px-6">
        <div className={`${night.panel} rounded-2xl p-6 sm:p-10`}>
          <div className="mb-8 border-b border-border pb-6">
            <h1 className="font-heading text-3xl font-bold text-foreground">{title}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("lastUpdated", { date: lastUpdated })}
            </p>
          </div>

          <p className="text-base leading-relaxed text-foreground">{intro}</p>

          <div className="mt-8 flex flex-col gap-8 text-sm leading-relaxed text-foreground [&_h2]:font-heading [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-foreground [&_p]:text-muted-foreground [&_li]:text-muted-foreground">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
