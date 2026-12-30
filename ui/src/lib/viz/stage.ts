import type { ChartOptions, LineSeries } from "./chart";
import { drawStageMath } from "./mathText";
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

/** A line/marker sample shown with the readout legend. */
export interface LegendSwatch {
  label: string;
  color?: string;
  dash?: boolean;
  dot?: boolean;
}

export interface ViewAdapter<R = unknown> {
  run(params: Record<string, number>): Promise<R>;
  modes?: { id: string; label: string }[];
  defaultMode?: string;
  /** Seconds for the full play-through of the cursor time, if the model is an animation. */
  duration?: number;
  /** Label for the animation slider when the sweep variable is not time. */
  timeLabel?: string;
  draw(ctx: CanvasRenderingContext2D, W: number, H: number, res: R, state: StageState, T: VizTheme): void;
  charts(res: R, state: StageState, T: VizTheme): ChartSpec[];
  readouts(res: R, state: StageState): ReadoutSpec[];
  /** Optional curve/marker key placed in the same right-hand legend as the readouts. */
  swatches?: LegendSwatch[] | ((mode: string) => LegendSwatch[]);
  /** Cursor readout label shown next to the timeline (e.g. "t = 2.4 s"). */
  cursorLabel?(res: R, frac: number, mode?: string): string;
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
      drawStageMath(ctx, yLabels[ny - i], box.l - 6, y, { size: 13, color: T.muted, align: "right", baseline: "middle" });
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
      drawStageMath(ctx, xLabels[i], x, box.t + box.h + 13, { size: 13, color: T.muted, align, baseline: "middle" });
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
  drawStageMath(ctx, xLabel, W / 2, H - 3, { size: 14.5, color: T.body, align: "center", baseline: "bottom" });
  ctx.translate(12, H / 2);
  ctx.rotate(-Math.PI / 2);
  drawStageMath(ctx, yLabel, 0, 0, { size: 14.5, color: T.body, align: "center", baseline: "middle" });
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
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  // LaTeX \rightarrow style: slim shaft with open, gently curved barbs.
  const head = Math.min(len * 0.45, Math.max(8, width * 4));
  const barb = head * 0.55;
  const shaftW = Math.max(1, width * 0.78);
  const barbW = Math.max(1, width * 0.68);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = shaftW;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - ux * head * 0.2, y1 - uy * head * 0.2);
  ctx.stroke();
  const cpx = x1 - ux * head * 0.62;
  const cpy = y1 - uy * head * 0.62;
  const b1x = x1 - ux * head + nx * barb;
  const b1y = y1 - uy * head + ny * barb;
  const b2x = x1 - ux * head - nx * barb;
  const b2y = y1 - uy * head - ny * barb;
  ctx.lineWidth = barbW;
  ctx.beginPath();
  ctx.moveTo(b1x, b1y);
  ctx.quadraticCurveTo(cpx + nx * barb * 0.22, cpy + ny * barb * 0.22, x1, y1);
  ctx.quadraticCurveTo(cpx - nx * barb * 0.22, cpy - ny * barb * 0.22, b2x, b2y);
  ctx.stroke();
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
  if (a >= 10) return v.toFixed(0);
  if (a >= 1) return v.toFixed(1);
  return v.toFixed(2);
}

/** Comet-style moving marker: the complete path stays as a faint ghost and
 *  only a short bright fading tail follows the moving head. */
export function cometPath(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  upto: number,
  color: string,
  opts: { ghost?: number; tail?: number; width?: number; head?: number; ring?: string; ghostColor?: string } = {},
): void {
  if (pts.length < 2) return;
  const ghost = opts.ghost ?? 0.16;
  const tailLen = Math.max(8, opts.tail ?? Math.round(pts.length * 0.09));
  const head = Math.max(1, Math.min(pts.length - 1, Math.floor(upto)));
  polyline(ctx, pts, opts.ghostColor ?? color, 1.35, { alpha: ghost });
  const start = Math.max(0, head - tailLen);
  const baseW = opts.width ?? 2.2;
  ctx.save();
  ctx.lineCap = "round";
  for (let i = start; i < head; i++) {
    const f = (i - start + 1) / (head - start);
    ctx.globalAlpha = 0.08 + 0.88 * Math.pow(f, 1.8);
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.8 + baseW * f;
    ctx.beginPath();
    ctx.moveTo(pts[i][0], pts[i][1]);
    ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
    ctx.stroke();
  }
  ctx.restore();
  const p = pts[head];
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(p[0], p[1], (opts.head ?? 4.8) * 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  dot(ctx, p[0], p[1], opts.head ?? 4.8, color, opts.ring ?? "#ffffff");
}
