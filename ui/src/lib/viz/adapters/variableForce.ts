import { runModel } from "../../models";
import type { VariableForceResult } from "../../models/types";
import { drawStageMath } from "../mathText";
import { arrow, axisLabels, bounds, dot, grid, indexAt, sampleAt, type ChartSpec, type ViewAdapter } from "../stage";
import type { VizTheme } from "../theme";

/**
 * The two linked time histories keep each complete series as a thick
 * translucent background curve; a thin solid line of the same colour is drawn
 * on top up to the current time. Axis limits come from the complete run
 * (both series in each chart) so the axes stay still.
 */
export function variableForceCharts(res: VariableForceResult, frac: number, T: VizTheme): [ChartSpec, ChartSpec] {
  const n = res.t.length;
  const idx = indexAt(n, frac);
  const upto = Math.min(n, Math.max(2, idx + 1));
  const xs = res.t.slice(0, upto);
  const now = res.t[idx] ?? 0;
  const xMax = res.t[n - 1] ?? 0;
  const [pLo, pHi] = bounds([...res.power, ...res.force], 0.08);
  const [eLo, eHi] = bounds([...res.work, ...res.ke], 0.08);
  return [
    {
      title: "瞬时功率 $P = Fv$ - 时间",
      hint: "显示至当前时刻的演化曲线",
      series: [
        { x: res.t, y: res.power, color: T.external, width: 4, alpha: 0.2 },
        { x: res.t, y: res.force, color: T.muted, width: 2.8, dash: true, alpha: 0.2 },
        { x: xs, y: res.power.slice(0, upto), color: T.external, width: 1.8 },
        { x: xs, y: res.force.slice(0, upto), color: T.muted, width: 1.2, dash: true, label: "$F(t)$" },
      ],
      opts: {
        xLabel: "t\\,/\\,\\text{s}",
        yLabel: "P\\,/\\,\\text{W}",
        zeroLine: true,
        legend: true,
        xMin: 0,
        xMax,
        yMin: pLo,
        yMax: pHi,
        markerX: now,
        pad: { l: 78 },
      },
    },
    {
      title: "累计功 $W$ 与动能 $E_k$",
      hint: "显示至当前时刻的演化曲线",
      series: [
        { x: res.t, y: res.work, color: T.speed, width: 4, alpha: 0.2 },
        { x: res.t, y: res.ke, color: T.success, width: 3.4, dash: true, alpha: 0.2 },
        { x: xs, y: res.work.slice(0, upto), color: T.speed, width: 1.8, label: "$W$" },
        { x: xs, y: res.ke.slice(0, upto), color: T.success, width: 1.6, dash: true, label: "$E_k$" },
      ],
      opts: {
        xLabel: "t\\,/\\,\\text{s}",
        yLabel: "\\text{能量}\\,/\\,\\text{J}",
        legend: true,
        xMin: 0,
        xMax,
        yMin: eLo,
        yMax: eHi,
        markerX: now,
        pad: { l: 78 },
      },
    },
  ];
}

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
    const yTrack = H * 0.67;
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
    drawStageMath(ctx, "x = 0", padL, yTrack + 44, { size: 14.5, color: T.muted, align: "center" });
    drawStageMath(ctx, `x = ${x1.toFixed(1)}\\,\\text{m}`, W - padR, yTrack + 44, { size: 14.5, color: T.muted, align: "center" });
    // particle
    const px = sx(x);
    dot(ctx, px, yTrack, 13, T.speed, T.paper);
    dot(ctx, px, yTrack, 4, T.paper);
    // force arrow (length proportional to force, clamped)
    const scale = 18 / Math.max(1e-9, Math.max(Math.abs(p), Math.abs(f), 1));
    const len = Math.max(-140, Math.min(140, f * scale));
    if (Math.abs(len) > 4) {
      const fx0 = px + Math.sign(len) * 14;
      const fx1 = fx0 + len;
      arrow(ctx, fx0, yTrack - 36, fx1, yTrack - 36, T.external, 4.4);
      const onRight = len >= 0;
      drawStageMath(ctx, "\\vec F", fx1 + (onRight ? 8 : -8), yTrack - 56, {
        size: 18,
        color: T.external,
        align: onRight ? "left" : "right",
        baseline: "middle",
      });
    }
    // velocity arrow
    const vlen = Math.max(-110, Math.min(110, v * 18));
    if (Math.abs(vlen) > 4) {
      arrow(ctx, px, yTrack, px + vlen, yTrack, T.energy ?? T.success, 3.6);
      const vEnd = px + vlen;
      const onRight = vlen >= 0;
      drawStageMath(ctx, "\\vec v", vEnd + (onRight ? 8 : -8), yTrack - 22, {
        size: 18,
        color: T.energy ?? T.success,
        align: onRight ? "left" : "right",
        baseline: "middle",
      });
    }
  },
  charts: (res, state, T) => variableForceCharts(res, state.frac, T),
  readouts: (res, state) => {
    const i = indexAt(res.t.length, state.frac);
    return [
      { label: "$x$", value: res.x[i].toFixed(2), unit: "m" },
      { label: "$v$", value: res.v[i].toFixed(2), unit: "m/s" },
      { label: "$F$", value: res.force[i].toFixed(2), unit: "N" },
      { label: "$P$", value: res.power[i].toFixed(2), unit: "W" },
      { label: "$W$", value: res.work[i].toFixed(3), unit: "J", accent: true },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t[res.t.length - 1] * frac).toFixed(2)}\\ \\text{s}$`,
};
