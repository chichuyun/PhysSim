<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { TUNNEL_MODES, simulatePotentialTunnel, type TunnelMode, type TunnelSim } from "../lib/viz/potentialTunnel";
  import { drawLineChart, revealSeries } from "../lib/viz/chart";
  import { drawMath } from "../lib/viz/mathText";
  import { fitCanvas, getTheme, type VizTheme } from "../lib/viz/theme";
  import MixedTex from "../components/MixedTex.svelte";
  import ReadoutLegend from "../components/ReadoutLegend.svelte";
  import { sciLabel } from "../lib/viz/sci";
  import type { PlaybackState } from "../lib/playback";
  import type { ReadoutSpec } from "../lib/viz/stage";
  import { uiPixelRatio } from "../lib/viz/theme";

  let { params, playback }: { params: Record<string, number>; playback: PlaybackState } = $props();

  let wrap: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let chartTe: HTMLCanvasElement;
  let chartProb: HTMLCanvasElement;
  let T: VizTheme;

  const FRAME_STEP = 0.021;
  let result = $state<TunnelSim | null>(null);
  let errorMsg = $state<string | null>(null);

  let timer: number | undefined;
  let raf = 0;
  let lastTs: number | null = null;
  let lastChart = 0;
  let revision = 0;
  let lastKey = "";

  let frameCount = $derived(result ? result.frame_times_fs.length : 0);
  let frame = $derived(
    result && playback.duration > 0
      ? Math.min(frameCount - 1, Math.max(0, (playback.currentTime / playback.duration) * (frameCount - 1)))
      : 0,
  );
  let frameIndex = $derived(Math.min(frameCount - 1, Math.max(0, Math.round(frame))));
  let tunnelReadouts = $derived<ReadoutSpec[]>([
    { label: "$T_{\\text{CN}}$(终态右区)", value: result ? (result.t_cn * 100).toPrecision(3) : "-", unit: "%", accent: true },
    { label: "$T$ 加权理论", value: result ? (result.t_weighted * 100).toPrecision(3) : "-", unit: "%" },
    { label: "$T(E_0)$", value: result ? (result.t_at_e0 * 100).toPrecision(3) : "-", unit: "%" },
    { label: "归一误差", value: result ? sciLabel(result.norm_error) : "-" },
    { label: "当前时刻", value: result ? result.frame_times_fs[frameIndex].toFixed(1) : "-", unit: "fs" },
    { label: "当前右区概率", value: result ? (result.p_right[frameIndex] * 100).toPrecision(3) : "-", unit: "%" },
  ]);
  const tunnelSwatches = [
    { label: "初态 $|\\psi|^2$", color: "var(--color-muted)", dash: true },
    { label: "当前 $|\\psi|^2$", color: "var(--color-speed)" },
  ];

  $effect(() => {
    if (result && frameCount > 0) {
      playback.timeText = `${result.frame_times_fs[frameIndex].toFixed(0)} fs`;
    }
  });

  async function run() {
    const rev = ++revision;
    const t0 = performance.now();
    try {
      const mid = TUNNEL_MODES.some((m) => m.id === playback.mode) ? (playback.mode as TunnelMode) : "square";
      playback.mode = mid;
      const r = simulatePotentialTunnel(mid, {
        v0: params.v0_ev,
        width: params.width_nm,
        energy: params.energy_ev,
        sigma: params.sigma_nm,
      });
      if (rev !== revision) return;
      result = r;
      playback.modes = TUNNEL_MODES;
      playback.duration = Math.max(FRAME_STEP, (r.frame_times_fs.length - 1) * FRAME_STEP);
      playback.currentTime = 0;
      playback.playing = true;
      playback.timeLabel = "演化时刻";
      playback.timeText = `${r.frame_times_fs[0].toFixed(0)} fs`;
      errorMsg = null;
      playback.status = `求解 ${(performance.now() - t0).toFixed(0)} ms | ${r.frame_times_fs.length} 帧 | 网格 ${r.grid_n} 点`;
    } catch (err) {
      if (rev !== revision) return;
      errorMsg = err instanceof Error ? err.message : String(err);
      playback.status = result ? "计算失败，保留上一次有效结果" : "计算失败";
    }
  }

  $effect(() => {
    const key = JSON.stringify([playback.mode, params.v0_ev, params.width_nm, params.energy_ev, params.sigma_nm]);
    if (lastKey === "") {
      lastKey = key;
      return;
    }
    if (key === lastKey) return;
    lastKey = key;
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      playback.playing = false;
      void run();
    }, 80);
  });

  function draw() {
    const fit = fitCanvas(canvas);
    if (!fit || !T) return;
    const { w, h, ctx } = fit;
    const dpr = uiPixelRatio(1.5);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, w, h);
    const pad = { l: 74, r: 18, t: 24, b: 46 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    if (!result) {
      ctx.fillStyle = T.muted;
      ctx.font = `18px ${T.fontSong}`;
      ctx.fillText("暂无有效结果", pad.l, pad.t + 24);
      return;
    }
    const r = result;
    const n = r.grid_n;
    const nf = r.frame_times_fs.length;
    const fpos = Math.min(nf - 1, Math.max(0, frame)), f0 = Math.floor(fpos), f1 = Math.min(nf - 1, f0 + 1), fa = fpos - f0;
    const sample = (k: number) => r.frames[f0 * n + k] * (1 - fa) + r.frames[f1 * n + k] * fa;
    const xMin = r.x_min;
    const xMax = r.x_max;
    let yMax = 1e-6;
    for (let k = 0; k < n; k++) yMax = Math.max(yMax, sample(k), r.frames[k]);
    yMax *= 1.18;
    const sx = (x: number) => pad.l + ((x - xMin) / (xMax - xMin)) * pw;
    const sy = (y: number) => pad.t + (1 - y / yMax) * ph;
    const plotBottom = pad.t + ph;

    // White paper background only (keep grid, remove the translucent wash).

    // Potential profile V(x): smooth amber area with a warm gradient and glow line.
    const vMax = Math.max(0.25, params.v0_ev * 1.15, ...r.potential_ev);
    const vH = ph * 0.30;
    const vy = (v: number) => plotBottom - Math.max(0, Math.min(1, v / vMax)) * vH;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(sx(xMin), plotBottom);
    for (let k = 0; k < n; k++) { const x = xMin + ((xMax - xMin) * k) / (n - 1); ctx.lineTo(sx(x), vy(r.potential_ev[k])); }
    ctx.lineTo(sx(xMax), plotBottom);
    ctx.closePath();
    const vGrad = ctx.createLinearGradient(0, plotBottom - vH, 0, plotBottom);
    vGrad.addColorStop(0, "rgba(245,158,11,0.34)");
    vGrad.addColorStop(1, "rgba(253,230,138,0.08)");
    ctx.fillStyle = vGrad;
    ctx.fill();
    ctx.beginPath();
    for (let k = 0; k < n; k++) { const x = xMin + ((xMax - xMin) * k) / (n - 1); if (k === 0) ctx.moveTo(sx(x), vy(r.potential_ev[k])); else ctx.lineTo(sx(x), vy(r.potential_ev[k])); }
    ctx.strokeStyle = "#d97706"; ctx.lineWidth = 2.2; ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(217,119,6,0.3)"; ctx.shadowBlur = 5;
    ctx.stroke();
    ctx.restore();

    // Ticks and open axes only: keep the x axis and y axis, no top/right frame.
    ctx.font = `16px ${T.fontLatin}, ${T.fontSong}`;
    ctx.fillStyle = T.muted;
    for (let i = 0; i <= 4; i++) {
      const xv = xMin + ((xMax - xMin) * i) / 4;
      ctx.textAlign = "center";
      ctx.fillText(Math.round(xv).toString(), sx(xv), plotBottom + 14);
    }
    for (let i = 0; i <= 4; i++) {
      const yv = (yMax * i) / 4;
      ctx.textAlign = "right";
      ctx.fillText(yv.toFixed(2), pad.l - 8, sy(yv) + 3);
    }
    ctx.strokeStyle = "rgba(148,163,184,0.75)"; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, plotBottom);
    ctx.lineTo(pad.l + pw, plotBottom);
    ctx.stroke();
    drawMath(ctx, "x\\,/\\,\\text{nm}", pad.l + pw / 2, h - 4, { size: 18, color: T.body, align: "center", baseline: "bottom" });
    ctx.save();
    ctx.translate(18, pad.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    drawMath(ctx, "|\\psi(x,t)|^2\\,/\\,\\text{nm}^{-1}", 0, 0, { size: 16, color: T.body, align: "center", baseline: "middle" });
    ctx.restore();

    const curveAt = (idx: number, k: number) => r.frames[idx * n + k];
    const drawCurve = (idx: number, color: string, lw: number, dash: number[], alpha = 1, glow = 0) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.lineJoin = "round";
      ctx.setLineDash(dash);
      if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
      ctx.beginPath();
      for (let k = 0; k < n; k++) {
        const x = xMin + ((xMax - xMin) * k) / (n - 1);
        const y = curveAt(idx, k);
        if (k === 0) ctx.moveTo(sx(x), sy(y));
        else ctx.lineTo(sx(x), sy(y));
      }
      ctx.stroke();
      ctx.restore();
    };
    // Filled probability density under the current wave packet.
    ctx.save();
    const fGrad = ctx.createLinearGradient(0, pad.t, 0, plotBottom);
    fGrad.addColorStop(0, "rgba(37,99,235,0.30)");
    fGrad.addColorStop(0.7, "rgba(37,99,235,0.10)");
    fGrad.addColorStop(1, "rgba(37,99,235,0.01)");
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.moveTo(sx(xMin), plotBottom);
    for (let k = 0; k < n; k++) {
      const x = xMin + ((xMax - xMin) * k) / (n - 1);
      ctx.lineTo(sx(x), sy(sample(k)));
    }
    ctx.lineTo(sx(xMax), plotBottom);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    drawCurve(0, "#94a3b8", 1.5, [6, 4], 0.9, 0);
    drawCurve(f0, T.speed, 2.8, [], 1, 7);
  }

  function drawCharts() {
    if (!result || !T) return;
    const progress = frameCount > 1 ? frameIndex / (frameCount - 1) : 1;
    const teCount = Math.max(2, Math.round(progress * (result.te_energy_ev.length - 1)) + 1);
    drawLineChart(
      chartTe,
      revealSeries([
        {
          x: result.te_energy_ev,
          y: result.te_log10,
          color: T.speed,
          width: 2.0,
          label: "\\log_{10} T(E)",
        },
      ], teCount),
      {
        xLabel: "E\\,/\\,\\text{eV}",
        yLabel: "\\log_{10} T",
        xMin: 0,
        xMax: Math.max(2.5, params.v0_ev * 1.8),
        yMin: -9,
        yMax: 0.5,
        legendPos: "br",
        markerX: params.energy_ev,
        markerY: Math.log10(Math.max(1e-12, result.t_at_e0)),
      },
    );
    const t = result.frame_times_fs;
    const probCount = Math.min(t.length, Math.max(2, frameIndex + 1));
    drawLineChart(
      chartProb,
      revealSeries([
        { x: t, y: result.p_left, color: T.speed, width: 1.7, label: "P_L\\ (\\text{左区})" },
        { x: t, y: result.p_barrier, color: T.external, width: 1.7, label: "P_B\\ (\\text{势垒区})" },
        { x: t, y: result.p_right, color: T.energy, width: 1.8, label: "P_R\\ (\\text{右区})" },
      ], probCount),
      {
        xLabel: "t\\,/\\,\\text{fs}",
        yLabel: "P",
        xMin: 0,
        xMax: t[t.length - 1],
        yMin: 0,
        yMax: 1.02,
        legendPos: "lm",
        markerX: result.frame_times_fs[frameIndex],
      },
    );
  }

  function loop(ts: number) {
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (playback.playing && result && playback.duration > 0) {
      const next = Math.min(playback.duration, playback.currentTime + dt * playback.rate);
      playback.currentTime = next;
      if (next >= playback.duration) playback.playing = false;
    }
    draw();
    if (ts - lastChart > 100 || !playback.playing) {
      drawCharts();
      lastChart = ts;
    }
    raf = requestAnimationFrame(loop);
  }

  onMount(() => {
    T = getTheme();
    const ro = new ResizeObserver(draw);
    ro.observe(wrap);
    raf = requestAnimationFrame(loop);
    void run();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (timer !== undefined) clearTimeout(timer);
    };
  });

  onDestroy(() => {
    revision++;
  });
</script>

<div class="view-root tunnel-layout">
  <div class="viz-primary">
    <div class="canvas-wrap tall" bind:this={wrap}>
      <canvas bind:this={canvas} aria-label="量子波包隧穿动画"></canvas>
      <div class="tunnel-stats">
        <ReadoutLegend readouts={tunnelReadouts} />
      </div>
      <div class="tunnel-swatches">
        <ReadoutLegend readouts={[]} swatches={tunnelSwatches} />
      </div>
      {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
    </div>
  </div>

  <div class="chart-row">
    <div class="chart-card">
      <div class="chart-title"><b>透射系数 - 能量</b><span><MixedTex text="传输矩阵 $T(E)$,游标为当前 $E_0$" /></span></div>
      <div class="chart-canvas"><canvas bind:this={chartTe}></canvas></div>
    </div>
    <div class="chart-card">
      <div class="chart-title"><b>分区概率 - 时间</b><span><MixedTex text="$P_L + P_B + P_R \equiv 1$" /></span></div>
      <div class="chart-canvas"><canvas bind:this={chartProb}></canvas></div>
    </div>
  </div>
</div>

<style>
  .tunnel-layout .viz-primary {
    flex: 0 0 54%;
    min-height: 230px;
  }
  .tunnel-layout .canvas-wrap {
    height: auto;
    min-height: 0;
    flex: 1 1 auto;
  }
  .tunnel-layout .chart-row {
    flex: 1 1 auto;
    min-height: 0;
  }
  .tunnel-layout .chart-card,
  .tunnel-layout .chart-canvas {
    min-height: 0;
  }
  .tunnel-layout .chart-canvas {
    flex: 1 1 auto;
    height: auto;
  }
  .tunnel-stats,
  .tunnel-swatches {
    position: absolute;
    top: 12px;
    z-index: 2;
    pointer-events: none;
  }
  .tunnel-stats {
    left: 78px;
    top: 10px;
  }
  .tunnel-swatches {
    right: 16px;
  }
  .tunnel-stats :global(.readout-legend),
  .tunnel-swatches :global(.readout-legend) {
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    width: max-content;
    text-shadow: 0 0 3px var(--color-surface), 0 0 6px var(--color-surface);
  }
  .tunnel-stats :global(.readout-legend) {
    min-width: 250px;
  }
  .tunnel-stats :global(.legend-grid) {
    row-gap: 2px;
  }
  .tunnel-stats :global(.readout-label),
  .tunnel-swatches :global(.swatch-item) {
    font-size: 15px;
    line-height: 1.35;
  }
  .tunnel-swatches :global(.swatch-grid) {
    row-gap: 4px;
    margin-bottom: 0;
  }
</style>
