import { cometPath, dot, grid, plotBox, polyline } from "./stage";
import { drawStageMath } from "./mathText";
import type { VizTheme } from "./theme";

/** Symmetric axis with integer ticks and about four intervals. */
export function symIntegerAxis(maxAbs: number): { min: number; max: number; step: number } {
  const m = Math.max(1e-6, maxAbs);
  const step = Math.max(1, Math.ceil(m / 2));
  const bound = Math.ceil(m / step - 1e-9) * step;
  return { min: -bound, max: bound, step };
}

function boundOf(values: number[]): number {
  let m = 0;
  for (const v of values) m = Math.max(m, Math.abs(v));
  return Math.abs(symIntegerAxis(m).max);
}

export interface PhaseInsetOpts {
  /** Fraction of the canvas width reserved for the inset (right side). */
  widthFrac: number;
  title: string;
  xLabel: string;
  yLabel: string;
  xValues: number[];
  yValues: number[];
  idx: number;
  T: VizTheme;
  color: string;
  /** Comet tail instead of a growing solid prefix. */
  comet?: boolean;
}

/**
 * Draw a live phase portrait in the right-hand strip of a stage canvas.
 * The full orbit is shown as a pale ghost; the solid curve grows with time.
 */
export function drawPhaseInset(ctx: CanvasRenderingContext2D, W: number, H: number, opts: PhaseInsetOpts): void {
  const { widthFrac, title, xLabel, yLabel, xValues, yValues, idx, T, color } = opts;
  const xStart = W * (1 - widthFrac);
  const vx = xStart + 46;
  const box = plotBox(W, H, vx, 28, 12, 44);
  const xb = boundOf(xValues) || 1;
  const yb = boundOf(yValues) || 1;
  const stepOf = (b: number) => symIntegerAxis(b).step;
  const xStep = stepOf(xb);
  const yStep = stepOf(yb);
  const nx = Math.max(2, Math.round((2 * xb) / xStep));
  const ny = Math.max(2, Math.round((2 * yb) / yStep));
  const xTicks = Array.from({ length: nx + 1 }, (_, i) => {
    const v = Math.round(-xb + (2 * xb * i) / nx);
    return String(v === 0 ? 0 : v);
  });
  const yTicks = Array.from({ length: ny + 1 }, (_, i) => {
    const v = Math.round(-yb + (2 * yb * i) / ny);
    return String(v === 0 ? 0 : v);
  });

  ctx.save();
  ctx.strokeStyle = T.grid;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(xStart, 10);
  ctx.lineTo(xStart, H - 10);
  ctx.stroke();
  ctx.restore();

  grid(ctx, box, T, nx, ny, xTicks, yTicks);
  const px = (v: number) => box.l + ((v + xb) / (2 * xb)) * box.w;
  const py = (v: number) => box.t + (1 - (v + yb) / (2 * yb)) * box.h;
  const pts: Array<[number, number]> = xValues.map((v, i) => [px(v), py(yValues[i] ?? 0)]);
  if (pts.length) {
    const upto = Math.max(0, Math.min(pts.length - 1, idx));
    if (opts.comet) {
      cometPath(ctx, pts, upto, color, { ghost: 0.14, tail: Math.max(16, Math.round(pts.length * 0.045)), width: 2.2, head: 4.8, ring: T.paper });
    } else {
      polyline(ctx, pts, color, 1.1, { alpha: 0.2 });
      polyline(ctx, pts.slice(0, upto + 1), color, 1.9);
      dot(ctx, pts[upto][0], pts[upto][1], 4.8, T.external, T.paper);
    }
  }

  const cx = xStart + (W - xStart) / 2;
  drawStageMath(ctx, title.replace(/\$/g, ""), cx, 14, { size: 14, color: T.body, align: "center", baseline: "middle" });
  drawStageMath(ctx, xLabel, box.l + box.w / 2, H - 12, { size: 13, color: T.body, align: "center", baseline: "middle" });
  ctx.save();
  ctx.translate(xStart + 12, box.t + box.h / 2);
  ctx.rotate(-Math.PI / 2);
  drawStageMath(ctx, yLabel, 0, 0, { size: 13, color: T.body, align: "center", baseline: "middle" });
  ctx.restore();
}