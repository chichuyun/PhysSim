import { runModel } from "../../models";
import type { KeplerResult } from "../../models/types";
import { sciLabel } from "../sci";
import { dot, indexAt, polyline, type ViewAdapter } from "../stage";

let sweepPercent = 12.5;
export const keplerAdapter: ViewAdapter<KeplerResult> = {
  duration: 4.5,
  run: (p) => { sweepPercent = p.sweep_percent ?? 12.5; return runModel("kepler", { a_au: p.a_au, e: p.e, power: p.power, steps_per_orbit: p.steps_per_orbit }); },
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const R = Math.max(...res.x.map(Math.abs), ...res.y.map(Math.abs), 0.5) * 1.12;
    const size = Math.min(W - 40, H - 30);
    const cx = W / 2;
    const cy = H / 2 + 2;
    const s = size / (2 * R);
    const px = (x: number) => cx + x * s;
    const py = (y: number) => cy - y * s;
    const stride = Math.max(1, Math.floor(res.x.length / 900));
    const full: Array<[number, number]> = [];
    for (let i = 0; i < res.x.length; i += stride) full.push([px(res.x[i]), py(res.y[i])]);
    polyline(ctx, full, T.speed, 1.3, { alpha: 0.2 });
    const idx = indexAt(res.x.length, state.frac);
    // Kepler's second law: shade equal-time swept sectors from the focus (Sun).
    // Each orbit is divided into 8 equal time bins; the area of each completed bin is equal.
    const perOrbit = Math.max(16, res.steps_per_orbit), binLen = perOrbit * Math.max(1, Math.min(50, sweepPercent)) / 100, totalIdx = res.x.length - 1;
    for (let bin = 0; bin < Math.ceil(totalIdx / binLen); bin++) {
      const a0 = Math.floor(bin * binLen), a1 = Math.min(totalIdx, idx, Math.ceil((bin + 1) * binLen));
      if (a1 <= a0) continue;
      const poly: Array<[number, number]> = [[px(0), py(0)]];
      for (let i = a0; i <= a1; i++) poly.push([px(res.x[i]), py(res.y[i])]);
      if (a1 === a0 + 0) continue;
      ctx.save(); ctx.beginPath(); ctx.moveTo(poly[0][0], poly[0][1]); for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]); ctx.closePath(); ctx.fillStyle = bin % 2 === 0 ? T.speed : T.energy; ctx.globalAlpha = bin % 2 === 0 ? 0.17 : 0.15; ctx.fill(); ctx.restore();
    }
    const part: Array<[number, number]> = [];
    for (let i = 0; i <= idx; i += stride) part.push([px(res.x[i]), py(res.y[i])]);
    part.push([px(res.x[idx]), py(res.y[idx])]);
    polyline(ctx, part, T.speed, 2.4);
    dot(ctx, px(0), py(0), 8, "#f59e0b", "#fde68a");
    dot(ctx, px(res.x[idx]), py(res.y[idx]), 6.5, T.external, T.paper);
    // Draw the radius vector at the current time and label the equal-area law.
    ctx.save(); ctx.strokeStyle = T.external; ctx.globalAlpha = .65; ctx.lineWidth = 1.3; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(px(0), py(0)); ctx.lineTo(px(res.x[idx]), py(res.y[idx])); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.fillStyle = T.body; ctx.font = `13px ${T.fontSong}`; ctx.textAlign = "left"; ctx.fillText("开普勒第二定律：相等时间扫过相等面积", 16, 20); ctx.fillText(`Δt = ${Math.max(1, Math.min(50, sweepPercent)).toFixed(1)}% T = ${(res.period_kepler * Math.max(1, Math.min(50, sweepPercent)) / 100).toFixed(3)} yr；每个扇区面积相等`, 16, 40); ctx.restore();
    // reference axes
    ctx.save();
    ctx.strokeStyle = "rgba(148,163,184,0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px(-R), py(0));
    ctx.lineTo(px(R), py(0));
    ctx.moveTo(px(0), py(-R));
    ctx.lineTo(px(0), py(R));
    ctx.stroke();
    ctx.restore();
  },
  charts: (res, state, T) => {
    const idx = indexAt(res.t.length, state.frac);
    return [
      {
        title: "轨道半径 $r(t)$",
        series: [{ x: res.t, y: res.r, color: T.speed, width: 1.8 }],
        opts: { xLabel: "t\\,/\\,\\mathrm{yr}", yLabel: "r\\,/\\,\\mathrm{AU}", legend: false, markerX: res.t[idx] },
      },
      {
        title: "能量相对漂移 $|\\Delta E/E_0|$",
        series: [{ x: res.t, y: res.energy_rel.map((v) => Math.max(v, 1e-16)), color: T.error, width: 1.4 }],
        opts: { xLabel: "t\\,/\\,\\mathrm{yr}", yLabel: "|\\Delta E/E_0|", logY: true, legend: false, markerX: res.t[idx] },
      },
    ];
  },
  readouts: (res, state) => {
    const i = indexAt(res.t.length, state.frac);
    return [
      { label: "$r$", value: res.r[i].toFixed(3), unit: "AU" },
      { label: "$v$", value: (res.dt_yr > 0 ? Math.hypot(res.x[Math.min(i + 1, res.x.length - 1)] - res.x[Math.max(i - 1, 0)], res.y[Math.min(i + 1, res.x.length - 1)] - res.y[Math.max(i - 1, 0)]) / (2 * res.dt_yr * (res.steps_per_orbit > 0 ? Math.max(1, Math.round((res.t[1] - res.t[0]) / res.dt_yr)) : 1)) : 0).toFixed(2), unit: "AU/yr" },
      { label: "能量漂移", value: sciLabel(res.energy_rel[i]), unit: "" },
      { label: "最大漂移", value: sciLabel(res.energy_rel_max), unit: "", accent: true },
      { label: "进动", value: res.precession_deg_per_orbit.toFixed(3), unit: "°/orbit" },
      { label: "周期 $T$", value: res.period_kepler.toFixed(2), unit: "yr" },
      { label: "$r_{\\min}$", value: res.r_min.toFixed(2), unit: "AU" },
      { label: "$r_{\\max}$", value: res.r_max.toFixed(2), unit: "AU" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${res.t[Math.min(res.t.length - 1, Math.round(frac * (res.t.length - 1)))].toFixed(2)}\\ \\mathrm{yr}$`,
};
