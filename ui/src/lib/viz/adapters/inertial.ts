import { runModel } from "../../models";
import type { InertialResult } from "../../models/types";
import { revealSeries } from "../chart";
import { drawStageMath } from "../mathText";
import { arrow, axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

export const inertialAdapter: ViewAdapter<InertialResult> = {
  duration: 10.0,
  defaultMode: "cart",
  modes: [
    { id: "cart", label: "加速车厢" },
    { id: "turntable", label: "旋转转盘" },
  ],
  swatches: (mode) =>
    mode === "turntable"
      ? [
          { label: "转盘系轨迹", color: "var(--color-speed)" },
          { label: "惯性系直线", color: "var(--color-muted)", dash: true },
        ]
      : [],
  run: (p) => runModel("inertial", { a_cart: p.a_cart, omega: p.omega, v0: p.v0 }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    if (state.mode !== "turntable") {
      const i = indexAt(res.cart_theta.length, state.frac);
      const th = res.cart_theta[i];
      const xEnd = Math.max(1e-6, res.cart_x[res.cart_x.length - 1]);
      // Centre the cart vertically; the pendulum still hangs clear below it.
      const groundY = H * 0.5 + 32;
      const xMin = 0;
      const xMax = xEnd * 1.08;
      const cw = 96;
      // Leave room on the right for the a arrow, v/x readouts and legend.
      const trackLeft = 40;
      const cartRight = W - 520;
      const px = (x: number) => trackLeft + ((x - xMin) / (xMax - xMin)) * (cartRight - trackLeft);
      const cartX = res.cart_x[i];
      const cx = Math.min(cartRight, px(cartX));
      // ground and moving stripe marks
      ctx.save();
      ctx.strokeStyle = T.border;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(30, groundY);
      ctx.lineTo(W - 30, groundY);
      ctx.stroke();
      ctx.strokeStyle = "rgba(148,163,184,0.5)";
      ctx.lineWidth = 2;
      for (let k = 0; k < 16; k++) {
        const mx = 34 + ((k * 90 - cartX * 55) % (W - 70) + (W - 70)) % (W - 70);
        ctx.beginPath();
        ctx.moveTo(mx, groundY + 8);
        ctx.lineTo(mx - 10, groundY + 18);
        ctx.stroke();
      }
      ctx.restore();
      // cart
      ctx.save();
      ctx.fillStyle = "rgba(31,119,180,0.14)";
      ctx.strokeStyle = T.speed;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx, groundY - 52, cw, 40, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = T.ink;
      ctx.beginPath();
      ctx.arc(cx + 22, groundY - 6, 9, 0, Math.PI * 2);
      ctx.arc(cx + cw - 22, groundY - 6, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // pivot at cart top
      const pvx = cx + cw / 2;
      const pvy = groundY - 52;
      const L = Math.min(120, H * 0.34);
      const bx = pvx + L * Math.sin(th);
      const by = pvy + L * Math.cos(th);
      polyline(ctx, [[pvx, pvy], [bx, by]], T.muted, 3.2);
      dot(ctx, pvx, pvy, 5, T.ink);
      dot(ctx, bx, by, 11, T.external, T.paper);
      // equilibrium reference dashed vertical and deflected ray
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = T.muted;
      ctx.beginPath();
      ctx.moveTo(pvx, pvy);
      ctx.lineTo(pvx, pvy + L * 1.1);
      ctx.stroke();
      const eqx = pvx + L * Math.sin(res.theta_eq);
      const eqy = pvy + L * Math.cos(res.theta_eq);
      ctx.strokeStyle = T.error;
      ctx.beginPath();
      ctx.moveTo(pvx, pvy);
      ctx.lineTo(eqx, eqy);
      ctx.stroke();
      ctx.restore();
      // Angle arc between the vertical and the pendulum string, labelled θ.
      const arcR = Math.min(46, L * 0.42);
      if (Math.abs(th) > 1e-4) {
        ctx.save();
        ctx.strokeStyle = T.speed;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(pvx, pvy, arcR, Math.PI / 2, Math.PI / 2 - th, th > 0);
        ctx.stroke();
        ctx.restore();
      }
      const midAng = Math.PI / 2 - th / 2;
      let thLabelX = pvx + (arcR + 16) * Math.cos(midAng);
      let thLabelY = pvy + (arcR + 16) * Math.sin(midAng);
      if (Math.abs(th) < 0.08) {
        thLabelX = pvx + 17;
        thLabelY = pvy + arcR * 0.85;
      }
      drawStageMath(ctx, "\\theta", thLabelX, thLabelY, {
        size: 15.5,
        color: T.ink,
        align: "center",
        baseline: "middle",
      });
      // acceleration arrow on cart
      ctx.save();
      const ax0 = cx + cw + 8;
      arrow(ctx, ax0, pvy - 24, ax0 + 52, pvy - 24, T.speed, 4.4);
      drawStageMath(ctx, "\\vec a", ax0 + 26, pvy - 46, { size: 18, color: T.speed });
      // Velocity and displacement readouts to the right of the a arrow.
      const tNow = res.t[i] ?? 0;
      const vNow = res.a_cart * tNow;
      const infoY = pvy - 24;
      const infoX = ax0 + 58;
      const wv = drawStageMath(ctx, `v=${vNow.toFixed(1)}\\,\\text{m/s}`, infoX, infoY, {
        size: 14,
        color: T.ink,
        baseline: "middle",
      });
      drawStageMath(ctx, `x=${res.cart_x[i].toFixed(1)}\\,\\text{m}`, infoX + wv + 18, infoY, {
        size: 14,
        color: T.ink,
        baseline: "middle",
      });
      ctx.restore();
      return;
    }
    // turntable view
    const i = indexAt(res.rot_x.length, state.frac);
    const maxR = Math.max(res.puck_r0, ...res.rot_x.map(Math.abs), ...res.rot_y.map(Math.abs), ...res.turntable_ay.map(Math.abs)) * 1.1 + 1e-6;
    const cx = W * 0.42;
    const cy = H * 0.52;
    const s = Math.min(W * 0.34, H * 0.42) / maxR;
    const t = (i / Math.max(1, res.rot_x.length - 1)) * res.t_end;
    // turntable disc
    ctx.save();
    ctx.fillStyle = "rgba(31,119,180,0.06)";
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 2;
    // Draw the rotating platform large enough to contain the full 10 s
    // trajectory; its radius is illustrative (the free puck is not constrained
    // by the platform edge).
    const discR = maxR * 0.95 * s;
    ctx.beginPath();
    ctx.arc(cx, cy, discR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // radial lines rotating with the turntable
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + res.omega * t;
      ctx.strokeStyle = "rgba(148,163,184,0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + discR * Math.cos(a), cy - discR * Math.sin(a));
      ctx.stroke();
    }
    ctx.restore();
    const pxIn = (x: number, y: number) => [cx + x * s, cy - y * s] as [number, number];
    // inertial (absent in rotating frame view? show ghost)
    const inPts: Array<[number, number]> = [];
    const rotPts: Array<[number, number]> = [];
    for (let k = 0; k <= i; k++) {
      inPts.push(pxIn(res.turntable_ax[k], res.turntable_ay[k]));
      rotPts.push(pxIn(res.rot_x[k], res.rot_y[k]));
    }
    polyline(ctx, inPts, T.muted, 1.6, { dash: [6, 4], alpha: 0.85 });
    polyline(ctx, rotPts, T.speed, 2.4);
    dot(ctx, inPts[inPts.length - 1][0], inPts[inPts.length - 1][1], 5, T.muted);
    dot(ctx, rotPts[rotPts.length - 1][0], rotPts[rotPts.length - 1][1], 7, T.external, T.paper);
  },
  charts: (res, state, T) => {
    const idx = indexAt(res.t.length, state.frac);
    const upto = Math.min(res.t.length, Math.max(2, idx + 1));
    if (state.mode === "turntable") {
      const rotUpto = Math.min(res.rot_x.length, Math.max(2, indexAt(res.rot_x.length, state.frac) + 1));
      const rotReveal = revealSeries(
        [{ x: res.rot_x, y: res.rot_y, color: T.external, width: 1.8, label: "转盘系轨迹" }],
        rotUpto,
      );
      const vRot: number[] = [];
      const aRot: number[] = [];
      const r0 = res.puck_r0;
      const om = res.omega;
      const v0 = res.v0;
      for (const tt of res.t) {
        const sn = Math.sin(om * tt);
        const cs = Math.cos(om * tt);
        const xr = r0 * cs + v0 * tt * sn;
        const yr = -r0 * sn + v0 * tt * cs;
        const vxr = (v0 - r0 * om) * sn + v0 * tt * om * cs;
        const vyr = (v0 - r0 * om) * cs - v0 * tt * om * sn;
        vRot.push(Math.hypot(vxr, vyr));
        const axr = 2 * om * vyr + om * om * xr;
        const ayr = -2 * om * vxr + om * om * yr;
        aRot.push(Math.hypot(axr, ayr));
      }
      return [
        {
          title: "转盘系加速度 $a^\\prime(t)$",
          hint: "显示至当前时刻的演化曲线",
          series: revealSeries([{ x: res.t, y: aRot, color: "#9467bd", width: 1.7 }], upto),
          opts: {
            xLabel: "t\\,/\\,\\text{s}",
            yLabel: "a^\\prime\\,/\\,\\text{m/s}^{2}",
            xMin: 0,
            xMax: 10,
            xStep: 2,
            yMin: 0,
            yMax: 30,
            yStep: 10,
            pad: { l: 72 },
            legend: false,
            markerX: res.t[idx],
          },
        },
        {
          title: "转盘系速度 $v^\\prime(t)$",
          hint: "显示至当前时刻的演化曲线",
          series: revealSeries([{ x: res.t, y: vRot, color: T.speed, width: 1.7 }], upto),
          opts: {
            xLabel: "t\\,/\\,\\text{s}",
            yLabel: "v^\\prime\\,/\\,\\text{m/s}",
            xMin: 0,
            xMax: 10,
            xStep: 2,
            yMin: 0,
            yMax: 20,
            yStep: 5,
            pad: { l: 72 },
            legend: false,
            markerX: res.t[idx],
          },
        },
        {
          title: "转盘系轨迹 $(x^\\prime,\\ y^\\prime)$",
          hint: "显示至当前时刻的轨迹",
          series: [
            ...rotReveal,
            { x: res.turntable_ax, y: res.turntable_ay, color: T.muted, width: 1.3, dash: true, label: "惯性系直线" },
          ],
          opts: {
            xLabel: "x^\\prime\\,/\\,\\text{m}",
            yLabel: "y^\\prime\\,/\\,\\text{m}",
            xMin: -12,
            xMax: 12,
            yMin: -12,
            yMax: 12,
            xStep: 5,
            yStep: 5,
            xTicks: [-10, -5, 0, 5, 10],
            yTicks: [-10, -5, 0, 5, 10],
            pad: { l: 72 },
            legend: false,
          },
        },
      ];
    }
    const thetaDeg = res.cart_theta.map((v) => (v * 180) / Math.PI);
    const n = res.t.length;
    const dt = n > 1 ? (res.t[n - 1] - res.t[0]) / (n - 1) : 1;
    const omegaAng = new Array<number>(n).fill(0);
    const alphaAng = new Array<number>(n).fill(0);
    for (let k = 1; k < n - 1; k++) omegaAng[k] = (res.cart_theta[k + 1] - res.cart_theta[k - 1]) / (2 * dt);
    for (let k = 1; k < n - 1; k++) alphaAng[k] = (res.cart_theta[k + 1] - 2 * res.cart_theta[k] + res.cart_theta[k - 1]) / (dt * dt);
    const L = res.pend_len;
    const bobAccel = res.cart_theta.map((th, k) => {
      const w = omegaAng[k], al = alphaAng[k];
      const ax = res.a_cart + L * (-Math.sin(th) * w * w + Math.cos(th) * al);
      const ay = L * (-Math.cos(th) * w * w - Math.sin(th) * al);
      return Math.hypot(ax, ay);
    });
    const vCart = res.t.map((tt) => res.a_cart * tt);
    return [
      {
        title: "车厢摆角 $\\theta(t)$",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: res.t, y: thetaDeg, color: T.speed, width: 1.7 }], upto),
        opts: {
          xLabel: "t\\,/\\,\\text{s}",
          yLabel: "\\theta°",
          xMin: 0,
          xMax: 10,
          xStep: 2,
          yMin: -30,
          yMax: 10,
          yStep: 10,
          pad: { l: 72 },
          legend: false,
          markerX: res.t[idx],
        },
      },
      {
        title: "摆球加速度 $a(t)$",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: res.t, y: bobAccel, color: "#9467bd", width: 1.7 }], upto),
        opts: {
          xLabel: "t\\,/\\,\\text{s}",
          yLabel: "a\\,/\\,\\text{m/s}^{2}",
          xMin: 0,
          xMax: 10,
          xStep: 2,
          pad: { l: 72 },
          legend: false,
          markerX: res.t[idx],
        },
      },
      {
        title: "车厢速度 $v(t)$",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: res.t, y: vCart, color: T.external, width: 1.7 }], upto),
        opts: {
          xLabel: "t\\,/\\,\\text{s}",
          yLabel: "v\\,/\\,\\text{m/s}",
          xMin: 0,
          xMax: 10,
          xStep: 2,
          yMin: -5,
          yMax: 35,
          yStep: 5,
          pad: { l: 72 },
          legend: false,
          markerX: res.t[idx],
        },
      },
      {
        title: "车厢位移 $x(t)$",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([{ x: res.t, y: res.cart_x, color: "#2ca02c", width: 1.7 }], upto),
        opts: {
          xLabel: "t\\,/\\,\\text{s}",
          yLabel: "x\\,/\\,\\text{m}",
          xMin: 0,
          xMax: 10,
          xStep: 2,
          yMin: -10,
          yMax: 170,
          yStep: 30,
          pad: { l: 72 },
          legend: false,
          markerX: res.t[idx],
        },
      },
    ];
  },
  readouts: (res, state) => {
    const i = indexAt(res.t.length, state.frac);
    const k = indexAt(res.rot_x.length, state.frac);
    if (state.mode === "turntable") {
      const rRot = Math.hypot(res.rot_x[k], res.rot_y[k]);
      const rIn = Math.hypot(res.turntable_ax[k], res.turntable_ay[k]);
      return [
        { label: "转盘系 $r^\\prime$", value: rRot.toFixed(2), unit: "m" },
        { label: "惯性系 $r$", value: rIn.toFixed(2), unit: "m", accent: true },
        { label: "$\\omega$", value: res.omega.toFixed(1), unit: "rad/s" },
        { label: "$v_0$", value: res.v0.toFixed(1), unit: "m/s" },
      ];
    }
    return [
      { label: "$\\theta$", value: ((res.cart_theta[i] * 180) / Math.PI).toFixed(1), unit: "°" },
      { label: "$\\theta_{\\text{eq}}$", value: ((res.theta_eq * 180) / Math.PI).toFixed(2), unit: "°", accent: true },
      { label: "$x_{\\text{cart}}$", value: res.cart_x[i].toFixed(1), unit: "m" },
      { label: "$a$", value: res.a_cart.toFixed(1), unit: "m/s²" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(2)}\\ \\text{s}$`,
};
