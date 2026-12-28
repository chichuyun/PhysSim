import { runModel } from "../../models";
import type { HardSphereResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
export const hardSphereAdapter: ViewAdapter<HardSphereResult> = {
  duration: 4.0, defaultMode: "molecules",
  modes: [{ id: "molecules", label: "硬圆盘气体" }, { id: "speed", label: "速率分布" }],
  run: (p) => runModel("hard_sphere", { temperature_k: p.temperature_k, packing_fraction: p.packing_fraction, particles: p.particles, collisions: p.collisions }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    if (state.mode === "speed") {
      const box = plotBox(W, H, 64, 34, 22, 42);
      const vmax = res.speed_bins_m_s[res.speed_bins_m_s.length - 1] * 1.04;
      const ymax = Math.max(...res.speed_hist_pdf, ...res.speed_theory_pdf) * 1.12;
      grid(ctx, box, T, 4, 4, ticks(0, vmax, 4), ticks(0, ymax, 4));
      axisLabels(ctx, W, H, T, "v\\,/\\,(\\mathrm{m/s})", "\\mathrm{pdf}\\,/\\,(\\mathrm{s/m})");
      const dv = res.speed_bins_m_s[1] - res.speed_bins_m_s[0];
      const bw = (dv / vmax) * box.w;
      for (let i = 0; i < res.speed_bins_m_s.length; i++) {
        const x = box.l + (res.speed_bins_m_s[i] / vmax) * box.w;
        const h = (res.speed_hist_pdf[i] / ymax) * box.h;
        ctx.fillStyle = T.speed; ctx.globalAlpha = 0.45; ctx.fillRect(x - bw / 2, box.t + box.h - h, bw, h); ctx.globalAlpha = 1;
      }
      polyline(ctx, res.speed_bins_m_s.map((v, i) => [box.l + (v / vmax) * box.w, box.t + (1 - res.speed_theory_pdf[i] / ymax) * box.h]), T.external, 2.3);
      drawMath(ctx, `T=${res.temperature_k.toFixed(0)}\\,\\mathrm{K},\\quad \\phi=${res.packing_fraction.toFixed(2)}`, 16, 18, { size: 14, color: T.body });
      return;
    }
    const nf = res.frame_times.length;
    const fi = indexAt(nf, state.frac);
    const side = Math.min(W - 150, H - 66);
    const x0 = (W - side) / 2, y0 = 28;
    ctx.save();
    ctx.strokeStyle = T.border; ctx.lineWidth = 2.2; ctx.strokeRect(x0, y0, side, side);
    ctx.restore();
    const rad = (res.disk_diameter_m / (2 * res.box_length_m)) * side;
    for (let i = 0; i < res.particles; i++) {
      const off = (fi * res.particles + i) * 2;
      const x = x0 + res.frames[off] * side;
      const y = y0 + (1 - res.frames[off + 1]) * side;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? T.speed : T.external; ctx.globalAlpha = 0.78; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = T.paper; ctx.lineWidth = 1; ctx.stroke();
    }
    drawMath(ctx, `N=${res.particles},\\quad \\phi=${res.packing_fraction.toFixed(2)},\\quad t=${(res.frame_times[fi] * 1e9).toFixed(2)}\\,\\mathrm{ns}`, 18, 22, { size: 14, color: T.body });
  },
  charts(res, state, T) {
    const idx = indexAt(res.frame_times.length, state.frac);
    const t = res.frame_times.map((v) => v * 1e9);
    return [
      { title: "采样动能温度", series: [{ x: t, y: res.frame_temperature_k, color: T.speed, width: 1.7 }, { x: t, y: t.map(() => res.temperature_k), color: T.external, width: 1.2, dash: true }], opts: { xLabel: "t\\,/\\,\\mathrm{ns}", yLabel: "T\\,/\\,\\mathrm{K}", legend: false, markerX: t[idx] } },
      { title: "速率分布与二维 Maxwell 曲线", series: [{ x: res.speed_bins_m_s, y: res.speed_hist_pdf, color: T.speed, width: 1.4, label: "MD" }, { x: res.speed_bins_m_s, y: res.speed_theory_pdf, color: T.external, width: 1.7, label: "\\text{理论}" }], opts: { xLabel: "v\\,/\\,(\\mathrm{m/s})", yLabel: "\\mathrm{pdf}", legend: true } },
    ];
  },
  readouts(res) {
    return [
      { label: "设定 / 测量温度", value: `${res.temperature_k.toFixed(0)} / ${res.temp_measured_k.toFixed(2)}`, unit: "K" },
      { label: "压强比 $p/p_0$", value: res.pressure_ratio.toFixed(3), unit: "", accent: true },
      { label: "壁面压强", value: sciLabel(res.pressure_measured_pa, 2), unit: "$\\mathrm{N/m}$" },
      { label: "平均速率", value: res.mean_speed_mc_m_s.toFixed(1), unit: "m/s" },
      { label: "理论平均速率", value: res.mean_speed_theory_m_s.toFixed(1), unit: "m/s" },
      { label: "填充率 $\\phi$", value: res.packing_fraction.toFixed(2), unit: "" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.elapsed_s * frac * 1e9).toFixed(2)}\\ \\mathrm{ns}$`,
};
