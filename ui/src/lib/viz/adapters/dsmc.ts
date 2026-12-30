import { runModel } from "../../models";
import type { DsmcResult } from "../../models/types";
import { drawStageMath } from "../mathText";
import { grid, indexAt, plotBox, type ViewAdapter } from "../stage";
import { niceAxis } from "../axisTicks";
import { revealSeries } from "../chart";

/** Reversed spectrum: slow particles are warm red, fast particles violet. */
function inverseSpectrum(t: number, alpha = 1): string {
  const q = Math.max(0, Math.min(1, t));
  const stops: Array<[number, [number, number, number]]> = [
    [0.0, [190, 24, 45]],
    [0.18, [239, 95, 45]],
    [0.36, [250, 204, 82]],
    [0.52, [121, 201, 120]],
    [0.68, [42, 172, 196]],
    [0.84, [67, 86, 176]],
    [1.0, [88, 34, 150]],
  ];
  let i = 0;
  while (i < stops.length - 2 && q > stops[i + 1][0]) i++;
  const [t0, c0] = stops[i], [t1, c1] = stops[i + 1];
  const u = Math.min(1, Math.max(0, (q - t0) / Math.max(1e-9, t1 - t0)));
  const ch = (k: number) => Math.round(c0[k] + (c1[k] - c0[k]) * u);
  return `rgba(${ch(0)},${ch(1)},${ch(2)},${alpha})`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

const histCache = new WeakMap<DsmcResult, { frames: number[][]; max: number }>();
function frameSpeedHists(res: DsmcResult): { frames: number[][]; max: number } {
  const hit = histCache.get(res);
  if (hit) return hit;
  const nb = res.speed_bins_m_s.length;
  const dv = nb > 1 ? res.speed_bins_m_s[1] - res.speed_bins_m_s[0] : 1;
  const nf = res.frame_times_s.length;
  const N = Math.max(1, res.particles);
  const frames: number[][] = [];
  let mx = 1e-12;
  for (let f = 0; f < nf; f++) {
    const counts = new Array<number>(nb).fill(0);
    const off = f * res.particles;
    for (let i = 0; i < res.particles; i++) {
      const v = res.frames_speed[off + i] ?? 0;
      const bi = Math.max(0, Math.min(nb - 1, Math.floor(v / Math.max(1e-9, dv))));
      counts[bi] += 1;
    }
    const pdf = counts.map((c) => c / (N * Math.max(1e-9, dv)));
    for (const v of pdf) if (v > mx) mx = v;
    frames.push(pdf);
  }
  const out = { frames, max: mx };
  histCache.set(res, out);
  return out;
}

export const dsmcAdapter: ViewAdapter<DsmcResult> = {
  duration: 4.0,
  defaultMode: "flow",
  modes: [],
  run: (p) => runModel("dsmc", { kn: p.kn, mach: p.mach, particles: p.particles, temp_inf_k: p.temp_inf_k, steps: p.steps }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    if (state.mode === "speed") {
      const box = plotBox(W, H, 72, 26, 28, 48);
      const vmax = res.speed_bins_m_s[res.speed_bins_m_s.length - 1] * 1.04;
      const ax = niceAxis(0, vmax, 4);
      const ay = niceAxis(0, Math.max(...res.speed_hist_pdf) * 1.12, 4, { min: 0 });
      grid(ctx, box, T, ax.ticks.length - 1, ay.ticks.length - 1, ax.ticks.map((v) => v.toFixed(0)), ay.ticks.map((v) => v.toFixed(2)));
      drawStageMath(ctx, "v\\,/\\,(\\text{m/s})", box.l + box.w / 2, H - 12, { size: 13.5, color: T.body, align: "center", baseline: "middle" });
      ctx.save();
      ctx.translate(box.l - 46, box.t + box.h / 2);
      ctx.rotate(-Math.PI / 2);
      drawStageMath(ctx, "\\text{pdf}\\,/\\,(\\text{s/m})", 0, 0, { size: 13.5, color: T.body, align: "center", baseline: "middle" });
      ctx.restore();
      const n = res.speed_bins_m_s.length;
      const bw = box.w / Math.max(1, n);
      for (let i = 0; i < n; i++) {
        const x = box.l + (res.speed_bins_m_s[i] / Math.max(1e-9, ax.max)) * box.w;
        const hh = (res.speed_hist_pdf[i] / Math.max(1e-9, ay.max)) * box.h;
        ctx.fillStyle = inverseSpectrum((res.speed_bins_m_s[i] / Math.max(1e-9, vmax)), 0.86);
        ctx.fillRect(x - bw * 0.44, box.t + box.h - hh, Math.max(1, bw * 0.88), hh);
      }
      return;
    }

    const nf = res.frame_times_s.length;
    const fi = indexAt(nf, state.frac);
    const top = 22, bottom = 12, left = 14, right = 88;
    const availW = Math.max(200, W - left - right), availH = Math.max(160, H - top - bottom);
    // Fill the whole upper stage; the 2:1 domain widens slightly to use all space.
    const w = availW, h = availH;
    const x0 = left, y0 = top;
    const px = (x: number) => x0 + (x / res.domain_lx_m) * w;
    const py = (y: number) => y0 + (0.5 - y / res.domain_ly_m) * h;

    // Domain card with soft sky gradient and faint free-stream streamlines.
    ctx.save();
    roundRect(ctx, x0, y0, w, h, 12);
    const bg = ctx.createLinearGradient(0, y0, 0, y0 + h);
    bg.addColorStop(0, "#eef7ff");
    bg.addColorStop(0.55, "#f5faff");
    bg.addColorStop(1, "#eef4fb");
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = "rgba(56,132,190,0.20)";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([7, 7]);
    for (const fy of [0.18, 0.38, 0.62, 0.82]) {
      const yy = y0 + h * fy;
      ctx.beginPath();
      ctx.moveTo(x0 + 10, yy);
      ctx.lineTo(x0 + w - 10, yy);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(56,132,190,0.30)";
    for (const fx of [0.12, 0.48, 0.86]) {
      for (const fy of [0.18, 0.38, 0.62, 0.82]) {
        const xx = x0 + w * fx, yy = y0 + h * fy;
        ctx.beginPath();
        ctx.moveTo(xx + 8, yy);
        ctx.lineTo(xx, yy - 4.2);
        ctx.lineTo(xx, yy + 4.2);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();

    const vmax = Math.max(...res.frames_speed) || 1;
    const offP = fi * res.particles * 2, offS = fi * res.particles;
    const rParticle = Math.max(2.0, Math.min(3.1, h / 175));
    ctx.save();
    roundRect(ctx, x0, y0, w, h, 12);
    ctx.clip();
    // Subtle particle halos then solid cores, coloured by the reversed spectrum.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < res.particles; i++) {
        const t = Math.min(1, res.frames_speed[offS + i] / vmax);
        const x = px(res.frames_pos[offP + 2 * i]);
        const y = py(res.frames_pos[offP + 2 * i + 1]);
        if (pass === 0) {
          ctx.fillStyle = inverseSpectrum(t, 0.14);
          ctx.beginPath(); ctx.arc(x, y, rParticle * 2.2, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = inverseSpectrum(t, 0.95);
          ctx.beginPath(); ctx.arc(x, y, rParticle, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    // Obstacle: softly shaded metallic cylinder.
    const cx = px(res.obstacle_center_x_m), cy = py(0);
    const rr = (res.obstacle_radius_m / res.domain_ly_m) * h;
    const halo = ctx.createRadialGradient(cx, cy, rr * 1.02, cx, cy, rr * 1.28);
    halo.addColorStop(0, "rgba(30,64,120,0.16)");
    halo.addColorStop(1, "rgba(30,64,120,0)");
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, cy, rr * 1.28, 0, Math.PI * 2); ctx.fill();
    const steel = ctx.createRadialGradient(cx - rr * 0.38, cy - rr * 0.42, rr * 0.08, cx, cy, rr * 1.06);
    steel.addColorStop(0, "#ffffff");
    steel.addColorStop(0.26, "#dbe6f0");
    steel.addColorStop(0.62, "#94a7ba");
    steel.addColorStop(0.88, "#526477");
    steel.addColorStop(1, "#2f3e4d");
    ctx.fillStyle = steel;
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(30,41,59,0.78)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.62)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, rr * 0.84, Math.PI * 1.08, Math.PI * 1.6);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    roundRect(ctx, x0, y0, w, h, 12);
    ctx.strokeStyle = "rgba(100,116,139,0.48)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Same-height colour bar on the right, reversed spectrum.
    const cbX = x0 + w + 16, cbW = 16, cbH = h;
    drawStageMath(ctx, "v\\,/\\,(\\text{m/s})", cbX - 2, y0 - 11, { size: 12.5, color: T.body, baseline: "middle" });
    const steps = 160;
    for (let i = 0; i < steps; i++) {
      const t = 1 - i / (steps - 1);
      ctx.fillStyle = inverseSpectrum(t, 1);
      ctx.fillRect(cbX, y0 + (i * cbH) / steps, cbW, cbH / steps + 0.8);
    }
    ctx.save();
    ctx.strokeStyle = "rgba(100,116,139,0.42)";
    ctx.lineWidth = 1;
    ctx.strokeRect(cbX + 0.5, y0 + 0.5, cbW - 1, cbH - 1);
    ctx.restore();
    const vAxis = niceAxis(0, vmax, 5);
    for (const tick of vAxis.ticks) {
      if (tick < -1e-9 || tick > vmax * 1.02) continue;
      const yy = y0 + (1 - tick / Math.max(1e-9, vmax)) * cbH;
      ctx.save();
      ctx.strokeStyle = T.muted; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cbX + cbW, yy); ctx.lineTo(cbX + cbW + 4, yy); ctx.stroke();
      ctx.restore();
      drawStageMath(ctx, tick.toFixed(0), cbX + cbW + 8, yy, { size: 11.5, color: T.muted, baseline: "middle" });
    }
  },
  charts(res, state, T) {
    const nf = res.frame_times_s.length;
    const fi = indexAt(nf, state.frac);
    const useFrameTemp = res.frame_temp_k?.length === nf;
    const tempT = useFrameTemp ? res.frame_times_s : res.sample_times_s;
    const tempV = useFrameTemp ? res.frame_temp_k : res.sample_temp_k;
    const xMs = tempT.map((v) => v * 1000);
    const tempKeep = useFrameTemp ? Math.max(2, fi + 1) : Math.max(2, indexAt(tempT.length, state.frac) + 1);
    const tempSeries = revealSeries([
      { x: xMs, y: tempV, color: T.speed, width: 1.5 },
      { x: xMs, y: xMs.map(() => res.temp_inf_k), color: T.external, width: 1.2, dash: true },
    ], tempKeep);
    const hists = frameSpeedHists(res);
    const pdfRaw = hists.max;
    const pdfMax = Math.ceil(pdfRaw / 0.0005) * 0.0005;
    const yTicks = Array.from({ length: Math.round(pdfMax / 0.0005) + 1 }, (_, i) => i * 0.0005);
    const currentPdf = hists.frames[Math.min(hists.frames.length - 1, fi)] ?? res.speed_hist_pdf;
    return [
      {
        title: "采样区热运动温度",
        hint: "曲线从 t = 0 随当前时刻延伸",
        series: tempSeries,
        opts: {
          xLabel: "t\\,/\\,\\text{ms}", yLabel: "T\\,/\\,\\text{K}", legend: false,
          markerX: res.frame_times_s[fi] * 1000,
          xMin: 0, xMax: res.frame_times_s[nf - 1] * 1000,
          yMin: Math.min(res.temp_inf_k, ...tempV) * 0.94,
          yMax: Math.max(res.temp_inf_k, ...tempV) * 1.05,
          pad: { l: 86 },
        },
      },
      {
        title: "采样速率分布",
        hint: "分布随当前时刻变化",
        series: [{ x: res.speed_bins_m_s, y: currentPdf, color: T.speed, width: 1.7 }],
        opts: {
          xLabel: "v\\,/\\,(\\text{m/s})", yLabel: "\\text{pdf}", legend: false,
          yMin: 0, yMax: pdfMax, yStep: 0.0005, yTicks, yFormat: (v: number) => v.toFixed(4),
          pad: { l: 112 },
        },
      },
    ];
  },
  readouts(res) {
    return [
      { label: "$\\text{Kn}$", value: res.kn.toFixed(2), unit: "", accent: true },
      { label: "$M$", value: res.mach.toFixed(2), unit: "" },
      { label: "粒子数 $N$", value: String(res.particles), unit: "" },
      { label: "来流速度 $u_\\infty$", value: res.inflow_speed_m_s.toFixed(1), unit: "m/s" },
      { label: "模拟碰撞次数", value: String(res.collisions), unit: "次" },
      { label: "平均流向速度", value: res.mean_vx_m_s.toFixed(1), unit: "m/s" },
      { label: "采样温度", value: res.temp_measured_k.toFixed(1), unit: "K" },
      { label: "温度相对偏差", value: `${(res.temp_rel_error * 100).toFixed(2)} %`, unit: "" },
      { label: "碰撞率 请求 / 实现", value: `${(res.collision_rate_s / 1000).toFixed(1)} / ${(res.realized_collision_rate_s / 1000).toFixed(1)}`, unit: "$10^3\\,\\text{s}^{-1}$" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.steps * res.dt_s * frac * 1000).toFixed(2)}\\ \\text{ms}$`,
};