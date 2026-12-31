import { runModel } from "../../models";
import type { DampedResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawStageMath } from "../mathText";
import { revealSeries } from "../chart";
import { axisLabels, bounds, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export const dampedAdapter: ViewAdapter<DampedResult> = {
  duration: 4.0,
  defaultMode: "motion",
  modes: [
    { id: "motion", label: "振子" },
    { id: "phase", label: "相平面" },
    { id: "energy", label: "能量耗散" },
  ],
  run: (p) => runModel("damped", { omega0: p.omega0, zeta: p.zeta, x0: p.x0, v0: p.v0, t_end: p.t_end }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const idx = indexAt(res.t.length, state.frac);
    if (state.mode === "phase") {
      const box = plotBox(W, H, 62, 22, 20, 40);
      const [xmin, xmax] = bounds(res.x, 0.1);
      const [ymin, ymax] = bounds(res.v, 0.1);
      grid(ctx, box, T, 5, 4, ticks(xmin, xmax, 5), ticks(ymin, ymax, 4));
      axisLabels(ctx, W, H, T, "x\\,/\\,\\text{m}", "v\\,/\\,(\\text{m/s})");
      polyline(ctx, res.x.map((x, i) => [box.l + ((x - xmin) / (xmax - xmin)) * box.w, box.t + (1 - (res.v[i] - ymin) / (ymax - ymin)) * box.h]), T.speed, 1.7, { alpha: 0.85 });
      dot(ctx, box.l + ((res.x[idx] - xmin) / (xmax - xmin)) * box.w, box.t + (1 - (res.v[idx] - ymin) / (ymax - ymin)) * box.h, 5.5, T.external, T.paper);
      drawStageMath(ctx, `\\zeta=${res.zeta.toFixed(2)}`, 16, 24, { size: 14, color: T.body });
      return;
    }
    if (state.mode === "energy") {
      const box = plotBox(W, H, 62, 22, 20, 40);
      const e0 = Math.max(1e-300, res.energy0);
      const total = res.energy.map((e, i) => (e + res.ediss[i]) / e0);
      grid(ctx, box, T, 4, 4, ticks(0, res.t_end, 4), ticks(0, 1.1, 4));
      axisLabels(ctx, W, H, T, "t\\,/\\,\\text{s}", "E\\,/\\,E_0");
      const px = (t: number) => box.l + (t / res.t_end) * box.w;
      const py = (v: number) => box.t + (1 - v / 1.1) * box.h;
      polyline(ctx, res.t.map((t, i) => [px(t), py(res.energy[i] / e0)]), T.speed, 2.0);
      polyline(ctx, res.t.map((t, i) => [px(t), py(res.ediss[i] / e0)]), T.external, 2.0);
      polyline(ctx, res.t.map((t, i) => [px(t), py(total[i])]), "#9467bd", 1.6, { dash: [4, 3] });
      drawStageMath(ctx, "\\text{机械能}", box.l + 14, box.t + 18, { size: 14, color: T.speed });
      drawStageMath(ctx, "\\text{累计耗散}", box.l + 14, box.t + 39, { size: 14, color: T.external });
      return;
    }
    // Mass-spring animation. The equilibrium vertical line stays fixed while
    // the wall and spring anchor remain at the left of the stage.
    const maxAbs = Math.max(0.05, ...res.x.map((v) => Math.abs(v))) * 1.12;
    const cy = H * 0.48;
    const wallX = Math.max(44, W * 0.12);
    const eqX = W * 0.56;
    const travel = Math.min(W * 0.30, W - eqX - 30);
    const scale = travel / maxAbs;
    const massW = Math.max(36, Math.min(68, W * 0.075));
    const massH = Math.max(44, Math.min(82, H * 0.28));
    const massX = eqX + res.x[idx] * scale;
    ctx.save();
    ctx.strokeStyle = T.muted;
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(eqX, cy - massH * 0.95);
    ctx.lineTo(eqX, cy + massH * 0.95);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = T.muted;
    ctx.fillRect(wallX - 10, cy - massH * 0.92, 10, massH * 1.84);
    for (let j = 0; j <= 10; j++) {
      const y0 = cy - massH * 0.92 + (j / 10) * massH * 1.84;
      ctx.beginPath();
      ctx.moveTo(wallX - 10, y0);
      ctx.lineTo(wallX - 20, y0 + 10);
      ctx.strokeStyle = T.muted;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    const startX = wallX;
    const endX = massX - massW / 2;
    const n = 24;
    const pts: Array<[number, number]> = [];
    for (let j = 0; j <= n; j++) {
      const f = j / n;
      pts.push([startX + (endX - startX) * f, cy + (j === 0 || j === n ? 0 : (j % 2 === 0 ? 1 : -1) * Math.min(9, H * 0.03))]);
    }
    polyline(ctx, pts, T.speed, 2.2);
    ctx.save();
    ctx.fillStyle = T.speed;
    ctx.globalAlpha = 0.22;
    rrect(ctx, massX - massW / 2, cy - massH / 2, massW, massH, 10);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2;
    ctx.strokeStyle = T.speed;
    rrect(ctx, massX - massW / 2, cy - massH / 2, massW, massH, 10);
    ctx.stroke();
    ctx.restore();
    dot(ctx, eqX, cy, 4.0, T.muted);
  },
  charts(res, state, T) {
    const idx = indexAt(res.t.length, state.frac);
    const e0 = Math.max(1e-300, res.energy0);
    return [
      {
        title: "位移-时间",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: res.t, y: res.x, color: T.speed, width: 1.7 }], idx + 1),
        opts: { xLabel: "t\\,/\\,\\text{s}", yLabel: "x\\,/\\,\\text{m}", legend: false, markerX: res.t[idx], pad: { l: 78 } },
      },
      {
        title: "能量演化 $E/E_0$ 与耗散",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([
          { x: res.t, y: res.energy.map((v) => v / e0), color: T.speed, width: 1.6, label: "$E/E_0$" },
          { x: res.t, y: res.ediss.map((v) => v / e0), color: T.external, width: 1.6, label: "$E_{\\text{diss}}/E_0$" },
          { x: res.t, y: res.energy.map((v, i) => (v + res.ediss[i]) / e0), color: "#9467bd", width: 1.2, dash: true, label: "$(E+E_{\\text{diss}})/E_0$" },
        ], idx + 1),
        opts: { xLabel: "t\\,/\\,\\text{s}", yLabel: "\\text{能量比}", legend: true, legendPos: "rm", markerX: res.t[idx], yMin: 0, yMax: 1.2, yStep: 0.2, pad: { l: 78 } },
      },
    ];
  },
  readouts(res, state) {
    const idx = indexAt(res.t.length, state.frac);
    return [
      { label: "位移 $x$", value: res.x[idx].toFixed(4), unit: "m" },
      { label: "速度 $v$", value: res.v[idx].toFixed(4), unit: "m/s" },
      { label: "阻尼周期 $T_d$", value: res.period_damped === null ? "-" : res.period_damped.toFixed(3), unit: "s", accent: true },
      { label: "阻尼比 $\\zeta$", value: res.zeta.toFixed(2), unit: "" },
      { label: "机械能 $E$", value: res.energy[idx].toFixed(4), unit: "J" },
      { label: "能量残差", value: sciLabel(res.energy_rel_max), unit: "" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(2)}\\ \\text{s}$`,
};
