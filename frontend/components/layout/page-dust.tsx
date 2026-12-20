"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import styles from "./page-dust.module.css";

/**
 * A half-second sweep of gold dust across the screen whenever the page
 * changes. Not on the first load, never blocks clicks, and hidden for
 * visitors who turn off motion (see the CSS).
 */
export function PageDust() {
  const pathname = usePathname();
  const lastPath = useRef(pathname);
  const [sweep, setSweep] = useState(0);

  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    setSweep((n) => n + 1);
  }, [pathname]);

  if (sweep === 0) return null;
  return <div key={sweep} className={styles.dust} aria-hidden="true" />;
}
