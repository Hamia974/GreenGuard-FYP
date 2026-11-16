import type { LucideIcon } from "lucide-react";

import s from "../profile-intel.module.css";

/** One settings section on the profile page: an icon, a title and its form. */
export function ProfilePanel({
  icon: Icon,
  title,
  danger = false,
  children,
}: {
  icon: LucideIcon;
  title: string;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={s.panel} data-danger={danger || undefined}>
      <h2 className={s.panelTitle}>
        <span className={s.panelIcon} aria-hidden="true">
          <Icon strokeWidth={1.75} />
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}
