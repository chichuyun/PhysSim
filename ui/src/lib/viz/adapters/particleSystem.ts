import { runModel } from "../../models";
import type { ParticleSystemResult } from "../../models/types";
import { drawMath } from "../mathText";
import { dot, indexAt, niceTick, type ViewAdapter } from "../stage";

export const particleSystemAdapter: ViewAdapter<ParticleSystemResult> = {
  duration: 3.2,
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
    // world x-range: fit all positions reached so far with margin
    let lo = Math.min(...res.x1.slice(0, i + 1), ...res.x2.slice(0, i + 1), res.x_cm[i]);
    let hi = Math.max(...res.x1.slice(0, i + 1), ...res.x2.slice(0, i + 1), res.x_cm[i]);
    if (hi - lo < 0.5) {
      const mid = (hi + lo) / 2;
      lo = mid - 0.5;
      hi = mid + 0.5;
    }
    const padWorld = (hi - lo) * 0.14;
    lo -= padWorld;
    hi += padWorld;
    const padL = 26;
    const padR = 26;
    const yTrack = H * 0.55;
    const sx = (x: number) => padL + ((x - lo) / (hi - lo)) * (W - padL - padR);
    // track and ticks
    ctx.save();
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padL, yTrack + 26);
    ctx.lineTo(W - padR, yTrack + 26);
    ctx.stroke();
    ctx.fillStyle = T.muted;
    ctx.font = `10px ${T.fontLatin}, ${T.fontSong}`;
    ctx.textAlign = "center";
    for (let k = 0; k <= 6; k++) {
      const xv = lo + ((hi - lo) * k) / 6;
      const px = sx(xv);
      ctx.strokeStyle = T.grid;
      ctx.beginPath();
      ctx.moveTo(px, yTrack + 20);
      ctx.lineTo(px, yTrack + 32);
      ctx.stroke();
      drawMath(ctx, niceTick(xv), px, yTrack + 48, { size: 13, color: T.muted, align: "center", baseline: "middle" });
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
    // spring zigzag between the two masses
    const p1 = sx(x1);
    const p2 = sx(x2);
        const coils = 12;
    const left = Math.min(p1, p2) + (p1 < p2 ? 22 : -22);
    const right = Math.max(p1, p2) - (p1 < p2 ? 22 : -22);
    ctx.save();
    ctx.strokeStyle = T.muted;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (right - left > 30) {
      ctx.moveTo(p1, yTrack);
      ctx.lineTo(left, yTrack);
      for (let c = 0; c <= coils; c++) {
        const xx = left + ((right - left) * c) / coils;
        const yy = yTrack + (c % 2 === 0 ? -9 : 9);
        ctx.lineTo(xx, yy);
      }
      ctx.lineTo(p2, yTrack);
    } else {
      ctx.moveTo(p1, yTrack);
      ctx.lineTo(p2, yTrack);
    }
    ctx.stroke();
    ctx.restore();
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
    dot(ctx, p1, yTrack, 16, T.speed, T.paper);
    dot(ctx, p2, yTrack, 13, T.external, T.paper);
    // COM marker
    const ty = yTrack - 62;
    ctx.fillStyle = T.accent;
    ctx.beginPath();
    ctx.moveTo(cx, ty + 10);
    ctx.lineTo(cx - 7, ty - 2);
    ctx.lineTo(cx + 7, ty - 2);
    ctx.closePath();
    ctx.fill();
    drawMath(ctx, "\\text{质心 }x_{\\mathrm{cm}}", cx, ty - 10, { size: 14.5, color: T.body, align: "center" });
    // velocity arrows
    if (Math.abs(res.v1[i]) > 1e-9) {
      const l1 = Math.max(-70, Math.min(70, res.v1[i] * 34));
      ctx.save();
      ctx.strokeStyle = T.speed;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p1, yTrack + 5);
      ctx.lineTo(p1 + l1, yTrack + 5);
      ctx.stroke();
      ctx.restore();
    }
    if (Math.abs(res.v2[i]) > 1e-9) {
      const l2 = Math.max(-70, Math.min(70, res.v2[i] * 34));
      ctx.save();
      ctx.strokeStyle = T.external;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p2, yTrack + 5);
      ctx.lineTo(p2 + l2, yTrack + 5);
      ctx.stroke();
      ctx.restore();
    }
    drawMath(
      ctx,
      "x\\,/\\,\\mathrm{m}\\quad \\text{蓝:}m_1,\\ \\text{橙:}m_2,\\ \\text{虚线三角:质心}",
      padL,
      H - 12,
      { size: 13.5, color: T.muted },
    );
  },
  charts: (res, state, T) => {
    const idx = indexAt(res.t.length, state.frac);
    return [
      {
        title: "动能分解:$K_{\\mathrm{cm}}$、$K_{\\mathrm{rel}}$ 与总动能",
        series: [
          { x: res.t, y: res.k_cm, color: T.muted, width: 1.4, label: "K_{\\mathrm{cm}}" },
          { x: res.t, y: res.k_rel, color: T.external, width: 1.6, label: "K_{\\mathrm{rel}}" },
          { x: res.t, y: res.k_total, color: T.speed, width: 1.8, label: "K_{\\mathrm{total}}" },
        ],
        opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "\\text{能量}\\,/\\,\\mathrm{J}", legend: true, markerX: res.t[idx] },
      },
      {
        title: "弹性势能与总机械能",
        series: [
          { x: res.t, y: res.pe_spring, color: T.success, width: 1.6, label: "V_{\\mathrm{spring}}" },
          { x: res.t, y: res.e_total, color: T.error, width: 1.8, dash: true, label: "E_{\\mathrm{total}}" },
          { x: res.t, y: res.work_ext, color: T.energy ?? T.external, width: 1.4, label: "W_{\\mathrm{ext}}" },
        ],
        opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "\\text{能量}\\,/\\,\\mathrm{J}", legend: true, markerX: res.t[idx] },
      },
    ];
  },
  readouts: (res, state) => {
    const i = indexAt(res.t.length, state.frac);
    return [
      { label: "$x_{\\mathrm{cm}}$", value: res.x_cm[i].toFixed(3), unit: "m" },
      { label: "$v_{\\mathrm{cm}}$", value: res.v_cm[i].toFixed(3), unit: "m/s" },
      { label: "$K_{\\mathrm{total}}$", value: res.k_total[i].toFixed(3), unit: "J" },
      { label: "$V_{\\mathrm{spring}}$", value: res.pe_spring[i].toFixed(3), unit: "J" },
      { label: "$E_{\\mathrm{total}}$", value: res.e_total[i].toFixed(3), unit: "J", accent: true },
      { label: "$W_{\\mathrm{ext}}$", value: res.work_ext[i].toFixed(3), unit: "J" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(2)}\\ \\mathrm{s}$`,
};
