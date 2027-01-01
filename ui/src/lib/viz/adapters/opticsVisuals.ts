import { runModel } from "../../models";
import { drawStageMath } from "../mathText";
import { arrow, dot, polyline, type ViewAdapter } from "../stage";
import { ghostSeries, revealScan, revealSeries } from "../chart";
import { sciLabel } from "../sci";
import { renderOpticsThree, renderThinFilmThree, renderWedgeThree, renderNewtonThree, type Pattern2D } from "../threeOptics";

/** Approximate visible-light colour for a wavelength in nm. */
export function spectralColor(nm: number): [number, number, number] {
  const stops: Array<[number, [number, number, number]]> = [
    [380, [100, 0, 170]],
    [430, [70, 0, 255]],
    [470, [0, 110, 255]],
    [500, [0, 215, 220]],
    [530, [0, 235, 100]],
    [570, [210, 255, 0]],
    [590, [255, 220, 0]],
    [620, [255, 130, 0]],
    [680, [240, 20, 20]],
    [730, [140, 0, 0]],
  ];
  const x = Math.max(380, Math.min(730, nm));
  let i = 0;
  while (i < stops.length - 2 && x > stops[i + 1][0]) i++;
  const [x0, c0] = stops[i], [x1, c1] = stops[i + 1];
  const f = (x - x0) / Math.max(1, x1 - x0);
  return [0, 1, 2].map((k) => Math.round(c0[k] + (c1[k] - c0[k]) * f)) as [number, number, number];
}

function rgba(nm: number, alpha: number): string {
  const [r, g, b] = spectralColor(nm);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
}

/** Paint a vertical observation-screen strip: angle runs down the strip. */
function drawScreenPattern(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  intensity: number[], nm: number, T: any,
): void {
  ctx.save();
  ctx.fillStyle = "#0a111c";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = T.border;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, w, h);
  const n = intensity.length;
  const maxI = Math.max(1e-12, ...intensity);
  const rows = Math.min(440, Math.max(160, Math.round(h)));
  for (let j = 0; j < rows; j++) {
    const start = Math.floor((j * n) / rows);
    const end = Math.max(start + 1, Math.floor(((j + 1) * n) / rows));
    let peak = 0;
    for (let k = start; k < Math.min(n, end); k++) if (intensity[k] > peak) peak = intensity[k];
    const bright = Math.pow(Math.max(0, Math.min(1, peak / maxI)), 0.62);
    ctx.fillStyle = rgba(nm, 0.035 + 0.965 * bright);
    ctx.fillRect(x + 1, y + (j / rows) * h, w - 2, h / rows + 0.8);
  }
  ctx.restore();
}

function waveFronts(ctx: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number, nm: number, phase: number): void {
  const yc = (y0 + y1) / 2, hh = (y1 - y0);
  for (let k = 0; k < 5; k++) {
    const fx = x0 + (k / 4) * (x1 - x0);
    const pts: Array<[number, number]> = [];
    for (let j = 0; j <= 24; j++) pts.push([fx + 5 * Math.sin((j / 24) * Math.PI * 2 + phase + k), y0 + (j / 24) * hh]);
    polyline(ctx, pts, rgba(nm, 0.75), 1.6);
  }
  ctx.save();
  ctx.strokeStyle = rgba(nm, 0.3);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0, yc);
  ctx.lineTo(x1, yc);
  ctx.stroke();
  ctx.restore();
}

function barrierWithSlits(ctx: CanvasRenderingContext2D, x: number, y0: number, y1: number, n: number, T: any): number[] {
  const centers: number[] = [];
  ctx.save();
  ctx.strokeStyle = T.ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, y0);
  ctx.lineTo(x, y1);
  ctx.stroke();
  ctx.strokeStyle = T.paper;
  ctx.lineWidth = 3.2;
  for (let k = 0; k < n; k++) {
    const cy = y0 + ((k + 0.5) / n) * (y1 - y0);
    centers.push(cy);
    ctx.beginPath();
    ctx.moveTo(x - 4, cy);
    ctx.lineTo(x + 4, cy);
    ctx.stroke();
  }
  ctx.restore();
  return centers;
}

/** Transparent light paths from every open slit/aperture point to the opaque
 * observation screen. Drawn before the screen so the screen occludes them. */
function lightFan(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number[],
  screenX: number,
  y0: number,
  y1: number,
  nm: number,
): void {
  ctx.save();
  ctx.strokeStyle = rgba(nm, 0.10);
  ctx.lineWidth = 1;
  for (const sy of fromY) {
    for (let k = 0; k <= 7; k++) {
      const yy = y0 + (k / 7) * (y1 - y0);
      ctx.beginPath();
      ctx.moveTo(fromX + 3, sy);
      ctx.lineTo(screenX, yy);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function incidentLabel(ctx: CanvasRenderingContext2D, x: number, y: number, nm: number): void {
  drawStageMath(ctx, "\\text{入射光}", x, y - 8, { size: 14, color: rgba(nm, 0.9), align: "center" });
}

type RayPoint = { x: number; y: number };

/** Perspective aperture plane: top edge is shifted right so that the slit
 * screen is visibly tilted in depth. Returns the open-slit centres. */
function barrierWithSlits3D(
  ctx: CanvasRenderingContext2D,
  xTop: number, xBot: number, y0: number, y1: number,
  n: number, T: any,
): RayPoint[] {
  const xAt = (y: number) => xTop + ((xBot - xTop) * (y - y0)) / Math.max(1, y1 - y0);
  // thin side face + front edge of the opaque double-slit screen
  ctx.save();
  ctx.fillStyle = "rgba(100,115,130,0.22)";
  ctx.beginPath();
  ctx.moveTo(xTop, y0); ctx.lineTo(xTop + 8, y0 + 3); ctx.lineTo(xBot + 8, y1 + 3); ctx.lineTo(xBot, y1); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = T.ink; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(xTop, y0); ctx.lineTo(xBot, y1); ctx.stroke();
  ctx.strokeStyle = T.paper; ctx.lineWidth = 3.2;
  const centers: RayPoint[] = [];
  for (let k = 0; k < n; k++) {
    const cy = y0 + ((k + 0.5) / n) * (y1 - y0);
    const cx = xAt(cy);
    centers.push({ x: cx, y: cy });
    ctx.beginPath(); ctx.moveTo(cx - 4, cy); ctx.lineTo(cx + 4, cy); ctx.stroke();
  }
  ctx.restore();
  return centers;
}

function incidentBeam3D(
  ctx: CanvasRenderingContext2D, sx: number, sy: number,
  txTop: number, txBot: number, y0: number, y1: number,
  nm: number, phase: number,
): void {
  ctx.save();
  ctx.fillStyle = rgba(nm, 0.055);
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(txTop, y0); ctx.lineTo(txBot, y1); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = rgba(nm, 0.16); ctx.lineWidth = 1;
  for (let k = 0; k <= 5; k++) {
    const f = k / 5;
    const tx = txTop + (txBot - txTop) * f, ty = y0 + (y1 - y0) * f;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();
  }
  ctx.strokeStyle = rgba(nm, 0.34); ctx.lineWidth = 1.5;
  const a0 = Math.atan2(y0 - sy, txTop - sx), a1 = Math.atan2(y1 - sy, txBot - sx);
  for (let k = 0; k < 5; k++) {
    const rr = (0.28 + 0.135 * k) * Math.min(W_CONST, 260);
    ctx.beginPath(); ctx.arc(sx, sy, rr, a0, a1); ctx.stroke();
  }
  ctx.restore();
  void phase;
}

const W_CONST = 589;

function lightFan3D(
  ctx: CanvasRenderingContext2D, from: RayPoint[], xSTop: number, xSBot: number,
  y0: number, y1: number, nm: number,
): void {
  ctx.save();
  ctx.strokeStyle = rgba(nm, 0.10); ctx.lineWidth = 1;
  for (const p of from) for (let k = 0; k <= 8; k++) {
    const f = k / 8, yy = y0 + f * (y1 - y0);
    const xx = xSTop + f * (xSBot - xSTop);
    ctx.beginPath(); ctx.moveTo(p.x + 2, p.y); ctx.lineTo(xx, yy); ctx.stroke();
  }
  ctx.restore();
}

/** Display the wavelength/intensity pattern on an opaque, perspective-tilted
 * observation screen. The top edge is narrower and shifted in depth. */
function drawScreenPattern3D(
  ctx: CanvasRenderingContext2D,
  xTop: number, xBot: number, y0: number, y1: number, width: number,
  intensity: number[], nm: number, T: any,
): void {
  const wTop = width * 0.80;
  ctx.save();
  // thin side slab gives the opaque screen visible thickness
  ctx.fillStyle = "rgba(25,35,48,0.95)";
  ctx.beginPath();
  ctx.moveTo(xBot + width, y1); ctx.lineTo(xBot + width + 6, y1 - 2);
  ctx.lineTo(xTop + wTop + 6, y0 + 2); ctx.lineTo(xTop + wTop, y0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#0a111c";
  ctx.beginPath();
  ctx.moveTo(xBot, y1); ctx.lineTo(xBot + width, y1);
  ctx.lineTo(xTop + wTop, y0); ctx.lineTo(xTop, y0); ctx.closePath(); ctx.fill();
  ctx.restore();
  const n = intensity.length;
  const maxI = Math.max(1e-12, ...intensity);
  const rows = Math.min(440, Math.max(160, Math.round(y1 - y0)));
  for (let j = 0; j < rows; j++) {
    const f = j / (rows - 1);
    const yy = y0 + f * (y1 - y0);
    const xl = xTop + f * (xBot - xTop), ww = wTop + f * (width - wTop);
    const start = Math.floor((j * n) / rows);
    const end = Math.max(start + 1, Math.floor(((j + 1) * n) / rows));
    let peak = 0;
    for (let k = start; k < Math.min(n, end); k++) if (intensity[k] > peak) peak = intensity[k];
    const bright = Math.pow(Math.max(0, Math.min(1, peak / maxI)), 0.62);
    ctx.fillStyle = rgba(nm, 0.03 + 0.97 * bright);
    ctx.fillRect(xl + 1, yy, ww - 2, Math.max(1, (y1 - y0) / rows + 0.8));
  }
  ctx.save();
  ctx.strokeStyle = T.border; ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(xBot, y1); ctx.lineTo(xBot + width, y1);
  ctx.lineTo(xTop + wTop, y0); ctx.lineTo(xTop, y0); ctx.closePath(); ctx.stroke();
  ctx.restore();
  drawStageMath(ctx, "\\text{不透明观察屏}", (xTop + xBot) / 2 + width * 0.45, y0 - 11, { size: 14, color: T.body, align: "center" });
}

// ---------------------------------------------------------------------------
// True perspective 3-D light-path rendering (world coordinates: x = beam,
// y = vertical / fringe coordinate, z = depth).  All plates, screens, rays and
// mounts are 3-D objects with visible thickness projected through one pinhole camera.
type V3 = [number, number, number];

function opticsCam3(W: number, H: number) {
  const eye: V3 = [5, 22, -76];
  const target: V3 = [11, 0, 0];
  const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const fwd = norm(sub(target, eye));
  const right = norm(cross([0, 1, 0], fwd));
  const upv = cross(fwd, right);
  const focal = Math.min(W * 1.08, H * 1.5);
  const project = (p: V3): [number, number] => {
    const r = sub(p, eye);
    const dep = dot(r, fwd);
    return [W / 2 + (focal * dot(r, right)) / dep, H / 2 - (focal * dot(r, upv)) / dep];
  };
  return project;
}

function projPoly3(ctx: CanvasRenderingContext2D, cam: (p: V3) => [number, number], pts: V3[], fill?: string, stroke?: string, width = 1) {
  if (pts.length < 2) return;
  ctx.save();
  ctx.beginPath();
  const q = cam(pts[0]); ctx.moveTo(q[0], q[1]);
  for (let i = 1; i < pts.length; i++) { const t = cam(pts[i]); ctx.lineTo(t[0], t[1]); }
  if (fill) { ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  ctx.restore();
}

function projLine3(ctx: CanvasRenderingContext2D, cam: (p: V3) => [number, number], a: V3, b: V3, color: string, width = 1, dash?: number[]) {
  const p = cam(a), q = cam(b);
  ctx.save(); if (dash) ctx.setLineDash(dash);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); ctx.restore();
}

function projDot3(ctx: CanvasRenderingContext2D, cam: (p: V3) => [number, number], p: V3, r: number, color: string, glow = 0) {
  const q = cam(p);
  ctx.save();
  if (glow > 0) {
    const g = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], r + glow);
    g.addColorStop(0, color); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q[0], q[1], r + glow, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

const OPTICS3 = { srcX: -27, apX: 0, scrX: 44, halfY: 20, apHalfZ: 9, scrHalfZ: 17 };

function opticsFloor3(ctx: CanvasRenderingContext2D, cam: (p: V3) => [number, number], T: any) {
  ctx.save();
  for (let k = -3; k <= 3; k++) projLine3(ctx, cam, [-28, -21, k * 8], [54, -21, k * 8], "rgba(120,135,155,0.13)", 0.8);
  for (let k = 0; k <= 8; k++) projLine3(ctx, cam, [-28 + k * 10.25, -21, -24], [-28 + k * 10.25, -21, 24], "rgba(120,135,155,0.13)", 0.8);
  // Optical rail: a real raised bar under the bench components.
  projPoly3(ctx, cam, [[-27, -20.8, -2.0], [52, -20.8, -2.0], [52, -20.8, 2.0], [-27, -20.8, 2.0]], "rgba(196,208,222,0.92)", "rgba(120,135,155,0.55)", 0.9);
  projPoly3(ctx, cam, [[-27, -21.0, -2.0], [52, -21.0, -2.0], [52, -20.8, -2.0], [-27, -20.8, -2.0]], "rgba(140,157,176,0.9)", "rgba(120,135,155,0.55)", 0.8);
  projPoly3(ctx, cam, [[-27, -21.0, -2.0], [-27, -20.8, -2.0], [-27, -20.8, 2.0], [-27, -21.0, 2.0]], "rgba(140,157,176,0.9)", "rgba(120,135,155,0.55)", 0.8);
  ctx.restore();
  void T;
}

function opticsSource3(ctx: CanvasRenderingContext2D, cam: (p: V3) => [number, number], nm: number, pulse = 0) {
  const sx = OPTICS3.srcX;
  // Laser head box with thickness and a glowing exit aperture.
  projPoly3(ctx, cam, [[sx - 5, -4.5, -3.2], [sx + 3, -4.5, -3.2], [sx + 3, -4.5, 3.2], [sx - 5, -4.5, 3.2]], "rgba(100,116,139,0.9)", "rgba(51,65,85,0.8)", 1.1);
  projPoly3(ctx, cam, [[sx + 3, -4.5, -3.2], [sx + 3, 4.0, -3.2], [sx + 3, 4.0, 3.2], [sx + 3, -4.5, 3.2]], "rgba(51,65,85,0.95)", "rgba(15,23,42,0.8)", 1.2);
  projPoly3(ctx, cam, [[sx - 5, 4.0, -3.2], [sx + 3, 4.0, -3.2], [sx + 3, 4.0, 3.2], [sx - 5, 4.0, 3.2]], "rgba(148,163,184,0.95)", "rgba(51,65,85,0.75)", 1.1);
  projPoly3(ctx, cam, [[sx - 5, -4.5, -3.2], [sx - 5, 4.0, -3.2], [sx + 3, 4.0, -3.2], [sx + 3, -4.5, -3.2]], "rgba(71,85,105,0.95)", "rgba(15,23,42,0.8)", 1.2);
  const p = cam([sx + 3.2, 0, 0]);
  const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], 24);
  g.addColorStop(0, rgba(nm, 0.95)); g.addColorStop(0.28, rgba(nm, 0.42)); g.addColorStop(1, rgba(nm, 0));
  ctx.save(); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p[0], p[1], 24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = rgba(nm, 0.98); ctx.beginPath(); ctx.arc(p[0], p[1], 4.4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  const lx = cam([sx, 6.2, 0]);
  drawStageMath(ctx, "\\text{入射光}", lx[0], lx[1], { size: 14, color: rgba(nm, 0.95), align: "center" });
  // Moving bright packet along the optical axis from laser to aperture.
  const ph = ((pulse % 1) + 1) % 1;
  projDot3(ctx, cam, [sx + 4 + ph * (OPTICS3.apX - sx - 4), 0, 0], 2.8, rgba(nm, 0.95), 9);
}

function opticsIncidentCone3(ctx: CanvasRenderingContext2D, cam: (p: V3) => [number, number], nm: number) {
  const S: V3 = [OPTICS3.srcX + 3, 0, 0];
  const y = OPTICS3.halfY, z = OPTICS3.apHalfZ, x = OPTICS3.apX;
  const TL: V3 = [x, y, -z], TR: V3 = [x, y, z], BR: V3 = [x, -y, z], BL: V3 = [x, -y, -z];
  for (const [A, B] of [[TL, TR], [TR, BR], [BR, BL], [BL, TL]] as Array<[V3, V3]>) projPoly3(ctx, cam, [S, A, B], rgba(nm, 0.035), rgba(nm, 0.11), 1);
  for (const P of [TL, TR, BR, BL, [x, 0, -z], [x, 0, z]] as V3[]) projPoly3(ctx, cam, [S, P], undefined, rgba(nm, 0.11), 0.9);
}

function apertureSlabX(ctx: CanvasRenderingContext2D, cam: (p: V3) => [number, number], y0: number, y1: number, z0: number, z1: number, x: number, th: number, T: any) {
  if (y1 - y0 < 0.02 || z1 - z0 < 0.02) return;
  projPoly3(ctx, cam, [[x + th, y0, z0], [x + th, y1, z0], [x + th, y1, z1], [x + th, y0, z1]], "rgba(35,47,63,0.72)", "rgba(15,23,42,0.5)", 0.9);
  projPoly3(ctx, cam, [[x, y1, z0], [x + th, y1, z0], [x + th, y1, z1], [x, y1, z1]], "rgba(58,74,94,0.95)", "rgba(15,23,42,0.55)", 1.0);
  projPoly3(ctx, cam, [[x, y0, z0], [x + th, y0, z0], [x + th, y1, z0], [x, y1, z0]], "rgba(43,58,77,0.95)", "rgba(15,23,42,0.55)", 1.0);
  projPoly3(ctx, cam, [[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], "rgba(20,29,41,0.91)", T.ink, 1.2);
}

function opticsAperture3(ctx: CanvasRenderingContext2D, cam: (p: V3) => [number, number], n: number, T: any, circular = false, apertureFrac = 0.22, apertureR = 1, duty = 0.42): V3[] {
  const x = OPTICS3.apX, y = OPTICS3.halfY, z = OPTICS3.apHalfZ, th = 1.4;
  const centers: V3[] = [];
  if (circular) {
    const rel = Math.max(0.45, Math.min(1.4, apertureR));
    const yh = 5.0 * rel, zh = 4.1 * rel;
    apertureSlabX(ctx, cam, yh, y, -z, z, x, th, T);
    apertureSlabX(ctx, cam, -y, -yh, -z, z, x, th, T);
    apertureSlabX(ctx, cam, -yh, yh, -z, -zh, x, th, T);
    apertureSlabX(ctx, cam, -yh, yh, zh, z, x, th, T);
    // round rim + inner thickness ring, projected in the aperture plane
    for (const pass of [0, 1]) {
      const ring: V3[] = [];
      const rr = pass === 0 ? 1.0 : 0.82;
      for (let k = 0; k <= 56; k++) {
        const a = (k / 56) * Math.PI * 2;
        ring.push([x - 0.05 - pass * 0.7, yh * rr * Math.sin(a), zh * rr * Math.cos(a)]);
      }
      projPoly3(ctx, cam, ring, undefined, pass === 0 ? T.ink : "rgba(100,116,139,0.8)", pass === 0 ? 2.0 : 1.2);
    }
    centers.push([x, 0, 0], [x, 1.8, 0], [x, -1.8, 0]);
    const lp = cam([x, -y - 2.8, 0]);
    drawStageMath(ctx, "\\text{圆孔}", lp[0], lp[1], { size: 13, color: T.body, align: "center" });
    return centers;
  }
  if (n === 1) {
    const gap = y * Math.max(0.04, Math.min(0.72, apertureFrac));
    apertureSlabX(ctx, cam, gap, y, -z, z, x, th, T);
    apertureSlabX(ctx, cam, -y, -gap, -z, z, x, th, T);
    centers.push([x, 0, 0], [x, -gap * 0.5, 0], [x, gap * 0.5, 0]);
    const lp = cam([x, -y - 2.8, 0]);
    drawStageMath(ctx, "\\text{单缝}", lp[0], lp[1], { size: 13, color: T.body, align: "center" });
    return centers;
  }
  const period = (2 * y) / n;
  const gapHalf = Math.max(0.08, Math.min(period * 0.42, period * 0.5 * Math.max(0.08, Math.min(0.88, duty))));
  const cyList = Array.from({ length: n }, (_, k) => -y + ((k + 0.5) / n) * (2 * y));
  let prev = -y;
  for (const cy of cyList) {
    if (cy - gapHalf > prev + 0.02) apertureSlabX(ctx, cam, prev, cy - gapHalf, -z, z, x, th, T);
    centers.push([x, cy, 0]);
    prev = cy + gapHalf;
  }
  if (prev < y - 0.02) apertureSlabX(ctx, cam, prev, y, -z, z, x, th, T);
  const lp = cam([x, -y - 2.8, 0]);
  drawStageMath(ctx, n <= 2 ? "\\text{双缝}" : "\\text{光栅}", lp[0], lp[1], { size: 13, color: T.body, align: "center" });
  return centers;
}

function opticsFan3(ctx: CanvasRenderingContext2D, cam: (p: V3) => [number, number], centers: V3[], nm: number, scrX: number, pulse = 0) {
  const y = OPTICS3.halfY - 1.2, z = OPTICS3.scrHalfZ - 1.2;
  for (const c of centers) {
    for (let iy = -2; iy <= 2; iy++) {
      for (let iz = -2; iz <= 2; iz++) {
        projLine3(ctx, cam, c, [scrX - 0.2, (iy / 2) * y, (iz / 2) * z], rgba(nm, 0.055), 0.9);
      }
    }
  }
  // Two bright moving wave packets on representative rays show live propagation.
  const c0 = centers[0];
  for (const [ty, tz, sh] of [[y * 0.55, 0, 0], [-y * 0.55, 0, 0.45]] as Array<[number, number, number]>) {
    const ph = (((pulse + sh) % 1) + 1) % 1;
    const p: V3 = [c0[0] + (scrX - c0[0]) * ph, c0[1] + (ty - c0[1]) * ph, c0[2] + (tz - c0[2]) * ph];
    projDot3(ctx, cam, p, 2.4, rgba(nm, 0.9), 7);
  }
}

function opticsScreen3(ctx: CanvasRenderingContext2D, cam: (p: V3) => [number, number], intensity: number[], nm: number, T: any, scrX: number, opts: { spot?: boolean; peak?: number } = {}) {
  const x = scrX, y = OPTICS3.halfY, z = OPTICS3.scrHalfZ, th = 1.5;
  // Stand connecting the screen to the rail.
  projLine3(ctx, cam, [x + th * 0.5, -y - 1.0, 0], [x + th * 0.5, -20.5, 0], "rgba(71,85,105,0.9)", 3.2);
  projPoly3(ctx, cam, [[x - 2.4, -20.4, -2.2], [x + 3.8, -20.4, -2.2], [x + 3.8, -20.4, 2.2], [x - 2.4, -20.4, 2.2]], "rgba(100,116,139,0.95)", "rgba(51,65,85,0.8)", 1.0);
  // Screen body: back slab, top/side thickness faces, then dark observation face.
  projPoly3(ctx, cam, [[x + th, y, z], [x + th, y, -z], [x + th, -y, -z], [x + th, -y, z]], "#cbd5e1", "#64748b", 1.4);
  projPoly3(ctx, cam, [[x, y, z], [x + th, y, z], [x + th, y, -z], [x, y, -z]], "#e2e8f0", "#64748b", 1.3);
  projPoly3(ctx, cam, [[x, -y, -z], [x + th, -y, -z], [x + th, y, -z], [x, y, -z]], "#94a3b8", "#475569", 1.3);
  projPoly3(ctx, cam, [[x, y, -z], [x, y, z], [x, -y, z], [x, -y, -z]], "#0a1320", "#334155", 1.8);
  if (opts.spot) {
    const peak = Math.max(0, Math.min(1, opts.peak ?? 1));
    // Circular Fresnel spot shown as concentric 3-D rings on the observation face.
    for (let k = 10; k >= 1; k--) {
      const f = k / 10;
      const ry = (y - 1.0) * f, rz = (z - 0.7) * f;
      const alpha = peak * (0.04 + 0.72 * Math.exp(-4.2 * f * f)) * (k === 1 ? 0.95 : 0.62);
      const ring: V3[] = [];
      for (let j = 0; j <= 48; j++) { const a = (j / 48) * Math.PI * 2; ring.push([x - 0.04, ry * Math.sin(a), rz * Math.cos(a)]); }
      projPoly3(ctx, cam, ring, rgba(nm, Math.min(0.95, alpha)), undefined, 0);
    }
    projDot3(ctx, cam, [x - 0.1, 0, 0], 3.2, rgba(nm, Math.min(1, 0.25 + 0.75 * peak)), 16 * peak + 3);
  } else {
    const n = intensity.length, maxI = Math.max(1e-12, ...intensity);
    const cols = 230;
    // Sample across z so the fringes are vertical lines (constant along y).
    for (let j = 0; j < cols; j++) {
      const f0 = j / cols, f1 = (j + 1) / cols;
      const zLeft = -z + f0 * 2 * z, zRight = -z + f1 * 2 * z;
      const start = Math.floor((f0 * n) % n), end = Math.max(start + 1, Math.floor((f1 * n) % n));
      let peak = 0;
      if (end <= n) {
        for (let k = start; k < end; k++) if (intensity[k] > peak) peak = intensity[k];
      } else {
        for (let k = start; k < n; k++) if (intensity[k] > peak) peak = intensity[k];
        for (let k = 0; k < end - n; k++) if (intensity[k] > peak) peak = intensity[k];
      }
      const bright = Math.pow(Math.max(0, Math.min(1, peak / maxI)), 0.62);
      projPoly3(ctx, cam, [[x - 0.03, y - 0.5, zLeft], [x - 0.03, y - 0.5, zRight], [x - 0.03, -y + 0.5, zRight], [x - 0.03, -y + 0.5, zLeft]], rgba(nm, 0.045 + 0.955 * bright));
    }
  }
  projPoly3(ctx, cam, [[x, y, -z], [x, y, z], [x, -y, z], [x, -y, -z]], undefined, "#64748b", 1.6);
  const lab = cam([x, y + 3.4, 0]);
  drawStageMath(ctx, "\\text{观察屏}", lab[0], lab[1], { size: 14, color: T.body, align: "center" });
}

function opticsScene3(ctx: CanvasRenderingContext2D, W: number, H: number, intensity: number[], nm: number, n: number, T: any, circular = false, opts: any = {}) {
  void T;
  renderOpticsThree(ctx, W, H, {
    intensity, nm, n, circular,
    apertureFrac: opts.apertureFrac,
    apertureR: opts.apertureR,
    duty: opts.duty,
    scrX: opts.scrX,
    spot: opts.spot,
    peak: opts.peak,
    pulse: opts.pulse,
    zones: opts.zones,
    white: opts.white,
    shape: opts.shape,
    polygonSides: opts.polygonSides,
    pattern2d: opts.pattern2d,
    fitTall: opts.fitTall,
    orbitKey: opts.orbitKey,
  });
  return opticsCam3(W, H);
}

function scanWave(frac: number, phase = 0): number {
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * frac + phase);
}

function clampNum(v: number, lo: number, hi: number): number { return Math.max(lo, Math.min(hi, v)); }

/** Numerical Recipes polynomial approximation of J1(x), sufficient for an Airy visual. */
function besselJ1(x: number): number {
  const ax = Math.abs(x);
  if (ax < 8) {
    const y = x * x;
    const a = x * (72362614232.0 + y * (-7895059235.0 + y * (242396853.1 + y * (-2972611.439 + y * (15704.48260 + y * (-30.16036606))))));
    const b = 144725228442.0 + y * (2300535178.0 + y * (18583304.74 + y * (99447.43394 + y * (376.9991397 + y))));
    return a / b;
  }
  const z = 8 / ax, y = z * z, xx = ax - 2.356194491;
  const a = 1.0 + y * (0.183105e-2 + y * (-0.3516396496e-4 + y * (0.2457520174e-5 + y * (-0.240337019e-6))));
  const b = 0.04687499995 + y * (-0.2002690873e-3 + y * (0.8449199096e-5 + y * (-0.88228987e-6 + y * 0.105787412e-6)));
  const ans = Math.sqrt(0.636619772 / ax) * (Math.cos(xx) * a - z * Math.sin(xx) * b);
  return x < 0 ? -ans : ans;
}

/** Normalised 2-D Fourier transform of a regular polygon aperture (unit at centre). */
function polygonFT(kx: number, ky: number, sides: number, edgeUm: number): [number, number] {
  const n = Math.max(3, Math.round(sides));
  const area = (n * edgeUm * edgeUm) / (4 * Math.tan(Math.PI / n));
  const k2 = kx * kx + ky * ky;
  if (k2 < 1e-18) return [1, 0];
  const rc = edgeUm / (2 * Math.sin(Math.PI / n));
  let re = 0, im = 0;
  for (let j = 0; j < n; j++) {
    const a0 = Math.PI / 2 + (2 * Math.PI * j) / n;
    const a1 = Math.PI / 2 + (2 * Math.PI * (j + 1)) / n;
    const x0 = rc * Math.cos(a0), y0 = rc * Math.sin(a0);
    const x1 = rc * Math.cos(a1), y1 = rc * Math.sin(a1);
    const dx = x1 - x0, dy = y1 - y0;
    const phi0 = kx * x0 + ky * y0;
    const phid = kx * dx + ky * dy;
    const mid = phi0 + 0.5 * phid;
    const sinc = Math.abs(phid) < 1e-9 ? 1 : Math.sin(0.5 * phid) / (0.5 * phid);
    const er = Math.cos(mid) * sinc, ei = -Math.sin(mid) * sinc;
    const w = kx * dy - ky * dx;
    re += -w * ei;
    im += w * er;
  }
  return [re / (k2 * area), im / (k2 * area)];
}

function parseDiffMode(mode: string): { type: "fraunhofer" | "fresnel"; cfg: "slit" | "airy" | "polygon"; scan: "size" | "wavelength" | "screen" } {
  const parts = (mode || "fraunhofer:slit:size").split(":");
  if (parts.length >= 3) {
    const type = parts[0] === "fresnel" ? "fresnel" : "fraunhofer";
    const c1 = parts[1];
    const cfg = c1 === "circle" || c1 === "airy" ? "airy" : c1 === "polygon" ? "polygon" : "slit";
    const scan = parts[2] === "wavelength" || parts[2] === "screen" ? parts[2] : "size";
    return { type, cfg, scan };
  }
  const [c0, s0] = parts;
  const cfg = c0 === "airy" || c0 === "circle" ? "airy" : c0 === "polygon" ? "polygon" : "slit";
  const scan = s0 === "wavelength" || s0 === "screen" ? s0 : "size";
  return { type: "fraunhofer", cfg, scan };
}

function diffractionFirstMin(theta: number[], I: number[]): number {
  const c = Math.floor((I.length - 1) / 2);
  for (let j = c + 1; j < I.length - 1; j++) {
    if (I[j] <= I[j - 1] && I[j] < I[j + 1]) return Math.abs(theta[j]);
  }
  return 0;
}

function buildPattern2D(
  cfg: "slit" | "airy" | "polygon", lamNm: number, radUm: number,
  sides: number, edgeUm: number, spanDeg: number,
) {
  const w = 180, h = 76;
  const spanRad = (spanDeg * Math.PI) / 180;
  const halfZ = 45, halfY = 19;
  const k0 = (2 * Math.PI) / lamNm; // wavelengths are in nm, lengths in µm -> nm/µm = 1e-3
  const kBase = k0 * 1e3;
  const data = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const v = 1 - (2 * (y + 0.5)) / h;
    const thY = v * spanRad * (halfY / halfZ);
    const ky = kBase * Math.sin(thY);
    for (let x = 0; x < w; x++) {
      const u = -1 + (2 * (x + 0.5)) / w;
      const thZ = u * spanRad;
      const kx = kBase * Math.sin(thZ);
      let val = 0;
      if (cfg === "airy") {
        const q = radUm * Math.hypot(kx, ky);
        const vv = Math.abs(q) < 1e-8 ? 1 : (2 * besselJ1(q)) / q;
        val = vv * vv;
      } else {
        const [pr, pi] = polygonFT(kx, ky, sides, edgeUm);
        val = pr * pr + pi * pi;
      }
      data[y * w + x] = val;
    }
  }
  const key = `${cfg}|${sides}|${lamNm.toFixed(2)}|${radUm.toFixed(3)}|${edgeUm.toFixed(3)}|${spanDeg}`;
  return { key, w, h, data };
}

let fresnelTable: Float32Array | null = null;
const FRESNEL_VMAX = 6, FRESNEL_N = 481;
function fresnelCS(v: number): [number, number] {
  const sign = v < 0 ? -1 : 1;
  const a = Math.abs(v);
  if (a < 1e-9) return [0, 0];
  const n = 120, dt = a / n;
  let c = 0, s = 0;
  for (let i = 0; i <= n; i++) {
    const t = i * dt;
    const wgt = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    const arg = (Math.PI / 2) * t * t;
    c += wgt * Math.cos(arg);
    s += wgt * Math.sin(arg);
  }
  c *= dt / 3; s *= dt / 3;
  return [sign * c, sign * s];
}
function buildFresnelTable(): Float32Array {
  if (fresnelTable) return fresnelTable;
  const tbl = new Float32Array(FRESNEL_N);
  for (let i = 0; i < FRESNEL_N; i++) {
    const v = -FRESNEL_VMAX + (2 * FRESNEL_VMAX * i) / (FRESNEL_N - 1);
    const [C, S] = fresnelCS(v);
    tbl[i] = 0.5 * ((0.5 + C) ** 2 + (0.5 + S) ** 2);
  }
  fresnelTable = tbl;
  return tbl;
}
/** Normalised knife-edge Fresnel intensity F(v): 0 deep shadow, 0.25 on edge, 1 deep lit side. */
function fresnelEdgeFactor(v: number): number {
  if (v <= -FRESNEL_VMAX) return 0;
  if (v >= FRESNEL_VMAX) return 1;
  const tbl = buildFresnelTable();
  const f = ((v + FRESNEL_VMAX) / (2 * FRESNEL_VMAX)) * (FRESNEL_N - 1);
  const i = Math.max(0, Math.min(FRESNEL_N - 2, Math.floor(f)));
  const t = f - i;
  return tbl[i] * (1 - t) + tbl[i + 1] * t;
}

let fresnelPatCache: Pattern2D | null = null;
/**
 * Shape-aware shape Fresnel near-field pattern on the observation screen.
 * Uses the circular Fresnel number N = R^2/(lambda z) and knife-edge Fresnel
 * integrals across each aperture boundary so slit -> vertical band, circle -> disk
 * with rings, polygon -> polygon image with edge fringes. Cached by parameters.
 */
function fresnelPattern2D(kind: "slit" | "circle" | "polygon", sides: number, Rmm: number, lamNm: number, zM: number): Pattern2D {
  const key = `fres|${kind}|${sides}|${Rmm.toFixed(3)}|${lamNm.toFixed(1)}|${zM.toFixed(3)}`;
  if (fresnelPatCache && fresnelPatCache.key === key) return fresnelPatCache;
  const w = 150, h = 112;
  const a = Math.max(0.00005, Rmm * 1e-3);
  const lam = lamNm * 1e-9;
  const z = Math.max(0.01, zM);
  const fres = Math.sqrt(lam * z);
  const win = Math.max(1.36 * a, 0.95 * fres);
  const kEdge = Math.sqrt(2 / (lam * z));
  const N = (a * a) / (lam * z);
  const nS = Math.max(3, Math.min(12, Math.round(sides)));
  const data = new Float32Array(w * h);
  let mx = 1e-9;
  for (let y = 0; y < h; y++) {
    const py = (1 - (2 * (y + 0.5)) / h) * win;
    for (let x = 0; x < w; x++) {
      const px = (-1 + (2 * (x + 0.5)) / w) * win;
      let val = 0;
      if (kind === "slit") {
        const f1 = fresnelEdgeFactor(kEdge * (a - px));
        const f2 = fresnelEdgeFactor(kEdge * (a + px));
        val = f1 * f2;
      } else {
        const r = Math.hypot(px, py);
        let boundary = a;
        if (kind === "polygon") {
          const th = Math.atan2(py, px);
          const period = (2 * Math.PI) / nS;
          const seg = ((th % period) + period) % period;
          boundary = (a * Math.cos(Math.PI / nS)) / Math.cos(seg - Math.PI / nS);
        }
        const d = boundary - r;
        val = fresnelEdgeFactor(kEdge * d);
        if (d > 0) {
          const rel = r / Math.max(1e-12, boundary);
          val *= 0.78 + 0.22 * Math.cos(Math.PI * N * rel * rel);
        }
      }
      data[y * w + x] = Math.max(0, val);
      if (val > mx) mx = val;
    }
  }
  for (let i = 0; i < data.length; i++) data[i] = Math.min(1, data[i] / mx);
  fresnelPatCache = { key, w, h, data };
  return fresnelPatCache;
}

function diffractionState(r: any, frac: number, mode: string) {
  const { type, cfg, scan } = parseDiffMode(mode);
  const u = clampNum(frac, 0, 1);
  let lam = r.wavelength_nm, slit = r.slit_width_um, rad = r.aperture_radius_um;
  let sides = Math.max(3, Math.min(12, Math.round(r.polygon_sides ?? 6)));
  let edge = r.polygon_edge_um ?? 10;
  let scrX = 44, L_cm = 38;
  const visualOf = () => (cfg === "polygon" ? edge / (2 * Math.sin(Math.PI / sides)) : rad);
  if (type === "fresnel") {
    const mapped = scan === "size" ? "radius" : scan === "screen" ? "screen" : "wavelength";
    const fs = fresnelScan(
      {
        wavelength_nm: r.wavelength_nm,
        aperture_radius_mm: r.aperture_radius_mm ?? 1,
        distance_m: r.distance_m ?? 1,
      },
      u,
      mapped,
    );
    return {
      type, cfg, scan,
      lam: fs.lam, slit, rad, sides, edge, visualR: visualOf(),
      Rmm: fs.Rmm, z: fs.z, N: fs.N, peak: fs.peak,
      scrX: fs.scrX, L_cm: fs.z * 100,
      theta: [] as number[], I: [] as number[], pattern2d: undefined as any, firstMin: 0,
    };
  }
  if (scan === "wavelength") lam = 400 + 300 * u;
  else if (scan === "screen") { scrX = 30 + 28 * u; L_cm = 26 + 28 * u; }
  else if (cfg === "slit") slit = clampNum(r.slit_width_um * (0.45 + 1.1 * u), 1, 50);
  else if (cfg === "airy") rad = clampNum(r.aperture_radius_um * (0.45 + 1.1 * u), 1, 50);
  else edge = clampNum((r.polygon_edge_um ?? 10) * (0.45 + 1.1 * u), 1, 50);
  const span = r.angle_span_deg;
  const N = 261;
  const theta = Array.from({ length: N }, (_, i) => -span + (2 * span * i) / (N - 1));
  let I: number[];
  if (cfg === "airy") {
    I = theta.map((deg) => {
      const th = (deg * Math.PI) / 180;
      const xq = (2 * Math.PI * rad * Math.sin(th)) / (lam * 1e-3);
      const v = Math.abs(xq) < 1e-8 ? 1 : (2 * besselJ1(xq)) / xq;
      return v * v;
    });
  } else if (cfg === "polygon") {
    I = theta.map((deg) => {
      const th = (deg * Math.PI) / 180;
      const kx = ((2 * Math.PI) / (lam * 1e-3)) * Math.sin(th);
      const [pr, pi] = polygonFT(kx, 0, sides, edge);
      return pr * pr + pi * pi;
    });
  } else {
    I = theta.map((deg) => {
      const th = (deg * Math.PI) / 180;
      const alpha = (Math.PI * slit * Math.sin(th)) / (lam * 1e-3);
      const v = Math.abs(alpha) < 1e-8 ? 1 : Math.sin(alpha) / alpha;
      return v * v;
    });
  }
  const mx = Math.max(1e-12, ...I);
  I = I.map((v) => v / mx);
  const pattern2d = cfg === "slit" ? undefined : buildPattern2D(cfg, lam, rad, sides, edge, span);
  const visualR = visualOf();
  return { type, cfg, scan, lam, slit, rad, sides, edge, Rmm: rad * 1e-3, z: 1, N: 0, peak: 0, scrX, L_cm, theta, I, pattern2d, visualR, firstMin: diffractionFirstMin(theta, I) };
}

function gratingScan(r: any, frac: number, mode = "period") {
  const u = clampNum(frac, 0, 1);
  let lam = r.wavelength_nm, period = r.period_um, slit = r.slit_width_um, scrX = 44, L_cm = 38;
  if (mode === "wavelength") lam = 400 + 300 * u;
  else if (mode === "slit") slit = clampNum(r.slit_width_um * (0.45 + 1.1 * u), 0.2, Math.min(10, period * 0.82));
  else if (mode === "screen") { scrX = 30 + 28 * u; L_cm = 26 + 28 * u; }
  else period = clampNum(r.period_um * (0.72 + 0.56 * u), 1.2, 20);
  slit = Math.min(slit, period * 0.82);
  const Nv = gratingDisplayN(r.n_slits);
  const mMax = Math.max(0, Math.min(Math.round(r.order_max ?? 99), Math.floor((period * 1e3) / lam)));
  const maxOrderDeg = mMax >= 1 ? (Math.asin(Math.min(1, (mMax * lam) / (period * 1e3))) * 180) / Math.PI : 180;
  const span = r.angle_span_deg;
  const N = 300;
  const theta = Array.from({ length: N }, (_, i) => -span + (2 * span * i) / (N - 1));
  let I = theta.map((deg: number) => {
    if (Math.abs(deg) > maxOrderDeg + 0.05) return 0;
    const th = (deg * Math.PI) / 180, sn = Math.sin(th);
    const alpha = (Math.PI * slit * 1e3 * sn) / lam;
    const env = Math.abs(alpha) < 1e-8 ? 1 : (Math.sin(alpha) / alpha) ** 2;
    const beta = (Math.PI * period * 1e3 * sn) / lam;
    const sb = Math.sin(beta);
    const interf = Math.abs(sb) < 1e-7 ? 1 : (Math.sin(Nv * beta) / (Nv * sb)) ** 2;
    return env * interf;
  });
  const mx = Math.max(1e-12, ...I);
  I = I.map((v) => v / mx);
  return { lam, period, slit, scrX, L_cm, Nv, mMax, theta, I };
}

/** Complete grating intensity + single-slit envelope on a fine angular grid, with broadened display peaks. */
function gratingCurves(r: any, sc: any, points = 1601) {
  const span = r.angle_span_deg, N = points;
  const theta = Array.from({ length: N }, (_, i) => -span + (2 * span * i) / (N - 1));
  const Ns = gratingDisplayN(r.n_slits);
  const mMax = Math.max(0, Math.min(Math.round(r.order_max ?? 99), Math.floor((sc.period * 1e3) / sc.lam)));
  const maxOrderDeg = mMax >= 1 ? (Math.asin(Math.min(1, (mMax * sc.lam) / (sc.period * 1e3))) * 180) / Math.PI : 180;
  const I = theta.map((deg: number) => {
    if (Math.abs(deg) > maxOrderDeg + 0.05) return 0;
    const th = (deg * Math.PI) / 180, sn = Math.sin(th);
    const alpha = (Math.PI * sc.slit * sn) / (sc.lam * 1e-3);
    const env = Math.abs(alpha) < 1e-8 ? 1 : (Math.sin(alpha) / alpha) ** 2;
    const beta = (Math.PI * sc.period * sn) / (sc.lam * 1e-3);
    const sb = Math.sin(beta);
    const interf = Math.abs(sb) < 1e-9 ? 1 : (Math.sin(Ns * beta) / (Ns * sb)) ** 2;
    return env * interf;
  });
  const env = theta.map((deg: number) => {
    if (Math.abs(deg) > maxOrderDeg + 0.05) return 0;
    const th = (deg * Math.PI) / 180;
    const alpha = (Math.PI * sc.slit * Math.sin(th)) / (sc.lam * 1e-3);
    return Math.abs(alpha) < 1e-9 ? 1 : (Math.sin(alpha) / alpha) ** 2;
  });
  return { theta, I, env, mMax };
}

function fresnelScan(r: any, frac: number, mode = "screen") {
  const u = clampNum(frac, 0, 1);
  const lam0 = r.wavelength_nm, R0 = r.aperture_radius_mm, z0 = r.distance_m;
  let lam = lam0, Rmm = R0, z = z0;
  if (mode === "wavelength") lam = 400 + 300 * u;
  else if (mode === "radius") Rmm = clampNum(R0 * (0.45 + 1.1 * u), 0.05, 5);
  else z = clampNum(z0 * (0.45 + 1.1 * u), 0.1, 10);
  const N = (Rmm * 1e-3) ** 2 / ((lam * 1e-9) * z);
  const peak = Math.sin((Math.PI * N) / 2) ** 2;
  const scrX = mode === "screen" ? 32 + 24 * u : 44;
  return { lam, Rmm, z, N, peak, scrX };
}

const INSET_CHART_W = 410, INSET_CHART_H = 236;
const INSET_CHART_PAD = { l: 60, r: 16, t: 16, b: 62 };
function insetScanPos(W: number, H: number, lineCount: number) {
  // Text block immediately to the LEFT of the bottom-right inset chart, aligned right AND bottom.
  const blockH = 26 + Math.max(1, lineCount) * 21 + 6;
  return { x: W - INSET_CHART_W - 14 - 18, y: H - 14 - blockH, w: 0, align: "right" as const };
}

function drawScanCard(ctx: CanvasRenderingContext2D, W: number, H: number, title: string, lines: string[], T: any, pos?: { x?: number; y?: number; w?: number; align?: "left" | "right" }) {
  const lineH = 21;
  const h = 26 + lines.length * lineH + 6;
  const w = pos?.w || 372;
  const x = pos?.x ?? W - w - 14, y = pos?.y ?? H - h - 10;
  const right = pos?.align === "right";
  // Transparent text block (no rounded card / border) with a soft halo for legibility.
  ctx.save();
  ctx.shadowColor = "rgba(255,255,255,0.95)";
  ctx.shadowBlur = 5;
  const align = right ? "right" as const : "left" as const;
  const tx = right ? x : x + 12;
  drawStageMath(ctx, title, tx, y + 15, { size: 13, color: T.ink, baseline: "middle", align });
  for (let i = 0; i < lines.length; i++) {
    drawStageMath(ctx, lines[i], tx, y + 36 + i * lineH, { size: 12.5, color: T.body, baseline: "middle", align });
  }
  ctx.restore();
}

let lastDiffMode = "slit";
let lastGratingMode = "period";
let lastMultiMode = "separation";
let lastFresnelMode = "screen";

function multiPatternAt(lam: number, sep: number, slit: number, slits: number, span: number) {
  const N = 300;
  const theta = Array.from({ length: N }, (_, i) => -span + (2 * span * i) / (N - 1));
  const Ns = Math.max(1, Math.round(slits));
  const re: number[] = [], im: number[] = [];
  let I = theta.map((deg: number) => {
    const th = (deg * Math.PI) / 180, sn = Math.sin(th);
    const alpha = (Math.PI * slit * sn) / (lam * 1e-3);
    const env = Math.abs(alpha) < 1e-8 ? 1 : (Math.sin(alpha) / alpha) ** 2;
    const beta = (Math.PI * sep * sn) / (lam * 1e-3);
    const sb = Math.sin(beta);
    const interf = Math.abs(sb) < 1e-7 ? 1 : (Math.sin(Ns * beta) / (Ns * sb)) ** 2;
    let sr = 0, si = 0;
    for (let j = 0; j < Ns; j++) { sr += Math.cos(2 * j * beta); si += Math.sin(2 * j * beta); }
    re.push(sr / Ns); im.push(si / Ns);
    return env * interf;
  });
  const mx = Math.max(1e-12, ...I); I = I.map((v) => v / mx);
  return { theta, I, re, im };
}

function multiSlitScan(r: any, frac: number, mode = "separation") {
  const u = clampNum(frac, 0, 1);
  let lam = r.wavelength_nm, sep = r.separation_um, scrX = 44;
  if (mode === "wavelength") lam = 400 + 300 * u;
  else if (mode === "screen") scrX = 30 + 28 * u;
  else sep = clampNum(r.separation_um * (0.6 + 0.8 * u), 1, 50);
  const span = r.angle_span_deg;
  const pat = multiPatternAt(lam, sep, r.slit_width_um, r.slits, span);
  return { lam, sep, scrX, theta: pat.theta, I: pat.I, re: pat.re, im: pat.im };
}

/** Display slit count for grating multi-beam fringes: fewer effective beams keep narrow orders visible. */
function gratingDisplayN(n: number): number {
  return Math.min(10, Math.max(5, Math.round(n / 150)));
}

/** Build a family of monochromatic intensities over the visible band to tint the screen white. */
function whiteSpectrum(
  kind: "multi" | "grating", r: any,
  override?: { sep?: number; period?: number; slit?: number; spanDeg?: number },
): Array<{ nm: number; I: number[] }> {
  const span = override?.spanDeg ?? r.angle_span_deg, N = 300;
  const theta = Array.from({ length: N }, (_, i) => -span + (2 * span * i) / (N - 1));
  const out: Array<{ nm: number; I: number[] }> = [];
  const Ns = r.slits;
  const Nv = gratingDisplayN(r.n_slits);
  const sepUm = override?.sep ?? r.separation_um;
  const periodUm = override?.period ?? r.period_um;
  const slitUm = override?.slit ?? r.slit_width_um;
  for (let lam = 400; lam <= 700; lam += 4) {
    let I = theta.map((deg: number) => {
      const th = (deg * Math.PI) / 180, sn = Math.sin(th);
      if (kind === "multi") {
        const beta = (Math.PI * sepUm * 1e3 * sn) / lam;
        const sb = Math.sin(beta);
        const alpha = (Math.PI * slitUm * 1e3 * sn) / lam;
        const env = Math.abs(alpha) < 1e-8 ? 1 : (Math.sin(alpha) / alpha) ** 2;
        return env * (Math.abs(sb) < 1e-7 ? 1 : (Math.sin(Ns * beta) / (Ns * sb)) ** 2);
      }
      const mMax = Math.min(Math.round(r.order_max ?? 99), Math.floor((periodUm * 1e3) / lam));
      if (mMax >= 1) {
        const cut = (Math.asin(Math.min(1, (mMax * lam) / (periodUm * 1e3))) * 180) / Math.PI;
        if (Math.abs(deg) > cut + 0.05) return 0;
      }
      const alpha = (Math.PI * slitUm * 1e3 * sn) / lam;
      const env = Math.abs(alpha) < 1e-8 ? 1 : (Math.sin(alpha) / alpha) ** 2;
      const beta = (Math.PI * periodUm * 1e3 * sn) / lam;
      const sb = Math.sin(beta);
      const interf = Math.abs(sb) < 1e-7 ? 1 : (Math.sin(Nv * beta) / (Nv * sb)) ** 2;
      return env * interf;
    });
    const mx = Math.max(1e-12, ...I);
    I = I.map((v) => v / mx);
    out.push({ nm: lam, I });
  }
  return out;
}

export const multiSlitAdapter: ViewAdapter<any> = {
  duration: 4.2,
  timeLabel: "扫描参数",
  defaultMode: "separation",
  modes: [{ id: "mono", label: "单色光" }, { id: "separation", label: "缝距扫描" }, { id: "wavelength", label: "波长扫描" }, { id: "screen", label: "屏距扫描" }, { id: "white", label: "白光" }],
  run: (p) => runModel("multi", { wavelength_nm: p.wavelength_nm, separation_um: p.separation_um, slit_width_um: p.slit_width_um, slits: p.slits, angle_span_deg: p.angle_span_deg, samples: p.samples }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    lastMultiMode = s.mode || "separation";
    const white = lastMultiMode.startsWith("white");
    const axis = white ? (lastMultiMode.split(":")[1] || "separation") : lastMultiMode;
    const sc = multiSlitScan(r, s.frac, axis);
    // While scanning screen distance, keep the physical screen width fixed: the
    // angular span visible across the screen scales as 1/L, so fringes visibly
    // expand when the screen moves farther away and contract when it moves closer.
    const screenScan = axis === "screen";
    const spanT = screenScan ? r.angle_span_deg * (44 / sc.scrX) : r.angle_span_deg;
    const texPat = screenScan ? multiPatternAt(sc.lam, sc.sep, r.slit_width_um, r.slits, spanT) : null;
    const Itex = texPat ? texPat.I : sc.I;
    const spec = white ? whiteSpectrum("multi", r, { sep: sc.sep, spanDeg: spanT }) : undefined;
    opticsScene3(ctx, W, H, Itex, sc.lam, r.slits, T, false, { scrX: sc.scrX, duty: clampNum(0.5 * (r.slit_width_um / Math.max(1e-6, r.separation_um)) * (r.separation_um / sc.sep), 0.16, 0.65), white: spec, fitTall: true, orbitKey: "multi-slit-interference" });
    if (white) {
      drawScanCard(ctx, W, H, "白光多缝干涉 · 多波长叠加", [
        `d=${sc.sep.toFixed(2)}\\ \\mu\\text{m},\\quad N=${r.slits}`,
        `\\lambda:\\ 400\\to700\\ \\text{nm}`,
      ], T, insetScanPos(W, H, 2));
    } else {
      drawScanCard(ctx, W, H, "参数扫描 · 缝距 / 波长 / 观察距离", [
        `d=${sc.sep.toFixed(2)}\\ \\mu\\text{m},\\quad \\lambda=${sc.lam.toFixed(0)}\\ \\text{nm}`,
      ], T, insetScanPos(W, H, 1));
    }
  },
  charts(r, s, T) {
    const raw = s.mode || "separation";
    const white = raw.startsWith("white");
    const axis = white ? (raw.split(":")[1] || "separation") : raw;
    const sc = multiSlitScan(r, s.frac, axis);
    if (white) {
      const spec = whiteSpectrum("multi", r, { sep: sc.sep });
      const span = r.angle_span_deg, N = spec[0].I.length;
      const theta = Array.from({ length: N }, (_, i) => -span + (2 * span * i) / (N - 1));
      const sum = new Array<number>(N).fill(0);
      for (const sp of spec) for (let i = 0; i < N; i++) sum[i] += sp.I[i];
      const mx = Math.max(1e-12, ...sum);
      const I = sum.map((v) => v / mx);
      return [
        { title: "多缝干涉强度", hint: "", series: [{ x: theta, y: I, color: T.speed, width: 1.6, fill: "rgba(59,130,246,0.12)" }], opts: { xLabel: "\\theta°", yLabel: "I/I_0", legend: false, yMin: 0, yMax: 1.05, pad: INSET_CHART_PAD } },
      ] as any;
    }
    return [
      { title: "多缝干涉强度", hint: "", series: [{ x: sc.theta, y: sc.I, color: T.speed, width: 1.6, fill: "rgba(59,130,246,0.12)" }], opts: { xLabel: "\\theta°", yLabel: "I/I_0", legend: false, yMin: 0, yMax: 1.05, pad: INSET_CHART_PAD } },
    ] as any;
  },
  readouts(r) {
    return [{ label: "干涉条纹角间距", value: r.fringe_spacing_rad.toFixed(6), unit: "rad", accent: true }, { label: "中心强度", value: r.central_intensity.toFixed(4), unit: "" }, { label: "最大强度", value: r.max_intensity.toFixed(4), unit: "" }, { label: "最小强度", value: r.min_intensity.toFixed(4), unit: "" }, { label: "缝数", value: String(r.slits), unit: "条" }, { label: "采样点", value: String(r.samples), unit: "点" }];
  },
  cursorLabel: (r, frac) => {
    void frac;
    const raw = lastMultiMode;
    const white = raw.startsWith("white");
    const axis = white ? (raw.split(":")[1] || "separation") : raw;
    if (axis === "wavelength") return "400–700 nm";
    if (axis === "screen") return "26–54 cm";
    const lo = clampNum(r.separation_um * 0.6, 1, 50), hi = clampNum(r.separation_um * 1.4, 1, 50);
    return `${lo.toFixed(1)}–${hi.toFixed(1)} μm`;
  },
};

export const diffractionAdapter: ViewAdapter<any> = {
  duration: 5.0,
  timeLabel: "参数扫描",
  defaultMode: "fraunhofer:slit:size",
  modes: [
    { id: "scan:size", label: "尺寸扫描" },
    { id: "scan:wavelength", label: "波长扫描" },
    { id: "scan:screen", label: "屏距扫描" },
  ],
  run: async (p) => {
    const [diff, fres] = await Promise.all([
      runModel("diffraction", {
        wavelength_nm: p.wavelength_nm, slit_width_um: p.slit_width_um, aperture_radius_um: p.aperture_radius_um,
        polygon_sides: p.polygon_sides ?? 6, polygon_edge_um: p.polygon_edge_um ?? 10,
        angle_span_deg: p.angle_span_deg, samples: p.samples,
      }),
      runModel("fresnel", {
        wavelength_nm: p.wavelength_nm,
        aperture_radius_mm: p.aperture_radius_mm ?? 1,
        distance_m: p.distance_m ?? 1,
        scan_points: p.scan_points ?? 201,
      }),
    ]);
    return { ...diff, fresnel: fres };
  },
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    lastDiffMode = s.mode || "fraunhofer:slit:size";
    const sc = diffractionState(r, s.frac, lastDiffMode);
    if (sc.type === "fresnel") {
      const shapeKind = sc.cfg === "slit" ? "slit" : sc.cfg === "airy" ? "circle" : "polygon";
      const pat = fresnelPattern2D(shapeKind, sc.sides, sc.Rmm, sc.lam, sc.z);
      opticsScene3(ctx, W, H, [], sc.lam, 1, T, shapeKind === "circle", {
        shape: shapeKind,
        apertureR: clampNum(0.48 + 0.16 * sc.Rmm, 0.52, 1.38),
        apertureFrac: clampNum(0.10 + 0.11 * sc.Rmm, 0.16, 0.56),
        polygonSides: sc.sides,
        scrX: sc.scrX,
        pattern2d: pat,
        fitTall: true,
        pulse: s.frac,
        orbitKey: "diffraction-aperture",
      });
      const kindText = shapeKind === "circle" ? `圆孔,R=${sc.Rmm.toFixed(2)}` : shapeKind === "polygon" ? `正${sc.sides}边形,R=${sc.Rmm.toFixed(2)}` : `单缝,R=${sc.Rmm.toFixed(2)}`;
      drawScanCard(ctx, W, H, "菲涅尔衍射 · 孔径/波长/观察距离", [
        `${kindText}\\ \\text{mm},\\quad \\lambda=${sc.lam.toFixed(0)}\\ \\text{nm}`,
        `z=${sc.z.toFixed(2)}\\ \\text{m},\\quad N=${sc.N.toFixed(2)}`,
      ], T, insetScanPos(W, H, 2));
      return;
    }
    const isSlit = sc.cfg === "slit";
    opticsScene3(ctx, W, H, isSlit ? sc.I : [], sc.lam, 1, T, !isSlit, {
      scrX: sc.scrX,
      apertureFrac: clampNum((sc.slit * 1.2) / 50, 0.22, 0.56),
      apertureR: clampNum(sc.visualR / 20, 0.55, 1.35),
      shape: isSlit ? "slit" : sc.cfg === "airy" ? "circle" : "polygon",
      polygonSides: sc.sides,
      pattern2d: sc.pattern2d,
      fitTall: true,
      pulse: s.frac,
      orbitKey: "diffraction-aperture",
    });
    const title = sc.cfg === "airy" ? "参数扫描 · 孔径 / 波长 / 观察距离" : sc.cfg === "polygon" ? "参数扫描 · 边数/边长 / 波长 / 观察距离" : "参数扫描 · 缝宽 / 波长 / 观察距离";
    const lines = sc.cfg === "airy"
      ? [`R=${sc.rad.toFixed(1)}\\ \\mu\\text{m},\\quad \\lambda=${sc.lam.toFixed(0)}\\ \\text{nm}`, `L=${sc.L_cm.toFixed(0)}\\ \\text{cm}`]
      : sc.cfg === "polygon"
        ? [`N=${sc.sides},\\quad s=${sc.edge.toFixed(1)}\\ \\mu\\text{m}`, `\\lambda=${sc.lam.toFixed(0)}\\ \\text{nm},\\quad L=${sc.L_cm.toFixed(0)}\\ \\text{cm}`]
        : [`a=${sc.slit.toFixed(1)}\\ \\mu\\text{m},\\quad \\lambda=${sc.lam.toFixed(0)}\\ \\text{nm}`, `L=${sc.L_cm.toFixed(0)}\\ \\text{cm}`];
    drawScanCard(ctx, W, H, title, lines, T, insetScanPos(W, H, lines.length));
  },
  charts(r, s, T) {
    const sc = diffractionState(r, s.frac, s.mode || "fraunhofer:slit:size");
    if (sc.type === "fresnel") {
      const Rm = sc.Rmm * 1e-3, lamM = sc.lam * 1e-9;
      const zmin = (Rm * Rm) / (lamM * 6.0), zmax = (Rm * Rm) / (lamM * 0.2);
      const M = 241;
      const zs = Array.from({ length: M }, (_, i) => zmin + ((zmax - zmin) * i) / (M - 1));
      const Is = zs.map((z) => {
        const n = (Rm * Rm) / (lamM * z);
        return 4 * Math.sin((Math.PI * n) / 2) ** 2;
      });
      const Nhere = (Rm * Rm) / (lamM * sc.z);
      const Ihere = 4 * Math.sin((Math.PI * Nhere) / 2) ** 2;
      const kindName = sc.cfg === "airy" ? "圆孔" : sc.cfg === "polygon" ? `正${sc.sides}边形孔` : "单缝";
      const hint = `${kindName}菲涅尔轴上分布（随${sc.scan === "wavelength" ? "波长" : sc.scan === "size" ? "孔径" : "观察距离"}变化）`;
      return [
        {
          title: "轴上强度随距离",
          hint,
          series: [{ x: zs, y: Is, color: T.speed, width: 1.5 }],
          opts: {
            xLabel: "z\\,/\\,\\text{m}", yLabel: "I/I_{\\text{free}}", yLabelScale: 0.8,
            legend: false, yMin: 0, yMax: 4.2, markerX: sc.z, markerY: Ihere, pad: INSET_CHART_PAD,
          },
        },
      ] as any;
    }
    const col = sc.cfg === "slit" ? T.speed : sc.cfg === "airy" ? T.external : T.energy;
    const title = sc.cfg === "airy" ? "光强分布 · 圆孔 Airy 斑" : sc.cfg === "polygon" ? `光强分布 · 正 ${sc.sides} 边形孔` : "光强分布 · 单缝衍射";
    const scanName = sc.scan === "wavelength" ? "波长" : sc.scan === "screen" ? "观察距离" : sc.cfg === "slit" ? "缝宽" : sc.cfg === "airy" ? "孔径" : "边长";
    return [
      {
        title,
        hint: `完整分布随${scanName}同步变化`,
        series: [{ x: sc.theta, y: sc.I, color: col, width: 1.7 }],
        opts: { xLabel: "\\theta°", yLabel: "I/I_0", legend: false, yMin: 0, yMax: 1.05, pad: INSET_CHART_PAD },
      },
    ] as any;
  },
  readouts(r, state) {
    const sc = diffractionState(r, state?.frac ?? 0, state?.mode ?? "fraunhofer:slit:size");
    const deg = (v: number) => (v * 180) / Math.PI;
    if (sc.type === "fresnel") {
      return [
        { label: "衍射类型", value: "菲涅尔", unit: "", accent: true },
        { label: "孔径种类", value: sc.cfg === "airy" ? `圆孔 R=${sc.Rmm.toFixed(2)} mm` : sc.cfg === "polygon" ? `正 ${sc.sides} 边形 R=${sc.Rmm.toFixed(2)} mm` : `单缝半宽 R=${sc.Rmm.toFixed(2)} mm`, unit: "" },
        { label: "等效菲涅尔数 $N$", value: sc.N.toFixed(4), unit: "" },
        { label: "半波带数（取整）", value: String(Math.floor(sc.N)), unit: "带" },
        { label: "当前波长", value: sc.lam.toFixed(0), unit: "nm" },
        { label: "当前观察距离", value: sc.z.toFixed(3), unit: "m" },
      ];
    }
    if (sc.cfg === "airy") {
      const first = deg(Math.asin(Math.min(0.999, (1.22 * sc.lam * 1e-3) / (2 * sc.rad))));
      const half = 1.616339 / (2 * (Math.PI * sc.rad) / (sc.lam * 1e-3));
      return [
        { label: "构型", value: "圆孔 Airy", unit: "", accent: true },
        { label: "圆孔第一暗环", value: first.toFixed(3), unit: "°" },
        { label: "中央斑半高半角", value: deg(Math.asin(Math.min(0.999, half))).toFixed(3), unit: "°" },
        { label: "当前孔径半径", value: sc.rad.toFixed(1), unit: "μm" },
        { label: "当前波长", value: sc.lam.toFixed(0), unit: "nm" },
        { label: "观察半角", value: r.angle_span_deg.toFixed(0), unit: "°" },
      ];
    }
    if (sc.cfg === "polygon") {
      return [
        { label: "构型", value: `正 ${sc.sides} 边形`, unit: "", accent: true },
        { label: "当前边长", value: sc.edge.toFixed(1), unit: "μm" },
        { label: "横切第一极小", value: sc.firstMin.toFixed(3), unit: "°" },
        { label: "当前波长", value: sc.lam.toFixed(0), unit: "nm" },
        { label: "观察半角", value: r.angle_span_deg.toFixed(0), unit: "°" },
        { label: "采样点", value: String(r.samples), unit: "点" },
      ];
    }
    const first = deg(Math.asin(Math.min(0.999, (sc.lam * 1e-3) / sc.slit)));
    return [
      { label: "构型", value: "单缝", unit: "", accent: true },
      { label: "单缝第一极小", value: first.toFixed(3), unit: "°" },
      { label: "当前缝宽", value: sc.slit.toFixed(1), unit: "μm" },
      { label: "当前波长", value: sc.lam.toFixed(0), unit: "nm" },
      { label: "观察半角", value: r.angle_span_deg.toFixed(0), unit: "°" },
      { label: "采样点", value: String(r.samples), unit: "点" },
    ];
  },
  cursorLabel: (r) => {
    const { type, cfg, scan } = parseDiffMode(lastDiffMode);
    if (type === "fresnel") {
      if (scan === "wavelength") return "400–700 nm";
      if (scan === "screen") {
        const lo = clampNum((r.distance_m ?? 1) * 0.45, 0.1, 10), hi = clampNum((r.distance_m ?? 1) * 1.55, 0.1, 10);
        return `${lo.toFixed(2)}–${hi.toFixed(2)} m`;
      }
      const lo = clampNum((r.aperture_radius_mm ?? 1) * 0.45, 0.05, 5), hi = clampNum((r.aperture_radius_mm ?? 1) * 1.55, 0.05, 5);
      return `${lo.toFixed(2)}–${hi.toFixed(2)} mm`;
    }
    if (scan === "wavelength") return "400–700 nm";
    if (scan === "screen") return "26–54 cm";
    if (cfg === "airy") {
      const lo = clampNum(r.aperture_radius_um * 0.45, 1, 50), hi = clampNum(r.aperture_radius_um * 1.55, 1, 50);
      return `${lo.toFixed(1)}–${hi.toFixed(1)} μm`;
    }
    if (cfg === "polygon") {
      const base = r.polygon_edge_um ?? 10;
      const lo = clampNum(base * 0.45, 1, 50), hi = clampNum(base * 1.55, 1, 50);
      return `${lo.toFixed(1)}–${hi.toFixed(1)} μm`;
    }
    const lo = clampNum(r.slit_width_um * 0.45, 1, 50), hi = clampNum(r.slit_width_um * 1.55, 1, 50);
    return `${lo.toFixed(1)}–${hi.toFixed(1)} μm`;
  },
};

export const gratingAdapter: ViewAdapter<any> = {
  duration: 5.0,
  timeLabel: "光栅常数扫描",
  defaultMode: "period",
  modes: [{ id: "mono", label: "单色光" }, { id: "period", label: "光栅常数扫描" }, { id: "wavelength", label: "波长扫描" }, { id: "slit", label: "缝宽扫描" }, { id: "screen", label: "屏距扫描" }, { id: "white", label: "白光" }],
  run: (p) => runModel("grating", { wavelength_nm: p.wavelength_nm, period_um: p.period_um, slit_width_um: p.slit_width_um, n_slits: p.n_slits, order_max: p.order_max, angle_span_deg: p.angle_span_deg, samples: p.samples }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    lastGratingMode = s.mode || "period";
    const white = lastGratingMode.startsWith("white");
    const axis = white ? (lastGratingMode.split(":")[1] || "period") : lastGratingMode;
    const sc = gratingScan(r, s.frac, axis);
    const nVis = Math.min(9, Math.max(5, Math.round(r.n_slits / 100)));
    const spec = white ? whiteSpectrum("grating", r, { period: sc.period, slit: sc.slit }) : undefined;
    opticsScene3(ctx, W, H, sc.I, sc.lam, nVis, T, false, {
      scrX: sc.scrX,
      duty: clampNum(sc.slit / sc.period, 0.14, 0.72),
      white: spec,
      fitTall: true,
      orbitKey: "grating-diffraction",
    });
    if (white) {
      drawScanCard(ctx, W, H, "白光光栅光谱 · 多波长色散", [
        `d=${sc.period.toFixed(2)}\\ \\mu\\text{m},\\quad a=${sc.slit.toFixed(2)}\\ \\mu\\text{m}`,
        `N=${r.n_slits},\\quad \\lambda:\\ 400\\to700\\ \\text{nm}`,
      ], T, insetScanPos(W, H, 2));
    } else {
      drawScanCard(ctx, W, H, "参数扫描 · 光栅常数/缝宽/波长/观察距离", [
        `d=${sc.period.toFixed(2)}\\ \\mu\\text{m},\\quad a=${sc.slit.toFixed(2)}\\ \\mu\\text{m}`,
        `\\lambda=${sc.lam.toFixed(0)}\\ \\text{nm},\\quad L=${sc.L_cm.toFixed(0)}\\ \\text{cm}`,
        `N=${r.n_slits}\\ \\text{条}`,
      ], T, insetScanPos(W, H, 3));
    }
  },
  charts(r, s, T) {
    const raw = s.mode || "period";
    const isWhite = raw.startsWith("white");
    const axis = isWhite ? (raw.split(":")[1] || "period") : raw;
    const sc = gratingScan(r, s.frac, axis);
    const { theta, I, env } = gratingCurves(r, sc);
    const hint = isWhite ? "白光多波长叠加分布" : axis === "wavelength" ? "完整分布随波长同步变化" : axis === "slit" ? "完整分布随缝宽同步变化" : axis === "screen" ? "完整分布随屏距同步变化" : "完整分布随光栅常数同步变化";
    return [
      { title: "光栅衍射强度与单缝包络", hint, series: [{ x: theta, y: I, color: T.speed, width: 1.2, label: "多缝衍射" }, { x: theta, y: env, color: T.external, width: 1.7, label: "单缝包络" }], opts: { xLabel: "\\theta°", yLabel: "I/I_0", legend: true, legendScale: 0.6, yMin: 0, yMax: 1.08, pad: INSET_CHART_PAD } },
    ] as any;
  },

  readouts(r) {
    return [{ label: "缝数", value: String(r.n_slits), unit: "条", accent: true }, { label: "缺级", value: r.missing_orders.length ? r.missing_orders.join(", ") : "无", unit: "" }, { label: "主极大级次", value: r.principal_orders.join(", "), unit: "" }, { label: "最大分辨本领", value: String(Math.max(...r.resolving_power)), unit: "" }, { label: "光栅常数", value: r.period_um.toFixed(2), unit: "μm" }, { label: "采样点", value: String(r.samples), unit: "点" }];
  },
  cursorLabel: (r) => {
    const raw = lastGratingMode;
    const isWhite = raw.startsWith("white");
    const axis = isWhite ? (raw.split(":")[1] || "period") : raw;
    if (axis === "wavelength") return "400–700 nm";
    if (axis === "screen") return "26–54 cm";
    if (axis === "slit") {
      const lo = clampNum(r.slit_width_um * 0.45, 0.2, Math.min(10, r.period_um * 0.82));
      const hi = clampNum(r.slit_width_um * 1.55, 0.2, Math.min(10, r.period_um * 0.82));
      return `${lo.toFixed(1)}–${hi.toFixed(1)} μm`;
    }
    const lo = clampNum(r.period_um * 0.72, 1.2, 20), hi = clampNum(r.period_um * 1.28, 1.2, 20);
    return `${lo.toFixed(1)}–${hi.toFixed(1)} μm`;
  },
};

function drawNewtonSchematic(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, nm: number, frac: number, T: any) {
  const [lr, lg, lb] = spectralColor(nm);
  const light = `rgb(${lr},${lg},${lb})`;
  const cx = x + w * 0.48;
  const rx = Math.min(w * 0.37, 235);
  const plateTop = y + h * 0.66;
  const plateH = 24;
  const lensTop = plateTop - Math.max(64, Math.min(92, h * 0.22));
  // Plano-convex lens: flat face on top, convex face down and touching the plate at the centre.
  const yBottom = (xx: number) => {
    const u = Math.max(-1, Math.min(1, (xx - cx) / rx));
    return plateTop - 26 * u * u;
  };
  const lens: Array<[number, number]> = [];
  lens.push([cx - rx, lensTop], [cx + rx, lensTop]);
  for (let k = 0; k <= 44; k++) { const u = 1 - (2 * k) / 44; const xx = cx + u * rx; lens.push([xx, yBottom(xx)]); }
  ctx.save();
  const lgrd = ctx.createLinearGradient(cx - rx, lensTop, cx + rx, plateTop);
  lgrd.addColorStop(0, "rgba(190,220,246,0.86)"); lgrd.addColorStop(0.5, "rgba(228,243,255,0.80)"); lgrd.addColorStop(1, "rgba(140,190,232,0.68)");
  ctx.beginPath(); ctx.moveTo(lens[0][0], lens[0][1]); for (let i = 1; i < lens.length; i++) ctx.lineTo(lens[i][0], lens[i][1]); ctx.closePath();
  ctx.fillStyle = lgrd; ctx.fill(); ctx.strokeStyle = "rgba(55,95,135,0.9)"; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.restore();
  // Flat glass plate with real thickness and bevelled shading.
  ctx.save();
  const pg = ctx.createLinearGradient(0, plateTop, 0, plateTop + plateH);
  pg.addColorStop(0, "rgba(150,198,235,0.55)"); pg.addColorStop(1, "rgba(95,150,205,0.42)");
  ctx.fillStyle = pg; ctx.strokeStyle = "rgba(55,95,135,0.9)"; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(cx - rx - 36, plateTop, 2 * rx + 72, plateH, 4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "rgba(70,120,175,0.23)"; ctx.fillRect(cx - rx - 33, plateTop + plateH - 6, 2 * rx + 66, 4);
  ctx.restore();
  // Air film wedge between convex lens bottom and flat plate (zero thickness at centre, wider at edges).
  ctx.save();
  ctx.beginPath();
  for (let k = 0; k <= 44; k++) { const xx = cx - rx * 0.86 + (1.72 * rx * k) / 44; ctx.lineTo(xx, yBottom(xx)); }
  ctx.lineTo(cx + rx * 0.86, plateTop); ctx.lineTo(cx - rx * 0.86, plateTop); ctx.closePath();
  ctx.fillStyle = "rgba(255,214,102,0.24)"; ctx.fill(); ctx.restore();
  // Two reflecting interfaces highlighted: lens convex lower surface and glass upper surface.
  ctx.save(); ctx.strokeStyle = "rgba(235,125,35,0.98)"; ctx.lineWidth = 3.2; ctx.beginPath();
  for (let k = 0; k <= 44; k++) { const u = 1 - (2 * k) / 44; const xx = cx + u * rx; const yy = yBottom(xx); if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); }
  ctx.stroke();
  ctx.strokeStyle = "rgba(45,115,205,0.98)"; ctx.lineWidth = 3.2; ctx.beginPath();
  ctx.moveTo(cx - rx * 0.9, plateTop); ctx.lineTo(cx + rx * 0.9, plateTop); ctx.stroke(); ctx.restore();
  // Parallel incident rays and the two reflected beams from the two surfaces.
  const rayXs = [-0.74, -0.46, -0.18, 0.18, 0.46, 0.74].map((f) => cx + f * rx);
  for (const xx of rayXs) {
    const yb = yBottom(xx);
    ctx.save();
    ctx.strokeStyle = flowColor(lr, lg, lb, 0.55); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(xx - 18, y + 24); ctx.lineTo(xx, lensTop); ctx.lineTo(xx, yb); ctx.stroke();
    ctx.strokeStyle = "rgba(235,125,35,0.75)"; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(xx, yb); ctx.lineTo(xx - 28, yb - 48); ctx.stroke();
    ctx.strokeStyle = flowColor(lr, lg, lb, 0.5); ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(xx, yb); ctx.lineTo(xx + 10, plateTop); ctx.stroke();
    ctx.strokeStyle = "rgba(45,115,205,0.78)"; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(xx + 10, plateTop); ctx.lineTo(xx + 26, yb - 44); ctx.stroke();
    ctx.restore();
  }
  // Animated wave packets: incident downward, then two reflected upward beams.
  const ph = ((frac % 1) + 1) % 1;
  const inStart = y + 24, inEnd = lensTop;
  const inY = inStart + (inEnd - inStart) * ph;
  ctx.save();
  ctx.fillStyle = flowColor(lr, lg, lb, 0.95);
  ctx.beginPath(); ctx.arc(cx - rx * 0.18, inY, 4.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = flowColor(lr, lg, lb, 0.35); ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(cx - rx * 0.18, Math.max(inStart, inY - 20)); ctx.lineTo(cx - rx * 0.18, inY); ctx.stroke();
  ctx.restore();
  const cyBottom = yBottom(cx - rx * 0.18);
  const p1x = cx - rx * 0.18 - 26 * ph, p1y = cyBottom - 4 - 44 * ph;
  const p2x = cx + rx * 0.18 + 8 + 20 * ph, p2y = plateTop - 4 - 44 * ph;
  ctx.save();
  ctx.fillStyle = "rgba(235,125,35,0.96)"; ctx.beginPath(); ctx.arc(p1x, p1y, 4.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(45,115,205,0.96)"; ctx.beginPath(); ctx.arc(p2x, p2y, 4.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // In-scene labels (the reflection-surface notes live in the top-left legend).
  drawStageMath(ctx, "\\text{入射光}", cx - rx - 4, y + 18, { size: 13.5, color: light });
  drawStageMath(ctx, "\\text{平凸透镜}", cx, lensTop + 24, { size: 14.5, color: T.body, align: "center" });
  drawStageMath(ctx, "\\text{平板玻璃}", cx - rx - 24, plateTop + plateH + 20, { size: 13.5, color: T.body });
  drawStageMath(ctx, "\\text{空气膜}", cx + rx * 0.56, plateTop - 14, { size: 12.5, color: "rgba(150,100,10,0.95)" });
}

function flowColor(r: number, g: number, b: number, a: number) { return `rgba(${r},${g},${b},${a})`; }
function polyFill(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, fill: string, stroke: string, lw = 1.2) {
  ctx.save(); ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  if (stroke !== "none") { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  ctx.restore();
}

function newtonLive(r: any, mode: string, frac: number) {
  const p = r.__p ?? r;
  const u = Math.max(0, Math.min(1, frac));
  let lamNm = Number(p.wavelength_nm ?? r.wavelength_nm);
  let Rmm = Number(p.curvature_radius_mm ?? r.curvature_radius_mm);
  let n = Math.max(1, Number(p.medium_n ?? 1));
  if (mode === "medium") n = 1 + 1.0 * u;
  else if (mode === "wavelength") lamNm = 400 + 300 * u;
  else if (mode === "curvature") Rmm = Rmm * (0.45 + 1.1 * u);
  return { lamNm, Rmm, n };
}

export const newtonAdapter: ViewAdapter<any> = {
  duration: 3.6,
  defaultMode: "medium",
  timeLabel: "参数扫描",
  modes: [
    { id: "medium", label: "介质折射率扫描" },
    { id: "wavelength", label: "波长扫描" },
    { id: "curvature", label: "曲率半径扫描" },
  ],
  run: (p) => runModel("newton", { wavelength_nm: p.wavelength_nm, curvature_radius_mm: p.curvature_radius_mm, max_order: p.max_order, aperture_radius_mm: p.aperture_radius_mm, samples: p.samples }).then((r: any) => {
    r.__p = { wavelength_nm: p.wavelength_nm, curvature_radius_mm: p.curvature_radius_mm, max_order: p.max_order, aperture_radius_mm: p.aperture_radius_mm, medium_n: p.medium_n ?? 1 };
    r.medium_n = p.medium_n ?? 1;
    return r;
  }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const live = newtonLive(r, s.mode || "medium", s.frac);
    renderNewtonThree(ctx, W, H, {
      wavelength_nm: live.lamNm,
      curvature_radius_mm: live.Rmm,
      medium_n: live.n,
      aperture_radius_mm: Number((r.__p ?? r).aperture_radius_mm ?? r.aperture_radius_mm),
      max_order: Number((r.__p ?? r).max_order ?? r.max_order),
      frac: s.frac,
    });
  },
  charts(r, s, T) {
    const live = newtonLive(r, s.mode || "medium", s.frac);
    const p = r.__p ?? r;
    const maxR = Math.max(0.5, Number(p.aperture_radius_mm ?? r.aperture_radius_mm));
    const lamMm = live.lamNm * 1e-6;
    const M = 301;
    const xs = Array.from({ length: M }, (_, i) => (maxR * i) / (M - 1));
    const I = xs.map((rr) => Math.sin((Math.PI * live.n * rr * rr) / Math.max(1e-15, lamMm * live.Rmm)) ** 2);
    return [
      {
        title: "牛顿环反射强度",
        hint: "随介质折射率、波长与曲率半径同步变化",
        series: [{ x: xs, y: I, color: T.speed, width: 1.6, fill: "rgba(59,130,246,0.12)" }],
        opts: { xLabel: "r\\,/\\,\\text{mm}", yLabel: "I/I_0", legend: false, yMin: 0, yMax: 1.05, pad: { l: 62, r: 16, t: 14, b: 52 } },
      },
    ] as any;
  },
  readouts(r, s) {
    const live = newtonLive(r, s?.mode || "medium", s?.frac ?? 0);
    const p = r.__p ?? r;
    const lamMm = live.lamNm * 1e-6;
    const r1 = Math.sqrt(lamMm * live.Rmm / live.n);
    const maxM = Math.floor((Number(p.aperture_radius_mm ?? r.aperture_radius_mm) ** 2) * live.n / (lamMm * live.Rmm));
    return [
      { label: "介质折射率 $n$", value: live.n.toFixed(2), unit: "", accent: true },
      { label: "工作波长", value: live.lamNm.toFixed(1), unit: "nm" },
      { label: "曲率半径 $R$", value: live.Rmm.toFixed(1), unit: "mm" },
      { label: "第 1 暗环半径", value: r1.toFixed(3), unit: "mm" },
      { label: "器件内暗环数", value: String(Math.max(0, Math.min(Math.round(r.max_order), maxM))), unit: "条" },
      { label: "器件半径上限", value: Number(p.aperture_radius_mm ?? r.aperture_radius_mm).toFixed(1), unit: "mm" },
    ];
  },
  cursorLabel: (r, frac, mode) => {
    const live = newtonLive(r, mode || "medium", frac);
    if (mode === "wavelength") return `λ = ${live.lamNm.toFixed(0)} nm`;
    if (mode === "curvature") return `R = ${live.Rmm.toFixed(0)} mm`;
    return `n = ${live.n.toFixed(2)}`;
  },
};

interface JonesCalc {
  input: number; retard: number; fast: number; anal: number;
  exR: number; exI: number; eyR: number; eyI: number;
  intensity: number; total: number;
  stokes: [number, number, number, number];
  psi: number; chi: number;
}

function jonesCalc(p: any, mode: string, frac: number): JonesCalc {
  const u = Math.max(0, Math.min(1, frac));
  const scan = 2 * Math.PI * u;
  let input = ((p.input_angle_deg ?? 0) * Math.PI) / 180;
  let retard = ((p.waveplate_retardance_deg ?? 90) * Math.PI) / 180;
  let fast = ((p.fast_axis_deg ?? 45) * Math.PI) / 180;
  let anal = ((p.analyzer_angle_deg ?? 90) * Math.PI) / 180;
  if (mode === "input") input = scan;
  else if (mode === "axis") fast = scan;
  else if (mode === "retardance") retard = scan;
  else if (mode === "analyzer") anal = scan;
  const amp = 1; // incident polarisation amplitude is fixed to 1
  const ix = amp * Math.cos(input), iy = amp * Math.sin(input);
  const ca = Math.cos(fast), sa = Math.sin(fast);
  const ef = ix * ca + iy * sa;
  const es = -ix * sa + iy * ca;
  // slow component acquires a phase lag exp(-i delta)
  const esR = es * Math.cos(retard), esI = -es * Math.sin(retard);
  const exR = ef * ca - esR * sa, exI = -esI * sa;
  const eyR = ef * sa + esR * ca, eyI = esI * ca;
  const outR = exR * Math.cos(anal) + eyR * Math.sin(anal);
  const outI = exI * Math.cos(anal) + eyI * Math.sin(anal);
  const intensity = outR * outR + outI * outI;
  const S0 = exR * exR + exI * exI + eyR * eyR + eyI * eyI;
  const S1 = exR * exR + exI * exI - eyR * eyR - eyI * eyI;
  // Ex * conj(Ey)
  const cr = exR * eyR + exI * eyI;
  const ci = exI * eyR - exR * eyI;
  const S2 = 2 * cr;
  const S3 = 2 * ci;
  const psi = 0.5 * Math.atan2(S2, S1);
  const chi = 0.5 * Math.asin(Math.max(-1, Math.min(1, S3 / Math.max(1e-12, S0))));
  return { input, retard, fast, anal, exR, exI, eyR, eyI, intensity, total: S0, stokes: [S0, S1, S2, S3], psi, chi };
}

const JONES_SCAN_LABEL: Record<string, string> = {
  input: "入射偏振角",
  axis: "波片快轴角",
  retardance: "波片延迟量",
  analyzer: "检偏角",
};
const JONES_SCAN_SYM: Record<string, string> = {
  input: "\\theta", axis: "\\alpha", retardance: "\\delta", analyzer: "\\beta",
};

export const jonesAdapter: ViewAdapter<any> = {
  duration: 5.0,
  timeLabel: "扫描角",
  defaultMode: "input",
  modes: [
    { id: "input", label: "入射偏振角扫描" },
    { id: "axis", label: "快轴角扫描" },
    { id: "retardance", label: "延迟量扫描" },
    { id: "analyzer", label: "检偏角扫描" },
  ],
  run: async (p) => {
    const r: any = await runModel("jones", {
      input_angle_deg: p.input_angle_deg,
      waveplate_retardance_deg: p.waveplate_retardance_deg,
      fast_axis_deg: p.fast_axis_deg,
      analyzer_angle_deg: p.analyzer_angle_deg,
      input_amplitude: 1,
    });
    return { ...r, __p: p };
  },
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const frac = Math.max(0, Math.min(1, s.frac));
    const p = r.__p ?? {};
    const js = jonesCalc(p, s.mode, frac);
    // ---------- Left: animated 3-D optical-bench schematic (1.3x longer) ----------
    const x0 = 22, x1 = Math.min(W * 0.68, 830);
    const cy = H * 0.55;
    const bx0 = x0 + 58, bx1 = x1 - 34;
    const xPol = bx0 + (bx1 - bx0) * 0.27;
    const xWave = bx0 + (bx1 - bx0) * 0.55;
    const xAna = bx0 + (bx1 - bx0) * 0.80;
    const xScr = bx1;
    const amp = 1;
    const A = Math.min(H * 0.115, 46) * Math.min(1.3, Math.max(0.4, amp));
    ctx.save();
    ctx.fillStyle = "rgba(148,163,184,0.16)";
    ctx.beginPath(); ctx.roundRect(x0, cy + 70, x1 - x0, 8, 4); ctx.fill();
    ctx.strokeStyle = "rgba(148,163,184,0.4)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(bx0, cy); ctx.lineTo(bx1, cy); ctx.stroke();
    ctx.restore();
    // Laser source with glow.
    ctx.save();
    ctx.fillStyle = "rgba(71,85,105,0.95)"; ctx.strokeStyle = "rgba(30,41,59,0.9)"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(x0, cy - 15, 44, 30, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(148,163,184,0.9)"; ctx.beginPath(); ctx.roundRect(x0 + 6, cy - 11, 32, 6, 3); ctx.fill();
    const gg = ctx.createRadialGradient(x0 + 46, cy, 0, x0 + 46, cy, 22);
    gg.addColorStop(0, "rgba(255,70,70,0.9)"); gg.addColorStop(0.4, "rgba(255,120,120,0.35)"); gg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x0 + 46, cy, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ff4d4d"; ctx.beginPath(); ctx.arc(x0 + 46, cy, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    drawStageMath(ctx, "\\text{光源}", x0 + 22, cy - 26, { size: 13, color: T.body, align: "center" });

    const inAng = js.input;
    const anAng = js.anal;
    const psi = js.psi;
    const chi = js.chi;
    const ea = Math.cos(chi), eb = Math.sin(chi);
    const kx = (Math.PI * 2) / 54;
    const waveY = (xa: number, xb: number, fn: (u: number) => number, color: string, width = 2) => {
      if (xb - xa < 4) return;
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = "round"; ctx.beginPath();
      const steps = Math.max(24, Math.round((xb - xa) / 3));
      for (let i = 0; i <= steps; i++) {
        const x = xa + ((xb - xa) * i) / steps;
        const y = cy - fn(x);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke(); ctx.restore();
    };
    const qAt = (x: number) => kx * (x - bx0) - frac * Math.PI * 2 * 2.2;
    const linY = Math.cos(inAng);
    const ampLin = A * Math.max(0.12, Math.abs(linY));
    waveY(bx0, xPol, (x) => ampLin * Math.sin(qAt(x)) * (linY >= 0 ? 1 : -1), "rgba(45,105,205,0.78)");
    waveY(xPol, xWave, (x) => ampLin * Math.sin(qAt(x)) * (linY >= 0 ? 1 : -1), "rgba(45,105,205,0.85)");
    waveY(xWave, xAna, (x) => {
      const q = qAt(x);
      const Y = ea * Math.cos(q) * Math.cos(psi) - eb * Math.sin(q) * Math.sin(psi);
      return A * 0.9 * Y;
    }, "rgba(235,125,35,0.9)", 2.2);
    const outAmp = A * 0.9 * Math.sqrt(Math.max(0, Math.min(1, js.intensity)));
    const linAn = Math.cos(anAng);
    waveY(xAna, xScr, (x) => outAmp * Math.sin(qAt(x) - 0.5) * (linAn >= 0 ? 1 : -1), "rgba(40,160,85,0.92)");
    for (let k = 0; k < 4; k++) {
      const u = ((frac * 1.7 + k / 4) % 1 + 1) % 1;
      const x = bx0 + (bx1 - bx0) * u;
      const py = x < xPol ? ampLin * Math.sin(qAt(x)) : x < xAna ? A * 0.9 * (ea * Math.cos(qAt(x)) * Math.cos(psi) - eb * Math.sin(qAt(x)) * Math.sin(psi)) : outAmp * Math.sin(qAt(x) - 0.5);
      dot(ctx, x, cy - py, 3.2, "rgba(255,255,255,0.9)", "rgba(80,100,125,0.5)");
    }

    const plate = (px: number, angleDeg: number, accent: string, label: string, dual = false) => {
      const rx = 12, ry = Math.min(54, H * 0.12);
      ctx.save();
      ctx.fillStyle = "rgba(100,116,139,0.45)"; ctx.strokeStyle = "rgba(51,65,85,0.6)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(px + 5, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const pg = ctx.createLinearGradient(px - rx, cy - ry, px + rx, cy + ry);
      pg.addColorStop(0, "rgba(226,238,252,0.92)"); pg.addColorStop(0.55, "rgba(186,214,246,0.78)"); pg.addColorStop(1, "rgba(134,173,220,0.75)");
      ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(px, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(51,80,115,0.85)"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.65)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(px - 2.5, cy, rx * 0.58, ry * 0.78, 0, 0, Math.PI * 2); ctx.stroke();
      const t = (angleDeg * Math.PI) / 180;
      const ax = Math.sin(t) * rx * 1.35, ay = Math.cos(t) * ry * 0.88;
      const axis = (color: string, dash: number[] | undefined) => {
        ctx.save(); if (dash) ctx.setLineDash(dash);
        ctx.strokeStyle = color; ctx.lineWidth = 2.6; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(px - ax, cy + ay); ctx.lineTo(px + ax, cy - ay); ctx.stroke(); ctx.restore();
      };
      axis(accent, undefined);
      if (dual) axis("rgba(90,105,125,0.5)", [3, 3]);
      const q = frac * Math.PI * 2;
      let ey: number, ez: number;
      if (px <= xPol) { ey = Math.cos(inAng) * Math.sin(q); ez = Math.sin(inAng) * Math.sin(q); }
      else if (px <= xAna) { ey = ea * Math.cos(q) * Math.cos(psi) - eb * Math.sin(q) * Math.sin(psi); ez = ea * Math.cos(q) * Math.sin(psi) + eb * Math.sin(q) * Math.cos(psi); }
      else { ey = Math.cos(anAng) * Math.sin(q) * Math.sqrt(Math.max(0, js.intensity)); ez = Math.sin(anAng) * Math.sin(q) * Math.sqrt(Math.max(0, js.intensity)); }
      const tipX = px + ez * rx * 1.1, tipY = cy - ey * ry * 0.82;
      ctx.strokeStyle = "rgba(220,60,60,0.9)"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(px, cy); ctx.lineTo(tipX, tipY); ctx.stroke();
      ctx.fillStyle = "rgba(220,60,60,0.95)"; ctx.beginPath(); ctx.arc(tipX, tipY, 3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      drawStageMath(ctx, label, px, cy - ry - 15, { size: 13, color: T.body, align: "center" });
      drawStageMath(ctx, `${angleDeg.toFixed(0)}^{\\circ}`, px, cy + ry + 17, { size: 12, color: accent, align: "center" });
    };
    plate(xPol, (js.input * 180) / Math.PI, "rgba(45,105,205,0.95)", "\\text{起偏器}");
    plate(xWave, (js.fast * 180) / Math.PI, "rgba(235,125,35,0.95)", "\\text{波片}", true);
    plate(xAna, (js.anal * 180) / Math.PI, "rgba(40,160,85,0.95)", "\\text{检偏器}");

    const scrW = 15, scrH = 92;
    const inten = Math.max(0, Math.min(1, js.intensity));
    ctx.save();
    ctx.fillStyle = "rgba(148,163,184,0.45)"; ctx.strokeStyle = "rgba(51,65,85,0.8)"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(xScr + 5, cy - scrH / 2, scrW, scrH, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = `rgba(30,41,59,${0.25 + 0.75 * inten})`;
    ctx.beginPath(); ctx.roundRect(xScr, cy - scrH / 2, scrW, scrH, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = `rgba(255,210,90,${0.15 + 0.8 * inten})`;
    ctx.beginPath(); ctx.roundRect(xScr + 3, cy - scrH / 2 + 4, scrW - 6, scrH - 8, 2); ctx.fill();
    if (inten > 0.03) {
      const dg = ctx.createRadialGradient(xScr + scrW / 2, cy, 0, xScr + scrW / 2, cy, 46 * Math.sqrt(inten) + 8);
      dg.addColorStop(0, `rgba(255,215,100,${0.35 * inten})`); dg.addColorStop(1, "rgba(255,215,100,0)");
      ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(xScr + scrW / 2, cy, 46 * Math.sqrt(inten) + 8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    drawStageMath(ctx, "\\text{探测器}", xScr + 6, cy + scrH / 2 + 18, { size: 12.5, color: T.body, align: "center" });

    // ---------- Top-left legend (no border) ----------
    const lgX = 14, lgY = 10, lgW = 268, lgH = 86;
    ctx.save(); ctx.fillStyle = "rgba(255,255,255,0.62)"; ctx.beginPath(); ctx.roundRect(lgX, lgY, lgW, lgH, 8); ctx.fill(); ctx.restore();
    const lgItems: Array<[string, string, number[]]> = [
      ["输入偏振方向", "rgba(40,100,200,0.9)", [3, 4]],
      ["波片快轴", "rgba(190,80,20,0.95)", [5, 4]],
      ["检偏轴", "rgba(40,150,70,0.9)", [6, 3]],
      ["输出偏振态", T.energy, []],
    ];
    for (let i = 0; i < lgItems.length; i++) {
      const yy = lgY + 18 + i * 18;
      ctx.save(); ctx.strokeStyle = lgItems[i][1]; ctx.lineWidth = i === 3 ? 2.6 : 1.8; ctx.setLineDash(lgItems[i][2]);
      ctx.beginPath(); ctx.moveTo(lgX + 12, yy); ctx.lineTo(lgX + 42, yy); ctx.stroke(); ctx.restore();
      drawStageMath(ctx, `\\text{${lgItems[i][0]}}`, lgX + 50, yy, { size: 12.5, color: T.body, baseline: "middle" });
    }

    // ---------- Right: square output polarization panel, vertically centred ----------
    const panelX = x1 + 8, panelW = W - panelX - 10;
    const side = Math.max(160, Math.min(panelW - 8, H - 34));
    const left = panelX + (panelW - side) / 2, top = 14 + (H - 28 - side) / 2;
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.strokeStyle = "rgba(148,163,184,0.45)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(left, top, side, side, 10); ctx.fill(); ctx.stroke(); ctx.restore();
    drawStageMath(ctx, "\\text{输出偏振椭圆}", left + 18, top + 22, { size: 15.5, color: T.ink, align: "left", baseline: "middle" });
    const cx = left + side / 2;
    const cy2 = top + side * 0.46;
    const R = side * 0.265;
    const psi2 = psi;
    const a = Math.cos(chi), b = Math.sin(chi);
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 160; i++) {
      const th = (i / 160) * Math.PI * 2;
      const ex = a * Math.cos(th), ey = b * Math.sin(th);
      const X = ex * Math.cos(psi2) - ey * Math.sin(psi2);
      const Y = ex * Math.sin(psi2) + ey * Math.cos(psi2);
      pts.push([cx + X * R, cy2 - Y * R]);
    }
    ctx.save(); ctx.strokeStyle = "rgba(148,163,184,0.35)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx - R * 1.16, cy2); ctx.lineTo(cx + R * 1.16, cy2); ctx.moveTo(cx, cy2 - R * 1.16); ctx.lineTo(cx, cy2 + R * 1.16); ctx.stroke(); ctx.restore();
    polyline(ctx, pts, T.energy, 2.4, { alpha: 0.6 });
    const phOut = frac * Math.PI * 2;
    const ex = a * Math.cos(phOut), ey = b * Math.sin(phOut);
    const X = ex * Math.cos(psi2) - ey * Math.sin(psi2);
    const Y = ex * Math.sin(psi2) + ey * Math.cos(psi2);
    const tipX = cx + X * R, tipY = cy2 - Y * R;
    arrow(ctx, cx, cy2, tipX, tipY, T.external, 3.6);
    if (Math.hypot(X, Y) > 0.04) {
      const nrm = Math.hypot(X, Y);
      drawStageMath(ctx, "\\vec E", tipX + (X / nrm) * 14, tipY - (Y / nrm) * 12, {
        size: 17, color: T.external, align: X >= 0 ? "left" : "right", baseline: "middle",
      });
    }
    dot(ctx, tipX, tipY, 5.2, T.external, T.paper);
    dot(ctx, cx, cy2, 3.4, T.ink);
    const line = (deg: number, color: string, dash: number[]) => {
      const t = (deg * Math.PI) / 180;
      ctx.save(); ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(t) * R * 1.2, cy2 + Math.sin(t) * R * 1.2);
      ctx.lineTo(cx + Math.cos(t) * R * 1.2, cy2 - Math.sin(t) * R * 1.2);
      ctx.stroke(); ctx.restore();
    };
    line((js.input * 180) / Math.PI, "rgba(40,100,200,0.4)", [3, 4]);
    line((js.fast * 180) / Math.PI, "rgba(190,80,20,0.7)", [5, 4]);
    line((js.anal * 180) / Math.PI, "rgba(40,150,70,0.6)", [6, 3]);
    // Numeric legend inside the square, lower-left corner (no transmitted-intensity bar).
    const stat: Array<[string, string]> = [
      ["输出总强度", js.total.toFixed(4)],
      ["椭圆率角", `${((chi * 180) / Math.PI).toFixed(2)}^{\\circ}`],
      ["偏振取向角", `${((psi * 180) / Math.PI).toFixed(2)}^{\\circ}`],
      ["Stokes S_3/S_0", (js.stokes[3] / Math.max(1e-12, js.stokes[0])).toFixed(4)],
      ["当前扫描角", `${((frac * 360)).toFixed(0)}^{\\circ}`],
    ];
    const statX = left + 16, statBottom = top + side - 16, statLH = 26.67;
    ctx.save();
    ctx.shadowColor = "rgba(255,255,255,0.95)"; ctx.shadowBlur = 4;
    for (let i = 0; i < stat.length; i++) {
      const yy = statBottom - (stat.length - 1 - i) * statLH;
      drawStageMath(ctx, `\\text{${stat[i][0]}}\\text{:}\\ ${stat[i][1]}`, statX, yy, { size: 12, color: T.body, baseline: "middle" });
    }
    ctx.restore();
    void lgW; void lgH;
  },
  charts(r, s, T) {
    const p = r.__p ?? {};
    const f = Math.max(0, Math.min(1, s.frac));
    const N = 121;
    const xs = Array.from({ length: N }, (_, i) => (2 * i) / (N - 1));
    const calc = xs.map((x) => jonesCalc(p, s.mode, x / 2));
    const I = calc.map((c) => c.intensity);
    const s1 = calc.map((c) => c.stokes[1] / Math.max(1e-12, c.stokes[0]));
    const s2 = calc.map((c) => c.stokes[2] / Math.max(1e-12, c.stokes[0]));
    const s3 = calc.map((c) => c.stokes[3] / Math.max(1e-12, c.stokes[0]));
    const sym = JONES_SCAN_SYM[s.mode] ?? "\\theta";
    const name = JONES_SCAN_LABEL[s.mode] ?? "扫描角";
    const upto = Math.max(2, Math.floor(f * (N - 1)) + 1);
    const reveal = (series: any[]) => [
      ...series.map((sr) => ({ ...sr, label: undefined, width: 1.3, alpha: 0.22 })),
      ...series.map((sr) => ({ ...sr, x: sr.x.slice(0, upto), y: sr.y.slice(0, upto), width: 1.15 })),
    ];
    return [
      { title: "检偏器出射光强", hint: "", series: reveal([{ x: xs, y: I, color: T.speed }]), opts: { xLabel: `${sym}/\\pi`, yLabel: "I/I_0", xMin: 0, xMax: 2, yMin: 0, yMax: 1.05, legend: false, pad: { l: 78, r: 18, t: 16, b: 62 } } },
      { title: "Stokes 参量随扫描变化", hint: "", series: reveal([
        { x: xs, y: s1, color: T.speed, label: "$S_1/S_0$" },
        { x: xs, y: s2, color: T.external, label: "$S_2/S_0$" },
        { x: xs, y: s3, color: T.energy, label: "$S_3/S_0$" },
      ]), opts: { xLabel: `${sym}/\\pi`, yLabel: "S_i/S_0", xMin: 0, xMax: 2, yMin: -1.05, yMax: 1.05, legend: true, pad: { l: 78, r: 18, t: 16, b: 62 } } },
    ] as any;
  },
  readouts(r, state) {
    // Supplied for completeness; the visible legend is drawn inside the lower-left of the polarisation square.
    const js = jonesCalc(r.__p ?? {}, state?.mode ?? "input", state?.frac ?? 0);
    return [
      { label: "出射光强", value: js.intensity.toFixed(4), unit: "", accent: true },
      { label: "输出总强度", value: js.total.toFixed(4), unit: "" },
      { label: "椭圆率角", value: ((js.chi * 180) / Math.PI).toFixed(2), unit: "°" },
      { label: "偏振取向角", value: ((js.psi * 180) / Math.PI).toFixed(2), unit: "°" },
    ];
  },
  cursorLabel: (r, frac) => {
    void r; void frac;
    return "0 → 2π";
  },
};

export const fdtdAdapter: ViewAdapter<any> = {
  duration: 4,
  defaultMode: "snapshots",
  modes: [],
  run: (p) => runModel("fdtd", { eps_r: p.eps_r, n_cells: p.n_cells, steps: p.steps, pulse_width_cells: p.pulse_width_cells }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const n = r.n_cells;
    const nf = Math.max(1, Math.floor(r.snapshots.length / n));
    const ft = Math.max(0, Math.min(1, s.frac)) * (nf - 1);
    const fi = Math.min(nf - 1, Math.floor(ft)), fi2 = Math.min(nf - 1, fi + 1), fw = ft - fi;
    const x0 = 26, x1 = W - 26, top = 26, bottom = H - 28;
    const mid = (top + bottom) / 2, amp = (bottom - top) * 0.43;
    const px = (i: number) => x0 + (i / (n - 1)) * (x1 - x0);
    const xI = px(r.interface_cell);
    ctx.save();
    ctx.fillStyle = "rgba(85,155,215,0.12)"; ctx.fillRect(x0, top, xI - x0, bottom - top);
    ctx.fillStyle = "rgba(225,160,70,0.14)"; ctx.fillRect(xI, top, x1 - xI, bottom - top);
    ctx.strokeStyle = T.border; ctx.lineWidth = 1.3; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(xI, top); ctx.lineTo(xI, bottom); ctx.stroke();
    ctx.setLineDash([3, 5]); ctx.strokeStyle = T.muted; ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.moveTo(x0, mid); ctx.lineTo(x1, mid); ctx.stroke();
    ctx.restore();
    let vmax = 1e-12;
    for (const v of r.snapshots) if (Math.abs(v) > vmax) vmax = Math.abs(v);
    // The selected FDTD snapshot is a real spatial field, not an overlaid
    // curve summary: the background shows vacuum | dielectric.
    const waveA = r.snapshots.slice(fi * n, (fi + 1) * n);
    const waveB = r.snapshots.slice(fi2 * n, (fi2 + 1) * n);
    const wave = waveA.map((v: number, i: number) => v * (1 - fw) + waveB[i] * fw);
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) pts.push([px(i), mid - (wave[i] / vmax) * amp]);
    polyline(ctx, pts, T.speed, 2.5);
    // colour the positive/negative half-cycles lightly around the baseline
    ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = T.speed;
    for (let i = 0; i < n - 1; i++) {
      const a = (wave[i] / vmax) * amp, b = (wave[i + 1] / vmax) * amp;
      if (Math.abs(a) + Math.abs(b) < 1e-6) continue;
      ctx.beginPath(); ctx.moveTo(px(i), mid); ctx.lineTo(px(i), mid - a); ctx.lineTo(px(i + 1), mid - b); ctx.lineTo(px(i + 1), mid); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    drawStageMath(ctx, "\\text{真空}", x0 + 8, top + 18, { size: 14, color: T.body });
    drawStageMath(ctx, "\\text{介质}", xI + 9, top + 18, { size: 14, color: T.body });
    drawStageMath(ctx, "E_z", x0 + 8, H - 8, { size: 13.5, color: T.speed });
  },
  charts(r, s, T) {
    const f = Math.max(0, Math.min(1, s.frac));
    const it = Math.max(0, Math.min(r.time_steps.length - 1, Math.floor(f * (r.time_steps.length - 1))));
    const n = r.n_cells;
    const nf = Math.max(1, Math.floor(r.snapshots.length / n));
    const fi = Math.min(nf - 1, Math.max(0, Math.round(f * (nf - 1))));
    const wave = r.snapshots.slice(fi * n, (fi + 1) * n);
    const cut = Math.max(2, Math.min(n, Math.floor(f * (n - 1)) + 1));
    return [
      { title: "FDTD 时间采样：反射与透射", hint: "显示至当前时刻的演化曲线", series: revealSeries([{ x: r.time_steps, y: r.left_total.map((v: number, i: number) => v - r.left_reference[i]), color: T.speed, width: 1.5, label: "反射场" }, { x: r.time_steps, y: r.right_total, color: T.external, width: 1.3, label: "透射场" }], Math.max(2, it + 1)), opts: { xLabel: "step", yLabel: "E_z", legend: true, markerX: r.time_steps[it] } },
      { title: "当前时刻介质界面两侧场快照", hint: "按当前计算步更新的场快照", series: revealSeries([{ x: r.x_cells, y: wave, color: T.energy, width: 1.2 }], cut), opts: { xLabel: "x / cell", yLabel: "E_z", legend: false, markerX: r.x_cells[cut - 1] } },
    ] as any;
  },
  readouts(r) {
    return [{ label: "反射系数 $r$ 数值", value: r.r_numeric.toFixed(5), unit: "", accent: true }, { label: "Fresnel $r$", value: r.r_fresnel.toFixed(5), unit: "" }, { label: "透射系数 $t$ 数值", value: r.t_numeric.toFixed(5), unit: "" }, { label: "Fresnel $t$", value: r.t_fresnel.toFixed(5), unit: "" }, { label: "$r$ 绝对误差", value: sciLabel(r.r_abs_error, 2), unit: "" }, { label: "相对介电常数", value: r.eps_r.toFixed(2), unit: "" }];
  },
  cursorLabel: (r, frac) => {
    const nf = Math.max(1, Math.floor(r.snapshots.length / r.n_cells));
    const ft = Math.max(0, Math.min(1, frac)) * (nf - 1), fi = Math.floor(ft), fi2 = Math.min(nf - 1, fi + 1);
    const st = (r.snapshot_steps[fi] ?? 0) * (1 - (ft - fi)) + (r.snapshot_steps[fi2] ?? 0) * (ft - fi);
    return `$\\text{step}=${Math.round(st)}$`;
  },
};

export const fresnelAdapter: ViewAdapter<any> = {
  duration: 5.0,
  timeLabel: "扫描参数",
  defaultMode: "screen",
  modes: [{ id: "screen", label: "屏距扫描" }, { id: "wavelength", label: "波长扫描" }, { id: "radius", label: "孔径扫描" }],
  run: (p) => runModel("fresnel", { wavelength_nm: p.wavelength_nm, aperture_radius_mm: p.aperture_radius_mm, distance_m: p.distance_m, scan_points: p.scan_points }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    lastFresnelMode = s.mode || "screen";
    const sc = fresnelScan(r, s.frac, lastFresnelMode);
    const R = clampNum(8.4 * (sc.Rmm / Math.max(0.05, r.aperture_radius_mm)) ** 0.35, 5.0, 11.5);
    const shown = Math.max(1, Math.min(10, Math.ceil(sc.N - 1e-6)));
    opticsScene3(ctx, W, H, [], sc.lam, 1, T, true, {
      circular: true,
      apertureR: clampNum(R / 6.6, 0.42, 1.2),
      scrX: sc.scrX,
      spot: true,
      peak: clampNum(sc.peak, 0, 1),
      zones: shown,
      fitTall: true,
      orbitKey: "fresnel-zones",
    });
    drawScanCard(ctx, W, H, "参数扫描 · 孔径/波长/观察距离", [
      `R=${sc.Rmm.toFixed(2)}\\ \\text{mm},\\quad \\lambda=${sc.lam.toFixed(0)}\\ \\text{nm}`,
      `z=${sc.z.toFixed(2)}\\ \\text{m},\\quad N=${sc.N.toFixed(2)}\\ \\text{带}`,
    ], T, insetScanPos(W, H, 2));
  },
  charts(r, s, T) {
    const md = s.mode || "screen";
    const sc = fresnelScan(r, s.frac, md);
    const Rm = sc.Rmm * 1e-3, lamM = sc.lam * 1e-9;
    const zmin = (Rm * Rm) / (lamM * 6.0), zmax = (Rm * Rm) / (lamM * 0.2);
    const M = 241;
    const zs = Array.from({ length: M }, (_, i) => zmin + ((zmax - zmin) * i) / (M - 1));
    const Is = zs.map((z) => {
      const n = (Rm * Rm) / (lamM * z);
      return 4 * Math.sin((Math.PI * n) / 2) ** 2;
    });
    const Nhere = (Rm * Rm) / (lamM * sc.z);
    const Ihere = 4 * Math.sin((Math.PI * Nhere) / 2) ** 2;
    const hint = md === "wavelength" ? "完整轴上分布随波长同步变化" : md === "radius" ? "完整轴上分布随孔径同步变化" : "完整轴上分布，圆点位置对应观察距离";
    return [
      { title: "轴上强度随距离", hint, series: [{ x: zs, y: Is, color: T.speed, width: 1.5 }], opts: { xLabel: "z\\,/\\,\\text{m}", yLabel: "I/I_{\\text{free}}", yLabelScale: 0.8, legend: false, yMin: 0, yMax: 4.2, markerX: sc.z, markerY: Ihere, pad: INSET_CHART_PAD } },
    ] as any;
  },

  readouts(r) {
    return [{ label: "菲涅尔数 $N$", value: r.fresnel_number.toFixed(4), unit: "", accent: true }, { label: "轴上强度比", value: r.on_axis_intensity_ratio.toFixed(4), unit: "" }, { label: "半波带数（取整）", value: String(r.zone_count_floor), unit: "带" }, { label: "扫描峰值", value: (r.peak_intensity ?? 0).toFixed(4), unit: "" }, { label: "扫描谷值", value: sciLabel(r.min_intensity ?? 0, 2), unit: "" }, { label: "观察距离", value: r.distance_m.toFixed(3), unit: "m" }];
  },
  cursorLabel: (r, frac) => {
    void frac;
    const mode = lastFresnelMode;
    if (mode === "wavelength") return "400–700 nm";
    if (mode === "radius") {
      const lo = clampNum(r.aperture_radius_mm * 0.45, 0.05, 5), hi = clampNum(r.aperture_radius_mm * 1.55, 0.05, 5);
      return `${lo.toFixed(2)}–${hi.toFixed(2)} mm`;
    }
    const lo = clampNum(r.distance_m * 0.45, 0.1, 10), hi = clampNum(r.distance_m * 1.55, 0.1, 10);
    return `${lo.toFixed(2)}–${hi.toFixed(2)} m`;
  },
};

export const whiteAdapter: ViewAdapter<any> = {
  duration: 2,
  defaultMode: "film",
  modes: [{ id: "film", label: "薄膜反射色" }, { id: "grating", label: "光栅光谱" }],
  run: (p) => runModel("white", { film_thickness_nm: p.film_thickness_nm, refractive_index: p.refractive_index, incidence_deg: p.incidence_deg, grating_spacing_um: p.grating_spacing_um, orders: p.orders, samples: p.samples }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    if (s.mode === "film") {
      // The reflected white-light colour of the thin film, one pixel column per
      // wavelength. Brightness is proportional to the Airy reflectance.
      const x0 = 62, x1 = W - 56, y = H * 0.37, bh = Math.min(140, H * 0.34);
      const nb = Math.max(80, Math.round(x1 - x0));
      let maxR = 1e-9;
      for (const v of r.reflectance) if (v > maxR) maxR = v;
      for (let b = 0; b < nb; b++) {
        const f = b / (nb - 1);
        const lam = 380 + 400 * f;
        const fi = f * (r.wavelength_nm.length - 1);
        const lo = Math.max(0, Math.min(r.reflectance.length - 2, Math.floor(fi)));
        const val = r.reflectance[lo] + (r.reflectance[lo + 1] - r.reflectance[lo]) * (fi - lo);
        const bright = Math.pow(Math.max(0, Math.min(1, val / maxR)), 0.75);
        ctx.fillStyle = rgba(lam, 0.04 + 0.94 * bright);
        ctx.fillRect(x0 + (b / nb) * (x1 - x0), y, (x1 - x0) / nb + 1, bh);
      }
      ctx.save(); ctx.strokeStyle = T.border; ctx.lineWidth = 1.2; ctx.strokeRect(x0, y, x1 - x0, bh); ctx.restore();
      drawStageMath(ctx, "\\text{薄膜反射的白光颜色}", (x0 + x1) / 2, y - 12, { size: 15, color: T.body, align: "center" });
      drawStageMath(ctx, "\\lambda\\,:\\,380\\,\\text{nm}\\ \\to\\ 780\\,\\text{nm}", (x0 + x1) / 2, y + bh + 22, { size: 14, color: T.body, align: "center" });
      // Light incident on a thin film slab.
      ctx.save(); ctx.fillStyle = "rgba(140,160,175,0.12)"; ctx.strokeStyle = T.border; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.rect(W * 0.40, H * 0.73, W * 0.20, 8); ctx.fill(); ctx.stroke();
      ctx.restore();
      drawStageMath(ctx, "\\text{白光入射薄膜}", W * 0.5, H * 0.73 + 26, { size: 14, color: T.body, align: "center" });
    } else {
      // Diffraction orders of a white-light grating: coloured lines on a dark
      // angular screen, one row per order.
      const orders = Array.from(new Set<number>(r.grating_order)).sort((a, b) => a - b);
      const top = 214, bottom = H - 26;
      const x0 = 78, x1 = W - 42;
      const maxAng = Math.max(1e-9, r.max_grating_angle_deg);
      ctx.save(); ctx.fillStyle = "#0a111c"; ctx.fillRect(x0, top, x1 - x0, bottom - top); ctx.strokeStyle = T.border; ctx.lineWidth = 1.2; ctx.strokeRect(x0, top, x1 - x0, bottom - top); ctx.restore();
      const rowH = (bottom - top) / Math.max(1, orders.length);
      for (let oi = 0; oi < orders.length; oi++) {
        const order = orders[oi];
        const yy = top + oi * rowH;
        const indices: number[] = [];
        for (let i = 0; i < r.grating_order.length; i++) if (r.grating_order[i] === order) indices.push(i);
        for (let m = 0; m < indices.length; m++) {
          const i = indices[m];
          const xa = x0 + (r.grating_theta_deg[i] / maxAng) * (x1 - x0);
          const xb = m + 1 < indices.length ? x0 + (r.grating_theta_deg[indices[m + 1]] / maxAng) * (x1 - x0) : xa + 2;
          ctx.fillStyle = rgba(r.grating_wavelength_nm[i], 0.95);
          ctx.fillRect(xa, yy + 4, Math.max(1.5, xb - xa + 1), rowH - 8);
        }
        drawStageMath(ctx, `m=${order}`, x0 - 10, yy + rowH / 2, { size: 14, color: T.body, align: "right" });
      }
      drawStageMath(ctx, "\\text{光栅光谱：各衍射级次的白光色散}", W / 2, top - 11, { size: 15, color: T.body, align: "center" });
      drawStageMath(ctx, "\\theta", x1, H - 5, { size: 14, color: T.body });
    }
  },
  charts(r, s, T) {
    const f = Math.max(0, Math.min(1, s.frac));
    const iw = Math.max(0, Math.min(r.wavelength_nm.length - 1, Math.floor(f * (r.wavelength_nm.length - 1))));
    const orders = Array.from(new Set<number>(r.grating_order)).sort((a, b) => a - b);
    const palette = ["#2b7bba", "#e1812c", "#3a923a", "#c03d3e", "#8b6bb8"];
    const fullOrder = orders.map((o: number, k: number) => ({
      x: r.grating_wavelength_nm.filter((_: number, i: number) => r.grating_order[i] === o),
      y: r.grating_theta_deg.filter((_: number, i: number) => r.grating_order[i] === o),
      color: palette[k % palette.length], width: 1.3,
    }));
    const lamMin = Math.min(...r.grating_wavelength_nm), lamMax = Math.max(...r.grating_wavelength_nm);
    const lamCut = lamMin + f * (lamMax - lamMin);
    const liveOrder = fullOrder.map((o: { x: number[]; y: number[]; color: string; width: number }) => {
      const k = o.x.findIndex((v: number) => v > lamCut);
      const cnt = k < 0 ? o.x.length : Math.max(0, k);
      return { ...o, x: o.x.slice(0, cnt), y: o.y.slice(0, cnt) };
    });
    return [
      { title: "白光薄膜反射谱", hint: "显示至当前扫描波长的曲线", series: revealScan([{ x: r.wavelength_nm, y: r.reflectance, color: T.energy, width: 1.5 }], f), opts: { xLabel: "\\lambda\\,/\\,\\text{nm}", yLabel: "R", legend: false, markerX: r.wavelength_nm[iw] } },
      { title: "光栅角色散", hint: "显示至当前扫描波长的各级次", series: [...ghostSeries(fullOrder as any), ...liveOrder] as any, opts: { xLabel: "\\lambda\\,/\\,\\text{nm}", yLabel: "\\theta°", legend: false, markerX: lamCut } },
    ] as any;
  },
  readouts(r) {
    return [{ label: "当前膜厚", value: r.film_thickness_nm.toFixed(1), unit: "nm", accent: true }, { label: "膜折射率", value: r.refractive_index.toFixed(2), unit: "" }, { label: "光谱采样点", value: String(r.samples), unit: "点" }, { label: "光栅常数", value: r.grating_spacing_um.toFixed(2), unit: "μm" }, { label: "最大衍射角", value: r.max_grating_angle_deg.toFixed(2), unit: "°" }, { label: "光栅采样点数", value: String(r.grating_samples), unit: "个" }];
  },
};

export const thinFilmAdapter: ViewAdapter<any> = {
  duration: 2.4,
  defaultMode: "spectrum",
  timeLabel: "波长扫描",
  modes: [],
  run: (p) => runModel("thinfilm", { wavelength_nm: p.wavelength_nm, n_substrate: p.n_substrate, n_high: p.n_high, n_low: p.n_low, high_thickness_nm: p.high_thickness_nm, low_thickness_nm: p.low_thickness_nm, pairs: p.pairs, incidence_deg: p.incidence_deg }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const nScan = r.scan_wavelength_nm?.length ?? 1;
    const il = Math.max(0, Math.min(nScan - 1, Math.floor(Math.max(0, Math.min(1, s.frac)) * (nScan - 1))));
    const lamNow = r.scan_wavelength_nm?.[il] ?? r.wavelength_nm;
    const rNow = r.scan_reflectance?.[il] ?? r.reflectance;
    const tNow = r.scan_transmittance?.[il] ?? r.transmittance;
    renderThinFilmThree(ctx, W, H, {
      wavelength_nm: lamNow,
      n_substrate: r.n_substrate,
      n_high: r.n_high,
      n_low: r.n_low,
      high_thickness_nm: r.high_thickness_nm,
      low_thickness_nm: r.low_thickness_nm,
      pairs: r.pairs,
      incidence_deg: r.incidence_deg,
      reflectance: rNow,
      transmittance: tNow,
      frac: s.frac,
    });
    const absorbNow = Math.max(0, 1 - rNow - tNow);
    const optThick = r.pairs * (r.n_high * r.high_thickness_nm + r.n_low * r.low_thickness_nm);
    drawScanCard(ctx, W, H, "参数扫描 · 波长（R / T / A 实时变化）", [
      `\\lambda=${lamNow.toFixed(0)}\\ \\text{nm}\\ (:\\ 400\\to800\\ \\text{nm})`,
      `R=${(rNow * 100).toFixed(1)}\\%,\\quad T=${(tNow * 100).toFixed(1)}\\%,\\quad A=${(absorbNow * 100).toFixed(1)}\\%`,
      `d_H=${r.high_thickness_nm.toFixed(1)},\\ d_L=${r.low_thickness_nm.toFixed(1)}\\ \\text{nm},\\ (HL)^{${Math.round(r.pairs)}}`,
      `n_H=${r.n_high.toFixed(2)},\\ n_L=${r.n_low.toFixed(2)},\\ \\theta_0=${r.incidence_deg.toFixed(0)}^{\\circ}`,
      `\\text{光学厚度 }nd=${optThick.toFixed(0)}\\ \\text{nm}`,
    ], T, insetScanPos(W, H, 5));
  },
  charts(r, s, T) {
    const f = Math.max(0, Math.min(1, s.frac));
    const n = r.scan_wavelength_nm.length;
    const il = Math.max(0, Math.min(n - 1, Math.floor(f * (n - 1))));
    const upto = Math.max(2, Math.floor(f * (n - 1)) + 1);
    const rNow = r.scan_reflectance?.[il] ?? r.reflectance;
    const tNow = r.scan_transmittance?.[il] ?? r.transmittance;
    const spec = [
      { x: r.scan_wavelength_nm, y: r.scan_reflectance, color: T.speed, width: 1.5, label: `R = ${(rNow * 100).toFixed(1)}%` },
      { x: r.scan_wavelength_nm, y: r.scan_transmittance, color: T.external, width: 1.5, label: `T = ${(tNow * 100).toFixed(1)}%` },
    ];
    const series = revealSeries(spec as any, upto);
    return [
      { title: "薄膜反射与透射光谱", hint: "", series, opts: { xLabel: "\\lambda\\,/\\,\\text{nm}", yLabel: "R,\\,T", legend: true, yMin: 0, yMax: 1.02, markerX: r.scan_wavelength_nm[il], pad: { l: 58, r: 18, t: 14, b: 56 } } },
    ] as any;
  },
  readouts(r, state) {
    return [{ label: "设计波长反射率", value: r.reflectance.toFixed(5), unit: "", accent: true }, { label: "透射率", value: r.transmittance.toFixed(5), unit: "" }, { label: "吸收率", value: sciLabel(r.absorptance, 2), unit: "" }, { label: "膜堆周期数", value: String(r.pairs), unit: "对" }, { label: "高/低折射率", value: `${r.n_high.toFixed(2)} / ${r.n_low.toFixed(2)}`, unit: "" }, { label: "入射角", value: `${r.incidence_deg.toFixed(0)} °`, unit: "" }];
  },
  cursorLabel: (r, frac) => {
    const n = r.scan_wavelength_nm?.length ?? 1;
    const i = Math.max(0, Math.min(n - 1, Math.floor(Math.max(0, Math.min(1, frac)) * (n - 1))));
    return `λ = ${r.scan_wavelength_nm[i].toFixed(0)} nm`;
  },
};



function wedgeLive(r: any, mode: string, frac: number) {
  const p = r.__p ?? r;
  const u = Math.max(0, Math.min(1, frac));
  let arc = Number(p.wedge_angle_arcsec ?? r.wedge_angle_arcsec ?? 30);
  let lam = Number(p.wavelength_nm ?? r.wavelength_nm ?? 589.3);
  let n = Math.max(1, Number(p.medium_n ?? 1));
  const Lmm = Number(p.wedge_length_mm ?? r.wedge_length_mm ?? 40);
  if (mode === "wavelength") lam = 400 + 300 * u;
  else if (mode === "medium") n = 1 + 1.0 * u;
  else arc = Math.max(5, Math.min(300, arc * (0.35 + 1.3 * u)));
  const alpha = (arc * Math.PI) / (180 * 3600);
  const dxMm = (lam * 1e-6) / (2 * n * Math.sin(alpha));
  const N = Math.max(0, Math.floor((2 * n * Lmm * Math.tan(alpha)) / (lam * 1e-6) + 0.5));
  const emaxUm = Lmm * Math.tan(alpha) * 1e3;
  return { arc, lam, n, Lmm, alpha, dxMm, N, emaxUm };
}

/** 劈尖等厚干涉：三维玻璃劈尖 + 楔面条纹；劈尖角/波长/折射率均为真实扫描动画。 */
export const wedgeAdapter: ViewAdapter<any> = {
  duration: 4.0,
  timeLabel: "参数扫描",
  defaultMode: "wedge",
  modes: [
    { id: "wedge", label: "劈尖角扫描" },
    { id: "wavelength", label: "波长扫描" },
    { id: "medium", label: "折射率扫描" },
  ],
  run: async (p) => {
    const lam = p.wavelength_nm, arc = p.wedge_angle_arcsec, n = Math.max(1, p.medium_n), Lmm = p.wedge_length_mm;
    const alpha = (arc * Math.PI) / (180 * 3600);
    const dxMm = (lam * 1e-6) / (2 * n * Math.sin(alpha));
    const emaxUm = Lmm * Math.tan(alpha) * 1e3;
    const N = Math.max(0, Math.floor((2 * n * Lmm * Math.tan(alpha)) / (lam * 1e-6) + 0.5));
    return {
      __p: { wavelength_nm: lam, wedge_angle_arcsec: arc, medium_n: n, wedge_length_mm: Lmm },
      wavelength_nm: lam, wedge_angle_arcsec: arc, medium_n: n, wedge_length_mm: Lmm,
      fringe_spacing_mm: dxMm, fringe_count: N, edge_thickness_um: emaxUm,
    };
  },
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const live = wedgeLive(r, s.mode || "wedge", s.frac);
    renderWedgeThree(ctx, W, H, {
      wavelength_nm: live.lam,
      wedge_angle_arcsec: live.arc,
      medium_n: live.n,
      wedge_length_mm: live.Lmm,
      frac: s.frac,
    });
    drawScanCard(ctx, W, H, "参数扫描 · 劈尖角 / 波长 / 折射率", [
      `\\alpha=${live.arc.toFixed(0)}^{\\prime\\prime},\\quad \\lambda=${live.lam.toFixed(1)}\\ \\text{nm}`,
      `n=${live.n.toFixed(2)},\\quad \\Delta x=${live.dxMm.toFixed(3)}\\ \\text{mm}`,
      `\\text{条纹数 }N=${live.N}`,
    ], T, insetScanPos(W, H, 3));
  },
  charts(r, s, T) {
    const live = wedgeLive(r, s.mode || "wedge", s.frac);
    const M = 401;
    const xs = Array.from({ length: M }, (_, i) => (live.Lmm * i) / (M - 1));
    const I = xs.map((x) => Math.sin((2 * Math.PI * live.n * x * Math.tan(live.alpha)) / (live.lam * 1e-6)) ** 2);
    const name = s.mode === "wavelength" ? "波长" : s.mode === "medium" ? "折射率" : "劈尖角";
    return [
      {
        title: "楔面反射光强沿楔长分布",
        hint: `完整分布随${name}同步变化`,
        series: [{ x: xs, y: I, color: T.speed, width: 1.5, fill: "rgba(245,158,11,0.14)" }],
        opts: { xLabel: "x\\,/\\,\\text{mm}", yLabel: "I/I_0", legend: false, yMin: 0, yMax: 1.06, pad: INSET_CHART_PAD },
      },
    ] as any;
  },
  readouts(r, s) {
    const live = wedgeLive(r, s?.mode || "wedge", s?.frac ?? 0);
    return [
      { label: "劈尖角", value: live.arc.toFixed(0), unit: "″", accent: true },
      { label: "介质折射率", value: live.n.toFixed(2), unit: "" },
      { label: "当前波长", value: live.lam.toFixed(1), unit: "nm" },
      { label: "条纹间距", value: live.dxMm.toFixed(3), unit: "mm" },
      { label: "视场内条纹数", value: String(live.N), unit: "条" },
      { label: "劈尖长度", value: live.Lmm.toFixed(0), unit: "mm" },
    ];
  },
  cursorLabel: (r, frac, mode) => {
    const live = wedgeLive(r, mode || "wedge", frac);
    if (mode === "wavelength") return `λ = ${live.lam.toFixed(0)} nm`;
    if (mode === "medium") return `n = ${live.n.toFixed(2)}`;
    return `α = ${live.arc.toFixed(0)}″`;
  },
};
