import { runModel } from "../../models";
import type { DoublePendulumResult } from "../../models/types";
import { revealSeries } from "../chart";
import { sciLabel } from "../sci";
import { drawStageMath } from "../mathText";
import { drawPhaseInset, symIntegerAxis } from "../stageInset";
import { dot, indexAt, polyline, type ViewAdapter } from "../stage";

export const doublePendulumAdapter: ViewAdapter<DoublePendulumResult> = {
    duration: 6.0,
  defaultMode: "chaos",
  swatches: [
    { label: "主轨道", color: "var(--color-muted)" },
    { label: "微扰 $\\delta\\theta_1=10^{-5}\\,\\text{rad}$", color: "#9467bd", dash: true },
  ],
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
      const leftW = W * 0.64;
      // Both pendulums stay in the left animation zone; the right strip holds
      // a live phase portrait that grows with the cursor.
      const scale = Math.min(leftW * 0.42, H * 0.76) / Math.max(0.1, res.l1 + res.l2);
      const ox = leftW * 0.5;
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
      drawPhaseInset(ctx, W, H, {
        widthFrac: 0.36,
        title: "相轨迹 $(\\theta_1,\\omega_1)$",
        xLabel: "\\theta_1°",
        yLabel: "\\omega_1\\,/\\,(\\text{rad/s})",
        xValues: res.theta1.map((v) => (v * 180) / Math.PI),
        yValues: res.omega1,
        idx: i,
        T,
        color: T.speed,
      });
    },
    charts: (res, state, T) => {
      const idx = indexAt(res.t.length, state.frac);
      const upto = Math.min(res.t.length, Math.max(2, idx + 1));
      const theta1 = res.theta1.map((v) => (v * 180) / Math.PI);
      const theta2 = res.theta2.map((v) => (v * 180) / Math.PI);
      const maxAngle = Math.max(1, ...theta1.map(Math.abs), ...theta2.map(Math.abs));
      // Angle limits always snap to whole hundreds of degrees.
      const angleBound = Math.max(100, Math.ceil(maxAngle / 100) * 100);
      const angleSeries = [
        { x: res.t, y: theta1, color: T.speed, width: 1.4, label: "$\\theta_1$" },
        { x: res.t, y: theta2, color: T.external, width: 1.4, label: "$\\theta_2$" },
      ];
      const omegaSeries = [
        { x: res.t, y: res.omega1, color: T.speed, width: 1.4, label: "$\\omega_1$" },
        { x: res.t, y: res.omega2, color: T.external, width: 1.4, label: "$\\omega_2$" },
      ];
      const angleOpts = {
        xLabel: "t\\,/\\,\\text{s}",
        yLabel: "\\text{角度}°",
        legend: true,
        markerX: res.t[idx],
        yMin: -angleBound,
        yMax: angleBound,
        yStep: 100,
        pad: { l: 78 },
      };
      const omegaAxis = symIntegerAxis(Math.max(0.1, ...res.omega1.map(Math.abs), ...res.omega2.map(Math.abs)));
      const omegaChart = {
        title: "角速度 - 时间",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries(omegaSeries, upto),
        opts: {
          xLabel: "t\\,/\\,\\text{s}",
          yLabel: "\\omega\\,/\\,(\\text{rad/s})",
          legend: true,
          markerX: res.t[idx],
          yMin: omegaAxis.min,
          yMax: omegaAxis.max,
          yStep: omegaAxis.step,
          pad: { l: 78 },
        },
      };
      if (state.mode === "conservation") {
        return [
          omegaChart,
          {
            title: "摆角 - 时间",
            hint: "显示至当前时刻的演化曲线",
            series: revealSeries(angleSeries, upto),
            opts: angleOpts,
          },
        ];
      }
      const lamIdx = indexAt(res.lambda_t.length, state.frac);
      const lamUpto = Math.min(res.lambda_t.length, Math.max(2, lamIdx + 1));
      return [
        omegaChart,
        {
          title: "摆角 - 时间",
          hint: "显示至当前时刻的演化曲线",
          series: revealSeries(angleSeries, upto),
          opts: angleOpts,
        },
        {
          title: "运行李雅普诺夫指数 $\\lambda(t)$",
          hint: "显示至当前时刻的演化曲线",
          series: revealSeries([{ x: res.lambda_t, y: res.lambda_series, color: T.error, width: 1.8 }], lamUpto),
          opts: {
            xLabel: "t\\,/\\,\\text{s}",
            yLabel: "\\lambda\\,/\\,\\text{s}^{-1}",
            legend: false,
            markerX: res.lambda_t[lamIdx] ?? res.t[idx],
            pad: { l: 78 },
          },
        },
      ];
    },
    readouts: (res, state) => {
      const i = indexAt(res.t.length, state.frac);
      return [
        { label: "$\\lambda$", value: res.lambda.toFixed(3), unit: "$\\text{s}^{-1}$", accent: true },
        { label: "$\\theta_1$", value: ((res.theta1[i] * 180) / Math.PI).toFixed(1), unit: "°" },
        { label: "$\\theta_2$", value: ((res.theta2[i] * 180) / Math.PI).toFixed(1), unit: "°" },
        { label: "$\\omega_1$", value: res.omega1[i].toFixed(2), unit: "rad/s" },
        { label: "能量漂移", value: sciLabel(res.energy_rel_max), unit: "" },
        { label: "采样帧", value: String(res.t.length), unit: "帧" },
      ];
    },
    cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(2)}\\ \\text{s}$`,
  };
