import { runModel } from "../../models";
import type { MercuryResult } from "../../models/types";
import { dot, indexAt, niceTick, polyline, type ViewAdapter } from "../stage";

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
      if (xx >= 0 && xx <= W && yy >= 0 && yy <= H) dot(ctx, xx, yy, 2.4, T.error);
    }
    dot(ctx, px(0), py(0), 10, "#f59e0b", "#fde68a");
    dot(ctx, px(res.x[idx]), py(res.y[idx]), 5.5, T.external, T.paper);
    void niceTick;
  },
  charts: (res, _state, T) => {
    const theta = res.perihelion_theta;
    const orbits: number[] = [];
    const shift: number[] = [];
    const expect: number[] = [];
    const perOrbit = res.orbits_per_century > 0 ? res.analytic_arcsec_per_century_gr1 / res.orbits_per_century : 0;
    const k = res.gr_on ? res.boost : 0;
    for (let i = 0; i < theta.length; i++) {
      const sec = (theta[i] - i * 2 * Math.PI) * 206264.806247;
      orbits.push(i);
      shift.push(sec);
      expect.push(i * perOrbit * k);
    }
    return [
      {
        title: "近日点角累积偏移(角秒)",
        series: [{ x: orbits, y: shift, color: T.speed, width: 1.4, points: true }],
        opts: { xLabel: "n", yLabel: "\\Delta\\varpi\\,/\\,(^{\\prime\\prime})", legend: false },
      },
      {
        title: "实测累积 vs 解析线性(角秒)",
        series: [
          { x: orbits, y: shift, color: T.speed, width: 1.5, label: "\\text{实测}" },
          { x: orbits, y: expect, color: T.error, width: 1.2, dash: true, label: "\\text{解析斜率}" },
        ],
        opts: { xLabel: "n", yLabel: "\\Delta\\varpi\\,/\\,(^{\\prime\\prime})", legend: true },
      },
    ];
  },
  readouts: (res) => [
    { label: "每轨道", value: res.precession_arcsec_per_orbit.toFixed(4), unit: "″" },
    { label: "每世纪", value: res.precession_arcsec_per_century.toFixed(2), unit: "″", accent: true },
    { label: "解析 GR", value: res.analytic_arcsec_per_century_gr1.toFixed(2), unit: "″/世纪" },
    { label: "轨道周期", value: res.t_orbit_yr.toFixed(4), unit: "y" },
    { label: "远日点 $r_a$", value: res.r_a_au.toFixed(4), unit: "AU" },
    { label: "近日点 $r_p$", value: res.r_p_au.toFixed(4), unit: "AU" },
  ],
  cursorLabel: (res, frac) => `轨道 ${(frac * res.orbit_count).toFixed(1)}`,
};
