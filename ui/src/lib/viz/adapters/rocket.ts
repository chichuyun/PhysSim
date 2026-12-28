import { runModel } from "../../models";
import type { RocketResult } from "../../models/types";
import { drawMath } from "../mathText";
import { sampleAt, type ViewAdapter } from "../stage";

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
    ctx.font = `10px ${T.fontLatin}, ${T.fontSong}`;
    ctx.textAlign = "right";
    for (let k = 0; k <= 4; k++) {
      const hh = (apogee * k) / 4;
      const py = flightY(hh);
      ctx.strokeStyle = T.grid;
      ctx.beginPath();
      ctx.moveTo(40, py);
      ctx.lineTo(W - 120, py);
      ctx.stroke();
      ctx.fillText(`${(hh / 1000).toFixed(hh > 5000 ? 0 : 1)} km`, 36, py);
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
    // side readout
    const tx = W * 0.70;
    const y0 = H * 0.22;
    drawMath(ctx, `t = ${t.toFixed(1)}\\,\\mathrm{s}`, tx, y0, { size: 15.5, color: T.body });
    drawMath(ctx, `v = ${v.toFixed(0)}\\,\\mathrm{m/s}`, tx, y0 + 24, { size: 15.5, color: T.body });
    drawMath(ctx, `h = ${(h / 1000).toFixed(1)}\\,\\mathrm{km}`, tx, y0 + 48, { size: 15.5, color: T.body });
    drawMath(ctx, `m = ${m.toFixed(0)}\\,\\mathrm{kg}`, tx, y0 + 72, { size: 15.5, color: T.body });
    drawMath(ctx, `a = ${a.toFixed(1)}\\,\\mathrm{m/s^2}`, tx, y0 + 96, { size: 15.5, color: T.body });
    drawMath(ctx, burning ? "\\text{燃烧中(推力恒定)}" : "\\text{滑行段(仅重力)}", tx, y0 + 124, { size: 15, color: T.body });
    // thrust bar
    const bw = W * 0.20;
    const fracA = Math.max(0, Math.min(1, a / Math.max(1e-6, res.max_accel)));
    ctx.fillStyle = "rgba(148,163,184,0.25)";
    ctx.fillRect(tx, y0 + 150, bw, 8);
    ctx.fillStyle = burning ? T.external : T.muted;
    ctx.fillRect(tx, y0 + 150, bw * fracA, 8);
  },
  charts: (res, _state, T) => [
    {
      title: "速度 — 时间",
      series: [{ x: res.t, y: res.v, color: T.speed, width: 1.8 }],
      opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "v\\,/\\,(\\mathrm{m/s})", legend: false },
    },
    {
      title: "高度 — 时间",
      series: [{ x: res.t, y: res.h.map((h) => h / 1000), color: T.external, width: 1.8 }],
      opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "h\\,/\\,\\mathrm{km}", legend: false },
    },
  ],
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
      { label: "$a$", value: a.toFixed(1), unit: "$\\mathrm{m/s^2}$" },
      { label: "理想 $\\Delta v$", value: res.delta_v_ideal.toFixed(0), unit: "m/s", accent: true },
      { label: "重力损失", value: res.gravity_loss.toFixed(0), unit: "m/s" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t[res.t.length - 1] * frac).toFixed(1)}\\ \\mathrm{s}$`,
};
