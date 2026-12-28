import { runModel } from "../../models";
import type { CarnotResult } from "../../models/types";
import { drawMath } from "../mathText";
import { axisLabels, dot, grid, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
function bounds(a: number[], pad = 0.08): [number, number] {
  const mn = Math.min(...a), mx = Math.max(...a), d = Math.max(1e-12, mx - mn) * pad; return [mn - d, mx + d];
}
function segs(res: CarnotResult, xs: number[], ys: number[], box: ReturnType<typeof plotBox>, xmin: number, xmax: number, ymin: number, ymax: number) {
  const px = (v: number) => box.l + ((v - xmin) / (xmax - xmin)) * box.w;
  const py = (v: number) => box.t + (1 - (v - ymin) / (ymax - ymin)) * box.h;
  return xs.map((x, i) => [px(x), py(ys[i])] as [number, number]);
}
export const carnotAdapter: ViewAdapter<CarnotResult> = {
  duration: 5.0, defaultMode: "pv",
  modes: [{ id: "pv", label: "p–V 图" }, { id: "ts", label: "T–S 图" }],
  run: (p) => runModel("carnot", { t_hot_k: p.t_hot_k, t_cold_k: p.t_cold_k, volume_ratio: p.volume_ratio, gamma: p.gamma, loss_fraction: p.loss_fraction, samples: p.samples }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 66, 34, 24, 42);
    const n = res.stroke_len;
    const cols = [T.error, T.external, T.speed, T.energy];
    let pts: Array<[number, number]> = [];
    if (state.mode === "ts") {
      const [xmin, xmax] = bounds(res.ts_s), [ymin, ymax] = bounds(res.ts_t);
      grid(ctx, box, T, 4, 4, ticks(xmin, xmax, 4), ticks(ymin, ymax, 4));
      axisLabels(ctx, W, H, T, "S\\,/\\,(\\mathrm{J\\,mol^{-1}K^{-1}})", "T\\,/\\,\\mathrm{K}");
      for (let k = 0; k < 4; k++) pts.push(...segs(res, res.ts_s.slice(k * n, (k + 1) * n), res.ts_t.slice(k * n, (k + 1) * n), box, xmin, xmax, ymin, ymax));
      for (let k = 0; k < 4; k++) polyline(ctx, pts.slice(k * n, (k + 1) * n), cols[k], 2.3);
    } else {
      const [xmin, xmax] = bounds(res.pv_v), [ymin, ymax] = bounds(res.pv_p);
      grid(ctx, box, T, 4, 4, ticks(xmin, xmax, 4), ticks(ymin, ymax, 4));
      axisLabels(ctx, W, H, T, "V\\,/\\,(\\mathrm{m^3/mol})", "p\\,/\\,\\mathrm{kPa}");
      for (let k = 0; k < 4; k++) pts.push(...segs(res, res.pv_v.slice(k * n, (k + 1) * n), res.pv_p.slice(k * n, (k + 1) * n), box, xmin, xmax, ymin, ymax));
      for (let k = 0; k < 4; k++) polyline(ctx, pts.slice(k * n, (k + 1) * n), cols[k], 2.3);
    }
    const cur = pts[Math.min(pts.length - 1, Math.floor(state.frac * (pts.length - 1)))];
    if (cur) dot(ctx, cur[0], cur[1], 5.5, T.ink, T.paper);
    drawMath(ctx, `\\eta=${(res.efficiency * 100).toFixed(1)}%`, 16, 18, { size: 15, color: T.body });
    drawMath(ctx, `T_h=${res.t_hot_k.toFixed(0)}\\,\\mathrm{K},\\quad T_c=${res.t_cold_k.toFixed(0)}\\,\\mathrm{K}`, W - 18, 18, { size: 14, color: T.body, align: "right" });
  },
  charts(res, state, T) {
    return [
      { title: "卡诺循环 p–V 图", series: [{ x: res.pv_v, y: res.pv_p, color: T.speed, width: 1.8 }], opts: { xLabel: "V\\,/\\,(\\mathrm{m^3/mol})", yLabel: "p\\,/\\,\\mathrm{kPa}", legend: false } },
      { title: "卡诺循环 T–S 图", series: [{ x: res.ts_s, y: res.ts_t, color: "#9467bd", width: 1.8 }], opts: { xLabel: "S\\,/\\,(\\mathrm{J\\,mol^{-1}K^{-1}})", yLabel: "T\\,/\\,\\mathrm{K}", legend: false } },
    ];
  },
  readouts(res) {
    return [
      { label: "实际热效率", value: `${(res.efficiency * 100).toFixed(2)}%`, unit: "", accent: true },
      { label: "卡诺效率", value: `${(res.efficiency_carnot * 100).toFixed(2)}%`, unit: "" },
      { label: "热机净功 / 制冷输入功", value: `${(res.work_j / 1000).toFixed(2)} / ${(res.work_input_refrigerator_j / 1000).toFixed(2)}`, unit: "kJ" },
      { label: "热机制冷 COP$_c$ / COP$_h$", value: `${res.cop_cooling.toFixed(3)} / ${res.cop_heating.toFixed(3)}`, unit: "" },
      { label: "热机熵产 / 制冷熵产", value: `${res.entropy_generation_j_k.toFixed(2)} / ${res.entropy_generation_refrigerator_j_k.toFixed(2)}`, unit: "J/K" },
    ];
  },
  cursorLabel: (res, frac) => `$\\text{循环进度 }${(frac * 100).toFixed(0)}\\%$`,
};
