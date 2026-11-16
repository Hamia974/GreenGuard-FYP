"use client";

import { useEffect, useRef, useState } from "react";

import { IMAGERY_CREDIT, imageryTile, TILE, toWorld } from "./geo";
import s from "./satellite-map.module.css";

export type MapPinStatus = "healthy" | "watch" | "risk" | "critical" | "unknown";

export interface MapPin {
  id: string;
  name: string;
  lat: number;
  lng: number;
  status: MapPinStatus;
  /** Spoken with the name, e.g. the status label. */
  description: string;
}

interface SatelliteMapProps {
  pins: MapPin[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** "all" fits every farm; "farm" zooms in on the selected one. */
  mode?: "all" | "farm";
  className?: string;
  label: string;
  children?: React.ReactNode;
  /** Zoom in (positive) or out from the fitted view, in whole steps. */
  zoomOffset?: number;
}

const MIN_ZOOM = 4;
const MAX_FIT_ZOOM = 13;
const FARM_ZOOM = 15;
const FIT_PADDING = 96;

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

/** The view that shows every pin with room around the edges. */
function fitView(pins: MapPin[], width: number, height: number) {
  if (pins.length === 0) return { lat: 30.4, lng: 72.5, zoom: 6 };
  const lats = pins.map((p) => p.lat);
  const lngs = pins.map((p) => p.lng);
  const lat = (Math.max(...lats) + Math.min(...lats)) / 2;
  const lng = (Math.max(...lngs) + Math.min(...lngs)) / 2;
  for (let zoom = MAX_FIT_ZOOM; zoom >= MIN_ZOOM; zoom--) {
    const points = pins.map((pin) => toWorld(pin.lat, pin.lng, zoom));
    const spanX = Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x));
    const spanY = Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y));
    if (spanX <= width - FIT_PADDING * 2 && spanY <= height - FIT_PADDING * 2) return { lat, lng, zoom };
  }
  return { lat, lng, zoom: MIN_ZOOM };
}

/**
 * Real satellite imagery with one pin per farm, coloured by status. In farm
 * mode it zooms in on the selected farm and rings its location.
 */
export function SatelliteMap({
  pins,
  selectedId,
  onSelect,
  mode = "all",
  className,
  label,
  children,
  zoomOffset = 0,
}: SatelliteMapProps) {
  const [ref, { width, height }] = useSize<HTMLDivElement>();
  const selected = pins.find((pin) => pin.id === selectedId);
  const view =
    mode === "farm" && selected ? { lat: selected.lat, lng: selected.lng, zoom: FARM_ZOOM } : fitView(pins, width, height);
  const { lat, lng } = view;
  const zoom = Math.min(18, Math.max(MIN_ZOOM, view.zoom + zoomOffset));
  const centre = toWorld(lat, lng, zoom);
  const originX = centre.x - width / 2;
  const originY = centre.y - height / 2;

  const tiles: { key: string; src: string; left: number; top: number }[] = [];
  if (width > 0) {
    const max = 2 ** zoom;
    for (let tx = Math.floor(originX / TILE); tx <= Math.floor((originX + width) / TILE); tx++) {
      for (let ty = Math.floor(originY / TILE); ty <= Math.floor((originY + height) / TILE); ty++) {
        if (ty < 0 || ty >= max) continue;
        tiles.push({
          key: `${zoom}-${tx}-${ty}`,
          src: imageryTile(zoom, ((tx % max) + max) % max, ty),
          left: tx * TILE - originX,
          top: ty * TILE - originY,
        });
      }
    }
  }

  return (
    <div ref={ref} className={`${s.map} ${className ?? ""}`} role="group" aria-label={label}>
      <div key={`${mode}-${zoom}-${lat.toFixed(4)}-${lng.toFixed(4)}`} className={s.layer} data-mode={mode} aria-hidden="true">
        {tiles.map((tile) => (
          // Map tiles come from the imagery service, so a plain img is used.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={tile.key}
            src={tile.src}
            alt=""
            className={s.tile}
            style={{ left: tile.left, top: tile.top }}
            draggable={false}
          />
        ))}
      </div>
      <div className={s.grade} aria-hidden="true" />

      {width > 0 &&
        pins.map((pin) => {
          const p = toWorld(pin.lat, pin.lng, zoom);
          const x = p.x - originX;
          const y = p.y - originY;
          if (x < -40 || y < -40 || x > width + 40 || y > height + 40) return null;
          const isSelected = pin.id === selectedId;
          return (
            <button
              key={pin.id}
              type="button"
              className={s.pin}
              data-status={pin.status}
              data-selected={isSelected}
              data-zoomed={mode === "farm" && isSelected}
              data-flip={x > width - 200}
              style={{ left: x, top: y }}
              onClick={() => onSelect?.(pin.id)}
              aria-label={`${pin.name}, ${pin.description}`}
              aria-pressed={isSelected}
              title={pin.name}
            >
              {mode === "farm" && isSelected && <span className={s.ring} aria-hidden="true" />}
              <span className={s.dot} aria-hidden="true">
                <span className={s.pulse} />
              </span>
              {isSelected && <span className={s.label}>{pin.name}</span>}
            </button>
          );
        })}

      {children}
      <span className={s.credit}>{IMAGERY_CREDIT}</span>
    </div>
  );
}
