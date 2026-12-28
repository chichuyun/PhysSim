import { runModel } from "../../models";
import type { EddyResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
const ticks = (lo: number, hi: number, n: number) => Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
export const eddyCurrentAdapter: ViewAdapter<EddyResult> = {
  duration: 3, defaultMode: "excitation",
  modes: [{ id: "excitation", label: "RL 励磁" }, { id: "diffusion", label: "磁扩散" }, { id: "loss", label: "涡流损耗" }],
  run: (p) => runModel("eddy", { voltage_v: p.voltage_v, turns: p.turns, resistance_ohm: p.resistance_ohm, inductance_h: p.inductance_h, gap_mm: p.gap_mm, sigma_ms_m: p.sigma_ms_m, thickness_mm: p.thickness_mm, frequency_hz: p.frequency_hz }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    // ---------- RL excitation: animated electromagnet + live current curve ----------
    if (s.mode === "excitation") {
      const iN = indexAt(r.current_a.length, s.frac), iNow = r.current_a[iN], iNorm = Math.max(0, Math.min(1.15, iNow / Math.max(1e-12, r.current_ss_a)));
      const lw = W * 0.46, cx = lw * 0.50, cy = H * 0.43, cw = lw * 0.47, ch = Math.min(72, H * 0.24);
      ctx.save(); ctx.fillStyle = T.surface; ctx.strokeStyle = T.border; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.roundRect(cx - cw / 2, cy - ch / 2, cw, ch, 12); ctx.fill(); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.fillStyle = T.muted; ctx.font = `12px ${T.fontSong}`; ctx.textAlign = "center"; ctx.fillText("铁芯/磁路", cx, cy + 4); ctx.restore();
      // Magnetic flux loops: grow and brighten with the instantaneous coil current.
      ctx.save(); ctx.strokeStyle = T.speed; ctx.lineWidth = 1.5;
      for (let j = 0; j < 4; j++) {
        const rx = cw * (0.58 + j * 0.16), ry = ch * (0.62 + j * 0.38);
        ctx.globalAlpha = 0.12 + 0.72 * iNorm; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        if (iNorm > 0.02) { const th = s.frac * Math.PI * 4 + j * 0.9; dot(ctx, cx + rx * Math.cos(th), cy + ry * Math.sin(th), 2.7, T.speed); }
      }
      ctx.restore();
      // Winding: orange ellipses brighten in phase with i(t); moving beads show current direction.
      for (let k = 0; k < 9; k++) {
        const x = cx - cw * 0.39 + k * cw * 0.098;
        ctx.save(); ctx.strokeStyle = T.external; ctx.lineWidth = 2.2; ctx.globalAlpha = 0.16 + 0.8 * iNorm;
        ctx.beginPath(); ctx.ellipse(x, cy, 6.5, ch * 0.72, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        const th = s.frac * Math.PI * 8 + k * 0.6;
        dot(ctx, x + 6.5 * Math.cos(th), cy + ch * 0.72 * Math.sin(th), 2.7, T.external);
      }
      ctx.save(); ctx.fillStyle = T.body; ctx.font = `13px ${T.fontSong}`; ctx.fillText(`交变/阶跃励磁：i(t) = ${iNow.toFixed(3)} A  (${(iNorm * 100).toFixed(1)}% 稳态电流)`, 16, H - 10); ctx.restore();
      const box = { l: W * 0.56, t: 36, r: 22, b: 46, w: W * 0.385, h: H - 82 };
      const tmax = r.rl_time_ms[r.rl_time_ms.length - 1], imax = r.current_ss_a * 1.08;
      grid(ctx, box, T, 4, 4, ticks(0, tmax, 4), ticks(0, imax, 4)); axisLabels(ctx, W, H, T, "t\\,/\\,\\mathrm{ms}", "i\\,/\\,\\mathrm{A}");
      const px = (t: number) => box.l + (t / tmax) * box.w, py = (i: number) => box.t + (1 - i / imax) * box.h;
      polyline(ctx, r.rl_time_ms.map((t, i) => [px(t), py(r.current_a[i])]), T.speed, 2.0);
      dot(ctx, px(r.rl_time_ms[iN]), py(iNow), 6.0, T.external, T.paper);
      drawMath(ctx, `\\tau=${(r.time_constant_s * 1e3).toFixed(1)}\\,\\mathrm{ms},\\quad i_\\infty=${r.current_ss_a.toFixed(3)}\\,\\mathrm{A}`, box.l, 20, { size: 13, color: T.body });
      return;
    }
    // ---------- Diffusion: coloured slab + oscillating field + eddy-current loops ----------
    if (s.mode === "diffusion") {
      const n = r.z_mm.length, bmax = Math.max(...r.field_amp_t, 1e-30), jmax = Math.max(...r.current_density_amp_a_m2, 1e-30);
      const xL = W * 0.10, xR = W * 0.90, yT = H * 0.24, yB = H * 0.70, omega = s.frac * Math.PI * 2;
      ctx.save(); ctx.fillStyle = T.speed;
      for (let i = 0; i < n; i++) {
        const zNorm = (r.z_mm[i] + r.thickness_mm / 2) / Math.max(1e-12, r.thickness_mm), x0 = xL + zNorm * (xR - xL), x1 = xL + ((r.z_mm[Math.min(n - 1, i + 1)] + r.thickness_mm / 2) / Math.max(1e-12, r.thickness_mm)) * (xR - xL);
        const strength = r.field_amp_t[i] / bmax, phase = -r.phase_lag_deg[i] * Math.PI / 180, osc = 0.5 + 0.5 * Math.cos(omega + phase);
        ctx.globalAlpha = 0.045 + 0.82 * strength * (0.30 + 0.70 * osc);
        ctx.fillRect(x0, yT, Math.max(1, x1 - x0 + 1), yB - yT);
      }
      ctx.restore();
      ctx.save(); ctx.strokeStyle = T.border; ctx.lineWidth = 1.6; ctx.strokeRect(xL, yT, xR - xL, yB - yT);
      ctx.fillStyle = T.body; ctx.font = `13px ${T.fontSong}`; ctx.textAlign = "center"; ctx.fillText("铝板截面：交变磁场向内部扩散(颜色越深 |B| 越大)", (xL + xR) / 2, 20); ctx.restore();
      // Eddy-current loops: larger and brighter where J is strong, breathing with the AC phase.
      for (let q = 0; q < 9; q++) {
        const i = Math.round(q * (n - 1) / 8), zNorm = (r.z_mm[i] + r.thickness_mm / 2) / Math.max(1e-12, r.thickness_mm), x = xL + zNorm * (xR - xL);
        const strength = Math.sqrt(r.current_density_amp_a_m2[i] / jmax), phase = -r.phase_lag_deg[i] * Math.PI / 180, osc = 0.5 + 0.5 * Math.cos(omega + phase + Math.PI / 2);
        const rx = 10 + 38 * strength, ry = 6 + 18 * strength;
        ctx.save(); ctx.globalAlpha = 0.16 + 0.70 * strength * (0.4 + 0.6 * osc); ctx.strokeStyle = T.external; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.ellipse(x, (yT + yB) / 2, rx, ry, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        const th = s.frac * Math.PI * 6 + q * 0.8; dot(ctx, x + rx * Math.cos(th), (yT + yB) / 2 + ry * Math.sin(th), 2.8, T.external);
      }
      ctx.save(); ctx.fillStyle = T.body; ctx.font = `12.5px ${T.fontSong}`; ctx.textAlign = "left"; ctx.fillText("蓝色：磁场 B(z,t)    橙色环：涡流 J(z,t)", xL, H - 10); ctx.restore();
      drawMath(ctx, `\\delta=${r.skin_depth_mm.toFixed(3)}\\,\\mathrm{mm},\\quad |B(0)|/B_s=${r.shielding_factor.toFixed(3)},\\quad f=${r.frequency_hz.toFixed(0)}\\,\\mathrm{Hz}`, xL, H - 32, { size: 13.5, color: T.body });
      return;
    }
    // ---------- Loss: animated bar growth with the playback cursor ----------
    const p = r.skin_depth_mm > 0 ? Math.min(1, 0.1 + 0.9 * Math.log10(1 + r.power_per_area_w_m2 / 5e5) / 2.5) : 0.5;
    const box = plotBox(W, H, 66, 34, 24, 42), grow = Math.min(1, s.frac * 1.25), px = (v: number) => box.l + v * box.w;
    ctx.fillStyle = T.external; ctx.globalAlpha = 0.65; ctx.fillRect(px(0.15), box.t + box.h * (1 - p * grow), box.w * 0.7, box.h * p * grow); ctx.globalAlpha = 1;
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
};
