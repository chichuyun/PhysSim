import { runModel } from "../../models";
import type { DsmcResult } from "../../models/types";
import { drawMath } from "../mathText";
import { axisLabels, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
export const dsmcAdapter: ViewAdapter<DsmcResult> = {
  duration: 4.0, defaultMode: "flow",
  modes: [{ id: "flow", label: "粒子绕流" }, { id: "speed", label: "速率分布" }],
  run: (p) => runModel("dsmc", { kn: p.kn, mach: p.mach, particles: p.particles, temp_inf_k: p.temp_inf_k, steps: p.steps }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    if (state.mode === "speed") {
      const box = plotBox(W, H, 64, 22, 24, 42);
      const vmax = res.speed_bins_m_s[res.speed_bins_m_s.length - 1] * 1.04;
      const ymax = Math.max(...res.speed_hist_pdf) * 1.15;
      grid(ctx, box, T, 4, 4, ticks(0, vmax, 4), ticks(0, ymax, 4));
      axisLabels(ctx, W, H, T, "v\\,/\\,(\\mathrm{m/s})", "\\mathrm{pdf}\\,/\\,(\\mathrm{s/m})");
      const dv = res.speed_bins_m_s[1] - res.speed_bins_m_s[0];
      for (let i = 0; i < res.speed_bins_m_s.length; i++) {
        const x = box.l + (res.speed_bins_m_s[i] / vmax) * box.w;
        const h = (res.speed_hist_pdf[i] / ymax) * box.h;
        ctx.fillStyle = i < res.speed_bins_m_s.length / 2 ? T.speed : T.external;
        ctx.globalAlpha = 0.7; ctx.fillRect(x - (dv / vmax) * box.w / 2, box.t + box.h - h, (dv / vmax) * box.w, h); ctx.globalAlpha = 1;
      }
      drawMath(ctx, `\\mathrm{Kn}=${res.kn.toFixed(2)},\\quad M=${res.mach.toFixed(2)},\\quad N=${res.particles}`, 16, 22, { size: 14, color: T.body });
      return;
    }
    const nf = res.frame_times_s.length;
    const fi = indexAt(nf, state.frac);
    const aspect = res.domain_lx_m / res.domain_ly_m;
    const h = Math.min(H - 72, (W - 130) / aspect);
    const w = h * aspect;
    const x0 = (W - w) / 2, y0 = 32;
    ctx.save(); ctx.strokeStyle = T.border; ctx.lineWidth = 1.6; ctx.strokeRect(x0, y0, w, h); ctx.restore();
    const px = (x: number) => x0 + (x / res.domain_lx_m) * w;
    const py = (y: number) => y0 + (0.5 - y / res.domain_ly_m) * h;
    const offP = fi * res.particles * 2, offS = fi * res.particles;
    const vmax = Math.max(...res.frames_speed) || 1;
    for (let i = 0; i < res.particles; i++) {
      const t = Math.min(1, res.frames_speed[offS + i] / vmax);
      const r = Math.round(43 + 220 * t), g = Math.round(108 + 40 * (1 - Math.abs(2 * t - 1))), b = Math.round(220 * (1 - t));
      ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.beginPath(); ctx.arc(px(res.frames_pos[offP + 2 * i]), py(res.frames_pos[offP + 2 * i + 1]), 2.4, 0, Math.PI * 2); ctx.fill();
    }
    const cx = px(res.obstacle_center_x_m), cy = py(0);
    const rr = (res.obstacle_radius_m / res.domain_lx_m) * w;
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fillStyle = "#8a99a8"; ctx.fill(); ctx.strokeStyle = T.ink; ctx.lineWidth = 1.5; ctx.stroke();
    drawMath(ctx, `\\mathrm{Kn}=${res.kn.toFixed(2)},\\quad M=${res.mach.toFixed(2)},\\quad t=${(res.frame_times_s[fi] * 1000).toFixed(2)}\\,\\mathrm{ms}`, 16, 22, { size: 14, color: T.body });
    drawMath(ctx, `\\rightarrow u_\\infty=${res.inflow_speed_m_s.toFixed(0)}\\,\\mathrm{m/s}`, x0 + 6, y0 + 18, { size: 13, color: T.speed });
  },
  charts(res, state, T) {
    const idx = indexAt(res.sample_times_s.length, state.frac);
    return [
      { title: "后半程采样热运动温度", series: [{ x: res.sample_times_s.map((v) => v * 1000), y: res.sample_temp_k, color: T.speed, width: 1.5 }, { x: res.sample_times_s.map((v) => v * 1000), y: res.sample_times_s.map(() => res.temp_inf_k), color: T.external, width: 1.2, dash: true }], opts: { xLabel: "t\\,/\\,\\mathrm{ms}", yLabel: "T\\,/\\,\\mathrm{K}", legend: false, markerX: res.sample_times_s[idx] * 1000, yMin: Math.min(res.temp_inf_k, ...res.sample_temp_k) * 0.94, yMax: Math.max(res.temp_inf_k, ...res.sample_temp_k) * 1.05 } },
      { title: "采样速率分布", series: [{ x: res.speed_bins_m_s, y: res.speed_hist_pdf, color: T.speed, width: 1.5 }], opts: { xLabel: "v\\,/\\,(\\mathrm{m/s})", yLabel: "\\mathrm{pdf}", legend: false, yMin: 0 } },
    ];
  },
  readouts(res) {
    return [
      { label: "模拟碰撞次数", value: String(res.collisions), unit: "次", accent: true },
      { label: "平均流向速度", value: res.mean_vx_m_s.toFixed(1), unit: "m/s" },
      { label: "来流速度", value: res.inflow_speed_m_s.toFixed(1), unit: "m/s" },
      { label: "采样温度", value: res.temp_measured_k.toFixed(1), unit: "K" },
      { label: "温度相对偏差", value: `${(res.temp_rel_error * 100).toFixed(2)}%`, unit: "" },
      { label: "碰撞率 请求 / 实现", value: `${(res.collision_rate_s / 1000).toFixed(1)} / ${(res.realized_collision_rate_s / 1000).toFixed(1)}`, unit: "10^3/s" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.steps * res.dt_s * frac * 1000).toFixed(2)}\\ \\mathrm{ms}$`,
};
