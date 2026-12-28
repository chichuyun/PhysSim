import { runModel } from "../../models";
import type { InertialResult } from "../../models/types";
import { drawMath } from "../mathText";
import { arrow, axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

export const inertialAdapter: ViewAdapter<InertialResult> = {
  duration: 5.0,
  defaultMode: "cart",
  modes: [
    { id: "cart", label: "加速车厢" },
    { id: "turntable", label: "旋转转盘" },
  ],
  run: (p) => runModel("inertial", { a_cart: p.a_cart, omega: p.omega, v0: p.v0 }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    if (state.mode !== "turntable") {
      const i = indexAt(res.cart_theta.length, state.frac);
      const th = res.cart_theta[i];
      const xEnd = Math.max(1e-6, res.cart_x[res.cart_x.length - 1]);
      const groundY = H * 0.70;
      const xMin = 0;
      const xMax = xEnd * 1.08;
      const px = (x: number) => 40 + ((x - xMin) / (xMax - xMin)) * (W - 80);
      const cartX = res.cart_x[i];
      const cw = 96;
      const cx = Math.min(W - 60 - cw, px(cartX));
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
      drawMath(ctx, `t = ${res.t[i].toFixed(2)}\\,\\mathrm{s}`, 22, 28, { size: 15.5, color: T.body });
      drawMath(ctx, `\\theta = ${((th * 180) / Math.PI).toFixed(1)}^\\circ`, 22, 52, { size: 15.5, color: T.body });
      drawMath(
        ctx,
        `\\theta_{\\mathrm{eq}} = -\\arctan\\frac{a}{g} = ${((res.theta_eq * 180) / Math.PI).toFixed(1)}^\\circ`,
        22,
        76,
        { size: 15.5, color: T.body },
      );
      drawMath(ctx, `a = ${res.a_cart.toFixed(1)}\\,\\mathrm{m/s^2}`, 22, 100, { size: 15.5, color: T.body });
      // acceleration arrow on cart
      ctx.save();
      const ax0 = cx + cw + 8;
      arrow(ctx, ax0, pvy - 24, ax0 + 46, pvy - 24, T.speed, 2.6);
      ctx.font = `12px ${T.fontSong}, ${T.fontLatin}`;
      drawMath(ctx, "a", ax0 + 20, pvy - 32, { size: 15.5, color: T.speed });
      ctx.restore();
      return;
    }
    // turntable view
    const i = indexAt(res.rot_x.length, state.frac);
    const maxR = Math.max(res.puck_r0, ...res.rot_x.map(Math.abs), ...res.rot_y.map(Math.abs), ...res.turntable_ay.map(Math.abs)) * 1.1 + 1e-6;
    const cx = W * 0.42;
    const cy = H * 0.52;
    const s = Math.min(W * 0.34, H * 0.42) / maxR;
    const t = res.t[i] ?? (res.t_end * state.frac);
    // turntable disc
    ctx.save();
    ctx.fillStyle = "rgba(31,119,180,0.06)";
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, res.puck_r0 * s * 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // radial lines rotating with the turntable
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + res.omega * t;
      ctx.strokeStyle = "rgba(148,163,184,0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + res.puck_r0 * s * 3.2 * Math.cos(a), cy - res.puck_r0 * s * 3.2 * Math.sin(a));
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
    drawMath(ctx, `t = ${t.toFixed(2)}\\,\\mathrm{s}`, 22, 28, { size: 15.5, color: T.body });
    drawMath(ctx, `\\omega = ${res.omega.toFixed(1)}\\,\\mathrm{rad/s}`, 22, 52, { size: 15.5, color: T.body });
    drawMath(ctx, `v_0 = ${res.v0.toFixed(1)}\\,\\mathrm{m/s}`, 22, 76, { size: 15.5, color: T.body });
    drawMath(ctx, "\\text{实线:转盘系轨迹}", W - 160, 28, { size: 15, color: T.speed });
    drawMath(ctx, "\\text{虚线:惯性系直线}", W - 160, 50, { size: 15, color: T.muted });
  },
  charts: (res, state, T) => {
    const idx = indexAt(res.t.length, state.frac);
    return [
      {
        title: "车厢摆角 $\\theta(t)$",
        series: [{ x: res.t, y: res.cart_theta.map((v) => (v * 180) / Math.PI), color: T.speed, width: 1.7 }],
        opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "\\theta\\,/\\,(^\\circ)", legend: false, markerX: res.t[idx] },
      },
      {
        title: "转盘系轨迹 $(x\',\\ y\')$",
        series: [
          { x: res.rot_x.slice(0, indexAt(res.rot_x.length, state.frac) + 1), y: res.rot_y.slice(0, indexAt(res.rot_x.length, state.frac) + 1), color: T.external, width: 1.8, label: "转盘系轨迹" },
          { x: res.turntable_ax, y: res.turntable_ay, color: T.muted, width: 1.3, dash: true, label: "惯性系直线" },
        ],
        opts: { xLabel: "x'\\,/\\,\\mathrm{m}", yLabel: "y'\\,/\\,\\mathrm{m}", legend: false },
      },
    ];
  },
  readouts: (res, state) => {
    const i = indexAt(res.t.length, state.frac);
    const theta = state.mode === "turntable" ? 0 : res.cart_theta[i];
    const k = indexAt(res.rot_x.length, state.frac);
    return [
      { label: "$\\theta$", value: ((theta * 180) / Math.PI).toFixed(1), unit: "°" },
      { label: "$\\theta_{\\mathrm{eq}}$", value: ((res.theta_eq * 180) / Math.PI).toFixed(2), unit: "°", accent: true },
      { label: "$x_{\\mathrm{cart}}$", value: res.cart_x[i].toFixed(1), unit: "m" },
      { label: "转盘系 $r\'$", value: Math.hypot(res.rot_x[k], res.rot_y[k]).toFixed(2), unit: "m" },
      { label: "惯性系 $r$", value: Math.hypot(res.turntable_ax[k], res.turntable_ay[k]).toFixed(2), unit: "m" },
      { label: "$a\\,/\\,\\omega$", value: `${res.a_cart.toFixed(1)} / ${res.omega.toFixed(1)}`, unit: "" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(2)}\\ \\mathrm{s}$`,
};
