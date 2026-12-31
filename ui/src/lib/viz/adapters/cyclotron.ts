import { runModel } from "../../models";
import type { CyclotronResult } from "../../models/types";
import { drawStageMath } from "../mathText";
import { sciLabel } from "../sci";
import { revealScan, revealSeries } from "../chart";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
import { axisStep } from "../axisTicks";
const ticks = (lo: number, hi: number, n: number) => Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
export const cyclotronAdapter: ViewAdapter<CyclotronResult> = {
  duration: 4, defaultMode: "helix",
  modes: [{ id: "helix", label: "螺旋轨迹" }, { id: "circle", label: "回旋截面" }, { id: "scan", label: "速度扫描" }],
  run: (p) => runModel("cyclotron", { field_t: p.field_t, v_perp_1e6: p.v_perp_1e6, v_parallel_1e6: p.v_parallel_1e6, turns: p.turns, steps_per_turn: p.steps_per_turn }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 64, 34, 24, 42), idx = indexAt(r.x_mm.length, s.frac);
    if (s.mode === "scan") {
      const vmax = r.scan_v_perp_m_s[r.scan_v_perp_m_s.length - 1] * 1e-6, rmax = Math.max(...r.scan_radius_mm) * 1.1;
      grid(ctx, box, T, 4, 4, ticks(r.scan_v_perp_m_s[0] * 1e-6, vmax, 4), ticks(0, rmax, 4)); axisLabels(ctx, W, H, T, "v_\\perp\\,/\\,(10^6\\,m/s)", "r\\,/\\,mm");
      const scanPts: Array<[number, number]> = r.scan_v_perp_m_s.map((v: number, i: number) => [box.l + ((v * 1e-6 - r.scan_v_perp_m_s[0] * 1e-6) / (vmax - r.scan_v_perp_m_s[0] * 1e-6)) * box.w, box.t + (1 - r.scan_radius_mm[i] / rmax) * box.h]);
      const cut = Math.max(2, Math.min(scanPts.length, Math.floor(Math.max(0, Math.min(1, s.frac)) * (scanPts.length - 1)) + 1));
      polyline(ctx, scanPts, T.speed, 4.0, { alpha: 0.16 });
      polyline(ctx, scanPts.slice(0, cut), T.speed, 2.0);
      dot(ctx, scanPts[cut - 1][0], scanPts[cut - 1][1], 5.0, T.external, T.paper);
      drawStageMath(ctx, "r\\propto v_\\perp,\\quad T_c\\ \\text{与速度无关}", 16, 18, { size: 15, color: T.body }); return;
    }
    // Field-parameter scan: the magnetic field B is swept between 0.65 B0
    // and 1.50 B0; the whole helix scales as 1/B (R and pitch both ∝ 1/B).
    const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * Math.max(0, Math.min(1, s.frac)));
    const bScale = 1, bLive = r.field_t, factor = 1, fMax = 1;
    const xl = r.x_mm.map((v: number) => v * factor), yl = r.y_mm.map((v: number) => v * factor), zl = r.z_mm.map((v: number) => v * factor);
    const xmin = Math.min(...r.x_mm, ...r.y_mm, 0) * 1.1 * factor, xmax = Math.max(...r.x_mm, ...r.y_mm, 0) * 1.1 * factor || 1;
    if (s.mode === "helix") {
      // True three-dimensional perspective of the helix with a fixed camera
      // range so the trajectory visibly expands/contracts with B.
      const zlo = 0, zhi = Math.max(...r.z_mm) * fMax;
      const rad = Math.max(...r.x_mm.map(Math.abs), ...r.y_mm.map(Math.abs), r.radius_mm, 1e-6) * 1.12 * fMax;
      const az = -0.62, el = 0.38, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
      const roll = 1.28, cro = Math.cos(roll), sro = Math.sin(roll);
      const raw = (x: number, y: number, z: number): [number, number] => { const uu = x * ca - y * sa, v = -(z - zlo) * ce + (x * sa + y * ca) * se; return [uu * cro - v * sro, uu * sro + v * cro]; };
      let rx0 = Infinity, rx1 = -Infinity, ry0 = Infinity, ry1 = -Infinity;
      const rawFixed: Array<[number, number]> = [];
      for (let i = 0; i < r.x_mm.length; i++) { const q = raw(r.x_mm[i], r.y_mm[i], r.z_mm[i] * fMax); rawFixed.push(q); rx0 = Math.min(rx0, q[0]); rx1 = Math.max(rx1, q[0]); ry0 = Math.min(ry0, q[1]); ry1 = Math.max(ry1, q[1]); }
      for (let a2 = 0; a2 < 360; a2 += 30) { const q = raw(rad * Math.cos(a2 * Math.PI / 180), rad * Math.sin(a2 * Math.PI / 180), zlo); rx0 = Math.min(rx0, q[0]); rx1 = Math.max(rx1, q[0]); ry0 = Math.min(ry0, q[1]); ry1 = Math.max(ry1, q[1]); }
      const scale = Math.min((W - 112) / Math.max(1e-9, rx1 - rx0), (H - 84) / Math.max(1e-9, ry1 - ry0));
      const ox = W / 2 - ((rx0 + rx1) / 2) * scale, oy = H / 2 + 6 - ((ry0 + ry1) / 2) * scale;
      const project = (x: number, y: number, z: number): [number, number] => { const q = raw(x, y, z); return [ox + q[0] * scale, oy + q[1] * scale]; };
      const ring: Array<[number, number]> = [];
      for (let a2 = 0; a2 <= 360; a2 += 4) { const th = a2 * Math.PI / 180; ring.push(project(rad * Math.cos(th), rad * Math.sin(th), zlo)); }
      polyline(ctx, ring, T.muted, 1.0, { alpha: 0.45, dash: [3, 4] });
      for (let a2 = 0; a2 < 360; a2 += 45) { const th = a2 * Math.PI / 180; polyline(ctx, [[ox, project(0, 0, zlo)[1]], project(rad * Math.cos(th), rad * Math.sin(th), zlo)], T.muted, 0.8, { alpha: 0.24 }); }
      const fx0 = project(-rad, 0, zlo), fx1 = project(rad, 0, zlo), fy0 = project(0, -rad, zlo), fy1 = project(0, rad, zlo), fz0 = project(0, 0, zlo), fz1 = project(0, 0, zhi + 4);
      polyline(ctx, [fx0, fx1], T.muted, 1.1, { alpha: 0.75 }); polyline(ctx, [fy0, fy1], T.muted, 1.1, { alpha: 0.75 }); polyline(ctx, [fz0, fz1], T.muted, 1.1, { alpha: 0.75 });
      drawStageMath(ctx, "x", fx1[0] + 5, fx1[1], { size: 13, color: T.muted });
      drawStageMath(ctx, "y", fy1[0] + 5, fy1[1], { size: 13, color: T.muted });
      drawStageMath(ctx, "z", fz1[0] + 6, fz1[1], { size: 13, color: T.muted });
      // Fixed helix projected from the configured field; the particle moves along it.
      const livePts = xl.map((x: number, i: number) => project(x, yl[i], zl[i]));
      const shadow = xl.map((x: number, i: number) => project(x, yl[i], zlo));
      polyline(ctx, livePts, T.speed, 1.2, { alpha: 0.20, dash: [4, 4] });
      const headIdx = Math.max(1, Math.min(livePts.length, idx + 1));
      polyline(ctx, livePts.slice(0, headIdx), T.speed, 2.8);
      polyline(ctx, shadow.slice(0, headIdx), T.energy, 1.4, { alpha: 0.45 });
      for (let k = 4; k < livePts.length - 1; k += Math.max(1, Math.floor(livePts.length / 10))) dot(ctx, livePts[k][0], livePts[k][1], 2.2, T.speed, T.paper);
      const cur = livePts[headIdx - 1], floor = shadow[headIdx - 1];
      if (cur) {
        polyline(ctx, [floor, cur], T.external, 1.1, { alpha: 0.65, dash: [3, 3] });
        dot(ctx, floor[0], floor[1], 4.0, T.external, T.paper);
        dot(ctx, cur[0], cur[1], 6.2, T.external, T.paper);
      }
      // Live parameter card, upper-left.
      const lines = [
        `B=${bLive.toFixed(3)}\\,\\text{T}`,
        `R=${(r.radius_mm * factor).toFixed(3)}\\,\\text{mm},\\quad T=${(r.period_ns * factor).toFixed(2)}\\,\\text{ns}`,
        `\\text{螺距 }p=${(r.pitch_mm * factor).toFixed(3)}\\,\\text{mm}`,
      ];
      const cw = 348, ch = 26 + lines.length * 21 + 8;
      ctx.save(); ctx.fillStyle = "rgba(255,255,255,0.86)";
      ctx.beginPath(); ctx.roundRect(14, 12, cw, ch, 9); ctx.fill(); ctx.restore();
      drawStageMath(ctx, "\\text{参数扫描 · 磁感应强度 }B", 26, 28, { size: 13, color: T.ink, baseline: "middle" });
      for (let i = 0; i < lines.length; i++) drawStageMath(ctx, lines[i], 26, 50 + i * 21, { size: 12.5, color: i === 0 ? T.speed : T.body, baseline: "middle" });
      drawStageMath(ctx, "\\text{三维螺旋}", W / 2, H - 12, { size: 13, color: T.muted, align: "center" });
    } else {
      const ymax = Math.max(...r.y_mm.map(Math.abs), r.radius_mm) * 1.2 * fMax || 1;
      const xm = Math.max(...r.x_mm.map(Math.abs), ...r.y_mm.map(Math.abs), r.radius_mm) * 1.1 * fMax || 1;
      grid(ctx, box, T, 4, 4, ticks(-xm, xm, 4), ticks(-ymax, ymax, 4));
      axisLabels(ctx, W, H, T, "x\\,/\\,mm", "y\\,/\\,mm");
      const px = (v: number) => box.l + ((v + xm) / (2 * xm)) * box.w, py = (v: number) => box.t + (1 - (v + ymax) / (2 * ymax)) * box.h;
      const pts: Array<[number, number]> = []; for (let i = 0; i < xl.length; i++) pts.push([px(xl[i]), py(yl[i])]); polyline(ctx, pts, T.speed, 2.0); if (pts.length) dot(ctx, pts[pts.length - 1][0], pts[pts.length - 1][1], 4, T.external, T.paper);
      drawStageMath(ctx, `B=${bLive.toFixed(3)}\\,\\text{T},\\quad R=${(r.radius_mm * factor).toFixed(3)}\\,\\text{mm}`, 16, 18, { size: 14, color: T.speed });
    }
  },
  charts(res, state, T) {
    const xs: number[] = res.x_mm ?? [], ys: number[] = res.y_mm ?? [], zs: number[] = res.z_mm ?? [], ts: number[] = res.time_ns ?? [];
    if (xs.length < 2) return [] as any;
    const frac = Math.max(0, Math.min(1, state?.frac ?? 0));
    const idx = Math.max(1, Math.min(xs.length, Math.floor(frac * (xs.length - 1)) + 1));
    const pad = { l: 56, r: 12, t: 10, b: 54 };
    const xr = Math.max(...xs) - Math.min(...xs), yr = Math.max(0, ...ys) - Math.min(0, ...ys);
    const xStep = axisStep(xr, 3), yStep = axisStep(yr, 4);
    const sparse = (v: number, step: number) => {
      const k = v / step;
      if (Math.abs(k - Math.round(k)) > 1e-6 || Math.abs(Math.round(k)) % 2 !== 0) return "";
      return Math.abs(v) < step * 1e-6 ? "0" : String(Number(v.toFixed(6)));
    };
    const xlo = Math.min(...xs), xhi = Math.max(...xs), ylo = Math.min(...ys), yhi = Math.max(...ys);
    const xc = (xlo + xhi) / 2, yc = (ylo + yhi) / 2;
    const half = Math.max(xhi - xlo, yhi - ylo, 1e-6) * 0.54;
    return [
      {
        title: "$x$-$y$ 平面回旋轨迹", hint: "",
        series: revealScan([{ x: xs, y: ys, color: T.speed, width: 2.0 }], frac),
        opts: { xLabel: "x\\,/\\,\\text{mm}", yLabel: "y\\,/\\,\\text{mm}", legend: false, equalAxis: true, xMin: xc - half, xMax: xc + half, yMin: yc - half, yMax: yc + half, pad, textSize: 15, tickCount: 3, xFormat: (v: number) => sparse(v, xStep), yFormat: (v: number) => sparse(v, yStep) },
      },
      {
        title: "螺旋轴向推进", hint: "",
        series: revealScan([{ x: ts, y: zs, color: T.external, width: 2.0 }], frac),
        opts: { xLabel: "t\\,/\\,\\text{ns}", yLabel: "z\\,/\\,\\text{mm}", legend: false, markerX: ts[idx - 1], pad, textSize: 15, tickCount: 4 },
      },
    ] as any;
  },
  readouts(r) {
    return [{ label: "拉莫尔半径", value: r.radius_mm.toFixed(4), unit: "mm", accent: true }, { label: "回旋周期", value: r.period_ns.toFixed(3), unit: "ns" }, { label: "回旋频率 $\\omega_c$", value: (r.omega_rad_s / 1e6).toFixed(4), unit: "Mrad/s" }, { label: "螺距", value: r.pitch_mm.toFixed(4), unit: "mm" }, { label: "质子动能", value: r.energy_ev.toFixed(3), unit: "eV" }, { label: "能量相对漂移", value: sciLabel(r.energy_drift_rel,2), unit: "" }];
  },
  cursorLabel: (r, f) => { const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * Math.max(0, Math.min(1, f))); const bScale = 0.65 + 0.85 * u; return `$B=${(r.field_t * bScale).toFixed(3)}\\ \\text{T}$`; },
};
