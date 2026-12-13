"use client";

import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useEffect } from "react";

/**
 * Smooth, gliding wheel scrolling for the landing page (Lenis). It moves the
 * real page scroll, so the scroll-linked CSS animations keep working, and
 * in-page links glide too. People who prefer reduced motion keep the browser's
 * own scrolling.
 */
export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ lerp: 0.1, autoRaf: true, anchors: true });
    return () => lenis.destroy();
  }, []);
  return null;
}
