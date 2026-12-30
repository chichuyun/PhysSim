import { runModel } from "../../models";
import type { EquipartitionResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawStageMath } from "../mathText";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
function dofHalfLabel(dof: number): string {
  const d = Math.max(1, Math.round(dof));
  return d % 2 === 0 ? String(d / 2) : `${d}/2`;
}
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
export const equipartitionAdapter: ViewAdapter<EquipartitionResult> = {
  duration: 4.0, defaultMode: "distribution",
  modes: [{ id: "distribution", label: "能量分布" }, { id: "convergence", label: "均值收敛" }, { id: "capacity", label: "热容曲线" }],
  run: (p) => runModel("equipartition", { temp_k: p.temp_k, dof: p.dof, molecules: p.molecules, moles: p.moles }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 64, 34, 24, 42);
    if (state.mode === "convergence") {
      const [ymin, ymax] = [Math.min(res.mean_energy_kt_theory, ...res.running_mean_kt) * 0.92, Math.max(res.mean_energy_kt_theory, ...res.running_mean_kt) * 1.08];
      grid(ctx, box, T, 4, 4, ticks(res.running_n[0], res.running_n[res.running_n.length - 1], 4), ticks(ymin, ymax, 4));
      axisLabels(ctx, W, H, T, "N", "\\langle x\\rangle");
      const px = (n: number) => box.l + ((n - res.running_n[0]) / (res.running_n[res.running_n.length - 1] - res.running_n[0])) * box.w;
      const py = (v: number) => box.t + (1 - (v - ymin) / (ymax - ymin)) * box.h;
      polyline(ctx, [[box.l, py(res.mean_energy_kt_theory)], [box.l + box.w, py(res.mean_energy_kt_theory)]], T.external, 1.4, { dash: [5, 4] });
      polyline(ctx, res.running_n.map((n, i) => [px(n), py(res.running_mean_kt[i])]), T.speed, 2.0);
      const idx = indexAt(res.running_n.length, state.frac);
      dot(ctx, px(res.running_n[idx]), py(res.running_mean_kt[idx]), 5.5, T.external, T.paper);
      drawStageMath(ctx, `\\text{目标 }i/2=${dofHalfLabel(res.dof)}`, 16, 18, { size: 14, color: T.external });
      return;
    }
    if (state.mode === "capacity") {
      const Rg = res.cv_molar / (res.dof / 2);
      const xs = Array.from({ length: 8 }, (_, i) => i + 3);
      const cv = xs.map((i) => (i * Rg) / 2), cp = xs.map((i) => (i * Rg) / 2 + Rg);
      const ymax = Math.max(...cp) * 1.12;
      grid(ctx, box, T, 4, 4, ticks(3, 10, 4), ticks(0, ymax, 4));
      axisLabels(ctx, W, H, T, "i", "C\\,/\\,(\\text{J\\,mol^{-1}K^{-1}})");
      const px = (v: number) => box.l + ((v - 3) / 7) * box.w;
      const py = (v: number) => box.t + (1 - v / ymax) * box.h;
      polyline(ctx, xs.map((i, j) => [px(i), py(cv[j])]), T.speed, 2.0);
      polyline(ctx, xs.map((i, j) => [px(i), py(cp[j])]), T.external, 2.0);
      dot(ctx, px(res.dof), py(res.cv_molar), 5.5, T.speed, T.paper);
      dot(ctx, px(res.dof), py(res.cp_molar), 5.5, T.external, T.paper);
      drawStageMath(ctx, `C_V`, box.l + 20, box.t + 18, { size: 14, color: T.speed });
      drawStageMath(ctx, `C_p`, box.l + 70, box.t + 18, { size: 14, color: T.external });
      return;
    }
    const xmax = res.energy_bins_kt[res.energy_bins_kt.length - 1] * 1.03;
    const ymax = Math.max(...res.pdf_mc, ...res.pdf_theory) * 1.15;
    grid(ctx, box, T, 4, 4, ticks(0, xmax, 4), ticks(0, ymax, 4));
    axisLabels(ctx, W, H, T, "x=E/(k_BT)", "\\text{pdf}");
    const dx = res.energy_bins_kt[1] - res.energy_bins_kt[0];
    for (let i = 0; i < res.energy_bins_kt.length; i++) {
      const x = box.l + (res.energy_bins_kt[i] / xmax) * box.w;
      const h = (res.pdf_mc[i] / ymax) * box.h;
      ctx.fillStyle = T.speed; ctx.globalAlpha = 0.45; ctx.fillRect(x - (dx / xmax) * box.w / 2, box.t + box.h - h, (dx / xmax) * box.w, h); ctx.globalAlpha = 1;
    }
    polyline(ctx, res.energy_bins_kt.map((x, i) => [box.l + (x / xmax) * box.w, box.t + (1 - res.pdf_theory[i] / ymax) * box.h]), T.external, 2.2);
    drawStageMath(ctx, `i=${res.dof},\\quad N=${res.molecules}`, 16, 18, { size: 14, color: T.body });
  },
  charts(res, state, T) {
    const Rg = res.cv_molar / (res.dof / 2);
    const xs = Array.from({ length: 8 }, (_, i) => i + 3);
    return [
      { title: "约化能量分布", series: [{ x: res.energy_bins_kt, y: res.pdf_mc, color: T.speed, width: 1.5, label: "MC" }, { x: res.energy_bins_kt, y: res.pdf_theory, color: T.external, width: 1.7, label: "$\\Gamma$" }], opts: { xLabel: "x=E/(k_BT)", yLabel: "\\text{pdf}", legend: true } },
      { title: "经典热容随二次自由度", series: [{ x: xs, y: xs.map((i) => (i * Rg) / 2), color: T.speed, width: 1.6, label: "$C_V$" }, { x: xs, y: xs.map((i) => (i * Rg) / 2 + Rg), color: T.external, width: 1.6, label: "$C_p$" }], opts: { xLabel: "i", yLabel: "C\\,/\\,(J\\,mol^{-1}K^{-1})", legend: true, markerX: res.dof } },
    ];
  },
  readouts(res) {
    return [
      { label: "MC 均值 $\\langle x\\rangle$", value: res.mean_energy_kt_mc.toFixed(4), unit: "", accent: true },
      { label: "理论 $i/2$", value: dofHalfLabel(res.dof), unit: "" },
      { label: "均值相对误差", value: `${(res.mean_rel_error * 100).toFixed(2)} %`, unit: "" },
      { label: "定容热容 $C_V$", value: res.cv_molar.toFixed(3), unit: "J/(mol K)" },
      { label: "定压热容 $C_p$", value: res.cp_molar.toFixed(3), unit: "J/(mol K)" },
      { label: "比热比 $\\gamma$", value: res.gamma.toFixed(4), unit: "" },
    ];
  },
  cursorLabel: (res, frac) => `$N = ${Math.round(res.running_n[0] + (res.running_n[res.running_n.length - 1] - res.running_n[0]) * frac)}$`,
};
