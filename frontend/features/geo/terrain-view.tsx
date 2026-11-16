"use client";

import { useEffect, useRef, useState } from "react";

import { imageryTile, toWorld } from "./geo";
import type { TerrainControls } from "./terrain-scene";

interface TerrainViewProps {
  lat: number;
  lng: number;
  /** Colour of the marker over the farm, usually its status colour. */
  accent: string;
  label: string;
  loadingLabel: string;
  className?: string;
  /** Zoom in whole steps; 0 is the opening view. */
  zoom?: number;
  /** Changing this number returns the camera to the opening view. */
  resetSignal?: number;
}

/**
 * Real 3D terrain around a point: elevation tiles with satellite imagery on
 * top, turned by dragging. Falls back to a flat satellite tile without WebGL.
 */
export function TerrainView({
  lat,
  lng,
  accent,
  label,
  loadingLabel,
  className,
  zoom = 0,
  resetSignal = 0,
}: TerrainViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const controlsRef = useRef<TerrainControls | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    let cancelled = false;
    let stop: (() => void) | undefined;
    setState("loading");
    const animate = !window.matchMedia("(prefers-reduced-motion: reduce)")
      .matches;
    // Loaded only here, so Three.js stays out of other pages' bundles.
    import("./terrain-scene")
      .then(({ startTerrainScene }) =>
        startTerrainScene({
          canvas,
          container,
          lat,
          lng,
          mode: "night",
          accent,
          animate,
        }),
      )
      .then((scene) => {
        if (cancelled) scene.stop();
        else {
          stop = scene.stop;
          controlsRef.current = scene;
          scene.setZoom(zoomRef.current);
          setState("ready");
        }
      })
      .catch(() => {
        if (!cancelled) setState("failed");
      });
    return () => {
      cancelled = true;
      controlsRef.current = null;
      stop?.();
    };
  }, [lat, lng, accent]);

  useEffect(() => {
    controlsRef.current?.setZoom(zoom);
  }, [zoom]);

  useEffect(() => {
    if (resetSignal) controlsRef.current?.reset();
  }, [resetSignal]);

  const tile = toWorld(lat, lng, 16);
  return (
    <div
      ref={containerRef}
      className={className}
      style={{
        position: "relative",
        overflow: "hidden",
        cursor: state === "ready" ? "grab" : undefined,
      }}
      role="img"
      aria-label={label}
    >
      {state === "failed" && (
        // A single imagery tile when WebGL or the elevation data is unavailable.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageryTile(
            16,
            Math.floor(tile.x / 256),
            Math.floor(tile.y / 256),
          )}
          alt=""
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: 0.7,
          }}
        />
      )}
      <canvas
        key={`${lat},${lng},${accent}`}
        ref={canvasRef}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          opacity: state === "ready" ? 1 : 0,
          transition: "opacity 900ms ease",
          touchAction: "pan-y",
        }}
      />
      {state === "loading" && (
        <span
          style={{
            position: "absolute",
            insetInline: 0,
            top: "45%",
            textAlign: "center",
            fontSize: 12,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            opacity: 0.6,
          }}
        >
          {loadingLabel}
        </span>
      )}
    </div>
  );
}
