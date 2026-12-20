"use client";

import { Fragment, useEffect, useRef, type CSSProperties } from "react";

import styles from "../landing.module.css";

interface SandTitleProps {
  text: string;
  id?: string;
  className?: string;
}

/** Small fixed offsets so each word drifts in from its own spot. */
function drift(i: number) {
  const x = ((i * 37) % 9) - 4;
  const y = -8 - ((i * 53) % 5) * 4;
  return { x: x * 6, y };
}

/**
 * A section title that settles out of gold sand: each word drifts in
 * blurred and gold, then sharpens into the ink colour when the title scrolls
 * into view. Words (not letters) move, so Urdu stays joined. Without
 * JavaScript, or with reduced motion, the title simply shows.
 */
export function SandTitle({ text, id, className }: SandTitleProps) {
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.dataset.sand = "armed";
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        el.dataset.sand = "in";
        io.disconnect();
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <h2 ref={ref} id={id} className={className}>
      {text.split(" ").map((word, i) => {
        const { x, y } = drift(i);
        return (
          <Fragment key={i}>
            {i > 0 && " "}
            <span
              className={styles.sandWord}
              style={{ "--i": i, "--x": `${x}px`, "--y": `${y}px` } as CSSProperties}
            >
              {word}
            </span>
          </Fragment>
        );
      })}
    </h2>
  );
}
