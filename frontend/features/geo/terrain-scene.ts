import * as THREE from "three";

import { elevationTile, imageryTile, loadImage, TILE, toWorld } from "./geo";

export interface TerrainOptions {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
  lat: number;
  lng: number;
  /** Field boundary as [lat, lng] corners, when the farm has one. */
  boundary?: [number, number][];
  mode: "night" | "day";
  accent: string;
  animate: boolean;
  onReady?: () => void;
}

const ELEVATION_ZOOM = 15;
const IMAGERY_ZOOM = 16;
const SIZE = 10;
const SEGMENTS = 192;
const RELIEF = 0.55;

/**
 * Real terrain around a farm: 2 x 2 Terrarium elevation tiles (zoom 15) with
 * the matching 4 x 4 satellite tiles (zoom 16) draped on top. Relief is
 * exaggerated so the gentle Punjab plain reads in 3D.
 */
export async function startTerrainScene(options: TerrainOptions) {
  const { canvas, container, lat, lng, boundary, mode, accent, animate } =
    options;
  const point = toWorld(lat, lng, ELEVATION_ZOOM);
  const originX = Math.round(point.x / TILE) - 1;
  const originY = Math.round(point.y / TILE) - 1;
  const spanPx = TILE * 2;

  // Elevation: 512 x 512 metres-above-sea-level samples.
  const elevationCanvas = document.createElement("canvas");
  elevationCanvas.width = spanPx;
  elevationCanvas.height = spanPx;
  const elevationContext = elevationCanvas.getContext("2d", {
    willReadFrequently: true,
  })!;
  const imageryCanvas = document.createElement("canvas");
  imageryCanvas.width = TILE * 4;
  imageryCanvas.height = TILE * 4;
  const imageryContext = imageryCanvas.getContext("2d")!;

  const elevationJobs = [0, 1].flatMap((dx) =>
    [0, 1].map(async (dy) => {
      const image = await loadImage(
        elevationTile(ELEVATION_ZOOM, originX + dx, originY + dy),
      );
      elevationContext.drawImage(image, dx * TILE, dy * TILE);
    }),
  );
  const imageryJobs = [0, 1, 2, 3].flatMap((dx) =>
    [0, 1, 2, 3].map(async (dy) => {
      const image = await loadImage(
        imageryTile(IMAGERY_ZOOM, originX * 2 + dx, originY * 2 + dy),
      );
      imageryContext.drawImage(image, dx * TILE, dy * TILE);
    }),
  );
  await Promise.all([...elevationJobs, ...imageryJobs]);

  const raw = elevationContext.getImageData(0, 0, spanPx, spanPx).data;
  const heights = new Float32Array(spanPx * spanPx);
  for (let i = 0; i < heights.length; i++) {
    heights[i] =
      raw[i * 4] * 256 + raw[i * 4 + 1] + raw[i * 4 + 2] / 256 - 32768;
  }
  // Two box-blur passes remove survey noise from the flat plain.
  const blurred = new Float32Array(heights.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < spanPx; y++) {
      for (let x = 0; x < spanPx; x++) {
        let sum = 0;
        let count = 0;
        for (let oy = -3; oy <= 3; oy++) {
          for (let ox = -3; ox <= 3; ox++) {
            const sx = x + ox;
            const sy = y + oy;
            if (sx < 0 || sy < 0 || sx >= spanPx || sy >= spanPx) continue;
            sum += heights[sy * spanPx + sx];
            count++;
          }
        }
        blurred[y * spanPx + x] = sum / count;
      }
    }
    heights.set(blurred);
  }
  let min = Infinity;
  let max = -Infinity;
  heights.forEach((h) => {
    min = Math.min(min, h);
    max = Math.max(max, h);
  });
  const range = Math.max(max - min, 1);
  const sample = (u: number, v: number) => {
    const x = Math.min(spanPx - 1, Math.max(0, Math.round(u * (spanPx - 1))));
    const y = Math.min(spanPx - 1, Math.max(0, Math.round(v * (spanPx - 1))));
    return ((heights[y * spanPx + x] - min) / range) * RELIEF;
  };
  const toUV = (pLat: number, pLng: number) => {
    const p = toWorld(pLat, pLng, ELEVATION_ZOOM);
    return {
      u: (p.x - originX * TILE) / spanPx,
      v: (p.y - originY * TILE) / spanPx,
    };
  };
  const toScene = (u: number, v: number, lift = 0) =>
    new THREE.Vector3((u - 0.5) * SIZE, sample(u, v) + lift, (v - 0.5) * SIZE);

  // Renderer and scene.
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const fogColor = mode === "night" ? 0x0b110a : 0xe9e3d6;
  // Fog only far out, so the farm and its fields stay crisp.
  scene.fog = new THREE.Fog(fogColor, 12, 22);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);

  const geometry = new THREE.PlaneGeometry(SIZE, SIZE, SEGMENTS, SEGMENTS);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) / SIZE + 0.5;
    const v = position.getZ(i) / SIZE + 0.5;
    position.setY(i, sample(u, v));
  }
  geometry.computeVertexNormals();

  const texture = new THREE.CanvasTexture(imageryCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 1,
    metalness: 0,
    // A light tint only: the imagery keeps its own detail and contrast.
    color: mode === "night" ? 0xe4eadb : 0xffffff,
  });
  const ground = new THREE.Mesh(geometry, material);
  scene.add(ground);

  scene.add(
    new THREE.HemisphereLight(
      mode === "night" ? 0xb8c9a8 : 0xfff6e8,
      0x1a2214,
      mode === "night" ? 1.3 : 1.6,
    ),
  );
  const sun = new THREE.DirectionalLight(
    mode === "night" ? 0xd8e6c0 : 0xffe7c2,
    mode === "night" ? 1.5 : 1.8,
  );
  sun.position.set(-6, 5, -3);
  scene.add(sun);

  const accentColor = new THREE.Color(accent);
  const disposables: { dispose: () => void }[] = [];
  // Farm boundary, when known: a glowing line and a soft translucent fence.
  if (boundary && boundary.length > 2) {
    const corners = boundary.map(([bLat, bLng]) => toUV(bLat, bLng));
    const ring: THREE.Vector3[] = [];
    corners.forEach((corner, i) => {
      const next = corners[(i + 1) % corners.length];
      for (let t = 0; t < 1; t += 0.04) {
        const u = corner.u + (next.u - corner.u) * t;
        const v = corner.v + (next.v - corner.v) * t;
        ring.push(toScene(u, v, 0.03));
      }
    });
    ring.push(ring[0].clone());
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(ring),
      new THREE.LineBasicMaterial({ color: accentColor }),
    );
    scene.add(line);

    const fenceVertices: number[] = [];
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i];
      const b = ring[i + 1];
      fenceVertices.push(
        a.x,
        a.y,
        a.z,
        b.x,
        b.y,
        b.z,
        b.x,
        b.y + 0.35,
        b.z,
        a.x,
        a.y,
        a.z,
        b.x,
        b.y + 0.35,
        b.z,
        a.x,
        a.y + 0.35,
        a.z,
      );
    }
    const fenceGeometry = new THREE.BufferGeometry();
    fenceGeometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(fenceVertices, 3),
    );
    const fence = new THREE.Mesh(
      fenceGeometry,
      new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    scene.add(fence);
    disposables.push(fenceGeometry);
  }

  // A small pin over the farm: a fine stem anchored to the ground, a round
  // head, a ground disc and a soft ripple. Sized to mark, not to cover.
  const centre = toUV(lat, lng);
  const base = toScene(centre.u, centre.v);
  const pinMaterial = new THREE.MeshBasicMaterial({ color: accentColor });
  const stemGeometry = new THREE.CylinderGeometry(0.007, 0.007, 0.34, 8);
  const stem = new THREE.Mesh(stemGeometry, pinMaterial);
  stem.position.set(base.x, base.y + 0.17, base.z);
  scene.add(stem);
  const headGeometry = new THREE.SphereGeometry(0.05, 20, 14);
  const head = new THREE.Mesh(headGeometry, pinMaterial);
  head.position.set(base.x, base.y + 0.36, base.z);
  scene.add(head);
  const anchorGeometry = new THREE.CircleGeometry(0.045, 32);
  const anchor = new THREE.Mesh(
    anchorGeometry,
    new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.9, depthWrite: false }),
  );
  anchor.rotation.x = -Math.PI / 2;
  anchor.position.set(base.x, base.y + 0.012, base.z);
  scene.add(anchor);
  // The selected farm's surroundings, softly ringed (a location, not a boundary).
  const haloGeometry = new THREE.RingGeometry(0.34, 0.36, 64);
  const halo = new THREE.Mesh(
    haloGeometry,
    new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.set(base.x, base.y + 0.014, base.z);
  scene.add(halo);
  const rippleGeometry = new THREE.RingGeometry(0.06, 0.08, 48);
  const ripple = new THREE.Mesh(
    rippleGeometry,
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.set(base.x, base.y + 0.016, base.z);
  scene.add(ripple);
  disposables.push(pinMaterial, stemGeometry, headGeometry, anchorGeometry, haloGeometry, rippleGeometry);

  const HOME = { x: base.x * 0.6, z: base.z * 0.6, angle: -0.6, pitch: 0.62 };
  const target = new THREE.Vector3(HOME.x, 0, HOME.z);
  let angle = HOME.angle;
  let pitch = HOME.pitch;
  let zoomStep = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const onDown = (event: PointerEvent) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent) => {
    if (!dragging) return;
    angle -= (event.clientX - lastX) * 0.006;
    pitch = Math.min(
      1.25,
      Math.max(0.3, pitch + (event.clientY - lastY) * 0.004),
    );
    lastX = event.clientX;
    lastY = event.clientY;
    if (!animate) render(performance.now());
  };
  const onUp = () => {
    dragging = false;
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = container;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
    if (!animate) render(performance.now());
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);

  let visible = true;
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  });
  visibility.observe(container);

  function render(time: number) {
    const radius = 7.4 * Math.pow(0.82, zoomStep);
    camera.position.set(
      target.x + Math.sin(angle) * radius * Math.cos(pitch),
      radius * Math.sin(pitch),
      target.z + Math.cos(angle) * radius * Math.cos(pitch),
    );
    camera.lookAt(target);
    const t = (time / 1800) % 1;
    ripple.scale.setScalar(1 + t * 3.2);
    (ripple.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t);
    renderer.render(scene, camera);
  }

  let frame = 0;
  let last = performance.now();
  const loop = (time: number) => {
    frame = requestAnimationFrame(loop);
    const delta = time - last;
    last = time;
    if (!visible || document.hidden) return;
    if (!dragging) angle += delta * 0.00005;
    render(time);
  };
  resize();
  if (animate) frame = requestAnimationFrame(loop);
  else render(0);
  options.onReady?.();

  const redraw = () => {
    if (!animate) render(performance.now());
  };
  /** Zoom by whole steps (closer is positive), within sensible limits. */
  const setZoom = (step: number) => {
    zoomStep = Math.min(4, Math.max(-2, step));
    redraw();
  };
  /** Back to the opening camera: angle, tilt, zoom and centre. */
  const reset = () => {
    angle = HOME.angle;
    pitch = HOME.pitch;
    zoomStep = 0;
    target.set(HOME.x, 0, HOME.z);
    redraw();
  };

  const stop = () => {
    cancelAnimationFrame(frame);
    resizeObserver.disconnect();
    visibility.disconnect();
    canvas.removeEventListener("pointerdown", onDown);
    canvas.removeEventListener("pointermove", onMove);
    canvas.removeEventListener("pointerup", onUp);
    canvas.removeEventListener("pointercancel", onUp);
    geometry.dispose();
    material.dispose();
    texture.dispose();
    disposables.forEach((item) => item.dispose());
    renderer.dispose();
  };

  return { stop, setZoom, reset };
}

export type TerrainControls = Pick<Awaited<ReturnType<typeof startTerrainScene>>, "setZoom" | "reset">;
