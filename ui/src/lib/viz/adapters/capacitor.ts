import { runModel } from "../../models";
import type { CapacitorResult } from "../../models/types";
import { drawMath } from "../mathText";
import { axisLabels, dot, grid, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
function mix(t: number): string {
  const x = Math.max(0, Math.min(1, t)); const a = [31, 59, 115], b = [244, 244, 236], c = [155, 34, 38];
  const rgb = x < 0.5 ? a.map((v, i) => Math.round(v + (b[i] - v) * (x * 2))) : b.map((v, i) => Math.round(v + (c[i] - v) * ((x - 0.5) * 2)));
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}
export const capacitorAdapter: ViewAdapter<CapacitorResult> = {
  duration: 2.0, defaultMode: "plate",
  modes: [{ id: "plate", label: "平行板电势" }, { id: "coax", label: "同轴径向场" }, { id: "compare", label: "电容对比" }],
  run: (p) => runModel("capacitor", { voltage_v: p.voltage_v, plate_separation_mm: p.plate_separation_mm, plate_width_mm: p.plate_width_mm, r_inner_mm: p.r_inner_mm, r_outer_mm: p.r_outer_mm, coax_length_mm: p.coax_length_mm }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 66, 34, 24, 42);
    if (state.mode === "plate") {
      const step = 3, x0 = res.plate_x_mm[0], x1 = res.plate_x_mm[res.plate_x_mm.length - 1], y0 = res.plate_y_mm[0], y1 = res.plate_y_mm[res.plate_y_mm.length - 1];
      grid(ctx, box, T, 4, 4, ticks(x0, x1, 4), ticks(y0, y1, 4));
      axisLabels(ctx, W, H, T, "x\\,/\\,\\mathrm{mm}", "y\\,/\\,\\mathrm{mm}");
      for (let j = 0; j < res.plate_ny - 1; j += step) for (let i = 0; i < res.plate_nx - 1; i += step) {
        const v = res.plate_potential_v[i + j * res.plate_nx] / res.voltage_v;
        const xa = box.l + ((res.plate_x_mm[i] - x0) / (x1 - x0)) * box.w, xb = box.l + ((res.plate_x_mm[Math.min(i + step, res.plate_nx - 1)] - x0) / (x1 - x0)) * box.w;
        const ya = box.t + (1 - (res.plate_y_mm[Math.min(j + step, res.plate_ny - 1)] - y0) / (y1 - y0)) * box.h, yb = box.t + (1 - (res.plate_y_mm[j] - y0) / (y1 - y0)) * box.h;
        ctx.fillStyle = mix(v); ctx.fillRect(xa, ya - 0.5, xb - xa + 0.8, yb - ya + 1.0);
      }
      const yy = box.t + box.h / 2;
      const xc = box.l + state.frac * box.w;
      polyline(ctx, [[xc, box.t], [xc, box.t + box.h]], T.ink, 1.0, { dash: [4, 3] });
      dot(ctx, xc, yy, 3, T.external, T.paper);
      drawMath(ctx, `V=${res.voltage_v.toFixed(0)}\\,\\mathrm{V},\\quad C'=${res.plate_cap_pf_per_m.toFixed(2)}\\,\\mathrm{pF/m}`, 16, 18, { size: 14, color: T.body });
      drawMath(ctx, `\\text{数值比解析 }+${(res.plate_rel_error * 100).toFixed(2)}%`, W - 18, 18, { size: 14, color: T.external, align: "right" });
      return;
    }
    if (state.mode === "coax") {
      const xmax = res.coax_mid_r_mm[res.coax_mid_r_mm.length - 1], ymax = Math.max(...res.coax_mid_e_r_v_m) * 1.06;
      grid(ctx, box, T, 4, 4, ticks(res.coax_mid_r_mm[0], xmax, 4), ticks(0, ymax, 4));
      axisLabels(ctx, W, H, T, "r\\,/\\,\\mathrm{mm}", "E_r\\,/\\,(\\mathrm{V/m})");
      const dx = (res.coax_mid_r_mm[0] - res.r_inner_mm) / (xmax - res.r_inner_mm);
      const ptsN: Array<[number, number]> = res.coax_mid_r_mm.map((r, i) => [box.l + ((r - res.coax_mid_r_mm[0]) / (xmax - res.coax_mid_r_mm[0])) * box.w, box.t + (1 - res.coax_mid_e_r_v_m[i] / ymax) * box.h]);
      const ptsA = res.coax_mid_r_mm.map((r, i) => [box.l + ((r - res.coax_mid_r_mm[0]) / (xmax - res.coax_mid_r_mm[0])) * box.w, box.t + (1 - res.coax_mid_e_analytic_v_m[i] / ymax) * box.h] as [number, number]);
      polyline(ctx, ptsN, T.speed, 3.0); polyline(ctx, ptsA, T.external, 1.6, { dash: [6, 4] });
      drawMath(ctx, `C'_{\\mathrm{num}}=${res.coax_cap_pf_per_m.toFixed(3)},\\quad C'_{\\mathrm{ana}}=${res.coax_cap_analytic_pf_per_m.toFixed(3)}\\,\\mathrm{pF/m}`, 16, 18, { size: 14, color: T.body });
      return;
    }
    const labels = ["plate", "coax"], num = [res.plate_cap_pf_per_m, res.coax_cap_pf_per_m], ana = [res.plate_cap_analytic_pf_per_m, res.coax_cap_analytic_pf_per_m];
    const ymax = Math.max(...num, ...ana) * 1.18;
    grid(ctx, box, T, 2, 4, ["", "", ""], ticks(0, ymax, 4));
    axisLabels(ctx, W, H, T, "", "C'\\,/\\,\\mathrm{pF/m}");
    for (let i = 0; i < 2; i++) {
      const xc = box.l + ((i + 0.5) / 2) * box.w;
      const hn = (num[i] / ymax) * box.h, ha = (ana[i] / ymax) * box.h;
      ctx.fillStyle = T.speed; ctx.fillRect(xc - box.w * 0.15, box.t + box.h - hn, box.w * 0.13, hn);
      ctx.fillStyle = T.external; ctx.fillRect(xc + box.w * 0.02, box.t + box.h - ha, box.w * 0.13, ha);
      drawMath(ctx, labels[i], xc, box.t + box.h + 16, { size: 14, color: T.body, align: "center" });
      drawMath(ctx, `${num[i].toFixed(2)} / ${ana[i].toFixed(2)}`, xc, box.t + box.h - Math.max(hn, ha) - 12, { size: 13, color: T.body, align: "center" });
    }
    drawMath(ctx, `\\text{数值}/\\text{解析}:\\ +${(res.plate_rel_error * 100).toFixed(2)}%\\ \\text{与}\\ -${(res.coax_rel_error * 100).toFixed(2)}%`, 16, 18, { size: 13.5, color: T.body });
  },
  charts(res, state, T) {
    const ymid = res.plate_y_mm[Math.floor(res.plate_ny / 2)];
    const i0 = Math.floor(res.plate_nx / 2), vs: number[] = [];
    for (let j = 0; j < res.plate_ny; j++) vs.push(res.plate_potential_v[i0 + j * res.plate_nx]);
    return [
      { title: "同轴中截面径向电场", series: [{ x: res.coax_mid_r_mm, y: res.coax_mid_e_r_v_m, color: T.speed, width: 1.8, label: "有限差分" }, { x: res.coax_mid_r_mm, y: res.coax_mid_e_analytic_v_m, color: T.external, width: 1.5, label: "解析" }], opts: { xLabel: "r\\,/\\,\\mathrm{mm}", yLabel: "E_r\\,/\\,(\\mathrm{V/m})", legend: true } },
      { title: "平行板中线电势分布", series: [{ x: res.plate_y_mm, y: vs, color: T.speed, width: 1.8 }], opts: { xLabel: "y\\,/\\,\\mathrm{mm}", yLabel: "\\varphi\\,/\\,\\mathrm{V}", legend: false, markerX: ymid } },
    ];
  },
  readouts(res) {
    return [
      { label: "平行板数值 $C'$", value: res.plate_cap_pf_per_m.toFixed(3), unit: "pF/m", accent: true },
      { label: "平行板解析基准", value: res.plate_cap_analytic_pf_per_m.toFixed(3), unit: "pF/m" },
      { label: "平行板相对差", value: `${(res.plate_rel_error * 100).toFixed(2)}%`, unit: "" },
      { label: "同轴数值 $C'$", value: res.coax_cap_pf_per_m.toFixed(3), unit: "pF/m" },
      { label: "同轴对数解析", value: res.coax_cap_analytic_pf_per_m.toFixed(3), unit: "pF/m" },
      { label: "同轴相对差", value: `${(res.coax_rel_error * 100).toFixed(3)}%`, unit: "" },
    ];
  },
  cursorLabel: (res, frac) => `$\\text{采样位置 }x=${(res.plate_x_mm[0] + frac * (res.plate_x_mm[res.plate_x_mm.length - 1] - res.plate_x_mm[0])).toFixed(1)}\\ \\mathrm{mm}$`,
};
