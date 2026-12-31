import { runModel } from "../../models";
import type { MirrorResult } from "../../models/types";
import { drawStageMath } from "../mathText";
import { sciLabel } from "../sci";
import { revealSeries } from "../chart";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
const ticks = (lo: number, hi: number, n: number) => Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
export const magneticMirrorAdapter: ViewAdapter<MirrorResult> = {
  duration: 12, defaultMode: "orbit",
  modes: [{ id: "orbit", label: "回旋-反弹" }, { id: "focus", label: "磁聚焦" }, { id: "axis", label: "磁镜轴场" }, { id: "loss_cone", label: "损失锥" }],
  run: (p) => runModel("mirror", { b0_t: p.b0_t, mirror_ratio: p.mirror_ratio, length_mm: p.length_mm, pitch_angle_deg: p.pitch_angle_deg, speed_1e5_m_s: p.speed_1e5_m_s, duration_us: p.duration_us, steps_per_gyro: p.steps_per_gyro }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 64, 34, 24, 42);
    if (s.mode === "axis") {
      const zmax = 2 * r.length_mm, bmax = r.b0_t * r.mirror_ratio * 1.05 * 1e3;
      grid(ctx, box, T, 4, 4, ticks(-zmax, zmax, 4), ticks(0, bmax, 4)); axisLabels(ctx, W, H, T, "z\\,/\\,\\text{mm}", "B_z\\,/\\,\\text{mT}");
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= 160; i++) { const z = -zmax + 2 * zmax * i / 160; const b = r.b0_t * (1 + (r.mirror_ratio - 1) * (z / r.length_mm) ** 2); pts.push([box.l + (i / 160) * box.w, box.t + (1 - b * 1e3 / bmax) * box.h]); }
      polyline(ctx, pts, T.energy, 2.1); drawStageMath(ctx, `B_0=${(r.b0_t * 1e3).toFixed(0)}\\,\\text{mT},\\quad R_m=${r.mirror_ratio.toFixed(1)}`, 16, 18, { size: 14, color: T.body }); return;
    }
    if (s.mode === "loss_cone") {
      grid(ctx, box, T, 4, 4, ticks(0, 90, 4), ticks(0, 1.05, 4)); axisLabels(ctx, W, H, T, "\\theta_0°", "\\text{normalized}\\,angle");
      const drawBar = (theta: number, color: string, y: number, label: string) => { const h = Math.min(1, theta / 90) * box.h; ctx.fillStyle = color; ctx.globalAlpha = 0.7; ctx.fillRect(box.l + box.w * y, box.t + box.h - h, box.w * 0.13, h); ctx.globalAlpha = 1; drawStageMath(ctx, label, box.l + box.w * (y + 0.065), box.t + box.h + 16, { size: 13, color: T.body, align: "center" }); };
      drawBar(r.pitch_angle_deg, T.speed, 0.24, "\\theta_0"); drawBar(r.loss_cone_angle_deg, T.external, 0.61, "\\theta_c");
      drawStageMath(ctx, r.trapped ? "\\text{捕获：反射}" : "\\text{损失锥内：可逃逸}", W - 18, 18, { size: 15, color: r.trapped ? T.speed : T.error, align: "right" }); return;
    }
    // Perspective view of the bouncing gyro-orbit. The radial coordinate is
    // magnified only for visibility because the real gyro radius is much
    // smaller than the axial mirror length.
    const idx = indexAt(r.z_mm.length, s.frac);
    const zlo = Math.min(...r.z_mm), zhi = Math.max(...r.z_mm);
    const zspan = Math.max(1e-9, zhi - zlo);
    const rad = Math.max(...r.x_mm.map(Math.abs), ...r.y_mm.map(Math.abs), r.gyro_radius_center_mm, 1e-9);
    const gain = Math.min(40, Math.max(1, (zspan * 0.20) / rad));
    const az = -0.62, el = 0.38, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
    const roll = 1.25, cro = Math.cos(roll), sro = Math.sin(roll);
    const raw = (x: number, y: number, z: number): [number, number] => {
      const xx = x * gain, yy = y * gain;
      const u = xx * ca - yy * sa;
      const v = -(z - zlo) * ce + (xx * sa + yy * ca) * se;
      return [u * cro - v * sro, u * sro + v * cro];
    };
    let rx0 = Infinity, rx1 = -Infinity, ry0 = Infinity, ry1 = -Infinity;
    const rawPts: Array<[number, number]> = [];
    for (let i = 0; i < r.x_mm.length; i++) {
      const q = raw(r.x_mm[i], r.y_mm[i], r.z_mm[i]);
      rawPts.push(q);
      rx0 = Math.min(rx0, q[0]); rx1 = Math.max(rx1, q[0]); ry0 = Math.min(ry0, q[1]); ry1 = Math.max(ry1, q[1]);
    }
    const scale = Math.min((W - 96) / Math.max(1e-9, rx1 - rx0), (H - 74) / Math.max(1e-9, ry1 - ry0));
    const ox = W / 2 - ((rx0 + rx1) / 2) * scale, oy = H / 2 + 4 - ((ry0 + ry1) / 2) * scale;
    const project = (x: number, y: number, z: number): [number, number] => {
      const q = raw(x, y, z);
      return [ox + q[0] * scale, oy + q[1] * scale];
    };
    const projectRaw = (x: number, y: number, z: number): [number, number] => {
      const q = raw(x, y, z);
      return [ox + q[0] * scale, oy + q[1] * scale];
    };
    const axis = [projectRaw(0, 0, zlo), projectRaw(0, 0, zhi)];
    if (s.mode === "focus") {
      polyline(ctx, axis, T.muted, 1.2, { dash: [4, 4], alpha: 0.7 });
      const cols = ["#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b", "#e377c2"];
      for (let k = 0; k < 7; k++) {
        const ph = (k / 7) * Math.PI * 2;
        const pts: Array<[number, number]> = [];
        for (let i = 0; i <= 140; i++) {
          const t = i / 140;
          const z = zlo + (zhi - zlo) * t;
          const re = rad * 1.35 * Math.sin(Math.PI * t);
          const ang = 2 * Math.PI * 2 * t + ph;
          pts.push(project(re * Math.cos(ang), re * Math.sin(ang), z));
        }
        polyline(ctx, pts.slice(0, Math.max(2, Math.round((s.frac) * 140) + 1)), cols[k], 1.7, { alpha: 0.82 });
      }
      const p0 = project(0, 0, zlo), p1 = project(0, 0, zhi);
      dot(ctx, p0[0], p0[1], 6.0, T.external, T.paper);
      dot(ctx, p1[0], p1[1], 6.0, T.external, T.paper);
      drawStageMath(ctx, "\\text{同一点出发的等速粒子在一个回旋周期后重新汇聚}", W / 2, H - 16, { size: 13, color: T.body, align: "center" });
      return;
    }
    polyline(ctx, axis, T.muted, 1.0, { dash: [4, 4], alpha: 0.65 });
    // Two current rings mark the mirror-throat coils at z = ±length.
    for (const zc of [-r.length_mm, r.length_mm]) {
      const ring: Array<[number, number]> = [];
      for (let a = 0; a <= 360; a += 8) {
        const th = (a * Math.PI) / 180;
        ring.push(project(Math.cos(th) * rad * 2.0, Math.sin(th) * rad * 2.0, zc));
      }
      const zm = zc === 0 ? 0 : Math.sign(zc) * 1.3;
      for (let turn = -1; turn <= 1; turn++) {
        const rr = rad * (2.0 + 0.12 * turn);
        const ringT: Array<[number, number]> = [];
        for (let a = 0; a <= 360; a += 8) {
          const th = (a * Math.PI) / 180;
          ringT.push(project(Math.cos(th) * rr, Math.sin(th) * rr, zc + zm * turn));
        }
        polyline(ctx, ringT, T.external, turn === 0 ? 2.7 : 1.7, { alpha: turn === 0 ? 0.75 : 0.45 });
      }
      for (let a = 0; a < 360; a += 60) {
        const th = (a * Math.PI) / 180;
        const p = project(Math.cos(th) * rad * 2.0, Math.sin(th) * rad * 2.0, zc);
        dot(ctx, p[0], p[1], 2.8, T.external);
      }
    }
    // Full orbit faintly, travelled orbit strongly.
    const allPts = rawPts.map((q) => [ox + q[0] * scale, oy + q[1] * scale] as [number, number]);
    polyline(ctx, allPts, T.speed, 1.15, { alpha: 0.22, dash: [4, 4] });
    const travelled: Array<[number, number]> = [];
    for (let i = 0; i <= idx; i++) travelled.push(allPts[i]);
    polyline(ctx, travelled, T.speed, 2.2, { alpha: 0.75 });
    const laneCols = ["#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b"];
    for (let k = 0; k < 8; k++) {
      const head = Math.floor(((Math.max(0, Math.min(1, s.frac)) + k / 8) % 1) * (allPts.length - 1));
      const tail = Math.max(0, head - Math.max(8, Math.floor(allPts.length * 0.035)));
      if (head > tail) polyline(ctx, allPts.slice(tail, head + 1), laneCols[k % laneCols.length], 1.6, { alpha: 0.7 });
      const p = allPts[head];
      dot(ctx, p[0], p[1], k === 0 ? 5.8 : 3.8, k === 0 ? T.external : laneCols[k % laneCols.length], T.paper);
    }
    // Live parameter card: local magnetic field at the particle position.
    const zNow = r.z_mm[idx] ?? 0;
    const bLocal = r.b0_t * (1 + (r.mirror_ratio - 1) * Math.pow(zNow / Math.max(1e-9, r.length_mm), 2));
    const lines = [
      `B_0=${(r.b0_t * 1e3).toFixed(0)}\\,\\text{mT},\\quad R_m=${r.mirror_ratio.toFixed(1)}`,
      `z=${zNow.toFixed(2)}\\,\\text{mm},\\quad B(z)=${(bLocal * 1e3).toFixed(1)}\\,\\text{mT}`,
      r.trapped ? `\\text{捕获：镜点 }z_m=${Math.abs(r.mirror_z_mm).toFixed(1)}\\,\\text{mm}` : "\\text{损失锥内：可逃逸}",
    ];
    const cw = 356, ch = 26 + lines.length * 21 + 8;
    ctx.save(); ctx.fillStyle = "rgba(255,255,255,0.86)";
    ctx.beginPath(); ctx.roundRect(14, 12, cw, ch, 9); ctx.fill(); ctx.restore();
    drawStageMath(ctx, "\\text{参数扫描 · 粒子位置 }z", 26, 28, { size: 13, color: T.ink, baseline: "middle" });
    for (let i = 0; i < lines.length; i++) drawStageMath(ctx, lines[i], 26, 50 + i * 21, { size: 12.5, color: i === 1 ? T.speed : (lines.length === 3 && i === 2 ? (r.trapped ? T.body : T.error) : T.body), baseline: "middle" });
    drawStageMath(ctx, "\\text{横向尺度已放大}", W - 16, H - 10, { size: 12, color: T.muted, align: "right" });
  },
  charts(r, s, T) {
    const idx = Math.max(0, Math.min(r.time_us.length - 1, Math.floor(Math.max(0, Math.min(1, s.frac)) * (r.time_us.length - 1))));
    const upto = Math.max(2, idx + 1);
    const z = [{ x: r.time_us, y: r.z_mm, color: T.speed, width: 1.6 }];
    const xy = [
      { x: r.time_us, y: r.x_mm, color: T.external, width: 1.2, label: "$x$" },
      { x: r.time_us, y: r.y_mm, color: T.energy, width: 1.2, label: "$y$" },
    ];
    const orbit = [{ x: r.x_mm, y: r.y_mm, color: T.speed, width: 1.7 }];
    const pad = { l: 50, r: 12, t: 12, b: 50 };
    return [
      { title: "磁场中质子 z 方向反弹", hint: "显示至当前时刻的演化曲线", series: revealSeries(z, upto), opts: { xLabel: "t\\,/\\,\\text{\\mu s}", yLabel: "z\\,/\\,\\text{mm}", legend: false, markerX: r.time_us[idx], xMin: 0, xMax: 30, tickCount: 4, pad } },
      { title: "横向回旋坐标", hint: "显示至当前时刻的演化曲线", series: revealSeries(xy, upto), opts: { xLabel: "t\\,/\\,\\text{\\mu s}", yLabel: "x,\\,y\\,/\\,\\text{mm}", legend: true, markerX: r.time_us[idx], xMin: 0, xMax: 30, tickCount: 4, legendPos: "tl", pad: { l: 50, r: 12, t: 34, b: 50 } } },
      { title: "$x$-$y$ 回旋轨迹", hint: "显示至当前时刻的演化曲线", series: revealSeries(orbit, upto), opts: { xLabel: "x\\,/\\,\\text{mm}", yLabel: "y\\,/\\,\\text{mm}", legend: false, markerX: r.x_mm[idx], markerY: r.y_mm[idx], equalAxis: true, tickCount: 4, pad: { l: 56, r: 12, t: 12, b: 50 } } },
    ];
  },
  readouts(r) {
    return [{ label: "损失锥角", value: r.loss_cone_angle_deg.toFixed(2), unit: "°", accent: true }, { label: "状态", value: r.trapped ? "捕获" : "损失锥内/可逃逸", unit: "" }, { label: "最大轴向位移", value: r.mirror_z_mm.toFixed(2), unit: "mm" }, { label: "理论镜点", value: Number.isFinite(r.mirror_z_analytic_mm) ? r.mirror_z_analytic_mm.toFixed(2) : "无", unit: Number.isFinite(r.mirror_z_analytic_mm) ? "mm" : "" }, { label: "磁矩相对漂移", value: `${(r.mu_drift_rel * 100).toFixed(3)} %`, unit: "" }, { label: "能量相对漂移", value: sciLabel(r.energy_drift_rel,2), unit: "" }];
  },
  cursorLabel: (r, f) => { const idx = Math.max(0, Math.min(r.z_mm.length - 1, Math.floor(Math.max(0, Math.min(1, f)) * (r.z_mm.length - 1)))); const z = r.z_mm[idx]; const b = r.b0_t * (1 + (r.mirror_ratio - 1) * Math.pow(z / Math.max(1e-9, r.length_mm), 2)); return `$z=${z.toFixed(1)}\\ \\text{mm}$`; },
};
