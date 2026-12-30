import * as THREE from "three";
import { renderThree } from "./threeStage";
import { spectralColor } from "./adapters/opticsVisuals";

let texCanvas: HTMLCanvasElement | null = null;
let screenTex: THREE.CanvasTexture | null = null;
let texKey = "";

function rgbCss(nm: number, a = 1) {
  const [r, g, b] = spectralColor(nm);
  return `rgba(${r},${g},${b},${a})`;
}

/** Per-canvas drag-to-orbit state so every optical bench keeps its own view. */
const ZOOM_DEFAULT = 1.2, ZOOM_MIN = 0.55, ZOOM_MAX = 3.4;
// Default bench camera direction: azimuth -34.6 deg, elevation 25.4 deg in the apparatus frame.
const CAM_TARGET: [number, number, number] = [10, -4, 0];
const CAM_OFFSET: [number, number, number] = [-100.2, 83.8, 145.2];
const DEFAULT_AZ = -34.6, DEFAULT_EL = 25.4;
function camDirFromAngles(azDeg: number, elDeg: number): [number, number, number] {
  const az = azDeg * Math.PI / 180, el = elDeg * Math.PI / 180, r = 200;
  return [r * Math.cos(el) * Math.sin(az), r * Math.sin(el), r * Math.cos(el) * Math.cos(az)];
}
interface OrbitState { yaw: number; pitch: number; zoom: number; defZoom: number; key: string; base: [number, number, number]; dragging: boolean; lastX: number; lastY: number; id: number; w: number; h: number; }
const orbitStates = new WeakMap<HTMLCanvasElement, OrbitState>();
function getOrbit(canvas: HTMLCanvasElement): OrbitState {
  let st = orbitStates.get(canvas);
  if (!st) { st = { yaw: 0, pitch: 0, zoom: ZOOM_DEFAULT, defZoom: ZOOM_DEFAULT, key: "", base: camDirFromAngles(DEFAULT_AZ, DEFAULT_EL), dragging: false, lastX: 0, lastY: 0, id: -1, w: 0, h: 0 }; orbitStates.set(canvas, st); }
  return st;
}
/** Each optical bench owns its own yaw/pitch/zoom; changing experiment resets to its default view. */
function configureOrbit(canvas: HTMLCanvasElement, w: number, h: number, key: string, azDeg = DEFAULT_AZ, elDeg = DEFAULT_EL, defZoom = ZOOM_DEFAULT): OrbitState {
  const st = getOrbit(canvas);
  if (st.key !== key) {
    st.key = key; st.yaw = 0; st.pitch = 0; st.defZoom = defZoom; st.zoom = defZoom; st.dragging = false; st.id = -1;
    st.base = camDirFromAngles(azDeg, elDeg);
  }
  st.w = w; st.h = h;
  return st;
}

function absoluteViewAngles(st: OrbitState): [number, number] {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(st.pitch, st.yaw, 0, "XYZ")).invert();
  const v = new THREE.Vector3(...st.base).applyQuaternion(q);
  const az = Math.atan2(v.x, v.z) * 180 / Math.PI;
  const el = Math.asin(v.y / Math.max(1e-9, v.length())) * 180 / Math.PI;
  return [az, el];
}

function resetRect(w: number, h: number) {
  // Bottom-left, sitting above the angle/zoom text.
  return { x: 12, y: h - 76, w: 88, h: 26 };
}

/** Draw the per-canvas orbit controls overlay: bottom-left reset button, angles + drag/zoom hint. */
function drawOrbitOverlay(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  const st = getOrbit(ctx.canvas);
  const b = resetRect(W, H);
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.strokeStyle = "rgba(148,163,184,0.65)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#334155";
  ctx.font = '13px "PhysSim Song", "PhysSim Kai", serif';
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("重置视角", b.x + b.w / 2, b.y + b.h / 2 + 0.5);
  ctx.restore();
  const [azDeg, elDeg] = absoluteViewAngles(st);
  const zoomPct = Math.round(st.zoom * 100);
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.shadowColor = "rgba(255,255,255,0.95)";
  ctx.shadowBlur = 4;
  ctx.fillStyle = "#334155";
  ctx.font = '13px "PhysSim Song", "PhysSim Kai", serif';
  ctx.fillText(`方位角 ${azDeg.toFixed(1)}° · 俯仰角 ${elDeg.toFixed(1)}°`, 12, H - 30);
  ctx.fillStyle = "rgba(71,85,105,0.78)";
  ctx.font = '12px "PhysSim Song", "PhysSim Kai", serif';
  ctx.fillText(`拖动旋转 · 滚轮缩放 · 缩放 ${zoomPct}%`, 12, H - 10);
  ctx.restore();
}

function ensureOrbit(canvas: HTMLCanvasElement, w: number, h: number, key = "optics", azDeg = DEFAULT_AZ, elDeg = DEFAULT_EL, defZoom = ZOOM_DEFAULT): OrbitState {
  const st = configureOrbit(canvas, w, h, key, azDeg, elDeg, defZoom);
  if ((canvas as any).__orbitAttached) return st;
  (canvas as any).__orbitAttached = true;
  canvas.style.cursor = "grab";
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown", (e) => {
    const s2 = getOrbit(canvas);
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * s2.w;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * s2.h;
    const b = resetRect(s2.w, s2.h);
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      s2.yaw = 0; s2.pitch = 0; s2.zoom = s2.defZoom || ZOOM_DEFAULT;
      e.preventDefault();
      return;
    }
    s2.dragging = true; s2.id = e.pointerId;
    s2.lastX = e.clientX; s2.lastY = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    canvas.style.cursor = "grabbing";
  });
  canvas.addEventListener("pointermove", (e) => {
    const s2 = getOrbit(canvas);
    if (!s2.dragging || e.pointerId !== s2.id) return;
    const dx = e.clientX - s2.lastX, dy = e.clientY - s2.lastY;
    s2.lastX = e.clientX; s2.lastY = e.clientY;
    s2.yaw += dx * 0.008;
    s2.pitch = Math.max(-0.85, Math.min(0.85, s2.pitch + dy * 0.005));
  });
  const end = (e: PointerEvent) => {
    const s2 = getOrbit(canvas);
    if (e.pointerId !== s2.id) return;
    s2.dragging = false; s2.id = -1;
    canvas.style.cursor = "grab";
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const s2 = getOrbit(canvas);
    s2.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, s2.zoom * Math.exp(-e.deltaY * 0.0012)));
  }, { passive: false });
  return st;
}

/** Text label placed on a vertical plane parallel to the observation screen, so it rotates in 3-D with the apparatus. */
let opticsLabelScale = 1;
/** Keep optical device names at the 15 px body size for the current camera. */
function updateOpticsLabelScale(camera: THREE.PerspectiveCamera, H: number, target: [number, number, number]) {
  const d = camera.position.distanceTo(new THREE.Vector3(...target));
  const pxPerWorld = H / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(1e-6, d));
  opticsLabelScale = (15 * (96 / 64) / Math.max(1e-6, pxPerWorld)) / 5.6;
}
function textPlane(text: string, color = "#334155", worldH = 5.6, halo = "rgba(255,255,255,0.92)"): THREE.Mesh {
  worldH *= opticsLabelScale;
  const c = document.createElement("canvas");
  const probe = c.getContext("2d")!;
  const fs = 64;
  probe.font = `600 ${fs}px "PhysSim Song", "PhysSim Kai", serif`;
  const tw = Math.ceil(probe.measureText(text).width);
  c.width = Math.max(32, tw + 32);
  c.height = 96;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, c.width, c.height);
  g.font = `600 ${fs}px "PhysSim Song", "PhysSim Kai", serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = 10;
  g.strokeStyle = halo;
  g.strokeText(text, c.width / 2, c.height / 2 + 2);
  g.fillStyle = color;
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, depthTest: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldH * (c.width / c.height), worldH), mat);
  mesh.rotation.y = -Math.PI / 2;
  mesh.renderOrder = 20;
  return mesh;
}

function screenTexture(intensity: number[], nm: number, white?: Array<{ nm: number; I: number[] }>): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  if (!texCanvas) { texCanvas = document.createElement("canvas"); texCanvas.width = 512; texCanvas.height = 16; }
  const c = texCanvas.getContext("2d")!;
  const N = Math.max(1, intensity.length);
  let sig: string;
  if (white && white.length) {
    const s0 = white[0].I;
    sig = `w|${white.length}|${white[0].nm}|${white[white.length - 1].nm}|${s0.length}|${white[Math.floor(white.length / 2)].I[Math.floor(s0.length / 3)]?.toFixed(3)}|${white[Math.floor(white.length / 3)].I[Math.floor(s0.length / 2)]?.toFixed(3)}`;
  } else {
    const mx0 = Math.max(1e-12, ...intensity);
    sig = `${nm}|${N}|`;
    for (let i = 0; i < N; i += Math.max(1, Math.floor(N / 24))) sig += (intensity[i] / mx0).toFixed(3) + ",";
  }
  if (sig !== texKey || !screenTex) {
    texKey = sig;
    c.fillStyle = "#0a1320"; c.fillRect(0, 0, 512, 16);
    if (white && white.length) {
      const specs = white.map((s) => {
        let m = 1e-12;
        for (const v of s.I) if (v > m) m = v;
        return { nm: s.nm, I: s.I, m, c: spectralColor(s.nm) };
      });
      for (let j = 0; j < 512; j++) {
        const idx = Math.min(N - 1, Math.floor((j / 512) * N));
        let r = 0, g = 0, b = 0;
        for (const s of specs) {
          const v = Math.pow(Math.max(0, Math.min(1, s.I[idx] / s.m)), 0.72);
          r += s.c[0] * v; g += s.c[1] * v; b += s.c[2] * v;
        }
        const k = 1 / Math.max(1, specs.length);
        r = Math.min(255, 8 + r * k * 2.25); g = Math.min(255, 8 + g * k * 2.25); b = Math.min(255, 8 + b * k * 2.25);
        c.fillStyle = `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
        c.fillRect(j, 0, 1, 16);
      }
    } else {
      const mx = Math.max(1e-12, ...intensity);
      for (let j = 0; j < 512; j++) {
        const idx = Math.min(N - 1, Math.floor((j / 512) * N));
        const v = Math.pow(Math.max(0, Math.min(1, intensity[idx] / mx)), 0.62);
        c.fillStyle = rgbCss(nm, 0.08 + 0.92 * v);
        c.fillRect(j, 0, 1, 16);
      }
    }
    if (!screenTex) { screenTex = new THREE.CanvasTexture(texCanvas); screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.userData.shared = true; }
    else screenTex.needsUpdate = true;
  }
  return screenTex;
}

export interface Pattern2D { key: string; w: number; h: number; data: Float32Array; }

let patternCanvas: HTMLCanvasElement | null = null;
let patternTex: THREE.CanvasTexture | null = null;
let patternKey = "";

function patternTexture(p: Pattern2D, nm: number): THREE.CanvasTexture {
  const key = `${p.key}|${nm.toFixed(1)}`;
  if (patternTex && key === patternKey) return patternTex;
  if (!patternCanvas) patternCanvas = document.createElement("canvas");
  patternCanvas.width = p.w; patternCanvas.height = p.h;
  const c = patternCanvas.getContext("2d")!;
  const img = c.createImageData(p.w, p.h);
  const [cr, cg, cb] = spectralColor(nm);
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      const v = Math.pow(Math.max(0, Math.min(1, p.data[y * p.w + x])), 0.45);
      const i = (y * p.w + x) * 4;
      img.data[i] = Math.round(8 + (cr - 8) * v);
      img.data[i + 1] = Math.round(14 + (cg - 14) * v);
      img.data[i + 2] = Math.round(24 + (cb - 24) * v);
      img.data[i + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  if (!patternTex) {
    patternTex = new THREE.CanvasTexture(patternCanvas);
    patternTex.colorSpace = THREE.SRGBColorSpace;
    patternTex.userData.shared = true;
  } else {
    patternTex.image = patternCanvas;
    patternTex.needsUpdate = true;
  }
  patternKey = key;
  return patternTex;
}

export interface OpticsThreeOpts {
  intensity: number[];
  nm: number;
  n: number;
  circular?: boolean;
  shape?: "slit" | "circle" | "polygon";
  polygonSides?: number;
  pattern2d?: Pattern2D;
  fitTall?: boolean;
  apertureFrac?: number;
  apertureR?: number;
  duty?: number;
  scrX?: number;
  spot?: boolean;
  peak?: number;
  pulse?: number;
  zones?: number;
  white?: Array<{ nm: number; I: number[] }>;
  orbitKey?: string;
}

/**
 * Genuine Three.js optical bench: source on the left, vertical-slit aperture,
 * wide thin observation screen on the right. The whole apparatus can be
 * dragged to orbit in 3-D, with a reset-view button in the top-right corner.
 */
export function renderOpticsThree(
  ctx: CanvasRenderingContext2D, W: number, H: number, o: OpticsThreeOpts,
): void {
  ensureOrbit(ctx.canvas, W, H, (o as any).orbitKey || "optics");
  const orbit = getOrbit(ctx.canvas);
  const halfY = 19, halfZ = 15, scrX = o.scrX ?? 44;
  const screenHalfZ = 45; // observation screen is three times wider than before
  const screenTh = 0.55;
  const rect = { x: 0, y: 0, w: W, h: H };
  const isWhite = !!(o.white && o.white.length);
  const [lr, lg, lb] = isWhite ? [250, 246, 226] : spectralColor(o.nm);
  const lightColor = new THREE.Color(lr / 255, lg / 255, lb / 255);
  const camTarget: [number, number, number] = CAM_TARGET;
  const camBase: [number, number, number] = [camTarget[0] + orbit.base[0], camTarget[1] + orbit.base[1], camTarget[2] + orbit.base[2]];
  const fit = o.fitTall ? 1.18 : 1;
  const camPos: [number, number, number] = [
    camTarget[0] + ((camBase[0] - camTarget[0]) * fit) / orbit.zoom,
    camTarget[1] + ((camBase[1] - camTarget[1]) * fit) / orbit.zoom,
    camTarget[2] + ((camBase[2] - camTarget[2]) * fit) / orbit.zoom,
  ];
  renderThree(ctx, { w: W, h: H, pos: camPos, target: camTarget, fov: 30, offsetX: o.fitTall ? 110 : 0, offsetY: o.fitTall ? 92 : 0, interactive: false }, (scene, camera) => {
    updateOpticsLabelScale(camera, H, camTarget);
    const pivot = new THREE.Group();
    pivot.position.set(9, 0, 0);
    scene.add(pivot);
    const root = new THREE.Group();
    root.position.set(-9, 0, 0);
    pivot.add(root);
    pivot.rotation.y = orbit.yaw;
    pivot.rotation.x = orbit.pitch;

    // optical bench rail + floor grid
    const rail = new THREE.Mesh(new THREE.BoxGeometry(86, 1.2, 4.2), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.45 }));
    rail.position.set(4, -21.6, 0); root.add(rail);
    const grid = new THREE.GridHelper(120, 15, 0xb8c4d4, 0xd8e0ea);
    grid.position.set(9, -23.2, 0);
    (grid.material as THREE.Material).transparent = true; (grid.material as THREE.Material).opacity = 0.5;
    root.add(grid);

    // light source: thick box housing with emissive aperture (on the LEFT)
    const src = new THREE.Mesh(new THREE.BoxGeometry(7, 7, 7), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.35 }));
    src.position.set(-27, 1.5, 0); root.add(src);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.7, 20, 16), new THREE.MeshStandardMaterial({ color: lightColor, emissive: lightColor, emissiveIntensity: isWhite ? 1.6 : 1.3 }));
    lamp.position.set(-23.5, 1.5, 0); root.add(lamp);

    // aperture plate (x=0). Vertical slits run along Y, separated along Z.
    const plateMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.55 });
    const plateTh = 1.1, plateZ = 13.5;
    const shapeKind = o.shape ?? (o.circular ? "circle" : "slit");
    if (shapeKind === "circle" || shapeKind === "polygon") {
      const rel = Math.max(0.42, Math.min(1.45, o.apertureR ?? 0.8));
      const R = 7.2 * rel;
      const sN = Math.max(3, Math.min(12, Math.round(o.polygonSides ?? 6)));
      const outer = new THREE.Shape();
      outer.moveTo(-plateZ, -halfY); outer.lineTo(plateZ, -halfY);
      outer.lineTo(plateZ, halfY); outer.lineTo(-plateZ, halfY); outer.closePath();
      const hole = new THREE.Path();
      if (shapeKind === "circle") {
        hole.absarc(0, 0, R, 0, Math.PI * 2, true);
      } else {
        const rc = R;
        for (let j = 0; j < sN; j++) {
          const a = Math.PI / 2 - (2 * Math.PI * j) / sN;
          const u = rc * Math.cos(a), v = rc * Math.sin(a);
          if (j === 0) hole.moveTo(u, v); else hole.lineTo(u, v);
        }
        hole.closePath();
      }
      outer.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(outer, { depth: plateTh, bevelEnabled: false, curveSegments: 56 });
      const plate = new THREE.Mesh(geo, plateMat);
      plate.rotation.y = Math.PI / 2;
      plate.position.x = -plateTh / 2;
      root.add(plate);
      // Bright rim around the real geometric opening.
      const rimPts: THREE.Vector3[] = [];
      const rimR = R;
      const nRim = shapeKind === "circle" ? 64 : sN;
      for (let j = 0; j < nRim; j++) {
        const a = shapeKind === "circle" ? (2 * Math.PI * j) / nRim : Math.PI / 2 + (2 * Math.PI * j) / sN;
        rimPts.push(new THREE.Vector3(-plateTh / 2 - 0.06, rimR * Math.sin(a), rimR * Math.cos(a)));
      }
      const rim = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(rimPts),
        new THREE.LineBasicMaterial({ color: lightColor, transparent: true, opacity: 0.75 }),
      );
      root.add(rim);
      // Half-period zone overlays belong only to the Fresnel-zone experiment.
      if (o.zones !== undefined && shapeKind === "circle") {
        const nz = Math.max(1, Math.min(10, Math.round(o.zones)));
        for (let k = 1; k <= nz; k++) {
          const rr = R * Math.sqrt(k / nz);
          const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.05, rr - R / nz * 0.45), rr, 40),
            new THREE.MeshBasicMaterial({ color: k % 2 ? 0x1f77b4 : 0xff7f0e, transparent: true, opacity: 0.42, side: THREE.DoubleSide }));
          ring.rotation.y = Math.PI / 2; ring.position.set(-0.62, 0, 0); root.add(ring);
        }
      }
    } else {
      const n = Math.max(1, o.n);
      const gapTotal = Math.max(0.25, Math.min(0.78, o.apertureFrac ?? 0.42));
      const period = (plateZ * 2) / n;
      const gapW = n === 1 ? plateZ * 2 * gapTotal : Math.max(0.25, Math.min(period * 0.72, period * (o.duty ?? 0.5)));
      if (n === 1) {
        const gw = plateZ * 2 * gapTotal;
        const barZ = (plateZ * 2 - gw) / 2;
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(plateTh, halfY * 2, barZ), plateMat);
        b1.position.set(0, 0, -(plateZ - barZ / 2)); root.add(b1);
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(plateTh, halfY * 2, barZ), plateMat);
        b2.position.set(0, 0, plateZ - barZ / 2); root.add(b2);
      } else {
        const barW = Math.max(0.2, period - gapW);
        for (let k = 0; k <= n; k++) {
          const zc = -plateZ + k * period;
          const w = k === 0 || k === n ? barW / 2 : barW;
          const zPos = k === 0 ? -plateZ + w / 2 : k === n ? plateZ - w / 2 : zc;
          const bar = new THREE.Mesh(new THREE.BoxGeometry(plateTh, halfY * 2, w), plateMat);
          bar.position.set(0, 0, zPos); root.add(bar);
        }
      }
      const edgeMat = new THREE.MeshBasicMaterial({ color: lightColor, transparent: true, opacity: 0.45 });
      const nSlit = n === 1 ? 1 : n;
      for (let k = 0; k < nSlit; k++) {
        const zc = n === 1 ? 0 : -plateZ + (k + 0.5) * period;
        const slit = new THREE.Mesh(new THREE.BoxGeometry(plateTh + 0.16, halfY * 1.9, n === 1 ? plateZ * 2 * gapTotal : gapW), edgeMat);
        slit.position.set(0, 0, zc); root.add(slit);
      }
    }
    for (const z of [-plateZ, plateZ]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.5, 1.2), plateMat);
      foot.position.set(0, -halfY - 2.8, z); root.add(foot);
    }

    // observation screen: thin slab (1/3 old thickness), 3x wider, live stripes
    const scrGroup = new THREE.Group();
    const backMat = new THREE.MeshStandardMaterial({ color: 0xbfc9d6, roughness: 0.5, metalness: 0.25 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(screenTh, halfY * 2, screenHalfZ * 2), backMat);
    body.position.set(scrX, 0, 0); scrGroup.add(body);
    const faceMat = new THREE.MeshStandardMaterial({ color: 0x0a1320, roughness: 0.32, metalness: 0.2 });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(screenHalfZ * 2, halfY * 2), faceMat);
    face.rotation.y = -Math.PI / 2; face.position.set(scrX - screenTh / 2 - 0.08, 0, 0); scrGroup.add(face);
    // Camera-facing side (+x) also carries the dark observation face and pattern.
    const face2 = new THREE.Mesh(new THREE.PlaneGeometry(screenHalfZ * 2, halfY * 2), faceMat);
    face2.rotation.y = Math.PI / 2; face2.position.set(scrX + screenTh / 2 + 0.08, 0, 0); scrGroup.add(face2);
    if (o.spot) {
      const peak = Math.max(0, Math.min(1, o.peak ?? 1));
      for (let k = 6; k >= 1; k--) {
        const rr = (Math.min(halfY, halfZ) * 0.78) * (k / 6);
        const discMat = new THREE.MeshBasicMaterial({ color: lightColor, transparent: true, opacity: (0.06 + 0.68 * Math.exp(-3.8 * (k / 6) ** 2)) * (0.35 + 0.65 * peak), side: THREE.DoubleSide, depthWrite: false });
        const disc = new THREE.Mesh(new THREE.CircleGeometry(rr, 40), discMat);
        disc.rotation.y = Math.PI / 2; disc.position.set(scrX - screenTh / 2 - 0.13, 0, 0); scrGroup.add(disc);
        const disc2 = new THREE.Mesh(new THREE.CircleGeometry(rr, 40), discMat);
        disc2.rotation.y = Math.PI / 2; disc2.position.set(scrX + screenTh / 2 + 0.13, 0, 0); scrGroup.add(disc2);
      }
    } else {
      const tex = o.pattern2d ? patternTexture(o.pattern2d, o.nm) : screenTexture(o.intensity, o.nm, o.white);
      if (tex) {
        const stripeMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false });
        const stripes = new THREE.Mesh(new THREE.PlaneGeometry(screenHalfZ * 2, halfY * 2), stripeMat);
        stripes.rotation.y = -Math.PI / 2; stripes.position.set(scrX - screenTh / 2 - 0.18, 0, 0); scrGroup.add(stripes);
        const stripes2 = new THREE.Mesh(new THREE.PlaneGeometry(screenHalfZ * 2, halfY * 2), stripeMat);
        stripes2.rotation.y = Math.PI / 2; stripes2.position.set(scrX + screenTh / 2 + 0.18, 0, 0); scrGroup.add(stripes2);
      }
    }
    // stand + base
    const standMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.5 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 6.8, 14), standMat);
    post.position.set(scrX, -halfY - 3.4, 0); scrGroup.add(post);
    const base = new THREE.Mesh(new THREE.BoxGeometry(7, 0.9, 12), standMat);
    base.position.set(scrX, -halfY - 6.9, 0); scrGroup.add(base);
    root.add(scrGroup);

    // Static geometric rays: source -> real aperture centre(s) -> observation screen.
    // No translucent cone and no fake ray passing through an opaque part of the plate.
    const rayMat = new THREE.LineBasicMaterial({ color: lightColor, transparent: true, opacity: 0.23, depthWrite: false });
    const rayMatSoft = new THREE.LineBasicMaterial({ color: lightColor, transparent: true, opacity: 0.15, depthWrite: false });
    const srcP = new THREE.Vector3(-23.2, 1.5, 0);
    const gateZs: number[] = [];
    if (shapeKind === "slit") {
      const nRays = Math.max(1, o.n);
      const periodR = (plateZ * 2) / nRays;
      if (nRays === 1) {
        gateZs.push(0);
      } else {
        const stride = nRays > 7 ? Math.ceil(nRays / 7) : 1;
        for (let k = 0; k < nRays; k += stride) gateZs.push(-plateZ + (k + 0.5) * periodR);
        if (gateZs[gateZs.length - 1] !== -plateZ + (nRays - 0.5) * periodR) gateZs.push(-plateZ + (nRays - 0.5) * periodR);
      }
    } else {
      gateZs.push(0);
    }
    for (const gz of gateZs) {
      const gateP = new THREE.Vector3(-0.28, 0, gz);
      root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([srcP, gateP]), rayMatSoft));
      if (gateZs.length === 1) {
        for (const zt of [-screenHalfZ * 0.6, -screenHalfZ * 0.3, 0, screenHalfZ * 0.3, screenHalfZ * 0.6]) {
          root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([gateP, new THREE.Vector3(scrX - 0.35, 0, zt)]), rayMat));
        }
      } else {
        const zt = Math.max(-screenHalfZ * 0.82, Math.min(screenHalfZ * 0.82, (gz / plateZ) * screenHalfZ * 1.15));
        root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([gateP, new THREE.Vector3(scrX - 0.35, 0, zt)]), rayMat));
      }
    }

    // Component labels are true 3-D planes with the same vertical orientation as the screen.
    const scrLabel = textPlane("观察屏", "#334155", 5.2);
    scrLabel.position.set(scrX, halfY + 4.8, screenHalfZ - 4); root.add(scrLabel);
    const srcLabel = textPlane(isWhite ? "白光光源" : "光源");
    srcLabel.position.set(-27, 7.6, 0); root.add(srcLabel);
    const apText = shapeKind === "polygon" ? `正${Math.max(3, Math.min(12, Math.round(o.polygonSides ?? 6)))}边形孔` : shapeKind === "circle" ? (o.zones !== undefined ? "圆孔 · 半波带" : "圆孔") : o.n === 1 ? "单缝" : o.n === 2 ? "双缝" : "光栅";
    const apLabel = textPlane(apText);
    apLabel.position.set(0, -halfY - 4.9, 0); root.add(apLabel);
  });
  drawOrbitOverlay(ctx, W, H);
}


function thinFilmScreenTexture(o: ThinFilmThreeOpts): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = S; c.height = S;
  const g = c.getContext("2d")!;
  const img = g.createImageData(S, S);
  const lam = Math.max(200, o.wavelength_nm);
  const pairs = Math.max(1, Math.min(6, Math.round(o.pairs)));
  const optical = pairs * (Math.max(0, o.n_high * o.high_thickness_nm) + Math.max(0, o.n_low * o.low_thickness_nm));
  const theta = Math.max(0, Math.min(90, o.incidence_deg)) * Math.PI / 180;
  const nEff = Math.max(1.05, 0.5 * (o.n_high + o.n_low));
  const thetaT = Math.asin(Math.max(0.001, Math.min(0.98, Math.sin(theta) / nEff)));
  const ringN = Math.max(2.5, Math.min(18, 2.2 + 6.8 * optical / lam * (0.55 + 0.45 * Math.cos(thetaT))));
  const phase0 = (4 * Math.PI * optical / lam) * Math.cos(thetaT) * 0.35;
  const [cr, cg, cb] = spectralColor(lam);
  const refl = Math.max(0.02, Math.min(1, o.reflectance));
  const half = S / 2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (x + 0.5 - half) / half, dy = (y + 0.5 - half) / half;
    const r2 = dx * dx + dy * dy;
    const inside = r2 <= 1;
    const rr = Math.min(1, Math.sqrt(r2));
    const phase = phase0 + 2 * Math.PI * ringN * rr * rr;
    const env = Math.pow(Math.max(0, 0.5 + 0.5 * Math.cos(phase)), 1.15);
    const lum = inside ? (0.06 + env * (0.55 + 0.45 * refl)) : 0.02;
    const i = (y * S + x) * 4;
    img.data[i] = Math.min(255, 8 + cr * lum);
    img.data[i + 1] = Math.min(255, 12 + cg * lum);
    img.data[i + 2] = Math.min(255, 20 + cb * lum);
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // circular vignette edge so the pattern sits neatly on the screen face
  g.strokeStyle = "rgba(147,197,253,0.55)"; g.lineWidth = 2;
  g.beginPath(); g.arc(half, half, half - 1, 0, Math.PI * 2); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface ThinFilmThreeOpts {
  wavelength_nm: number;
  n_substrate: number;
  n_high: number;
  n_low: number;
  high_thickness_nm: number;
  low_thickness_nm: number;
  pairs: number;
  incidence_deg: number;
  reflectance: number;
  transmittance: number;
  frac: number;
}

/**
 * Genuine Three.js model of a multilayer dielectric coating on a glass substrate.
 * The optical axis runs left -> right: a family of parallel rays arrives from the
 * left, reflects on the coating front face, transmits through film + glass, then
 * passes a convex lens and converges on an observation screen on the right.
 */
export function renderThinFilmThree(
  ctx: CanvasRenderingContext2D, W: number, H: number, o: ThinFilmThreeOpts,
): void {
  ensureOrbit(ctx.canvas, W, H, "thin-film", -42.6, 24.7, 1.05);
  const orbit = getOrbit(ctx.canvas);
  const target: [number, number, number] = [10.5, -4.5, 0];
  const dir = new THREE.Vector3(...orbit.base).normalize();
  const dist = 112 / orbit.zoom;
  const camPos: [number, number, number] = [target[0] + dir.x * dist, target[1] + dir.y * dist, target[2] + dir.z * dist];
  const [cr, cg, cb] = spectralColor(o.wavelength_nm);
  const spectral = new THREE.Color(cr / 255, cg / 255, cb / 255);
  renderThree(ctx, { w: W, h: H, pos: camPos, target, fov: 30, interactive: false, offsetX: Math.round(W * 0.10) }, (scene, camera) => {
    updateOpticsLabelScale(camera, H, target);
    const pivot = new THREE.Group();
    pivot.rotation.y = orbit.yaw;
    pivot.rotation.x = orbit.pitch;
    scene.add(pivot);
    const root = new THREE.Group();
    pivot.add(root);

    // Optical table grid beneath the whole instrument.
    const grid = new THREE.GridHelper(86, 22, 0xb8c4d4, 0xdbe4ee);
    grid.position.set(3, -14.5, 0);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.38;
    root.add(grid);

    const pairs = Math.max(1, Math.min(6, Math.round(o.pairs)));
    const dh = Math.max(0, o.high_thickness_nm), dl = Math.max(0, o.low_thickness_nm);
    const visT = (d: number) => d <= 0 ? 0 : Math.max(0.24, Math.min(0.78, 0.12 + d * 0.0045));
    const layers: Array<{ t: number; color: number; edge: number; opacity: number }> = [];
    for (let k = 0; k < pairs; k++) {
      layers.push({ t: visT(dh), color: 0xfbbf24, edge: 0xb45309, opacity: 0.84 });
      layers.push({ t: visT(dl), color: 0x38bdf8, edge: 0x0369a1, opacity: 0.8 });
    }
    const stackT = layers.reduce((a, b) => a + b.t, 0);
    const subT = 4.6;
    const filmH = 22, filmD = 22;

    // Glass substrate: a thick glass slab immediately behind the multilayer coating.
    const subMat = new THREE.MeshPhysicalMaterial({
      color: 0x93d5ea, roughness: 0.12, metalness: 0.04, transparent: true, opacity: 0.42,
      clearcoat: 0.85, clearcoatRoughness: 0.15, side: THREE.DoubleSide, depthWrite: false,
    });
    const subGeo = new THREE.BoxGeometry(subT, filmH, filmD);
    const sub = new THREE.Mesh(subGeo, subMat);
    sub.position.set(subT / 2, 0, 0);
    root.add(sub);
    const subEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(subGeo),
      new THREE.LineBasicMaterial({ color: 0x3b82a6, transparent: true, opacity: 0.85 }),
    );
    subEdge.position.copy(sub.position);
    root.add(subEdge);

    // Alternating high/low index layers stacked along the optical x axis.
    let curX = -stackT;
    for (const ly of layers) {
      const geo = new THREE.BoxGeometry(ly.t, filmH - 0.4, filmD);
      const mat = new THREE.MeshPhysicalMaterial({
        color: ly.color, roughness: 0.25, metalness: 0.22, transparent: true, opacity: ly.opacity,
        clearcoat: 0.7, clearcoatRoughness: 0.16,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(curX + ly.t / 2, 0, 0);
      root.add(m);
      const e = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: ly.edge, transparent: true, opacity: 0.82 }),
      );
      e.position.copy(m.position);
      root.add(e);
      curX += ly.t;
    }

    // Spectral glow on the illuminated front face of the film stack.
    const refl = Math.max(0, Math.min(1, o.reflectance));
    const trans = Math.max(0, Math.min(1, o.transmittance));
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(filmD * 0.98, (filmH - 0.5) * 0.98),
      new THREE.MeshBasicMaterial({
        color: spectral, transparent: true, opacity: 0.10 + 0.36 * refl,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    glow.rotation.y = -Math.PI / 2;
    glow.position.set(-stackT - 0.03, 0, 0);
    root.add(glow);

    const beam = (a: THREE.Vector3, b: THREE.Vector3, color: THREE.Color, radius: number, opacity: number) => {
      const dirv = b.clone().sub(a);
      const len = Math.max(0.05, dirv.length());
      dirv.normalize();
      const mat = new THREE.MeshStandardMaterial({
        color, roughness: 0.28, metalness: 0.12, transparent: opacity < 0.995, opacity,
        emissive: color, emissiveIntensity: 0.5,
      });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, Math.max(0.02, len - radius * 3), 10), mat);
      body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirv);
      body.position.copy(a).add(b).multiplyScalar(0.5);
      root.add(body);
      const head = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.1, radius * 4.4, 12), mat);
      head.quaternion.copy(body.quaternion);
      head.position.copy(b).sub(dirv.clone().multiplyScalar(radius * 2.2));
      root.add(head);
    };

    // Parallel-beam geometry. The drawing compresses very steep angles slightly so
    // the whole lens + screen setup stays inside the canvas, while the readout and
    // spectrum still use the exact incidence angle.
    const theta = Math.max(0, Math.min(90, o.incidence_deg)) * Math.PI / 180;
    const thD = theta * 0.64;
    const dIn = new THREE.Vector3(Math.cos(thD), -Math.sin(thD), 0);
    const dOut = dIn.clone();
    const nS = Math.max(1.01, o.n_substrate || 1.52);
    const thT = Math.asin(Math.max(0.001, Math.min(0.98, Math.sin(thD) / nS)));
    const inSlope = Math.tan(thT);
    const hitY = 6.4;
    const frontX = -stackT - 0.04;
    const exitX = subT;
    const totalX = exitX - frontX;
    const exitY = hitY - inSlope * totalX;
    const zs = [-8, -4, 0, 4, 8];
    const L = 15;
    const lensC = new THREE.Vector3(exitX + dOut.x * 10.5, exitY + dOut.y * 10.5, 0);
    const screenC = new THREE.Vector3(lensC.x + dOut.x * 9.5, lensC.y + dOut.y * 9.5, 0);
    const blue = new THREE.Color(0x2563eb);
    const orange = new THREE.Color(0xf97316);
    const blueLight = new THREE.Color(0x60a5fa);

    const hitPts: THREE.Vector3[] = [];
    for (const z of zs) {
      const hit = new THREE.Vector3(frontX, hitY, z);
      hitPts.push(hit);
      const src = hit.clone().addScaledVector(dIn, -L);
      const reflEnd = hit.clone().add(new THREE.Vector3(-Math.cos(thD), -Math.sin(thD), 0).multiplyScalar(11.5));
      const exit = new THREE.Vector3(exitX, exitY, z);
      const lensP = exit.clone().addScaledVector(dOut, 10.5);
      // incident parallel ray + reflected ray
      beam(src, hit, spectral, 0.13, 0.92);
      beam(hit, reflEnd, orange, 0.10, 0.42 + 0.42 * Math.sqrt(refl));
      // inside the film + glass
      beam(hit, exit, blue, 0.075, 0.34 + 0.42 * Math.sqrt(trans));
      // exit -> lens -> focus on screen
      beam(exit, lensP, blue, 0.075, 0.38 + 0.42 * Math.sqrt(trans));
      beam(lensP, screenC.clone().add(new THREE.Vector3(0, 0, z * 0.02)), blueLight, 0.055, 0.30 + 0.40 * Math.sqrt(trans));
    }

    // Thin convex lens: translucent cyan disc with a bright rim.
    const lensGrp = new THREE.Group();
    lensGrp.position.copy(lensC);
    lensGrp.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dOut);
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.34,
      transmission: 0.55, side: THREE.DoubleSide, depthWrite: false,
    });
    const lensGeo = new THREE.SphereGeometry(8.8, 32, 20);
    lensGeo.scale(0.19, 1, 1);
    lensGrp.add(new THREE.Mesh(lensGeo, lensMat));
    const rimGeo = new THREE.TorusGeometry(8.8, 0.16, 10, 56);
    rimGeo.rotateY(Math.PI / 2);
    lensGrp.add(new THREE.Mesh(rimGeo, new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.8 })));
    root.add(lensGrp);

    // Observation screen on the right, perpendicular to the outgoing beam.
    const scrGrp = new THREE.Group();
    scrGrp.position.copy(screenC);
    scrGrp.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dOut);
    const scrGeo = new THREE.BoxGeometry(0.45, 24, 22);
    scrGrp.add(new THREE.Mesh(scrGeo, new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.18 })));
    scrGrp.add(new THREE.LineSegments(new THREE.EdgesGeometry(scrGeo), new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.85 })));
    // Equal-inclination interference rings projected onto the observation screen (front face).
    const fringeTex = thinFilmScreenTexture(o);
    const fringeMat = new THREE.MeshBasicMaterial({ map: fringeTex, side: THREE.DoubleSide, toneMapped: false, transparent: true, opacity: 0.98 });
    fringeMat.polygonOffset = true; fringeMat.polygonOffsetFactor = -2; fringeMat.polygonOffsetUnits = -2;
    const fringePlane = new THREE.Mesh(new THREE.PlaneGeometry(21.2, 21.2), fringeMat);
    fringePlane.rotation.y = Math.PI / 2;
    // BoxGeometry local x is its width (0.45); the pattern must sit on the front face, not float beside the lens.
    fringePlane.position.set(-scrGeo.parameters.width / 2 - 0.03, 0, 0);
    scrGrp.add(fringePlane);
    // small central transmitted highlight
    const spot = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 16, 12),
      new THREE.MeshBasicMaterial({ color: spectral, transparent: true, opacity: 0.85, toneMapped: false }),
    );
    spot.position.set(-0.3, 0, 0);
    scrGrp.add(spot);
    root.add(scrGrp);

    // Travelling pulse on the central incident ray.
    const u = ((o.frac % 1) + 1) % 1;
    const cPulse = hitPts[2].clone().addScaledVector(dIn, -L + u * L);
    const pulse = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 14, 10),
      new THREE.MeshStandardMaterial({ color: spectral, emissive: spectral, emissiveIntensity: 2.0, roughness: 0.2 }),
    );
    pulse.position.copy(cPulse);
    root.add(pulse);

    // Labels follow the apparatus in 3-D.
    const label = (text: string, pos: [number, number, number], color = "#334155", h = 2.7) => {
      const m = textPlane(text, color, h);
      m.position.set(pos[0], pos[1], pos[2]);
      root.add(m);
    };
    // Sleek instrument base under the optical bench (visual polish, real 3-D slab).
    const bench = new THREE.Mesh(new THREE.BoxGeometry(44, 0.5, 27),
      new THREE.MeshStandardMaterial({ color: 0xdbe4ee, transparent: true, opacity: 0.6, roughness: 0.45, metalness: 0.15 }));
    bench.position.set(10.5, -14.4, 0); root.add(bench);
    const benchRim = new THREE.Mesh(new THREE.BoxGeometry(44.6, 0.22, 27.6),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.55, roughness: 0.4, metalness: 0.3 }));
    benchRim.position.set(10.5, -14.72, 0); root.add(benchRim);
    const lastHit = hitPts[2];
    label("平行入射光", [lastHit.x - L * 0.7, hitY + L * Math.sin(thD) + 2.2, 0], "#0f172a", 2.8);
    label("反射光", [lastHit.x - 9.5, hitY - 11.5 * Math.sin(thD) - 2.8, 0], "#c2410c", 2.7);
    label("多层薄膜", [-stackT - 3.0, -filmH / 2 - 0.5, 0], "#0f172a", 2.5);
    label("玻璃基底", [subT * 1.2, -filmH / 2 - 2.4, 0], "#075985", 2.5);
    label("凸透镜", [lensC.x - 3.0, lensC.y + 11.0, 0], "#0369a1", 2.7);
    label("接收屏", [screenC.x - 2.5, screenC.y + 9.4, 0], "#1e3a8a", 2.7);
    label("透射光", [exitX + 1.2, exitY + 9.2, 0], "#1d4ed8", 2.7);
  });
  drawOrbitOverlay(ctx, W, H);
}

export interface WedgeThreeOpts {
  wavelength_nm: number;
  wedge_angle_arcsec: number;
  medium_n: number;
  wedge_length_mm: number;
  frac: number;
}

let wedgeTexCache: { key: string; tex: THREE.CanvasTexture } | null = null;

function wedgeFringeTexture(o: WedgeThreeOpts): THREE.CanvasTexture {
  const key = `${o.wavelength_nm.toFixed(2)}|${o.wedge_angle_arcsec.toFixed(2)}|${o.medium_n.toFixed(4)}|${o.wedge_length_mm.toFixed(2)}`;
  if (wedgeTexCache && wedgeTexCache.key === key) return wedgeTexCache.tex;
  const w = 1024, h = 64;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d")!;
  const lamMm = o.wavelength_nm * 1e-6;
  const alpha = o.wedge_angle_arcsec * Math.PI / (180 * 3600);
  const n = Math.max(1, o.medium_n);
  const L = Math.max(1, o.wedge_length_mm);
  const [r, gg, b] = spectralColor(o.wavelength_nm);
  for (let j = 0; j < w; j++) {
    const xMm = (j / (w - 1)) * L;
    const eMm = xMm * Math.tan(alpha);
    const s = Math.sin(2 * Math.PI * n * eMm / lamMm);
    const I = s * s;
    const lv = 0.10 + 0.90 * Math.pow(I, 0.72);
    const warm = 255;
    g.fillStyle = `rgb(${Math.round(r * lv + (1 - lv) * 12)},${Math.round(gg * lv + (1 - lv) * 18)},${Math.round(b * lv + (1 - lv) * 28)})`;
    g.fillRect(j, 0, 1, h);
  }
  // gentle frame-like glare at the near edge (does not alter fringe positions)
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "rgba(255,255,255,0.16)");
  grad.addColorStop(0.45, "rgba(255,255,255,0.0)");
  grad.addColorStop(1, "rgba(0,0,0,0.18)");
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.userData.shared = true;
  if (wedgeTexCache && wedgeTexCache.tex !== tex) wedgeTexCache.tex.dispose();
  wedgeTexCache = { key, tex };
  return tex;
}

/** Genuine Three.js model of an air/medium wedge interference experiment. */
export function renderWedgeThree(
  ctx: CanvasRenderingContext2D, W: number, H: number, o: WedgeThreeOpts,
): void {
  ensureOrbit(ctx.canvas, W, H, "wedge-interference", -48.2, 27.5, 0.95);
  const orbit = getOrbit(ctx.canvas);
  const target: [number, number, number] = [0, 3, 0];
  const dir = new THREE.Vector3(...orbit.base).normalize();
  const dist = 86 / orbit.zoom;
  const camPos: [number, number, number] = [target[0] + dir.x * dist, target[1] + dir.y * dist, target[2] + dir.z * dist];
  const [cr, cg, cb] = spectralColor(o.wavelength_nm);
  const spectral = new THREE.Color(cr / 255, cg / 255, cb / 255);
  const tex = wedgeFringeTexture(o);
  renderThree(ctx, { w: W, h: H, pos: camPos, target, fov: 30, interactive: false, offsetX: Math.round(W * 0.05) }, (scene, camera) => {
    updateOpticsLabelScale(camera, H, target);
    const root = new THREE.Group();
    root.rotation.y = orbit.yaw;
    root.rotation.x = orbit.pitch;
    root.position.set(5.2, 5.2, 0); // shift the whole wedge up-right ~10%
    scene.add(root);
    const L = 42, D = 20;
    const alpha = o.wedge_angle_arcsec * Math.PI / (180 * 3600);
    const tNorm = Math.max(0, Math.min(1, Math.log(Math.max(5, o.wedge_angle_arcsec) / 5) / Math.log(60)));
    const vis = (1.2 + 13.5 * tNorm) * Math.PI / 180;
    const gap = L * Math.tan(vis);

    // Bottom glass plate (upper face at y = 0).
    const botGeo = new THREE.BoxGeometry(L + 1.5, 2.4, D + 1.5);
    const bot = new THREE.Mesh(botGeo, new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.58,
      clearcoat: 0.8, clearcoatRoughness: 0.12, side: THREE.DoubleSide,
    }));
    bot.position.set(0, -1.2, 0);
    root.add(bot);
    root.add(new THREE.LineSegments(new THREE.EdgesGeometry(botGeo), new THREE.LineBasicMaterial({ color: 0x3b82a6, transparent: true, opacity: 0.85 })).translateX(0).translateY(-1.2));

    // Medium filling the wedge (tinted when n > 1).
    const n = Math.max(1, o.medium_n);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(L, 0); shape.lineTo(L, gap); shape.closePath();
    const wedgeGeo = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: false });
    const tint = new THREE.Color().setHSL(0.52, 0.55, 0.58);
    const medMat = new THREE.MeshPhysicalMaterial({
      color: n > 1.004 ? tint : new THREE.Color(0xe0f2fe),
      transparent: true, opacity: n > 1.004 ? 0.24 : 0.10, roughness: 0.15, metalness: 0.0,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const med = new THREE.Mesh(wedgeGeo, medMat);
    med.position.set(-L / 2, 0.06, -D / 2);
    root.add(med);

    // Interference fringes rendered directly on the wedge plane, visible through the top plate.
    const fringeMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide });
    const fringe = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.8, D - 1.2), fringeMat);
    fringe.rotation.x = -Math.PI / 2;
    fringe.position.set(0, 0.16, 0);
    root.add(fringe);
    const fringeEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(L - 0.8, D - 1.2)),
      new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.8 }),
    );
    fringeEdge.rotation.x = -Math.PI / 2;
    fringeEdge.position.set(0, 0.18, 0);
    root.add(fringeEdge);

    // Top glass plate hinged at the left edge (wedge apex).
    const topGrp = new THREE.Group();
    topGrp.position.set(-L / 2, 0.12, 0);
    topGrp.rotation.z = vis;
    const topGeo = new THREE.BoxGeometry(L, 1.5, D);
    const topMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.26,
      clearcoat: 0.9, clearcoatRoughness: 0.1, side: THREE.DoubleSide, depthWrite: false,
    });
    const top = new THREE.Mesh(topGeo, topMat);
    top.position.set(L / 2, 0.75, 0);
    topGrp.add(top);
    const topEdge = new THREE.LineSegments(new THREE.EdgesGeometry(topGeo), new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.85 }));
    topEdge.position.copy(top.position);
    topGrp.add(topEdge);
    // bright top surface rim
    const rim = new THREE.Mesh(new THREE.BoxGeometry(L, 0.12, D), new THREE.MeshBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0.55 }));
    rim.position.set(L / 2, 1.53, 0);
    topGrp.add(rim);
    root.add(topGrp);

    // Monochromatic parallel illumination from above.
    const xs = [-13, -4, 5, 14];
    for (const xw of xs) {
      const topY = 15.5;
      const hitY = 0.3 + ((xw + L / 2) * Math.tan(vis));
      const a = new THREE.Vector3(xw, topY, 0);
      const b = new THREE.Vector3(xw, hitY, 0);
      const dirv = b.clone().sub(a); const len = dirv.length(); dirv.normalize();
      const mat = new THREE.MeshStandardMaterial({ color: spectral, transparent: true, opacity: 0.32, emissive: spectral, emissiveIntensity: 0.4, depthWrite: false });
      const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, len - 1.0, 8), mat);
      ray.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirv);
      ray.position.copy(a).add(b).multiplyScalar(0.5);
      root.add(ray);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 10), mat);
      head.quaternion.copy(ray.quaternion);
      head.position.copy(b).sub(dirv.clone().multiplyScalar(0.9));
      root.add(head);
    }

    const label = (text: string, pos: [number, number, number], color = "#334155", h = 2.8) => {
      const m = textPlane(text, color, h * 2.4);
      m.position.set(pos[0], pos[1], pos[2]);
      root.add(m);
    };
    const dxMm = (o.wavelength_nm * 1e-6) / (2 * n * Math.sin(alpha));
    label(`条纹间距 Δx = ${dxMm.toFixed(2)} mm`, [2.0, 15.0, 0], "#7c2d12", 2.7);
    label("楔面等厚干涉条纹", [1.5, 4.0, 11.5], "#1e3a8a", 2.7);
    label("玻璃板", [17.5, 8.0, 0], "#334155", 2.6);
  });
  drawOrbitOverlay(ctx, W, H);
}

export interface NewtonThreeOpts {
  wavelength_nm: number;
  curvature_radius_mm: number;
  medium_n: number;
  aperture_radius_mm: number;
  max_order: number;
  frac: number;
}

let newtonRingCache: { key: string; tex: THREE.CanvasTexture } | null = null;

function newtonRingTexture(o: NewtonThreeOpts): THREE.CanvasTexture {
  const key = `${o.wavelength_nm.toFixed(2)}|${o.curvature_radius_mm.toFixed(2)}|${o.medium_n.toFixed(4)}|${o.aperture_radius_mm.toFixed(3)}`;
  if (newtonRingCache && newtonRingCache.key === key) return newtonRingCache.tex;
  const S = 640;
  const c = document.createElement("canvas");
  c.width = S; c.height = S;
  const g = c.getContext("2d")!;
  const img = g.createImageData(S, S);
  const lamMm = o.wavelength_nm * 1e-6;
  const n = Math.max(1, o.medium_n);
  const Rmm = Math.max(1, o.curvature_radius_mm);
  const Rap = Math.max(0.1, o.aperture_radius_mm);
  const [cr, cg, cb] = spectralColor(o.wavelength_nm);
  const half = S / 2;
  // Radial pre-filtered lookup table: average 7 sub-samples across each pixel's
  // radial bin so dense outer rings disappear smoothly instead of aliasing into moiré bullseyes.
  const lut = new Float32Array(half + 2);
  for (let k = 0; k <= half; k++) {
    let acc = 0;
    for (let q = -3; q <= 3; q++) {
      const rr = Math.max(0, Math.min(1, (k + q / 7) / half));
      const rMm = rr * Rap;
      const phase = Math.PI * n * rMm * rMm / Math.max(1e-15, lamMm * Rmm);
      acc += Math.pow(Math.sin(phase), 2);
    }
    lut[k] = acc / 7;
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x + 0.5 - half, dy = y + 0.5 - half;
    const rr = Math.hypot(dx, dy);
    const kf = Math.min(half, rr);
    const k0 = Math.floor(kf), k1 = Math.min(half, k0 + 1), f = kf - k0;
    const I = lut[k0] * (1 - f) + lut[k1] * f;
    const lv = rr <= half ? 0.07 + 0.93 * Math.pow(I, 0.72) : 0.03;
    const i = (y * S + x) * 4;
    img.data[i] = Math.min(255, 8 + cr * lv);
    img.data[i + 1] = Math.min(255, 12 + cg * lv);
    img.data[i + 2] = Math.min(255, 20 + cb * lv);
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = "rgba(147,197,253,0.7)"; g.lineWidth = 3;
  g.beginPath(); g.arc(half, half, half - 2, 0, Math.PI * 2); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (newtonRingCache && newtonRingCache.tex !== tex) newtonRingCache.tex.dispose();
  tex.userData.shared = true;
  newtonRingCache = { key, tex };
  return tex;
}

function drawNewtonPreview(ctx: CanvasRenderingContext2D, W: number, H: number, o: NewtonThreeOpts): void {
  const s = Math.max(320, W * 0.32);
  const x = W - 14 - s;
  const y = Math.max(8, H - 14 - 236 - 10 - s);
  const [cr, cg, cb] = spectralColor(o.wavelength_nm);
  ctx.save();
  ctx.shadowColor = "rgba(15,23,42,0.14)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  const r = 12;
  ctx.moveTo(x + r, y); ctx.lineTo(x + s - r, y); ctx.quadraticCurveTo(x + s, y, x + s, y + r);
  ctx.lineTo(x + s, y + s - r); ctx.quadraticCurveTo(x + s, y + s, x + s - r, y + s);
  ctx.lineTo(x + r, y + s); ctx.quadraticCurveTo(x, y + s, x, y + s - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = "#d8e1ea"; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = "#1e293b";
  ctx.font = `600 15px "PhysSim Song", "PhysSim Kai", serif`;
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillText("牛顿环动态条纹", x + 12, y + 18);
  const cx = x + s / 2, cy = y + s / 2 + 12;
  const R = s * 0.36 * 1.1;
  ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, Math.PI * 2); ctx.fillStyle = "#0b1324"; ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, Math.PI * 2); ctx.clip();
  const lam = o.wavelength_nm * 1e-6;
  const Rcurv = Math.max(150, o.curvature_radius_mm);
  const n = Math.max(1, o.medium_n);
  const aR = Math.max(0.5, o.aperture_radius_mm);
  const phaseFlow = 2 * Math.PI * (o.frac % 1);
  for (let rr = 0.4; rr <= R; rr += 0.75) {
    const rm = (rr / R) * aR;
    const phase = (Math.PI * n * rm * rm) / (lam * Rcurv);
    const I = Math.sin(phase - phaseFlow);
    const a = 0.04 + 0.92 * I * I;
    ctx.strokeStyle = `rgba(${cr},${cg},${cb},${a.toFixed(3)})`;
    ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, R + 3, 0, Math.PI * 2);
  ctx.strokeStyle = "#3b82a6"; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
}

/** Genuine Three.js Newton's-rings bench: plano-convex lens on a glass plate with
 *  the reflected fringe pattern painted directly on the device contact plane. */
export function renderNewtonThree(ctx: CanvasRenderingContext2D, W: number, H: number, o: NewtonThreeOpts): void {
  ensureOrbit(ctx.canvas, W, H, "newton-rings", -113.3, 26.3, 0.95);
  const orbit = getOrbit(ctx.canvas);
  const target: [number, number, number] = [0, 2.5, 0];
  const dir = new THREE.Vector3(...orbit.base).normalize();
  const dist = 112 / orbit.zoom;
  const camPos: [number, number, number] = [target[0] + dir.x * dist, target[1] + dir.y * dist, target[2] + dir.z * dist];
  const [cr, cg, cb] = spectralColor(o.wavelength_nm);
  const spectral = new THREE.Color(cr / 255, cg / 255, cb / 255);
  const tex = newtonRingTexture(o);
  renderThree(ctx, { w: W, h: H, pos: camPos, target, fov: 30, interactive: false, offsetX: Math.round(W * 0.14) }, (scene, camera) => {
    updateOpticsLabelScale(camera, H, target);
    const root = new THREE.Group();
    root.rotation.y = orbit.yaw;
    root.rotation.x = orbit.pitch;
    root.position.set(-5.4, 8.0, 0); // shift the Newton bench up ~15% and left ~10%
    scene.add(root);
    const plateR = 24;
    const plateT = 2.6;
    const plateTop = 0;
    const lensR = 16.5;
    // Smaller curvature radius => visibly steeper (taller) plano-convex lens; larger R => flatter.
    const lensH = Math.max(4.2, Math.min(17.5, 10.5 * (1000 / Math.max(150, o.curvature_radius_mm))));
    const n = Math.max(1, o.medium_n);

    // optical table
    const grid = new THREE.GridHelper(86, 20, 0xb8c4d4, 0xdbe4ee);
    grid.position.set(0, -plateT - 2.2, 0);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.4;
    root.add(grid);

    // flat glass plate (upper face at y=0)
    const plateGeo = new THREE.CylinderGeometry(plateR, plateR, plateT, 72);
    const plate = new THREE.Mesh(plateGeo, new THREE.MeshPhysicalMaterial({
      color: 0x93d5ea, roughness: 0.12, metalness: 0.04, transparent: true, opacity: 0.5,
      clearcoat: 0.85, clearcoatRoughness: 0.14, side: THREE.DoubleSide, depthWrite: false,
    }));
    plate.position.set(0, plateTop - plateT / 2, 0);
    root.add(plate);
    const plateEdge = new THREE.Mesh(
      new THREE.TorusGeometry(plateR, 0.18, 10, 80),
      new THREE.MeshBasicMaterial({ color: 0x3b82a6, transparent: true, opacity: 0.85 }),
    );
    plateEdge.rotation.x = Math.PI / 2; plateEdge.position.set(0, plateTop, 0); root.add(plateEdge);

    // medium film inserted in the gap (visible tint when n > 1)
    if (n > 1.004) {
      const film = new THREE.Mesh(
        new THREE.CylinderGeometry(lensR * 0.99, lensR * 0.99, 0.34, 64),
        new THREE.MeshPhysicalMaterial({
          color: new THREE.Color().setHSL(0.52, 0.6, 0.6), transparent: true, opacity: 0.28,
          roughness: 0.15, metalness: 0.0, side: THREE.DoubleSide, depthWrite: false,
        }),
      );
      film.position.set(0, 0.18, 0); root.add(film);
    }

    // reflected Newton-ring pattern painted directly on the contact plane
    const ringPlane = new THREE.Mesh(
      new THREE.CircleGeometry(lensR * 0.985, 96),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide, transparent: true, opacity: 0.98 }),
    );
    ringPlane.rotation.x = -Math.PI / 2;
    ringPlane.position.set(0, 0.38, 0);
    root.add(ringPlane);
    const ringRim = new THREE.Mesh(
      new THREE.TorusGeometry(lensR * 0.985, 0.12, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.75 }),
    );
    ringRim.rotation.x = Math.PI / 2; ringRim.position.set(0, 0.4, 0); root.add(ringRim);

    // plano-convex lens: lower hemisphere resting on the plate (convex side down, flat face up)
    const lensGeo = new THREE.SphereGeometry(lensR, 56, 28, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    lensGeo.scale(1, lensH / lensR, 1);
    const lens = new THREE.Mesh(lensGeo, new THREE.MeshPhysicalMaterial({
      color: 0xcfe8fb, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.3,
      clearcoat: 0.9, clearcoatRoughness: 0.08, side: THREE.DoubleSide, depthWrite: false,
    }));
    lens.position.set(0, lensH + 0.42, 0);
    root.add(lens);
    const lensRim = new THREE.Mesh(
      new THREE.TorusGeometry(lensR, 0.2, 12, 80),
      new THREE.MeshBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.8 }),
    );
    lensRim.rotation.x = Math.PI / 2; lensRim.position.set(0, lensH + 0.42, 0); root.add(lensRim);
    // upper flat face
    const flatTop = new THREE.Mesh(
      new THREE.CircleGeometry(lensR, 72),
      new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.24, roughness: 0.05, metalness: 0, side: THREE.DoubleSide, depthWrite: false }),
    );
    flatTop.rotation.x = -Math.PI / 2; flatTop.position.set(0, lensH + 0.45, 0); root.add(flatTop);

    // downward illumination: many thin curved arrow pulses falling one after another
    const pulseMat = new THREE.LineBasicMaterial({ color: spectral, transparent: true, opacity: 0.9 });
    const headMat = new THREE.MeshBasicMaterial({ color: spectral, transparent: true, opacity: 0.95 });
    const spots: Array<[number, number]> = [];
    for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz++) spots.push([gx * 8.2, gz * 8.2]);
    spots.push([-11.2, -10.6], [11.2, -10.6], [-11.2, 10.6], [11.2, 10.6]);
    const yTop = lensH + 13.0, yBot = lensH + 1.2;
    root.updateMatrixWorld(true);
    const down = new THREE.Vector3(0, -1, 0);
    for (let p = 0; p < spots.length; p++) {
      const [xw, zw] = spots[p];
      const topW = root.localToWorld(new THREE.Vector3(xw, yTop, zw));
      const botW = root.localToWorld(new THREE.Vector3(xw, yBot, zw));
      const drop = Math.max(1, topW.y - botW.y);
      const u = ((o.frac * 1.3 + p / spots.length) % 1 + 1) % 1;
      const yh = topW.y - u * drop;
      const segLen = Math.min(4.2, drop * 0.26);
      const y0 = Math.min(topW.y, yh + segLen);
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(topW.x, y0, topW.z), new THREE.Vector3(topW.x, yh, topW.z)]),
        pulseMat,
      );
      scene.add(line);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.46, 8), headMat);
      head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), down);
      head.position.set(topW.x, yh, topW.z);
      scene.add(head);
    }

    const label = (text: string, pos: [number, number, number], color = "#334155", h = 2.6) => {
      const m = textPlane(text, color, h * 3);
      m.position.set(pos[0], pos[1], pos[2]);
      root.add(m);
    };
    label("牛顿环装置", [-1.0, lensH + 10.2, 0], "#0f172a", 3.0);
    label("平凸透镜", [0, lensH + 2.2, lensR + 4.2], "#1e3a8a", 2.5);
    label("平板玻璃", [0, -plateT - 3.2, plateR - 3.5], "#075985", 2.5);
    label(`介质 n = ${n.toFixed(2)}`, [0, 1.1, -lensR - 4.5], "#7c2d12", 2.5);
  });
  drawNewtonPreview(ctx, W, H, o);
  drawOrbitOverlay(ctx, W, H);
}
