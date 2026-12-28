import { runModel } from "../../models";
import type { CyclotronResult } from "../../models/types";
import { drawMath } from "../mathText";
import { sciLabel } from "../sci";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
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
      polyline(ctx, r.scan_v_perp_m_s.map((v, i) => [box.l + ((v * 1e-6 - r.scan_v_perp_m_s[0] * 1e-6) / (vmax - r.scan_v_perp_m_s[0] * 1e-6)) * box.w, box.t + (1 - r.scan_radius_mm[i] / rmax) * box.h]), T.speed, 2.0);
      drawMath(ctx, "r\\propto v_\\perp,\\quad T_c\\ \\text{与速度无关}", 16, 18, { size: 15, color: T.body }); return;
    }
    const xmin = Math.min(...r.x_mm, ...r.y_mm, 0) * 1.1, xmax = Math.max(...r.x_mm, ...r.y_mm, 0) * 1.1 || 1;
    if (s.mode === "helix") {
      // True three-dimensional view: rotate the lab axes around z, tilt the
      // floor toward the camera, then project (x,y,z) to the canvas. A faint
      // floor circle and a vertical drop line expose the depth of the helix.
      const zlo = Math.min(...r.z_mm), zhi = Math.max(...r.z_mm);
      const zspan = Math.max(zhi - zlo, 1e-9);
      const rad = Math.max(...r.x_mm.map(Math.abs), ...r.y_mm.map(Math.abs), r.radius_mm, 1e-6) * 1.12;
      const az = -0.62, el = 0.38, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
      // Lay the tall 100 mm helix along a diagonal (camera roll ~73°) so a true
      // five-turn trajectory uses the wide landscape canvas without distorting z.
      const roll = 1.28, cro = Math.cos(roll), sro = Math.sin(roll);
      const raw = (x: number, y: number, z: number): [number, number] => { const u = x * ca - y * sa, v = -(z - zlo) * ce + (x * sa + y * ca) * se; return [u * cro - v * sro, u * sro + v * cro]; };
      let rx0 = Infinity, rx1 = -Infinity, ry0 = Infinity, ry1 = -Infinity;
      const rawPts: Array<[number, number]> = [];
      for (let i = 0; i < r.x_mm.length; i++) { const q = raw(r.x_mm[i], r.y_mm[i], r.z_mm[i]); rawPts.push(q); rx0 = Math.min(rx0, q[0]); rx1 = Math.max(rx1, q[0]); ry0 = Math.min(ry0, q[1]); ry1 = Math.max(ry1, q[1]); }
      for (let a = 0; a < 360; a += 30) { const q = raw(rad * Math.cos(a * Math.PI / 180), rad * Math.sin(a * Math.PI / 180), zlo); rx0 = Math.min(rx0, q[0]); rx1 = Math.max(rx1, q[0]); ry0 = Math.min(ry0, q[1]); ry1 = Math.max(ry1, q[1]); }
      const scale = Math.min((W - 112) / Math.max(1e-9, rx1 - rx0), (H - 84) / Math.max(1e-9, ry1 - ry0));
      const ox = W / 2 - ((rx0 + rx1) / 2) * scale, oy = H / 2 + 6 - ((ry0 + ry1) / 2) * scale;
      const project = (x: number, y: number, z: number): [number, number] => { const q = raw(x, y, z); return [ox + q[0] * scale, oy + q[1] * scale]; };
      // Tilted floor grid: ring + spokes + horizontal axes.
      const ring: Array<[number, number]> = [];
      for (let a = 0; a <= 360; a += 4) { const th = a * Math.PI / 180; ring.push(project(rad * Math.cos(th), rad * Math.sin(th), zlo)); }
      polyline(ctx, ring, T.muted, 1.0, { alpha: 0.55, dash: [3, 4] });
      for (let a = 0; a < 360; a += 45) { const th = a * Math.PI / 180; polyline(ctx, [[ox, project(0, 0, zlo)[1]], project(rad * Math.cos(th), rad * Math.sin(th), zlo)], T.muted, 0.8, { alpha: 0.28 }); }
      const fx0 = project(-rad, 0, zlo), fx1 = project(rad, 0, zlo), fy0 = project(0, -rad, zlo), fy1 = project(0, rad, zlo), fz0 = project(0, 0, zlo), fz1 = project(0, 0, zhi + zspan * 0.10);
      polyline(ctx, [fx0, fx1], T.muted, 1.2, { alpha: 0.8 }); polyline(ctx, [fy0, fy1], T.muted, 1.2, { alpha: 0.8 }); polyline(ctx, [fz0, fz1], T.muted, 1.2, { alpha: 0.8 });
      drawMath(ctx, "x", fx1[0] + 5, fx1[1], { size: 13, color: T.muted });
      drawMath(ctx, "y", fy1[0] + 5, fy1[1], { size: 13, color: T.muted });
      drawMath(ctx, "z", fz1[0] + 6, fz1[1], { size: 13, color: T.muted });
      // Full helix as a faint depth guide, plus its projection on the floor.
      polyline(ctx, rawPts.map((q, i) => project(r.x_mm[i], r.y_mm[i], r.z_mm[i])), T.speed, 1.25, { alpha: 0.22, dash: [4, 4] });
      const shadowAll = rawPts.map((_, i) => project(r.x_mm[i], r.y_mm[i], zlo));
      polyline(ctx, shadowAll, T.energy, 1.1, { alpha: 0.34 });
      // Bright traveled part of the helix, thicker and nearer to the camera.
      const travelled: Array<[number, number]> = [];
      for (let i = 0; i <= idx; i++) travelled.push(project(r.x_mm[i], r.y_mm[i], r.z_mm[i]));
      polyline(ctx, travelled, T.speed, 3.0);
      const shadowTravelled: Array<[number, number]> = [];
      for (let i = 0; i <= idx; i++) shadowTravelled.push(project(r.x_mm[i], r.y_mm[i], zlo));
      polyline(ctx, shadowTravelled, T.energy, 1.8, { alpha: 0.7 });
      if (travelled.length) {
        const cur = travelled[travelled.length - 1], floor = shadowTravelled[shadowTravelled.length - 1];
        polyline(ctx, [floor, cur], T.external, 1.2, { alpha: 0.7, dash: [3, 3] });
        dot(ctx, floor[0], floor[1], 4.3, T.external, T.paper);
        dot(ctx, cur[0], cur[1], 6.4, T.external, T.paper);
        // A short comet tail shows the instantaneous direction of motion.
        for (let k = 1; k <= Math.min(8, travelled.length - 1); k++) { const p = travelled[travelled.length - 1 - k]; dot(ctx, p[0], p[1], 4.6 - k * 0.38, T.external); }
      }
      drawMath(ctx, `\\text{三维螺旋 }(x,y,z):\\ x=${r.x_mm[idx].toFixed(2)},\\ y=${r.y_mm[idx].toFixed(2)},\\ z=${r.z_mm[idx].toFixed(2)}\\ \\mathrm{mm}`, 16, H - 8, { size: 13, color: T.body });
    } else {
      const ymax = Math.max(...r.y_mm.map(Math.abs), r.radius_mm) * 1.2 || 1;
      grid(ctx, box, T, 4, 4, ticks(-Math.max(Math.abs(xmin), Math.abs(xmax)), Math.max(Math.abs(xmin), Math.abs(xmax)), 4), ticks(-ymax, ymax, 4));
      axisLabels(ctx, W, H, T, "x\\,/\\,mm", "y\\,/\\,mm");
      const px = (v: number) => box.l + ((v + Math.max(Math.abs(xmin), Math.abs(xmax))) / (2 * Math.max(Math.abs(xmin), Math.abs(xmax)))) * box.w, py = (v: number) => box.t + (1 - (v + ymax) / (2 * ymax)) * box.h;
      const pts: Array<[number, number]> = []; for (let i = 0; i <= idx; i++) pts.push([px(r.x_mm[i]), py(r.y_mm[i])]); polyline(ctx, pts, T.speed, 2.0); if (pts.length) dot(ctx, pts[pts.length - 1][0], pts[pts.length - 1][1], 4, T.external, T.paper);
    }
    drawMath(ctx, `t=${(r.time_ns[idx] ?? 0).toFixed(1)}\\,\\mathrm{ns}`, 16, 18, { size: 14, color: T.body });
  },
  charts(r, _s, T) {
    return [
      { title: "x–y 平面回旋轨迹", series: [{ x: r.x_mm, y: r.y_mm, color: T.speed, width: 1.5 }], opts: { xLabel: "x\\,/\\,\\mathrm{mm}", yLabel: "y\\,/\\,\\mathrm{mm}", legend: false } },
      { title: "螺旋轴向推进", series: [{ x: r.time_ns, y: r.z_mm, color: T.external, width: 1.6 }], opts: { xLabel: "t\\,/\\,\\mathrm{ns}", yLabel: "z\\,/\\,\\mathrm{mm}", legend: false } },
    ];
  },
  readouts(r) {
    return [{ label: "拉莫尔半径", value: r.radius_mm.toFixed(4), unit: "mm", accent: true }, { label: "回旋周期", value: r.period_ns.toFixed(3), unit: "ns" }, { label: "回旋频率 $\\omega_c$", value: (r.omega_rad_s / 1e6).toFixed(4), unit: "Mrad/s" }, { label: "螺距", value: r.pitch_mm.toFixed(4), unit: "mm" }, { label: "质子动能", value: r.energy_ev.toFixed(3), unit: "eV" }, { label: "能量相对漂移", value: sciLabel(r.energy_drift_rel,2), unit: "" }];
  },
  cursorLabel: (r, f) => `$t = ${(r.time_ns[r.time_ns.length - 1] * f).toFixed(1)}\\ \\mathrm{ns}$`,
};
