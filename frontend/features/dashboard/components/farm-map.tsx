"use client";

import { ArrowRight, Box, Map as MapIcon, MapPin, Minus, Plus, RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";

import type { Farm } from "@/features/farms/types";
import { isInPakistan } from "@/features/geo/geo";
import { type MapPin as Pin, SatelliteMap } from "@/features/geo/satellite-map";
import { TerrainView } from "@/features/geo/terrain-view";
import { DiseaseName } from "@/features/module1/components/disease-name";

import styles from "../intel.module.css";
import type { FarmStatus } from "../lib/farm-status";
import { Badge, formatCoords, STATUS_GLOW, SW } from "./intel";

const ZOOM_MIN = -2;
const ZOOM_MAX = 4;

interface FarmMapProps {
  farms: Farm[];
  pins: Pin[];
  activeFarm: Farm | undefined;
  status: FarmStatus;
  isLoading: boolean;
  isFarmsLoading: boolean;
  onSelect: (farmId: string) => void;
}

/**
 * Real satellite map of every farm, opening on the 3D terrain of the
 * selected one. One floating toolbar holds the views (all farms, this farm,
 * 3D) and the camera (zoom and reset); the farm card sits bottom-left.
 */
export function FarmMap({ farms, pins, activeFarm, status, isLoading, isFarmsLoading, onSelect }: FarmMapProps) {
  const t = useTranslations("dashboard");
  const tFarm = useTranslations("dashboard.farmStatus");
  const tLevels = useTranslations("dashboard.levels");
  const tIntel = useTranslations("dashboard.intel");
  const tStatus = useTranslations("dashboard.status");
  // Opens on the 3D view of the selected farm; without a farm only "All farms" makes sense.
  const [chosenMode, setMode] = useState<"all" | "farm" | "3d">("3d");
  const [zoom, setZoom] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);
  const mode = activeFarm ? chosenMode : "all";

  const changeMode = (next: "all" | "farm" | "3d") => {
    setMode(next);
    setZoom(0);
  };
  const choose = (farmId: string) => {
    onSelect(farmId);
    setMode((value) => (value === "3d" ? "3d" : "farm"));
  };
  const reset = () => {
    setZoom(0);
    setResetSignal((value) => value + 1);
  };

  const { leaf, risk } = status;
  const match = leaf?.detail?.disease?.prediction;
  const causes: React.ReactNode[] = [];
  if (leaf?.status === "diseased") {
    causes.push(
      tFarm.rich("disease", {
        name: () => <DiseaseName displayName={match?.displayName ?? leaf.row.diagnosis ?? ""} disease={match?.disease} />,
      })
    );
  }
  if (leaf?.status === "uncertain") causes.push(tFarm("unclear"));
  if (risk) causes.push(tFarm("risk", { risk: tFarm(`riskNames.${risk.key}`), level: tLevels(risk.level) }));
  const sentence =
    causes.length > 0
      ? causes.map((cause, index) => (
          <span key={index}>
            {index > 0 && tFarm("and")}
            {cause}
          </span>
        ))
      : status.status
        ? tFarm("clear")
        : tFarm("empty");

  let action = { href: "/quick-scan", label: tFarm("checkLeaf") };
  if (leaf?.status === "diseased") action = { href: `/predictions/${leaf.row.predictionId}`, label: tFarm("openReport") };
  else if (leaf?.status === "uncertain") action = { href: "/quick-scan", label: tFarm("retake") };
  else if (risk) action = { href: "/weather", label: tFarm("seeWeather") };

  const counts = (["critical", "risk", "watch", "healthy", "unknown"] as const)
    .map((key) => ({ key, count: pins.filter((pin) => pin.status === key).length }))
    .filter((item) => item.count > 0);

  const views = [
    { id: "all", label: tIntel("views.all"), icon: MapIcon },
    { id: "farm", label: tIntel("views.farm"), icon: MapPin },
    { id: "3d", label: tIntel("views.threeD"), icon: Box },
  ] as const;

  return (
    <section className={styles.mapCard} aria-labelledby="intel-map-title">
      <h2 id="intel-map-title" className={styles.srOnly}>
        {t("map.label")}
      </h2>

      {mode === "3d" && activeFarm ? (
        <TerrainView
          className={styles.mapCanvas}
          lat={activeFarm.latitude}
          lng={activeFarm.longitude}
          accent={STATUS_GLOW[status.status ?? "unknown"]}
          label={tIntel("terrainLabel", { farm: activeFarm.farmName })}
          loadingLabel={tIntel("terrainLoading")}
          zoom={zoom}
          resetSignal={resetSignal}
        />
      ) : (
        <SatelliteMap
          className={styles.mapCanvas}
          pins={pins}
          selectedId={activeFarm?.farmId}
          onSelect={choose}
          mode={mode === "farm" ? "farm" : "all"}
          label={t("map.label")}
          zoomOffset={zoom}
        />
      )}

      {/* A soft edge so the floating panels read over bright imagery. */}
      <div className={styles.mapEdge} aria-hidden="true" />

      {!isFarmsLoading && farms.length === 0 && <p className={styles.mapEmpty}>{t("map.empty")}</p>}

      <div className={styles.mapTools}>
        <div className={styles.toolGroup} role="group" aria-label={tIntel("views.label")}>
          {views.map((view) => (
            <button
              key={view.id}
              type="button"
              aria-pressed={mode === view.id}
              onClick={() => changeMode(view.id)}
              disabled={view.id !== "all" && !activeFarm}
            >
              <view.icon strokeWidth={SW} aria-hidden="true" />
              <span>{view.label}</span>
            </button>
          ))}
        </div>
        <div className={styles.toolGroup} role="group" aria-label={tIntel("camera.label")}>
          <button
            type="button"
            className={styles.toolIcon}
            onClick={() => setZoom((value) => Math.max(ZOOM_MIN, value - 1))}
            disabled={zoom <= ZOOM_MIN}
            aria-label={tIntel("camera.zoomOut")}
            title={tIntel("camera.zoomOut")}
          >
            <Minus strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.toolIcon}
            onClick={() => setZoom((value) => Math.min(ZOOM_MAX, value + 1))}
            disabled={zoom >= ZOOM_MAX}
            aria-label={tIntel("camera.zoomIn")}
            title={tIntel("camera.zoomIn")}
          >
            <Plus strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.toolIcon}
            onClick={reset}
            aria-label={tIntel("camera.reset")}
            title={tIntel("camera.reset")}
          >
            <RotateCcw strokeWidth={SW} aria-hidden="true" />
          </button>
        </div>
      </div>

      {activeFarm && (
        <article className={styles.farmPanel} key={activeFarm.farmId} aria-live="polite">
          <div className={styles.farmHead}>
            <h3 className={styles.farmName}>{activeFarm.farmName}</h3>
            {!isLoading && status.status && <Badge status={status.status} />}
          </div>
          {activeFarm.address && <p className={styles.place}>{activeFarm.address}</p>}
          <p className={styles.coords} dir="ltr">
            {formatCoords(activeFarm.latitude, activeFarm.longitude)}
          </p>
          {!isInPakistan(activeFarm.latitude, activeFarm.longitude) && (
            <Link href={`/farms/${activeFarm.farmId}/edit`} className={styles.placeWarning}>
              <TriangleAlert strokeWidth={SW} aria-hidden="true" />
              {tIntel("outsidePakistan")}
            </Link>
          )}
          {isLoading ? (
            <div className={styles.skeleton} style={{ height: 40 }} />
          ) : (
            <>
              <p className={styles.finding}>{sentence}</p>
              <Link href={action.href} className={styles.farmAction}>
                {action.label}
                <ArrowRight strokeWidth={SW} className="rtl:-scale-x-100" aria-hidden="true" />
              </Link>
            </>
          )}
        </article>
      )}

      {counts.length > 0 && mode !== "3d" && (
        <ul className={styles.legend} aria-label={tIntel("legend")}>
          {counts.map((item) => (
            <li key={item.key} data-status={item.key}>
              <i aria-hidden="true" />
              {tStatus(item.key)}
              <b>{item.count}</b>
            </li>
          ))}
        </ul>
      )}
      {mode === "3d" && <span className={styles.mapHint}>{tIntel("terrainHint")}</span>}
    </section>
  );
}
