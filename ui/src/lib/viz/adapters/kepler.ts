import { runModel } from "../../models";
import type { KeplerResult } from "../../models/types";
import { revealSeries } from "../chart";
import { sciLabel } from "../sci";
import { dot, indexAt, polyline, type ViewAdapter } from "../stage";

const MU_SUN = 4 * Math.PI * Math.PI;

/** Speed (AU/yr, central difference of the sampled orbit) and central-force acceleration magnitude (AU/yr^2). */
function orbitKinematics(res: KeplerResult, power: number, muP: number): { speed: number[]; accel: number[] } {
  const n = res.t.length;
  const speed = new Array<number>(n);
  const accel = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    let vx: number;
    let vy: number;
    if (i === 0) {
      const dt = Math.max(1e-9, res.t[1] - res.t[0]);
      vx = (res.x[1] - res.x[0]) / dt;
      vy = (res.y[1] - res.y[0]) / dt;
    } else if (i === n - 1) {
      const dt = Math.max(1e-9, res.t[n - 1] - res.t[n - 2]);
      vx = (res.x[n - 1] - res.x[n - 2]) / dt;
      vy = (res.y[n - 1] - res.y[n - 2]) / dt;
    } else {
      const dt = Math.max(1e-9, res.t[i + 1] - res.t[i - 1]);
      vx = (res.x[i + 1] - res.x[i - 1]) / dt;
      vy = (res.y[i + 1] - res.y[i - 1]) / dt;
    }
    speed[i] = Math.hypot(vx, vy);
    accel[i] = muP / Math.pow(Math.max(1e-9, res.r[i]), power);
  }
  return { speed, accel };
}

let sweepPercent = 10;
let forcePower = 2.0;
let forceMu = MU_SUN;
let shadeCanvas: HTMLCanvasElement | null = null;

function getShadeLayer(W: number, H: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === "undefined") return null;
  const w = Math.max(1, Math.round(W)), h = Math.max(1, Math.round(H));
  if (!shadeCanvas) shadeCanvas = document.createElement("canvas");
  if (shadeCanvas.width !== w || shadeCanvas.height !== h) { shadeCanvas.width = w; shadeCanvas.height = h; }
  const sc = shadeCanvas.getContext("2d");
  return sc ? { canvas: shadeCanvas, ctx: sc } : null;
}

export const keplerAdapter: ViewAdapter<KeplerResult> = {
  duration: 4.5,
  run: (p) => {
    sweepPercent = p.sweep_percent ?? 10;
    forcePower = p.power ?? 2.0;
    forceMu = MU_SUN * Math.pow(p.a_au ?? 1.0, 2.0 - forcePower);
    return runModel("kepler", { a_au: p.a_au, e: p.e, power: p.power, steps_per_orbit: p.steps_per_orbit, integrator: p.integrator ?? 0 });
  },
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const R = Math.max(...res.x.map(Math.abs), ...res.y.map(Math.abs), 0.5) * 1.12;
    const size = Math.min(W * 0.88, H * 0.88);
    const cx = W * 0.47;
    const cy = H * 0.58;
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
    const layer = getShadeLayer(W, H);
    if (layer) {
      const lc = layer.ctx;
      lc.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
      for (let bin = 0; bin < Math.ceil(totalIdx / binLen); bin++) {
        const a0 = Math.floor(bin * binLen), a1 = Math.min(totalIdx, idx, Math.ceil((bin + 1) * binLen));
        if (a1 <= a0) continue;
        const poly: Array<[number, number]> = [[px(0), py(0)]];
        for (let i = a0; i <= a1; i++) poly.push([px(res.x[i]), py(res.y[i])]);
        if (a1 === a0 + 0) continue;
        lc.save(); lc.beginPath(); lc.moveTo(poly[0][0], poly[0][1]); for (let i = 1; i < poly.length; i++) lc.lineTo(poly[i][0], poly[i][1]); lc.closePath(); lc.fillStyle = bin % 2 === 0 ? T.speed : T.energy; lc.globalAlpha = 1; lc.globalCompositeOperation = "source-over"; lc.fill(); lc.restore();
      }
      ctx.save(); ctx.globalAlpha = 0.17; ctx.drawImage(layer.canvas, 0, 0, W, H); ctx.restore();
    }
    const part: Array<[number, number]> = [];
    for (let i = 0; i <= idx; i += stride) part.push([px(res.x[i]), py(res.y[i])]);
    part.push([px(res.x[idx]), py(res.y[idx])]);
    polyline(ctx, part, T.speed, 2.4);
    dot(ctx, px(0), py(0), 8, "#f59e0b", "#fde68a");
    dot(ctx, px(res.x[idx]), py(res.y[idx]), 6.5, T.external, T.paper);
    // Draw the radius vector at the current time; the equal-area law prose
    // and numeric readouts are overlaid inside the square canvas.
    ctx.save(); ctx.strokeStyle = T.external; ctx.globalAlpha = .65; ctx.lineWidth = 1.3; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(px(0), py(0)); ctx.lineTo(px(res.x[idx]), py(res.y[idx])); ctx.stroke(); ctx.restore();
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
    const upto = Math.min(res.t.length, Math.max(2, idx + 1));
    const energyRel = res.energy_rel.map((v) => Math.max(v, 1e-16));
    const { speed, accel } = orbitKinematics(res, forcePower, forceMu);
    return [
      {
        title: "加速度 - 时间",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: res.t, y: accel, color: T.energy ?? T.external, width: 1.8 }], upto),
        opts: { xLabel: "t\\,/\\,\\text{yr}", yLabel: "a\\,/\\,(\\text{AU/yr}^2)", legend: false, markerX: res.t[idx], pad: { l: 78 } },
      },
      {
        title: "速度 - 时间",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: res.t, y: speed, color: T.speed, width: 1.8 }], upto),
        opts: { xLabel: "t\\,/\\,\\text{yr}", yLabel: "v\\,/\\,\\text{AU/yr}", legend: false, markerX: res.t[idx], pad: { l: 78 } },
      },
      {
        title: "轨道半径 $r(t)$",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: res.t, y: res.r, color: T.speed, width: 1.8 }], upto),
        opts: { xLabel: "t\\,/\\,\\text{yr}", yLabel: "r\\,/\\,\\text{AU}", legend: false, markerX: res.t[idx], pad: { l: 78 } },
      },
      {
        title: "能量相对漂移 $|\\Delta E/E_0|$",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: res.t, y: energyRel, color: T.error, width: 1.4 }], upto),
        opts: {
          xLabel: "t\\,/\\,\\text{yr}",
          yLabel: "|\\Delta E/E_0|",
          logY: true,
          legend: false,
          markerX: res.t[idx],
          yMin: 1e-12,
          yMax: 1e-5,
          yTicks: [1e-11, 1e-9, 1e-7],
          yFormat: (v: number) => `10^{${Math.round(Math.log10(v))}}`,
          pad: { l: 118 },
        },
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
  cursorLabel: (res, frac) => `$t = ${res.t[Math.min(res.t.length - 1, Math.round(frac * (res.t.length - 1)))].toFixed(2)}\\ \\text{yr}$`,
};
