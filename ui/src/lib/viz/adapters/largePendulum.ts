import { runModel } from "../../models";
import type { LargePendulumResult } from "../../models/types";
import { sciLabel, sciTex } from "../sci";
import { drawStageMath } from "../mathText";
import { revealSeries } from "../chart";
import { drawPhaseInset, symIntegerAxis } from "../stageInset";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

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
    { id: "motion", label: "摆动与相轨迹" },
    { id: "energy", label: "能量守恒" },
  ],
  run: (p) => runModel("large_pendulum", { length: p.length, theta0_deg: p.theta0_deg, t_end: p.t_end }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const nf = res.t.length;
    const idx = indexAt(nf, state.frac);
    if (state.mode === "energy") {
      const box = plotBox(W, H, 70, 22, 22, 42);
      const errs = res.t.map((_, i) => relEnergyError(res, i));
      const hi = Math.max(1e-15, ...errs) * 1.15;
      grid(ctx, box, T, 4, 4, ticks(0, res.t_end, 4), ticks(0, hi, 4));
      axisLabels(ctx, W, H, T, "t\\,/\\,\\text{s}", "|E-E_0|\\,/\\,E_0");
      const px = (t: number) => box.l + (t / res.t_end) * box.w;
      const py = (v: number) => box.t + (1 - v / hi) * box.h;
      polyline(ctx, res.t.map((t, i) => [px(t), py(errs[i])]), T.speed, 1.4);
      const tc = state.frac * res.t_end;
      polyline(ctx, [[px(tc), box.t], [px(tc), box.t + box.h]], T.external, 1.1, { dash: [4, 3] });
      drawStageMath(ctx, `\\max|E-E_0|/E_0=${sciTex(res.energy_rel_max, 2)}`, 16, 22, { size: 14, color: T.body });
      return;
    }

    const leftW = W * 0.7;
    // Keep the canvas frame fixed; shift only the pendulum device right 5% of W
    // and up 10% of H.
    const ox = leftW * 0.5 - W * 0.15 + W * 0.05;
    const oy = H * 0.5 - H * 0.10;
    const len = Math.min(leftW * 0.44, H * 0.42);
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
    ctx.lineTo(ox, oy + len + 16);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(ox, oy, len, Math.PI / 2 - res.theta_max, Math.PI / 2 + res.theta_max);
    ctx.stroke();
    ctx.restore();

    const trail: Array<[number, number]> = [];
    for (let i = Math.max(0, idx - 90); i <= idx; i++) {
      trail.push([ox + len * Math.sin(res.theta[i]), oy + len * Math.cos(res.theta[i])]);
    }
    polyline(ctx, trail, T.external, 1.4, { alpha: 0.35 });
    polyline(ctx, [[ox, oy], [bx, by]], T.muted, 3.2);
    dot(ctx, ox, oy, 6, T.ink);
    dot(ctx, bx, by, 12, T.external, T.paper);

    drawPhaseInset(ctx, W, H, {
      widthFrac: 0.3,
      title: "相轨迹 $(\\theta,\\omega)$",
      xLabel: "\\theta°",
      yLabel: "\\omega\\,/\\,(\\text{rad/s})",
      xValues: res.theta.map((v) => (v * 180) / Math.PI),
      yValues: res.omega,
      idx,
      T,
      color: T.speed,
      comet: true,
    });
  },
  charts(res, state, T) {
    const idx = indexAt(res.t.length, state.frac);
    const tStep = res.t_end <= 30 ? 5 : 10;
    const upTo = idx + 1;
    const thetaDeg = res.theta.map((v) => (v * 180) / Math.PI);
    const alpha = res.theta.map((v) => -(res.g / res.length) * Math.sin(v));
    const alphaAxis = symIntegerAxis(Math.max(0.1, ...alpha.map(Math.abs)));
    const omegaAxis = symIntegerAxis(Math.max(0.1, ...res.omega.map(Math.abs)));
    const thetaBound = Math.max(30, Math.ceil((res.theta_max * 180) / Math.PI / 30) * 30);
    const angleChart = {
      title: "摆角 - 时间",
      series: revealSeries([{ x: res.t, y: thetaDeg, color: T.speed, width: 1.6 }], upTo),
      opts: {
        xLabel: "t\\,/\\,\\text{s}",
        yLabel: "\\theta°",
        legend: false,
        markerX: res.t[idx],
        xStep: tStep,
        yMin: -thetaBound,
        yMax: thetaBound,
        yStep: thetaBound / 3,
        pad: { l: 78 },
      },
    };
    if (state.mode === "energy") {
      return [
        angleChart,
        {
          title: "归一化机械能相对偏差",
          series: revealSeries(
            [{ x: res.t, y: res.t.map((_, i) => relEnergyError(res, i)), color: T.speed, width: 1.5 }],
            upTo,
          ),
          opts: { xLabel: "t\\,/\\,\\text{s}", yLabel: "|E-E_0|/E_0", legend: false, markerX: res.t[idx], xStep: tStep, pad: { l: 78 } },
        },
      ];
    }
    const alphaChart = {
      title: "角加速度 - 时间",
      series: revealSeries([{ x: res.t, y: alpha, color: T.speed, width: 1.5 }], upTo),
      opts: {
        xLabel: "t\\,/\\,\\text{s}",
        yLabel: "\\alpha\\,/\\,(\\text{rad/s}^2)",
        legend: false,
        markerX: res.t[idx],
        xStep: tStep,
        yMin: alphaAxis.min,
        yMax: alphaAxis.max,
        yStep: alphaAxis.step,
        zeroLine: true,
        pad: { l: 78 },
      },
    };
    const omegaChart = {
      title: "角速度 - 时间",
      series: revealSeries([{ x: res.t, y: res.omega, color: T.speed, width: 1.5 }], upTo),
      opts: {
        xLabel: "t\\,/\\,\\text{s}",
        yLabel: "\\omega\\,/\\,(\\text{rad/s})",
        legend: false,
        markerX: res.t[idx],
        xStep: tStep,
        yMin: omegaAxis.min,
        yMax: omegaAxis.max,
        yStep: omegaAxis.step,
        zeroLine: true,
        pad: { l: 78 },
      },
    };
    return [alphaChart, omegaChart, angleChart];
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
  cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(2)}\\ \\text{s}$`,
};