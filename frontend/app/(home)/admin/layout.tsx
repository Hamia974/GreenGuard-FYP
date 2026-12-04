"use client";

import { LayoutDashboard, ScanLine, Sprout, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { AdminRoute } from "@/components/layout/admin-route";
import { PageIntro } from "@/components/layout/page-intro";
import a from "@/features/admin/admin-intel.module.css";
import l from "@/features/leaf-test/leaf-intel.module.css";

const TABS = [
  { href: "/admin", labelKey: "overview", icon: LayoutDashboard },
  { href: "/admin/users", labelKey: "users", icon: Users },
  { href: "/admin/predictions", labelKey: "predictions", icon: ScanLine },
  { href: "/admin/health-buddy", labelKey: "healthBuddy", icon: Sprout },
] as const;

/** The admin pages on the same night page as the rest of the app: name, tabs, then the page. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations("admin");
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/admin" ? pathname === href : pathname.startsWith(href));

  return (
    <AdminRoute>
      <div className={l.page} data-intel-page="" data-wide="">
        <PageIntro title={t("title")} subtitle={t("description")} />

        <nav aria-label={t("title")} className={a.tabs}>
          {TABS.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={isActive(tab.href) ? "page" : undefined}
              className={a.tab}
            >
              <tab.icon strokeWidth={1.75} aria-hidden="true" />
              {t(`tabs.${tab.labelKey}`)}
            </Link>
          ))}
        </nav>

        <div className={a.body}>{children}</div>
      </div>
    </AdminRoute>
  );
}
