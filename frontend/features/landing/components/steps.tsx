"use client";

import {
  Check,
  ClipboardCheck,
  CloudSun,
  Leaf,
  MapPin,
  Sprout,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import styles from "../landing.module.css";
import { SandTitle } from "./sand-title";

type StepKey = "leaf" | "soil" | "weather" | "next";
type Level = "high" | "medium" | "low";

/** The four steps: a leaf, the soil, the weather, then what to do. */
const STEPS: { key: StepKey; icon: LucideIcon }[] = [
  { key: "leaf", icon: Leaf },
  { key: "soil", icon: Sprout },
  { key: "weather", icon: CloudSun },
  { key: "next", icon: ClipboardCheck },
];
const STEP_MS = 4200;

/** Example answers shown in the little screens; the same kinds the app gives. */
const SOIL_IN = ["ph", "moisture", "sun"] as const;
const SOIL_OUT: ["nitrogen" | "zinc" | "potassium", Level][] = [
  ["nitrogen", "high"],
  ["zinc", "medium"],
  ["potassium", "low"],
];
const WEATHER_OUT: ["drought" | "fungal" | "heat", Level][] = [
  ["drought", "high"],
  ["fungal", "medium"],
  ["heat", "low"],
];
const NEXT_OUT = ["officer", "soil", "leaf"] as const;

/*
 * The curve is part of a big circle (radius R) whose centre sits far to the
 * left, so it bulges towards the text. The list box is H tall; each step's
 * icon sits on the curve at its height. In the CSS, 110px of each row comes
 * before the icon's centre (the "Step 01" label, the gap and half the icon),
 * which is also where the curve is drawn from.
 */
const H = 480;
const R = 520;
const PEAK = 140;
const ROWS = [75, 185, 295, 405];
const curveX = (y: number) => PEAK - R + Math.sqrt(R * R - (y - H / 2) ** 2);
const END_X = curveX(0);
/** Where the hub's pointer aims for each step, in degrees. */
const ANGLES = [-26, -9, 9, 26];
/** The little screen's rough height, to keep it beside the lit step and inside the box. */
const SCREEN_H = 236;

const pad = (n: number) => String(n).padStart(2, "0");
const toneOf = (key: StepKey) =>
  key === "soil" || key === "weather" ? key : undefined;

/**
 * How it works, in the round: a hub with the heading and slowly turning
 * orbits, the steps along a curve beside it, and a small screen that pops up
 * by the lit step to show what you give and what you get back. The light
 * moves on by itself while the section is on screen; hover, focus or a tap
 * picks a step and holds it. Reduced motion keeps it still.
 */
export function Steps() {
  const t = useTranslations("home.steps");
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);
  const [onScreen, setOnScreen] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setOnScreen(Boolean(entry?.isIntersecting)),
      { threshold: 0.4 },
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (
      !onScreen ||
      held ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const timer = window.setInterval(
      () => setActive((a) => (a + 1) % STEPS.length),
      STEP_MS,
    );
    return () => window.clearInterval(timer);
  }, [onScreen, held]);

  const pick = (i: number) => {
    setActive(i);
    setHeld(true);
  };

  const risks = (rows: [string, Level][]) => (
    <ul className={styles.scRisks}>
      {rows.map(([name, level]) => (
        <li key={name}>
          <span>{name}</span>
          <em data-level={level}>{t(`levels.${level}`)}</em>
        </li>
      ))}
    </ul>
  );

  /** What you give and what you get, for each step's little screen. */
  const screens: Record<StepKey, { give: ReactNode; get: ReactNode }> = {
    leaf: {
      give: (
        <p className={styles.scGive}>
          <Image
            src="/images/landing/services/leaf-farm.jpg"
            alt=""
            width={36}
            height={36}
          />
          {t("leaf.in")}
        </p>
      ),
      get: (
        <div className={styles.scAnswer}>
          <b>{t("leaf.out")}</b>
          <span>{t("leaf.note")}</span>
          <i aria-hidden="true" />
        </div>
      ),
    },
    soil: {
      give: (
        <p className={styles.scChips}>
          {SOIL_IN.map((k) => (
            <span key={k}>{t(`soil.in.${k}`)}</span>
          ))}
        </p>
      ),
      get: risks(SOIL_OUT.map(([k, l]) => [t(`soil.out.${k}`), l])),
    },
    weather: {
      give: (
        <p className={styles.scGive}>
          <MapPin aria-hidden="true" />
          {t("weather.in")}
        </p>
      ),
      get: risks(WEATHER_OUT.map(([k, l]) => [t(`weather.out.${k}`), l])),
    },
    next: {
      give: <p className={styles.scGive}>{t("next.in")}</p>,
      get: (
        <ul className={styles.scTodo}>
          {NEXT_OUT.map((k) => (
            <li key={k}>
              <Check aria-hidden="true" />
              {t(`next.out.${k}`)}
            </li>
          ))}
        </ul>
      ),
    },
  };

  const screenTop = Math.min(
    Math.max(ROWS[active]! - SCREEN_H / 2, -24),
    H - SCREEN_H + 24,
  );

  return (
    <div ref={ref} className={styles.orbit}>
      <div
        className={styles.orbitHub}
        style={{ "--ang": `${ANGLES[active]}deg` } as CSSProperties}
      >
        <svg
          className={styles.orbitRings}
          viewBox="0 0 340 340"
          aria-hidden="true"
        >
          <g className={styles.ringSlow}>
            <circle
              cx="170"
              cy="170"
              r="166"
              pathLength="100"
              strokeDasharray="62 38"
            />
            <circle className={styles.ringDot} cx="4" cy="170" r="4" />
            <circle className={styles.ringDotSoft} cx="300" cy="62" r="7" />
          </g>
          <g className={styles.ringFast}>
            <circle
              cx="170"
              cy="170"
              r="140"
              pathLength="100"
              strokeDasharray="28 12 40 20"
            />
            <rect
              className={styles.ringDot}
              x="52"
              y="236"
              width="8"
              height="8"
            />
            <circle className={styles.ringDot} cx="262" cy="270" r="5" />
          </g>
          <circle className={styles.ringFaint} cx="170" cy="170" r="122" />
        </svg>
        <div className={styles.orbitArm} aria-hidden="true">
          <i />
        </div>
        <div className={styles.orbitCore}>
          <SandTitle id="how-title" text={t("title")} />
        </div>
      </div>

      <div
        className={styles.orbitList}
        onMouseLeave={() => setHeld(false)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setHeld(false);
        }}
      >
        <svg
          className={styles.orbitCurve}
          viewBox={`0 0 ${PEAK + 20} ${H}`}
          width={PEAK + 20}
          height={H}
          aria-hidden="true"
        >
          <path
            d={`M ${END_X} 0 A ${R} ${R} 0 0 1 ${END_X} ${H}`}
            pathLength="1"
          />
          <circle cx={END_X} cy="0" r="2.5" />
          <circle cx={END_X} cy={H} r="2.5" />
        </svg>

        <ol>
          {STEPS.map(({ key, icon: Icon }, i) => (
            <li
              key={key}
              className={styles.orbitStep}
              data-step={i + 1}
              style={
                {
                  "--x": `${curveX(ROWS[i]!)}px`,
                  "--y": `${ROWS[i]}px`,
                } as CSSProperties
              }
            >
              <button
                type="button"
                data-active={active === i ? "" : undefined}
                data-tone={toneOf(key)}
                aria-pressed={active === i}
                onMouseEnter={() => pick(i)}
                onFocus={() => pick(i)}
                onClick={() => pick(i)}
              >
                <span className={styles.orbitLabel}>
                  {t("label", { n: pad(i + 1) })}
                </span>
                <span className={styles.orbitNode}>
                  <Icon aria-hidden="true" />
                </span>
                <span className={styles.orbitText}>
                  <b>{t(`${key}.title`)}</b>
                  <span>{t(`${key}.text`)}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>

        <div
          className={styles.orbitScreens}
          style={{ "--top": `${screenTop}px` } as CSSProperties}
        >
          {STEPS.map(({ key, icon: Icon }, i) => (
            <figure
              key={key}
              className={styles.orbitScreen}
              data-active={active === i ? "" : undefined}
              data-tone={toneOf(key)}
              aria-hidden={active !== i}
            >
              <figcaption>
                <Icon aria-hidden="true" />
                {t(`${key}.title`)}
              </figcaption>
              <div className={styles.scPart}>
                <small>{t("give")}</small>
                {screens[key].give}
              </div>
              <div className={styles.scPart}>
                <small>{t("get")}</small>
                {screens[key].get}
              </div>
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}
