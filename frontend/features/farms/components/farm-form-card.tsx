import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import s from "../farms-intel.module.css";

/** The add and edit farm forms: back to the list, a title, then the form. */
export function FarmFormCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  const t = useTranslations("farms");
  return (
    <section className={s.formCard} aria-labelledby="farm-form-title">
      <Link href="/farms" className={s.back}>
        <ArrowLeft strokeWidth={1.75} className="rtl:-scale-x-100" aria-hidden="true" />
        {t("backToFarms")}
      </Link>
      <h2 id="farm-form-title" className={s.formTitle}>
        {title}
      </h2>
      <p className={s.formText}>{description}</p>
      {children}
    </section>
  );
}
