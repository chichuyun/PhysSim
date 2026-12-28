import { runModel } from "../../models";
import type { FrameResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
const ticks = (lo: number, hi: number, n: number) => Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
export const frameBrakingAdapter: ViewAdapter<FrameResult> = {
  duration: 4, defaultMode: "motion",
  modes: [{ id: "motion", label: "运动轨迹" }, { id: "circuit", label: "感生电流" }, { id: "energy", label: "能量收支" }],
  run: (p) => runModel("frame", { field_t: p.field_t, side_mm: p.side_mm, mass_kg: p.mass_kg, resistance_ohm: p.resistance_ohm, inductance_h: p.inductance_h, field_length_mm: p.field_length_mm, speed_m_s: p.speed_m_s, initial_offset_mm: p.initial_offset_mm }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 66, 34, 24, 42), idx = indexAt(r.x_mm.length, s.frac);
    if (s.mode === "energy") {
      const ke = r.velocity_m_s.map((v) => 0.5 * r.mass_kg * v * v), mag = r.current_a.map((i) => 0.5 * r.inductance_h * i * i);
      const ymax = Math.max(r.kinetic_initial_j, ...ke, ...mag) * 1.1;
      grid(ctx, box, T, 4, 4, ticks(0, r.duration_s * 1e3, 4), ticks(0, ymax, 4)); axisLabels(ctx, W, H, T, "t\\,/\\,\\mathrm{ms}", "E\\,/\\,\\mathrm{J}");
      const px = (t: number) => box.l + (t / r.duration_s) * box.w, py = (v: number) => box.t + (1 - v / ymax) * box.h;
      polyline(ctx, r.time_s.map((t, i) => [px(t), py(ke[i])]), T.speed, 2.0); polyline(ctx, r.time_s.map((t, i) => [px(t), py(mag[i])]), T.external, 1.4);
      drawMath(ctx, `K_0=${r.kinetic_initial_j.toFixed(3)}\\,\\mathrm{J},\\quad K_f=${r.kinetic_final_j.toFixed(3)}\\,\\mathrm{J}`, 16, 18, { size: 14, color: T.body });
      drawMath(ctx, `Q_R=${r.dissipated_j.toFixed(4)}\\,\\mathrm{J},\\quad \\Delta=${r.energy_balance_rel_error.toExponential(1)}`, W - 18, 18, { size: 13.5, color: T.external, align: "right" }); return;
    }
    const y = s.mode === "circuit" ? r.current_a : r.x_mm;
    const ymin = Math.min(...y, 0) * 1.1, ymax = Math.max(...y, 0) * 1.1 || 1, tmax = r.duration_s * 1e3;
    grid(ctx, box, T, 4, 4, ticks(0, tmax, 4), ticks(ymin, ymax, 4)); axisLabels(ctx, W, H, T, "t\\,/\\,\\mathrm{ms}", s.mode === "circuit" ? "i\\,/\\,\\mathrm{A}" : "x\\,/\\,\\mathrm{mm}");
    const px = (t: number) => box.l + (t / r.duration_s) * box.w, py = (v: number) => box.t + (1 - (v - ymin) / (ymax - ymin)) * box.h;
    polyline(ctx, r.time_s.map((t, i) => [px(t), py(y[i])]), s.mode === "circuit" ? T.external : T.speed, 1.9);
    dot(ctx, px(r.time_s[idx]), py(y[idx]), 4.5, T.external, T.paper);
    if (s.mode === "motion") { const yz = r.field_t * 0; const x0 = box.l, x1 = box.l + (r.field_length_mm / 1000 / (Math.abs(r.final_x_mm) + 1)) * box.w; polyline(ctx, [[box.l, box.t], [box.l, box.t]], T.muted, 0); }
    drawMath(ctx, `v=${r.velocity_m_s[idx]?.toFixed(3) ?? "?"}\\,\\mathrm{m/s},\\quad i=${r.current_a[idx]?.toFixed(3) ?? "?"}\\,\\mathrm{A}`, 16, 18, { size: 14, color: T.body });
  },
  charts(r, _s, T) {
    const ke = r.velocity_m_s.map((v) => 0.5 * r.mass_kg * v * v), mag = r.current_a.map((i) => 0.5 * r.inductance_h * i * i);
    return [
      { title: "导体框位置与速度", series: [{ x: r.time_s.map((t) => t * 1e3), y: r.x_mm, color: T.speed, width: 1.6 }, { x: r.time_s.map((t) => t * 1e3), y: r.velocity_m_s, color: T.external, width: 1.4 }], opts: { xLabel: "t\\,/\\,\\mathrm{ms}", yLabel: "x(mm) / v(m/s)", legend: false } },
      { title: "感生电流与能量", series: [{ x: r.time_s.map((t) => t * 1e3), y: r.current_a, color: T.energy, width: 1.6 }, { x: r.time_s.map((t) => t * 1e3), y: ke, color: T.speed, width: 1.5 }], opts: { xLabel: "t\\,/\\,\\mathrm{ms}", yLabel: "i(A) / K(J)", legend: false } },
    ];
  },
  readouts(r) {
    return [{ label: "末速度", value: r.final_v_m_s.toFixed(4), unit: "m/s", accent: true }, { label: "峰值感生电流", value: r.peak_current_a.toFixed(3), unit: "A" }, { label: "最大安培力", value: r.max_force_n.toFixed(4), unit: "N" }, { label: "动能初 / 末", value: `${r.kinetic_initial_j.toFixed(4)} / ${r.kinetic_final_j.toFixed(4)}`, unit: "J" }, { label: "焦耳热", value: r.dissipated_j.toFixed(5), unit: "J" }, { label: "能量闭合相对误差", value: r.energy_balance_rel_error.toExponential(2), unit: "" }];
  },
  cursorLabel: (r, f) => `$t = ${(r.duration_s * f * 1e3).toFixed(2)}\\ \\mathrm{ms}$`,
};
