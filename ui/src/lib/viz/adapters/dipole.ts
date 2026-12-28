import { runModel } from "../../models";
import type { DipoleResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { arrow, axisLabels, dot, grid, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
export const dipoleAdapter: ViewAdapter<DipoleResult> = {
  duration: 2.0, defaultMode: "lines",
  modes: [{ id: "lines", label: "场线追踪" }, { id: "flux", label: "高斯通量" }],
  run: (p) => runModel("dipole", { charge_nc: p.charge_nc, separation_mm: p.separation_mm, n_lines: p.n_lines, line_steps: p.line_steps, gauss_samples: p.gauss_samples }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 64, 34, 24, 42);
    if (state.mode === "flux") {
      const qe = res.expected_single_plus_vm;
      const xmax = res.scan_radii_mm[res.scan_radii_mm.length - 1] * 1.03;
      const ymax = Math.max(...res.flux_plus_centered_vm, ...res.flux_origin_centered_vm, qe) / qe * 1.10;
      grid(ctx, box, T, 4, 4, ticks(0, xmax, 4), ticks(0, ymax, 4));
      axisLabels(ctx, W, H, T, "R\\,/\\,\\mathrm{mm}", "\\Phi_E/(q/\\epsilon_0)");
      const px = (r: number) => box.l + (r / xmax) * box.w, py = (f: number) => box.t + (1 - (f / qe) / ymax) * box.h;
      const split = Math.max(1, res.scan_radii_mm.findIndex((r) => r > res.separation_mm));
      polyline(ctx, res.scan_radii_mm.slice(0, split).map((r, i) => [px(r), py(res.flux_plus_centered_vm[i])]), T.speed, 1.6);
      polyline(ctx, res.scan_radii_mm.slice(split).map((r, i) => [px(r), py(res.flux_plus_centered_vm[split + i])]), T.speed, 1.6);
      polyline(ctx, [[px(res.scan_radii_mm[0]), py(qe)], [px(res.scan_radii_mm[split - 1]), py(qe)]], T.external, 2.0, { dash: [5, 4] });
      polyline(ctx, [[px(res.scan_radii_mm[split]), py(0)], [px(res.scan_radii_mm[res.scan_radii_mm.length - 1]), py(0)]], T.external, 2.0, { dash: [5, 4] });
      polyline(ctx, res.scan_radii_mm.map((r, i) => [px(r), py(res.flux_origin_centered_vm[i])]), T.energy, 1.5);
      for (let i = 0; i < res.scan_radii_mm.length; i += 2) {
        dot(ctx, px(res.scan_radii_mm[i]), py(res.flux_plus_centered_vm[i]), 2.4, T.speed);
        dot(ctx, px(res.scan_radii_mm[i]), py(res.flux_origin_centered_vm[i]), 2.2, T.energy);
      }
      drawMath(ctx, `+q\\text{ 球}\\ \\Phi_E/(q/\\epsilon_0)=${(res.single_plus_flux_vm / qe).toFixed(6)}`, 16, 18, { size: 13.5, color: T.speed });
      drawMath(ctx, `\\text{原点球}\\ \\Phi_E=${sciLabel(res.single_origin_flux_vm, 2)}\\,\\mathrm{V\\,m}`, W - 18, 18, { size: 13.5, color: T.energy, align: "right" });
      return;
    }
    let xmin = 1, xmax = -1, ymin = 1, ymax = -1;
    for (let i = 0; i < res.line_x_mm.length; i++) { xmin = Math.min(xmin, res.line_x_mm[i]); xmax = Math.max(xmax, res.line_x_mm[i]); ymin = Math.min(ymin, res.line_y_mm[i]); ymax = Math.max(ymax, res.line_y_mm[i]); }
    const xp = Math.max(Math.abs(xmin), Math.abs(xmax)) * 1.05, yp = Math.max(Math.abs(ymin), Math.abs(ymax), res.separation_mm) * 1.05;
    grid(ctx, box, T, 4, 4, ticks(-xp, xp, 4), ticks(-yp, yp, 4));
    axisLabels(ctx, W, H, T, "x\\,/\\,\\mathrm{mm}", "y\\,/\\,\\mathrm{mm}");
    const px = (x: number) => box.l + ((x + xp) / (2 * xp)) * box.w, py = (y: number) => box.t + (1 - (y + yp) / (2 * yp)) * box.h;
    const cols = ["#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b", "#e377c2", "#17becf"];
    for (let k = 0; k < res.n_lines; k++) {
      const a = res.line_offsets[k], b = res.line_offsets[k + 1]; const pts: Array<[number, number]> = [];
      for (let i = a; i < b; i++) pts.push([px(res.line_x_mm[i]), py(res.line_y_mm[i])]);
      polyline(ctx, pts, cols[k % cols.length], 1.05, { alpha: 0.48 });
      // Animated test arrows flow along each field line. The phase varies per
      // line so the field reads as a continuous vector field, not a blinking dot.
      if (pts.length > 6) {
        const phase = (((state.frac * 1.8 + k / Math.max(1, res.n_lines)) % 1) + 1) % 1;
        const head = Math.min(pts.length - 2, Math.floor(phase * (pts.length - 2)));
        const tail = Math.max(0, head - Math.max(3, Math.floor(pts.length * 0.045)));
        arrow(ctx, pts[tail][0], pts[tail][1], pts[head + 1][0], pts[head + 1][1], cols[k % cols.length], 2.1);
      }
    }
    dot(ctx, px(0), py(res.separation_mm / 2), 6, T.error, T.paper);
    dot(ctx, px(0), py(-res.separation_mm / 2), 6, T.speed, T.paper);
    drawMath(ctx, `+q=${res.charge_nc.toFixed(1)}\\,\\mathrm{nC}`, px(0) + 10, py(res.separation_mm / 2), { size: 13.5, color: T.error });
    drawMath(ctx, `-q=${(-res.charge_nc).toFixed(1)}\\,\\mathrm{nC}`, px(0) + 10, py(-res.separation_mm / 2), { size: 13.5, color: T.speed });
  },
  charts(res, state, T) {
    const qe = res.expected_single_plus_vm;
    const split = Math.max(1, res.scan_radii_mm.findIndex((r) => r > res.separation_mm));
    const xs = res.scan_radii_mm, inside = xs.slice(0, split), outside = xs.slice(split);
    const plus = res.flux_plus_centered_vm.map((v) => v / qe), origin = res.flux_origin_centered_vm.map((v) => v / qe);
    return [
      { title: "高斯球通量扫描", series: [{ x: inside, y: plus.slice(0, split), color: T.speed, width: 1.4, label: "+q 球内" }, { x: outside, y: plus.slice(split), color: T.speed, width: 1.4, label: "+q 球外" }, { x: inside, y: inside.map(() => 1), color: T.external, width: 1.3, dash: true }, { x: outside, y: outside.map(() => 0), color: T.external, width: 1.3, dash: true }, { x: xs, y: origin, color: T.energy, width: 1.3, label: "原点球心" }], opts: { xLabel: "R\\,/\\,\\mathrm{mm}", yLabel: "\\Phi_E/(q/\\epsilon_0)", legend: true } },
      { title: "高斯球包含两电荷时净通量为零", series: [{ x: xs, y: origin, color: T.energy, width: 1.5, label: "原点" }, { x: inside, y: plus.slice(0, split), color: T.speed, width: 1.5, label: "+q 球内" }, { x: outside, y: plus.slice(split), color: T.speed, width: 1.5, label: "+q 球外" }], opts: { xLabel: "R\\,/\\,\\mathrm{mm}", yLabel: "\\Phi_E/(q/\\epsilon_0)", legend: true } },
    ];
  },
  readouts(res) {
    return [
      { label: "$+q$ 球单电荷通量比", value: (res.single_plus_flux_vm / res.expected_single_plus_vm).toFixed(8), unit: "", accent: true },
      { label: "理论单电荷通量 $q/\\epsilon_0$", value: res.expected_single_plus_vm.toFixed(2), unit: "V·m" },
      { label: "原点球净通量", value: sciLabel(res.single_origin_flux_vm, 2), unit: "V·m" },
      { label: "高斯积分点数", value: String(res.gauss_samples), unit: "个" },
      { label: "场线条数", value: String(res.n_lines), unit: "条" },
      { label: "电荷量 / 间距", value: `${res.charge_nc.toFixed(1)} / ${res.separation_mm.toFixed(1)}`, unit: "nC / mm" },
    ];
  },
  cursorLabel: (res, frac) => `$\\text{高斯球 }R=${(res.scan_radii_mm[Math.min(res.scan_radii_mm.length - 1, Math.floor(frac * (res.scan_radii_mm.length - 1))) ]).toFixed(2)}\\ \\mathrm{mm}$`,
};
