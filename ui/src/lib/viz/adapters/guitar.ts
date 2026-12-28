import { runModel } from "../../models";
import type { GuitarResult } from "../../models/types";
import { sciLabel, sciTex } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, bounds, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

function profileAt(res: GuitarResult, fi: number): number[] {
  const n = res.n_cells + 1;
  return res.frames.slice(fi * n, (fi + 1) * n);
}

export const guitarAdapter: ViewAdapter<GuitarResult> = {
  duration: 4.0,
  defaultMode: "string",
  modes: [
    { id: "string", label: "拨弦波形" },
    { id: "pitch", label: "音高偏差" },
    { id: "energy", label: "能量守恒" },
  ],
  run: (p) => runModel("guitar", { tension: p.tension, mu: p.mu, length: p.length, pluck: p.pluck, courant: p.courant, n_cells: p.n_cells }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const nf = res.frame_times.length;
    const idx = indexAt(nf, state.frac);
    const n = res.n_cells + 1;
    const box = plotBox(W, H, 62, 22, 22, 42);
    if (state.mode === "pitch") {
      const [ymin, ymax] = bounds(res.disp_cents, 0.1);
      grid(ctx, box, T, 4, 4, ticks(8, 256, 4), ticks(ymin, ymax, 4));
      axisLabels(ctx, W, H, T, "N", "\\Delta f\\,/\\,\\mathrm{cents}");
      const px = (v: number) => box.l + ((v - 8) / 248) * box.w;
      const py = (v: number) => box.t + (1 - (v - ymin) / (ymax - ymin)) * box.h;
      if (ymin < 0 && ymax > 0) polyline(ctx, [[box.l, py(0)], [box.l + box.w, py(0)]], T.muted, 1.0, { dash: [4, 3] });
      polyline(ctx, res.disp_n.map((v, i) => [px(v), py(res.disp_cents[i])]), T.speed, 2.1);
      polyline(ctx, [[px(res.n_cells), box.t], [px(res.n_cells), box.t + box.h]], T.external, 1.2, { dash: [4, 3] });
      dot(ctx, px(res.n_cells), py(res.pitch_theory_cents), 5.8, T.external, T.paper);
      drawMath(ctx, `N=${res.n_cells},\\quad r=${res.courant.toFixed(2)}`, 16, 22, { size: 14, color: T.body });
      drawMath(ctx, `\\Delta f_{\\mathrm{th}}=${res.pitch_theory_cents.toFixed(2)}\\,\\mathrm{cents}`, W - 18, 22, { size: 14, color: T.external, align: "right" });
      return;
    }
    if (state.mode === "energy") {
      const e0 = Math.max(1e-300, res.energy[0] ?? 1);
      const dev = res.energy.map((e) => (e / e0 - 1) * 1e12);
      const dmax = Math.max(1e-18, ...dev.map((v) => Math.abs(v))) * 1.15;
      const ymin = -dmax;
      const ymax = dmax;
      const tmax = Math.max(1e-9, res.energy_t[res.energy_t.length - 1] ?? res.t_end);
      grid(ctx, box, T, 4, 4, ticks(0, tmax * 1000, 4), ticks(ymin, ymax, 4));
      axisLabels(ctx, W, H, T, "t\\,/\\,\\mathrm{ms}", "(E/E_0-1)\\times10^{12}");
      const px = (t: number) => box.l + (t / tmax) * box.w;
      const py = (v: number) => box.t + (1 - (v - ymin) / (ymax - ymin)) * box.h;
      polyline(ctx, res.energy_t.map((t, i) => [px(t), py(dev[i])]), T.speed, 1.7);
      const tc = state.frac * tmax;
      polyline(ctx, [[px(tc), box.t], [px(tc), box.t + box.h]], T.external, 1.1, { dash: [4, 3] });
      drawMath(ctx, `\\text{离散能量相对漂移 }${sciTex(res.energy_rel_max,2)}`, 16, 22, { size: 14, color: T.body });
      return;
    }
    // String mode: animate the computed grid profile in slow motion.
    const cy = H * 0.53;
    const x0 = W * 0.08;
    const x1 = W * 0.92;
    const scaleY = Math.min(H * 0.60, 260) / (2 * 0.0053);
    const cur = profileAt(res, idx);
    const init = res.initial_profile;
    ctx.save();
    ctx.strokeStyle = T.grid;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x0, cy);
    ctx.lineTo(x1, cy);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = T.muted;
    ctx.fillRect(x0 - 6, cy - 34, 6, 68);
    ctx.fillRect(x1, cy - 34, 6, 68);
    const px = (i: number) => x0 + (i / res.n_cells) * (x1 - x0);
    const py = (u: number) => cy - u * scaleY;
    polyline(ctx, init.map((u, i) => [px(i), py(u)]), T.muted, 1.2, { dash: [4, 3], alpha: 0.55 });
    polyline(ctx, cur.map((u, i) => [px(i), py(u)]), T.speed, 2.7);
    for (let i = 0; i < n; i += Math.max(1, Math.round(res.n_cells / 16))) dot(ctx, px(i), py(cur[i]), 1.8, T.speed);
    dot(ctx, x0, cy, 4.5, T.ink);
    dot(ctx, x1, cy, 4.5, T.ink);
    drawMath(ctx, `N=${res.n_cells},\\quad r=${res.courant.toFixed(2)}`, 16, 22, { size: 14, color: T.body });
    drawMath(ctx, `t=${(res.frame_times[idx] * 1000).toFixed(2)}\\,\\mathrm{ms}`, W - 18, 22, { size: 14, color: T.body, align: "right" });
  },
  charts(res, state, T) {
    const nf = res.frame_times.length;
    const idx = indexAt(nf, state.frac);
    const n = res.n_cells + 1;
    const xgrid = Array.from({ length: n }, (_, i) => i / res.n_cells);
    if (state.mode === "pitch") {
      return [
        {
          title: "中点信号基频窗谱",
          series: [{ x: res.spectrum_freq, y: res.spectrum_mag, color: T.speed, width: 1.7 }],
          opts: { xLabel: "f\\,/\\,\\mathrm{Hz}", yLabel: "\\text{归一化幅度}", legend: false, markerX: res.f_est },
        },
        {
          title: "音高偏差随网格数 $N$ 的变化",
          series: [{ x: res.disp_n, y: res.disp_cents, color: T.speed, width: 1.8 }],
          opts: { xLabel: "N", yLabel: "\\Delta f\\,/\\,\\mathrm{cents}", legend: false, zeroLine: true, markerX: res.n_cells },
        },
      ];
    }
    const e0 = Math.max(1e-300, res.energy[0] ?? 1);
    const current = profileAt(res, idx);
    const dev = res.energy.map((e) => (e / e0 - 1) * 1e12);
    const dmax = Math.max(1e-9, ...dev.map((v) => Math.abs(v))) * 1.15;
    return [
      {
        title: "弦形快照 $u(x,t)$",
        series: [
          { x: xgrid, y: current, color: T.speed, width: 1.7, label: "\\text{当前}" },
          { x: xgrid, y: res.initial_profile, color: T.muted, width: 1.2, dash: true, label: "t=0" },
        ],
        opts: { xLabel: "x/L", yLabel: "u\\,/\\,\\mathrm{m}", legend: true, yMin: -0.0057, yMax: 0.0057 },
      },
      {
        title: "离散总能量偏差 $(E/E_0-1)\\times10^{12}$",
        series: [{ x: res.energy_t.map((t) => t * 1000), y: dev, color: T.speed, width: 1.45 }],
        opts: { xLabel: "t\\,/\\,\\mathrm{ms}", yLabel: "(E/E_0-1)\\times10^{12}", legend: false, yMin: -dmax, yMax: dmax },
      },
    ];
  },
  readouts(res) {
    return [
      { label: "连续弦目标 $f_0$", value: res.f_target.toFixed(3), unit: "Hz" },
      { label: "离散理论 $f_1^{\\mathrm{num}}$", value: res.f_fund_num.toFixed(4), unit: "Hz" },
      { label: "模拟谱峰 $\\hat f$", value: res.f_est.toFixed(4), unit: "Hz" },
      { label: "音高偏差", value: `${res.pitch_error_cents.toFixed(3)} cents`, unit: "", accent: true },
      { label: "离散能量漂移", value: sciLabel(res.energy_rel_max), unit: "" },
      { label: "网格 / Courant", value: `${res.n_cells} / ${res.courant.toFixed(2)}`, unit: "" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t_end * frac * 1000).toFixed(2)}\\ \\mathrm{ms}$`,
};
