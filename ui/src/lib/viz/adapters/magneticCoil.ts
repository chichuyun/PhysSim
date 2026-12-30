import { runModel } from "../../models";
import type { CoilResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawStageMath } from "../mathText";
import type { ViewAdapter } from "../stage";
import { cam3, line3, arrow3, dot3, groundGrid3 } from "./spin3d";

function interp(xs: number[], ys: number[], x: number): number {
  if (!xs.length || !ys.length) return 0;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let lo = 0, hi = xs.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
  const f = (x - xs[lo]) / Math.max(1e-12, xs[hi] - xs[lo]);
  return ys[lo] * (1 - f) + ys[hi] * f;
}

export const magneticCoilAdapter: ViewAdapter<CoilResult> = {
  duration: 3.2, defaultMode: "loop",
  timeLabel: "轴向探测位置扫描",
  modes: [{ id: "loop", label: "载流圆环" }, { id: "solenoid", label: "螺线管" }],
  run: (p) => runModel("coil", { current_a: p.current_a, loop_radius_mm: p.loop_radius_mm, solenoid_length_mm: p.solenoid_length_mm, turns: p.turns, axis_samples: p.axis_samples, grid_n: p.grid_n }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * Math.max(0, Math.min(1, s.frac)));
    const pScan = 2 * u - 1;
    const dir = r.current_a >= 0 ? 1 : -1;
    const phase = s.frac * Math.PI * 2 * 3;
    const cam = cam3([26, 23, -98], [2, 0, 0], Math.min(W * 1.72, H * 2.0), W, H);
    const K = 0.26;
    const xL = -23, Rl = Math.max(3.5, Math.min(10, r.loop_radius_mm * K * 0.82));
    const solL = Math.max(8, Math.min(28, r.solenoid_length_mm * K));
    const xS0 = 2, xS1 = xS0 + solL, xSc = (xS0 + xS1) / 2;
    const Rs = Math.max(3.6, Math.min(7.2, solL * 0.24));
    groundGrid3(ctx, cam, -13.5, -33, 36, -14, 14, 10, 6);
    // Tilted reference axis through both objects.
    line3(ctx, cam, [-34, 0, 0], [37, 0, 0], "rgba(120,135,155,0.35)", 1.0, [5, 4]);

    // ---- True 3-D circular loop in the y-z plane ----
    const loopPts: Array<[number, number, number]> = [];
    for (let i = 0; i <= 72; i++) { const a = (i / 72) * Math.PI * 2; loopPts.push([xL, Rl * Math.sin(a), Rl * Math.cos(a)]); }
    ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = T.external; ctx.lineWidth = 4.4;
    ctx.beginPath();
    loopPts.forEach((pt, i) => { const q = cam(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); });
    ctx.stroke(); ctx.restore();
    // Secondary highlight to give the conductor a rounded 3D look.
    ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i <= 72; i++) { const a = (i / 72) * Math.PI * 2; const q = cam([xL, Rl * 0.93 * Math.sin(a), Rl * 0.93 * Math.cos(a)]); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }
    ctx.stroke(); ctx.restore();
    for (let k = 0; k < 8; k++) {
      const a = dir * phase + (k / 8) * Math.PI * 2;
      dot3(ctx, cam, [xL, Rl * Math.sin(a), Rl * Math.cos(a)], 3.1, T.external, 6, T.paper);
    }
    // Loop axial field arrows growing from the centre.
    for (let k = 0; k < 5; k++) {
      const xa = xL - 6 + k * 3.0;
      arrow3(ctx, cam, [xa - 1.4 * dir, 0, 0], [xa + 1.4 * dir, 0, 0], "rgba(31,119,180,0.75)", 1.6);
    }
    drawStageMath(ctx, "\\vec B", cam([xL - 8 * dir, 1.8, 0])[0], cam([xL - 8 * dir, 1.8, 0])[1], { size: 18, color: T.speed });
    const lpTag = cam([xL, -Rl - 2.4, 0]);
    drawStageMath(ctx, `\\text{载流圆环 }R=${r.loop_radius_mm.toFixed(0)}\\,\\text{mm}`, lpTag[0], lpTag[1], { size: 13.5, color: T.body, align: "center" });

    // ---- True 3-D helical solenoid along x ----
    const visTurns = Math.max(6, Math.min(18, Math.round(r.turns)));
    ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = T.external; ctx.lineWidth = 2.0; ctx.globalAlpha = 0.92;
    const Ns = visTurns * 28;
    ctx.beginPath();
    for (let i = 0; i <= Ns; i++) {
      const t = i / Ns, x = xS0 + t * solL, a = t * Math.PI * 2 * visTurns;
      const q = cam([x, Rs * Math.sin(a), Rs * Math.cos(a)]);
      if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
    }
    ctx.stroke(); ctx.restore();
    // Soft translucent bore shading at the two ends.
    for (const xe of [xS0, xS1]) {
      const ring: Array<[number, number]> = [];
      for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; ring.push(cam([xe, Rs * Math.sin(a), Rs * Math.cos(a)])); }
      ctx.save(); ctx.strokeStyle = "rgba(148,163,184,0.35)"; ctx.lineWidth = 1.1; ctx.setLineDash([4, 4]); ctx.beginPath();
      ring.forEach((q, i) => i === 0 ? ctx.moveTo(q[0], q[1]) : ctx.lineTo(q[0], q[1])); ctx.stroke(); ctx.restore();
    }
    for (let k = 0; k < 6; k++) {
      const t = ((phase * 0.05 + k / 6) % 1 + 1) % 1;
      const x = xS0 + t * solL, a = t * Math.PI * 2 * visTurns;
      dot3(ctx, cam, [x, Rs * Math.sin(a), Rs * Math.cos(a)], 2.5, T.external, 0, T.paper);
    }
    for (let k = 0; k < 5; k++) {
      const xx = xS0 + 2 + k * (solL - 4) / 4;
      arrow3(ctx, cam, [xx, 0, 0], [xx + 3.2 * dir, 0, 0], "rgba(31,119,180,0.75)", 1.7);
    }
    const stTag = cam([xSc, -Rs - 2.5, 0]);
    drawStageMath(ctx, `\\text{螺线管 }L=${r.solenoid_length_mm.toFixed(0)}\\,\\text{mm},\\ N=${r.turns}`, stTag[0], stTag[1], { size: 13.5, color: T.body, align: "center" });

    // ---- Parameter scan along the two axes (probe position z) ----
    const lmax = r.loop_axis_z_mm[r.loop_axis_z_mm.length - 1];
    const zL = pScan * lmax * 0.92;
    const BzL = interp(r.loop_axis_z_mm, r.loop_axis_bz_t, zL);
    const lxProbe = xL + (zL / Math.max(1e-9, lmax)) * 10;
    dot3(ctx, cam, [lxProbe, 0, 0], 4.8, T.external, 10, T.paper);
    const smax = r.solenoid_axis_z_mm[r.solenoid_axis_z_mm.length - 1];
    const zS = pScan * smax * 0.92;
    const BzS = interp(r.solenoid_axis_z_mm, r.solenoid_axis_bz_t, zS);
    const sxProbe = xSc + (zS / Math.max(1e-9, smax)) * (solL * 0.5 + 4.5);
    dot3(ctx, cam, [sxProbe, 0, 0], 4.8, T.external, 10, T.paper);
    // Dashed guide drops from each probe to the axis.
    line3(ctx, cam, [lxProbe, 0, 0], [lxProbe, -0.1, 0], T.external, 1.0);
    line3(ctx, cam, [sxProbe, 0, 0], [sxProbe, -0.1, 0], T.external, 1.0);

    // Live parameter card.
    const lines = [
      `I=${r.current_a.toFixed(1)}\\,\\text{A},\\quad \\text{圆环轴 }z=${zL.toFixed(1)}\\,\\text{mm}`,
      `B_{z,\\text{loop}}=${(BzL * 1e3).toFixed(3)}\\,\\text{mT}`,
      `\\text{螺线管轴 }z=${zS.toFixed(1)}\\,\\text{mm},\\ B_{z,\\text{sol}}=${(BzS * 1e3).toFixed(3)}\\,\\text{mT}`,
    ];
    const cw = 388, ch = 26 + lines.length * 21 + 8;
    ctx.save(); ctx.fillStyle = "rgba(255,255,255,0.86)";
    ctx.beginPath(); ctx.roundRect(14, 12, cw, ch, 9); ctx.fill(); ctx.restore();
    drawStageMath(ctx, "\\text{参数扫描 · 轴向探测位置 }z", 26, 28, { size: 13, color: T.ink, baseline: "middle" });
    for (let i = 0; i < lines.length; i++) drawStageMath(ctx, lines[i], 26, 50 + i * 21, { size: 12.5, color: i === 1 ? T.speed : T.body, baseline: "middle" });
    drawStageMath(ctx, "\\text{载流圆环与螺线管}", W / 2, H - 12, { size: 13, color: T.muted, align: "center" });
  },
  charts(res, state, T) {
    const frac = Math.max(0, Math.min(1, state?.frac ?? 0));
    const sol = state?.mode === "solenoid";
    const xs: number[] = (sol ? res.solenoid_axis_z_mm : res.loop_axis_z_mm) ?? [];
    const ys: number[] = ((sol ? res.solenoid_axis_bz_t : res.loop_axis_bz_t) ?? []).map((v: number) => v * 1e3);
    if (xs.length < 2) return [] as any;
    const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * frac), pScan = 2 * u - 1;
    const zNow = pScan * xs[xs.length - 1] * 0.92;
    const cut = Math.max(1, Math.round(frac * (xs.length - 1)));
    let vMin = Math.min(0, ...ys), vMax = Math.max(0, ...ys);
    const padV = Math.max(0.05, (vMax - vMin) * 0.12); vMin -= padV; vMax += padV;
    const series: any[] = [];
    if (!sol) {
      const ana = (res.loop_axis_analytic_t ?? []).map((v: number) => v * 1e3);
      series.push({ x: xs, y: ys, color: T.speed, width: 2.4, alpha: 0.24 });
      if (ana.length === xs.length) series.push({ x: xs, y: ana, color: T.external, width: 1.6, dash: true, label: "解析解" });
      series.push({ x: xs.slice(0, cut + 1), y: ys.slice(0, cut + 1), color: T.speed, width: 1.8, label: "数值解" });
    } else {
      series.push({ x: xs, y: ys, color: T.external, width: 2.4, alpha: 0.24 });
      series.push({ x: xs.slice(0, cut + 1), y: ys.slice(0, cut + 1), color: T.external, width: 1.8 });
    }
    return [{
      title: sol ? "有限长螺线管轴线磁场" : "圆环轴线磁场", hint: "沿轴线扫描",
      series,
      opts: {
        xLabel: "z\\,/\\,\\text{mm}", yLabel: "B_z\\,/\\,\\text{mT}",
        legend: !sol, legendPos: "tr", xMin: xs[0], xMax: xs[xs.length - 1], yMin: vMin, yMax: vMax, markerX: zNow, textSize: 15, pad: { l: 72, r: 16, t: 14, b: 48 },
      },
    }] as any;
  },
  readouts(r, state) {
    if (state?.mode === "solenoid") {
      return [{ label: "螺线管中心 $B_z$", value: (r.solenoid_center_bz_t * 1e3).toFixed(4), unit: "mT", accent: true }, { label: "理想长螺线管", value: (r.solenoid_ideal_bz_t * 1e3).toFixed(4), unit: "mT" }, { label: "螺线管长度", value: r.solenoid_length_mm.toFixed(0), unit: "mm" }, { label: "匝数", value: String(r.turns), unit: "匝" }, { label: "电流", value: r.current_a.toFixed(1), unit: "A" }, { label: "二维场图网格", value: `${r.grid_n}x${r.grid_n}`, unit: "" }];
    }
    return [{ label: "圆环中心 $B_z$", value: (r.loop_center_bz_t * 1e3).toFixed(4), unit: "mT", accent: true }, { label: "圆环半径", value: r.loop_radius_mm.toFixed(0), unit: "mm" }, { label: "圆环数值相对误差", value: sciLabel(r.loop_center_quadrature_rel_error, 2), unit: "" }, { label: "电流", value: r.current_a.toFixed(1), unit: "A" }, { label: "二维场图网格", value: `${r.grid_n}x${r.grid_n}`, unit: "" }];
  },
  cursorLabel: (r, f, mode) => {
    const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * Math.max(0, Math.min(1, f))), p = 2 * u - 1;
    const zL = p * r.loop_axis_z_mm[r.loop_axis_z_mm.length - 1] * 0.92;
    const zS = p * r.solenoid_axis_z_mm[r.solenoid_axis_z_mm.length - 1] * 0.92;
    const z = mode === "solenoid" ? zS : zL;
    return `$z=${z.toFixed(1)}\\,\\text{mm}$`;
  },
};
