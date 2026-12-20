"use client";

import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useEffect } from "react";

import { HERO_VIDEO_END } from "./hero-video";

/** Anything the visitor does that means "I'm already looking around". */
const INTERACTIONS = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

/**
 * Smooth, gliding wheel scrolling for the landing page (Lenis). It moves the
 * real page scroll, so the scroll-linked CSS animations keep working, and
 * in-page links glide too. People who prefer reduced motion keep the browser's
 * own scrolling.
 *
 * When the hero video first ends, the page glides on to the next section,
 * unless the visitor has already scrolled, tapped or pressed a key.
 */
export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ lerp: 0.1, autoRaf: true, anchors: true });

    let touched = false;
    const markTouched = () => {
      touched = true;
    };
    const glide = () => {
      if (touched || window.scrollY > 40 || document.hidden) return;
      lenis.scrollTo("#what", { duration: 1.8 });
    };
    INTERACTIONS.forEach((type) =>
      window.addEventListener(type, markTouched, { passive: true }),
    );
    window.addEventListener(HERO_VIDEO_END, glide);

    return () => {
      INTERACTIONS.forEach((type) =>
        window.removeEventListener(type, markTouched),
      );
      window.removeEventListener(HERO_VIDEO_END, glide);
      lenis.destroy();
    };
  }, []);
  return null;
}
