"use client";

import { useContext, useEffect } from "react";

import { PageFarmPicker } from "./page-farm-picker";
import { PageIntroHost } from "./page-tools";
import s from "./page-intro.module.css";

/**
 * A page's name and one line about it, at the top of its content, with the
 * farm picker and the page's own controls (PageTools) beside it. The name
 * also shows in the top bar.
 */
export function PageIntro({ title, subtitle }: { title: string; subtitle?: string }) {
  const { setSlot, setTitle } = useContext(PageIntroHost);

  useEffect(() => {
    setTitle(title);
    return () => setTitle(null);
  }, [title, setTitle]);

  return (
    <header className={s.intro} data-page-intro="">
      <h1 className={s.title}>{title}</h1>
      {subtitle && <p className={s.subtitle}>{subtitle}</p>}
      <div className={s.end}>
        <div ref={setSlot} className={s.tools} />
        <PageFarmPicker />
      </div>
    </header>
  );
}
