import { runModel } from "../../models";
import type { GasDiffusionResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
export const gasDiffusionAdapter: ViewAdapter<GasDiffusionResult> = {
  duration: 4.0, defaultMode: "paths",
  modes: [{ id: "paths", label: "随机飞行" }, { id: "histogram", label: "位移分布" }],
  run: (p) => runModel("gas_diffusion", { temp_k: p.temp_k, pressure_kpa: p.pressure_kpa, diameter_nm: p.diameter_nm, particles: p.particles, steps: p.steps }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 64, 34, 22, 42);
    if (state.mode === "histogram") {
      const dx = res.hist_centers_um[1] - res.hist_centers_um[0];
      const xmin = res.hist_centers_um[0] - dx / 2, xmax = res.hist_centers_um[res.hist_centers_um.length - 1] + dx / 2;
      const ymax = Math.max(...res.hist_pdf_per_um, ...res.gauss_pdf_per_um) * 1.12;
      grid(ctx, box, T, 4, 4, ticks(xmin, xmax, 4), ticks(0, ymax, 4));
      axisLabels(ctx, W, H, T, "\\Delta x\\,/\\,\\mathrm{\\mu m}", "\\mathrm{pdf}\\,/\\,\\mathrm{\\mu m^{-1}}");
      const bw = (dx / (xmax - xmin)) * box.w;
      for (let i = 0; i < res.hist_centers_um.length; i++) {
        const x = box.l + ((res.hist_centers_um[i] - xmin) / (xmax - xmin)) * box.w;
        const h = (res.hist_pdf_per_um[i] / ymax) * box.h;
        ctx.fillStyle = T.speed; ctx.globalAlpha = 0.45; ctx.fillRect(x - bw / 2, box.t + box.h - h, bw, h); ctx.globalAlpha = 1;
      }
      polyline(ctx, res.hist_centers_um.map((x, i) => [box.l + ((x - xmin) / (xmax - xmin)) * box.w, box.t + (1 - res.gauss_pdf_per_um[i] / ymax) * box.h]), T.external, 2.2);
      drawMath(ctx, `\\text{固定种子随机飞行，}N=${res.particles}`, 16, 22, { size: 14, color: T.body });
      return;
    }
    let m = 0.05;
    for (let i = 0; i < 12 * res.traj_points; i++) m = Math.max(m, Math.abs(res.traj_x_um[i] ?? 0), Math.abs(res.traj_y_um[i] ?? 0));
    m *= 1.12;
    grid(ctx, box, T, 4, 4, ticks(-m, m, 4), ticks(-m, m, 4));
    axisLabels(ctx, W, H, T, "x\\,/\\,\\mathrm{\\mu m}", "y\\,/\\,\\mathrm{\\mu m}");
    const pi = Math.min(12, res.traj_particles);
    const upto = indexAt(res.traj_points, state.frac);
    const palette = ["#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b", "#e377c2", "#7f7f7f", "#bcbd22", "#17becf", "#3b82f6", "#f59e0b"];
    for (let p = 0; p < pi; p++) {
      const pts: Array<[number, number]> = [];
      for (let k = 0; k <= upto; k++) {
        const off = p * res.traj_points + k;
        pts.push([box.l + ((res.traj_x_um[off] + m) / (2 * m)) * box.w, box.t + (1 - (res.traj_y_um[off] + m) / (2 * m)) * box.h]);
      }
      polyline(ctx, pts, palette[p % palette.length], 1.25, { alpha: 0.85 });
      const last = pts[pts.length - 1]; if (last) dot(ctx, last[0], last[1], 2.6, palette[p % palette.length]);
    }
    drawMath(ctx, `N=${res.particles},\\quad \\text{步数}=${res.steps}`, 16, 22, { size: 14, color: T.body });
    drawMath(ctx, `t=${(res.t_end_s * state.frac * 1e9).toFixed(2)}\\,\\mathrm{ns}`, W - 18, 22, { size: 14, color: T.body, align: "right" });
  },
  charts(res, state, T) {
    const idx = indexAt(res.msd_times_s.length, state.frac);
    return [
      { title: "三维均方位移与拟合", series: [{ x: res.msd_times_s.map((t) => t * 1e9), y: res.msd_m2.map((v) => v * 1e12), color: T.speed, width: 1.2, label: "MC" }, { x: res.msd_times_s.map((t) => t * 1e9), y: res.theory_msd_m2.map((v) => v * 1e12), color: T.external, width: 1.8, label: "6Dt" }], opts: { xLabel: "t\\,/\\,\\mathrm{ns}", yLabel: "\\langle r^2\\rangle\\,/\\,\\mathrm{\\mu m^2}", legend: true, markerX: res.msd_times_s[idx] * 1e9 } },
      { title: "末态位移分布", series: [{ x: res.hist_centers_um, y: res.hist_pdf_per_um, color: T.speed, width: 1.6, label: "MC" }, { x: res.hist_centers_um, y: res.gauss_pdf_per_um, color: T.external, width: 1.6, label: "Gauss" }], opts: { xLabel: "\\Delta x\\,/\\,\\mathrm{\\mu m}", yLabel: "\\mathrm{pdf}", legend: true } },
    ];
  },
  readouts(res) {
    return [
      { label: "$D_{\\mathrm{fit}}$", value: sciLabel(res.d_fit, 2), unit: "$\\mathrm{m^2/s}$", accent: true },
      { label: "$D_{\\mathrm{theory}}$", value: sciLabel(res.d_theory, 2), unit: "$\\mathrm{m^2/s}$" },
      { label: "拟合相对差", value: `${(res.rel_error * 100).toFixed(2)}%`, unit: "" },
      { label: "$R^2$", value: res.r2.toFixed(5), unit: "" },
      { label: "平均自由程", value: (res.lambda_m * 1e9).toFixed(2), unit: "nm" },
      { label: "$\\bar v$", value: res.vbar_m_s.toFixed(1), unit: "m/s" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t_end_s * frac * 1e9).toFixed(2)}\\ \\mathrm{ns}$`,
};
