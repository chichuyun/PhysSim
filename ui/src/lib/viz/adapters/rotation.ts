import { runModel } from "../../models";
import type { RotationResult } from "../../models/types";
import { revealSeries } from "../chart";
import { arrow, axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

export const rotationAdapter: ViewAdapter<RotationResult> = {
  duration: 5.5,
  run: (p) => runModel("rotation", { inertia: p.inertia, m_drive: p.m_drive, m_fric: p.m_fric, t_drive: p.t_drive, drag_b: p.drag_b }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const cx = W * 0.34;
    const cy = H * 0.52;
    const R = Math.min(W * 0.26, H * 0.36);
    const frac = state.frac;
    const theta = res.theta[indexAt(res.theta.length, frac)];
    const omega = res.omega[indexAt(res.omega.length, frac)];
    const t = res.t[indexAt(res.t.length, frac)];
    // shaft and flywheel disk
    ctx.save();
    ctx.fillStyle = "rgba(148,163,184,0.12)";
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // spokes rotating with theta (CW positive in screen coords)
    ctx.translate(cx, cy);
    ctx.rotate(-theta);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.strokeStyle = "rgba(100,116,139,0.55)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(R * 0.92 * Math.cos(a), R * 0.92 * Math.sin(a));
      ctx.stroke();
    }
    ctx.fillStyle = T.speed;
    ctx.beginPath();
    ctx.arc(R * 0.72, 0, Math.max(6, R * 0.13), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    dot(ctx, cx, cy, Math.max(6, R * 0.1), T.ink);
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 2;
    ctx.stroke();
    // torque arrow (driving torque while t < t_drive)
    const drawTorqueArrow = (start: number, end: number, color: string) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.18, start, end);
      ctx.stroke();
      const ex = cx + R * 1.18 * Math.cos(end);
      const ey = cy + R * 1.18 * Math.sin(end);
      const tx = -Math.sin(end);
      const ty = Math.cos(end);
      arrow(ctx, ex - tx * 16, ey - ty * 16, ex, ey, color, 4.4);
      ctx.restore();
    };
    if (t <= res.t_drive) drawTorqueArrow(-1.2, 0.2, T.external);
    else drawTorqueArrow(Math.PI - 0.9, Math.PI + 0.5, T.error);
  },
  charts: (res, state, T) => {
    const t = res.t;
    const idx = indexAt(t.length, state.frac);
    const upto = Math.min(t.length, Math.max(2, idx + 1));
    return [
      {
        title: "角加速度 - 时间",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: t, y: res.alpha, color: T.energy ?? T.external, width: 1.8 }], upto),
        opts: { xLabel: "t\\,/\\,\\text{s}", yLabel: "\\alpha\\,/\\,(\\text{rad/s}^2)", legend: false, markerX: t[idx], pad: { l: 78 } },
      },
      {
        title: "角速度 - 时间",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: t, y: res.omega, color: T.speed, width: 1.8 }], upto),
        opts: { xLabel: "t\\,/\\,\\text{s}", yLabel: "\\omega\\,/\\,(\\text{rad/s})", legend: false, markerX: t[idx], pad: { l: 78 } },
      },
      {
        title: "转动动能 - 时间",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: t, y: res.ek, color: T.external, width: 1.8 }], upto),
        opts: { xLabel: "t\\,/\\,\\text{s}", yLabel: "E_k\\,/\\,\\text{J}", legend: false, markerX: t[idx], pad: { l: 78 } },
      },
    ];
  },
  readouts: (res, state) => {
    const i = indexAt(res.t.length, state.frac);
    return [
      { label: "$\\omega$", value: res.omega[i].toFixed(2), unit: "rad/s" },
      { label: "$\\theta$", value: res.theta[i].toFixed(1), unit: "rad" },
      { label: "$\\alpha$", value: res.alpha[i].toFixed(2), unit: "$\\text{rad/s}^{2}$" },
      { label: "$E_k$", value: res.ek[i].toFixed(3), unit: "J" },
      { label: "$\\omega_{\\max}$", value: res.omega_max.toFixed(1), unit: "rad/s", accent: true },
      { label: "停转时刻", value: res.t_stop.toFixed(2), unit: "s" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t[res.t.length - 1] * frac).toFixed(2)}\\ \\text{s}$`,
};
