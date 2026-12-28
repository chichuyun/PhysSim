import { runModel } from "../../models";
import type { CyclotronResult } from "../../models/types";
import { drawMath } from "../mathText";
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
      const zmax = Math.max(...r.z_mm.map(Math.abs), 1) * 1.1;
      grid(ctx, box, T, 4, 4, ticks(xmin, xmax, 4), ticks(-zmax, zmax, 4)); axisLabels(ctx, W, H, T, "\\text{横向 }x\\,or\\,y\\,/\\,mm", "z\\,/\\,mm");
      const px = (v: number) => box.l + ((v - xmin) / (xmax - xmin)) * box.w, py = (v: number) => box.t + (1 - (v + zmax) / (2 * zmax)) * box.h;
      const xp: Array<[number, number]> = [], yp: Array<[number, number]> = [];
      for (let i = 0; i <= idx; i++) { xp.push([px(r.x_mm[i]), py(r.z_mm[i])]); yp.push([px(r.y_mm[i]), py(r.z_mm[i])]); }
      polyline(ctx, xp, T.speed, 1.3); polyline(ctx, yp, T.external, 1.3); if (xp.length) dot(ctx, xp[xp.length - 1][0], xp[xp.length - 1][1], 4, T.external, T.paper);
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
    return [{ label: "拉莫尔半径", value: r.radius_mm.toFixed(4), unit: "mm", accent: true }, { label: "回旋周期", value: r.period_ns.toFixed(3), unit: "ns" }, { label: "回旋频率 $\\omega_c$", value: (r.omega_rad_s / 1e6).toFixed(4), unit: "Mrad/s" }, { label: "螺距", value: r.pitch_mm.toFixed(4), unit: "mm" }, { label: "质子动能", value: r.energy_ev.toFixed(3), unit: "eV" }, { label: "能量相对漂移", value: r.energy_drift_rel.toExponential(2), unit: "" }];
  },
  cursorLabel: (r, f) => `$t = ${(r.time_ns[r.time_ns.length - 1] * f).toFixed(1)}\\ \\mathrm{ns}$`,
};
