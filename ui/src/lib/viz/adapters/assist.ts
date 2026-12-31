import { runModel } from "../../models";
import type { AssistResult } from "../../models/types";
import { revealSeries } from "../chart";
import { drawStageMath } from "../mathText";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

const MU_SUN = 4 * Math.PI * Math.PI;
const PLANET_MASS_RATIO = 1047.35;
const AU_PER_YR_TO_KMS = 149_597_870.7 / 31_557_600;

/** Probe heliocentric speed and heliocentric Δv relative to the pre-flyby orbit (evaluated at the same solar radius). */
function assistKinematics(res: AssistResult): { speed: number[]; dvHelio: number[] } {
  const n = res.t.length;
  const speed = new Array<number>(n);
  const dvHelio = new Array<number>(n);
  const vAu = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    let vx: number;
    let vy: number;
    if (i === 0) {
      const dt = Math.max(1e-9, res.t[1] - res.t[0]);
      vx = (res.sc_x[1] - res.sc_x[0]) / dt;
      vy = (res.sc_y[1] - res.sc_y[0]) / dt;
    } else if (i === n - 1) {
      const dt = Math.max(1e-9, res.t[n - 1] - res.t[n - 2]);
      vx = (res.sc_x[n - 1] - res.sc_x[n - 2]) / dt;
      vy = (res.sc_y[n - 1] - res.sc_y[n - 2]) / dt;
    } else {
      const dt = Math.max(1e-9, res.t[i + 1] - res.t[i - 1]);
      vx = (res.sc_x[i + 1] - res.sc_x[i - 1]) / dt;
      vy = (res.sc_y[i + 1] - res.sc_y[i - 1]) / dt;
    }
    vAu[i] = Math.hypot(vx, vy);
    speed[i] = vAu[i] * AU_PER_YR_TO_KMS;
  }
  const vInAu = res.v_helio_in_kms / AU_PER_YR_TO_KMS;
  const rp = Math.max(1e-9, res.orbit_radius);
  for (let i = 0; i < n; i++) {
    const r = Math.max(1e-9, Math.hypot(res.sc_x[i], res.sc_y[i]));
    const energy = 0.5 * vAu[i] * vAu[i] - MU_SUN / r;
    const vEq = Math.sqrt(Math.max(0, 2 * (energy + MU_SUN / rp)));
    dvHelio[i] = (vEq - vInAu) * AU_PER_YR_TO_KMS;
  }
  return { speed, dvHelio };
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
    drawStageMath(ctx, "\\text{太阳}", px(0) + 11, py(0) - 8, { size: 14.5, color: T.muted });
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
    // Object labels only; the numerical readouts live in the right-hand legend.
    drawStageMath(ctx, "\\text{探测器}", px(res.sc_x[idx]) + 9, py(res.sc_y[idx]) + 4, { size: 14.5, color: T.speed });
    drawStageMath(ctx, "\\text{木星}", px(res.planet_x[idx]) + 9, py(res.planet_y[idx]) + 4, { size: 14.5, color: T.external });
    void axisLabels;
    void grid;
    void plotBox;
    void ticks;
  },
  charts: (res, state, T) => {
    const idx = indexAt(res.t.length, state.frac);
    const upto = Math.min(res.t.length, Math.max(2, idx + 1));
    const rHelio = res.sc_x.map((x, i) => Math.hypot(x, res.sc_y[i]));
    const dPlanet = res.sc_x.map((x, i) => Math.max(1e-3, Math.hypot(x - res.planet_x[i], res.sc_y[i] - res.planet_y[i])));
    const { speed, dvHelio } = assistKinematics(res);
    const axis = { xMin: 0, xMax: 3, xTicks: [0, 1, 2, 3], xLabel: "t\\,/\\,\\text{yr}", legend: false, pad: { l: 78 } };
    return [
      {
        title: "探测器速度 - 时间",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: res.t, y: speed, color: T.speed, width: 1.8 }], upto),
        opts: { ...axis, yLabel: "v\\,/\\,\\text{km/s}", markerX: res.t[idx] },
      },
      {
        title: "探测器相对日心的 $\\Delta v$ - 时间",
        hint: "按木星轨道半径 $r_{\\text{J}}$ 折算的日心速度增量 $\\Delta v$",
        series: revealSeries([{ x: res.t, y: dvHelio, color: T.energy ?? T.external, width: 1.8 }], upto),
        opts: { ...axis, yLabel: "\\Delta v\\,/\\,\\text{km/s}", markerX: res.t[idx] },
      },
      {
        title: "探测器日心距离 $r(t)$",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: res.t, y: rHelio, color: T.speed, width: 1.8 }], upto),
        opts: { ...axis, yLabel: "r\\,/\\,\\text{AU}", markerX: res.t[idx] },
      },
      {
        title: "探测器与木星的距离(对数)",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: res.t, y: dPlanet, color: T.external, width: 1.8 }], upto),
        opts: { ...axis, yLabel: "d\\,/\\,\\text{AU}", logY: true, markerX: res.t[idx] },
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
  cursorLabel: (res, frac) => `$t = ${(res.t_end_yr * frac).toFixed(2)}\\ \\text{yr}$`,
};
