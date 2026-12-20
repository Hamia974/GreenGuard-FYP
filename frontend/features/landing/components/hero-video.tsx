"use client";

import { useEffect, useRef, useState } from "react";

import styles from "../landing.module.css";

// "Drone Footage of Agricultural Lands" by Zlatin Georgiev, Pexels licence (pexels.com/video/6967152).
const VIDEO_SRC = "/videos/farm-drone-1080.mp4";
const VIDEO_SRC_SMALL = "/videos/farm-drone-720.mp4";
const POSTER_SRC = "/videos/farm-drone-poster.jpg";
const CROSSFADE_SECONDS = 0.9;
/** The drone flight plays a little faster than filmed. */
const PLAYBACK_RATE = 1.25;

/** Fired once, when the hero video reaches its end for the first time. */
export const HERO_VIDEO_END = "gg:hero-video-end";

interface NetworkConnection {
  saveData?: boolean;
  effectiveType?: string;
}

/** True when the visitor is saving data or on a slow network. */
function isConstrainedConnection() {
  const { connection } = navigator as Navigator & { connection?: NetworkConnection };
  return Boolean(connection?.saveData || /(^|-)(2g|3g)$/.test(connection?.effectiveType ?? ""));
}

/**
 * The hero's background: a drone flight over farm fields graded to sunset (warm
 * filter, sky gradient and a glowing sun). Two stacked copies crossfade at the
 * end so the loop point never shows. The first time it reaches the end it
 * fires HERO_VIDEO_END, so the page can glide on to the next section. Slow
 * connections and reduced motion get the still poster with the same grade.
 */
export function HeroVideo() {
  const firstRef = useRef<HTMLVideoElement>(null);
  const secondRef = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const play = src !== null;

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || isConstrainedConnection()) return;
    // Phones get the smaller file.
    setSrc(window.matchMedia("(max-width: 900px)").matches ? VIDEO_SRC_SMALL : VIDEO_SRC);
  }, []);

  useEffect(() => {
    const first = firstRef.current;
    const second = secondRef.current;
    if (!play || !first || !second) return;

    let current = first;
    let next = second;
    let swapping = false;
    let announced = false;
    let frame = 0;
    let timer: number | undefined;
    second.style.opacity = "0";
    for (const video of [first, second]) {
      video.defaultPlaybackRate = PLAYBACK_RATE;
      video.playbackRate = PLAYBACK_RATE;
    }
    void first.play().catch(() => {});

    const watch = () => {
      frame = requestAnimationFrame(watch);
      const { duration, currentTime } = current;
      if (!duration || swapping || currentTime <= duration - CROSSFADE_SECONDS) return;
      swapping = true;
      if (!announced) {
        announced = true;
        window.dispatchEvent(new Event(HERO_VIDEO_END));
      }
      const outgoing = current;
      next.currentTime = 0;
      void next.play().catch(() => {});
      next.style.opacity = "1";
      outgoing.style.opacity = "0";
      current = next;
      next = outgoing;
      timer = window.setTimeout(() => {
        outgoing.pause();
        swapping = false;
      }, CROSSFADE_SECONDS * 1000 + 50);
    };
    frame = requestAnimationFrame(watch);

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      first.pause();
      second.pause();
    };
  }, [play]);

  return (
    <div className={styles.heroMedia} aria-hidden="true">
      <div className={styles.stage} style={{ backgroundImage: `url(${POSTER_SRC})` }}>
        {src && (
          <>
            <video ref={firstRef} src={src} muted playsInline preload="auto" />
            <video ref={secondRef} src={src} muted playsInline preload="auto" />
          </>
        )}
      </div>
      <div className={styles.sky} />
      <div className={styles.sun} />
      <div className={styles.glare} />
      <div className={styles.veil} />
    </div>
  );
}
