"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import styles from "../landing.module.css";

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Share of the pinned story before the first screen replaces the video. */
const SHRINK_SHARE = 0.04;

interface NetworkConnection {
  saveData?: boolean;
  effectiveType?: string;
}

/** True when the visitor is saving data or on a slow network. */
function isConstrainedConnection() {
  const { connection } = navigator as Navigator & { connection?: NetworkConnection };
  return Boolean(connection?.saveData || /(^|-)(2g|3g)$/.test(connection?.effectiveType ?? ""));
}

export interface VideoSource {
  src: string;
  type: "video/webm" | "video/mp4";
  /** Media query, e.g. a smaller file for phones. The first match wins. */
  media?: string;
}

interface FieldStoryProps {
  /** Hero and the "how it works" story, rendered on the server. */
  children: ReactNode;
  sources: VideoSource[];
  poster: string;
}

/**
 * The owner's drone video, pinned behind the hero and the story.
 * As soon as the visitor scrolls, the video shrinks into the story's window ([data-story-frame])
 * and the app's screens take its place, one per step ([data-step],
 * [data-shot] get [data-active]; the frame gets [data-screens]).
 *
 * With reduced motion, or on a slow connection, the poster shows instead of
 * the video, and the window snaps to its final size.
 */
export function FieldStory({ children, sources, poster }: FieldStoryProps) {
  const zoneRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLDivElement>(null);
  const dimRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [rich, setRich] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduce && !isConstrainedConnection()) setRich(true);
  }, []);

  // Scroll-driven story.
  useEffect(() => {
    const zone = zoneRef.current;
    const media = mediaRef.current;
    const dim = dimRef.current;
    const story = zone?.querySelector<HTMLElement>("[data-story]");
    const frame = zone?.querySelector<HTMLElement>("[data-story-frame]");
    const text = zone?.querySelector<HTMLElement>("[data-story-text]");
    if (!zone || !media || !dim || !story || !frame || !text) return;

    const steps = Array.from(zone.querySelectorAll<HTMLElement>("[data-step]"));
    const shots = Array.from(zone.querySelectorAll<HTMLElement>("[data-shot]"));
    const labels = Array.from(zone.querySelectorAll<HTMLElement>("[data-step-label]"));
    const hero = zone.querySelector<HTMLElement>("[data-hero]");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;

    const update = () => {
      raf = 0;
      const H = window.innerHeight;
      const W = document.documentElement.clientWidth;
      const rect = story.getBoundingClientRect();
      const y = -rect.top;
      const progress = clamp(y / Math.max(1, rect.height - H));
      // The video starts shrinking as soon as the visitor scrolls past the
      // top, and lands in the window just as the story pins.
      const k = reduce.matches ? (y + H * 0.5 > 0 ? 1 : 0) : clamp((y + H * 0.9) / (H * 0.9));

      if (k === 0) {
        media.style.clipPath = "";
      } else {
        // Where the window will sit once the story is pinned.
        const f = frame.getBoundingClientRect();
        const shift = Math.max(0, rect.top);
        const top = Math.max(0, f.top - shift) * k;
        const right = Math.max(0, W - f.right) * k;
        const bottom = Math.max(0, H - (f.bottom - shift)) * k;
        const left = Math.max(0, f.left) * k;
        media.style.clipPath = `inset(${top}px ${right}px ${bottom}px ${left}px round ${20 * k}px)`;
      }
      dim.style.opacity = String(lerp(0.3, 0.05, k));
      // The hero text leaves before it can sit over the shrinking video.
      if (hero) hero.style.opacity = String(1 - clamp(k * 2));

      // The text appears only once the video has moved out of its way.
      const textIn = clamp((k - 0.8) / 0.2);
      text.style.opacity = String(textIn);
      text.style.transform = `translateY(${(1 - textIn) * 24}px)`;

      const showScreens = progress > SHRINK_SHARE;
      const step = Math.min(
        steps.length - 1,
        Math.floor(clamp((progress - SHRINK_SHARE) / (1 - SHRINK_SHARE)) * steps.length),
      );
      frame.toggleAttribute("data-screens", showScreens);
      steps.forEach((el, i) => el.toggleAttribute("data-active", i === step));
      shots.forEach((el, i) => el.toggleAttribute("data-active", showScreens && i === step));
      labels.forEach((el, i) => el.toggleAttribute("data-active", i === step));
      frame.style.setProperty("--progress", String((step + 1) / steps.length));
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    reduce.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reduce.removeEventListener("change", schedule);
    };
  }, []);

  // Video playback: only while the zone is on screen.
  useEffect(() => {
    const zone = zoneRef.current;
    const video = videoRef.current;
    if (!rich || !zone || !video) return;
    let visible = true;
    const playback = () => {
      if (visible && !document.hidden) void video.play().catch(() => {});
      else video.pause();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      playback();
    });
    observer.observe(zone);
    document.addEventListener("visibilitychange", playback);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", playback);
      video.pause();
    };
  }, [rich]);

  return (
    <div ref={zoneRef} className={styles.zone}>
      <div className={styles.videoLayer} aria-hidden="true">
        <div ref={mediaRef} className={styles.videoMedia} style={{ backgroundImage: `url(${poster})` }}>
          {rich && (
            <video ref={videoRef} muted loop playsInline preload="metadata" poster={poster}>
              {sources.map((source) => (
                <source key={source.src} src={source.src} type={source.type} media={source.media} />
              ))}
            </video>
          )}
          <div ref={dimRef} className={styles.videoDim} />
          <div className={styles.videoShade} />
        </div>
      </div>
      {children}
    </div>
  );
}
