import { runModel } from "../../models";
import type { MixedBoundaryResult } from "../../models/types";
import { sciLabel } from "../sci";
import { revealScan } from "../chart";
import { drawStageMath } from "../mathText";
import { arrow, axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
import { cam3, poly3, slab3, arrow3, groundGrid3, type Cam3 } from "./spin3d";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
function mix(t: number): string {
  const x = Math.max(0, Math.min(1, t)); const a = [31, 59, 115], b = [244, 244, 236], c = [155, 34, 38];
  const rgb = x < 0.5 ? a.map((v, i) => Math.round(v + (b[i] - v) * (x * 2))) : b.map((v, i) => Math.round(v + (c[i] - v) * ((x - 0.5) * 2)));
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}
export const mixedBoundaryAdapter: ViewAdapter<MixedBoundaryResult> = {
  duration: 5.0, defaultMode: "potential",
  timeLabel: "探测深度 y 扫描",
  modes: [],
  run: (p) => runModel("mixed", { voltage_v: p.voltage_v, eps_lower: p.eps_lower, eps_upper: p.eps_upper, interface_fraction: p.interface_fraction, walkers: p.walkers, max_steps: p.max_steps, seed: p.seed ?? 1 }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 66, 34, 24, 42);
    if (state.mode === "profile") {
      const ymax = res.probe_phi_analytic_v[res.probe_phi_analytic_v.length - 1] * 1.05;
      grid(ctx, box, T, 4, 4, ticks(0, res.probe_y_mm[res.probe_y_mm.length - 1], 4), ticks(0, ymax, 4));
      axisLabels(ctx, W, H, T, "y\\,/\\,\\text{mm}", "\\varphi\\,/\\,\\text{V}");
      const py = (v: number) => box.t + (1 - v / ymax) * box.h;
      polyline(ctx, res.probe_y_mm.map((y, i) => [box.l + (y / res.probe_y_mm[res.probe_y_mm.length - 1]) * box.w, py(res.probe_phi_analytic_v[i])]), T.external, 2.2);
      polyline(ctx, res.probe_y_mm.map((y, i) => [box.l + (y / res.probe_y_mm[res.probe_y_mm.length - 1]) * box.w, py(res.probe_phi_mc_v[i])]), T.speed, 1.6, { dash: [4, 3] });
      for (let i = 0; i < res.probe_y_mm.length; i++) dot(ctx, box.l + (res.probe_y_mm[i] / res.probe_y_mm[res.probe_y_mm.length - 1]) * box.w, py(res.probe_phi_mc_v[i]), 2.8, T.speed);
      const ip = indexAt(res.probe_y_mm.length, state.frac);
      const probeX = box.l + (res.probe_y_mm[ip] / res.probe_y_mm[res.probe_y_mm.length - 1]) * box.w;
      dot(ctx, probeX, py(res.probe_phi_analytic_v[ip]), 5.5, T.external, T.paper);
      dot(ctx, probeX, py(res.probe_phi_mc_v[ip]), 4.5, T.speed, T.paper);
      drawStageMath(ctx, `\\text{MC }\\varphi_i=${res.interface_phi_mc_v.toFixed(1)}\\,\\text{V},\\quad \\text{解析 }${res.interface_phi_analytic_v.toFixed(1)}\\,\\text{V}`, 16, 18, { size: 14, color: T.body });
      return;
    }
    if (state.mode === "potential") {
      // Side-by-side 3-D panels: left = random walk (moved up 20%),
      // right = finite-difference field (scaled to 80%).
      const XW = 20, YW = 12, ZW = 8;
      const nx = res.grid_nx, ny = res.grid_ny;
      const x0 = res.grid_x_mm[0], x1 = res.grid_x_mm[nx - 1], y0 = res.grid_y_mm[0], y1 = res.grid_y_mm[ny - 1];
      const wx = (x: number) => -XW + 2 * XW * ((x - x0) / Math.max(1e-9, x1 - x0));
      const wy = (y: number) => -YW + 2 * YW * ((y - y0) / Math.max(1e-9, y1 - y0));
      const yIntW = wy(res.interface_y_mm);
      const focal = Math.min(W * 0.60, H * 1.54) * 1.5;
      const cols = ["#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b"];

      // ---- New left panel: 3-D random-walk trajectories, shifted up 20% ----
      const camRawL = cam3([27, 19, -86], [0, 0, 0], focal, W / 2 - 38, H + 200);
      const camL: Cam3 = (q) => { const p = camRawL(q); return [p[0], p[1] - H * 0.20]; };
      groundGrid3(ctx, camL, -YW - 2.2, -XW - 2, XW + 2, -ZW - 3, ZW + 3, 8, 5);
      slab3(ctx, camL, -XW, XW, -YW, yIntW, -ZW, ZW, "rgba(120,160,215,0.11)", "rgba(80,120,175,0.22)", "rgba(165,195,235,0.18)", "rgba(55,90,145,0.42)");
      slab3(ctx, camL, -XW, XW, yIntW, YW, -ZW, ZW, "rgba(225,160,120,0.10)", "rgba(190,120,85,0.20)", "rgba(245,195,165,0.16)", "rgba(150,85,55,0.42)");
      poly3(ctx, camL, [[-XW, yIntW, -ZW], [XW, yIntW, -ZW], [XW, yIntW, ZW], [-XW, yIntW, ZW]], "rgba(255,255,255,0.16)", "rgba(100,116,139,0.65)", 1.0);
      let start = 0;
      for (let k = 0; k < res.walk_offsets.length; k++) {
        const len = res.walk_offsets[k];
        const visible = Math.max(1, Math.ceil(len * Math.max(0.02, Math.min(1, state.frac))));
        const zk = ((k % 5) - 2) * 1.7;
        const pts: Array<[number, number]> = [];
        for (let i = start; i < start + Math.min(len, visible); i++) {
          const xw = wx(res.walk_x_mm[i]), yw = wy(res.walk_y_mm[i]);
          pts.push(camL([xw, yw, zk + 1.2 * Math.sin(i * 0.23 + k)]));
        }
        polyline(ctx, pts, cols[k % cols.length], 1.45, { alpha: 0.82 });
        if (pts.length) dot(ctx, pts[pts.length - 1][0], pts[pts.length - 1][1], 3.2, cols[k % cols.length], T.paper);
        start += len;
      }
      drawStageMath(ctx, "\\text{随机游走过程}", W / 4, 68, { size: 14, color: T.ink, align: "center", baseline: "bottom" });
      drawStageMath(ctx, `N=${res.walkers}\\,\\text{个探针}\\quad \\text{RMSE}=${res.rmse_mc_v.toFixed(2)}\\,\\text{V}`, W / 4, 88, { size: 12.5, color: T.body, align: "center", baseline: "bottom" });

      // ---- New right panel: finite-difference potential & E field, 80% size ----
      ctx.save();
      ctx.translate(W / 2, 0);
      // Shift the right-hand finite-difference box upward by 1.5 character heights,
      // while keeping the section title aligned with the left panel title.
      const camR = cam3([25, 20, -86], [0, 0, 0], focal * 0.76, W / 2 + 38, H + 200 - 42);
      groundGrid3(ctx, camR, -YW - 2.2, -XW - 2, XW + 2, -ZW - 3, ZW + 3, 8, 5);
      const nx2 = res.grid_nx, ny2 = res.grid_ny, step = 2;
      slab3(ctx, camR, -XW, XW, -YW, yIntW, -ZW, ZW, "rgba(120,160,215,0.20)", "rgba(80,120,175,0.26)", "rgba(165,195,235,0.26)", "rgba(55,90,145,0.55)");
      slab3(ctx, camR, -XW, XW, yIntW, YW, -ZW, ZW, "rgba(225,160,120,0.18)", "rgba(190,120,85,0.25)", "rgba(245,195,165,0.25)", "rgba(150,85,55,0.55)");
      for (let j = 0; j < ny2 - 1; j += step) for (let i = 0; i < nx2 - 1; i += step) {
        const i2 = Math.min(nx2 - 1, i + step), j2 = Math.min(ny2 - 1, j + step);
        const xa = wx(res.grid_x_mm[i]), xb = wx(res.grid_x_mm[i2]);
        const ya = wy(res.grid_y_mm[j]), yb = wy(res.grid_y_mm[j2]);
        const v = res.phi_grid_v[i + j * nx2] / Math.max(1e-9, res.voltage_v);
        poly3(ctx, camR, [[xa, ya, 0], [xb, ya, 0], [xb, yb, 0], [xa, yb, 0]], mix(v), undefined, 0);
      }
      const aStep = Math.max(4, Math.round(nx2 / 12));
      for (const zz of [-5, 0, 5]) {
        let eMax = 1e-12; const samples: Array<{ i: number; j: number; ex: number; ey: number; m: number }> = [];
        for (let j = aStep; j < ny2 - aStep; j += aStep) for (let i = aStep; i < nx2 - aStep; i += aStep) {
          const ex = -(res.phi_grid_v[i + 1 + j * nx2] - res.phi_grid_v[i - 1 + j * nx2]) / Math.max(1e-9, res.grid_x_mm[i + 1] - res.grid_x_mm[i - 1]);
          const ey = -(res.phi_grid_v[i + (j + 1) * nx2] - res.phi_grid_v[i + (j - 1) * nx2]) / Math.max(1e-9, res.grid_y_mm[j + 1] - res.grid_y_mm[j - 1]);
          const m = Math.hypot(ex, ey); if (m > eMax) eMax = m; samples.push({ i, j, ex, ey, m });
        }
        for (const a of samples) {
          if (a.m < 1e-12) continue;
          const ux = a.ex / a.m, uy = a.ey / a.m;
          const len = 1.3 + 3.2 * Math.sqrt(Math.min(1, a.m / eMax));
          const X = wx(res.grid_x_mm[a.i]), Y = wy(res.grid_y_mm[a.j]);
          const alpha = (0.18 + 0.55 * Math.min(1, a.m / eMax)) * (zz === 0 ? 0.95 : 0.55);
          arrow3(ctx, camR, [X - ux * len, Y - uy * len, zz], [X + ux * len, Y + uy * len, zz], `rgba(30,45,65,${alpha})`, 1.05);
        }
      }
      poly3(ctx, camR, [[-XW, yIntW, -ZW], [XW, yIntW, -ZW], [XW, yIntW, ZW], [-XW, yIntW, ZW]], "rgba(255,255,255,0.20)", "rgba(255,255,255,0.85)", 1.0);
      drawStageMath(ctx, "\\text{有限差分电势与电场}", W / 4 - 82, 68, { size: 14, color: T.ink, align: "center", baseline: "bottom" });
      ctx.restore();
      return;
    }
    const x0 = res.grid_x_mm[0], x1 = res.grid_x_mm[res.grid_nx - 1], y0 = res.grid_y_mm[0], y1 = res.grid_y_mm[res.grid_ny - 1];
    grid(ctx, box, T, 4, 4, ticks(x0, x1, 4), ticks(y0, y1, 4));
    axisLabels(ctx, W, H, T, "x\\,/\\,\\text{mm}", "y\\,/\\,\\text{mm}");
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
    drawStageMath(ctx, `N=${res.walkers}/\\text{探针},\\quad \\text{RMSE}=${res.rmse_mc_v.toFixed(2)}\\,\\text{V}`, 16, 18, { size: 14, color: T.body });
  },
  charts(res, state, T) {
    const diff = res.probe_phi_mc_v.map((v, i) => Math.abs(v - res.probe_phi_analytic_v[i]));
    const idx = Math.max(0, Math.min(res.probe_y_mm.length - 1, Math.floor(Math.max(0, Math.min(1, state.frac)) * (res.probe_y_mm.length - 1))));
    const pot = [
      { x: res.probe_y_mm, y: res.probe_phi_mc_v, color: T.speed, width: 1.4, label: "MC" },
      { x: res.probe_y_mm, y: res.probe_phi_analytic_v, color: T.external, width: 1.6, label: "解析" },
    ];
    const err = [{ x: res.probe_y_mm, y: diff, color: T.energy, width: 1.6 }];
    return [
      { title: "分层介质电势剖面", hint: "随探测深度 $y$ 扫描同步显示", series: revealScan(pot, state.frac), opts: { xLabel: "y\\,/\\,\\text{mm}", yLabel: "\\varphi\\,/\\,\\text{V}", legend: true, markerX: res.probe_y_mm[idx], pad: { l: 86, r: 16, t: 14, b: 58 } } },
      { title: "Monte Carlo 逐点绝对误差", hint: "随探测深度 $y$ 扫描同步显示", series: revealScan(err, state.frac), opts: { xLabel: "y\\,/\\,\\text{mm}", yLabel: "|\\Delta\\varphi|\\,/\\,\\text{V}", legend: false, yMin: 0, markerX: res.probe_y_mm[idx], pad: { l: 86, r: 16, t: 14, b: 58 } } },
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
  cursorLabel: (res, frac) => {
    const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * Math.max(0, Math.min(1, frac ?? 0)));
    const a = res.probe_y_mm, y = a[0] + (a[a.length - 1] - a[0]) * (0.04 + 0.92 * u);
    return `$y=${y.toFixed(2)}\\,\\text{mm}$`;
  },
};
