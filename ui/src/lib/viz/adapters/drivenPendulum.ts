import { runModel } from "../../models";
import type { DrivenPendulumResult } from "../../models/types";
import { drawStageMath } from "../mathText";
import { revealSeries } from "../chart";
import { drawPhaseInset, symIntegerAxis } from "../stageInset";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

let forceF = 1.1;
let forceGamma = 0.2;
let forceWd = 0.6667;

const kinCache = new WeakMap<DrivenPendulumResult, { omega: number[]; alpha: number[] }>();

function kinematics(res: DrivenPendulumResult): { omega: number[]; alpha: number[] } {
  const hit = kinCache.get(res);
  if (hit) return hit;
  const n = res.t.length;
  const omega = new Array<number>(n).fill(0);
  const alpha = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const dt = Math.max(1e-12, res.t[b] - res.t[a]);
    omega[i] = (res.theta[b] - res.theta[a]) / dt;
    alpha[i] = -Math.sin(res.theta[i]) - forceGamma * omega[i] + forceF * Math.cos(forceWd * res.t[i]);
  }
  const out = { omega, alpha };
  kinCache.set(res, out);
  return out;
}

export const drivenPendulumAdapter: ViewAdapter<DrivenPendulumResult> = {
    duration: 5.0,
    defaultMode: "pendulum",
    modes: [
      { id: "pendulum", label: "摆动与相空间" },
    ],
    run: async (p) => {
      forceF = p.f;
      forceGamma = p.gamma;
      forceWd = p.wd;
      return runModel("driven_pendulum", { f: p.f, gamma: p.gamma, wd: p.wd, theta0_deg: p.theta0_deg });
    },
    draw(ctx, W, H, res, state, T) {
      ctx.fillStyle = T.paper;
      ctx.fillRect(0, 0, W, H);
      const mode = state.mode || "pendulum";
      if (mode === "pendulum") {
        const i = indexAt(res.t.length, state.frac);
        const kin = kinematics(res);
        const leftW = W * 0.58;
        const th = res.theta[i];
        // Fill the left half of the stage: centre the pivot and size the rod
        // from the actual swing envelope so the bob never clips the edge.
        let maxSin = 0.2;
        for (const a of res.theta) {
          maxSin = Math.max(maxSin, Math.abs(Math.sin(a)));
        }
        // Shift the pendulum assembly left by 10% of the animation width.
        const ox = leftW * 0.38;
        const oy = H * 0.44;
        const lenW = (ox - 28) / Math.max(0.25, maxSin);
        // A rotating pendulum sweeps a full circle; centre that circle in the
        // left stage so the rod and bob fill the area without clipping.
        const len = Math.max(130, Math.min(lenW, H * 0.37));
        const bx = ox + len * Math.sin(th);
        const by = oy + len * Math.cos(th);
        // swing arc and pivot
        const arcAbs = Math.min(Math.PI, Math.max(0.35, Math.asin(Math.min(1, maxSin))));
        ctx.save();
        ctx.strokeStyle = T.grid;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        if (maxSin > 0.985) ctx.arc(ox, oy, len, 0, Math.PI * 2);
        else ctx.arc(ox, oy, len, Math.PI * 0.5 - arcAbs, Math.PI * 0.5 + arcAbs);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = T.border;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(ox - Math.min(70, len * 0.26), oy);
        ctx.lineTo(ox + Math.min(70, len * 0.26), oy);
        ctx.stroke();
        ctx.restore();
        const trail: Array<[number, number]> = [];
        for (let k = Math.max(0, i - 110); k <= i; k++) {
          trail.push([ox + len * Math.sin(res.theta[k]), oy + len * Math.cos(res.theta[k])]);
        }
        polyline(ctx, trail, T.external, 1.8, { alpha: 0.3 });
        polyline(ctx, [[ox, oy], [bx, by]], T.muted, 4.4);
        dot(ctx, ox, oy, 7.5, T.ink);
        dot(ctx, bx, by, 16, T.external, T.paper);
        drawPhaseInset(ctx, W, H, {
          widthFrac: 0.42,
          title: "相空间 $(\\theta,\\omega)$",
          xLabel: "\\theta\\,/\\,\\text{rad}",
          yLabel: "\\omega\\,/\\,(\\text{rad/s})",
          xValues: res.theta,
          yValues: kin.omega,
          idx: i,
          T,
          color: T.speed,
          comet: true,
        });
        return;
      }
      if (mode === "poincare") {
        const box = plotBox(W, H, 50, 20, 18, 34);
        const xs = res.poincare_theta;
        const ys = res.poincare_omega;
        const xmin = -Math.PI;
        const xmax = Math.PI;
        const ymin = Math.min(...ys) * 1.12 - 0.02;
        const ymax = Math.max(...ys) * 1.12 + 0.02;
        grid(ctx, box, T, 4, 4, ticks(xmin, xmax, 4), ticks(ymin, ymax, 4));
        axisLabels(ctx, W, H, T, "\\theta\\ (\\text{mod}\\ 2\\pi)\\,/\\,\\text{rad}", "\\omega\\,/\\,(\\text{rad/s})");
        for (let i = 0; i < xs.length; i++) {
          if (i / xs.length > state.frac + 0.02) break;
          const px = box.l + ((xs[i] - xmin) / (xmax - xmin)) * box.w;
          const py = box.t + (1 - (ys[i] - ymin) / (ymax - ymin)) * box.h;
          dot(ctx, px, py, 2.6, T.speed);
        }
        return;
      }
      if (mode === "bifurcation") {
        const box = plotBox(W, H, 50, 20, 18, 34);
        const fs = res.bif_f;
        const fmin = fs[0];
        const fmax = fs[fs.length - 1];
        grid(ctx, box, T, 5, 4, ticks(fmin, fmax, 5), ["-\\pi", "-\\pi/2", "0", "\\pi/2", "\\pi"]);
        axisLabels(ctx, W, H, T, "\\text{驱动力幅值 }F", "\\theta\\,/\\,\\text{rad}");
        ctx.save();
        ctx.globalAlpha = 0.75;
        for (let i = 0; i < fs.length; i++) {
          const px = box.l + ((fs[i] - fmin) / (fmax - fmin)) * box.w;
          for (let j = 0; j < res.bif_samples; j++) {
            const th = res.bif_theta[i * res.bif_samples + j];
            const py = box.t + (1 - (th + Math.PI) / (2 * Math.PI)) * box.h;
            ctx.fillStyle = "#1d4ed8";
            ctx.fillRect(px - 0.8, py - 0.8, 1.7, 1.7);
          }
        }
        ctx.restore();
        return;
      }
      // spectrum
      const box = plotBox(W, H, 52, 20, 18, 34);
      const fmaxSpec = 1.2;
      grid(ctx, box, T, 6, 4, ticks(0, fmaxSpec, 6), ["-90", "-60", "-30", "0", "0"]);
      // y ticks: -90..0 across 4 divisions -> labels for 5 values
      axisLabels(ctx, W, H, T, "f\\,/\\,\\text{Hz}", "\\text{相对功率}\\,/\\,\\text{dB}");
      const pts: Array<[number, number]> = [];
      for (let i = 0; i < res.spec_freq.length; i++) {
        if (res.spec_freq[i] > fmaxSpec) break;
        const px = box.l + (res.spec_freq[i] / fmaxSpec) * box.w;
        const py = box.t + (1 - (Math.max(-90, Math.min(0, res.spec_db[i])) + 90) / 90) * box.h;
        pts.push([px, py]);
      }
      polyline(ctx, pts, T.speed, 1.6);
      const fx = box.l + (0.106 / fmaxSpec) * box.w;
      polyline(ctx, [[fx, box.t], [fx, box.t + box.h]], T.external, 1.2, { dash: [4, 3] });
      drawStageMath(ctx, "\\text{驱动频率 }0.106\\,\\text{Hz}", fx + 6, box.t + 14, { size: 14.5, color: T.external });
    },
    charts: (res, state, T) => {
      const idx = indexAt(res.t.length, state.frac);
      const kin = kinematics(res);
      const upTo = idx + 1;
      const omegaAxis = symIntegerAxis(Math.max(0.1, ...kin.omega.map(Math.abs)));
      const angleAxis = symIntegerAxis(Math.max(0.1, ...res.theta.map(Math.abs)));
      const omegaChart = {
        title: "角速度 - 时间",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: res.t, y: kin.omega, color: T.speed, width: 1.5 }], upTo),
        opts: {
          xLabel: "t\\,/\\,\\text{s}",
          yLabel: "\\omega\\,/\\,(\\text{rad/s})",
          legend: false,
          markerX: res.t[idx],
          yMin: omegaAxis.min,
          yMax: omegaAxis.max,
          yStep: omegaAxis.step,
          zeroLine: true,
          pad: { l: 78 },
        },
      };
      const angleChart = {
        title: "角度 - 时间",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: res.t, y: res.theta, color: T.speed, width: 1.5 }], upTo),
        opts: {
          xLabel: "t\\,/\\,\\text{s}",
          yLabel: "\\theta\\,/\\,\\text{rad}",
          legend: false,
          markerX: res.t[idx],
          yMin: angleAxis.min,
          yMax: angleAxis.max,
          yStep: angleAxis.step,
          zeroLine: true,
          pad: { l: 78 },
        },
      };
      return [omegaChart, angleChart];
    },
    readouts: (res, state) => {
      const i = indexAt(res.t.length, state.frac);
      return [
        { label: "$\\lambda$", value: res.lambda.toFixed(4), unit: "$\\text{s}^{-1}$", accent: true },
        { label: "最大偏角", value: res.max_theta.toFixed(2), unit: "rad" },
        { label: "$\\theta(t)$", value: res.theta[i].toFixed(2), unit: "rad" },
        { label: "驱动周期", value: res.period.toFixed(2), unit: "s" },
        { label: "$\\lambda$ 扫描最大值", value: Math.max(...res.lyap_lambda).toFixed(3), unit: "" },
        { label: "庞加莱点", value: String(res.poincare_theta.length), unit: "" },
      ];
    },
    cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(1)}\\ \\text{s}$`,
  };
