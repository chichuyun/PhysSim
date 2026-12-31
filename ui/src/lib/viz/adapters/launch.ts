import { runModel } from "../../models";
import { drawStageMath } from "../mathText";
import type { AirdropResult } from "../../platform/types";
import { niceAxis } from "../axisTicks";
import {
  arrow,
  bounds,
  dot,
  grid,
  indexAt,
  niceTick,
  plotBox,
  polyline,
  type ChartSpec,
  type ViewAdapter,
} from "../stage";
import type { VizTheme } from "../theme";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

let currentK = 0.01;

export type LaunchLegendIcon = "drag" | "vacuum" | "velocity" | "force";
export interface LaunchLegendRow {
  icon: LaunchLegendIcon;
  text: string;
}

/**
 * Legend rows for the projectile stage. The gravity arrow (mg) is deliberately
 * not part of the drawing or of this legend any more: the stage only explains
 * the drag trajectory, the vacuum reference and the instantaneous v / F_D
 * arrows. Rows are rendered as separate lines in the upper-right corner.
 */
export const launchLegendRows: LaunchLegendRow[] = [
  { icon: "drag", text: "\\text{有阻力轨迹}" },
  { icon: "vacuum", text: "\\text{无阻力轨迹}" },
  { icon: "velocity", text: "\\text{速度 }\\vec v" },
  { icon: "force", text: "\\text{阻力 }\\vec{F}_D=-m k|\\vec v|\\vec v" },
];

/**
 * The two linked time histories keep the complete run as a thick translucent
 * background curve, with a thin solid line on top that grows with the
 * animation cursor. Axis limits come from the complete run so they stay still.
 */
export function launchCharts(res: AirdropResult, frac: number, T: VizTheme): [ChartSpec, ChartSpec] {
  const frames = res.frames;
  const n = frames.length;
  const t = frames.map((f) => f.t);
  const y = frames.map((f) => f.y);
  const v = frames.map((f) => f.speed);
  const idx = indexAt(n, frac);
  const upto = Math.min(n, Math.max(2, idx + 1));
  const xs = t.slice(0, upto);
  const now = t[idx] ?? 0;
  const [yLo, yHi] = bounds(y, 0.08);
  const [vLo, vHi] = bounds(v, 0.08);
  const xMax = t[n - 1] ?? res.impact_time;
  return [
    {
      title: "高度 - 时间",
      hint: "显示至当前时刻的演化曲线",
      series: [
        { x: t, y, color: T.speed, width: 4, alpha: 0.2 },
        { x: xs, y: y.slice(0, upto), color: T.speed, width: 1.8 },
      ],
      opts: {
        xLabel: "t\\,/\\,\\text{s}",
        yLabel: "y\\,/\\,\\text{m}",
        legend: false,
        xMin: 0,
        xMax,
        yMin: yLo,
        yMax: yHi,
        markerX: now,
        pad: { l: 78 },
      },
    },
    {
      title: "速率 - 时间",
      hint: "显示至当前时刻的演化曲线",
      series: [
        { x: t, y: v, color: T.external, width: 4, alpha: 0.2 },
        { x: xs, y: v.slice(0, upto), color: T.external, width: 1.8 },
      ],
      opts: {
        xLabel: "t\\,/\\,\\text{s}",
        yLabel: "|v|\\,/\\,(\\text{m\\,s^{-1}})",
        legend: false,
        xMin: 0,
        xMax,
        yMin: vLo,
        yMax: vHi,
        markerX: now,
        pad: { l: 78 },
      },
    },
  ];
}

export const launchAdapter: ViewAdapter<AirdropResult> = {
  duration: 3.0,
  swatches: launchLegendRows.map((row) => ({
    label: `$${row.text}$`,
    color:
      row.icon === "vacuum"
        ? "var(--color-muted)"
        : row.icon === "force"
          ? "var(--color-external)"
          : "var(--color-speed)",
    dash: row.icon === "vacuum",
  })),
  run: (p) => {
    currentK = p.k;
    return runModel("launch", { v0: p.v0, angle_deg: p.angle_deg, k: p.k });
  },
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    // Keep the six numeric readouts inside the plot's upper-left corner.
    const box = plotBox(W, H, 70, 18, 18, 52);
    const rawX = Math.max(res.impact_x, res.vacuum_range, 1) * 1.05;
    // The ball's drag trajectory is lower than the vacuum reference parabola;
    // include the reference path so its dashed line is not clipped at the top.
    const rawY = Math.max(...res.frames.map((f) => f.y), ...res.vacuum_path.map(([, y]) => y), 1) * 1.10;
    const ax = niceAxis(0, rawX, 4, { min: 0 }), ay = niceAxis(0, rawY, 4, { min: 0 });
    const maxX = ax.max, maxY = ay.max;
    grid(ctx, box, T, ax.ticks.length - 1, ay.ticks.length - 1, ax.ticks.map(niceTick), ay.ticks.map(niceTick));
    drawStageMath(ctx, "\\text{水平位移 }x\\,/\\,\\text{m}", box.l + box.w / 2, H - 3, {
      size: 14.5,
      color: T.body,
      align: "center",
      baseline: "bottom",
    });
    ctx.save();
    ctx.translate(box.l - 54, H / 2);
    ctx.rotate(-Math.PI / 2);
    drawStageMath(ctx, "\\text{高度 }y\\,/\\,\\text{m}", 0, 0, {
      size: 14.5,
      color: T.body,
      align: "center",
      baseline: "middle",
    });
    ctx.restore();
    const sx = (x: number) => box.l + (x / maxX) * box.w;
    const sy = (y: number) => box.t + (1 - y / maxY) * box.h;
    polyline(ctx, res.vacuum_path.map(([x, y]) => [sx(x), sy(y)] as [number, number]), T.muted, 1.6, { dash: [7, 5], alpha: 0.85 });
    const all = res.frames.map((f) => [sx(f.x), sy(f.y)] as [number, number]);
    polyline(ctx, all, T.speed, 2.2, { alpha: 0.18 });
    const idx = indexAt(res.frames.length, state.frac);
    polyline(ctx, all.slice(0, idx + 1), T.speed, 2.6);
    const f = res.frames[idx];
    const px = sx(f.x);
    const py = sy(f.y);
    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = T.speed;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, sy(0));
    ctx.moveTo(px, py);
    ctx.lineTo(box.l, py);
    ctx.stroke();
    ctx.restore();
    dot(ctx, px, py, 7, T.external, T.paper);
    const gx = sx(f.x);
    const gy = sy(0);
    ctx.fillStyle = "rgba(148,163,184,0.35)";
    ctx.beginPath();
    ctx.ellipse(gx, gy, 10, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Instantaneous velocity and quadratic drag vectors. Gravity (mg) is no
    // longer drawn: the stage now keeps only the forces it wants to explain.
    const g = 9.80665;
    const sp = Math.max(1e-9, f.speed);
    const vLen = 38;
    // Keep both arrows inside the axes while the particle is near the ground
    // or the plot boundary (the vector still starts at the particle).
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.l, box.t, box.w, box.h);
    ctx.clip();
    arrow(ctx, px, py, px + (f.vx / sp) * vLen, py - (f.vy / sp) * vLen, T.speed, 3.6);
    drawStageMath(ctx, "\\vec v", px + (f.vx / sp) * vLen + 6, py - (f.vy / sp) * vLen - 6, { size: 18, color: T.speed });
    // |F_D|/(mg) = k v^2 / g sets the arrow length (g only fixes the scale).
    const gLen = 46;
    const dragLen = Math.min(96, gLen * (currentK * sp * sp) / g);
    if (dragLen > 2) {
      const scale = dragLen / Math.max(1e-9, gLen * (currentK * sp * sp) / g);
      const dx = (-currentK * sp * f.vx / g) * gLen * scale;
      const dy = (currentK * sp * f.vy / g) * gLen * scale;
      arrow(ctx, px, py, px + dx, py + dy, T.external, 4.4);
      const dl = Math.hypot(dx, dy) || 1;
      drawStageMath(ctx, "\\vec{F}_D", px + dx + (dx / dl) * 12, py + dy + (dy / dl) * 10, { size: 18, color: T.external });
    }
    ctx.restore();
  },
  charts: (res, state, T) => launchCharts(res, state.frac, T),
  readouts: (res, state) => {
    const f = res.frames[indexAt(res.frames.length, state.frac)];
    return [
      { label: "$x$", value: f.x.toFixed(1), unit: "m" },
      { label: "$y$", value: f.y.toFixed(1), unit: "m" },
      { label: "速率", value: f.speed.toFixed(1), unit: "m/s" },
      { label: "射程", value: res.impact_x.toFixed(1), unit: "m", accent: true },
      { label: "无阻力射程", value: res.vacuum_range.toFixed(1), unit: "m" },
      { label: "落地速度", value: res.impact_speed.toFixed(1), unit: "m/s" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(frac * res.impact_time).toFixed(2)}\\ \\text{s}$`,
};
