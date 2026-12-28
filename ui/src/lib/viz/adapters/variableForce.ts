import { runModel } from "../../models";
import type { VariableForceResult } from "../../models/types";
import { drawMath } from "../mathText";
import { sciLabel } from "../sci";
import { arrow, axisLabels, dot, grid, indexAt, sampleAt, type ViewAdapter } from "../stage";

export const variableForceAdapter: ViewAdapter<VariableForceResult> = {
  duration: 3.2,
  run: (p) => runModel("variable_force", { mass: p.mass, f0: p.f0, k: p.k, v0: p.v0, t_end: p.t_end }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const frac = state.frac;
    const x = sampleAt(res.x, frac);
    const v = sampleAt(res.v, frac);
    const f = sampleAt(res.force, frac);
    const p = f * v;
    const padL = 60;
    const padR = 60;
    const x0 = 0;
    const x1 = Math.max(res.x_max, 0.1) * 1.08;
    const yTrack = H * 0.52;
    const sx = (xx: number) => padL + ((xx - x0) / (x1 - x0)) * (W - padL - padR);
    // track
    ctx.save();
    ctx.strokeStyle = T.grid;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
      const px = padL + ((W - padL - padR) * i) / 10;
      ctx.beginPath();
      ctx.moveTo(px, yTrack - 26);
      ctx.lineTo(px, yTrack + 26);
      ctx.stroke();
    }
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padL - 18, yTrack + 26);
    ctx.lineTo(W - padR + 18, yTrack + 26);
    ctx.stroke();
    ctx.restore();
    // origin label and scale
    drawMath(ctx, "x = 0", padL, yTrack + 44, { size: 14.5, color: T.muted, align: "center" });
    drawMath(ctx, `x = ${x1.toFixed(1)}\\,\\mathrm{m}`, W - padR, yTrack + 44, { size: 14.5, color: T.muted, align: "center" });
    // particle
    const px = sx(x);
    dot(ctx, px, yTrack, 13, T.speed, T.paper);
    dot(ctx, px, yTrack, 4, T.paper);
    // force arrow (length proportional to force, clamped)
    const scale = 18 / Math.max(1e-9, Math.max(Math.abs(p), Math.abs(f), 1));
    const len = Math.max(-140, Math.min(140, f * scale));
    if (Math.abs(len) > 4) {
      arrow(ctx, px + Math.sign(len) * 14, yTrack - 36, px + Math.sign(len) * 14 + len, yTrack - 36, T.external, 2.6);
    }
    // velocity arrow
    const vlen = Math.max(-110, Math.min(110, v * 18));
    if (Math.abs(vlen) > 4) {
      arrow(ctx, px, yTrack + 0, px + vlen, yTrack + 0, T.energy ?? T.success, 2.4);
    }
    // power meter
    const bw = Math.min(360, W - 120);
    const bx = (W - bw) / 2;
    const by = H - 44;
    ctx.fillStyle = "rgba(148,163,184,0.25)";
    ctx.fillRect(bx, by, bw, 10);
    const pmax = Math.max(1e-9, res.p_max, -res.p_min);
    const fracP = Math.max(-1, Math.min(1, p / pmax));
    ctx.fillStyle = fracP >= 0 ? T.success : T.error;
    const mid = bx + bw / 2;
    ctx.fillRect(Math.min(mid, mid + fracP * bw * 0.5), by, Math.abs(fracP * bw * 0.5), 10);
    drawMath(
      ctx,
      `P = F\\,v = ${p.toFixed(2)}\\,\\mathrm{W}\\quad (F = ${f.toFixed(2)}\\,\\mathrm{N},\\ v = ${v.toFixed(2)}\\,\\mathrm{m/s})`,
      W / 2,
      by - 8,
      { size: 14.5, color: T.muted, align: "center" },
    );
  },
  charts: (res, _state, T) => [
    {
      title: "瞬时功率 $P = Fv$ — 时间",
      series: [
        { x: res.t, y: res.power, color: T.external, width: 1.8 },
        { x: res.t, y: res.force, color: T.muted, width: 1.2, dash: true, label: "F(t)" },
      ],
      opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "P\\,/\\,\\mathrm{W}", zeroLine: true, legend: true },
    },
    {
      title: "累计功 $W$ 与动能 $E_k$",
      series: [
        { x: res.t, y: res.work, color: T.speed, width: 1.8, label: "W" },
        { x: res.t, y: res.ke, color: T.success, width: 1.6, dash: true, label: "E_k" },
      ],
      opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "\\text{能量}\\,/\\,\\mathrm{J}", legend: true },
    },
  ],
  readouts: (res, state) => {
    const i = indexAt(res.t.length, state.frac);
    return [
      { label: "$x$", value: res.x[i].toFixed(2), unit: "m" },
      { label: "$v$", value: res.v[i].toFixed(2), unit: "m/s" },
      { label: "$F$", value: res.force[i].toFixed(2), unit: "N" },
      { label: "$P$", value: res.power[i].toFixed(2), unit: "W" },
      { label: "$W$", value: res.work[i].toFixed(3), unit: "J", accent: true },
      { label: "$|W-\\Delta E_k|$", value: sciLabel(res.work_residual), unit: "J" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t[res.t.length - 1] * frac).toFixed(2)}\\ \\mathrm{s}$`,
};
