"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { DiseaseName } from "@/features/module1/components/disease-name";
import type { DiseaseHeatmap, DiseasePredictionItem } from "@/features/module1/types";

import r from "../report.module.css";

/** The drawn overlay's resolution; the browser smooths it up to the photo's size. */
const SIZE = 96;
// The report's own status colours: watch (#ffd27a) for some attention, risk (#ff8f86) for the most.
const WARM_LOW = [255, 210, 122];
const WARM_HIGH = [255, 143, 134];
/** Below this the model barely looked, so the photo is dimmed there instead of tinted. */
const WARM_FROM = 0.35;

/** Bilinear sample of the grid, treating each value as the centre of its cell. */
function sample(heatmap: DiseaseHeatmap, y: number, x: number): number {
  const { rows, cols, values } = heatmap;
  const gy = Math.min(Math.max(((y + 0.5) / SIZE) * rows - 0.5, 0), rows - 1);
  const gx = Math.min(Math.max(((x + 0.5) / SIZE) * cols - 0.5, 0), cols - 1);
  const y0 = Math.floor(gy);
  const x0 = Math.floor(gx);
  const y1 = Math.min(y0 + 1, rows - 1);
  const x1 = Math.min(x0 + 1, cols - 1);
  const fy = gy - y0;
  const fx = gx - x0;
  const top = values[y0][x0] * (1 - fx) + values[y0][x1] * fx;
  const bottom = values[y1][x0] * (1 - fx) + values[y1][x1] * fx;
  return top * (1 - fy) + bottom * fy;
}

/** Paints the overlay: a warm tint where the model looked, a light dimming where it did not. */
function paint(canvas: HTMLCanvasElement, heatmap: DiseaseHeatmap) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const image = context.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const v = Math.min(Math.max(sample(heatmap, y, x), 0), 1);
      const t = v > WARM_FROM ? (v - WARM_FROM) / (1 - WARM_FROM) : 0;
      const warm = 0.78 * Math.sqrt(t);
      const dim = 0.62 * (1 - v) * (1 - v);
      const alpha = warm + dim * (1 - warm);
      const i = (y * SIZE + x) * 4;
      // Warm colour over black dimming, as one pixel.
      for (let c = 0; c < 3; c++) {
        const colour = WARM_LOW[c] + (WARM_HIGH[c] - WARM_LOW[c]) * t;
        image.data[i + c] = alpha > 0 ? (colour * warm) / alpha : 0;
      }
      image.data[i + 3] = Math.round(alpha * 255);
    }
  }
  context.putImageData(image, 0, 0);
}

interface LeafHeatmapProps {
  photo: string;
  heatmap: DiseaseHeatmap;
  /** The answer the heatmap is about (top3[0]); its name is shown in the caption. */
  item: DiseasePredictionItem | undefined;
  /** True when that answer is the result shown above, false when it is only the first possibility. */
  isAnswer: boolean;
}

/**
 * "Where the AI looked": the leaf photo beside the same photo with Module 1's
 * heatmap over it. Both show the centre square of the photo, which is the part
 * the model sees, so the grid lines up with the picture exactly.
 */
export function LeafHeatmap({ photo, heatmap, item, isAnswer }: LeafHeatmapProps) {
  const t = useTranslations("leafTest.result.looked");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (canvasRef.current) paint(canvasRef.current, heatmap);
  }, [heatmap]);

  if (failed) return null;

  const name = item ? (
    <b>
      <DiseaseName displayName={item.displayName} disease={item.disease} />
    </b>
  ) : null;

  return (
    <div className={r.looked}>
      <figure className={r.lookedFigure}>
        <div className={r.lookedPhoto}>
          {/* Report photos come from the API's media storage, so a plain img is used. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt={t("photoAlt")} onError={() => setFailed(true)} />
        </div>
        <figcaption>{t("yourPhoto")}</figcaption>
      </figure>
      <figure className={r.lookedFigure}>
        <div className={r.lookedPhoto}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" aria-hidden="true" />
          <canvas ref={canvasRef} width={SIZE} height={SIZE} role="img" aria-label={t("heatAlt")} />
        </div>
        <figcaption>{t("aiLooked")}</figcaption>
      </figure>
      <div className={r.lookedText}>
        <p className={r.label}>{t("title")}</p>
        <p className={r.small}>
          {name
            ? t.rich(isAnswer ? "lineAnswer" : "linePossible", { name: () => name })
            : t("lineNoName")}
        </p>
        <p className={r.small}>{t("caveat")}</p>
      </div>
    </div>
  );
}
