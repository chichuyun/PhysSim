export interface SpringOpts {
  r1?: number;
  r2?: number;
  gap?: number;
  coils?: number;
  amp?: number;
  loop?: number;
  color?: string;
  width?: number;
  alpha?: number;
}

/** Smooth helical side-view spring between two circular bodies (any direction). */
export function drawSpringBetween(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  opts: SpringOpts = {},
) {
  const { r1 = 0, r2 = 0, gap = 3, coils = 12, amp = 8, loop = 3.5, color = "#64748b", width = 2, alpha = 1 } = opts;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return;
  const ux = dx / len, uy = dy / len;
  const px = -uy, py = ux;
  const a = r1 + gap;
  const b = len - r2 - gap;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.globalAlpha = alpha;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (b - a < 14) {
    ctx.moveTo(x1 + ux * r1, y1 + uy * r1);
    ctx.lineTo(x2 - ux * r2, y2 - uy * r2);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const sx = x1 + ux * a, sy = y1 + uy * a;
  const L = b - a;
  const steps = Math.max(180, Math.round(coils * 26));
  ctx.moveTo(sx, sy);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const th = 2 * Math.PI * coils * t;
    const env = Math.min(1, t / 0.035, (1 - t) / 0.035);
    const axial = L * t - loop * (1 - Math.cos(th)) * env;
    const perp = amp * Math.sin(th) * env;
    ctx.lineTo(sx + ux * axial + px * perp, sy + uy * axial + py * perp);
  }
  ctx.stroke();
  ctx.restore();
}
