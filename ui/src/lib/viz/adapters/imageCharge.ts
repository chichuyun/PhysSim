import { runModel } from "../../models";
import type { ImageChargeResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { arrow, axisLabels, dot, grid, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
export const imageChargeAdapter: ViewAdapter<ImageChargeResult> = {
  duration: 2.0, defaultMode: "lines",
  modes: [{ id: "lines", label: "镜像场线" }, { id: "surface", label: "感应电荷" }, { id: "force", label: "镜像力" }],
  run: (p) => runModel("image", { charge_nc: p.charge_nc, height_mm: p.height_mm, domain_mm: p.domain_mm, n_lines: p.n_lines, line_steps: p.line_steps, surface_points: p.surface_points }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 66, 34, 24, 42);
    if (state.mode === "lines") {
      const half = res.domain_mm / 2 * 0.92, ymax = Math.max(res.height_mm * 1.8, ...res.line_y_mm) * 1.1;
      grid(ctx, box, T, 4, 4, ticks(-half, half, 4), ticks(0, ymax, 4));
      axisLabels(ctx, W, H, T, "x\\,/\\,\\mathrm{mm}", "y\\,/\\,\\mathrm{mm}");
      const px = (x: number) => box.l + ((x + half) / (2 * half)) * box.w, py = (y: number) => box.t + (1 - y / ymax) * box.h;
      polyline(ctx, [[box.l, py(0)], [box.l + box.w, py(0)]], T.ink, 2.2);
      const cols = ["#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b", "#e377c2", "#17becf"];
      for (let k = 0; k < res.n_lines; k++) {
        const a = res.line_offsets[k], b = res.line_offsets[k + 1], pts: Array<[number, number]> = [];
        for (let i = a; i < b; i++) pts.push([px(res.line_x_mm[i]), py(res.line_y_mm[i])]);
        polyline(ctx, pts, cols[k % cols.length], 1.05, { alpha: 0.48 });
        if (pts.length > 6) {
          const phase = (((state.frac * 1.8 + k / Math.max(1, res.n_lines)) % 1) + 1) % 1;
          const head = Math.min(pts.length - 2, Math.floor(phase * (pts.length - 2)));
          const tail = Math.max(0, head - Math.max(3, Math.floor(pts.length * 0.045)));
          arrow(ctx, pts[tail][0], pts[tail][1], pts[head + 1][0], pts[head + 1][1], cols[k % cols.length], 2.1);
        }
      }
      dot(ctx, px(0), py(res.height_mm), 6, T.error, T.paper);
      drawMath(ctx, `+q=${res.charge_nc.toFixed(1)}\\,\\mathrm{nC}`, px(0) + 12, py(res.height_mm), { size: 14, color: T.error });
      drawMath(ctx, `\\text{接地平面 } y=0`, box.l + 8, py(0) - 6, { size: 13.5, color: T.body });
      return;
    }
    if (state.mode === "surface") {
      const x = res.surface_x_mm, y = res.surface_sigma_nc_m2;
      const ymin = Math.min(...y) * 1.08, ymax = Math.max(0, ...y) * 1.08;
      grid(ctx, box, T, 4, 4, ticks(x[0], x[x.length - 1], 4), ticks(ymin, ymax, 4));
      axisLabels(ctx, W, H, T, "x\\,/\\,\\mathrm{mm}", "\\sigma\\,/\\,(\\mathrm{nC/m^2})");
      const px = (v: number) => box.l + ((v - x[0]) / (x[x.length - 1] - x[0])) * box.w, py = (v: number) => box.t + (1 - (v - ymin) / (ymax - ymin)) * box.h;
      polyline(ctx, x.map((v, i) => [px(v), py(y[i])]), T.speed, 2.0);
      drawMath(ctx, `\\sigma(0)=${y[Math.floor(y.length / 2)].toFixed(0)}\\,\\mathrm{nC/m^2}`, 16, 18, { size: 14, color: T.speed });
      return;
    }
    const hmax = res.domain_mm / 2, fmax = res.image_force_n * 1.25;
    grid(ctx, box, T, 4, 4, ticks(res.height_mm * 0.3, hmax, 4), ticks(0, fmax, 4));
    axisLabels(ctx, W, H, T, "d\\,/\\,\\mathrm{mm}", "F\\,/\\,\\mathrm{N}");
    const px = (v: number) => box.l + ((v - res.height_mm * 0.3) / (hmax - res.height_mm * 0.3)) * box.w, py = (v: number) => box.t + (1 - v / fmax) * box.h;
    const pts: Array<[number, number]> = [], a = res.height_mm * 0.3;
    for (let i = 0; i <= 80; i++) { const h = a + (hmax - a) * i / 80; pts.push([px(h), py(res.image_force_n * (res.height_mm / h) ** 2)]); }
    polyline(ctx, pts, T.energy, 1.9);
    if (res.height_mm >= a) dot(ctx, px(res.height_mm), py(res.image_force_n), 5.2, T.external, T.paper);
    drawMath(ctx, `F\\propto 1/d^2`, 16, 18, { size: 15, color: T.energy });
    drawMath(ctx, `F=${sciLabel(res.image_force_n, 2)}\\,\\mathrm{N}`, W - 18, 18, { size: 14, color: T.external, align: "right" });
  },
  charts(res, state, T) {
    const x = res.surface_x_mm, s = res.surface_sigma_nc_m2;
    const hmax = res.domain_mm / 2, a = res.height_mm * 0.3, hx: number[] = [], ff: number[] = [];
    for (let i = 0; i <= 100; i++) { const h = a + (hmax - a) * i / 100; hx.push(h); ff.push(res.image_force_n * (res.height_mm / h) ** 2); }
    return [
      { title: "接地平面感应面电荷密度", series: [{ x, y: s, color: T.speed, width: 1.8 }], opts: { xLabel: "x\\,/\\,\\mathrm{mm}", yLabel: "\\sigma\\,/\\,(\\mathrm{nC/m^2})", legend: false } },
      { title: "镜像吸引力随高度的平方反比", series: [{ x: hx, y: ff, color: "#9467bd", width: 1.8 }], opts: { xLabel: "d\\,/\\,\\mathrm{mm}", yLabel: "F\\,/\\,\\mathrm{N}", legend: false, markerX: res.height_mm, markerY: res.image_force_n } },
    ];
  },
  readouts(res) {
    return [
      { label: "镜像吸引力", value: sciLabel(res.image_force_n, 3), unit: "N", accent: true },
      { label: "有限圆盘感应电荷", value: res.induced_charge_disk_nc.toFixed(3), unit: "nC" },
      { label: "无限平面总感应电荷", value: res.expected_total_image_charge_nc.toFixed(3), unit: "nC" },
      { label: "边界 $y=0$ 最大 |φ|", value: sciLabel(res.boundary_plane_max_abs_v, 2), unit: "V" },
      { label: "电荷高度 / 电荷", value: `${res.height_mm.toFixed(1)} / ${res.charge_nc.toFixed(1)}`, unit: "mm / nC" },
      { label: "场线 / 表面点", value: `${res.n_lines} / ${res.surface_points}`, unit: "条 / 点" },
    ];
  },
  cursorLabel: (res) => `$q=${res.charge_nc.toFixed(1)}\\,\\mathrm{nC},\\ d=${res.height_mm.toFixed(1)}\\,\\mathrm{mm}$`,
};
