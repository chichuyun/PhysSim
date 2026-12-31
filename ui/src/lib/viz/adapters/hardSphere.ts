import type { HardSphereResult } from "../../models/types";
import { indexAt, type ViewAdapter } from "../stage";
import { drawStageMath } from "../mathText";
import { buildMaxwellRelaxation, type MaxwellRelaxation } from "../maxwellRelax";
import * as THREE from "three";
import { uiPixelRatio } from "../theme";

const cache = new WeakMap<object, MaxwellRelaxation>();
function relax(res: HardSphereResult): MaxwellRelaxation {
  let r = cache.get(res);
  if (!r) {
    r = buildMaxwellRelaxation(res.temperature_k, res.particles, res.packing_fraction);
    cache.set(res, r);
  }
  return r;
}

type DistKind = "fd" | "be" | "mb";
const DIST_NAME: Record<DistKind, string> = { fd: "FD", be: "BE", mb: "MB" };

/** Speed PDF on the shared velocity bins: MB is classical; FD/BE use
 *  illustrative fugacity values so the quantum-statistics shape is visible. */
function theoryPdf(r: MaxwellRelaxation, kind: DistKind): number[] {
  if (kind === "mb") return r.theory;
  const eta = kind === "fd" ? 1.6 : -0.35;
  const dv = r.bins[1] - r.bins[0];
  const raw = r.bins.map((v) => {
    const x = v / r.sigma;
    const arg = Math.min(60, x * x * 0.5 - eta);
    if (kind === "fd") return (x * x) / (Math.exp(arg) + 1);
    const den = Math.exp(arg) - 1;
    return den > 1e-9 ? (x * x) / den : 0;
  });
  const area = raw.reduce((a, b) => a + b, 0) * Math.max(1e-12, dv);
  return raw.map((v) => v / Math.max(1e-30, area));
}

// Inverse spectrum: low → deep red, middle → yellow/green/cyan, high → violet.
const SPECTRUM_STOPS: Array<[number, [number, number, number]]> = [
  [0.0, [202, 38, 53]],
  [0.2, [239, 112, 56]],
  [0.4, [249, 214, 110]],
  [0.56, [111, 196, 130]],
  [0.72, [55, 158, 207]],
  [0.86, [84, 85, 176]],
  [1.0, [94, 42, 145]],
];
function spectrumRgb(t: number): [number, number, number] {
  const q = Math.max(0, Math.min(1, t));
  let i = 0;
  while (i < SPECTRUM_STOPS.length - 2 && q > SPECTRUM_STOPS[i + 1][0]) i++;
  const [t0, c0] = SPECTRUM_STOPS[i];
  const [t1, c1] = SPECTRUM_STOPS[i + 1];
  const u = Math.min(1, Math.max(0, (q - t0) / Math.max(1e-9, t1 - t0)));
  return [
    Math.round(c0[0] + (c1[0] - c0[0]) * u),
    Math.round(c0[1] + (c1[1] - c0[1]) * u),
    Math.round(c0[2] + (c1[2] - c0[2]) * u),
  ];
}
function spectrumColor(t: number, alpha = 1): string {
  const [r, g, b] = spectrumRgb(t);
  return `rgba(${r},${g},${b},${alpha})`;
}

let glRenderer: THREE.WebGLRenderer | null = null;
let glScene: THREE.Scene | null = null;
let glFieldScene: THREE.Scene | null = null;
let glCamera: THREE.PerspectiveCamera | null = null;
let glMesh: THREE.InstancedMesh | null = null;
let glBox: THREE.LineSegments | null = null;
let glDensity: THREE.Points | null = null;
let glArrows: THREE.InstancedMesh | null = null;
let glN = -1;
let glW = 0;
let glH = 0;
let glFailed = false;
const glDummy = new THREE.Object3D();
const glColor = new THREE.Color();
const GL_DIR = new THREE.Vector3(0.586, 0.45, 0.668).normalize();
const FIELD_DG = 17;
const FIELD_GV = 5;
const glUp = new THREE.Vector3(0, 1, 0);
const glDir = new THREE.Vector3();
const glQuat = new THREE.Quaternion();

const SPEED_STOPS: Array<[number, [number, number, number]]> = [
  [0.0, [37, 99, 235]],
  [0.35, [6, 182, 212]],
  [0.65, [34, 197, 94]],
  [0.85, [250, 204, 21]],
  [1.0, [220, 38, 38]],
];
function speedRgbNorm(t: number): [number, number, number] {
  const q = Math.max(0, Math.min(1, t));
  let i = 0;
  while (i < SPEED_STOPS.length - 2 && q > SPEED_STOPS[i + 1][0]) i++;
  const [t0, c0] = SPEED_STOPS[i], [t1, c1] = SPEED_STOPS[i + 1];
  const u = Math.min(1, Math.max(0, (q - t0) / Math.max(1e-9, t1 - t0)));
  return [
    Math.round(c0[0] + (c1[0] - c0[0]) * u),
    Math.round(c0[1] + (c1[1] - c0[1]) * u),
    Math.round(c0[2] + (c1[2] - c0[2]) * u),
  ];
}
function speedColor(sp: number, v0: number, alpha = 1): string {
  const [r, g, b] = speedRgbNorm(sp / Math.max(1e-9, 2.0 * v0));
  return `rgba(${r},${g},${b},${alpha})`;
}
function hslForSpeed(sp: number, v0: number): THREE.Color {
  const [r, g, b] = speedRgbNorm(sp / Math.max(1e-9, 2.0 * v0));
  glColor.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  return glColor;
}

interface Rect { x: number; y: number; w: number; h: number }

function mergeNonIndexed(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], norm: number[] = [];
  for (const part of parts) {
    const g = part.index ? part.toNonIndexed() : part;
    const p = g.getAttribute("position").array as ArrayLike<number>;
    const n = g.getAttribute("normal").array as ArrayLike<number>;
    for (let i = 0; i < p.length; i++) pos.push(p[i]);
    for (let i = 0; i < n.length; i++) norm.push(n[i]);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  return out;
}

function createBox(scene: THREE.Scene): THREE.LineSegments {
  const edge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
    new THREE.LineBasicMaterial({ color: 0x7c93ad, transparent: true, opacity: 0.72 }),
  );
  scene.add(edge);
  const face = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.BackSide }),
  );
  scene.add(face);
  return edge;
}

function ensureGl(T: { paper: string }) {
  if (glRenderer) return;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(uiPixelRatio(2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  glRenderer = renderer;
  glScene = new THREE.Scene();
  glFieldScene = new THREE.Scene();
  glCamera = new THREE.PerspectiveCamera(36, 1, 0.05, 30);
  glScene.add(new THREE.HemisphereLight(0xffffff, 0xcdd8e6, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 2.7);
  key.position.set(2.8, 4.0, 4.6);
  glScene.add(key);
  const fill = new THREE.DirectionalLight(0xb9dcff, 1.15);
  fill.position.set(-3.2, -1.6, 2.2);
  glScene.add(fill);
  const rim = new THREE.DirectionalLight(0xfff0d8, 0.9);
  rim.position.set(-1.0, 2.5, -3.5);
  glScene.add(rim);
  glBox = createBox(glScene);
  createBox(glFieldScene);

  // Density field: a true 3-D lattice of soft volumetric colour splats.
  const count = FIELD_DG * FIELD_DG * FIELD_DG;
  const dgeo = new THREE.BufferGeometry();
  dgeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  dgeo.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(count * 4), 4));
  dgeo.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(count), 1));
  const dmat = new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 600 } },
    vertexShader: `
      attribute vec4 aColor;
      attribute float aSize;
      varying vec4 vColor;
      uniform float uPx;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uPx / max(0.2, -mv.z), 1.0, 72.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      precision mediump float;
      varying vec4 vColor;
      void main() {
        vec2 p = gl_PointCoord - vec2(0.5);
        float r = length(p);
        if (r > 0.5) discard;
        float a = smoothstep(0.5, 0.05, r);
        gl_FragColor = vec4(vColor.rgb, vColor.a * a);
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });
  glDensity = new THREE.Points(dgeo, dmat);
  glDensity.frustumCulled = false;
  glDensity.renderOrder = 1;
  glFieldScene.add(glDensity);

  glArrows = null;
}

function poseCamera(rect: Rect) {
  if (!glRenderer || !glCamera) return;
  const aspect = Math.max(0.6, rect.w / Math.max(1, rect.h));
  const fitH = 1.16 / Math.tan((36 * Math.PI / 180) / 2);
  const fitW = fitH / aspect;
  // Enlarge both cubes by 20% visually while keeping the same camera direction.
  const dist = Math.max(3.15, fitH, fitW) / 1.2;
  glCamera.position.copy(GL_DIR).multiplyScalar(dist);
  glCamera.lookAt(0, 0, 0);
  glCamera.aspect = aspect;
  glCamera.updateProjectionMatrix();
}

function fitRenderer(rect: Rect) {
  if (!glRenderer) return;
  const pr = uiPixelRatio(2);
  const w = Math.max(1, Math.round(rect.w)), h = Math.max(1, Math.round(rect.h));
  if (glW !== w || glH !== h || glRenderer.getPixelRatio() !== pr) {
    glW = w; glH = h;
    glRenderer.setPixelRatio(pr);
    glRenderer.setSize(w, h, false);
  }
}

function drawThreeD(ctx: CanvasRenderingContext2D, rect: Rect, r: MaxwellRelaxation, idx: number, T: { paper: string }): boolean {
  if (glFailed) return false;
  try {
    ensureGl(T);
    if (!glRenderer || !glScene || !glCamera) return false;
    glScene.background = new THREE.Color(T.paper);
    fitRenderer(rect);
    poseCamera(rect);
    if (glN !== r.N || !glMesh) {
      if (glMesh) {
        glScene.remove(glMesh);
        glMesh.geometry.dispose();
        (glMesh.material as THREE.Material).dispose();
      }
      const geo = new THREE.SphereGeometry(1, 26, 18);
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.08 });
      glMesh = new THREE.InstancedMesh(geo, mat, r.N);
      glMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      glMesh.frustumCulled = false;
      glScene.add(glMesh);
      glN = r.N;
    }
    const mesh = glMesh;
    const base = idx * r.N * 3;
    for (let i = 0; i < r.N; i++) {
      const px = r.frames[base + i * 3] - 0.5;
      const py = r.frames[base + i * 3 + 1] - 0.5;
      const pz = r.frames[base + i * 3 + 2] - 0.5;
      glDummy.position.set(px, py, pz);
      glDummy.scale.setScalar(r.radius_norm);
      glDummy.updateMatrix();
      mesh.setMatrixAt(i, glDummy.matrix);
      mesh.setColorAt(i, hslForSpeed(r.speed_frames[idx * r.N + i], r.v0));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    glRenderer.render(glScene, glCamera);
    ctx.drawImage(glRenderer.domElement, rect.x, rect.y, rect.w, rect.h);
    return true;
  } catch {
    glFailed = true;
    return false;
  }
}

function smooth3(src: Float32Array, G: number): Float32Array {
  const w0 = 0.18, w1 = 0.64, w2 = 0.18;
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  const at = (x: number, y: number, z: number) => src[(z * G + y) * G + x];
  for (let z = 0; z < G; z++) for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const xm = Math.max(0, x - 1), xp = Math.min(G - 1, x + 1);
    tmp[(z * G + y) * G + x] = w0 * at(xm, y, z) + w1 * at(x, y, z) + w2 * at(xp, y, z);
  }
  const bt = (x: number, y: number, z: number) => tmp[(z * G + y) * G + x];
  for (let z = 0; z < G; z++) for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const ym = Math.max(0, y - 1), yp = Math.min(G - 1, y + 1);
    out[(z * G + y) * G + x] = w0 * bt(x, ym, z) + w1 * bt(x, y, z) + w2 * bt(x, yp, z);
  }
  const ct = (x: number, y: number, z: number) => out[(z * G + y) * G + x];
  for (let z = 0; z < G; z++) for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const zm = Math.max(0, z - 1), zp = Math.min(G - 1, z + 1);
    tmp[(z * G + y) * G + x] = w0 * ct(x, y, zm) + w1 * ct(x, y, z) + w2 * ct(x, y, zp);
  }
  return tmp;
}

function drawFieldThreeD(ctx: CanvasRenderingContext2D, rect: Rect, r: MaxwellRelaxation, idx: number, T: { paper: string }): boolean {
  if (glFailed || !glRenderer || !glFieldScene || !glCamera || !glDensity) return false;
  try {
    glFieldScene.background = new THREE.Color(T.paper);
    fitRenderer(rect);
    poseCamera(rect);
    const DG = FIELD_DG, total = DG * DG * DG;
    const dens = new Float32Array(total);
    const base = idx * r.N * 3;
    for (let i = 0; i < r.N; i++) {
      const x = Math.min(0.9999, Math.max(0, r.frames[base + i * 3]));
      const y = Math.min(0.9999, Math.max(0, r.frames[base + i * 3 + 1]));
      const z = Math.min(0.9999, Math.max(0, r.frames[base + i * 3 + 2]));
      let fx = x * DG - 0.5, fy = y * DG - 0.5, fz = z * DG - 0.5;
      let ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
      let tx = fx - ix, ty = fy - iy, tz = fz - iz;
      if (ix < 0) { ix = 0; tx = 0; } else if (ix >= DG - 1) { ix = DG - 2; tx = 1; }
      if (iy < 0) { iy = 0; ty = 0; } else if (iy >= DG - 1) { iy = DG - 2; ty = 1; }
      if (iz < 0) { iz = 0; tz = 0; } else if (iz >= DG - 1) { iz = DG - 2; tz = 1; }
      for (let dz = 0; dz <= 1; dz++) for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) {
        const w = (dx ? tx : 1 - tx) * (dy ? ty : 1 - ty) * (dz ? tz : 1 - tz);
        dens[((iz + dz) * DG + (iy + dy)) * DG + (ix + dx)] += w;
      }
    }
    const sm = smooth3(smooth3(dens, DG), DG);
    const mean = Math.max(1e-6, r.N / total);
    const dgeo = glDensity.geometry;
    const pos = dgeo.getAttribute("position") as THREE.BufferAttribute;
    const col = dgeo.getAttribute("aColor") as THREE.BufferAttribute;
    const siz = dgeo.getAttribute("aSize") as THREE.BufferAttribute;
    const spacing = 1 / DG;
    let k = 0;
    for (let z = 0; z < DG; z++) for (let y = 0; y < DG; y++) for (let x = 0; x < DG; x++, k++) {
      const ratio = sm[(z * DG + y) * DG + x] / mean;
      pos.setXYZ(k, -0.5 + (x + 0.5) * spacing, -0.5 + (y + 0.5) * spacing, -0.5 + (z + 0.5) * spacing);
      const a = Math.max(0, Math.min(0.62, (ratio - 0.18) * 0.42));
      const [cr, cg, cb] = spectrumRgb(ratio / 2);
      col.setXYZW(k, cr / 255, cg / 255, cb / 255, a);
      siz.setX(k, spacing * (2.4 + 1.35 * Math.min(1.6, ratio)));
    }
    pos.needsUpdate = true; col.needsUpdate = true; siz.needsUpdate = true;
    (glDensity.material as THREE.ShaderMaterial).uniforms.uPx.value =
      rect.h * glRenderer.getPixelRatio() / (2 * Math.tan((36 * Math.PI / 180) / 2));

    glRenderer.render(glFieldScene, glCamera);
    ctx.drawImage(glRenderer.domElement, rect.x, rect.y, rect.w, rect.h);
    return true;
  } catch {
    return false;
  }
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawFallback(ctx: CanvasRenderingContext2D, rect: Rect, r: MaxwellRelaxation, idx: number, T: { paper: string; border: string }) {
  const { x: rx, y: ry, w, h } = rect;
  const S = Math.min(w / 1.65, h / 1.45), cx = rx + w / 2, cy = ry + h / 2, az = 0.68, el = 0.44;
  const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
  const project = (x: number, y: number, z: number) => {
    const X = x - 0.5, Y = y - 0.5, Z = z - 0.5, u = X * ca - Y * sa;
    const depth = (X * sa + Y * ca) * ce + Z * se;
    return { x: cx + u * S, y: cy - (Z * ce - (X * sa + Y * ca) * se) * S, dep: depth };
  };
  const corners: Array<[number, number, number]> = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  ctx.save();
  ctx.strokeStyle = T.border; ctx.lineWidth = 1.1; ctx.globalAlpha = 0.55;
  for (const [a, b] of edges) {
    const p = project(...corners[a]), q = project(...corners[b]);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
  }
  ctx.restore();
  const order = Array.from({ length: r.N }, (_, i) => ({
    i,
    dep: project(r.frames[(idx * r.N + i) * 3], r.frames[(idx * r.N + i) * 3 + 1], r.frames[(idx * r.N + i) * 3 + 2]).dep,
  })).sort((a, b) => a.dep - b.dep);
  const rad = Math.max(2.5, Math.min(16, r.radius_norm * S));
  for (const { i } of order) {
    const x = r.frames[(idx * r.N + i) * 3], y = r.frames[(idx * r.N + i) * 3 + 1], z = r.frames[(idx * r.N + i) * 3 + 2];
    const p = project(x, y, z), sp = r.speed_frames[idx * r.N + i], c = speedColor(sp, r.v0, 1);
    const rr = rad * (0.9 + 0.18 * (p.dep + 0.75));
    const g = ctx.createRadialGradient(p.x - rr * 0.33, p.y - rr * 0.38, rr * 0.08, p.x, p.y, rr);
    g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.24, c); g.addColorStop(1, "rgba(20,35,55,.78)");
    ctx.save(); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
}

function drawArrowGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, color: string, width = 1.2) {
  const len = Math.hypot(dx, dy);
  if (len < 0.8) return;
  const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
  const hd = Math.min(5.5, Math.max(3.2, len * 0.45));
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx - ux * hd * 0.35, y + dy - uy * hd * 0.35); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + dx, y + dy);
  ctx.lineTo(x + dx - ux * hd + nx * hd * 0.5, y + dy - uy * hd + ny * hd * 0.5);
  ctx.moveTo(x + dx, y + dy);
  ctx.lineTo(x + dx - ux * hd - nx * hd * 0.5, y + dy - uy * hd - ny * hd * 0.5);
  ctx.stroke();
  ctx.restore();
}

/** Compact vertical colour bar overlaid inside the bottom-right corner of a cube. */
function drawFieldBar(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  title: string,
  ticks: string[],
  colorAt: (t: number) => string,
  T: { body: string; muted: string },
) {
  const barW = 12;
  const barH = Math.max(96, Math.min(156, rect.h * 0.42));
  const tickW = 24;
  const right = rect.x + rect.w - 12;
  const bx = right - tickW - barW;
  const by = rect.y + rect.h - 12 - barH;
  ctx.save();
  ctx.shadowColor = "rgba(255,255,255,0.92)";
  ctx.shadowBlur = 3;
  drawStageMath(ctx, title, bx - 2, by - 16, { size: 11.5, color: T.body, baseline: "middle" });
  ctx.restore();
  for (let i = 0; i < barH; i++) {
    const t = 1 - i / Math.max(1, barH - 1);
    ctx.fillStyle = colorAt(t);
    ctx.fillRect(bx, by + i, barW, 1.3);
  }
  ctx.save();
  ctx.strokeStyle = "rgba(100,116,139,0.42)"; ctx.lineWidth = 1;
  ctx.strokeRect(bx + 0.5, by + 0.5, barW - 1, barH - 1);
  ctx.restore();
  for (let i = 0; i < ticks.length; i++) {
    const yy = by + (barH * i) / (ticks.length - 1);
    ctx.save();
    ctx.strokeStyle = T.muted; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(bx + barW, yy); ctx.lineTo(bx + barW + 3, yy); ctx.stroke();
    ctx.shadowColor = "rgba(255,255,255,0.95)"; ctx.shadowBlur = 3;
    drawStageMath(ctx, ticks[i], bx + barW + 5, yy, { size: 10.5, color: T.muted, baseline: "middle" });
    ctx.restore();
  }
}

/** Lightweight default result for the UI precomputed relaxation model. */
function stubResult(p: Record<string, number>): HardSphereResult {
  const particles = Math.max(9, Math.round(p.particles ?? 500));
  return {
    temperature_k: p.temperature_k ?? 300,
    packing_fraction: p.packing_fraction ?? 0.04,
    particles,
    collisions: Math.max(0, Math.round(p.collisions ?? 1200)),
    box_length_m: 1e-3, disk_diameter_m: 0, mass_kg: 0,
    temp_measured_k: p.temperature_k ?? 300, temp_rel_error: 0,
    pressure_measured_pa: 0, pressure_ideal_pa: 0, pressure_ratio: 1, elapsed_s: 0,
    frame_times: [], frames: [], frame_temperature_k: [],
    speed_bins_m_s: [], speed_hist_pdf: [], speed_theory_pdf: [],
    mean_speed_mc_m_s: 0, mean_speed_theory_m_s: 0,
  };
}

export const hardSphereAdapter: ViewAdapter<HardSphereResult> = {
  duration: 8.0,
  defaultMode: "mb",
  modes: [
    { id: "fd", label: "FD 分布" },
    { id: "be", label: "BE 分布" },
    { id: "mb", label: "MB 分布" },
  ],
  swatches: () => [],
  run: (p) => Promise.resolve(stubResult(p)),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const r = relax(res), idx = indexAt(r.times_us.length, state.frac);
    const gap = 16;
    const side = Math.max(170, Math.min(H - 20, (W - 24 - gap) / 2));
    const totalW = side * 2 + gap;
    // Shift the pair left by about 10% of the canvas width to clear the right-hand readouts.
    const startX = Math.max(4, (W - totalW) / 2 - W * 0.095);
    const y = (H - side) / 2;
    const leftRect: Rect = { x: startX, y, w: side, h: side };
    const fieldRect: Rect = { x: startX + side + gap, y, w: side, h: side };

    // Left: true 3-D WebGL spheres, drawn directly without an outer frame.
    ctx.save();
    const ok = drawThreeD(ctx, leftRect, r, idx, T);
    if (!ok) drawFallback(ctx, leftRect, r, idx, T);
    ctx.restore();
    ctx.save();
    ctx.shadowColor = "rgba(255,255,255,0.9)"; ctx.shadowBlur = 3;
    drawStageMath(ctx, "\\text{三维硬球碰撞}", leftRect.x + 18, leftRect.y + 22, { size: 12, color: T.ink, baseline: "middle" });
    ctx.restore();

    // Right of it: equal-sized true 3-D density cloud, also without an outer frame.
    ctx.save();
    const okField = drawFieldThreeD(ctx, fieldRect, r, idx, T);
    if (!okField) drawFallback(ctx, fieldRect, r, idx, T);
    ctx.restore();
    ctx.save();
    ctx.shadowColor = "rgba(255,255,255,0.9)"; ctx.shadowBlur = 3;
    drawStageMath(ctx, "\\text{三维密度场}", fieldRect.x + 18, fieldRect.y + 22, { size: 12, color: T.ink, baseline: "middle" });
    ctx.restore();

    const ticks = ["2.0", "1.5", "1.0", "0.5", "0"];
    // Speed bar belongs to the particle cube (left); density bar to the field cube (right).
    drawFieldBar(ctx, leftRect, "v\\,/\\,v_0", ticks, (t) => {
      const [rr, gg, bb] = speedRgbNorm(t);
      return `rgb(${rr},${gg},${bb})`;
    }, T);
    drawFieldBar(ctx, fieldRect, "n/\\bar n", ticks, (t) => spectrumColor(t, 1), T);
  },
  charts(res, state, T) {
    const r = relax(res), idx = indexAt(r.times_us.length, state.frac);
    const kind = (state.mode as DistKind) in DIST_NAME ? (state.mode as DistKind) : "mb";
    const hist = Array.from(r.hist_frames.subarray(idx * r.bins.length, (idx + 1) * r.bins.length));
    const theory = theoryPdf(r, kind);
    const name = DIST_NAME[kind];
    return [
      {
        title: `速度分布演化（${name} 理论）`,
        hint: "当前时刻的速率直方图",
        series: [
          { x: r.bins, y: hist, color: T.speed, width: 1.8, label: "碰撞模拟" },
          { x: r.bins, y: theory, color: T.external, width: 1.7, dash: true, label: `理论 ${name}` },
        ],
        opts: { xLabel: "v\\,/\\,(\\text{m/s})", yLabel: "\\text{pdf}", legend: true, legendScale: 0.9, legendPos: "tr", yMin: 0 },
      },
      {
        title: "平均速率 $\\bar{v}$ 随碰撞趋于 Maxwell 理论值",
        series: [
          { x: r.times_us, y: r.mean_speed, color: T.speed, width: 1.8, label: "$\\text{模拟}\\ \\langle v\\rangle$" },
          { x: r.times_us, y: r.times_us.map(() => r.theory_mean), color: T.external, width: 1.5, dash: true, label: "三维 Maxwell" },
        ],
        opts: { xLabel: "t\\,/\\,\\mu\\text{s}", yLabel: "\\langle v\\rangle\\,/\\,(\\text{m/s})", legend: true, legendScale: 0.9, legendPos: "tr", markerX: r.times_us[idx], markerY: r.mean_speed[idx] },
      },
    ];
  },
  readouts(res, state) {
    const r = relax(res), idx = indexAt(r.times_us.length, state.frac);
    return [
      { label: "当前平均速率 $\\langle v\\rangle$", value: r.mean_speed[idx].toFixed(1), unit: "m/s", accent: true },
      { label: "三维 Maxwell 理论 $\\langle v\\rangle$", value: r.theory_mean.toFixed(1), unit: "m/s" },
      { label: "均方根速率 $v_{\\text{rms}}$", value: r.rms_speed[idx].toFixed(1), unit: "m/s" },
      { label: "初态 / 目标温度", value: `${res.temperature_k.toFixed(0)} K`, unit: "" },
      { label: "累计硬球碰撞", value: r.collisions[idx].toFixed(0), unit: "次" },
      { label: "粒子数 / 体积分数", value: `${r.N} / ${(res.packing_fraction).toFixed(2)}`, unit: "" },
    ];
  },
  cursorLabel: (res, frac) => {
    const r = relax(res), idx = indexAt(r.times_us.length, frac);
    return `$t = ${r.times_us[idx].toFixed(2)}\\ \\mu\\text{s}$`;
  },
};

