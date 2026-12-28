import { runModel } from "../../models";
import type { ThermalResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
function frame(res: ThermalResult, fi: number): number[] {
  return res.frames.slice(fi * res.n_cells, (fi + 1) * res.n_cells);
}
export const thermalAdapter: ViewAdapter<ThermalResult> = {
  duration: 5.0, defaultMode: "profile",
  modes: [{ id: "profile", label: "温度剖面" }, { id: "flux", label: "热流历史" }],
  run: (p) => runModel("thermal", { t_hot_k: p.t_hot_k, h_hot: p.h_hot, k_ins: p.k_ins, ins_mm: p.ins_mm, h_cold: p.h_cold, t_end: p.t_end }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const idx = indexAt(res.frame_times.length, state.frac);
    const box = plotBox(W, H, 64, 30, 22, 42);
    if (state.mode === "flux") {
      const qmax = Math.max(...res.heat_flux_hot) * 1.08;
      grid(ctx, box, T, 4, 4, ticks(0, res.t_end, 4), ticks(0, qmax, 4));
      axisLabels(ctx, W, H, T, "t\\,/\\,\\mathrm{s}", "q''_{\\mathrm{hot}}\\,/\\,(\\mathrm{W/m^2})");
      const pts: Array<[number, number]> = res.frame_times.map((t, i) => [box.l + t / res.t_end * box.w, box.t + (1 - res.heat_flux_hot[i] / qmax) * box.h]);
      polyline(ctx, pts, T.external, 2.1);
      const tc = state.frac * res.t_end;
      polyline(ctx, [[box.l + tc / res.t_end * box.w, box.t], [box.l + tc / res.t_end * box.w, box.t + box.h]], T.muted, 1.1, { dash: [4, 3] });
      drawMath(ctx, `q''=${res.heat_flux_hot[idx].toFixed(0)}\\,\\mathrm{W/m^2}`, 16, 22, { size: 14, color: T.external });
      return;
    }
    const ymin = Math.min(...res.frames) * 0.98, ymax = Math.max(...res.frames) * 1.02;
    grid(ctx, box, T, 4, 4, ticks(0, res.layer_bounds_mm[3], 4), ticks(ymin, ymax, 4));
    axisLabels(ctx, W, H, T, "x\\,/\\,\\mathrm{mm}", "T\\,/\\,\\mathrm{K}");
    const colors = ["#d97706", "#38bdf8", "#64748b"];
    for (let j = 0; j < 3; j++) {
      const a = box.l + (res.layer_bounds_mm[j] / res.layer_bounds_mm[3]) * box.w;
      const b = box.l + (res.layer_bounds_mm[j + 1] / res.layer_bounds_mm[3]) * box.w;
      ctx.save(); ctx.globalAlpha = 0.10; ctx.fillStyle = colors[j]; ctx.fillRect(a, box.t, b - a, box.h); ctx.restore();
    }
    const vals = frame(res, idx);
    const px = (x: number) => box.l + (x / res.layer_bounds_mm[3]) * box.w;
    const py = (v: number) => box.t + (1 - (v - ymin) / (ymax - ymin)) * box.h;
    polyline(ctx, res.x_mm.map((x, i) => [px(x), py(vals[i])]), T.speed, 2.8);
    drawMath(ctx, `t=${res.frame_times[idx].toFixed(0)}\\,\\mathrm{s}`, 16, 22, { size: 15, color: T.body });
    drawMath(ctx, `\\text{冷面 }${vals[vals.length - 1].toFixed(1)}\\,\\mathrm{K}`, W - 18, 22, { size: 14, color: T.speed, align: "right" });
  },
  charts(res, state, T) {
    const idx = indexAt(res.frame_times.length, state.frac);
    const t = res.frame_times;
    return [
      { title: "热面与冷面温度历史", series: [{ x: t, y: res.front_temp_k, color: T.error, width: 1.7, label: "T_{\\mathrm{front}}" }, { x: t, y: res.back_temp_k, color: T.speed, width: 1.8, label: "T_{\\mathrm{back}}" }], opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "T\\,/\\,\\mathrm{K}", legend: true, markerX: t[idx] } },
      state.mode === "flux"
        ? { title: "热面热流历史", series: [{ x: t, y: res.heat_flux_hot, color: T.external, width: 1.7 }], opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "q''\\,/\\,(\\mathrm{W/m^2})", legend: false, markerX: t[idx] } }
        : { title: "当前时刻温度剖面", series: [{ x: res.x_mm, y: frame(res, idx), color: T.speed, width: 2.0 }], opts: { xLabel: "x\\,/\\,\\mathrm{mm}", yLabel: "T\\,/\\,\\mathrm{K}", legend: false } },
    ];
  },
  readouts(res, state) {
    const idx = indexAt(res.frame_times.length, state.frac);
    return [
      { label: "热面温度", value: res.front_temp_k[idx].toFixed(1), unit: "K", accent: true },
      { label: "冷面温度", value: res.back_temp_k[idx].toFixed(1), unit: "K" },
      { label: "热面热流", value: (res.heat_flux_hot[idx] / 1000).toFixed(2), unit: "kW/m²" },
      { label: "冷面到 373.15 K", value: res.back_rise_time_s === null ? "未达到" : res.back_rise_time_s.toFixed(1), unit: res.back_rise_time_s === null ? "" : "s" },
      { label: "稳态热流", value: res.steady_heat_flux_w_m2.toFixed(0), unit: "W/m²" },
      { label: "稳态热阻", value: res.steady_resistance_m2k_w.toFixed(4), unit: "m²K/W" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(1)}\\ \\mathrm{s}$`,
};
