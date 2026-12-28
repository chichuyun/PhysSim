import { runModel } from "../../models";
import type { MixedBoundaryResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
function mix(t: number): string {
  const x = Math.max(0, Math.min(1, t)); const a = [31, 59, 115], b = [244, 244, 236], c = [155, 34, 38];
  const rgb = x < 0.5 ? a.map((v, i) => Math.round(v + (b[i] - v) * (x * 2))) : b.map((v, i) => Math.round(v + (c[i] - v) * ((x - 0.5) * 2)));
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}
export const mixedBoundaryAdapter: ViewAdapter<MixedBoundaryResult> = {
  duration: 2.0, defaultMode: "profile",
  modes: [{ id: "profile", label: "电势剖面" }, { id: "potential", label: "二维电势" }, { id: "walk", label: "随机游走" }],
  run: (p) => runModel("mixed", { voltage_v: p.voltage_v, eps_lower: p.eps_lower, eps_upper: p.eps_upper, interface_fraction: p.interface_fraction, walkers: p.walkers, max_steps: p.max_steps }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 66, 34, 24, 42);
    if (state.mode === "profile") {
      const ymax = res.probe_phi_analytic_v[res.probe_phi_analytic_v.length - 1] * 1.05;
      grid(ctx, box, T, 4, 4, ticks(0, res.probe_y_mm[res.probe_y_mm.length - 1], 4), ticks(0, ymax, 4));
      axisLabels(ctx, W, H, T, "y\\,/\\,\\mathrm{mm}", "\\varphi\\,/\\,\\mathrm{V}");
      const py = (v: number) => box.t + (1 - v / ymax) * box.h;
      polyline(ctx, res.probe_y_mm.map((y, i) => [box.l + (y / res.probe_y_mm[res.probe_y_mm.length - 1]) * box.w, py(res.probe_phi_analytic_v[i])]), T.external, 2.2);
      polyline(ctx, res.probe_y_mm.map((y, i) => [box.l + (y / res.probe_y_mm[res.probe_y_mm.length - 1]) * box.w, py(res.probe_phi_mc_v[i])]), T.speed, 1.6, { dash: [4, 3] });
      for (let i = 0; i < res.probe_y_mm.length; i++) dot(ctx, box.l + (res.probe_y_mm[i] / res.probe_y_mm[res.probe_y_mm.length - 1]) * box.w, py(res.probe_phi_mc_v[i]), 2.8, T.speed);
      const ip = indexAt(res.probe_y_mm.length, state.frac);
      const probeX = box.l + (res.probe_y_mm[ip] / res.probe_y_mm[res.probe_y_mm.length - 1]) * box.w;
      dot(ctx, probeX, py(res.probe_phi_analytic_v[ip]), 5.5, T.external, T.paper);
      dot(ctx, probeX, py(res.probe_phi_mc_v[ip]), 4.5, T.speed, T.paper);
      drawMath(ctx, `\\text{MC }\\varphi_i=${res.interface_phi_mc_v.toFixed(1)}\\,\\mathrm{V},\\quad \\text{解析 }${res.interface_phi_analytic_v.toFixed(1)}\\,\\mathrm{V}`, 16, 18, { size: 14, color: T.body });
      return;
    }
    if (state.mode === "potential") {
      const nx = res.grid_nx, ny = res.grid_ny, step = 2;
      const x0 = res.grid_x_mm[0], x1 = res.grid_x_mm[nx - 1], y0 = res.grid_y_mm[0], y1 = res.grid_y_mm[ny - 1];
      grid(ctx, box, T, 4, 4, ticks(x0, x1, 4), ticks(y0, y1, 4));
      axisLabels(ctx, W, H, T, "x\\,/\\,\\mathrm{mm}", "y\\,/\\,\\mathrm{mm}");
      for (let j = 0; j < ny - 1; j += step) for (let i = 0; i < nx - 1; i += step) {
        const xa = box.l + ((res.grid_x_mm[i] - x0) / (x1 - x0)) * box.w, xb = box.l + ((res.grid_x_mm[Math.min(i + step, nx - 1)] - x0) / (x1 - x0)) * box.w;
        const ya = box.t + (1 - (res.grid_y_mm[Math.min(j + step, ny - 1)] - y0) / (y1 - y0)) * box.h, yb = box.t + (1 - (res.grid_y_mm[j] - y0) / (y1 - y0)) * box.h;
        ctx.fillStyle = mix(res.phi_grid_v[i + j * nx] / res.voltage_v); ctx.fillRect(xa, ya - 0.5, xb - xa + 0.9, yb - ya + 1.1);
      }
      const yi = box.t + (1 - (res.interface_y_mm - y0) / (y1 - y0)) * box.h;
      polyline(ctx, [[box.l, yi], [box.l + box.w, yi]], "white", 1.1, { dash: [5, 4] });
      // A bright movable probe travels down the mid-plane to show the field direction across the dielectric interface.
      const pyProbe = box.t + (1 - state.frac) * box.h, pxProbe = box.l + box.w * 0.5;
      dot(ctx, pxProbe, pyProbe, 6, T.external, T.paper);
      polyline(ctx, [[pxProbe, box.t], [pxProbe, pyProbe]], T.external, 1.3, { alpha: 0.45, dash: [3, 4] });
      drawMath(ctx, `\\varepsilon_1=${res.eps_lower.toFixed(1)},\\quad \\varepsilon_2=${res.eps_upper.toFixed(1)}`, 16, 18, { size: 14, color: T.body });
      drawMath(ctx, `\\text{界面 }y=${res.interface_y_mm.toFixed(2)}\\,\\mathrm{mm}`, W - 18, 18, { size: 13.5, color: T.external, align: "right" });
      return;
    }
    const x0 = res.grid_x_mm[0], x1 = res.grid_x_mm[res.grid_nx - 1], y0 = res.grid_y_mm[0], y1 = res.grid_y_mm[res.grid_ny - 1];
    grid(ctx, box, T, 4, 4, ticks(x0, x1, 4), ticks(y0, y1, 4));
    axisLabels(ctx, W, H, T, "x\\,/\\,\\mathrm{mm}", "y\\,/\\,\\mathrm{mm}");
    const px = (x: number) => box.l + ((x - x0) / (x1 - x0)) * box.w, py = (y: number) => box.t + (1 - (y - y0) / (y1 - y0)) * box.h;
    let start = 0;
    const cols = ["#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b"];
    for (let k = 0; k < res.walk_offsets.length; k++) {
      const len = res.walk_offsets[k], pts: Array<[number, number]> = [];
      // Walkers are revealed along their own path length, so the animation shows random flight and trapping at the interface.
      const visible = Math.max(1, Math.ceil(len * state.frac));
      const walkShift = ((k * 37) % Math.max(1, res.max_steps)) / Math.max(1, res.max_steps) * 0.0;
      for (let i = start; i < start + Math.max(1, Math.min(len, visible - Math.floor(walkShift * len))); i++) pts.push([px(res.walk_x_mm[i]), py(res.walk_y_mm[i])]);
      polyline(ctx, pts, cols[k % cols.length], 1.35, { alpha: 0.86 });
      if (pts.length) dot(ctx, pts[pts.length - 1][0], pts[pts.length - 1][1], 3.6, cols[k % cols.length], T.paper);
      start += len;
    }
    polyline(ctx, [[box.l, py(res.interface_y_mm)], [box.l + box.w, py(res.interface_y_mm)]], T.muted, 1.0, { dash: [4, 3] });
    drawMath(ctx, `N=${res.walkers}/\\text{探针},\\quad \\text{RMSE}=${res.rmse_mc_v.toFixed(2)}\\,\\mathrm{V}`, 16, 18, { size: 14, color: T.body });
  },
  charts(res, state, T) {
    const diff = res.probe_phi_mc_v.map((v, i) => Math.abs(v - res.probe_phi_analytic_v[i]));
    return [
      { title: "分层介质电势剖面", series: [{ x: res.probe_y_mm, y: res.probe_phi_mc_v, color: T.speed, width: 1.4, label: "MC" }, { x: res.probe_y_mm, y: res.probe_phi_analytic_v, color: T.external, width: 1.6, label: "解析" }], opts: { xLabel: "y\\,/\\,\\mathrm{mm}", yLabel: "\\varphi\\,/\\,\\mathrm{V}", legend: true } },
      { title: "Monte Carlo 逐点绝对误差", series: [{ x: res.probe_y_mm, y: diff, color: T.energy, width: 1.6 }], opts: { xLabel: "y\\,/\\,\\mathrm{mm}", yLabel: "|\\Delta\\varphi|\\,/\\,\\mathrm{V}", legend: false, yMin: 0 } },
    ];
  },
  readouts(res) {
    return [
      { label: "界面电势 MC", value: res.interface_phi_mc_v.toFixed(2), unit: "V", accent: true },
      { label: "界面电势解析", value: res.interface_phi_analytic_v.toFixed(2), unit: "V" },
      { label: "全剖面 RMSE", value: res.rmse_mc_v.toFixed(3), unit: "V" },
      { label: "最大绝对误差", value: res.max_abs_error_mc_v.toFixed(3), unit: "V" },
      { label: "截断游走数", value: String(res.truncated_walkers), unit: "条" },
      { label: "单位面积电容", value: res.capacitance_area_nf_m2.toFixed(4), unit: "nF/m²" },
    ];
  },
  cursorLabel: (res) => `$N=${res.walkers},\\quad \\text{FD 迭代 }${res.fd_iterations}$`,
};
