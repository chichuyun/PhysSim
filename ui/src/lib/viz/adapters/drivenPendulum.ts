import { runModel } from "../../models";
import type { DrivenPendulumResult } from "../../models/types";
import { drawMath } from "../mathText";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

export const drivenPendulumAdapter: ViewAdapter<DrivenPendulumResult> = {
    duration: 5.0,
    defaultMode: "pendulum",
    modes: [
      { id: "pendulum", label: "摆动" },
      { id: "poincare", label: "庞加莱截面" },
      { id: "bifurcation", label: "分岔图" },
      { id: "spectrum", label: "功率谱" },
    ],
    run: (p) => runModel("driven_pendulum", { f: p.f, gamma: p.gamma, wd: p.wd, theta0_deg: p.theta0_deg }),
    draw(ctx, W, H, res, state, T) {
      ctx.fillStyle = T.paper;
      ctx.fillRect(0, 0, W, H);
      const mode = state.mode || "pendulum";
      if (mode === "pendulum") {
        const i = indexAt(res.t.length, state.frac);
        const th = res.theta[i];
        const ox = W * 0.5;
        const oy = H * 0.12;
        const len = Math.min(W * 0.40, H * 0.80);
        const bx = ox + len * Math.sin(th);
        const by = oy + len * Math.cos(th);
        // swing arc
        ctx.save();
        ctx.strokeStyle = T.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ox, oy, len, Math.PI * 0.25, Math.PI * 0.75);
        ctx.stroke();
        ctx.restore();
        polyline(ctx, [[ox, oy], [bx, by]], T.muted, 3.2);
        dot(ctx, ox, oy, 6, T.ink);
        dot(ctx, bx, by, 12, T.external, T.paper);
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
        axisLabels(ctx, W, H, T, "\\theta\\ (\\mathrm{mod}\\ 2\\pi)\\,/\\,\\mathrm{rad}", "\\omega\\,/\\,(\\mathrm{rad/s})");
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
        axisLabels(ctx, W, H, T, "\\text{驱动力幅值 }F", "\\theta\\,/\\,\\mathrm{rad}");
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
      axisLabels(ctx, W, H, T, "f\\,/\\,\\mathrm{Hz}", "\\text{相对功率}\\,/\\,\\mathrm{dB}");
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
      drawMath(ctx, "\\text{驱动频率 }0.106\\,\\mathrm{Hz}", fx + 6, box.t + 14, { size: 14.5, color: T.external });
    },
    charts: (res, state, T) => {
      const bifur = state.mode === "bifurcation" || state.mode === "spectrum";
      const lerp = (arr: number[], frac: number) => arr[indexAt(arr.length, frac)];
      const marker = res.t[indexAt(res.t.length, state.frac)];
      const first: ReturnType<ViewAdapter<DrivenPendulumResult>["charts"]>[0] =
        bifur
          ? {
              title: "稳态摆角功率谱",
              series: [{ x: res.spec_freq, y: res.spec_db, color: T.speed, width: 1.4 }],
              opts: { xLabel: "f\\,/\\,\\mathrm{Hz}", yLabel: "\\mathrm{dB}", xMax: 1.2, yMin: -90, yMax: 5, legend: false },
            }
          : {
              title: "李雅普诺夫指数扫描 $\\lambda(F)$",
              series: [{ x: res.lyap_f, y: res.lyap_lambda, color: T.speed, width: 1.8 }],
              opts: { xLabel: "F", yLabel: "\\lambda", legend: false, zeroLine: true },
            };
      const second: ReturnType<ViewAdapter<DrivenPendulumResult>["charts"]>[1] = {
        title: bifur ? "摆角 — 时间" : "庞加莱截面 $(\\theta_n,\\ \\omega_n)$",
        series:
          bifur
            ? [{ x: res.t, y: res.theta, color: T.speed, width: 1.3 }]
            : [{ x: res.poincare_theta, y: res.poincare_omega, color: T.speed, width: 0.3, points: true, alpha: 0.85 }],
        opts:
          bifur
            ? { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "\\theta\\,/\\,\\mathrm{rad}", legend: false, markerX: marker }
            : { xLabel: "\\theta\\ (\\mathrm{mod}\\ 2\\pi)\\,/\\,\\mathrm{rad}", yLabel: "\\omega\\,/\\,(\\mathrm{rad/s})", legend: false },
      };
      void lerp;
      return [first, second];
    },
    readouts: (res, state) => {
      const i = indexAt(res.t.length, state.frac);
      return [
        { label: "$\\lambda$", value: res.lambda.toFixed(4), unit: "$\\mathrm{s^{-1}}$", accent: true },
        { label: "最大偏角", value: res.max_theta.toFixed(2), unit: "rad" },
        { label: "$\\theta(t)$", value: res.theta[i].toFixed(2), unit: "rad" },
        { label: "驱动周期", value: res.period.toFixed(2), unit: "s" },
        { label: "$\\lambda$ 扫描最大值", value: Math.max(...res.lyap_lambda).toFixed(3), unit: "" },
        { label: "庞加莱点", value: String(res.poincare_theta.length), unit: "" },
      ];
    },
    cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(1)}\\ \\mathrm{s}$`,
  };
