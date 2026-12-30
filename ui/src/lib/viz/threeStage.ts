import * as THREE from "three";
import { uiPixelRatio } from "./theme";

export interface ThreeView {
  w: number; h: number; x?: number; y?: number;
  pos: [number, number, number];
  target?: [number, number, number];
  fov?: number;
  bg?: boolean;
  /** Screen-space framing shift in CSS pixels (positive shifts the scene left/up). */
  offsetX?: number;
  offsetY?: number;
  /** Enable built-in per-canvas drag-rotate / wheel-zoom / reset controls (default true). */
  interactive?: boolean;
  /** Per-experiment orbit key: switching experiments resets yaw/pitch/zoom instead of sharing them. */
  orbitKey?: string;
  defaultZoom?: number;
}

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let lastW = 0, lastH = 0;
let failed = false;
let hemiLight: THREE.HemisphereLight | null = null;
let keyLight: THREE.DirectionalLight | null = null;
let fillLight: THREE.DirectionalLight | null = null;

function disposeMaterial(mat: THREE.Material & Record<string, unknown>) {
  for (const k of ["map", "alphaMap", "emissiveMap", "normalMap", "bumpMap", "roughnessMap", "metalnessMap"]) {
    const tex = mat[k] as THREE.Texture | null | undefined;
    if (tex && typeof tex.dispose === "function" && !tex.userData?.shared) tex.dispose();
  }
  mat.dispose();
}

/** Release GPU buffers/textures of the previous frame; otherwise a running
 * animation leaks every frame's geometries and grows WebGL memory without bound. */
function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    const anyObj = o as unknown as { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
    if (anyObj.geometry) anyObj.geometry.dispose();
    const mat = anyObj.material;
    if (mat) {
      if (Array.isArray(mat)) for (const m of mat) disposeMaterial(m as THREE.Material & Record<string, unknown>);
      else disposeMaterial(mat as THREE.Material & Record<string, unknown>);
    }
  });
}

interface StageOrbit { yaw: number; pitch: number; zoom: number; defZoom: number; key: string; baseDir: [number, number, number]; dragging: boolean; lastX: number; lastY: number; id: number; w: number; h: number; }
const stageOrbits = new WeakMap<HTMLCanvasElement, StageOrbit>();
const ORBIT_ZOOM_DEFAULT = 1;
function getStageOrbit(canvas: HTMLCanvasElement): StageOrbit {
  let st = stageOrbits.get(canvas);
  if (!st) { st = { yaw: 0, pitch: 0, zoom: ORBIT_ZOOM_DEFAULT, defZoom: ORBIT_ZOOM_DEFAULT, key: "", baseDir: [0, 0, 1], dragging: false, lastX: 0, lastY: 0, id: -1, w: 0, h: 0 }; stageOrbits.set(canvas, st); }
  return st;
}
function stageResetRect(h: number) { return { x: 12, y: h - 42, w: 86, h: 26 }; }
function ensureStageOrbit(canvas: HTMLCanvasElement, w: number, h: number, key = "default", defZoom = ORBIT_ZOOM_DEFAULT): StageOrbit {
  const st = getStageOrbit(canvas);
  if (st.key !== key) {
    st.key = key; st.yaw = 0; st.pitch = 0; st.defZoom = defZoom; st.zoom = defZoom; st.dragging = false; st.id = -1;
  }
  st.w = w; st.h = h;
  if ((canvas as any).__stageOrbitAttached) return st;
  (canvas as any).__stageOrbitAttached = true;
  canvas.style.cursor = "grab";
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown", (e) => {
    const s2 = getStageOrbit(canvas);
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * s2.w;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * s2.h;
    const b = stageResetRect(s2.h);
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      s2.yaw = 0; s2.pitch = 0; s2.zoom = s2.defZoom || ORBIT_ZOOM_DEFAULT;
      e.preventDefault();
      return;
    }
    s2.dragging = true; s2.id = e.pointerId;
    s2.lastX = e.clientX; s2.lastY = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    canvas.style.cursor = "grabbing";
  });
  canvas.addEventListener("pointermove", (e) => {
    const s2 = getStageOrbit(canvas);
    if (!s2.dragging || e.pointerId !== s2.id) return;
    const dx = e.clientX - s2.lastX, dy = e.clientY - s2.lastY;
    s2.lastX = e.clientX; s2.lastY = e.clientY;
    s2.yaw += dx * 0.008;
    s2.pitch = Math.max(-1.0, Math.min(1.0, s2.pitch + dy * 0.005));
  });
  const end = (e: PointerEvent) => {
    const s2 = getStageOrbit(canvas);
    if (e.pointerId !== s2.id) return;
    s2.dragging = false; s2.id = -1;
    canvas.style.cursor = "grab";
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const s2 = getStageOrbit(canvas);
    s2.zoom = Math.max(0.5, Math.min(3.6, s2.zoom * Math.exp(-e.deltaY * 0.0012)));
  }, { passive: false });
  return st;
}
function drawStageOrbitOverlay(ctx: CanvasRenderingContext2D, W: number, H: number, st: StageOrbit) {
  void W;
  const b = stageResetRect(H);
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.strokeStyle = "rgba(148,163,184,0.65)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#334155";
  ctx.font = '13px "PhysSim Song", "PhysSim Kai", serif';
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("重置视角", b.x + b.w / 2, b.y + b.h / 2 + 0.5);
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.shadowColor = "rgba(255,255,255,0.95)"; ctx.shadowBlur = 4;
  // Absolute camera azimuth / elevation after applying the current drag orbit.
  const base = new THREE.Vector3(...st.baseDir);
  const right = new THREE.Vector3().crossVectors(base, new THREE.Vector3(0, 1, 0));
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const cur = base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), st.yaw).applyAxisAngle(right, st.pitch);
  const az = Math.atan2(cur.x, cur.z) * 180 / Math.PI;
  const el = Math.asin(Math.max(-1, Math.min(1, cur.y / Math.max(1e-9, cur.length())))) * 180 / Math.PI;
  const tx = b.x + b.w + 10;
  ctx.fillStyle = "#334155";
  ctx.font = '12px "PhysSim Song", "PhysSim Kai", serif';
  ctx.fillText(`方位角 ${az.toFixed(1)}° · 俯仰角 ${el.toFixed(1)}°`, tx, b.y + 10);
  ctx.fillStyle = "rgba(71,85,105,0.82)";
  ctx.fillText(`拖动旋转 · 滚轮缩放 · 缩放 ${Math.round(st.zoom * 100)}%`, tx, b.y + 25);
  ctx.restore();
}

function init() {
  if (renderer) return true;
  if (failed) return false;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(uiPixelRatio(2));
    renderer.setClearColor(0xffffff, 0);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(34, 1, 0.1, 500);
    hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.5);
    keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
    keyLight.position.set(30, 55, -40);
    fillLight = new THREE.DirectionalLight(0xbfd7ff, 0.9);
    fillLight.position.set(-40, 20, 50);
  } catch {
    failed = true;
    renderer = null;
  }
  return !!renderer;
}

/** Render a genuine WebGL/Three.js scene into a 2D canvas rectangle. */
export function renderThree(
  ctx: CanvasRenderingContext2D,
  view: ThreeView,
  build: (scene: THREE.Scene, camera: THREE.PerspectiveCamera) => void,
): boolean {
  if (!init() || !renderer || !scene || !camera) return false;
  const w = Math.max(2, Math.round(view.w)), h = Math.max(2, Math.round(view.h));
  try {
    if (w !== lastW || h !== lastH) {
      const pr = uiPixelRatio(2);
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      lastW = w; lastH = h;
    }
    // Dispose and clear previous frame, then re-attach the shared lights.
    for (const child of [...scene.children]) {
      scene.remove(child);
      disposeObject(child);
    }
    if (hemiLight) scene.add(hemiLight);
    if (keyLight) scene.add(keyLight);
    if (fillLight) scene.add(fillLight);
    camera.aspect = w / h;
    camera.fov = view.fov ?? 34;
    const tgt = view.target ?? [0, 0, 0];
    let st: StageOrbit | null = null;
    if (view.interactive !== false && ctx.canvas) {
      st = ensureStageOrbit(ctx.canvas, w, h, view.orbitKey ?? "default", view.defaultZoom ?? ORBIT_ZOOM_DEFAULT);
      const off = new THREE.Vector3(view.pos[0] - tgt[0], view.pos[1] - tgt[1], view.pos[2] - tgt[2]);
      const initial = off.clone();
      const bn = off.clone().normalize();
      st.baseDir = [bn.x, bn.y, bn.z];
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), st.yaw);
      const right = new THREE.Vector3().crossVectors(initial, new THREE.Vector3(0, 1, 0)).normalize();
      if (right.lengthSq() > 1e-6) off.applyAxisAngle(right, st.pitch);
      off.multiplyScalar(1 / st.zoom);
      camera.position.set(tgt[0] + off.x, tgt[1] + off.y, tgt[2] + off.z);
    } else {
      camera.position.set(...view.pos);
    }
    camera.lookAt(tgt[0], tgt[1], tgt[2]);
    if (view.offsetX || view.offsetY) camera.setViewOffset(w, h, view.offsetX ?? 0, view.offsetY ?? 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    if (view.bg) { renderer.setClearColor(0xffffff, 1); } else { renderer.setClearColor(0xffffff, 0); }
    build(scene, camera);
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, view.x ?? 0, view.y ?? 0, w, h);
    if (st) drawStageOrbitOverlay(ctx, w, h, st);
    return true;
  } catch {
    return false;
  }
}

export function projectTo2D(camera: THREE.PerspectiveCamera, rect: { x: number; y: number; w: number; h: number }, p: [number, number, number]): [number, number] {
  const v = new THREE.Vector3(p[0], p[1], p[2]).project(camera);
  return [rect.x + (v.x * 0.5 + 0.5) * rect.w, rect.y + (-v.y * 0.5 + 0.5) * rect.h];
}

export function tubeLine(pts: Array<[number, number, number]>, color: THREE.ColorRepresentation, radius = 0.12, opacity = 1): THREE.Mesh | null {
  if (pts.length < 2) return null;
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const geo = new THREE.TubeGeometry(curve, Math.min(240, Math.max(8, pts.length * 2)), radius, 6, false);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, transparent: opacity < 1, opacity });
  return new THREE.Mesh(geo, mat);
}

export function vecArrow(scene: THREE.Scene, from: [number, number, number], to: [number, number, number], color: THREE.ColorRepresentation, thick = 0.12) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const len = a.distanceTo(b);
  if (len < 1e-6) return;
  const dir = b.clone().sub(a).normalize();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(thick, thick, Math.max(0.01, len - thick * 4), 8), new THREE.MeshStandardMaterial({ color }));
  body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  body.position.copy(a).add(b).multiplyScalar(0.5);
  scene.add(body);
  const head = new THREE.Mesh(new THREE.ConeGeometry(thick * 2.4, thick * 4.5, 10), new THREE.MeshStandardMaterial({ color }));
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  head.position.copy(b).sub(dir.clone().multiplyScalar(thick * 2.2));
  scene.add(head);
}

export function mesh(scene: THREE.Scene, geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, opts: { opacity?: number; wire?: boolean; emissive?: THREE.ColorRepresentation; metalness?: number; roughness?: number } = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: opts.roughness ?? 0.5, metalness: opts.metalness ?? 0.15,
    transparent: opts.opacity !== undefined || opts.wire === true,
    opacity: opts.opacity ?? 1,
    wireframe: opts.wire === true,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissive ? 0.35 : 0,
    side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(geo, mat);
  scene.add(m);
  return m;
}

export function label3(ctx: CanvasRenderingContext2D, camera: THREE.PerspectiveCamera, rect: { x: number; y: number; w: number; h: number }, p: [number, number, number], text: string, color = "#475569", size = 13) {
  const q = projectTo2D(camera, rect, p);
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `${size}px "PhysSim Song", "PhysSim Kai", serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, q[0], q[1]);
  ctx.restore();
}


/** A 3-D text plane fixed in the scene (same behaviour as the optics bench labels):
 *  it rotates and scales with the apparatus when the user orbits the camera. */
export function textPlane3D(text: string, color = "#475569", worldH = 0.62, yaw = Math.PI): THREE.Mesh {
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
  g.lineWidth = 12;
  g.strokeStyle = "rgba(255,255,255,0.94)";
  g.strokeText(text, c.width / 2, c.height / 2 + 2);
  g.fillStyle = color;
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, depthTest: false, toneMapped: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(worldH * (c.width / c.height), worldH), mat);
  m.rotation.y = yaw;
  return m;
}
