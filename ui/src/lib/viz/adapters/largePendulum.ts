import { runModel } from "../../models";
import type { LargePendulumResult } from "../../models/types";
import { sciLabel, sciTex } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, bounds, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

function relEnergyError(res: LargePendulumResult, i: number): number {
  return Math.abs(res.energy_norm[i] - res.energy0) / Math.max(1e-300, res.energy0);
}

export const largePendulumAdapter: ViewAdapter<LargePendulumResult> = {
  duration: 6.0,
  defaultMode: "motion",
  modes: [
    { id: "motion", label: "摆动" },
    { id: "phase", label: "相轨迹" },
    { id: "energy", label: "能量守恒" },
  ],
  run: (p) => runModel("large_pendulum", { length: p.length, theta0_deg: p.theta0_deg, t_end: p.t_end }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const nf = res.t.length;
    const idx = indexAt(nf, state.frac);
    if (state.mode === "phase") {
      const box = plotBox(W, H, 64, 22, 22, 42);
      const [xmin, xmax] = bounds(res.theta.map((v) => (v * 180) / Math.PI), 0.08);
      const [ymin, ymax] = bounds(res.omega, 0.08);
      grid(ctx, box, T, 5, 4, ticks(xmin, xmax, 5), ticks(ymin, ymax, 4));
      axisLabels(ctx, W, H, T, "\\theta\\,/\\,(^\\circ)", "\\omega\\,/\\,(\\mathrm{rad/s})");
      const px = (v: number) => box.l + ((v - xmin) / (xmax - xmin)) * box.w;
      const py = (v: number) => box.t + (1 - (v - ymin) / (ymax - ymin)) * box.h;
      const pts: Array<[number, number]> = res.theta.map((th, i) => [px((th * 180) / Math.PI), py(res.omega[i])]);
      polyline(ctx, pts, T.speed, 1.0, { alpha: 0.18 });
      polyline(ctx, pts.slice(0, idx + 1), T.speed, 2.0);
      dot(ctx, pts[idx][0], pts[idx][1], 5.6, T.external, T.paper);
      drawMath(ctx, `\\theta_0=${res.theta0.toFixed(2)}\\,\\mathrm{rad}\\;(=${((res.theta0 * 180) / Math.PI).toFixed(0)}^\\circ)`, 16, 22, { size: 14, color: T.body });
      return;
    }
    if (state.mode === "energy") {
      const box = plotBox(W, H, 70, 22, 22, 42);
      const errs = res.t.map((_, i) => relEnergyError(res, i));
      const hi = Math.max(1e-15, ...errs) * 1.15;
      grid(ctx, box, T, 4, 4, ticks(0, res.t_end, 4), ticks(0, hi, 4));
      axisLabels(ctx, W, H, T, "t\\,/\\,\\mathrm{s}", "|E-E_0|\\,/\\,E_0");
      const px = (t: number) => box.l + (t / res.t_end) * box.w;
      const py = (v: number) => box.t + (1 - v / hi) * box.h;
      polyline(ctx, res.t.map((t, i) => [px(t), py(errs[i])]), T.speed, 1.4);
      const tc = state.frac * res.t_end;
      polyline(ctx, [[px(tc), box.t], [px(tc), box.t + box.h]], T.external, 1.1, { dash: [4, 3] });
      drawMath(ctx, `\\max|E-E_0|/E_0=${sciTex(res.energy_rel_max,2)}`, 16, 22, { size: 14, color: T.body });
      return;
    }
    const ox = W * 0.5;
    const oy = H * 0.13;
    const len = Math.min(W * 0.43, H * 0.72);
    const th = res.theta[idx];
    const bx = ox + len * Math.sin(th);
    const by = oy + len * Math.cos(th);
    ctx.save();
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ox - 54, oy);
    ctx.lineTo(ox + 54, oy);
    ctx.stroke();
    ctx.strokeStyle = T.grid;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox, oy + len + 14);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(ox, oy, len * 0.44, Math.PI / 2 - res.theta_max, Math.PI / 2 + res.theta_max);
    ctx.stroke();
    ctx.restore();
    const trail: Array<[number, number]> = [];
    for (let i = Math.max(0, idx - 70); i <= idx; i++) trail.push([ox + len * Math.sin(res.theta[i]), oy + len * Math.cos(res.theta[i])]);
    polyline(ctx, trail, T.external, 1.3, { alpha: 0.35 });
    polyline(ctx, [[ox, oy], [bx, by]], T.muted, 3.2);
    dot(ctx, ox, oy, 6, T.ink);
    dot(ctx, bx, by, 12, T.external, T.paper);
    drawMath(ctx, `\\theta=${((th * 180) / Math.PI).toFixed(1)}^\\circ`, W - 18, 22, { size: 15, color: T.body, align: "right" });
    drawMath(ctx, `t=${res.t[idx].toFixed(2)}\\,\\mathrm{s}`, 16, 22, { size: 14, color: T.body });
    drawMath(ctx, `\\omega=${res.omega[idx].toFixed(2)}\\,\\mathrm{rad/s}`, W - 18, 46, { size: 14, color: T.body, align: "right" });
  },
  charts(res, state, T) {
    const idx = indexAt(res.t.length, state.frac);
    const amax = Math.max(0.1, ...res.theta.map((v) => Math.abs(v))) * 1.08;
    const wmax = Math.max(0.1, ...res.omega.map((v) => Math.abs(v))) * 1.08;
    const first = {
      title: "摆角 — 时间",
      series: [{ x: res.t, y: res.theta.map((v) => (v * 180) / Math.PI), color: T.speed, width: 1.6 }],
      opts: {
        xLabel: "t\\,/\\,\\mathrm{s}",
        yLabel: "\\theta\\,/\\,(^\\circ)",
        legend: false,
        markerX: res.t[idx],
        yMin: (-amax * 180) / Math.PI,
        yMax: (amax * 180) / Math.PI,
      },
    };
    if (state.mode === "energy") {
      return [
        first,
        {
          title: "归一化机械能相对偏差",
          series: [{ x: res.t, y: res.t.map((_, i) => relEnergyError(res, i)), color: T.speed, width: 1.5 }],
          opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "|E-E_0|/E_0", legend: false, markerX: res.t[idx] },
        },
      ];
    }
    return [
      first,
      {
        title: "相轨迹 $(\\theta,\\omega)$",
        series: [{ x: res.theta, y: res.omega, color: T.speed, width: 1.4 }],
        opts: {
          xLabel: "\\theta\\,/\\,\\mathrm{rad}",
          yLabel: "\\omega\\,/\\,(\\mathrm{rad/s})",
          legend: false,
          markerX: res.theta[idx],
          xMin: -amax,
          xMax: amax,
          yMin: -wmax,
          yMax: wmax,
        },
      },
    ];
  },
  readouts(res, state) {
    const idx = indexAt(res.t.length, state.frac);
    return [
      { label: "$\\theta$", value: ((res.theta[idx] * 180) / Math.PI).toFixed(1), unit: "°" },
      { label: "$\\omega$", value: res.omega[idx].toFixed(3), unit: "rad/s" },
      { label: "RK4 实测周期", value: res.period_num.toFixed(4), unit: "s" },
      { label: "周期比 $T/T_0$", value: res.ratio_num.toFixed(5), unit: "", accent: true },
      { label: "椭圆积分周期", value: res.period_elliptic.toFixed(4), unit: "s" },
      { label: "能量相对漂移", value: sciLabel(res.energy_rel_max), unit: "" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(2)}\\ \\mathrm{s}$`,
};
