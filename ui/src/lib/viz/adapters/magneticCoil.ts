import { runModel } from "../../models";
import type { CoilResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, grid, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
import { withReveal } from "../reveal";
const ticks = (lo: number, hi: number, n: number) => Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
export const magneticCoilAdapter: ViewAdapter<CoilResult> = withReveal({
  duration: 2, defaultMode: "loop",
  modes: [{ id: "loop", label: "圆环轴线" }, { id: "solenoid", label: "螺线管轴线" }, { id: "map", label: "子午面场图" }],
  run: (p) => runModel("coil", { current_a: p.current_a, loop_radius_mm: p.loop_radius_mm, solenoid_length_mm: p.solenoid_length_mm, turns: p.turns, axis_samples: p.axis_samples, grid_n: p.grid_n }),
  draw(ctx, W, H, r, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 66, 34, 24, 42);
    if (state.mode === "map") {
      const x0 = r.grid_x_mm[0], x1 = r.grid_x_mm[r.grid_x_mm.length - 1], z0 = r.grid_z_mm[0], z1 = r.grid_z_mm[r.grid_z_mm.length - 1];
      const vmax = Math.max(...r.loop_bmag_t) * 1.03;
      grid(ctx, box, T, 4, 4, ticks(x0, x1, 4), ticks(z0, z1, 4)); axisLabels(ctx, W, H, T, "x\\,/\\,\\mathrm{mm}", "z\\,/\\,\\mathrm{mm}");
      const step = 2, n = r.grid_n;
      for (let j = 0; j < n - 1; j += step) for (let i = 0; i < n - 1; i += step) {
        const v = r.loop_bmag_t[i + j * n] / vmax, col = Math.round(40 + 200 * v);
        ctx.fillStyle = `rgb(${Math.round(40 + 150 * v)},${col},${Math.round(120 + 110 * (1 - v))})`;
        const xa = box.l + ((r.grid_x_mm[i] - x0) / (x1 - x0)) * box.w, xb = box.l + ((r.grid_x_mm[Math.min(i + step, n - 1)] - x0) / (x1 - x0)) * box.w;
        const za = box.t + (1 - (r.grid_z_mm[Math.min(j + step, n - 1)] - z0) / (z1 - z0)) * box.h, zb = box.t + (1 - (r.grid_z_mm[j] - z0) / (z1 - z0)) * box.h;
        ctx.fillRect(xa, za, xb - xa + 1, zb - za + 1);
      }
      drawMath(ctx, `\\text{圆环子午面 }|B|/\\mathrm{T},\\quad \\text{最大 }${sciLabel(vmax, 2)}`, 16, 18, { size: 13.5, color: T.paper });
      return;
    }
    const sol = state.mode === "solenoid";
    const z = sol ? r.solenoid_axis_z_mm : r.loop_axis_z_mm, y = sol ? r.solenoid_axis_bz_t : r.loop_axis_bz_t;
    const ymax = Math.max(...y) * 1.12, z0 = z[0], z1 = z[z.length - 1];
    grid(ctx, box, T, 4, 4, ticks(z0, z1, 4), ticks(0, ymax * 1e3, 4)); axisLabels(ctx, W, H, T, "z\\,/\\,\\mathrm{mm}", "B_z\\,/\\,\\mathrm{mT}");
    const px = (v: number) => box.l + ((v - z0) / (z1 - z0)) * box.w, py = (v: number) => box.t + (1 - v / ymax) * box.h;
    polyline(ctx, z.map((v, i) => [px(v), py(y[i])]), sol ? T.external : T.speed, 2.1);
    if (!sol) polyline(ctx, r.loop_axis_z_mm.map((v, i) => [px(v), py(r.loop_axis_analytic_t[i])]), T.external, 1.5, { dash: [5, 4] });
    else { const b = r.solenoid_ideal_bz_t; polyline(ctx, [[box.l, py(b)], [box.l + box.w, py(b)]], T.muted, 1.2, { dash: [6, 4] }); }
    drawMath(ctx, sol ? `\\text{有限中心 }${(r.solenoid_center_bz_t * 1e3).toFixed(3)}\\,\\mathrm{mT}` : `B_z(0)=${(r.loop_center_bz_t * 1e3).toFixed(4)}\\,\\mathrm{mT}`, 16, 18, { size: 14, color: T.body });
  },
  charts(r, _s, T) {
    return [
      { title: "圆环轴线磁场", series: [{ x: r.loop_axis_z_mm, y: r.loop_axis_bz_t.map((v) => v * 1e3), color: T.speed, width: 1.7, label: "数值" }, { x: r.loop_axis_z_mm, y: r.loop_axis_analytic_t.map((v) => v * 1e3), color: T.external, width: 1.5, label: "解析", dash: true }], opts: { xLabel: "z\\,/\\,\\mathrm{mm}", yLabel: "B_z\\,/\\,\\mathrm{mT}", legend: true } },
      { title: "有限长螺线管轴线磁场", series: [{ x: r.solenoid_axis_z_mm, y: r.solenoid_axis_bz_t.map((v) => v * 1e3), color: T.external, width: 1.8 }], opts: { xLabel: "z\\,/\\,\\mathrm{mm}", yLabel: "B_z\\,/\\,\\mathrm{mT}", legend: false } },
    ];
  },
  readouts(r) {
    return [{ label: "圆环中心 $B_z$", value: (r.loop_center_bz_t * 1e3).toFixed(4), unit: "mT", accent: true }, { label: "螺线管中心 $B_z$", value: (r.solenoid_center_bz_t * 1e3).toFixed(4), unit: "mT" }, { label: "理想长螺线管", value: (r.solenoid_ideal_bz_t * 1e3).toFixed(4), unit: "mT" }, { label: "圆环数值相对误差", value: sciLabel(r.loop_center_quadrature_rel_error, 2), unit: "" }, { label: "匝数 / 电流", value: `${r.turns} / ${r.current_a.toFixed(1)}`, unit: "匝 / A" }, { label: "二维场图网格", value: `${r.grid_n}×${r.grid_n}`, unit: "" }];
  },
});
