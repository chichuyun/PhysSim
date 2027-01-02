import { runModel } from "../../models";
import type { MercuryResult } from "../../models/types";
import { revealSeries } from "../chart";
import { dot, indexAt, niceTick, polyline, type ViewAdapter } from "../stage";
import { sciLabel } from "../sci";

export const mercuryAdapter: ViewAdapter<MercuryResult> = {
  duration: 4.0,
  run: (p) => runModel("mercury", { a_au: p.a_au, e: p.e, gr_on: p.gr_on, gr_boost: p.gr_boost, orbits: p.orbits }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const R = Math.max(...res.x.map(Math.abs), ...res.y.map(Math.abs), res.r_a_au, 0.1) * 1.1;
    const size = Math.min(W - 40, H - 32);
    const cx = W / 2;
    const cy = H / 2 + 2;
    const s = size / (2 * R);
    const px = (x: number) => cx + x * s;
    const py = (y: number) => cy - y * s;
    const full: Array<[number, number]> = [];
    for (let i = 0; i < res.x.length; i++) full.push([px(res.x[i]), py(res.y[i])]);
    polyline(ctx, full, T.speed, 1.4, { alpha: 0.25 });
    const idx = indexAt(res.x.length, state.frac);
    polyline(ctx, full.slice(0, idx + 1), T.speed, 2.2);
    // perihelion markers
    for (const th of res.perihelion_theta) {
      const rr = res.r_p_au;
      const xx = px(rr * Math.cos(th));
      const yy = py(rr * Math.sin(th));
      if (xx >= 0 && xx <= W && yy >= 0 && yy <= H) dot(ctx, xx, yy, 4.2, T.error, T.paper);
    }
    dot(ctx, px(0), py(0), 10, "#f59e0b", "#fde68a");
    dot(ctx, px(res.x[idx]), py(res.y[idx]), 5.5, T.external, T.paper);
    // A small radial line makes the turning of the perihelion direction visible under the default display boost.
    const pa = Math.atan2(res.y[idx], res.x[idx]);
    ctx.save(); ctx.strokeStyle = T.external; ctx.globalAlpha = .55; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(px(0), py(0)); ctx.lineTo(px(0) + Math.cos(pa) * R * s, py(0) - Math.sin(pa) * R * s); ctx.stroke(); ctx.restore();
    void niceTick;
  },
  charts: (res, state, T) => {
    const theta = res.perihelion_theta;
    const orbits: number[] = [];
    const shift: number[] = [];
    const expect: number[] = [];
    const perOrbit = res.orbits_per_century > 0 ? res.analytic_arcsec_per_century_gr1 / res.orbits_per_century : 0;
    const k = res.gr_on ? res.boost : 0;
    for (let i = 0; i < theta.length; i++) {
      const sec = ((theta[i] - i * 2 * Math.PI) * 206264.806247) / 1e5;
      orbits.push(i);
      shift.push(sec);
      expect.push((i * perOrbit * k) / 1e5);
    }
    const progress = Math.max(0, Math.min(1, state.frac)) * res.orbit_count;
    let reached = 0;
    for (const th of theta) {
      if (th <= 2 * Math.PI * progress + 1e-9) reached++;
    }
    const upto = Math.min(theta.length, Math.max(2, reached));
    const markerX = Math.min(Math.max(0, orbits.length - 1), progress);
    return [
      {
        title: "近日点角累积偏移(角秒)",
        hint: "显示至当前轨道相位",
        series: revealSeries([{ x: orbits, y: shift, color: T.speed, width: 1.4, points: true }], upto),
        opts: { xLabel: "n", yLabel: "\\Delta\\varpi\\,/\\,(\\times 10^5\\,^{\\prime\\prime})", legend: false, markerX, pad: { l: 62 } },
      },
      {
        title: "实测累积 vs 解析线性(角秒)",
        hint: "显示至当前轨道相位",
        series: revealSeries([
          { x: orbits, y: shift, color: T.speed, width: 1.5, label: "$\\text{实测}$" },
          { x: orbits, y: expect, color: T.error, width: 1.2, dash: true, label: "$\\text{解析斜率}$" },
        ], upto),
        opts: { xLabel: "n", yLabel: "\\Delta\\varpi\\,/\\,(\\times 10^5\\,^{\\prime\\prime})", legend: true, markerX, pad: { l: 62 } },
      },
    ];
  },
  readouts: (res) => [
    { label: "每轨道(显示等效)", value: res.precession_arcsec_per_orbit.toFixed(2), unit: "″" },
    { label: "真实 GR 每世纪", value: res.analytic_arcsec_per_century_gr1.toFixed(2), unit: "″/世纪", accent: true },
    { label: "每世纪(显示等效)", value: sciLabel(res.precession_arcsec_per_century,2), unit: "″/世纪" },
    { label: "轨道周期", value: res.t_orbit_yr.toFixed(4), unit: "y" },
    { label: "远日点 $r_a$", value: res.r_a_au.toFixed(4), unit: "AU" },
    { label: "近日点 $r_p$", value: res.r_p_au.toFixed(4), unit: "AU" },
  ],
  cursorLabel: (res, frac) => `轨道 ${(frac * res.orbit_count).toFixed(1)}`,
};
