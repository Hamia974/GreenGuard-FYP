"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import l from "@/features/leaf-test/leaf-intel.module.css";

import s from "./weather-loading.module.css";

/** A sun with turning rays, a cloud drifting in front of it and rain falling: the weather being fetched. */
function WeatherSky() {
  return (
    <svg className={s.sky} viewBox="0 0 116 116" aria-hidden="true">
      <g className={s.sun}>
        <g className={s.rays}>
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
            <line key={angle} x1="44" y1="18" x2="44" y2="24" transform={`rotate(${angle} 44 44)`} />
          ))}
        </g>
        <circle cx="44" cy="44" r="13" />
      </g>
      <g className={s.cloud}>
        <path d="M38 78H84C92 78 98 72 98 64C98 56 92 50 84 50C83 50 82 50 81 50C78 42 71 37 62 37C51 37 43 45 42 55C36 56 31 61 31 67C31 73 33 78 38 78Z" />
      </g>
      <g className={s.rain}>
        <line x1="50" y1="88" x2="47" y2="98" />
        <line x1="64" y1="88" x2="61" y2="98" />
        <line x1="78" y1="88" x2="75" y2="98" />
      </g>
    </svg>
  );
}

/**
 * The weather check, the whole screen, nothing else in view: the same pattern
 * as the leaf and soil checks. Shown while the farm's weather is fetched.
 */
export function WeatherLoading({ farmName }: { farmName?: string }) {
  const t = useTranslations("weather.page.loading");
  // The overlay goes on document.body, which only exists in the browser.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div className={`${l.page} ${l.checkingWrap}`} data-intel-page="">
      <div className={l.checking} role="status" aria-live="polite">
        <WeatherSky />
        <p className={l.checkingTitle}>{t("title")}</p>
        <p className={l.checkingText}>{farmName ? t("text", { farm: farmName }) : t("textNoFarm")}</p>
      </div>
    </div>,
    document.body,
  );
}
