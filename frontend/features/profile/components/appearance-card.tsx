"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

import s from "../profile-intel.module.css";

const OPTIONS = [
  { value: "dark", icon: Moon },
  { value: "light", icon: Sun },
  { value: "system", icon: Monitor },
] as const;

/** Dark, Light or Same as phone. Saved on this device by next-themes. */
export function AppearanceCard() {
  const t = useTranslations("profile.appearance");
  const { theme, setTheme } = useTheme();
  // The saved choice is only known in the browser; render no selection until then.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const current = mounted ? (theme ?? "dark") : undefined;

  return (
    <div className={s.appearance}>
      <fieldset className={s.appearanceOptions}>
        <legend className="sr-only">{t("label")}</legend>
        {OPTIONS.map(({ value, icon: Icon }) => (
          <label key={value} className={s.appearanceOption}>
            <input
              type="radio"
              name="appearance"
              value={value}
              checked={current === value}
              onChange={() => setTheme(value)}
            />
            <Icon strokeWidth={1.75} aria-hidden="true" />
            {t(value)}
          </label>
        ))}
      </fieldset>
      <p className={s.pushHelp}>{t("help")}</p>
    </div>
  );
}
