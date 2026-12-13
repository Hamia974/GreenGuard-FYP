"use client";

import {
  ArrowLeft,
  CloudSun,
  HeartPulse,
  History,
  House,
  Leaf,
  LogOut,
  MapPin,
  ShieldCheck,
  Sprout,
  UserRound,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Fragment, useEffect, useRef, useState } from "react";

import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { NotificationBell } from "@/components/layout/notification-bell";
import { FarmSwitcher } from "@/features/dashboard/components/farm-switcher";
import { useBuddyFarm } from "@/features/health-buddy/api";
import { BuddyBadge } from "@/features/health-buddy/components/buddy-badge";
import { useFarms } from "@/features/farms/hooks";
import { useActiveFarm } from "@/providers/active-farm-provider";
import { useAuth } from "@/providers/auth-provider";

import s from "./app-nav.module.css";

const ICON_STROKE = 1.75;

type PlaceKey = "home" | "healthBuddy" | "leafCheck" | "soilHealth" | "weather" | "farms" | "history";
type NavItem = { href: string; key: PlaceKey | "admin"; icon: typeof House };

/** Home, then the three tests, then the farm records; each group is set apart. */
const NAV_GROUPS: NavItem[][] = [
  [
    { href: "/dashboard", key: "home", icon: House },
    { href: "/health-buddy", key: "healthBuddy", icon: HeartPulse },
  ],
  [
    { href: "/quick-scan", key: "leafCheck", icon: Leaf },
    { href: "/module2", key: "soilHealth", icon: Sprout },
    { href: "/weather", key: "weather", icon: CloudSun },
  ],
  [
    { href: "/farms", key: "farms", icon: MapPin },
    { href: "/history", key: "history", icon: History },
  ],
];

function isCurrent(pathname: string, href: string) {
  return pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));
}

/** Pages about one saved report or about the person, where choosing a farm means nothing. */
const NO_FARM_PICKER = ["/predictions", "/profile", "/notifications", "/admin"];

/**
 * The app's navigation: a slim rail of places down the start edge on larger
 * screens (a tab bar along the bottom on phones), plus the top bar.
 */
export function AppNav({ pageTitle }: { pageTitle: string | null }) {
  const t = useTranslations("dashboard.nav");
  const tNav = useTranslations("navigation");
  const pathname = usePathname();
  const { user } = useAuth();

  const groups: NavItem[][] =
    user?.role === "Admin" ? [...NAV_GROUPS, [{ href: "/admin", key: "admin", icon: ShieldCheck }]] : NAV_GROUPS;
  const label = (key: NavItem["key"]) => (key === "admin" ? tNav("admin") : t(key));

  return (
    <>
      <aside className={s.rail} data-print="hide">
        <Link href="/dashboard" className={s.railBrand} aria-label="Green Guard home">
          <Image src="/images/brand/shield.png" alt="" width={441} height={519} priority />
        </Link>

        <nav className={s.places} aria-label={tNav("mainNavigation")}>
          {groups.map((group, i) => (
            <Fragment key={group[0].href}>
              {i > 0 && <span className={s.divider} aria-hidden="true" />}
              {group.map(({ href, key, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className={s.place}
                  data-place={key}
                  aria-current={isCurrent(pathname, href) ? "page" : undefined}
                >
                  <span className={s.placeIcon}>
                    <Icon strokeWidth={ICON_STROKE} aria-hidden="true" />
                  </span>
                  <span className={s.placeLabel}>{label(key)}</span>
                </Link>
              ))}
            </Fragment>
          ))}
        </nav>
      </aside>

      <PageHeader pathname={pathname} pageTitle={pageTitle} />

      {/* Phones: the places in a tab bar within reach of the thumb. */}
      <nav className={s.tabbar} data-print="hide" aria-label={tNav("mainNavigation")}>
        {groups.flat().map(({ href, key, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={s.tab}
            data-place={key}
            aria-current={isCurrent(pathname, href) ? "page" : undefined}
          >
            <Icon strokeWidth={ICON_STROKE} aria-hidden="true" />
            <span>{label(key)}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}

/**
 * The top bar: one frosted strip over every page. Today's date on Home or the
 * way back to Home and the page's name elsewhere, the farm picker, the Health
 * buddy, language, alerts and account. Phones keep the way back, the farm
 * picker, alerts and account; language and the Health buddy move into the
 * account menu. A page's own controls sit beside its title (PageTools).
 */
function PageHeader({ pathname, pageTitle }: { pathname: string; pageTitle: string | null }) {
  const t = useTranslations("dashboard");
  const tBuddy = useTranslations("healthBuddy.health");
  const format = useFormatter();
  const farms = useFarms();
  const { activeFarmId, setActiveFarmId } = useActiveFarm();
  const isHome = pathname === "/dashboard";
  const showFarm =
    !NO_FARM_PICKER.some((prefix) => pathname.startsWith(prefix)) && farms.data && farms.data.length > 0;
  const buddy = useBuddyFarm(showFarm ? activeFarmId : null);
  const health = buddy.data?.farm?.farm_id === activeFarmId ? buddy.data?.farm?.health : undefined;
  const status =
    health === "needs_look"
      ? { tone: "watch" as const, label: tBuddy("needs_look") }
      : health === "clear"
        ? { tone: "healthy" as const, label: tBuddy("clear") }
        : null;

  // Every page works on one farm: with none chosen yet (or a deleted one), use the first.
  useEffect(() => {
    const list = farms.data;
    if (list && list.length > 0 && !list.some((farm) => farm.farmId === activeFarmId)) {
      setActiveFarmId(list[0].farmId);
    }
  }, [farms.data, activeFarmId, setActiveFarmId]);

  return (
    <header className={s.top} data-print="hide">
      <div className={s.lead}>
        {isHome ? (
          <>
            <Link href="/dashboard" className={s.barBrand} aria-label="Green Guard home">
              <Image src="/images/brand/shield.png" alt="" width={441} height={519} />
            </Link>
            <p className={s.homeDate}>
              {format.dateTime(new Date(), { weekday: "long", day: "numeric", month: "long" })}
            </p>
          </>
        ) : (
          <nav className={s.crumbs} aria-label={t("nav.home")}>
            <Link href="/dashboard" className={s.crumb} aria-label={t("nav.home")}>
              <ArrowLeft strokeWidth={ICON_STROKE} className="rtl:-scale-x-100" aria-hidden="true" />
              <span className={s.crumbText}>{t("nav.home")}</span>
            </Link>
            {pageTitle && (
              <>
                <span className={s.crumbSep} aria-hidden="true">
                  /
                </span>
                <span className={s.crumbHere} aria-current="page">
                  {pageTitle}
                </span>
              </>
            )}
          </nav>
        )}
      </div>

      {showFarm && (
        <div className={s.farm}>
          <FarmSwitcher
            farms={farms.data ?? []}
            activeFarmId={activeFarmId}
            onChange={setActiveFarmId}
            status={status}
          />
        </div>
      )}

      <div className={s.personal}>
        {/* The Health buddy on duty, on every page (in the account menu on phones). */}
        <span className={s.wide}>
          <BuddyBadge />
        </span>
        <span className={`${s.wide} ${s.lang}`}>
          <LanguageSwitcher />
        </span>
        <NotificationBell />
        <AccountMenu />
      </div>
    </header>
  );
}

/** Account button with profile and log out. */
function AccountMenu() {
  const t = useTranslations("dashboard.account");
  const tNav = useTranslations("navigation");
  const { user, logout } = useAuth();
  const farms = useFarms();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    await logout();
    router.push("/login");
  };

  if (!user) return null;
  return (
    <div className={s.account} ref={ref}>
      {/* So an admin always knows which side they are signed in to. */}
      {user.role === "Admin" && <span className={s.roleTag}>{tNav("admin")}</span>}
      <button
        type="button"
        className={s.avatar}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("menu")}
        onClick={() => setOpen((value) => !value)}
      >
        {user.fullName.trim().charAt(0).toUpperCase()}
      </button>
      {open && (
        <div className={s.menu} role="menu">
          <div className={s.menuHead}>
            <b>{user.fullName}</b>
            <span>{user.role === "Admin" ? tNav("adminAccount") : tNav("farmerAccount")}</span>
            {farms.data && <span>{t("farmCount", { count: farms.data.length })}</span>}
          </div>
          {/* Phones: the Health buddy and language live here instead of the bar. */}
          <div className={s.menuPhone}>
            <BuddyBadge />
            <LanguageSwitcher />
          </div>
          <Link href="/profile" role="menuitem" className={s.menuItem} onClick={() => setOpen(false)}>
            <UserRound strokeWidth={ICON_STROKE} aria-hidden="true" />
            {t("profile")}
          </Link>
          <button type="button" role="menuitem" className={s.menuItem} onClick={handleLogout} disabled={isLoggingOut}>
            <LogOut strokeWidth={ICON_STROKE} className="rtl:-scale-x-100" aria-hidden="true" />
            {tNav("logout")}
          </button>
        </div>
      )}
    </div>
  );
}
