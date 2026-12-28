import type { ChartOptions, LineSeries } from "./chart";
import { drawMath } from "./mathText";
import type { VizTheme } from "./theme";
import { sciTex } from "./sci";

/** Common adapter contract for the generic ModelStage component (M1.3). */
export interface StageState {
  frac: number;
  mode: string;
}

export interface ChartSpec {
  title: string;
  hint?: string;
  series: LineSeries[];
  opts: ChartOptions;
}

export interface ReadoutSpec {
  label: string;
  value: string;
  unit?: string;
  accent?: boolean;
}

export interface ViewAdapter<R = unknown> {
  run(params: Record<string, number>): Promise<R>;
  modes?: { id: string; label: string }[];
  defaultMode?: string;
  /** Seconds for the full play-through of the cursor time, if the model is an animation. */
  duration?: number;
  draw(ctx: CanvasRenderingContext2D, W: number, H: number, res: R, state: StageState, T: VizTheme): void;
  charts(res: R, state: StageState, T: VizTheme): [ChartSpec, ChartSpec, ChartSpec?];
  readouts(res: R, state: StageState): ReadoutSpec[];
  /** Cursor readout label shown next to the timeline (e.g. "t = 2.4 s"). */
  cursorLabel?(res: R, frac: number): string;
}

export interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
  w: number;
  h: number;
}

export function plotBox(W: number, H: number, l = 50, t = 18, r = 16, b = 34): Box {
  return { l, t, r, b, w: Math.max(10, W - l - r), h: Math.max(10, H - t - b) };
}

export function grid(ctx: CanvasRenderingContext2D, box: Box, T: VizTheme, nx = 5, ny = 4, xLabels?: string[], yLabels?: string[]): void {
  ctx.save();
  ctx.strokeStyle = T.grid;
  ctx.lineWidth = 1;
  for (let i = 0; i <= ny; i++) {
    const y = box.t + (box.h * i) / ny;
    ctx.beginPath();
    ctx.moveTo(box.l, y);
    ctx.lineTo(box.l + box.w, y);
    ctx.stroke();
    if (yLabels && yLabels[ny - i]) {
      drawMath(ctx, yLabels[ny - i], box.l - 6, y, { size: 13, color: T.muted, align: "right", baseline: "middle" });
    }
  }
  for (let i = 0; i <= nx; i++) {
    const x = box.l + (box.w * i) / nx;
    ctx.beginPath();
    ctx.moveTo(x, box.t);
    ctx.lineTo(x, box.t + box.h);
    ctx.stroke();
    if (xLabels && xLabels[i]) {
      const align = i === 0 ? "left" : i === nx ? "right" : "center";
      drawMath(ctx, xLabels[i], x, box.t + box.h + 13, { size: 13, color: T.muted, align, baseline: "middle" });
    }
  }
  ctx.strokeStyle = T.border;
  ctx.beginPath();
  ctx.moveTo(box.l, box.t + box.h);
  ctx.lineTo(box.l + box.w, box.t + box.h);
  ctx.moveTo(box.l, box.t);
  ctx.lineTo(box.l, box.t + box.h);
  ctx.stroke();
  ctx.restore();
}

/** Axis titles are LaTeX strings drawn with the canvas math typesetter. */
export function axisLabels(ctx: CanvasRenderingContext2D, W: number, H: number, T: VizTheme, xLabel: string, yLabel: string): void {
  ctx.save();
  drawMath(ctx, xLabel, W / 2, H - 3, { size: 14.5, color: T.body, align: "center", baseline: "bottom" });
  ctx.translate(12, H / 2);
  ctx.rotate(-Math.PI / 2);
  drawMath(ctx, yLabel, 0, 0, { size: 14.5, color: T.body, align: "center", baseline: "middle" });
  ctx.restore();
}

export function polyline(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  color: string,
  width = 2,
  opts: { dash?: number[]; alpha?: number; close?: boolean } = {},
): void {
  if (pts.length < 2) return;
  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  if (opts.dash) ctx.setLineDash(opts.dash);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (opts.close) ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

export function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke?: string): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  ctx.restore();
}

export function arrow(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  width = 2,
): void {
  const ang = Math.atan2(y1 - y0, x1 - x0);
  const head = Math.max(6, width * 3.2);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - head * Math.cos(ang - 0.4), y1 - head * Math.sin(ang - 0.4));
  ctx.lineTo(x1 - head * Math.cos(ang + 0.4), y1 - head * Math.sin(ang + 0.4));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Index into a uniformly sampled array for a normalized cursor 0..1. */
export function indexAt(n: number, frac: number): number {
  if (n <= 1) return 0;
  return Math.min(n - 1, Math.max(0, Math.round(frac * (n - 1))));
}

/** Linear interpolation of an array at normalized cursor. */
export function sampleAt(values: number[], frac: number): number {
  if (!values.length) return 0;
  const x = Math.min(1, Math.max(0, frac)) * (values.length - 1);
  const i = Math.min(values.length - 2, Math.floor(x));
  const f = values.length > 1 ? x - i : 0;
  if (i < 0) return values[0];
  return values[i] + (values[i + 1] - values[i]) * f;
}

/** Returns [min, max] padded by a small fraction, with non-zero span. */
export function bounds(values: number[], pad = 0.08): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (Number.isFinite(v)) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [-1, 1];
  if (hi - lo < 1e-12) {
    const d = Math.abs(hi) > 0 || 1 ? Math.max(1e-9, Math.abs(hi) * 0.1) : 0.5;
    return [hi - d, hi + d];
  }
  const span = hi - lo;
  return [lo - span * pad, hi + span * pad];
}

export function niceTick(v: number): string {
  const a = Math.abs(v);
  if (a === 0) return "0";
  if (a >= 1e4 || a < 1e-2) return sciTex(v);
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1);
  return v.toFixed(2);
}
