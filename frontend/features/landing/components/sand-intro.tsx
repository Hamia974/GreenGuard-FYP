"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

import styles from "../landing.module.css";

/** One dune: a long gentle slope up, then a short steep fall (SVG units, 1000 x 300). */
function duneY(x: number) {
  const base = 276;
  const amp = 48;
  const wave = 260;
  const shift = 0.8;
  const u = (((x / wave + shift) % 1) + 1) % 1;
  const height =
    u < 0.72
      ? Math.pow(Math.sin(((u / 0.72) * Math.PI) / 2), 1.6)
      : Math.pow(Math.cos((((u - 0.72) / 0.28) * Math.PI) / 2), 2);
  return base - amp * height * (0.75 + 0.25 * Math.sin(x / 97 + shift * 3));
}

const CREST = Array.from({ length: 126 }, (_, i) => {
  const x = i * 8;
  return `${i === 0 ? "M" : "L"}${x} ${duneY(x).toFixed(1)}`;
}).join("");
const MOUND = `${CREST} L1000 300 L0 300 Z`;

/** Grains that fall beside the stream: start delay (s) and sideways drift (px). */
const GRAINS = [
  [0.25, -1.2], [0.32, 2.1], [0.39, -2.6], [0.46, 0.8], [0.53, 2.8], [0.6, -0.4],
  [0.67, 1.6], [0.74, -2.1], [0.81, 2.4], [0.88, -1.6], [0.95, 0.3], [1.02, -2.8],
  [1.09, 1.1], [1.16, -0.9], [1.23, 2.6], [1.3, -1.9],
] as const;

/**
 * The landing's opening: a thin stream of sand pours down a dark screen and
 * piles into a dune, then the dark lifts and the hero plays as usual. It runs
 * on a full page load only, never when coming back through the site's own
 * links, and a tap skips it. Reduced motion hides it (see the CSS).
 */
export function SandIntro() {
  const [skip, setSkip] = useState(false);
  const decided = useRef(false);

  useLayoutEffect(() => {
    if (decided.current) return;
    decided.current = true;
    const w = window as Window & { __ggSandIntroShown?: boolean };
    // Already shown in this page load: we arrived here through a link.
    if (w.__ggSandIntroShown) setSkip(true);
    w.__ggSandIntroShown = true;
  }, []);

  if (skip) return null;

  return (
    <div
      className={styles.sandIntro}
      aria-hidden="true"
      onClick={() => setSkip(true)}
    >
      <div className={styles.sandCurtain} />
      <div className={styles.sandStream} />
      {GRAINS.map(([delay, drift], i) => (
        <i
          key={i}
          className={styles.sandGrain}
          style={
            {
              "--delay": `${delay}s`,
              "--drift": `${drift}px`,
            } as CSSProperties
          }
        />
      ))}
      <div className={styles.sandMound}>
        <svg viewBox="0 0 1000 300" preserveAspectRatio="none">
          <defs>
            <linearGradient id="sand-rim" x1="0" x2="1">
              <stop offset="0" stopColor="#ffc472" stopOpacity="0" />
              <stop offset="0.5" stopColor="#ffd59a" stopOpacity="0.95" />
              <stop offset="1" stopColor="#ffc472" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={MOUND} fill="#070d08" />
          <path
            d={CREST}
            fill="none"
            stroke="url(#sand-rim)"
            strokeWidth="1.4"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
    </div>
  );
}
