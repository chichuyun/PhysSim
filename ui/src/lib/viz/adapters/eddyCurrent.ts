import { runModel } from "../../models";
import type { EddyResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, grid, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
import { withReveal } from "../reveal";
const ticks = (lo: number, hi: number, n: number) => Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
export const eddyCurrentAdapter: ViewAdapter<EddyResult> = withReveal({
  duration: 3, defaultMode: "excitation",
  modes: [{ id: "excitation", label: "RL 励磁" }, { id: "diffusion", label: "磁扩散" }, { id: "loss", label: "涡流损耗" }],
  run: (p) => runModel("eddy", { voltage_v: p.voltage_v, turns: p.turns, resistance_ohm: p.resistance_ohm, inductance_h: p.inductance_h, gap_mm: p.gap_mm, sigma_ms_m: p.sigma_ms_m, thickness_mm: p.thickness_mm, frequency_hz: p.frequency_hz }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 66, 34, 24, 42);
    if (s.mode === "excitation") {
      const tmax = r.rl_time_ms[r.rl_time_ms.length - 1], imax = r.current_ss_a * 1.08;
      grid(ctx, box, T, 4, 4, ticks(0, tmax, 4), ticks(0, imax, 4)); axisLabels(ctx, W, H, T, "t\\,/\\,\\mathrm{ms}", "i\\,/\\,\\mathrm{A}");
      const px = (t: number) => box.l + (t / tmax) * box.w, py = (i: number) => box.t + (1 - i / imax) * box.h;
      polyline(ctx, r.rl_time_ms.map((t, i) => [px(t), py(r.current_a[i])]), T.speed, 2.0);
      drawMath(ctx, `\\tau=${(r.time_constant_s * 1e3).toFixed(1)}\\,\\mathrm{ms},\\quad i_\\infty=${r.current_ss_a.toFixed(3)}\\,\\mathrm{A},\\quad B_{\\rm gap}=${r.b_gap_ss_t.toFixed(4)}\\,\\mathrm{T}`, 16, 18, { size: 13.5, color: T.body }); return;
    }
    if (s.mode === "diffusion") {
      const zmax = r.thickness_mm / 2, jmax = Math.max(...r.current_density_amp_a_m2) * 1.08;
      grid(ctx, box, T, 4, 4, ticks(-zmax, zmax, 4), ticks(0, 1.08, 4)); axisLabels(ctx, W, H, T, "z\\,/\\,\\mathrm{mm}", "B/B_s");
      const px = (z: number) => box.l + ((z + zmax) / (2 * zmax)) * box.w, py = (v: number) => box.t + (1 - v / 1.08) * box.h;
      polyline(ctx, r.z_mm.map((z, i) => [px(z), py(r.field_ratio[i])]), T.speed, 2.1);
      drawMath(ctx, `\\delta=${r.skin_depth_mm.toFixed(3)}\\,\\mathrm{mm},\\quad |B(0)|/B_s=${r.shielding_factor.toFixed(3)}`, 16, 18, { size: 14, color: T.speed });
      drawMath(ctx, `J_{\\max}=${sciLabel(jmax, 2)}\\,\\mathrm{A/m^2}`, W - 18, 18, { size: 13.5, color: T.external, align: "right" }); return;
    }
    const p = r.skin_depth_mm > 0 ? Math.min(1, 0.1 + 0.9 * Math.log10(1 + r.power_per_area_w_m2 / 5e5) / 2.5) : 0.5;
    const px = (v: number) => box.l + v * box.w;
    ctx.fillStyle = T.external; ctx.globalAlpha = 0.65; ctx.fillRect(px(0.15), box.t + box.h * (1 - p), box.w * 0.7, box.h * p); ctx.globalAlpha = 1;
    grid(ctx, box, T, 4, 4, ticks(0, 1, 4), ticks(0, 1, 4)); axisLabels(ctx, W, H, T, "\\text{相对损耗标尺}", "\\text{归一化功率}");
    drawMath(ctx, `P/A=${sciLabel(r.power_per_area_w_m2, 3)}\\,\\mathrm{W/m^2}`, 16, 18, { size: 15, color: T.external });
    drawMath(ctx, `f=${r.frequency_hz.toFixed(0)}\\,\\mathrm{Hz},\\quad \\sigma=${(r.sigma_s_m / 1e6).toFixed(1)}\\,\\mathrm{MS/m}`, W - 18, 18, { size: 13.5, color: T.body, align: "right" });
  },
  charts(r, _s, T) {
    return [
      { title: "RL 励磁电流", series: [{ x: r.rl_time_ms, y: r.current_a, color: T.speed, width: 1.8 }], opts: { xLabel: "t\\,/\\,\\mathrm{ms}", yLabel: "i\\,/\\,\\mathrm{A}", legend: false } },
      { title: "铝板内磁场扩散", series: [{ x: r.z_mm, y: r.field_ratio, color: T.external, width: 1.8 }], opts: { xLabel: "z\\,/\\,\\mathrm{mm}", yLabel: "B/B_s", legend: false, yMin: 0 } },
    ];
  },
  readouts(r) {
    return [{ label: "稳态电流", value: r.current_ss_a.toFixed(3), unit: "A", accent: true }, { label: "时间常数 τ", value: (r.time_constant_s * 1e3).toFixed(2), unit: "ms" }, { label: "趋肤深度 δ", value: r.skin_depth_mm.toFixed(3), unit: "mm" }, { label: "中心屏蔽因子", value: r.shielding_factor.toFixed(4), unit: "" }, { label: "中心相位滞后", value: r.phase_lag_center_deg.toFixed(2), unit: "°" }, { label: "单位面积损耗", value: sciLabel(r.power_per_area_w_m2, 2), unit: "W/m²" }];
  },
  cursorLabel: (r, f) => `$t = ${(r.time_constant_s * 5 * f * 1e3).toFixed(1)}\\ \\mathrm{ms}$`,
});
