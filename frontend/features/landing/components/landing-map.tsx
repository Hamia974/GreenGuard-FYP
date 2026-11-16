"use client";

import { Box, Eye, Leaf, Map as MapIcon, MapPin, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { formatCoord } from "@/features/geo/geo";
import { SatelliteMap, type MapPin as Pin } from "@/features/geo/satellite-map";
import { TerrainView } from "@/features/geo/terrain-view";

import styles from "../landing.module.css";

type View = "terrain" | "farm" | "all";
type Status = "healthy" | "watch" | "risk";

/**
 * Example farms on real farmland in Punjab. They are labelled as examples on
 * the page; no visitor data is shown here.
 */
const FARMS = [
  { id: "wheat", lat: 30.74, lng: 73.02, status: "risk" },
  { id: "cotton", lat: 30.95, lng: 73.3, status: "watch" },
  { id: "rice", lat: 31.2, lng: 73.6, status: "healthy" },
] as const satisfies readonly { id: string; lat: number; lng: number; status: Status }[];

type FarmId = (typeof FARMS)[number]["id"];

const STATUS_COLOR: Record<Status, string> = { healthy: "#7cc36b", watch: "#f0bc45", risk: "#e0675d" };
const STATUS_ICON = { healthy: Leaf, watch: Eye, risk: TriangleAlert };
const VIEW_ICON = { terrain: Box, farm: MapPin, all: MapIcon };

/** The live map in the landing page's "AI and the map" section. */
export function LandingMap() {
  const t = useTranslations("home.map");
  const stageRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [view, setView] = useState<View>("terrain");
  const [selectedId, setSelectedId] = useState<FarmId>("wheat");
  const farm = FARMS.find((f) => f.id === selectedId) ?? FARMS[0];
  const StatusIcon = STATUS_ICON[farm.status];

  // The 3D view and imagery load only when the section comes near.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const pins: Pin[] = FARMS.map((f) => ({
    id: f.id,
    name: t(`farms.${f.id}.name`),
    lat: f.lat,
    lng: f.lng,
    status: f.status,
    description: t(`status.${f.status}`),
  }));

  return (
    <div ref={stageRef} className={styles.mapStage}>
      {near &&
        (view === "terrain" ? (
          <TerrainView
            className={styles.mapCanvas}
            lat={farm.lat}
            lng={farm.lng}
            accent={STATUS_COLOR[farm.status]}
            label={t("terrainLabel", { farm: t(`farms.${farm.id}.name`) })}
            loadingLabel={t("loading")}
          />
        ) : (
          <SatelliteMap
            className={styles.mapCanvas}
            pins={pins}
            selectedId={selectedId}
            onSelect={(id) => setSelectedId(id as FarmId)}
            mode={view === "farm" ? "farm" : "all"}
            label={t("label")}
          />
        ))}

      <div className={styles.mapTop}>
        <span className={styles.mapExample}>{t("example")}</span>
        <div className={styles.mapViews} role="group" aria-label={t("label")}>
          {(["terrain", "farm", "all"] as const).map((v) => {
            const Icon = VIEW_ICON[v];
            return (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
                <Icon aria-hidden="true" />
                {t(`views.${v}`)}
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.mapBottom}>
        <div className={styles.mapFarms} role="group" aria-label={t("example")}>
          {FARMS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={f.id === selectedId}
              onClick={() => setSelectedId(f.id)}
              style={{ ["--dot" as string]: STATUS_COLOR[f.status] }}
            >
              <span className={styles.mapDot} aria-hidden="true" />
              {t(`farms.${f.id}.name`)}
            </button>
          ))}
        </div>
        <div className={styles.mapCard} aria-live="polite">
          <div className={styles.mapCardHead}>
            <strong>{t(`farms.${farm.id}.name`)}</strong>
            <span className={`${styles.pill} ${styles[`pill_${farm.status}`]}`}>
              <StatusIcon aria-hidden="true" />
              {t(`status.${farm.status}`)}
            </span>
          </div>
          <p>{t(`farms.${farm.id}.result`)}</p>
          <span className={styles.mapCoord} dir="ltr">
            {formatCoord(farm.lat, farm.lng)}
          </span>
        </div>
      </div>

      {view === "terrain" && <span className={styles.mapHint}>{t("hint")}</span>}
    </div>
  );
}
