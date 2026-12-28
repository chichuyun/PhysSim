import { runModel } from "../../models";
import type { CoupledResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

function springPoints(x1: number, y1: number, x2: number, y2: number): Array<[number, number]> {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const px = -dy / len;
  const py = dx / len;
  const segs = 24;
  const amp = Math.max(4, Math.min(8, len * 0.025));
  const pts: Array<[number, number]> = [];
  for (let j = 0; j <= segs; j++) {
    const f = j / segs;
    const off = j === 0 || j === segs ? 0 : j % 2 === 0 ? 1 : -1;
    pts.push([x1 + dx * f + px * amp * off, y1 + dy * f + py * amp * off]);
  }
  return pts;
}

function scanCurve(res: CoupledResult): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let j = 0; j <= 75; j++) {
    const k = 0.5 + j * 0.1;
    const wa = Math.sqrt(res.omega_sym * res.omega_sym + 2 * k / res.m);
    pts.push([k, (Math.PI * 2) / (wa - res.omega_sym)]);
  }
  return pts;
}

export const coupledAdapter: ViewAdapter<CoupledResult> = {
  duration: 6.0,
  defaultMode: "motion",
  modes: [
    { id: "motion", label: "摆动 / 弹簧" },
    { id: "exchange", label: "能量交换" },
    { id: "scan", label: "耦合扫描" },
  ],
  run: (p) => runModel("coupled", { m: p.m, l: p.l, k: p.k, theta1_deg: p.theta1_deg, theta2_deg: p.theta2_deg, damping: p.damping, t_end: p.t_end }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const idx = indexAt(res.t.length, state.frac);
    if (state.mode === "exchange") {
      const box = plotBox(W, H, 62, 22, 20, 42);
      const e0 = Math.max(1e-300, res.e0);
      const maxY = Math.max(1.0, ...res.e1.map((v) => v / e0), ...res.e2.map((v) => v / e0), ...res.e_spring.map((v) => v / e0)) * 1.12;
      grid(ctx, box, T, 4, 4, ticks(0, res.t_end, 4), ticks(0, maxY, 4));
      axisLabels(ctx, W, H, T, "t\\,/\\,\\mathrm{s}", "\\text{能量占比}");
      const px = (t: number) => box.l + (t / res.t_end) * box.w;
      const py = (v: number) => box.t + (1 - v / maxY) * box.h;
      polyline(ctx, res.t.map((t, i) => [px(t), py(res.e1[i] / e0)]), T.speed, 2.0);
      polyline(ctx, res.t.map((t, i) => [px(t), py(res.e2[i] / e0)]), T.external, 2.0);
      polyline(ctx, res.t.map((t, i) => [px(t), py(res.e_spring[i] / e0)]), "#9467bd", 1.6);
      const tm = res.t[idx];
      polyline(ctx, [[px(tm), box.t], [px(tm), box.t + box.h]], T.muted, 1.1, { dash: [4, 3] });
      drawMath(ctx, "E_1/E_0", box.l + 12, box.t + 18, { size: 14, color: T.speed });
      drawMath(ctx, "E_2/E_0", box.l + 90, box.t + 18, { size: 14, color: T.external });
      drawMath(ctx, "E_s/E_0", box.l + 168, box.t + 18, { size: 14, color: "#9467bd" });
      return;
    }
    if (state.mode === "scan") {
      const box = plotBox(W, H, 62, 22, 20, 42);
      const pts = scanCurve(res);
      const ymax = Math.max(...pts.map((p) => p[1])) * 1.08;
      grid(ctx, box, T, 4, 4, ticks(0.5, 8, 4), ticks(0, ymax, 4));
      axisLabels(ctx, W, H, T, "k\\,/\\,(\\mathrm{N/m})", "T_{\\mathrm{beat}}\\,/\\,\\mathrm{s}");
      const px = (k: number) => box.l + ((k - 0.5) / 7.5) * box.w;
      const py = (v: number) => box.t + (1 - v / ymax) * box.h;
      polyline(ctx, pts.map((p) => [px(p[0]), py(p[1])]), T.speed, 2.2);
      polyline(ctx, [[px(res.k), box.t], [px(res.k), box.t + box.h]], T.external, 1.2, { dash: [4, 3] });
      dot(ctx, px(res.k), py(res.beat_period), 5.5, T.external, T.paper);
      drawMath(ctx, `k=${res.k.toFixed(2)},\\quad T_{\\mathrm{beat}}=${res.beat_period.toFixed(2)}\\,\\mathrm{s}`, 16, 22, { size: 14, color: T.body });
      return;
    }
    // Two pendulums joined by a massless zig-zag spring.
    const ox1 = W * 0.29;
    const ox2 = W * 0.71;
    const oy = H * 0.13;
    const len = Math.min(W * 0.34, H * 0.76);
    const th1 = res.theta1[idx];
    const th2 = res.theta2[idx];
    const x1 = ox1 + len * Math.sin(th1);
    const y1 = oy + len * Math.cos(th1);
    const x2 = ox2 + len * Math.sin(th2);
    const y2 = oy + len * Math.cos(th2);
    ctx.save();
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(Math.max(20, ox1 - 58), oy);
    ctx.lineTo(Math.min(W - 20, ox2 + 58), oy);
    ctx.stroke();
    ctx.strokeStyle = T.grid;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    for (const ox of [ox1, ox2]) {
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox, oy + len + 12);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ox, oy, len, Math.PI / 2 - 0.56, Math.PI / 2 + 0.56);
      ctx.stroke();
    }
    ctx.restore();
    polyline(ctx, [[ox1, oy], [x1, y1]], T.muted, 3.1);
    polyline(ctx, [[ox2, oy], [x2, y2]], T.muted, 3.1);
    polyline(ctx, springPoints(x1, y1, x2, y2), T.energy, 2.0);
    dot(ctx, ox1, oy, 6, T.ink);
    dot(ctx, ox2, oy, 6, T.ink);
    dot(ctx, x1, y1, 11, T.speed, T.paper);
    dot(ctx, x2, y2, 11, T.external, T.paper);
    drawMath(ctx, `t=${res.t[idx].toFixed(2)}\\,\\mathrm{s}`, 16, 22, { size: 14, color: T.body });
    drawMath(ctx, `\\theta_1=${(th1 * 180 / Math.PI).toFixed(1)}^\\circ`, ox1 - 56, oy + len + 24, { size: 14, color: T.speed, align: "center" });
    drawMath(ctx, `\\theta_2=${(th2 * 180 / Math.PI).toFixed(1)}^\\circ`, ox2 + 56, oy + len + 24, { size: 14, color: T.external, align: "center" });
  },
  charts(res, state, T) {
    const idx = indexAt(res.t.length, state.frac);
    const e0 = Math.max(1e-300, res.e0);
    return [
      {
        title: "两摆偏角 — 时间",
        series: [
          { x: res.t, y: res.theta1.map((v) => (v * 180) / Math.PI), color: T.speed, width: 1.5, label: "\\theta_1" },
          { x: res.t, y: res.theta2.map((v) => (v * 180) / Math.PI), color: T.external, width: 1.5, label: "\\theta_2" },
        ],
        opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "\\text{角度}\\,/\\,(^\\circ)", legend: true, markerX: res.t[idx] },
      },
      {
        title: "局部机械能交换",
        series: [
          { x: res.t, y: res.e1.map((v) => v / e0), color: T.speed, width: 1.5, label: "E_1/E_0" },
          { x: res.t, y: res.e2.map((v) => v / e0), color: T.external, width: 1.5, label: "E_2/E_0" },
          { x: res.t, y: res.e_spring.map((v) => v / e0), color: "#9467bd", width: 1.2, label: "E_s/E_0" },
        ],
        opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "\\text{能量占比}", legend: true, markerX: res.t[idx], yMin: 0, yMax: 1.12 },
      },
    ];
  },
  readouts(res, state) {
    const idx = indexAt(res.t.length, state.frac);
    const e0 = Math.max(1e-300, res.e0);
    return [
      { label: "$\\theta_1$", value: ((res.theta1[idx] * 180) / Math.PI).toFixed(2), unit: "°" },
      { label: "$\\theta_2$", value: ((res.theta2[idx] * 180) / Math.PI).toFixed(2), unit: "°" },
      { label: "摆 2 局部能量", value: `${((res.e2[idx] / e0) * 100).toFixed(1)}%`, unit: "", accent: true },
      { label: "线性拍周期", value: res.beat_period.toFixed(2), unit: "s" },
      { label: "最大交换比", value: `${(res.max_e2_fraction * 100).toFixed(1)}%`, unit: "" },
      { label: "能量残差", value: sciLabel(res.energy_rel_max), unit: "" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(2)}\\ \\mathrm{s}$`,
};
