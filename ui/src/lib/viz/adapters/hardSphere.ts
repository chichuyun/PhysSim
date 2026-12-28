import { runModel } from "../../models";
import type { HardSphereResult } from "../../models/types";
import { drawMath } from "../mathText";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
import { buildMaxwellRelaxation, type MaxwellRelaxation } from "../maxwellRelax";
const cache = new WeakMap<object, MaxwellRelaxation>();
function relax(res: HardSphereResult): MaxwellRelaxation { let r = cache.get(res); if (!r) { r = buildMaxwellRelaxation(res.temperature_k, res.particles, res.packing_fraction); cache.set(res, r); } return r; }
const ticks = (lo: number, hi: number, n: number) => Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
function speedColor(sp: number, v0: number, alpha = 1): string { const q = Math.max(0, Math.min(1.4, sp / v0)); const hue = 225 - 225 * Math.min(1, q / 1.45); return `hsla(${hue.toFixed(0)},82%,52%,${alpha})`; }
export const hardSphereAdapter: ViewAdapter<HardSphereResult> = {
  duration: 8.0, defaultMode: "molecules",
  modes: [{ id: "molecules", label: "3D 碰撞弛豫" }, { id: "speed", label: "速率分布演化" }],
  run: (p) => runModel("hard_sphere", { temperature_k: p.temperature_k, packing_fraction: p.packing_fraction, particles: p.particles, collisions: p.collisions }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const r = relax(res), idx = indexAt(r.times_us.length, state.frac);
    if (state.mode === "speed") {
      const box = plotBox(W, H, 70, 40, 26, 62); const vmax = r.bins[r.bins.length - 1] * 1.04, ymax = Math.max(...r.hist_frames.subarray(idx * r.bins.length, (idx + 1) * r.bins.length), ...r.theory) * 1.16;
      grid(ctx, box, T, 4, 4, ticks(0, vmax, 4), ticks(0, ymax, 4)); axisLabels(ctx, W, H, T, "v\\,/\\,(\\mathrm{m/s})", "\\mathrm{pdf}\\,/\\,(\\mathrm{s/m})");
      const dv = r.bins[1] - r.bins[0], bw = dv / vmax * box.w;
      for (let j = 0; j < r.bins.length; j++) { const x = box.l + r.bins[j] / vmax * box.w, hgt = r.hist_frames[idx * r.bins.length + j] / ymax * box.h; ctx.save(); ctx.fillStyle = speedColor(r.bins[j], r.v0, .72); ctx.fillRect(x - bw * .46, box.t + box.h - hgt, Math.max(1, bw * .92), hgt); ctx.restore(); }
      // Theoretical 3-D Maxwell–Boltzmann speed distribution: 4π(m/2πkT)^(3/2) v² exp(-mv²/2kT).
      ctx.save(); ctx.strokeStyle = T.external; ctx.lineWidth = 2.5; ctx.setLineDash([7, 4]); ctx.beginPath(); r.bins.forEach((v, j) => { const y = box.t + (1 - r.theory[j] / ymax) * box.h; if (j === 0) ctx.moveTo(box.l + v / vmax * box.w, y); else ctx.lineTo(box.l + v / vmax * box.w, y); }); ctx.stroke(); ctx.restore();
      drawMath(ctx, `t=${r.times_us[idx].toFixed(2)}\\,\\mu\\mathrm{s},\\quad \\text{碰撞 }${r.collisions[idx].toFixed(0)}`, box.l, 22, { size: 14, color: T.body });
      drawMath(ctx, `\\text{柱：瞬时模拟}\\quad \\text{虚线：三维 Maxwell 理论}`, box.l + box.w, 22, { size: 13, color: T.body, align: "right" });
      ctx.save(); ctx.fillStyle = T.external; ctx.font = `12px ${T.fontSong}`; ctx.textAlign = "center"; ctx.fillText("初态：全部粒子速率相同 δ(v−v0)", box.l + box.w * .5, box.t + box.h - 8); ctx.restore();
      return;
    }
    // ---------------- true 3-D perspective view of hard spheres ----------------
    const S = Math.min((W * .61) / 1.55, (H - 64) / 1.35), cx = W * .345, cy = H * .51, az = .68, el = .44, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
    const project = (x: number, y: number, z: number): { x: number; y: number; dep: number } => { const X = x - .5, Y = y - .5, Z = z - .5, u = X * ca - Y * sa, depth = (X * sa + Y * ca) * ce + Z * se; return { x: cx + u * S, y: cy - (Z * ce - (X * sa + Y * ca) * se) * S, dep: depth }; };
    const corners = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]] as Array<[number, number, number]>; const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
    ctx.save(); ctx.strokeStyle = T.border; ctx.lineWidth = 1.1; ctx.globalAlpha = .55; for (const [a, b] of edges) { const p = project(...corners[a]), q = project(...corners[b]); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); } ctx.restore();
    const order = Array.from({ length: r.N }, (_, i) => ({ i, dep: project(r.frames[(idx * r.N + i) * 3], r.frames[(idx * r.N + i) * 3 + 1], r.frames[(idx * r.N + i) * 3 + 2]).dep })).sort((a, b) => a.dep - b.dep);
    const rad = Math.max(3.8, r.radius_norm * S);
    for (const { i } of order) {
      const x = r.frames[(idx * r.N + i) * 3], y = r.frames[(idx * r.N + i) * 3 + 1], z = r.frames[(idx * r.N + i) * 3 + 2], p = project(x, y, z), sp = r.speed_frames[idx * r.N + i], c = speedColor(sp, r.v0), rr = rad * (.90 + .18 * (p.dep + .75));
      const g = ctx.createRadialGradient(p.x - rr * .33, p.y - rr * .38, rr * .08, p.x, p.y, rr); g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(.24, c); g.addColorStop(1, "rgba(20,35,55,.82)"); ctx.save(); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    ctx.save(); ctx.fillStyle = T.body; ctx.font = `13px ${T.fontSong}`; ctx.textAlign = "left"; ctx.fillText("三维硬球气体：相同速率出发 → 弹性碰撞 → 速率趋向 Maxwell 分布", 16, 20); ctx.fillText(`N=${r.N}，t=${r.times_us[idx].toFixed(2)} μs，累计碰撞 ${r.collisions[idx].toFixed(0)}`, 16, 39); ctx.restore();
    // Color scale for speed and live statistics at the right.
    const gx = W * .68, gy = H * .30, gw = Math.min(190, W * .22), gh = 12; const grad = ctx.createLinearGradient(gx, 0, gx + gw, 0); for (let q = 0; q <= 1.45; q += .05) grad.addColorStop(q / 1.45, speedColor(q * r.v0, r.v0)); ctx.save(); ctx.fillStyle = grad; ctx.beginPath(); ctx.roundRect(gx, gy, gw, gh, 4); ctx.fill(); ctx.strokeStyle = T.border; ctx.lineWidth = 1; ctx.stroke(); ctx.restore(); ctx.save(); ctx.fillStyle = T.body; ctx.font = `12px ${T.fontSong}`; ctx.fillText("速率：慢", gx, gy - 10); ctx.textAlign = "right"; ctx.fillText("快", gx + gw, gy - 10); ctx.fillStyle = T.body; ctx.textAlign = "left"; ctx.font = `13px ${T.fontSong}`; ctx.fillText("初态：δ(v−v0)", gx, gy + 44); ctx.fillText(`当前 <v> = ${r.mean_speed[idx].toFixed(1)} m/s`, gx, gy + 68); ctx.fillText(`理论 Maxwell <v> = ${r.theory_mean.toFixed(1)} m/s`, gx, gy + 92); ctx.fillText(`v_rms = ${r.rms_speed[idx].toFixed(1)} m/s(守恒)`, gx, gy + 116); ctx.fillText("切换“速率分布演化”查看直方图回归", gx, gy + 148); ctx.restore();
  },
  charts(res, state, T) {
    const r = relax(res), idx = indexAt(r.times_us.length, state.frac);
    const hist = Array.from(r.hist_frames.subarray(idx * r.bins.length, (idx + 1) * r.bins.length));
    return [
      { title: "三维 Maxwell 速率分布演化", series: [{ x: r.bins, y: hist, color: T.speed, width: 1.8, label: "碰撞模拟" }, { x: r.bins, y: r.theory, color: T.external, width: 1.7, dash: true, label: "理论 Maxwell" }], opts: { xLabel: "v\\,/\\,(\\mathrm{m/s})", yLabel: "\\mathrm{pdf}", legend: true } },
      { title: "平均速率随碰撞趋向 Maxwell 理论值", series: [{ x: r.times_us, y: r.mean_speed, color: T.speed, width: 1.8, label: "模拟 <v>" }, { x: r.times_us, y: r.times_us.map(() => r.theory_mean), color: T.external, width: 1.5, dash: true, label: "三维 Maxwell" }], opts: { xLabel: "t\\,/\\,\\mu\\mathrm{s}", yLabel: "\\langle v\\rangle\\,/\\,(\\mathrm{m/s})", legend: true, markerX: r.times_us[idx], markerY: r.mean_speed[idx] } },
    ];
  },
  readouts(res, state) {
    const r = relax(res), idx = indexAt(r.times_us.length, state.frac);
    return [
      { label: "当前平均速率 <v>", value: r.mean_speed[idx].toFixed(1), unit: "m/s", accent: true },
      { label: "三维 Maxwell 理论 <v>", value: r.theory_mean.toFixed(1), unit: "m/s" },
      { label: "均方根速率 v_rms", value: r.rms_speed[idx].toFixed(1), unit: "m/s" },
      { label: "初态 / 目标温度", value: `${res.temperature_k.toFixed(0)} K`, unit: "" },
      { label: "累计硬球碰撞", value: r.collisions[idx].toFixed(0), unit: "次" },
      { label: "粒子数 / 体积分数", value: `${r.N} / ${(res.packing_fraction).toFixed(2)}`, unit: "" },
    ];
  },
  cursorLabel: (res, frac) => { const r = relax(res), idx = indexAt(r.times_us.length, frac); return `$t = ${r.times_us[idx].toFixed(2)}\\ \\mu\\mathrm{s}$`; },
};
