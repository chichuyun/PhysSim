import { runModel } from "../../models";
import type { ThermalResult } from "../../models/types";
import { drawStageMath } from "../mathText";
import { grid, indexAt, niceTick, plotBox, polyline, type Box, type ViewAdapter } from "../stage";
import { niceAxis } from "../axisTicks";
import type { VizTheme } from "../theme";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
function frame(res: ThermalResult, fi: number): number[] {
  return res.frames.slice(fi * res.n_cells, (fi + 1) * res.n_cells);
}

const gradCache = new WeakMap<ThermalResult, { frames: number[][]; max: number }>();
function gradients(res: ThermalResult): { frames: number[][]; max: number } {
  let g = gradCache.get(res);
  if (g) return g;
  const x = res.x_mm, n = res.n_cells;
  const out: number[][] = [];
  let mx = 1e-9;
  for (let f = 0; f < res.frame_times.length; f++) {
    const vals = frame(res, f);
    const row = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
      const dx = Math.max(1e-9, x[i1] - x[i0]);
      const v = Math.abs((vals[i1] - vals[i0]) / dx);
      row[i] = v;
      if (v > mx) mx = v;
    }
    out.push(row);
  }
  g = { frames: out, max: mx };
  gradCache.set(res, g);
  return g;
}

const THERMAL_STOPS: Array<[number, [number, number, number]]> = [
  [0.0, [30, 58, 138]],
  [0.18, [37, 99, 235]],
  [0.36, [56, 189, 248]],
  [0.52, [248, 250, 252]],
  [0.68, [253, 224, 71]],
  [0.84, [249, 115, 22]],
  [1.0, [185, 28, 28]],
];
function thermalColor(t: number, alpha = 1): string {
  const q = Math.max(0, Math.min(1, t));
  let i = 0;
  while (i < THERMAL_STOPS.length - 2 && q > THERMAL_STOPS[i + 1][0]) i++;
  const [t0, c0] = THERMAL_STOPS[i], [t1, c1] = THERMAL_STOPS[i + 1];
  const u = Math.min(1, Math.max(0, (q - t0) / Math.max(1e-9, t1 - t0)));
  const ch = (k: number) => Math.round(c0[k] + (c1[k] - c0[k]) * u);
  return `rgba(${ch(0)},${ch(1)},${ch(2)},${alpha})`;
}

const LAYER_COLORS = ["#d97706", "#0ea5e9", "#64748b"];
const LAYER_NAMES = ["钢", "隔热层", "铝"];

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function rotatedTitle(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, size = 13) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-Math.PI / 2);
  drawStageMath(ctx, text, 0, 0, { size, color, align: "center", baseline: "middle" });
  ctx.restore();
}

function fmt(v: number): string {
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e4 || a < 1e-3)) return niceTick(v);
  return String(Number(v.toPrecision(6)));
}

function drawFieldStrip(ctx: CanvasRenderingContext2D, res: ThermalResult, vals: number[], tMin: number, tMax: number, x: number, y: number, w: number, h: number, T: VizTheme) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = "#f8fafc";
  ctx.fill();
  ctx.strokeStyle = T.border;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  const barX = x + 46, barW = w - 92, barY = y + 52, barH = h - 92;
  const total = res.layer_bounds_mm[3];
  const tRange = Math.max(1e-6, tMax - tMin);
  const n = res.n_cells;
  const cellW = barW / n;

  // Outer / inner surface captions.
  drawStageMath(ctx, "\\text{外表面（热面）}", barX, y + 22, { size: 13, color: "#b91c1c", baseline: "middle" });
  drawStageMath(ctx, "\\text{内表面（冷面）}", barX + barW, y + 22, { size: 13, color: "#1d4ed8", align: "right", baseline: "middle" });

  // Heat entering from the left and leaving on the right.
  ctx.save();
  ctx.strokeStyle = "rgba(220,38,38,0.72)"; ctx.fillStyle = "rgba(220,38,38,0.72)"; ctx.lineWidth = 2.1; ctx.lineCap = "round";
  for (const fy of [0.28, 0.5, 0.72]) {
    const yy = barY + barH * fy;
    ctx.beginPath(); ctx.moveTo(x + 12, yy); ctx.lineTo(barX - 12, yy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(barX - 4, yy); ctx.lineTo(barX - 13, yy - 4.5); ctx.lineTo(barX - 13, yy + 4.5); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = "rgba(37,99,235,0.72)"; ctx.fillStyle = "rgba(37,99,235,0.72)";
  for (const fy of [0.28, 0.5, 0.72]) {
    const yy = barY + barH * fy;
    ctx.beginPath(); ctx.moveTo(barX + barW + 10, yy); ctx.lineTo(x + w - 14, yy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + w - 4, yy); ctx.lineTo(x + w - 13, yy - 4.5); ctx.lineTo(x + w - 13, yy + 4.5); ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // Layer bands + evolving temperature field cells.
  for (let j = 0; j < 3; j++) {
    const a = barX + (res.layer_bounds_mm[j] / total) * barW;
    const b = barX + (res.layer_bounds_mm[j + 1] / total) * barW;
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = LAYER_COLORS[j];
    ctx.fillRect(a, barY, b - a, barH);
    ctx.restore();
  }
  for (let i = 0; i < n; i++) {
    const t = (vals[i] - tMin) / tRange;
    ctx.fillStyle = thermalColor(t, 1);
    ctx.fillRect(barX + i * cellW - 0.25, barY, cellW + 0.7, barH);
  }
  ctx.save();
  ctx.strokeStyle = "rgba(15,23,42,0.46)";
  ctx.lineWidth = 1.4;
  ctx.strokeRect(barX - 0.5, barY - 0.5, barW + 1, barH + 1);
  ctx.restore();

  // Layer boundaries + material labels.
  for (let j = 0; j < 4; j++) {
    const bx = barX + (res.layer_bounds_mm[j] / total) * barW;
    ctx.save();
    ctx.strokeStyle = j === 0 || j === 3 ? "rgba(15,23,42,0.85)" : "rgba(255,255,255,0.9)";
    ctx.lineWidth = j === 0 || j === 3 ? 2.0 : 1.4;
    ctx.setLineDash(j === 0 || j === 3 ? [] : [5, 4]);
    ctx.beginPath();
    ctx.moveTo(bx, barY - 6);
    ctx.lineTo(bx, barY + barH + 7);
    ctx.stroke();
    ctx.restore();
  }
  for (let j = 0; j < 3; j++) {
    const a = barX + (res.layer_bounds_mm[j] / total) * barW;
    const b = barX + (res.layer_bounds_mm[j + 1] / total) * barW;
    const th = res.layer_bounds_mm[j + 1] - res.layer_bounds_mm[j];
    drawStageMath(ctx, `\\text{${LAYER_NAMES[j]}}\\ ${th.toFixed(0)}\\,\\text{mm}`, (a + b) / 2, barY + barH + 22, {
      size: 12.5, color: T.body, align: "center", baseline: "middle",
    });
  }
}

function drawProfilePlot(ctx: CanvasRenderingContext2D, box: Box, res: ThermalResult, vals: number[], tMin: number, tMax: number, T: VizTheme) {
  const total = res.layer_bounds_mm[3];
  const ax = niceAxis(0, total, 4);
  const ay = niceAxis(tMin, tMax, 4);
  // Layer bands clipped to plot.
  ctx.save();
  ctx.beginPath(); ctx.rect(box.l, box.t, box.w, box.h); ctx.clip();
  for (let j = 0; j < 3; j++) {
    const a = box.l + (res.layer_bounds_mm[j] / total) * box.w;
    const b = box.l + (res.layer_bounds_mm[j + 1] / total) * box.w;
    ctx.globalAlpha = 0.065;
    ctx.fillStyle = LAYER_COLORS[j];
    ctx.fillRect(a, box.t, b - a, box.h);
  }
  ctx.restore();
  grid(ctx, box, T, ax.ticks.length - 1, ay.ticks.length - 1, ax.ticks.map(fmt), ay.ticks.map(fmt));
  // Layer boundary guides.
  for (let j = 1; j < 3; j++) {
    const bx = box.l + (res.layer_bounds_mm[j] / total) * box.w;
    polyline(ctx, [[bx, box.t], [bx, box.t + box.h]], T.border, 1, { dash: [4, 4], alpha: 0.65 });
  }
  const px = (x: number) => box.l + ((x - ax.min) / Math.max(1e-9, ax.max - ax.min)) * box.w;
  const py = (v: number) => box.t + (1 - (v - ay.min) / Math.max(1e-9, ay.max - ay.min)) * box.h;
  polyline(ctx, res.x_mm.map((x, i) => [px(x), py(vals[i])]), T.speed, 2.8);
  drawStageMath(ctx, "\\text{温度剖面 }T(x)", box.l, box.t - 14, { size: 13.5, color: T.ink, baseline: "middle" });
  drawStageMath(ctx, "x\\,/\\,\\text{mm}", box.l + box.w / 2, box.t + box.h + 26, { size: 13, color: T.body, align: "center", baseline: "middle" });
  rotatedTitle(ctx, "T\\,/\\,\\text{K}", box.l - 42, box.t + box.h / 2, T.body, 13);
}

function drawGradientPlot(ctx: CanvasRenderingContext2D, box: Box, res: ThermalResult, gvals: number[], gMax: number, T: VizTheme) {
  const total = res.layer_bounds_mm[3];
  const ax = niceAxis(0, total, 4);
  const ay = niceAxis(0, gMax * 1.08, 4, { min: 0 });
  ctx.save();
  ctx.beginPath(); ctx.rect(box.l, box.t, box.w, box.h); ctx.clip();
  for (let j = 0; j < 3; j++) {
    const a = box.l + (res.layer_bounds_mm[j] / total) * box.w;
    const b = box.l + (res.layer_bounds_mm[j + 1] / total) * box.w;
    ctx.globalAlpha = 0.055;
    ctx.fillStyle = LAYER_COLORS[j];
    ctx.fillRect(a, box.t, b - a, box.h);
  }
  ctx.restore();
  grid(ctx, box, T, ax.ticks.length - 1, ay.ticks.length - 1, ax.ticks.map(fmt), ay.ticks.map(fmt));
  for (let j = 1; j < 3; j++) {
    const bx = box.l + (res.layer_bounds_mm[j] / total) * box.w;
    polyline(ctx, [[bx, box.t], [bx, box.t + box.h]], T.border, 1, { dash: [4, 4], alpha: 0.65 });
  }
  const px = (x: number) => box.l + ((x - ax.min) / Math.max(1e-9, ax.max - ax.min)) * box.w;
  const py = (v: number) => box.t + (1 - (v - ay.min) / Math.max(1e-9, ay.max - ay.min)) * box.h;
  const pts = res.x_mm.map((x, i) => [px(x), py(gvals[i])] as [number, number]);
  // Soft filled area under the gradient curve.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0][0], box.t + box.h);
  for (const p of pts) ctx.lineTo(p[0], p[1]);
  ctx.lineTo(pts[pts.length - 1][0], box.t + box.h);
  ctx.closePath();
  ctx.fillStyle = "rgba(220,38,38,0.10)";
  ctx.fill();
  ctx.restore();
  polyline(ctx, pts, "#dc2626", 2.4);
  drawStageMath(ctx, "\\text{梯度分布 }|\\partial T/\\partial x|", box.l, box.t - 14, { size: 13.5, color: T.ink, baseline: "middle" });
  drawStageMath(ctx, "x\\,/\\,\\text{mm}", box.l + box.w / 2, box.t + box.h + 26, { size: 13, color: T.body, align: "center", baseline: "middle" });
  rotatedTitle(ctx, "|\\partial T/\\partial x|\\,/\\,(\\text{K/mm})", box.l - 48, box.t + box.h / 2, T.body, 12.5);
}

function drawFluxHistoryPlot(ctx: CanvasRenderingContext2D, box: Box, res: ThermalResult, idx: number, T: VizTheme) {
  const ax = niceAxis(0, res.t_end, 4);
  const qmax = Math.max(1e-9, ...res.heat_flux_hot);
  const ay = niceAxis(0, qmax * 1.08, 4, { min: 0 });
  grid(ctx, box, T, 3, 3, ax.ticks.map(fmt), ay.ticks.map(fmt));
  const px = (t: number) => box.l + ((t - ax.min) / Math.max(1e-9, ax.max - ax.min)) * box.w;
  const py = (q: number) => box.t + (1 - (q - ay.min) / Math.max(1e-9, ay.max - ay.min)) * box.h;
  const all = res.frame_times.map((t, i) => [px(t), py(res.heat_flux_hot[i])] as [number, number]);
  polyline(ctx, all, T.external, 4.2, { alpha: 0.2 });
  const keep = Math.max(2, idx + 1);
  polyline(ctx, all.slice(0, keep), T.external, 2.0);
  const tc = res.frame_times[idx];
  polyline(ctx, [[px(tc), box.t], [px(tc), box.t + box.h]], T.muted, 1.1, { dash: [4, 3] });
  drawStageMath(ctx, "\\text{热流历史 }q_{\\text{hot}}^{\\prime\\prime}(t)", box.l, box.t - 14, { size: 13.5, color: T.ink, baseline: "middle" });
  drawStageMath(ctx, "t\\,/\\,\\text{s}", box.l + box.w / 2, box.t + box.h + 26, { size: 13, color: T.body, align: "center", baseline: "middle" });
  rotatedTitle(ctx, "q^{\\prime\\prime}_{\\text{hot}}\\,/\\,(\\text{kW/m}^{2})", box.l - 46, box.t + box.h / 2, T.body, 12.5);
}

function drawColorbar(ctx: CanvasRenderingContext2D, res: ThermalResult, tMin: number, tMax: number, x: number, y: number, h: number, T: VizTheme) {
  const barW = 16;
  drawStageMath(ctx, "T\\,/\\,\\text{K}", x, y, { size: 13, color: T.ink, baseline: "middle" });
  const by = y + 16;
  const steps = 120;
  for (let i = 0; i < steps; i++) {
    const t = 1 - i / (steps - 1);
    ctx.fillStyle = thermalColor(t, 1);
    ctx.fillRect(x + 2, by + (i * h) / steps, barW, h / steps + 0.8);
  }
  ctx.save();
  ctx.strokeStyle = "rgba(100,116,139,0.4)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 2.5, by + 0.5, barW - 1, h - 1);
  ctx.restore();
  const ay = niceAxis(tMin, tMax, 4);
  for (const tick of ay.ticks) {
    if (tick < tMin - 1e-6 || tick > tMax + 1e-6) continue;
    const yy = by + (1 - (tick - tMin) / Math.max(1e-9, tMax - tMin)) * h;
    ctx.save();
    ctx.strokeStyle = T.muted; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 2 + barW, yy); ctx.lineTo(x + 2 + barW + 4, yy); ctx.stroke();
    ctx.restore();
    drawStageMath(ctx, fmt(tick), x + 2 + barW + 8, yy, { size: 11.5, color: T.muted, baseline: "middle" });
  }
  return by + h;
}

function drawMaterialLegend(ctx: CanvasRenderingContext2D, res: ThermalResult, x: number, y: number, T: VizTheme) {
  drawStageMath(ctx, "\\text{材料分层}", x, y, { size: 13, color: T.ink, baseline: "middle" });
  for (let j = 0; j < 3; j++) {
    const yy = y + 22 + j * 22;
    ctx.save();
    ctx.fillStyle = LAYER_COLORS[j];
    roundRect(ctx, x + 2, yy - 6, 16, 12, 3);
    ctx.fill();
    ctx.restore();
    const th = res.layer_bounds_mm[j + 1] - res.layer_bounds_mm[j];
    drawStageMath(ctx, `\\text{${LAYER_NAMES[j]}}\\ ${th.toFixed(0)}\\,\\text{mm}`, x + 26, yy, { size: 12, color: T.body, baseline: "middle" });
  }
}

export const thermalAdapter: ViewAdapter<ThermalResult> = {
  duration: 5.0,
  defaultMode: "profile",
  modes: [],
  run: (p) => runModel("thermal", { t_hot_k: p.t_hot_k, h_hot: p.h_hot, k_ins: p.k_ins, ins_mm: p.ins_mm, h_cold: p.h_cold, t_end: p.t_end }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const idx = indexAt(res.frame_times.length, state.frac);
    const allVals = res.frames;
    let tMin = Infinity, tMax = -Infinity;
    for (let i = 0; i < allVals.length; i++) {
      const v = allVals[i];
      if (v < tMin) tMin = v;
      if (v > tMax) tMax = v;
    }
    tMin = Math.floor(tMin / 10) * 10;
    tMax = Math.ceil(tMax / 10) * 10;
    if (tMax - tMin < 1) tMax = tMin + 1;

    const vals = frame(res, idx);
    const grads = gradients(res);
    const gvals = grads.frames[Math.min(idx, grads.frames.length - 1)];

    // The readout overlay still owns the far-right strip; the field strip uses
    // all of the remaining width and the colour bar sits directly beside it.
    const contentW = Math.max(520, W - 322);
    const stripX = 14, stripY = 22, stripW = Math.max(360, contentW - 24);
    const bottomH = Math.max(120, Math.floor((H - stripY - 60) * 0.5));
    const stripH = Math.max(140, H - stripY - 60 - bottomH);
    drawFieldStrip(ctx, res, vals, tMin, tMax, stripX, stripY, stripW, stripH, T);

    const boxT = stripY + stripH + 30;
    const boxH = Math.max(100, bottomH);
    const colGap = 20, lPad = 62, rPad = 16;
    const colW = Math.max(150, (W - lPad - rPad - 2 * colGap) / 3);
    const pBox: Box = { l: lPad, t: boxT, r: lPad + colW, b: boxT + boxH, w: colW, h: boxH };
    const gBox: Box = { l: lPad + colW + colGap, t: boxT, r: lPad + 2 * colW + colGap, b: boxT + boxH, w: colW, h: boxH };
    const fBox: Box = { l: lPad + 2 * (colW + colGap), t: boxT, r: lPad + 3 * colW + 2 * colGap, b: boxT + boxH, w: colW, h: boxH };
    // Three live lower panels share the full width equally.
    drawProfilePlot(ctx, pBox, res, vals, tMin, tMax, T);
    drawGradientPlot(ctx, gBox, res, gvals, grads.max, T);
    drawFluxHistoryPlot(ctx, fBox, res, idx, T);

    // Temperature colour bar immediately to the right of the top field strip.
    const colX = contentW + 12;
    const colY = stripY + 2;
    drawColorbar(ctx, res, tMin, tMax, colX, colY, stripH - 34, T);
  },
  charts() {
    return [];
  },
  readouts(res, state) {
    const idx = indexAt(res.frame_times.length, state.frac);
    return [
      { label: "热面温度", value: res.front_temp_k[idx].toFixed(1), unit: "K", accent: true },
      { label: "冷面温度", value: res.back_temp_k[idx].toFixed(1), unit: "K" },
      { label: "热面热流", value: (res.heat_flux_hot[idx] / 1000).toFixed(2), unit: "kW/m²" },
      { label: "冷面到 373.15 K", value: res.back_rise_time_s === null ? "未达到" : res.back_rise_time_s.toFixed(1), unit: res.back_rise_time_s === null ? "" : "s" },
      { label: "稳态热流", value: res.steady_heat_flux_w_m2.toFixed(0), unit: "W/m²" },
      { label: "稳态热阻", value: res.steady_resistance_m2k_w.toFixed(4), unit: "m²K/W" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(1)}\\ \\text{s}$`,
};