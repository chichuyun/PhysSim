import { runModel } from "../../models";
import type { BeatsResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawStageMath } from "../mathText";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, sampleAt, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

function lowerBound(values: number[], target: number): number {
  let lo = 0;
  let hi = values.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (values[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function harmonicAmplitudes(res: BeatsResult): number[] {
  const out: number[] = [];
  const base = res.peak1_hz;
  for (let k = 1; k <= res.harmonics; k++) {
    const lo = k * base - Math.max(2.0, k * 0.25 * res.beat_hz);
    const hi = k * (base + res.beat_hz) + Math.max(2.0, k * 0.25 * res.beat_hz);
    let m = 0;
    for (let i = 0; i < res.spec_freq.length; i++) {
      if (res.spec_freq[i] >= lo && res.spec_freq[i] <= hi) m = Math.max(m, res.spec_mag[i]);
    }
    out.push(m);
  }
  return out;
}

export const beatsAdapter: ViewAdapter<BeatsResult> = {
  duration: 1.5,
  defaultMode: "waveform",
  modes: [
    { id: "waveform", label: "时域波形" },
    { id: "spectrum", label: "幅度谱" },
    { id: "timbre", label: "谐波音色" },
  ],
  run: (p) => runModel("beats", { f1: p.f1, beat_hz: p.beat_hz, harmonics: p.harmonics, rolloff: p.rolloff, even_gain: p.even_gain, duration: p.duration }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 60, 22, 22, 42);
    if (state.mode === "spectrum") {
      const fmax = Math.max(100, res.spec_freq[res.spec_freq.length - 1] ?? 1000);
      grid(ctx, box, T, 5, 4, ticks(0, fmax, 5), ticks(0, 1.0, 4));
      axisLabels(ctx, W, H, T, "f\\,/\\,\\text{Hz}", "\\text{归一化幅度}");
      const px = (f: number) => box.l + (f / fmax) * box.w;
      polyline(ctx, res.spec_freq.map((f, i) => [px(f), box.t + (1 - res.spec_mag[i] / 1.05) * box.h]), T.speed, 1.9);
      polyline(ctx, [[px(res.peak1_hz), box.t], [px(res.peak1_hz), box.t + box.h]], T.external, 1.2, { dash: [4, 3] });
      polyline(ctx, [[px(res.peak2_hz), box.t], [px(res.peak2_hz), box.t + box.h]], T.external, 1.2, { dash: [4, 3] });
      drawStageMath(ctx, `f_1=${res.peak1_hz.toFixed(2)}\\,\\text{Hz}`, px(res.peak1_hz) + 8, box.t + 18, { size: 14, color: T.external });
      drawStageMath(ctx, `f_2=${res.peak2_hz.toFixed(2)}\\,\\text{Hz}`, px(res.peak2_hz) + 8, box.t + 18, { size: 14, color: T.external });
      return;
    }
    if (state.mode === "timbre") {
      const amps = harmonicAmplitudes(res);
      const ymax = Math.max(1.05, ...amps) * 1.08;
      grid(ctx, box, T, res.harmonics, 4, Array.from({ length: res.harmonics + 1 }, () => ""), ticks(0, ymax, 4));
      axisLabels(ctx, W, H, T, "\\text{谐波阶数 }k", "\\text{归一化幅度}");
      const step = box.w / res.harmonics;
      const bw = step * 0.58;
      for (let k = 0; k < res.harmonics; k++) {
        const h = (amps[k] / ymax) * box.h;
        const x = box.l + step * (k + 0.5);
        ctx.fillStyle = k % 2 === 0 ? T.speed : T.external;
        ctx.globalAlpha = 0.8;
        ctx.fillRect(x - bw / 2, box.t + box.h - h, bw, h);
        ctx.globalAlpha = 1;
        drawStageMath(ctx, String(k + 1), x, box.t + box.h + 13, { size: 13, color: T.muted, align: "center", baseline: "middle" });
      }
      ctx.fillStyle = T.paper;
      ctx.globalAlpha = 0.92;
      ctx.fillRect(box.l + 10, box.t + 10, 250, 58);
      ctx.globalAlpha = 1;
      drawStageMath(ctx, `K=${res.harmonics},\\quad p=${res.rolloff.toFixed(1)},\\quad g_e=${res.even_gain.toFixed(2)}`, box.l + 18, box.t + 24, { size: 14, color: T.body });
      drawStageMath(ctx, `\\text{谱质心 }\\bar f=${res.spectral_centroid_hz.toFixed(1)}\\,\\text{Hz}`, box.l + 18, box.t + 48, { size: 14, color: T.body });
      return;
    }
    // Waveform mode: zoom on a 25 ms window around the cursor so individual
    // carrier cycles and the slowly varying envelope are both visible.
    const tc = state.frac * res.duration;
    const half = 0.012;
    const lo = tc - half;
    const hi = tc + half;
    grid(ctx, box, T, 4, 4, ["-12", "-6", "0", "6", "12"], ticks(-2.0, 2.0, 4));
    axisLabels(ctx, W, H, T, "(t-t_c)\\,/\\,\\text{ms}", "\\text{归一化位移}");
    const px = (t: number) => box.l + ((t - lo) / (hi - lo)) * box.w;
    const py = (v: number) => box.t + (1 - (v + 2.0) / 4.0) * box.h;
    let i0 = lowerBound(res.t, lo);
    let i1 = lowerBound(res.t, hi);
    i0 = Math.max(0, i0 - 1);
    i1 = Math.min(res.t.length - 1, i1 + 1);
    const wavePts: Array<[number, number]> = [];
    const envPts: Array<[number, number]> = [];
    for (let i = i0; i <= i1; i++) {
      wavePts.push([px(res.t[i]), py(res.wave[i])]);
      envPts.push([px(res.t[i]), py(res.envelope[i])]);
    }
    polyline(ctx, wavePts, T.speed, 1.8);
    polyline(ctx, envPts, T.external, 1.8);
    polyline(ctx, envPts.map(([x, y]) => [x, box.t + box.h - (y - box.t)] as [number, number]), T.external, 1.3, { alpha: 0.65 });
    const cx = px(tc);
    polyline(ctx, [[cx, box.t], [cx, box.t + box.h]], T.muted, 1.1, { dash: [4, 3] });
    dot(ctx, cx, py(sampleAt(res.wave, state.frac)), 5.2, T.external, T.paper);
  },
  charts(res, state, T) {
    const idx = indexAt(res.t.length, state.frac);
    const specMax = Math.max(100, Math.ceil((res.spec_freq[res.spec_freq.length - 1] ?? 1000) / 100) * 100);
    return [
      {
        title: "时域波形与拍频包络",
        series: [
          { x: res.t, y: res.wave, color: T.speed, width: 0.65, alpha: 0.38, label: "$x(t)$" },
          { x: res.t, y: res.envelope, color: T.external, width: 1.6, label: "$\\text{包络上界}$" },
        ],
        opts: {
          xLabel: "t\\,/\\,\\text{s}",
          yLabel: "\\text{归一化位移}",
          legend: true,
          markerX: res.t[idx],
          xMin: 0,
          xMax: res.duration,
          xStep: res.duration <= 1.0 ? 0.2 : 0.5,
          pad: { l: 78 },
        },
      },
      {
        title: "归一化幅度谱",
        series: [{ x: res.spec_freq, y: res.spec_mag, color: T.speed, width: 1.5 }],
        opts: {
          xLabel: "f\\,/\\,\\text{Hz}",
          yLabel: "\\text{归一化幅度}",
          legend: false,
          xMin: 0,
          xMax: specMax,
          xStep: 100,
          yMin: 0,
          yMax: 1.08,
          pad: { l: 78 },
        },
      },
    ];
  },
  readouts(res) {
    return [
      { label: "拍频 $\\Delta f$", value: res.resolved ? res.beat_measured_hz.toFixed(3) : "欠分辨", unit: res.resolved ? "Hz" : "", accent: true },
      { label: "理论拍周期", value: res.beat_period.toFixed(3), unit: "s" },
      { label: "基频双峰", value: res.resolved ? `${res.peak1_hz.toFixed(2)} / ${res.peak2_hz.toFixed(2)}` : "-", unit: res.resolved ? "Hz" : "" },
      { label: "谱质心", value: res.spectral_centroid_hz.toFixed(1), unit: "Hz" },
      { label: "RMS", value: res.rms.toFixed(3), unit: "" },
      { label: "Parseval 误差", value: sciLabel(res.parseval_rel_error), unit: "" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.duration * frac).toFixed(3)}\\ \\text{s}$`,
};
