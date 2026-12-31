import { runModel } from "../../models";
import type { ParticleSystemResult } from "../../models/types";
import { revealSeries, niceIntegerAxis } from "../chart";
import { drawStageMath } from "../mathText";
import { arrow, dot, indexAt, type ViewAdapter } from "../stage";
import { drawSpringBetween } from "../spring";

export const particleSystemAdapter: ViewAdapter<ParticleSystemResult> = {
  duration: 3.2,
  swatches: [
    { label: "$m_1$", color: "var(--color-speed)", dot: true },
    { label: "$m_2$", color: "var(--color-external)", dot: true },
  ],
  run: (p) =>
    runModel("particle_system", {
      m1: p.m1,
      m2: p.m2,
      k: p.k,
      l0: p.l0,
      v1_0: p.v1_0,
      v2_0: p.v2_0,
      f_ext: p.f_ext,
      t_end: p.t_end,
    }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const i = indexAt(res.t.length, state.frac);
    const x1 = res.x1[i];
    const x2 = res.x2[i];
    // Fixed, zero-centred world range computed once from the whole run.
    const maxAbs = Math.max(
      1,
      ...res.x1.map((v) => Math.abs(v)),
      ...res.x2.map((v) => Math.abs(v)),
      ...res.x_cm.map((v) => Math.abs(v)),
    );
    const { step } = niceIntegerAxis(maxAbs * 2, 6);
    const bound = Math.ceil(maxAbs / step) * step;
    const tickCount = Math.round(bound / step);
    const padL = 42;
    const padR = 42;
    const yTrack = H * 0.70;
    const sx = (x: number) => padL + ((x + bound) / (2 * bound)) * (W - padL - padR);
    // track and ticks
    ctx.save();
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padL, yTrack + 26);
    ctx.lineTo(W - padR, yTrack + 26);
    ctx.stroke();
    ctx.fillStyle = T.muted;
    ctx.font = `13px ${T.fontLatin}, ${T.fontSong}`;
    ctx.textAlign = "center";
    for (let k = -tickCount; k <= tickCount; k++) {
      const xv = k * step;
      const px = sx(xv);
      ctx.strokeStyle = xv === 0 ? T.border : T.grid;
      ctx.beginPath();
      ctx.moveTo(px, yTrack + 20);
      ctx.lineTo(px, yTrack + 32);
      ctx.stroke();
      drawStageMath(ctx, String(xv), px, yTrack + 48, { size: 13, color: T.muted, align: "center", baseline: "middle" });
    }
    ctx.restore();
    // COM guide
    const cx = sx(res.x_cm[i]);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = T.accent;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.moveTo(cx, yTrack - 58);
    ctx.lineTo(cx, yTrack + 22);
    ctx.stroke();
    ctx.restore();
    // Smooth coil spring between the two masses; endpoints follow the balls through a crossing.
    const p1 = sx(x1);
    const p2 = sx(x2);
    const R1 = 16, R2 = 15;
    drawSpringBetween(ctx, p1, yTrack, p2, yTrack, { r1: R1, r2: R2, gap: 3, coils: 14, amp: 9, loop: 4.2, color: T.muted, width: 2.0 });
    ctx.save();
    ctx.strokeStyle = T.muted;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(p1, H * 0.1 + 8);
    ctx.lineTo(p1, yTrack - 20);
    ctx.moveTo(p2, H * 0.1 + 8);
    ctx.lineTo(p2, yTrack - 20);
    ctx.stroke();
    ctx.restore();
    // masses (fixed display radii; exact masses are shown in the parameter panel)
    dot(ctx, p1, yTrack, R1, T.speed, T.paper);
    dot(ctx, p2, yTrack, R2, T.external, T.paper);
    // COM marker
    const ty = yTrack - 62;
    ctx.fillStyle = T.accent;
    ctx.beginPath();
    ctx.moveTo(cx, ty + 10);
    ctx.lineTo(cx - 7, ty - 2);
    ctx.lineTo(cx + 7, ty - 2);
    ctx.closePath();
    ctx.fill();
    drawStageMath(ctx, "\\text{质心 }x_{\\text{cm}}", cx, ty - 10, { size: 14.5, color: T.body, align: "center" });
    // velocity arrows
    const drawVelocity = (px: number, l: number, color: string, label: string, offsetY: number) => {
      if (Math.abs(l) <= 4) return;
      arrow(ctx, px, yTrack + 5, px + l, yTrack + 5, color, 3.6);
      const onRight = l >= 0;
      drawStageMath(ctx, label, px + l + (onRight ? 8 : -8), yTrack + offsetY, {
        size: 18,
        color,
        align: onRight ? "left" : "right",
        baseline: "middle",
      });
    };
    const l1 = Math.max(-70, Math.min(70, res.v1[i] * 34));
    const l2 = Math.max(-70, Math.min(70, res.v2[i] * 34));
    drawVelocity(p1, l1, T.speed, "\\vec{v}_1", -20);
    drawVelocity(p2, l2, T.external, "\\vec{v}_2", 26);
  },
  charts: (res, state, T) => {
    const idx = indexAt(res.t.length, state.frac);
    const upto = Math.min(res.t.length, Math.max(2, idx + 1));
    return [
      {
        title: "动能分解:$K_{\\text{cm}}$、$K_{\\text{rel}}$ 与总动能",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([
          { x: res.t, y: res.k_cm, color: T.muted, width: 1.4, label: "$K_{\\text{cm}}$" },
          { x: res.t, y: res.k_rel, color: T.external, width: 1.6, label: "$K_{\\text{rel}}$" },
          { x: res.t, y: res.k_total, color: T.speed, width: 1.8, label: "$K_{\\text{total}}$" },
        ], upto),
        opts: { xLabel: "t\\,/\\,\\text{s}", yLabel: "\\text{能量}\\,/\\,\\text{J}", legend: true, markerX: res.t[idx], pad: { l: 78 } },
      },
      {
        title: "弹性势能与总机械能",
        hint: "显示至当前时刻的演化曲线",
        series: revealSeries([
          { x: res.t, y: res.pe_spring, color: T.success, width: 1.6, label: "$V_{\\text{spring}}$" },
          { x: res.t, y: res.e_total, color: T.error, width: 1.8, dash: true, label: "$E_{\\text{total}}$" },
          { x: res.t, y: res.work_ext, color: T.energy ?? T.external, width: 1.4, label: "$W_{\\text{ext}}$" },
        ], upto),
        opts: { xLabel: "t\\,/\\,\\text{s}", yLabel: "\\text{能量}\\,/\\,\\text{J}", legend: true, markerX: res.t[idx], pad: { l: 78 } },
      },
    ];
  },
  readouts: (res, state) => {
    const i = indexAt(res.t.length, state.frac);
    return [
      { label: "$x_{\\text{cm}}$", value: res.x_cm[i].toFixed(3), unit: "m" },
      { label: "$v_{\\text{cm}}$", value: res.v_cm[i].toFixed(3), unit: "m/s" },
      { label: "$K_{\\text{total}}$", value: res.k_total[i].toFixed(3), unit: "J" },
      { label: "$V_{\\text{spring}}$", value: res.pe_spring[i].toFixed(3), unit: "J" },
      { label: "$E_{\\text{total}}$", value: res.e_total[i].toFixed(3), unit: "J", accent: true },
      { label: "$W_{\\text{ext}}$", value: res.work_ext[i].toFixed(3), unit: "J" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(2)}\\ \\text{s}$`,
};
