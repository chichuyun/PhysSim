import { runModel } from "../../models";
import type { LissajousResult } from "../../models/types";
import { drawMath } from "../mathText";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

export const lissajousAdapter: ViewAdapter<LissajousResult> = {
  duration: 4.0,
  defaultMode: "curve",
  modes: [
    { id: "curve", label: "利萨如图形" },
    { id: "spectrum", label: "频谱识别" },
  ],
  run: (p) => runModel("lissajous", { fx: p.fx, fy: p.fy, phase_deg: p.phase_deg, amp_ratio: p.amp_ratio, noise: p.noise, duration: p.duration }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    if (state.mode === "spectrum") {
      const box = plotBox(W, H, 64, 22, 22, 42);
      const fmin = res.spec_freq[0] ?? 0.2;
      const fmax = Math.min(6.0, res.spec_freq[res.spec_freq.length - 1] ?? 6.0);
      grid(ctx, box, T, 5, 4, ticks(fmin, fmax, 5), ticks(0, 1.0, 4));
      axisLabels(ctx, W, H, T, "f\\,/\\,\\mathrm{Hz}", "\\text{归一化幅度}");
      const px = (f: number) => box.l + ((f - fmin) / (fmax - fmin)) * box.w;
      const specPts = (values: number[]): Array<[number, number]> => {
        const out: Array<[number, number]> = [];
        for (let i = 0; i < res.spec_freq.length; i++) {
          const f = res.spec_freq[i];
          if (f < fmin || f > fmax) continue;
          out.push([px(f), box.t + (1 - values[i] / 1.05) * box.h]);
        }
        return out;
      };
      polyline(ctx, specPts(res.spec_x), T.speed, 2.0);
      polyline(ctx, specPts(res.spec_y), T.external, 2.0);
      polyline(ctx, [[px(res.fx_est), box.t], [px(res.fx_est), box.t + box.h]], T.speed, 1.1, { dash: [4, 3] });
      polyline(ctx, [[px(res.fy_est), box.t], [px(res.fy_est), box.t + box.h]], T.external, 1.1, { dash: [4, 3] });
      drawMath(ctx, `f_x=${res.fx_est.toFixed(3)}\\,\\mathrm{Hz}`, px(res.fx_est) - 8, box.t + 18, { size: 14, color: T.speed, align: "right" });
      drawMath(ctx, `f_y=${res.fy_est.toFixed(3)}\\,\\mathrm{Hz}`, px(res.fy_est) + 8, box.t + 18, { size: 14, color: T.external });
      drawMath(ctx, `\\text{识别 }${res.ratio_x}:${res.ratio_y}`, W - 20, H - 10, { size: 15, color: T.body, align: "right" });
      return;
    }
    const side = Math.min(W - 150, H - 78);
    const l = (W - side) / 2;
    const t = Math.max(26, (H - side - 30) / 2 + 8);
    const box = plotBox(W, H, l, t, W - l - side, H - t - side);
    const m = Math.max(1.0, ...res.x.map((v) => Math.abs(v)), ...res.y.map((v) => Math.abs(v))) * 1.08;
    grid(ctx, box, T, 2, 2, ticks(-m, m, 2), ticks(-m, m, 2));
    const pts: Array<[number, number]> = res.x.map((x, i) => [box.l + ((x + m) / (2 * m)) * box.w, box.t + (1 - (res.y[i] + m) / (2 * m)) * box.h]);
    polyline(ctx, pts, T.speed, 1.1, { alpha: 0.16 });
    const idx = indexAt(res.t.length, state.frac);
    polyline(ctx, pts.slice(0, idx + 1), T.speed, 2.1);
    dot(ctx, pts[idx][0], pts[idx][1], 5.2, T.external, T.paper);
    drawMath(ctx, `\\text{频率比 }${res.ratio_x}:${res.ratio_y}`, 16, 22, { size: 15, color: T.body });
    drawMath(ctx, `f_x=${res.fx_est.toFixed(3)},\\quad f_y=${res.fy_est.toFixed(3)}\\,\\mathrm{Hz}`, W - 18, 22, { size: 14, color: T.body, align: "right" });
  },
  charts(res, state, T) {
    const idx = indexAt(res.t.length, state.frac);
    const fmax = Math.min(6.0, res.spec_freq[res.spec_freq.length - 1] ?? 6.0);
    const m = Math.max(1.0, ...res.x.map((v) => Math.abs(v)), ...res.y.map((v) => Math.abs(v))) * 1.08;
    return [
      {
        title: "李萨如图形 $(x,y)$",
        series: [{ x: res.x, y: res.y, color: T.speed, width: 1.35 }],
        opts: { xLabel: "x", yLabel: "y", legend: false, markerX: res.x[idx], xMin: -m, xMax: m, yMin: -m, yMax: m },
      },
      {
        title: "加噪信号的归一化频谱",
        series: [
          { x: res.spec_freq, y: res.spec_x, color: T.speed, width: 1.5, label: "x" },
          { x: res.spec_freq, y: res.spec_y, color: T.external, width: 1.5, label: "y" },
        ],
        opts: { xLabel: "f\\,/\\,\\mathrm{Hz}", yLabel: "\\text{归一化幅度}", legend: true, xMax: fmax, yMin: 0, yMax: 1.08 },
      },
    ];
  },
  readouts(res) {
    return [
      { label: "识别频率比", value: `${res.ratio_x}:${res.ratio_y}`, unit: "", accent: true },
      { label: "$\\hat f_x$", value: res.fx_est.toFixed(4), unit: "Hz" },
      { label: "$\\hat f_y$", value: res.fy_est.toFixed(4), unit: "Hz" },
      { label: "频率比失配度", value: `${(res.ratio_mismatch * 100).toFixed(3)}%`, unit: "" },
      { label: "SNR $(x)$", value: res.snr_x_db.toFixed(1), unit: "dB" },
      { label: "噪声幅值", value: res.noise.toFixed(3), unit: "" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.duration * frac).toFixed(2)}\\ \\mathrm{s}$`,
};
