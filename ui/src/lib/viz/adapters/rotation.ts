import { runModel } from "../../models";
import type { RotationResult } from "../../models/types";
import { drawMath } from "../mathText";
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
    const driving = t <= res.t_drive;
    if (driving) {
      ctx.save();
      ctx.strokeStyle = T.external;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.18, -1.2, 0.2);
      ctx.stroke();
      const ae = 0.2;
      const ax = cx + R * 1.18 * Math.cos(ae);
      const ay = cy + R * 1.18 * Math.sin(ae);
      arrow(ctx, ax - 2, ay - 0.5, ax + 9, ay + 5, T.external, 2.4);
      ctx.restore();
    } else {
      ctx.save();
      ctx.strokeStyle = T.error;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.18, Math.PI - 0.9, Math.PI + 0.5);
      ctx.stroke();
      ctx.restore();
    }
    // omega indicator and numeric text
    const tx = W * 0.63;
    drawMath(ctx, `t = ${t.toFixed(2)}\\,\\mathrm{s}`, tx, H * 0.30, { size: 15, color: T.body });
    drawMath(ctx, `\\omega = ${omega.toFixed(2)}\\,\\mathrm{rad/s}`, tx, H * 0.30 + 22, { size: 15, color: T.body });
    drawMath(ctx, `\\theta = ${theta.toFixed(1)}\\,\\mathrm{rad}`, tx, H * 0.30 + 44, { size: 15, color: T.body });
    drawMath(
      ctx,
      driving
        ? "\\text{驱动力矩 }M_{\\mathrm{drive}}\\text{ 作用中}"
        : t > res.t_stop - 1e-6
          ? "\\text{已停转}"
          : "\\text{制动阶段:摩擦 + 粘滞阻尼}",
      tx,
      H * 0.30 + 68,
      { size: 15, color: T.body },
    );
    // small gauge bar of omega
    const bw = W * 0.28;
    const bx = tx;
    const by = H * 0.30 + 82;
    ctx.fillStyle = "rgba(148,163,184,0.25)";
    ctx.fillRect(bx, by, bw, 8);
    const fracOmega = Math.max(0, Math.min(1, omega / Math.max(1e-6, res.omega_max)));
    ctx.fillStyle = T.speed;
    ctx.fillRect(bx, by, bw * fracOmega, 8);
  },
  charts: (res, state, T) => {
    const t = res.t;
    const idx = indexAt(t.length, state.frac);
    return [
      {
        title: "角速度 — 时间",
        series: [{ x: t, y: res.omega, color: T.speed, width: 1.8 }],
        opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "\\omega\\,/\\,(\\mathrm{rad/s})", legend: false, markerX: t[idx] },
      },
      {
        title: "转动动能 — 时间",
        series: [{ x: t, y: res.ek, color: T.external, width: 1.8 }],
        opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "E_k\\,/\\,\\mathrm{J}", legend: false, markerX: t[idx] },
      },
    ];
  },
  readouts: (res, state) => {
    const i = indexAt(res.t.length, state.frac);
    return [
      { label: "$\\omega$", value: res.omega[i].toFixed(2), unit: "rad/s" },
      { label: "$\\theta$", value: res.theta[i].toFixed(1), unit: "rad" },
      { label: "$\\alpha$", value: res.alpha[i].toFixed(2), unit: "$\\mathrm{rad/s^2}$" },
      { label: "$E_k$", value: res.ek[i].toFixed(3), unit: "J" },
      { label: "$\\omega_{\\max}$", value: res.omega_max.toFixed(1), unit: "rad/s", accent: true },
      { label: "停转时刻", value: res.t_stop.toFixed(2), unit: "s" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t[res.t.length - 1] * frac).toFixed(2)}\\ \\mathrm{s}$`,
};
