import { runModel } from "../../models";
import type { EddyResult } from "../../models/types";
import { sciLabel } from "../sci";
import { revealScan, revealSeries } from "../chart";
import { drawStageMath } from "../mathText";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
import { cam3, slab3, arrow3, dot3, groundGrid3, line3 } from "./spin3d";

const ticks = (lo: number, hi: number, n: number) => Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));

function interpArr(xs: number[], ys: number[], x: number): number {
  if (!xs.length || !ys.length) return 0;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let lo = 0, hi = xs.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
  const f = (x - xs[lo]) / Math.max(1e-12, xs[hi] - xs[lo]);
  return ys[lo] * (1 - f) + ys[hi] * f;
}

export const eddyCurrentAdapter: ViewAdapter<EddyResult> = {
  duration: 3, defaultMode: "excitation",
  modes: [],
  run: (p) => runModel("eddy", { voltage_v: p.voltage_v, turns: p.turns, resistance_ohm: p.resistance_ohm, inductance_h: p.inductance_h, gap_mm: p.gap_mm, sigma_ms_m: p.sigma_ms_m, thickness_mm: p.thickness_mm, frequency_hz: p.frequency_hz }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const cam = cam3([24, 19, -84], [0, 0, 0], Math.min(W * 1.22, H * 1.72), W, H);
    // ---------- RL excitation: true 3-D electromagnet + live current state ----------
    if (s.mode === "excitation") {
      const iN = indexAt(r.current_a.length, s.frac), iNow = r.current_a[iN];
      const iNorm = Math.max(0, Math.min(1.15, iNow / Math.max(1e-12, r.current_ss_a)));
      const phase = s.frac * Math.PI * 2 * 5;
      groundGrid3(ctx, cam, -13.5, -30, 30, -12, 12, 9, 5);
      // C-shaped laminated iron core: left limb, top/bottom yokes, right limb.
      const ironF = "rgba(95,105,120,0.72)", ironS = "rgba(60,70,85,0.78)", ironT = "rgba(150,160,175,0.72)", ironEdge = "rgba(35,42,52,0.9)";
      slab3(ctx, cam, -16, -10.5, -9, 9, -4.5, 4.5, ironF, ironS, ironT, ironEdge);
      slab3(ctx, cam, 9, 14.5, -9, 9, -4.5, 4.5, ironF, ironS, ironT, ironEdge);
      slab3(ctx, cam, -16, 14.5, 9, 13.5, -4.5, 4.5, ironF, ironS, ironT, ironEdge);
      slab3(ctx, cam, -16, 14.5, -13.5, -9, -4.5, 4.5, ironF, ironS, ironT, ironEdge);
      // Aluminum work-piece on the right pole across the air gap.
      const gapW = 0.7 + 0.18 * Math.min(3, r.gap_mm);
      const xPlate = 14.5 + gapW;
      const pThick = Math.max(1.0, Math.min(3.6, r.thickness_mm * 0.32));
      slab3(ctx, cam, xPlate, xPlate + pThick, -7.2, 7.2, -7.2, 7.2, "rgba(175,195,215,0.55)", "rgba(120,145,175,0.62)", "rgba(215,228,242,0.58)", "rgba(95,115,140,0.8)");
      // Excitation coil around the left limb: 9 elliptical 3-D turns in x-z planes.
      for (let k = 0; k < 9; k++) {
        const yy = -5.8 + k * 1.45;
        const pts: Array<[number, number, number]> = [];
        for (let a = 0; a <= 40; a++) {
          const th = (a / 40) * Math.PI * 2;
          pts.push([-13.2 + 4.6 * Math.cos(th), yy, 5.0 * Math.sin(th)]);
        }
        ctx.save(); ctx.strokeStyle = T.external; ctx.lineWidth = 2.0; ctx.globalAlpha = 0.16 + 0.78 * iNorm;
        ctx.beginPath();
        pts.forEach((pt, j) => { const q = cam(pt); if (j === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); });
        ctx.stroke(); ctx.restore();
        if (iNorm > 0.02) {
          const th = phase + k * 0.55;
          dot3(ctx, cam, [-13.2 + 4.6 * Math.cos(th), yy, 5.0 * Math.sin(th)], 2.5, T.external, 3, T.paper);
        }
      }
      // Flux path around the iron loop: glowing beads follow the core centreline.
      const loop: Array<[number, number, number]> = [
        [-13.2, -7.5, 0], [-13.2, 8.0, 0], [-11.0, 11.2, 0], [11.5, 11.2, 0],
        [11.7, 8.0, 0], [11.7, -8.0, 0], [11.0, -11.2, 0], [-11.0, -11.2, 0], [-13.2, -8.0, 0],
      ];
      polyline(ctx, loop.map((p) => cam(p)), `rgba(31,119,180,${0.18 + 0.45 * iNorm})`, 2.2);
      for (let k = 0; k < 7; k++) {
        const tt = (((k / 7 + s.frac * 1.4) % 1) + 1) % 1;
        const segF = tt * (loop.length - 1), i0 = Math.floor(segF), fr = segF - i0;
        const A = loop[i0], B = loop[Math.min(loop.length - 1, i0 + 1)];
        const pt: [number, number, number] = [A[0] + (B[0] - A[0]) * fr, A[1] + (B[1] - A[1]) * fr, 0.2];
        dot3(ctx, cam, pt, 2.6, T.speed, 4 * iNorm);
      }
      // Eddy loops on the plate face brighten with i(t).
      for (let k = 0; k < 3; k++) {
        const rr = 1.8 + k * 1.5, pts: Array<[number, number, number]> = [];
        for (let a = 0; a <= 36; a++) {
          const th = (a / 36) * Math.PI * 2;
          pts.push([xPlate + pThick + 0.12, rr * Math.sin(th), rr * Math.cos(th)]);
        }
        ctx.save(); ctx.strokeStyle = T.energy; ctx.lineWidth = 1.8; ctx.globalAlpha = 0.12 + 0.68 * iNorm;
        ctx.beginPath(); pts.forEach((pt, j) => { const q = cam(pt); if (j === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.stroke(); ctx.restore();
      }
      // Label air gap and live B_gap arrow.
      const gp0 = cam([14.5, 6.8, 8]), gp1 = cam([xPlate, 6.8, 8]);
      line3(ctx, cam, [14.5, 6.8, 8], [xPlate, 6.8, 8], T.error, 2.2);
      drawStageMath(ctx, "\\text{气隙}", (gp0[0] + gp1[0]) / 2, Math.min(gp0[1], gp1[1]) - 14, { size: 13, color: T.error, align: "center" });
      const bGapNow = r.b_gap_ss_t * Math.max(0, iNorm);
      // Live RL current card.
      const lines = [
        `i=${iNow.toFixed(3)}\\,\\text{A},\\quad i_\\infty=${r.current_ss_a.toFixed(3)}\\,\\text{A}`,
        `U=${r.voltage_v.toFixed(1)}\\,\\text{V},\\quad R=${r.resistance_ohm.toFixed(1)}\\,\\Omega,\ L=${(r.inductance_h * 1e3).toFixed(0)}\\,\\text{mH}`,
        `B_{\\text{gap}}=${(bGapNow * 1e3).toFixed(2)}\\,\\text{mT}`,
      ];
      const cw = 388, ch = 26 + lines.length * 21 + 8;
      ctx.save(); ctx.fillStyle = "rgba(255,255,255,0.86)";
      ctx.beginPath(); ctx.roundRect(14, 12, cw, ch, 9); ctx.fill(); ctx.restore();
      drawStageMath(ctx, "\\text{RL 励磁瞬态 · 电流 }i(t)", 26, 28, { size: 13, color: T.ink, baseline: "middle" });
      for (let i = 0; i < lines.length; i++) drawStageMath(ctx, lines[i], 26, 50 + i * 21, { size: 12.5, color: i === 0 ? T.external : (i === 2 ? T.speed : T.body), baseline: "middle" });
      drawStageMath(ctx, "\\text{电磁铁励磁}", W / 2, H - 12, { size: 13, color: T.muted, align: "center" });
      return;
    }
    // ---------- Diffusion: true 3-D aluminum slab with depth-parameter scan ----------
    if (s.mode === "diffusion") {
      const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * Math.max(0, Math.min(1, s.frac)));
      const p = s.frac * Math.PI * 2 * 2.5;
      const d = Math.max(1e-6, r.thickness_mm);
      const n = r.z_mm.length, bmax = Math.max(...r.field_amp_t, 1e-30), jmax = Math.max(...r.current_density_amp_a_m2, 1e-30);
      const XW = 6.0, YW = 7.0, ZW = 9.0;
      const wx = (zmm: number) => -XW + 2 * XW * ((zmm + d / 2) / d);
      groundGrid3(ctx, cam, -YW - 3.2, -14, 18, -13, 13, 6, 5);
      // Slab body.
      slab3(ctx, cam, -XW, XW, -YW, YW, -ZW, ZW, "rgba(150,175,205,0.30)", "rgba(95,125,160,0.40)", "rgba(195,215,235,0.32)", "rgba(80,105,135,0.65)");
      // Field entering from the left face.
      for (let k = 0; k < 3; k++) for (const yy of [-3.4, 0, 3.4]) for (const zz of [-4, 4]) {
        const alpha = 0.16 + 0.5 * Math.min(1, Math.abs(Math.cos(p + k * 0.4)));
        arrow3(ctx, cam, [-XW - 3 - k * 1.8, yy, zz], [-XW - 0.2 - k * 1.8, yy, zz], `rgba(31,119,180,${alpha})`, 1.25);
      }
      // Coloured diffusion map on the front face z = -ZW.
      for (let i = 0; i < n - 1; i++) {
        const x0 = wx(r.z_mm[i]), x1 = wx(r.z_mm[i + 1]);
        const strength = r.field_amp_t[i] / bmax;
        const phaseLag = -r.phase_lag_deg[i] * Math.PI / 180;
        const osc = 0.5 + 0.5 * Math.cos(p + phaseLag);
        const alpha = 0.06 + 0.45 * strength * (0.35 + 0.65 * osc);
        // vertical strips are drawn as thin quads below
        const q = cam;
        ctx.save(); ctx.fillStyle = `rgba(31,119,180,${alpha})`;
        const pA = q([x0, YW, -ZW - 0.04]), pB = q([x1, YW, -ZW - 0.04]), pC = q([x1, -YW, -ZW - 0.04]), pD = q([x0, -YW, -ZW - 0.04]);
        ctx.beginPath(); ctx.moveTo(pA[0], pA[1]); ctx.lineTo(pB[0], pB[1]); ctx.lineTo(pC[0], pC[1]); ctx.lineTo(pD[0], pD[1]); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      // Eddy-current loops at several depths (parallel to the slab surface).
      for (let qd = 0; qd < 6; qd++) {
        const i = Math.round(qd * (n - 1) / 5);
        const x = wx(r.z_mm[i]);
        const strength = Math.sqrt(r.current_density_amp_a_m2[i] / jmax);
        const phaseLag = -r.phase_lag_deg[i] * Math.PI / 180;
        const osc = 0.5 + 0.5 * Math.cos(p + phaseLag + Math.PI / 2);
        const ry = 1.6 + 3.6 * strength, rz = 2.2 + 5.0 * strength;
        const pts: Array<[number, number, number]> = [];
        for (let a = 0; a <= 36; a++) { const th = (a / 36) * Math.PI * 2; pts.push([x, ry * Math.sin(th), rz * Math.cos(th)]); }
        ctx.save(); ctx.strokeStyle = T.external; ctx.lineWidth = 2.0; ctx.globalAlpha = 0.14 + 0.66 * strength * (0.4 + 0.6 * osc);
        ctx.beginPath(); pts.forEach((pt, j) => { const q = cam(pt); if (j === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }); ctx.stroke(); ctx.restore();
      }
      // Parameter scanner: depth z through the plate thickness.
      const zScan = -d / 2 + d * (0.04 + 0.92 * u);
      const ratioNow = interpArr(r.z_mm, r.field_ratio, zScan);
      const jNow = interpArr(r.z_mm, r.current_density_amp_a_m2, zScan) / jmax;
      const xScan = wx(zScan);
      line3(ctx, cam, [xScan, -YW - 0.5, -ZW - 0.2], [xScan, YW + 0.5, -ZW - 0.2], "rgba(255,127,14,0.7)", 1.6);
      dot3(ctx, cam, [xScan, 0, -ZW - 0.25], 5.2, T.external, 10, T.paper);
      const lines = [
        `z=${zScan.toFixed(2)}\\,\\text{mm},\\quad |B|/B_s=${ratioNow.toFixed(3)}`,
        `J/J_{\\max}=${jNow.toFixed(3)}`,
        `\\delta=${r.skin_depth_mm.toFixed(3)}\\,\\text{mm},\\quad f=${r.frequency_hz.toFixed(0)}\\,\\text{Hz}`,
      ];
      const cw = 382, ch = 26 + lines.length * 21 + 8;
      ctx.save(); ctx.fillStyle = "rgba(255,255,255,0.86)";
      ctx.beginPath(); ctx.roundRect(14, 12, cw, ch, 9); ctx.fill(); ctx.restore();
      drawStageMath(ctx, "\\text{参数扫描 · 铝板内深度 }z", 26, 28, { size: 13, color: T.ink, baseline: "middle" });
      for (let i = 0; i < lines.length; i++) drawStageMath(ctx, lines[i], 26, 50 + i * 21, { size: 12.5, color: i === 0 ? T.speed : (i === 1 ? T.external : T.body), baseline: "middle" });
      drawStageMath(ctx, "\\text{交变磁场向铝板内部扩散}", W / 2, H - 12, { size: 13, color: T.muted, align: "center" });
      return;
    }
    // ---------- Loss: animated bar growth with the playback cursor ----------
    const p = r.skin_depth_mm > 0 ? Math.min(1, 0.1 + 0.9 * Math.log10(1 + r.power_per_area_w_m2 / 5e5) / 2.5) : 0.5;
    const box = plotBox(W, H, 66, 34, 24, 42), grow = Math.min(1, s.frac * 1.25), px = (v: number) => box.l + v * box.w;
    ctx.fillStyle = T.external; ctx.globalAlpha = 0.65; ctx.fillRect(px(0.15), box.t + box.h * (1 - p * grow), box.w * 0.7, box.h * p * grow); ctx.globalAlpha = 1;
    grid(ctx, box, T, 4, 4, ticks(0, 1, 4), ticks(0, 1, 4)); axisLabels(ctx, W, H, T, "\\text{相对损耗标尺}", "\\text{归一化功率}");
    drawStageMath(ctx, `P/A=${sciLabel(r.power_per_area_w_m2, 3)}\\,\\text{W/m}^2`, 16, 18, { size: 15, color: T.external });
  },

  charts(r, s, T) {
    const idx = Math.max(0, Math.min(r.rl_time_ms.length - 1, Math.floor(Math.max(0, Math.min(1, s.frac)) * (r.rl_time_ms.length - 1))));
    const ix = Math.max(0, Math.min(r.z_mm.length - 1, Math.floor(Math.max(0, Math.min(1, s.frac)) * (r.z_mm.length - 1))));
    const rl = [{ x: r.rl_time_ms, y: r.current_a, color: T.speed, width: 1.8 }];
    const diff = [{ x: r.z_mm, y: r.field_ratio, color: T.external, width: 1.8 }];
    const jmax = Math.max(1e-30, ...r.current_density_amp_a_m2);
    const lossProfile = [{ x: r.z_mm, y: r.current_density_amp_a_m2.map((j) => (j / jmax) ** 2), color: T.energy, width: 1.8 }];
    return [
      { title: "RL 励磁电流", hint: "显示至当前时刻的演化曲线", series: revealSeries(rl, Math.max(2, idx + 1)), opts: { xLabel: "t\\,/\\,\\text{ms}", yLabel: "i\\,/\\,\\text{A}", legend: false, markerX: r.rl_time_ms[idx], markerY: r.current_a[idx], textSize: 15, pad: { l: 74, r: 18, t: 14, b: 50 } } },
      { title: "铝板内磁场扩散", hint: "显示至当前扫描点的曲线", series: revealScan(diff, s.frac), opts: { xLabel: "z\\,/\\,\\text{mm}", yLabel: "B/B_s", legend: false, yMin: 0, markerX: r.z_mm[ix], textSize: 15, pad: { l: 74, r: 18, t: 14, b: 50 } } },
      { title: "涡流损耗密度分布", hint: "显示至当前扫描点的曲线", series: revealScan(lossProfile, s.frac), opts: { xLabel: "z\\,/\\,\\text{mm}", yLabel: "p/p_{\\max}", legend: false, yMin: 0, markerX: r.z_mm[ix], textSize: 15, pad: { l: 74, r: 18, t: 14, b: 50 } } },
    ];
  },
  readouts(r, state) {
    const idx = indexAt(r.current_a.length, state?.frac ?? 1);
    return [{ label: "当前励磁电流", value: r.current_a[idx].toFixed(3), unit: "A", accent: true }, { label: "稳态电流", value: r.current_ss_a.toFixed(3), unit: "A" }, { label: "时间常数 $\\tau$", value: (r.time_constant_s * 1e3).toFixed(2), unit: "ms" }, { label: "趋肤深度 $\\delta$", value: r.skin_depth_mm.toFixed(3), unit: "mm" }, { label: "中心屏蔽因子", value: r.shielding_factor.toFixed(4), unit: "" }, { label: "中心相位滞后", value: r.phase_lag_center_deg.toFixed(2), unit: "°" }, { label: "单位面积损耗", value: sciLabel(r.power_per_area_w_m2, 2), unit: "W/m²" }];
  },
  cursorLabel: (r, f) => {
    const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * Math.max(0, Math.min(1, f)));
    const d = Math.max(1e-6, r.thickness_mm);
    const z = -d / 2 + d * (0.04 + 0.92 * u);
    return `$z=${z.toFixed(2)}\\,\\text{mm}$`;
  },
};
