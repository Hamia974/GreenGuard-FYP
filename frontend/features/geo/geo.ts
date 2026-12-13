// Web Mercator helpers and tile sources for the design studio previews.
// Imagery: Esri World Imagery (attribution required). Elevation: AWS Terrain
// Tiles (Terrarium encoding). A production build would use a licensed
// provider with an API key; see the studio's notes.

export const TILE = 256;

export const imageryTile = (z: number, x: number, y: number) =>
  `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;

export const elevationTile = (z: number, x: number, y: number) =>
  `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;

export const IMAGERY_CREDIT = "Imagery © Esri, Maxar, Earthstar Geographics";

/** World pixel position of a point at zoom z. */
export function toWorld(lat: number, lng: number, z: number) {
  const size = TILE * 2 ** z;
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
}

/** Metres per pixel at a latitude and zoom. */
export function metresPerPixel(lat: number, z: number) {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** z;
}

export function formatCoord(lat: number, lng: number) {
  return `${lat.toFixed(4)}° N · ${lng.toFixed(4)}° E`;
}

export function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${src}`));
    image.src = src;
  });
}

/**
 * A rough check that a point lies in Pakistan (its bounding box, 23.5–37.1° N,
 * 60.8–77.9° E). Green Guard serves Pakistani farms, so a farm outside this
 * box was almost certainly saved at the wrong place and is worth flagging.
 */
export function isInPakistan(lat: number, lng: number) {
  return lat >= 23.5 && lat <= 37.1 && lng >= 60.8 && lng <= 77.9;
}
