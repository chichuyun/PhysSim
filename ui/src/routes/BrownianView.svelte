<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { runModel } from "../lib/models";
  import type { BrownianResult } from "../lib/models/types";
  import { drawLineChart, niceIntegerAxis, revealSeries } from "../lib/viz/chart";
  import { drawMath } from "../lib/viz/mathText";
  import ReadoutLegend from "../components/ReadoutLegend.svelte";
  import MixedTex from "../components/MixedTex.svelte";
  import type { ReadoutSpec } from "../lib/viz/stage";
  import type { PlaybackState } from "../lib/playback";
  import { fitCanvas, getTheme, type VizTheme } from "../lib/viz/theme";
  import { uiPixelRatio } from "../lib/viz/theme";

  let { params, playback }: { params: Record<string, number>; playback: PlaybackState } = $props();

  let wrap: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let chartMsd: HTMLCanvasElement;
  let chartDr: HTMLCanvasElement;
  let chartHist: HTMLCanvasElement;
  let T: VizTheme;

  let result = $state<BrownianResult | null>(null);
  let errorMsg = $state<string | null>(null);

  let timer: number | undefined;
  let raf = 0;
  let lastTs: number | null = null;
  let lastChart = 0;
  let revision = 0;
  const TRACE_DURATION = 2.4;
  let lastKey = "";

  let reveal = $derived(
    playback.duration > 0 ? Math.min(1, Math.max(0, playback.currentTime / playback.duration)) : 0,
  );

  async function run() {
    const rev = ++revision;
    const t0 = performance.now();
    try {
      const r = await runModel("brownian", {
        temp_k: params.temp_k,
        radius_um: params.radius_um,
        eta_mpa_s: params.eta_mpa_s,
        particles: Math.round(params.particles),
        time_s: params.time_s,
        seed: Math.round(params.seed ?? 2026),
      });
      if (rev !== revision) return;
      result = r;
      playback.duration = params.time_s;
      playback.currentTime = 0;
      playback.playing = true;
      errorMsg = null;
      playback.status = `求解 ${(performance.now() - t0).toFixed(1)} ms | ${Math.round(params.particles)} 粒子 x 160 步`;
    } catch (err) {
      if (rev !== revision) return;
      errorMsg = err instanceof Error ? err.message : String(err);
      playback.status = result ? "计算失败，保留上一次有效结果" : "计算失败";
    }
  }

  $effect(() => {
    const key = JSON.stringify([
      params.temp_k,
      params.radius_um,
      params.eta_mpa_s,
      params.particles,
      params.time_s,
      params.seed,
    ]);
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

  let relErrPct = $derived(
    result ? (Math.abs(result.d_fit - result.d_theory) / result.d_theory) * 100 : null,
  );
  let brownianReadouts = $derived<ReadoutSpec[]>([
    { label: "理论 $D$:", value: result ? (result.d_theory * 1e12).toFixed(3) : "-", unit: "$\\mu\\text{m}^{2}/\\text{s}$", accent: true },
    { label: "拟合 $D$:", value: result ? (result.d_fit * 1e12).toFixed(3) : "-", unit: "$\\mu\\text{m}^{2}/\\text{s}$" },
    { label: "相对偏差:", value: relErrPct !== null ? relErrPct.toFixed(1) : "-", unit: "%" },
    { label: "拟合 $R^2$:", value: result ? result.r2.toFixed(5) : "-" },
    { label: "轴向 $\\sigma$:", value: result ? result.sigma_axis_um.toFixed(2) : "-", unit: "μm" },
    { label: "粒子数:", value: String(Math.round(params.particles)), unit: "个" },
  ]);

  function draw() {
    const fit = fitCanvas(canvas);
    if (!fit || !T) return;
    const { w, h, ctx } = fit;
    const dpr = uiPixelRatio(2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, w, h);
    if (!result) {
      ctx.fillStyle = T.muted;
      ctx.font = `15px ${T.fontSong}`;
      ctx.fillText("暂无有效结果", 18, 30);
      return;
    }
    // The stage fills the available column height; draw a rectangular field
    // while keeping every glyph at the body-text scale from §01.
    const padL = 54;
    const padR = 20;
    const padT = 22;
    const padB = 56;
    const availW = Math.max(60, w - padL - padR);
    const availH = Math.max(60, h - padT - padB);
    const plotSide = Math.min(availW, availH);
    const plotW = plotSide;
    const plotH = plotSide;
    const ox = padL + (availW - plotW) / 2;
    const oy = padT + (availH - plotH) / 2;
    let extent = 1e-6;
    for (let i = 0; i < result.trace_um.length; i++) {
      extent = Math.max(extent, Math.abs(result.trace_um[i]));
    }
    const padded = Math.max(extent * 1.12, 1);
    const axisStep = padded <= 10 ? 1 : niceIntegerAxis(padded, 5).step;
    const axisCount = Math.max(1, Math.ceil(padded / axisStep));
    const lim = axisStep * axisCount;
    const sx = (x: number) => ox + plotW / 2 + (x / lim) * (plotW / 2);
    const sy = (y: number) => oy + plotH / 2 - (y / lim) * (plotH / 2);

    const labelFont = 15;
    ctx.strokeStyle = T.grid;
    ctx.lineWidth = 1;
    ctx.font = `${labelFont}px ${T.fontLatin}, ${T.fontSong}`;
    ctx.fillStyle = T.muted;
    ctx.textBaseline = "middle";
    for (let i = -axisCount; i <= axisCount; i++) {
      const v = axisStep * i;
      const px = sx(v);
      const py = sy(v);
      ctx.beginPath();
      ctx.moveTo(px, oy);
      ctx.lineTo(px, oy + plotH);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ox, py);
      ctx.lineTo(ox + plotW, py);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillText(String(v), px, oy + plotH + 18);
      ctx.textAlign = "right";
      ctx.fillText(String(v), ox - 8, py);
    }
    ctx.strokeStyle = T.border;
    ctx.strokeRect(ox, oy, plotW, plotH);
    drawMath(ctx, "x\\,/\\,\\mu\\text{m}", ox + plotW / 2, h - 6, { size: labelFont, color: T.body, align: "center", baseline: "bottom" });
    ctx.save();
    ctx.translate(18, oy + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    drawMath(ctx, "y\\,/\\,\\mu\\text{m}", 0, 0, { size: labelFont, color: T.body, align: "center", baseline: "middle" });
    ctx.restore();

    const pts = result.trace_points;
    const maxIndex = reveal * (pts - 1);
    const palette = [
      "#1f77b4",
      "#d97706",
      "#2ca02c",
      "#9467bd",
      "#d62728",
      "#17a2b8",
      "#8c564b",
      "#e377c2",
      "#7f7f7f",
      "#bcbd22",
      "#393b79",
      "#637939",
      "#8c6d31",
      "#843c39",
      "#7b4173",
      "#3182bd",
    ];
    for (let p = 0; p < result.trace_particles; p++) {
      const base = p * pts * 2;
      const upto = Math.floor(maxIndex);
      ctx.strokeStyle = palette[p % palette.length];
      ctx.lineWidth = 1.7;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      for (let k = 0; k <= upto && k < pts; k++) {
        const x = sx(result.trace_um[base + k * 2]);
        const y = sy(result.trace_um[base + k * 2 + 1]);
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const f = maxIndex - upto;
      if (f > 0 && upto + 1 < pts) {
        const x0 = result.trace_um[base + upto * 2];
        const y0 = result.trace_um[base + upto * 2 + 1];
        const x1 = result.trace_um[base + (upto + 1) * 2];
        const y1 = result.trace_um[base + (upto + 1) * 2 + 1];
        ctx.lineTo(sx(x0 + (x1 - x0) * f), sy(y0 + (y1 - y0) * f));
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      const hi = Math.min(pts - 1, upto);
      ctx.fillStyle = palette[p % palette.length];
      ctx.beginPath();
      ctx.arc(sx(result.trace_um[base + hi * 2]), sy(result.trace_um[base + hi * 2 + 1]), 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = T.external;
    ctx.beginPath();
    ctx.arc(sx(0), sy(0), 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCharts() {
    if (!result || !T) return;
    const t = result.msd_times;
    const msd = result.msd_m2.map((v) => v * 1e12);
    const theory = t.map((v) => 4 * result!.d_theory * v * 1e12);
    const progress = Math.max(0, Math.min(1, reveal));
    const tUpto = Math.min(t.length, Math.max(2, Math.round(progress * (t.length - 1)) + 1));
    drawLineChart(
      chartMsd,
      revealSeries([
        { x: t, y: theory, color: T.external, dash: true, width: 1.7, label: "\\text{理论 }4Dt" },
        { x: t, y: msd, color: T.speed, width: 1.5, points: true, label: "\\text{样本 MSD}" },
      ], tUpto),
      {
        maxTicks: 5,
        integerTicks: true,
        textSize: 15,
        pad: { l: 56, r: 12, t: 12, b: 48 },
        xLabel: "t\\,/\\,\\text{s}",
        yLabel: "\\langle r^2\\rangle\\,/\\,\\mu\\text{m}^2",
        xMin: 0,
        xMax: params.time_s,
        markerX: reveal * params.time_s,
      },
    );
    const curR = params.radius_um;
    const dScan = Array.from(result.scan_d_um2_s);
    const rScan = Array.from(result.scan_radius_um);
    const dAxisMax = Math.max(0.5, Math.ceil(Math.max(...dScan, result.d_theory * 1e12) / 0.5) * 0.5);
    drawLineChart(
      chartDr,
      [{ x: rScan, y: dScan, color: T.speed, width: 1.8, label: "D(r)\\propto 1/r" }],
      {
        textSize: 15,
        pad: { l: 56, r: 12, t: 12, b: 48 },
        xLabel: "r\\,/\\,\\mu\\text{m}",
        yLabel: "D\\,/\\,(\\mu\\text{m}^2/\\text{s})",
        xMin: 0,
        xMax: 2.0,
        xStep: 0.5,
        yMin: 0,
        yMax: dAxisMax,
        yStep: 0.5,
        markerX: curR,
        markerY: result.d_theory * 1e12,
      },
    );
    drawHistogram();
  }

  function niceTickStep(span: number, count: number): number {
    const raw = Math.max(1e-12, span) / Math.max(2, count);
    const mag = 10 ** Math.floor(Math.log10(raw));
    const norm = raw / mag;
    return (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  }

  function tickLabel(v: number, step: number): string {
    const digits = Math.max(0, Math.min(3, Math.ceil(-Math.log10(step))));
    if (Math.abs(v) <= step * 1e-6) return (0).toFixed(digits);
    return v.toFixed(digits);
  }

  function drawHistogram() {
    if (!result || !T) return;
    const fit = fitCanvas(chartHist);
    if (!fit) return;
    const { w, h, ctx } = fit;
    const dpr = uiPixelRatio(2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = T.surface;
    ctx.fillRect(0, 0, w, h);
    const centers = Array.from(result.hist_centers_um);
    const hist = Array.from(result.hist_pdf_per_um);
    const gauss = Array.from(result.gauss_pdf_per_um);
    if (!centers.length) return;
    const pad = { l: 68, r: 12, t: 12, b: 48 };
    const pw = Math.max(20, w - pad.l - pad.r);
    const ph = Math.max(20, h - pad.t - pad.b);
    const xMax = Math.max(1e-6, ...centers.map((v) => Math.abs(v)));
    const yPeak = Math.max(1e-9, ...hist, ...gauss);
    const yStep = 0.05;
    const yMax = Math.max(0.25, Math.ceil(yPeak / yStep) * yStep);
    const yTicks = Math.round(yMax / yStep);
    const sx = (x: number) => pad.l + ((x + xMax) / (2 * xMax)) * pw;
    const sy = (y: number) => pad.t + ph - (y / yMax) * ph;

    ctx.strokeStyle = T.grid;
    ctx.lineWidth = 1;
    ctx.fillStyle = T.muted;
    ctx.textBaseline = "middle";
    for (let i = 0; i <= yTicks; i++) {
      const yv = yStep * i;
      const py = sy(yv);
      ctx.beginPath();
      ctx.moveTo(pad.l, py);
      ctx.lineTo(pad.l + pw, py);
      ctx.stroke();
      drawMath(ctx, tickLabel(yv, yStep), pad.l - 8, py, {
        size: 15,
        color: T.muted,
        align: "right",
        baseline: "middle",
      });
    }
    const xStep = niceTickStep(2 * xMax, 4);
    const xStart = Math.ceil(-xMax / xStep - 1e-9) * xStep;
    for (let xv = xStart; xv <= xMax + xStep * 1e-6; xv += xStep) {
      const px = sx(xv);
      ctx.beginPath();
      ctx.moveTo(px, pad.t);
      ctx.lineTo(px, pad.t + ph);
      ctx.stroke();
      drawMath(ctx, tickLabel(xv, xStep), px, pad.t + ph + 18, {
        size: 15,
        color: T.muted,
        align: "center",
        baseline: "middle",
      });
    }
    ctx.strokeStyle = T.border;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t + ph);
    ctx.lineTo(pad.l + pw, pad.t + ph);
    ctx.stroke();

    const grow = Math.max(0.015, Math.min(1, reveal));
    const binW = centers.length > 1 ? Math.abs(centers[1] - centers[0]) : 2 * xMax / centers.length;
    ctx.fillStyle = T.speed;
    ctx.globalAlpha = 0.72;
    for (let i = 0; i < centers.length; i++) {
      const x0 = sx(centers[i] - binW * 0.42);
      const x1 = sx(centers[i] + binW * 0.42);
      const bh = Math.max(0, hist[i] * grow);
      const y = sy(bh);
      ctx.fillRect(x0, y, Math.max(1, x1 - x0), pad.t + ph - y);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = T.external;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    for (let i = 0; i < centers.length; i++) {
      const px = sx(centers[i]);
      const py = sy(gauss[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    drawMath(ctx, "x\\,/\\,\\mu\\text{m}", pad.l + pw / 2, h - 2, {
      size: 15,
      color: T.body,
      align: "center",
      baseline: "bottom",
    });
    ctx.save();
    ctx.translate(15, pad.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    drawMath(ctx, "p(x)\\,/\\,\\mu\\text{m}^{-1}", 0, 0, {
      size: 15,
      color: T.body,
      align: "center",
      baseline: "middle",
    });
    ctx.restore();
  }

  function loop(ts: number) {
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (playback.playing && result && playback.duration > 0) {
      playback.currentTime = Math.min(
        playback.duration,
        playback.currentTime + (dt / TRACE_DURATION) * playback.rate * playback.duration,
      );
      if (playback.currentTime >= playback.duration) playback.playing = false;
    }
    draw();
    if (ts - lastChart > 40) {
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

<div class="view-root layout-side brownian-layout">
  <div class="viz-primary">
    <div class="canvas-wrap tall" bind:this={wrap}>
      <canvas bind:this={canvas} aria-label="布朗粒子二维随机游走"></canvas>
      <div class="brownian-readout-host">
        <ReadoutLegend readouts={brownianReadouts} mathScale={1} />
      </div>
      {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
    </div>
    <div class="chart-stack">
      <div class="chart-card">
        <div class="chart-title"><b>均方位移 - 时间</b><span>样本点与 Einstein 理论直线</span></div>
        <div class="chart-canvas"><canvas bind:this={chartMsd}></canvas></div>
      </div>
      <div class="chart-card">
        <div class="chart-title"><b>扩散系数 - 半径</b><span>虚线游标对应当前参数</span></div>
        <div class="chart-canvas"><canvas bind:this={chartDr}></canvas></div>
      </div>
      <div class="chart-card">
        <div class="chart-title"><b>位移分布 - <MixedTex text="$x$" /></b><span>样本直方图与高斯理论</span></div>
        <div class="chart-canvas"><canvas bind:this={chartHist}></canvas></div>
      </div>
    </div>
  </div>
</div>

<style>
  /* Brownian motion is a 1.7x enlarged square field; the readouts overlay its
     upper-left corner instead of taking a separate right-hand card. */
  .view-root.brownian-layout {
    flex: 1 1 auto;
    min-height: 0;
  }
  .view-root.brownian-layout .viz-primary {
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    grid-template-areas: "canvas charts";
    justify-content: start;
    align-items: stretch;
    flex: 1 1 auto;
    min-height: 0;
    column-gap: var(--space-3);
    row-gap: 0;
  }
  .view-root.brownian-layout .viz-primary > .canvas-wrap {
    grid-area: canvas;
    width: auto;
    height: 100%;
    aspect-ratio: 1 / 1;
    justify-self: start;
    flex: 0 0 auto;
    min-height: 0;
  }
  .chart-stack {
    grid-area: charts;
    height: 100%;
    display: grid;
    grid-template-rows: repeat(3, minmax(0, 1fr));
    gap: var(--space-2);
    min-width: 0;
    min-height: 0;
  }
  .chart-stack .chart-card {
    height: 100%;
    min-height: 0;
  }
  .chart-stack .chart-title {
    font-size: 15px;
    gap: 4px;
    flex-wrap: wrap;
  }
  .chart-stack .chart-title span {
    font-size: 15px;
  }
  .chart-stack .chart-canvas {
    flex: 1 1 auto;
    height: auto;
    min-height: 0;
  }
  .brownian-readout-host {
    position: absolute;
    top: 26px;
    left: 66px;
    z-index: 1;
    width: max-content;
    max-width: 270px;
    padding: 4px 8px 4px 2px;
    background: color-mix(in srgb, var(--color-surface) 84%, transparent);
    pointer-events: none;
  }
  :global(.brownian-readout-host .readout-legend) {
    width: 100%;
    min-width: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }
  :global(.brownian-readout-host .legend-grid) {
    display: grid;
    grid-template-columns: max-content max-content;
    column-gap: 1.2ch;
    row-gap: 0;
    justify-content: start;
  }
  :global(.brownian-readout-host .readout-item) {
    display: contents;
  }
  :global(.brownian-readout-host .readout-label) {
    font-size: 15px;
    line-height: 1.65;
    text-align: left;
  }
  :global(.brownian-readout-host .readout-value) {
    justify-self: end;
    gap: 0.32em;
    line-height: 1.65;
  }
  :global(.brownian-readout-host .readout-value b) {
    font-size: 15px;
    line-height: 1.65;
  }
  :global(.brownian-readout-host .readout-value em) {
    font-size: 14px;
  }
</style>
