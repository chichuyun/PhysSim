import { runModel } from "../../models";
import type { MirrorResult } from "../../models/types";
import { drawMath } from "../mathText";
import { sciLabel } from "../sci";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
const ticks = (lo: number, hi: number, n: number) => Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
export const magneticMirrorAdapter: ViewAdapter<MirrorResult> = {
  duration: 4, defaultMode: "orbit",
  modes: [{ id: "orbit", label: "回旋—反弹" }, { id: "axis", label: "磁镜轴场" }, { id: "loss_cone", label: "损失锥" }],
  run: (p) => runModel("mirror", { b0_t: p.b0_t, mirror_ratio: p.mirror_ratio, length_mm: p.length_mm, pitch_angle_deg: p.pitch_angle_deg, speed_1e5_m_s: p.speed_1e5_m_s, duration_us: p.duration_us, steps_per_gyro: p.steps_per_gyro }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 64, 34, 24, 42);
    if (s.mode === "axis") {
      const zmax = 2 * r.length_mm, bmax = r.b0_t * r.mirror_ratio * 1.05 * 1e3;
      grid(ctx, box, T, 4, 4, ticks(-zmax, zmax, 4), ticks(0, bmax, 4)); axisLabels(ctx, W, H, T, "z\\,/\\,\\mathrm{mm}", "B_z\\,/\\,\\mathrm{mT}");
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= 160; i++) { const z = -zmax + 2 * zmax * i / 160; const b = r.b0_t * (1 + (r.mirror_ratio - 1) * (z / r.length_mm) ** 2); pts.push([box.l + (i / 160) * box.w, box.t + (1 - b * 1e3 / bmax) * box.h]); }
      polyline(ctx, pts, T.energy, 2.1); drawMath(ctx, `B_0=${(r.b0_t * 1e3).toFixed(0)}\\,\\mathrm{mT},\\quad R_m=${r.mirror_ratio.toFixed(1)}`, 16, 18, { size: 14, color: T.body }); return;
    }
    if (s.mode === "loss_cone") {
      grid(ctx, box, T, 4, 4, ticks(0, 90, 4), ticks(0, 1.05, 4)); axisLabels(ctx, W, H, T, "\\theta_0\\,/\\,^\\circ", "\\mathrm{normalized}\\,angle");
      const drawBar = (theta: number, color: string, y: number, label: string) => { const h = Math.min(1, theta / 90) * box.h; ctx.fillStyle = color; ctx.globalAlpha = 0.7; ctx.fillRect(box.l + box.w * y, box.t + box.h - h, box.w * 0.13, h); ctx.globalAlpha = 1; drawMath(ctx, label, box.l + box.w * (y + 0.065), box.t + box.h + 16, { size: 13, color: T.body, align: "center" }); };
      drawBar(r.pitch_angle_deg, T.speed, 0.24, "\\theta_0"); drawBar(r.loss_cone_angle_deg, T.external, 0.61, "\\theta_c");
      drawMath(ctx, r.trapped ? "\\text{捕获：反射}" : "\\text{损失锥内：可逃逸}", W - 18, 18, { size: 15, color: r.trapped ? T.speed : T.error, align: "right" }); return;
    }
    const zmax = Math.max(...r.z_mm.map(Math.abs), 1) * 1.1, ymax = Math.max(...[...r.x_mm, ...r.y_mm].map(Math.abs), 1) * 1.1;
    grid(ctx, box, T, 4, 4, ticks(-zmax, zmax, 4), ticks(-ymax, ymax, 4)); axisLabels(ctx, W, H, T, "z\\,/\\,\\mathrm{mm}", "x\\ or\\ y\\,/\\,\\mathrm{mm}");
    const idx = indexAt(r.z_mm.length, s.frac), px = (v: number) => box.l + ((v + zmax) / (2 * zmax)) * box.w, py = (v: number) => box.t + (1 - (v + ymax) / (2 * ymax)) * box.h;
    const xp: Array<[number, number]> = [], yp: Array<[number, number]> = []; for (let i = 0; i <= idx; i++) { xp.push([px(r.z_mm[i]), py(r.x_mm[i])]); yp.push([px(r.z_mm[i]), py(r.y_mm[i])]); }
    polyline(ctx, xp, T.speed, 1.35); polyline(ctx, yp, T.external, 1.0); if (xp.length) dot(ctx, xp[xp.length - 1][0], xp[xp.length - 1][1], 4, T.external, T.paper);
    drawMath(ctx, `t=${(r.duration_us * s.frac).toFixed(1)}\\,\\mathrm{\\mu s}`, 16, 18, { size: 14, color: T.body });
  },
  charts(r, _s, T) {
    return [
      { title: "磁场中质子 z 方向反弹", series: [{ x: r.time_us, y: r.z_mm, color: T.speed, width: 1.6 }], opts: { xLabel: "t\\,/\\,\\mathrm{\\mu s}", yLabel: "z\\,/\\,\\mathrm{mm}", legend: false } },
      { title: "横向回旋坐标", series: [{ x: r.time_us, y: r.x_mm, color: T.external, width: 1.2 }, { x: r.time_us, y: r.y_mm, color: T.energy, width: 1.2 }], opts: { xLabel: "t\\,/\\,\\mathrm{\\mu s}", yLabel: "x,y\\,/\\,\\mathrm{mm}", legend: false } },
    ];
  },
  readouts(r) {
    return [{ label: "损失锥角", value: r.loss_cone_angle_deg.toFixed(2), unit: "°", accent: true }, { label: "状态", value: r.trapped ? "捕获" : "损失锥内/可逃逸", unit: "" }, { label: "最大轴向位移", value: r.mirror_z_mm.toFixed(2), unit: "mm" }, { label: "理论镜点", value: Number.isFinite(r.mirror_z_analytic_mm) ? r.mirror_z_analytic_mm.toFixed(2) : "无", unit: Number.isFinite(r.mirror_z_analytic_mm) ? "mm" : "" }, { label: "磁矩相对漂移", value: `${(r.mu_drift_rel * 100).toFixed(3)}%`, unit: "" }, { label: "能量相对漂移", value: sciLabel(r.energy_drift_rel,2), unit: "" }];
  },
  cursorLabel: (r, f) => `$t = ${(r.duration_us * f).toFixed(1)}\\ \\mathrm{\\mu s}$`,
};
