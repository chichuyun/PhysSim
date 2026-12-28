import { runModel } from "../../models";
import type { MeanFreePathResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, dot, grid, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
import { withReveal } from "../reveal";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
export const meanFreePathAdapter: ViewAdapter<MeanFreePathResult> = withReveal({
  duration: 4.0, defaultMode: "distribution",
  modes: [{ id: "distribution", label: "相对速率" }, { id: "pressure", label: "压强标度" }],
  run: (p) => runModel("mfp", { diameter_nm: p.diameter_nm, pressure_kpa: p.pressure_kpa, temp_k: p.temp_k, molar_mass_g: p.molar_mass_g, samples: p.samples }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 64, 34, 24, 42);
    if (state.mode === "pressure") {
      const pmax = res.scan_p_kpa[res.scan_p_kpa.length - 1];
      const lmax = Math.max(...res.scan_lambda_m) * 1e9 * 1.1;
      grid(ctx, box, T, 4, 4, ticks(0, pmax, 4), ticks(0, lmax, 4));
      axisLabels(ctx, W, H, T, "p\\,/\\,\\mathrm{kPa}", "\\lambda\\,/\\,\\mathrm{nm}");
      const px = (p: number) => box.l + (p / pmax) * box.w;
      const py = (l: number) => box.t + (1 - l / lmax) * box.h;
      polyline(ctx, res.scan_p_kpa.map((p, i) => [px(p), py(res.scan_lambda_m[i] * 1e9)]), T.speed, 2.2);
      const lc = (res.mean_free_path_m * 1e9);
      if (res.pressure_kpa <= pmax) dot(ctx, px(res.pressure_kpa), py(lc), 5.5, T.external, T.paper);
      drawMath(ctx, `\\lambda=${res.mean_free_path_m * 1e9 < 100 ? (res.mean_free_path_m * 1e9).toFixed(2) : (res.mean_free_path_m * 1e9).toFixed(1)}\\,\\mathrm{nm}`, 16, 18, { size: 14, color: T.external });
      return;
    }
    const vmax = res.bins_m_s[res.bins_m_s.length - 1] * 1.03;
    const ymax = Math.max(...res.rel_pdf_mc, ...res.rel_pdf_theory) * 1.15;
    grid(ctx, box, T, 4, 4, ticks(0, vmax, 4), ticks(0, ymax, 4));
    axisLabels(ctx, W, H, T, "g\\,/\\,(\\mathrm{m/s})", "\\mathrm{pdf}\\,/\\,(\\mathrm{s/m})");
    const dv = res.bins_m_s[1] - res.bins_m_s[0];
    for (let i = 0; i < res.bins_m_s.length; i++) {
      const x = box.l + (res.bins_m_s[i] / vmax) * box.w;
      const h = (res.rel_pdf_mc[i] / ymax) * box.h;
      ctx.fillStyle = T.speed; ctx.globalAlpha = 0.45; ctx.fillRect(x - (dv / vmax) * box.w / 2, box.t + box.h - h, (dv / vmax) * box.w, h); ctx.globalAlpha = 1;
    }
    polyline(ctx, res.bins_m_s.map((g, i) => [box.l + (g / vmax) * box.w, box.t + (1 - res.rel_pdf_theory[i] / ymax) * box.h]), T.external, 2.2);
    drawMath(ctx, `\\bar g=${res.gbar_m_s.toFixed(1)}\\,\\mathrm{m/s}`, 16, 18, { size: 14, color: T.external });
  },
  charts(res, state, T) {
    const lmax = Math.max(...res.scan_lambda_m) * 1e9;
    return [
      { title: "相对速率分布与理论", series: [{ x: res.bins_m_s, y: res.rel_pdf_mc, color: T.speed, width: 1.5, label: "MC" }, { x: res.bins_m_s, y: res.rel_pdf_theory, color: T.external, width: 1.7, label: "理论" }], opts: { xLabel: "g\\,/\\,(m/s)", yLabel: "\\mathrm{pdf}", legend: true } },
      { title: "平均自由程随压强变化", series: [{ x: res.scan_p_kpa, y: res.scan_lambda_m.map((v) => v * 1e9), color: T.speed, width: 1.8 }], opts: { xLabel: "p\\,/\\,(kPa)", yLabel: "\\lambda\\,/\\,\\mathrm{nm}", legend: false, markerX: res.pressure_kpa, markerY: res.mean_free_path_m * 1e9, yMax: lmax * 1.1 } },
    ];
  },
  readouts(res) {
    return [
      { label: "平均自由程", value: (res.mean_free_path_m * 1e9).toFixed(3), unit: "nm", accent: true },
      { label: "碰撞频率 $Z$", value: sciLabel(res.collision_frequency_s, 2), unit: "1/s" },
      { label: "平均速率 $\\bar v$", value: res.vbar_m_s.toFixed(2), unit: "m/s" },
      { label: "平均相对速率 $\\bar g$", value: res.gbar_mc_m_s.toFixed(2), unit: "m/s" },
      { label: "MC 相对误差", value: `${(res.g_rel_error * 100).toFixed(3)}%`, unit: "" },
      { label: "数密度 $n$", value: sciLabel(res.number_density_m3, 2), unit: "$\\mathrm{m^{-3}}$" },
    ];
  },
  cursorLabel: (res) => `$p = ${res.pressure_kpa.toFixed(3)}\\ \\mathrm{kPa}$`,
});
