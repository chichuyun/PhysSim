import { runModel } from "../../models";
import type { DoublePendulumResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { dot, indexAt, polyline, type ViewAdapter } from "../stage";

export const doublePendulumAdapter: ViewAdapter<DoublePendulumResult> = {
    duration: 6.0,
    defaultMode: "chaos",
    modes: [
      { id: "chaos", label: "混沌 / $\\lambda(t)$" },
      { id: "conservation", label: "相图 / 守恒" },
    ],
    run: async (p) => {
      const base = await runModel("double_pendulum", {
        m1: p.m1,
        m2: p.m2,
        l1: p.l1,
        l2: p.l2,
        theta1_deg: p.theta1_deg,
        theta2_deg: p.theta2_deg,
        t_end: p.t_end,
      });
      // The Lyapunov exponent uses a 1e-8 rad pair internally, but that pair is
      // renormalised every 0.25 s. For the animation we need a true neighbouring
      // trajectory; integrate a second copy with a deliberately tiny visual
      // perturbation (1e-5 rad) so divergence is visible inside the 12 s run.
      const deltaRad = 1e-5;
      const deltaDeg = (deltaRad * 180) / Math.PI;
      const direction = p.theta1_deg + deltaDeg <= 179 ? 1 : -1;
      const twin = await runModel("double_pendulum", {
        m1: p.m1,
        m2: p.m2,
        l1: p.l1,
        l2: p.l2,
        theta1_deg: p.theta1_deg + direction * deltaDeg,
        theta2_deg: p.theta2_deg,
        t_end: p.t_end,
      });
      return { ...base, twin_theta1: twin.theta1, twin_theta2: twin.theta2, twin_delta_rad: deltaRad };
    },
    draw(ctx, W, H, res, state, T) {
      ctx.fillStyle = T.paper;
      ctx.fillRect(0, 0, W, H);
      const i = indexAt(res.t.length, state.frac);
      // Use most of the stage height: total reach (l1 + l2) spans ~78% of H.
      const scale = Math.min(W * 0.36, H * 0.78) / Math.max(0.1, res.l1 + res.l2);
      const ox = W * 0.5;
      const oy = H * 0.12;
      const th1 = res.theta1[i];
      const th2 = res.theta2[i];
      const x1 = ox + res.l1 * Math.sin(th1) * scale;
      const y1 = oy + res.l1 * Math.cos(th1) * scale;
      const x2 = x1 + res.l2 * Math.sin(th2) * scale;
      const y2 = y1 + res.l2 * Math.cos(th2) * scale;
      // trace of the lower bob (recent 90 frames)
      const trail: Array<[number, number]> = [];
      const start = Math.max(0, i - 110);
      for (let k = start; k <= i; k++) {
        const a1 = res.theta1[k];
        const a2 = res.theta2[k];
        const qx = ox + res.l1 * Math.sin(a1) * scale + res.l2 * Math.sin(a2) * scale;
        const qy = oy + res.l1 * Math.cos(a1) * scale + res.l2 * Math.cos(a2) * scale;
        trail.push([qx, qy]);
      }
      polyline(ctx, trail, T.speed, 1.4, { alpha: 0.35 });
      // ceiling
      ctx.save();
      ctx.strokeStyle = T.border;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ox - 40, oy);
      ctx.lineTo(ox + 40, oy);
      ctx.stroke();
      ctx.restore();
      // true neighbouring trajectory: same model, initial angle +1e-5 rad
      const t1a = res.twin_theta1?.[i];
      const t2a = res.twin_theta2?.[i];
      if (t1a !== undefined && t2a !== undefined) {
        const tx1 = ox + res.l1 * Math.sin(t1a) * scale;
        const ty1 = oy + res.l1 * Math.cos(t1a) * scale;
        const tx2 = tx1 + res.l2 * Math.sin(t2a) * scale;
        const ty2 = ty1 + res.l2 * Math.cos(t2a) * scale;
        const twinTrail: Array<[number, number]> = [];
        for (let k = start; k <= i; k++) {
          const b1 = res.twin_theta1?.[k];
          const b2 = res.twin_theta2?.[k];
          if (b1 === undefined || b2 === undefined) continue;
          twinTrail.push([ox + res.l1 * Math.sin(b1) * scale + res.l2 * Math.sin(b2) * scale, oy + res.l1 * Math.cos(b1) * scale + res.l2 * Math.cos(b2) * scale]);
        }
        polyline(ctx, twinTrail, "#9467bd", 1.2, { dash: [4, 4], alpha: 0.45 });
        polyline(ctx, [[ox, oy], [tx1, ty1]], "#9467bd", 2.2, { dash: [4, 4], alpha: 0.9 });
        polyline(ctx, [[tx1, ty1], [tx2, ty2]], "#9467bd", 2.2, { dash: [4, 4], alpha: 0.9 });
        dot(ctx, tx1, ty1, 8.5, "#9467bd", T.paper);
        dot(ctx, tx2, ty2, 10, "#9467bd", T.paper);
      }
      // primary rods and bobs
      polyline(ctx, [[ox, oy], [x1, y1]], T.muted, 3.0);
      polyline(ctx, [[x1, y1], [x2, y2]], T.muted, 3.0);
      dot(ctx, ox, oy, 6, T.ink);
      dot(ctx, x1, y1, 11, T.speed, T.paper);
      dot(ctx, x2, y2, 13, T.external, T.paper);
      // Compact in-canvas key, placed under the pivot side so it does not
      // collide with the swing region at the dominant amplitudes.
      drawMath(ctx, "\\text{实线: 主轨道}", 14, 24, { size: 14, color: T.body });
      drawMath(ctx, "\\text{虚线: 微扰 }\\delta\\theta_1=10^{-5}\\,\\mathrm{rad}", 14, 46, { size: 14, color: "#9467bd" });
    },
    charts: (res, state, T) => {
      const idx = indexAt(res.t.length, state.frac);
      if (state.mode === "conservation") {
        return [
          {
            title: "相平面 $(\\theta_1,\\ \\omega_1)$",
            series: [
              {
                x: res.theta1.map((v) => (v * 180) / Math.PI),
                y: res.omega1,
                color: T.speed,
                width: 0.35,
                alpha: 0.55,
                points: true,
              },
            ],
            opts: { xLabel: "\\theta_1\\,/\\,(^\\circ)", yLabel: "\\omega_1\\,/\\,(\\mathrm{rad/s})", legend: false },
          },
          {
            title: "摆角 — 时间",
            series: [
              { x: res.t, y: res.theta1.map((v) => (v * 180) / Math.PI), color: T.speed, width: 1.4, label: "\\theta_1" },
              { x: res.t, y: res.theta2.map((v) => (v * 180) / Math.PI), color: T.external, width: 1.4, label: "\\theta_2" },
            ],
            opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "\\text{角度}\\,/\\,(^\\circ)", legend: true, markerX: res.t[idx] },
          },
        ];
      }
      return [
        {
          title: "摆角 — 时间",
          series: [
            { x: res.t, y: res.theta1.map((v) => (v * 180) / Math.PI), color: T.speed, width: 1.4, label: "\\theta_1" },
            { x: res.t, y: res.theta2.map((v) => (v * 180) / Math.PI), color: T.external, width: 1.4, label: "\\theta_2" },
          ],
          opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "\\text{角度}\\,/\\,(^\\circ)", legend: true, markerX: res.t[idx] },
        },
        {
          title: "运行李雅普诺夫指数 $\\lambda(t)$",
          series: [{ x: res.lambda_t, y: res.lambda_series, color: T.error, width: 1.8 }],
          opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "\\lambda\\,/\\,\\mathrm{s^{-1}}", legend: false, markerX: res.t[idx] },
        },
      ];
    },
    readouts: (res, state) => {
      const i = indexAt(res.t.length, state.frac);
      return [
        { label: "$\\lambda$", value: res.lambda.toFixed(3), unit: "$\\mathrm{s^{-1}}$", accent: true },
        { label: "$\\theta_1$", value: ((res.theta1[i] * 180) / Math.PI).toFixed(1), unit: "°" },
        { label: "$\\theta_2$", value: ((res.theta2[i] * 180) / Math.PI).toFixed(1), unit: "°" },
        { label: "$\\omega_1$", value: res.omega1[i].toFixed(2), unit: "rad/s" },
        { label: "能量漂移", value: sciLabel(res.energy_rel_max), unit: "" },
        { label: "采样帧", value: String(res.t.length), unit: "帧" },
      ];
    },
    cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(2)}\\ \\mathrm{s}$`,
  };
