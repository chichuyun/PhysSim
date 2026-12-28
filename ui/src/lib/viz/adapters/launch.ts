import { runModel } from "../../models";
import type { AirdropResult } from "../../platform/types";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

export const launchAdapter: ViewAdapter<AirdropResult> = {
  duration: 3.0,
  run: (p) => runModel("launch", { v0: p.v0, angle_deg: p.angle_deg, k: p.k }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 54, 18, 18, 34);
    const maxX = Math.max(res.impact_x, res.vacuum_range, 1) * 1.05;
    // The ball's drag trajectory is lower than the vacuum reference parabola;
    // include the reference path so its dashed line is not clipped at the top.
    const maxY = Math.max(...res.frames.map((f) => f.y), ...res.vacuum_path.map(([, y]) => y), 1) * 1.10;
    grid(ctx, box, T, 5, 4, ticks(0, maxX, 5), ticks(0, maxY, 4));
    axisLabels(ctx, W, H, T, "\\text{水平位移 }x\\,/\\,\\mathrm{m}", "\\text{高度 }y\\,/\\,\\mathrm{m}");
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
  },
  charts: (res, _state, T) => {
    const t = res.frames.map((f) => f.t);
    const y = res.frames.map((f) => f.y);
    const v = res.frames.map((f) => f.speed);
    return [
      { title: "高度 — 时间", series: [{ x: t, y, color: T.speed, width: 1.8 }], opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "y\\,/\\,\\mathrm{m}", legend: false } },
      { title: "速率 — 时间", series: [{ x: t, y: v, color: T.external, width: 1.8 }], opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "|v|\\,/\\,(\\mathrm{m\\,s^{-1}})", legend: false } },
    ];
  },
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
  cursorLabel: (res, frac) => `$t = ${(frac * res.impact_time).toFixed(2)}\\ \\mathrm{s}$`,
};
