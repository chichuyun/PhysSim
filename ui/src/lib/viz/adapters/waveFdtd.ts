import { runModel } from "../../models";
import type { WaveFdtdResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

const heatCache = new WeakMap<WaveFdtdResult, HTMLCanvasElement>();

function heatmapFor(res: WaveFdtdResult): HTMLCanvasElement {
  const hit = heatCache.get(res);
  if (hit) return hit;
  const n = res.n;
  const nf = res.frame_times.length;
  const c = document.createElement("canvas");
  c.width = n;
  c.height = nf;
  const g = c.getContext("2d")!;
  const img = g.createImageData(n, nf);
  const vmax = Math.max(1e-12, res.max_abs_u);
  const blue = [35, 98, 171];
  const pale = [248, 249, 252];
  const red = [190, 55, 55];
  for (let fi = 0; fi < nf; fi++) {
    const row = nf - 1 - fi; // time grows upward
    for (let xi = 0; xi < n; xi++) {
      const raw = res.frames[fi * n + xi] ?? 0;
      const t = Math.max(0, Math.min(1, 0.5 + 0.5 * raw / vmax));
      const a = t < 0.5 ? pale : red;
      const b = t < 0.5 ? blue : pale;
      const f = t < 0.5 ? t * 2 : (t - 0.5) * 2;
      const p = (row * n + xi) * 4;
      img.data[p] = Math.round(b[0] + (a[0] - b[0]) * f);
      img.data[p + 1] = Math.round(b[1] + (a[1] - b[1]) * f);
      img.data[p + 2] = Math.round(b[2] + (a[2] - b[2]) * f);
      img.data[p + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  heatCache.set(res, c);
  return c;
}

function snapshot(res: WaveFdtdResult, fi: number): number[] {
  const n = res.n;
  return res.frames.slice(fi * n, (fi + 1) * n);
}

export const waveFdtdAdapter: ViewAdapter<WaveFdtdResult> = {
  duration: 5.0,
  defaultMode: "field",
  modes: [
    { id: "field", label: "波场热图" },
    { id: "probe", label: "位移快照" },
    { id: "density", label: "能量密度" },
  ],
  run: (p) => runModel("wave_fdtd", { amplitude: p.amplitude, c: p.c, mode: p.mode, traveling: p.traveling, cfl: p.cfl, rho: p.rho, t_end: p.t_end }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const nf = res.frame_times.length;
    const box = plotBox(W, H, 62, 22, 22, 42);
    if (state.mode === "density") {
      const [lo, hi] = [0, Math.max(1e-12, ...res.energy_density, res.expected_density) * 1.18];
      const tmax = Math.max(1e-9, res.energy_t[res.energy_t.length - 1] ?? res.t_end);
      grid(ctx, box, T, 4, 4, ticks(0, tmax, 4), ticks(0, hi, 4));
      axisLabels(ctx, W, H, T, "t\\,/\\,\\mathrm{s}", "\\bar w\\,/\\,(\\mathrm{J/m})");
      const px = (t: number) => box.l + (t / tmax) * box.w;
      const py = (v: number) => box.t + (1 - v / hi) * box.h;
      polyline(ctx, [[box.l, py(res.expected_density)], [box.l + box.w, py(res.expected_density)]], T.external, 1.6, { dash: [6, 4] });
      polyline(ctx, res.energy_t.map((t, i) => [px(t), py(res.energy_density[i])]), T.speed, 2.0);
      const tc = state.frac * res.t_end;
      polyline(ctx, [[px(tc), box.t], [px(tc), box.t + box.h]], T.external, 1.2, { dash: [4, 3] });
      drawMath(ctx, `\\text{理论 }\\bar w`, box.l + 12, box.t + 18, { size: 14, color: T.external });
      drawMath(ctx, "\\text{FDTD 实测}", box.l + 12, box.t + 39, { size: 14, color: T.speed });
      return;
    }
    if (state.mode === "probe") {
      const fi = indexAt(nf, state.frac);
      const cur = snapshot(res, fi);
      const init = snapshot(res, 0);
      const xs = Array.from({ length: res.n }, (_, i) => (i * res.length) / res.n);
      const m = Math.max(0.02, res.max_abs_u * 1.15);
      grid(ctx, box, T, 4, 4, ticks(0, res.length, 4), ticks(-m, m, 4));
      axisLabels(ctx, W, H, T, "x\\,/\\,\\mathrm{m}", "u\\,/\\,\\mathrm{m}");
      const px = (x: number) => box.l + (x / res.length) * box.w;
      const py = (u: number) => box.t + (1 - (u + m) / (2 * m)) * box.h;
      polyline(ctx, xs.map((x, i) => [px(x), py(init[i])]), T.muted, 1.5, { dash: [5, 4], alpha: 0.65 });
      polyline(ctx, xs.map((x, i) => [px(x), py(cur[i])]), T.speed, 2.3);
      drawMath(ctx, `t=${res.frame_times[fi].toFixed(2)}\\,\\mathrm{s}`, 16, 22, { size: 14.5, color: T.body });
      drawMath(ctx, "\\text{虚线：}t=0", W - 18, 22, { size: 14, color: T.muted, align: "right" });
      return;
    }
    // Field mode: full space-time heatmap with a live cursor line.
    const img = heatmapFor(res);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, box.l, box.t, box.w, box.h);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(box.l, box.t, box.w, box.h);
    ctx.restore();
    grid(ctx, box, T, 4, 4, ticks(0, res.length, 4), ticks(0, res.t_end, 4));
    axisLabels(ctx, W, H, T, "x\\,/\\,\\mathrm{m}", "t\\,/\\,\\mathrm{s}");
    const y = box.t + box.h * (1 - state.frac);
    polyline(ctx, [[box.l, y], [box.l + box.w, y]], T.external, 2.0);
    drawMath(ctx, `t=${(state.frac * res.t_end).toFixed(2)}\\,\\mathrm{s}`, box.l + 12, Math.max(box.t + 16, y - 8), { size: 14, color: T.external });
  },
  charts(res, state, T) {
    const nf = res.frame_times.length;
    const idx = indexAt(nf, state.frac);
    const xgrid = Array.from({ length: res.n }, (_, i) => (i * res.length) / res.n);
    const probe = {
      title: "中心探针 $u(L/2,t)$",
      series: [{ x: res.probe_t, y: res.probe_u, color: T.speed, width: 1.6 }],
      opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "u\\,/\\,\\mathrm{m}", legend: false, markerX: res.frame_times[idx] },
    };
    const energy = {
      title: "平均能量密度与理论值",
      series: [
        { x: res.energy_t, y: res.energy_density, color: T.speed, width: 1.7, label: "FDTD" },
        { x: res.energy_t, y: res.energy_t.map(() => res.expected_density), color: T.external, width: 1.3, dash: true, label: "\\bar w_{\\mathrm{theory}}" },
      ],
      opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "\\bar w\\,/\\,(\\mathrm{J/m})", legend: true, markerX: res.frame_times[idx] },
    };
    if (state.mode === "probe") {
      const cur = snapshot(res, idx);
      const init = snapshot(res, 0);
      return [
        {
          title: "波场快照 $u(x)$",
          series: [
            { x: xgrid, y: cur, color: T.speed, width: 1.7, label: "当前" },
            { x: xgrid, y: init, color: T.muted, width: 1.2, dash: true, label: "t=0" },
          ],
          opts: { xLabel: "x\\,/\\,\\mathrm{m}", yLabel: "u\\,/\\,\\mathrm{m}", legend: true },
        },
        probe,
      ];
    }
    return state.mode === "density" ? [energy, probe] : [probe, energy];
  },
  readouts(res, state) {
    const idx = indexAt(res.probe_t.length, state.frac);
    const ei = Math.min(idx, res.energy_density.length - 1);
    return [
      { label: "探针位移 $u(L/2)$", value: res.probe_u[idx].toFixed(4), unit: "m" },
      { label: "频率 $f=mc/L$", value: res.frequency.toFixed(3), unit: "Hz", accent: true },
      { label: "平均能量密度", value: res.energy_density[ei].toFixed(4), unit: "J/m" },
      { label: "实测 / 理论", value: res.density_ratio.toFixed(4), unit: "" },
      { label: "能量相对漂移", value: sciLabel(res.energy_rel_drift), unit: "" },
      { label: "Courant 数 $r$", value: res.cfl.toFixed(2), unit: "" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.t_end * frac).toFixed(2)}\\ \\mathrm{s}$`,
};
