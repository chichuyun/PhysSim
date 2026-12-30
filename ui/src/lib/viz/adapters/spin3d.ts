/** Small shared perspective-projection toolkit for true 3-D views in the
 * electromagnetism chapters (real slabs, cylinders and perspective floors). */
export type V3 = [number, number, number];

export function cam3(eye: V3, target: V3, focal: number, W: number, H: number) {
  const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const fwd = norm(sub(target, eye));
  const right = norm(cross([0, 1, 0], fwd));
  const up = cross(fwd, right);
  return (p: V3): [number, number] => {
    const r = sub(p, eye), d = dot(r, fwd);
    return [W / 2 + (focal * dot(r, right)) / d, H / 2 - (focal * dot(r, up)) / d];
  };
}

export type Cam3 = ReturnType<typeof cam3>;

export function poly3(ctx: CanvasRenderingContext2D, cam: Cam3, pts: V3[], fill?: string, stroke?: string, lw = 1) {
  if (!pts.length) return;
  ctx.save(); ctx.beginPath();
  const q = cam(pts[0]); ctx.moveTo(q[0], q[1]);
  for (let i = 1; i < pts.length; i++) { const t = cam(pts[i]); ctx.lineTo(t[0], t[1]); }
  if (fill) { ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.stroke(); }
  ctx.restore();
}

export function line3(ctx: CanvasRenderingContext2D, cam: Cam3, a: V3, b: V3, color: string, lw = 1, dash?: number[]) {
  const p = cam(a), q = cam(b);
  ctx.save(); if (dash) ctx.setLineDash(dash);
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); ctx.restore();
}

export function arrow3(ctx: CanvasRenderingContext2D, cam: Cam3, a: V3, b: V3, color: string, lw = 1.4) {
  const p = cam(a), q = cam(b);
  const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
  if (l < 1) return;
  const ux = dx / l, uy = dy / l, hl = Math.min(7, l * 0.42);
  ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = lw; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0] - ux * hl * 0.7, q[1] - uy * hl * 0.7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(q[0] - ux * hl - uy * hl * 0.48, q[1] - uy * hl + ux * hl * 0.48);
  ctx.lineTo(q[0] - ux * hl + uy * hl * 0.48, q[1] - uy * hl - ux * hl * 0.48); ctx.closePath(); ctx.fill(); ctx.restore();
}

export function dot3(ctx: CanvasRenderingContext2D, cam: Cam3, p: V3, r: number, color: string, glow = 0, ring?: string) {
  const q = cam(p);
  ctx.save();
  if (glow > 0) {
    const g = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], r + glow);
    g.addColorStop(0, color); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q[0], q[1], r + glow, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2); ctx.fill();
  if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = 1; ctx.stroke(); }
  ctx.restore();
}

export function groundGrid3(ctx: CanvasRenderingContext2D, cam: Cam3, y: number, x0: number, x1: number, z0: number, z1: number, nx = 8, nz = 6) {
  for (let i = 0; i <= nx; i++) line3(ctx, cam, [x0 + (x1 - x0) * i / nx, y, z0], [x0 + (x1 - x0) * i / nx, y, z1], "rgba(120,135,155,0.14)", 0.8);
  for (let j = 0; j <= nz; j++) line3(ctx, cam, [x0, y, z0 + (z1 - z0) * j / nz], [x1, y, z0 + (z1 - z0) * j / nz], "rgba(120,135,155,0.14)", 0.8);
}

/** Solid rectangular slab with visible thickness. */
export function slab3(ctx: CanvasRenderingContext2D, cam: Cam3, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, front: string, side: string, top: string, stroke: string) {
  poly3(ctx, cam, [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], side, stroke, 1);
  poly3(ctx, cam, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], top, stroke, 1);
  poly3(ctx, cam, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], side, stroke, 1);
  poly3(ctx, cam, [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], front, stroke, 1.2);
}

/** Hollow-looking cylinder along the x axis with a translucent outer wall. */
export function cylX3(ctx: CanvasRenderingContext2D, cam: Cam3, x0: number, x1: number, radius: number, fill: string, stroke: string, lw = 1.2, seg = 28) {
  const ring = (x: number): V3[] => Array.from({ length: seg + 1 }, (_, i) => {
    const a = (i / seg) * Math.PI * 2;
    return [x, radius * Math.sin(a), radius * Math.cos(a)];
  });
  const r0 = ring(x0), r1 = ring(x1);
  for (let i = 0; i < seg; i++) {
    const shade = 0.5 + 0.5 * Math.cos((i / seg) * Math.PI * 2 - 0.65);
    poly3(ctx, cam, [r0[i], r0[i + 1], r1[i + 1], r1[i]], fill.replace("A", String(0.08 + 0.12 * shade)), undefined, 0);
  }
  for (let i = 0; i < seg; i++) {
    line3(ctx, cam, r0[i], r0[i + 1], stroke, lw);
    line3(ctx, cam, r1[i], r1[i + 1], stroke, lw * 0.75);
  }
  for (let i = 0; i < seg; i += Math.max(1, Math.floor(seg / 8))) line3(ctx, cam, r0[i], r1[i], stroke, lw * 0.55);
}
