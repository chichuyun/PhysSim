import { runModel } from "../../models";
import type { RocketResult } from "../../models/types";
import { bounds, indexAt, sampleAt, type ChartSpec, type ViewAdapter } from "../stage";
import type { VizTheme } from "../theme";

function niceKmStep(apogeeM: number): number {
  const km = Math.max(1, apogeeM / 1000);
  const steps = [5, 10, 20, 25, 50, 100, 150, 200, 250, 500, 1000];
  let best = steps[0];
  let bestErr = Infinity;
  for (const s of steps) {
    const err = Math.abs(km / s - 5);
    if (err < bestErr - 1e-9) {
      best = s;
      bestErr = err;
    }
  }
  return best;
}

/**
 * Time histories keep the complete run as a thick translucent background
 * curve and grow a thin solid line of the same colour with the animation
 * cursor. Axis limits are taken from the complete run so they do not jump.
 * Order: acceleration, velocity, altitude.
 */
export function rocketCharts(res: RocketResult, frac: number, T: VizTheme): [ChartSpec, ChartSpec, ChartSpec] {
  const n = res.t.length;
  const idx = indexAt(n, frac);
  const upto = Math.min(n, Math.max(2, idx + 1));
  const xs = res.t.slice(0, upto);
  const now = res.t[idx] ?? 0;
  const xMax = res.t[n - 1] ?? 0;
  const hKm = res.h.map((h) => h / 1000);
  const [aLo, aHi] = bounds(res.a, 0.08);
  const [vLo, vHi] = bounds(res.v, 0.08);
  const [hLo, hHi] = bounds(hKm, 0.08);
  const accelColor = T.energy ?? T.external;
  return [
    {
      title: "加速度 - 时间",
      hint: "显示至当前时刻的演化曲线",
      series: [
        { x: res.t, y: res.a, color: accelColor, width: 4, alpha: 0.2 },
        { x: xs, y: res.a.slice(0, upto), color: accelColor, width: 1.8 },
      ],
      opts: {
        xLabel: "t\\,/\\,\\text{s}",
        yLabel: "a\\,/\\,(\\text{m/s}^2)",
        legend: false,
        xMin: 0,
        xMax,
        yMin: aLo,
        yMax: aHi,
        markerX: now,
        pad: { l: 78 },
      },
    },
    {
      title: "速度 - 时间",
      hint: "显示至当前时刻的演化曲线",
      series: [
        { x: res.t, y: res.v, color: T.speed, width: 4, alpha: 0.2 },
        { x: xs, y: res.v.slice(0, upto), color: T.speed, width: 1.8 },
      ],
      opts: {
        xLabel: "t\\,/\\,\\text{s}",
        yLabel: "v\\,/\\,(\\text{m/s})",
        legend: false,
        xMin: 0,
        xMax,
        yMin: vLo,
        yMax: vHi,
        markerX: now,
        pad: { l: 78 },
      },
    },
    {
      title: "高度 - 时间",
      hint: "显示至当前时刻的演化曲线",
      series: [
        { x: res.t, y: hKm, color: T.external, width: 4, alpha: 0.2 },
        { x: xs, y: hKm.slice(0, upto), color: T.external, width: 1.8 },
      ],
      opts: {
        xLabel: "t\\,/\\,\\text{s}",
        yLabel: "h\\,/\\,\\text{km}",
        legend: false,
        xMin: 0,
        xMax,
        yMin: hLo,
        yMax: hHi,
        markerX: now,
        pad: { l: 78 },
      },
    },
  ];
}

export const rocketAdapter: ViewAdapter<RocketResult> = {
  duration: 3.6,
  run: (p) => runModel("rocket", { m_dry: p.m_dry, m_fuel: p.m_fuel, exhaust_speed: p.exhaust_speed, mass_flow: p.mass_flow }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const frac = state.frac;
    const t = res.t[res.t.length - 1] * frac;
    const v = sampleAt(res.v, frac);
    const h = sampleAt(res.h, frac);
    const m = sampleAt(res.m, frac);
    const a = sampleAt(res.a, frac);
    // sky gradient
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "rgba(191,219,254,0.55)");
    g.addColorStop(0.7, "rgba(248,250,252,0.9)");
    g.addColorStop(1, T.paper);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // ground
    const groundY = H - 36;
    ctx.fillStyle = "rgba(100,116,139,0.25)";
    ctx.fillRect(0, groundY, W, H - groundY);
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(W, groundY);
    ctx.stroke();
    // altitude scale ticks
    const apogee = Math.max(res.apogee, 1);
    const flightY = (hh: number) => groundY - 18 - (hh / apogee) * (H - 92);
    ctx.fillStyle = T.muted;
    ctx.font = `13px ${T.fontLatin}, ${T.fontSong}`;
    ctx.textAlign = "right";
    const kmStep = niceKmStep(apogee);
    const maxTickKm = Math.floor(apogee / 1000 + 1e-9);
    for (let km = 0; km <= maxTickKm; km += kmStep) {
      const py = flightY(km * 1000);
      ctx.strokeStyle = T.grid;
      ctx.beginPath();
      ctx.moveTo(74, py);
      ctx.lineTo(W - 120, py);
      ctx.stroke();
      ctx.fillText(`${km} km`, 66, py);
    }
    ctx.textAlign = "left";
    // trajectory path
    const px = (tt: number) => W * 0.54;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < res.t.length; i++) {
      if (res.t[i] > t) break;
      pts.push([px(res.t[i]), flightY(res.h[i])]);
    }
    if (pts.length > 1) {
      ctx.save();
      ctx.strokeStyle = T.speed;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.stroke();
      ctx.restore();
    }
    const rx = W * 0.42;
    const ry = flightY(h);
    // exhaust flame while burning
    const burning = t <= res.t_burn;
    if (burning) {
      ctx.save();
      const flame = 18 + 14 * Math.abs(Math.sin(t * 22));
      ctx.fillStyle = "rgba(249,115,22,0.85)";
      ctx.beginPath();
      ctx.moveTo(rx - 8, ry + 17);
      ctx.lineTo(rx, ry + 17 + flame);
      ctx.lineTo(rx + 8, ry + 17);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(250,204,21,0.9)";
      ctx.beginPath();
      ctx.moveTo(rx - 4, ry + 17);
      ctx.lineTo(rx, ry + 17 + flame * 0.55);
      ctx.lineTo(rx + 4, ry + 17);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // rocket body
    ctx.save();
    ctx.translate(rx, ry);
    ctx.fillStyle = T.surface;
    ctx.strokeStyle = T.ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(8, -8);
    ctx.lineTo(8, 14);
    ctx.lineTo(-8, 14);
    ctx.lineTo(-8, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = T.error;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(8, -8);
    ctx.lineTo(-8, -8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = T.speed;
    ctx.fill();
    ctx.fillStyle = T.ink;
    ctx.fillRect(-11, 8, 5, 10);
    ctx.fillRect(6, 8, 5, 10);
    ctx.restore();
  },
  charts: (res, state, T) => rocketCharts(res, state.frac, T),
  readouts: (res, state) => {
    const frac = state.frac;
    const v = sampleAt(res.v, frac);
    const h = sampleAt(res.h, frac);
    const m = sampleAt(res.m, frac);
    const a = sampleAt(res.a, frac);
    return [
      { label: "$v$", value: v.toFixed(0), unit: "m/s" },
      { label: "$h$", value: (h / 1000).toFixed(1), unit: "km" },
      { label: "$m$", value: m.toFixed(0), unit: "kg" },
      { label: "$a$", value: a.toFixed(1), unit: "$\\text{m/s}^{2}$" },
      { label: "理想 $\\Delta v$", value: res.delta_v_ideal.toFixed(0), unit: "m/s", accent: true },
      { label: "重力损失", value: res.gravity_loss.toFixed(0), unit: "m/s" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t[res.t.length - 1] * frac).toFixed(1)}\\ \\text{s}$`,
};
