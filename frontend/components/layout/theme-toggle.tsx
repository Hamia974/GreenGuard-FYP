"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

/**
 * Moon / sun button that switches between the dark and light look (moon in
 * light, sun in dark). Same saved setting as Profile > Appearance. Used in
 * the landing bar and the app's top bar; each passes its own button style.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const t = useTranslations("navigation");
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // The saved look is only known in the browser; keep the space until then.
  if (!mounted) return <span className={className} aria-hidden="true" />;

  const isLight = resolvedTheme === "light";
  const label = isLight ? t("toDark") : t("toLight");
  return (
    <button
      type="button"
      className={className}
      onClick={() => setTheme(isLight ? "dark" : "light")}
      aria-label={label}
      title={label}
    >
      {isLight ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
    </button>
  );
}
