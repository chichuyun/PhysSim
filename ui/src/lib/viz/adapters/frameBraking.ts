import { runModel } from "../../models";
import type { FrameResult } from "../../models/types";
import { sciLabel, sciTex } from "../sci";
import { revealSeries } from "../chart";
import { drawStageMath } from "../mathText";
import { arrow, axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
import { cam3, slab3, arrow3, dot3, groundGrid3, line3 } from "./spin3d";
const ticks = (lo: number, hi: number, n: number) => Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
export const frameBrakingAdapter: ViewAdapter<FrameResult> = {
  duration: 4, defaultMode: "motion",
  modes: [],
  run: (p) => runModel("frame", { field_t: p.field_t, side_mm: p.side_mm, mass_kg: p.mass_kg, resistance_ohm: p.resistance_ohm, inductance_h: p.inductance_h, field_length_mm: p.field_length_mm, speed_m_s: p.speed_m_s, initial_offset_mm: p.initial_offset_mm }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 66, 34, 24, 42), idx = indexAt(r.x_mm.length, s.frac);
    if (s.mode === "energy") {
      const ke = r.velocity_m_s.map((v) => 0.5 * r.mass_kg * v * v);
      const mag = r.current_a.map((i) => 0.5 * r.inductance_h * i * i);
      const ymax = Math.max(r.kinetic_initial_j, ...ke, ...mag) * 1.1;
      grid(ctx, box, T, 4, 4, ticks(0, r.duration_s * 1e3, 4), ticks(0, ymax, 4)); axisLabels(ctx, W, H, T, "t\\,/\\,\\text{ms}", "E\\,/\\,\\text{J}");
      const px = (t: number) => box.l + (t / r.duration_s) * box.w, py = (v: number) => box.t + (1 - v / ymax) * box.h;
      polyline(ctx, r.time_s.map((t, i) => [px(t), py(ke[i])]), T.speed, 2.0); polyline(ctx, r.time_s.map((t, i) => [px(t), py(mag[i])]), T.external, 1.4);
      drawStageMath(ctx, `K_0=${r.kinetic_initial_j.toFixed(3)}\\,\\text{J},\\quad K_f=${r.kinetic_final_j.toFixed(3)}\\,\\text{J}`, 16, 18, { size: 14, color: T.body });
      drawStageMath(ctx, `Q_R=${r.dissipated_j.toFixed(4)}\\,\\text{J},\\quad \\Delta=${sciTex(r.energy_balance_rel_error,1)}`, W - 18, 18, { size: 13.5, color: T.external, align: "right" }); return;
    }
    // True 3-D view: a horizontal square conducting frame slides along x
    // through a thick magnetic-field volume (B upward along +y).
    const xNow = r.x_mm[idx], side = r.side_mm, fieldLen = r.field_length_mm;
    const xmin = Math.min(r.initial_offset_mm, 0, r.x_mm[0]) - side * 0.3;
    const xmax = Math.max(r.final_x_mm, xNow + side, fieldLen) + side * 0.35;
    const k = 56 / Math.max(1e-6, xmax - xmin);
    const wx = (x: number) => -28 + (x - xmin) * k;
    const XW = 29, zw = Math.max(2.5, Math.min(9, side * k * 0.32)), sideW = Math.max(2, side * k);
    const cam = cam3([30, 27, -98], [0, 1.5, 0], Math.min(W * 1.68, H * 1.98), W, H);
    const yFloor = -7.6;
    groundGrid3(ctx, cam, yFloor, -31, 31, -13, 13, 10, 6);
    const fx0 = wx(0), fx1 = wx(fieldLen);
    // Translucent magnetic-field volume.
    slab3(ctx, cam, fx0, fx1, -5.2, 6.0, -zw - 1.0, zw + 1.0, "rgba(75,140,215,0.10)", "rgba(75,140,215,0.14)", "rgba(120,175,235,0.14)", "rgba(75,130,195,0.42)");
    // Upward B arrows inside the region.
    for (let ix = 0; ix < 5; ix++) {
      const xx = fx0 + ((ix + 0.5) / 5) * (fx1 - fx0);
      for (const zz of [-zw * 0.45, zw * 0.45]) arrow3(ctx, cam, [xx, -4.8, zz], [xx, 5.2, zz], "rgba(31,119,180,0.50)", 1.25);
    }
    const bTop = cam([fx0 + 2.5, 5.8, 0]);
    drawStageMath(ctx, "\\vec B", bTop[0], bTop[1], { size: 18, color: T.speed });
    // Three-dimensional conducting frame in the x-z plane, with side = sideW.
    const xL = wx(xNow), xR = wx(xNow + side);
    const yF = 0.0, zF = sideW / 2;
    const iFrac = Math.min(1, Math.abs(r.current_a[idx] ?? 0) / Math.max(1e-9, r.peak_current_a));
    const frameColor = iFrac > 0.01 ? T.external : T.ink;
    polyline(ctx, ([[xL, yF, -zF], [xR, yF, -zF], [xR, yF, zF], [xL, yF, zF], [xL, yF, -zF]] as Array<[number,number,number]>).map((p) => cam(p)), frameColor, 3.2 + 1.6 * iFrac, { alpha: 0.95 });
    // A thin shadow under the frame makes its height in 3D readable.
    polyline(ctx, ([[xL, yFloor, -zF], [xR, yFloor, -zF], [xR, yFloor, zF], [xL, yFloor, zF], [xL, yFloor, -zF]] as Array<[number,number,number]>).map((p) => cam(p)), "rgba(80,95,115,0.22)", 1.2, { dash: [3, 4] });
    for (const [cx, cz] of [[xL, -zF], [xR, -zF], [xR, zF], [xL, zF]]) line3(ctx, cam, [cx, yFloor, cz], [cx, yF, cz], "rgba(80,95,115,0.20)", 0.9);
    // Moving current beads along the loop; direction follows the sign of i.
    const iNow = r.current_a[idx] ?? 0;
    if (Math.abs(iNow) > 1e-6) {
      const dir = Math.sign(iNow);
      const per = 4 * 2 * zF;
      const speedPhase = s.frac * 5.5;
      for (let b = 0; b < 8; b++) {
        let q = (((b / 8 + speedPhase * dir) % 1) + 1) % 1;
        let px: number, pz: number;
        const d = q * per;
        if (d < 2 * zF) { px = xL; pz = -zF + d; }
        else if (d < 2 * zF + (xR - xL)) { px = xL + (d - 2 * zF); pz = zF; }
        else if (d < 4 * zF + (xR - xL)) { px = xR; pz = zF - (d - 2 * zF - (xR - xL)); }
        else { px = xR - (d - 4 * zF - (xR - xL)); pz = -zF; }
        dot3(ctx, cam, [px, yF + 0.25, pz], 2.6, T.external, 4, T.paper);
      }
    }
    // Velocity and opposing magnetic-force arrows above the frame.
    const vNow = r.velocity_m_s[idx] ?? 0;
    const fNow = r.force_n[idx] ?? 0;
    const midX = (xL + xR) / 2;
    if (Math.abs(vNow) > 1e-9) {
      const dir = Math.sign(vNow);
      const len = 4 + 6 * Math.min(1, Math.abs(vNow) / Math.max(1e-9, r.speed_m_s));
      arrow3(ctx, cam, [midX - dir * 2, 8.0, 0], [midX + dir * len, 8.0, 0], T.speed, 2.6);
      const vp = cam([midX + dir * (len + 1), 8.0, 0]);
      drawStageMath(ctx, "\\vec v", vp[0], vp[1], { size: 17, color: T.speed });
    }
    if (Math.abs(fNow) > 1e-9) {
      const dir = Math.sign(fNow);
      const len = 3.5 + 5.5 * Math.min(1, Math.abs(fNow) / Math.max(1e-9, r.max_force_n));
      arrow3(ctx, cam, [midX + dir * 2, 8.0, 0], [midX - dir * len, 8.0, 0], T.external, 2.8);
      const fp = cam([midX - dir * (len + 1), 8.0, 0]);
      drawStageMath(ctx, "\\vec{F}_B", fp[0], fp[1], { size: 17, color: T.external });
    }
    // Live parameter card (spatial position scan).
    const lines = [
      `x=${xNow.toFixed(1)}\\,\\text{mm},\\quad v=${vNow.toFixed(3)}\\,\\text{m/s}`,
      `i=${iNow.toFixed(3)}\\,\\text{A},\\quad F_B=${fNow.toFixed(4)}\\,\\text{N}`,
      `B=${r.field_t.toFixed(2)}\\,\\text{T},\\quad l=${side.toFixed(0)}\\,\\text{mm}`,
    ];
    const cw = 360, ch = 26 + lines.length * 21 + 8;
    ctx.save(); ctx.fillStyle = "rgba(255,255,255,0.86)";
    ctx.beginPath(); ctx.roundRect(14, 12, cw, ch, 9); ctx.fill(); ctx.restore();
    drawStageMath(ctx, "\\text{参数扫描 · 导体框位置 }x", 26, 28, { size: 13, color: T.ink, baseline: "middle" });
    for (let i = 0; i < lines.length; i++) drawStageMath(ctx, lines[i], 26, 50 + i * 21, { size: 12.5, color: i === 0 ? T.speed : (i === 1 ? T.external : T.body), baseline: "middle" });
    drawStageMath(ctx, "\\text{导体框制动}", W / 2, H - 12, { size: 13, color: T.muted, align: "center" });
  },
  charts(r, s, T) {
    const ke = r.velocity_m_s.map((v) => 0.5 * r.mass_kg * v * v);
    const idx = Math.max(0, Math.min(r.time_s.length - 1, Math.floor(Math.max(0, Math.min(1, s.frac)) * (r.time_s.length - 1))));
    const upto = Math.max(2, idx + 1);
    const tms = r.time_s.map((t) => t * 1e3);
    const pad = { l: 64, r: 14, t: 12, b: 52 };
    return [
      { title: "导体框速度", hint: "显示至当前时刻的演化曲线", series: revealSeries([{ x: tms, y: r.velocity_m_s, color: T.speed, width: 1.7 }], upto), opts: { xLabel: "t\\,/\\,\\text{ms}", yLabel: "v\\,/\\,\\text{m/s}", legend: false, markerX: tms[idx], markerY: r.velocity_m_s[idx], pad } },
      { title: "导体框位置", hint: "显示至当前时刻的演化曲线", series: revealSeries([{ x: tms, y: r.x_mm, color: T.external, width: 1.7 }], upto), opts: { xLabel: "t\\,/\\,\\text{ms}", yLabel: "x\\,/\\,\\text{mm}", legend: false, markerX: tms[idx], markerY: r.x_mm[idx], pad } },
      { title: "感应电流", hint: "显示至当前时刻的演化曲线", series: revealSeries([{ x: tms, y: r.current_a, color: T.energy, width: 1.7 }], upto), opts: { xLabel: "t\\,/\\,\\text{ms}", yLabel: "i\\,/\\,\\text{A}", legend: false, markerX: tms[idx], markerY: r.current_a[idx], pad } },
      { title: "导体框动能", hint: "显示至当前时刻的演化曲线", series: revealSeries([{ x: tms, y: ke, color: T.speed, width: 1.7 }], upto), opts: { xLabel: "t\\,/\\,\\text{ms}", yLabel: "K\\,/\\,\\text{J}", legend: false, markerX: tms[idx], markerY: ke[idx], pad } },
    ];
  },
  readouts(r, state) {
    const idx = indexAt(r.x_mm.length, state.frac);
    return [{ label: "当前速度", value: (r.velocity_m_s[idx] ?? 0).toFixed(3), unit: "m/s", accent: true }, { label: "当前感生电流", value: (r.current_a[idx] ?? 0).toFixed(3), unit: "A" }, { label: "末速度", value: r.final_v_m_s.toFixed(4), unit: "m/s" }, { label: "峰值感生电流", value: r.peak_current_a.toFixed(3), unit: "A" }, { label: "最大安培力", value: r.max_force_n.toFixed(4), unit: "N" }, { label: "焦耳热", value: r.dissipated_j.toFixed(5), unit: "J" }];
  },
  cursorLabel: (r, f) => { const idx = Math.max(0, Math.min(r.x_mm.length - 1, Math.floor(Math.max(0, Math.min(1, f)) * (r.x_mm.length - 1)))); return `$x=${r.x_mm[idx].toFixed(1)}\\ \\text{mm}$`; },
};
