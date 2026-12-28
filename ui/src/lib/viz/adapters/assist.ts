import { runModel } from "../../models";
import type { AssistResult } from "../../models/types";
import { drawMath } from "../mathText";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

export const assistAdapter: ViewAdapter<AssistResult> = {
  duration: 4.0,
  run: (p) => runModel("assist", { v_inf_kms: p.v_inf_kms, b_au: p.b_au }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const size = Math.min(W - 30, H - 34);
    const cx = W / 2;
    const cy = H / 2 + 2;
    const R = Math.max(res.orbit_radius * 1.28, ...res.sc_x.map(Math.abs), ...res.sc_y.map(Math.abs)) * 1.06;
    const s = size / (2 * R);
    const px = (x: number) => cx + x * s;
    const py = (y: number) => cy - y * s;
    // orbit circle
    const orbitPts: Array<[number, number]> = [];
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      orbitPts.push([px(res.orbit_radius * Math.cos(a)), py(res.orbit_radius * Math.sin(a))]);
    }
    polyline(ctx, orbitPts, "rgba(148,163,184,0.9)", 1.2, { dash: [5, 5] });
    // sun
    dot(ctx, px(0), py(0), 8, "#f59e0b", "#fde68a");
    drawMath(ctx, "\\text{太阳}", px(0) + 11, py(0) - 8, { size: 14.5, color: T.muted });
    const n = res.t.length;
    const idx = indexAt(n, state.frac);
    const full: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) full.push([px(res.sc_x[i]), py(res.sc_y[i])]);
    polyline(ctx, full, T.speed, 1.4, { alpha: 0.18 });
    polyline(ctx, full.slice(0, idx + 1), T.speed, 2.4);
    // planet trail
    const pfull: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) pfull.push([px(res.planet_x[i]), py(res.planet_y[i])]);
    polyline(ctx, pfull.slice(Math.max(0, idx - 260), idx + 1), T.external, 1.6, { alpha: 0.9 });
    dot(ctx, px(res.planet_x[idx]), py(res.planet_y[idx]), 7, T.external, T.paper);
    dot(ctx, px(res.sc_x[idx]), py(res.sc_y[idx]), 5, T.speed, T.paper);
    // labels
    drawMath(
      ctx,
      `b = ${res.b_au.toFixed(2)}\\,\\mathrm{AU},\\ v_\\infty = ${res.v_inf_in_kms.toFixed(1)}\\,\\mathrm{km/s}`,
      W - 10,
      18,
      { size: 15, color: T.body, align: "right" },
    );
    drawMath(
      ctx,
      `\\delta = ${res.deflection_deg.toFixed(1)}^\\circ\\ (\\delta_{\\text{拼接}} = ${res.patched_deflection_deg.toFixed(1)}^\\circ)`,
      W - 10,
      36,
      { size: 15, color: T.body, align: "right" },
    );
    drawMath(ctx, "\\text{探测器}", px(res.sc_x[idx]) + 9, py(res.sc_y[idx]) + 4, { size: 14.5, color: T.speed });
    drawMath(ctx, "\\text{木星}", px(res.planet_x[idx]) + 9, py(res.planet_y[idx]) + 4, { size: 14.5, color: T.external });
    void axisLabels;
    void grid;
    void plotBox;
    void ticks;
  },
  charts: (res, state, T) => {
    const idx = indexAt(res.t.length, state.frac);
    const rHelio = res.sc_x.map((x, i) => Math.hypot(x, res.sc_y[i]));
    const dPlanet = res.sc_x.map((x, i) => Math.max(1e-3, Math.hypot(x - res.planet_x[i], res.sc_y[i] - res.planet_y[i])));
    return [
      {
        title: "探测器日心距离 $r(t)$",
        series: [{ x: res.t, y: rHelio, color: T.speed, width: 1.8 }],
        opts: { xLabel: "t\\,/\\,\\mathrm{yr}", yLabel: "r\\,/\\,\\mathrm{AU}", legend: false, markerX: res.t[idx] },
      },
      {
        title: "探测器与木星的距离(对数)",
        series: [{ x: res.t, y: dPlanet, color: T.external, width: 1.8 }],
        opts: { xLabel: "t\\,/\\,\\mathrm{yr}", yLabel: "d\\,/\\,\\mathrm{AU}", logY: true, legend: false, markerX: res.t[idx] },
      },
    ];
  },
  readouts: (res) => [
    { label: "$v_\\infty$ 入", value: res.v_inf_in_kms.toFixed(2), unit: "km/s" },
    { label: "$v_\\infty$ 出", value: res.v_inf_out_kms.toFixed(2), unit: "km/s" },
    { label: "偏转角", value: res.deflection_deg.toFixed(1), unit: "°" },
    { label: "$\\Delta v$ 日心", value: (res.delta_v_helio_kms >= 0 ? "+" : "") + res.delta_v_helio_kms.toFixed(2), unit: "km/s", accent: true },
    { label: "最近距离", value: res.closest_approach_au.toFixed(3), unit: "AU" },
    { label: "$v$ 日心出", value: res.v_helio_out_kms.toFixed(2), unit: "km/s" },
  ],
  cursorLabel: (res, frac) => `$t = ${(res.t_end_yr * frac).toFixed(2)}\\ \\mathrm{yr}$`,
};
