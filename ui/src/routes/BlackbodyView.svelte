<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { runModel } from "../lib/models";
  import type { BlackbodyResult } from "../lib/models/types";
  import { drawLineChart } from "../lib/viz/chart";
  import { prepareBlackbodyCharts, type BlackbodyChartModel } from "../lib/viz/blackbodyCharts";
  import { getAdapter } from "../lib/viz/adapters";
  import ReadoutLegend from "../components/ReadoutLegend.svelte";
  import type { ReadoutSpec, ViewAdapter } from "../lib/viz/stage";
  import type { PlaybackState } from "../lib/playback";
  import { fitCanvas, getTheme, type VizTheme } from "../lib/viz/theme";
  import { uiPixelRatio } from "../lib/viz/theme";

  let { params, playback }: { params: Record<string, number>; playback: PlaybackState } = $props();

  let wrap: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let chartWien: HTMLCanvasElement;
  let chartRj: HTMLCanvasElement;
  let chartPlanck: HTMLCanvasElement;
  let T: VizTheme;

  const adapter = getAdapter("blackbody-planck") as ViewAdapter<BlackbodyResult> | undefined;
  const DURATION = 20;
  const TRACE_DURATION = 2.4;

  let result = $state<BlackbodyResult | null>(null);
  let prepared = $state<BlackbodyChartModel | null>(null);
  let errorMsg = $state<string | null>(null);
  let timer: number | undefined;
  let raf = 0;
  let lastTs: number | null = null;
  let lastChart = 0;
  let revision = 0;
  let lastKey = "";

  let reveal = $derived(
    playback.duration > 0 ? Math.min(1, Math.max(0, playback.currentTime / playback.duration)) : 0,
  );

  async function run() {
    const rev = ++revision;
    const t0 = performance.now();
    try {
      const r = await runModel("blackbody", {
        temperature_k: params.temperature_k,
        wavelength_max_nm: params.wavelength_max_nm,
        samples: Math.round(params.samples),
      });
      if (rev !== revision) return;
      result = r;
      prepared = prepareBlackbodyCharts(r);
      playback.duration = DURATION;
      playback.currentTime = 0;
      playback.playing = true;
      errorMsg = null;
      playback.status = `求解 ${(performance.now() - t0).toFixed(1)} ms | ${Math.round(params.samples)} 采样点`;
    } catch (err) {
      if (rev !== revision) return;
      errorMsg = err instanceof Error ? err.message : String(err);
      playback.status = result ? "计算失败，保留上一次有效结果" : "计算失败";
    }
  }

  $effect(() => {
    const key = JSON.stringify([params.temperature_k, params.wavelength_max_nm, params.samples]);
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

  let blackbodyReadouts = $derived<ReadoutSpec[]>(
    result && adapter
      ? adapter.readouts(result, { frac: reveal, mode: "spectrum" }).map((r) => ({
          ...r,
          label: r.label.endsWith(":") ? r.label : `${r.label}:`,
        }))
      : [],
  );

  function draw() {
    const fit = fitCanvas(canvas);
    if (!fit || !T) return;
    const { w, h, ctx } = fit;
    const dpr = uiPixelRatio(2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, w, h);
    if (!result || !adapter) {
      ctx.fillStyle = T.muted;
      ctx.font = `15px ${T.fontSong}`;
      ctx.fillText("暂无有效结果", 18, 30);
      return;
    }
    adapter.draw(ctx, w, h, result, { frac: reveal, mode: "spectrum" }, T);
  }

  function drawCharts() {
    if (!result || !prepared || !T) return;
    const frac = reveal;
    const { hist } = prepared.histogramFor(frac);
    const common = {
      textSize: 15,
      pad: { l: 56, r: 12, t: 12, b: 48 },
      xLabel: "\\lambda\\,/\\,\\text{nm}",
      yLabel: "\\text{归一化到普朗克峰值}",
      legend: true,
      xMin: 0,
      xMax: params.wavelength_max_nm,
      yMin: 0,
      yMax: 1.5,
      yStep: 0.5,
      integerTicks: true,
      maxTicks: 5,
    };
    const mk = (curve: { x: number[]; y: number[] }, referenceLabel: string) => [
      { x: curve.x, y: curve.y, color: T!.external, width: 1.8, label: referenceLabel, dash: true },
      { x: prepared!.bins, y: hist, color: T!.speed, width: 1.25, points: true, label: "光子采样分布" },
    ];
    drawLineChart(chartWien, mk(prepared.wien, "Wien 参考"), common);
    drawLineChart(chartRj, mk(prepared.rayleighJeans, "Rayleigh-Jeans 参考"), common);
    drawLineChart(chartPlanck, mk(prepared.planck, "Planck 参考"), common);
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
    if (ts - lastChart > 40 || !playback.playing) {
      drawCharts();
      lastChart = ts;
    }
    raf = requestAnimationFrame(loop);
  }

  onMount(() => {
    T = getTheme();
    const ro = new ResizeObserver(() => {
      draw();
      drawCharts();
    });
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

<div class="view-root layout-side blackbody-layout">
  <div class="viz-primary">
    <div class="canvas-wrap tall" bind:this={wrap}>
      <canvas bind:this={canvas} aria-label="黑体辐射与普朗克公式"></canvas>
      <div class="blackbody-readout-host">
        <ReadoutLegend readouts={blackbodyReadouts} mathScale={1} />
      </div>
      {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
    </div>
    <div class="chart-stack">
      <div class="chart-card">
        <div class="chart-title"><b>Wien 分布对照</b><span>长波端趋近 Planck 谱</span></div>
        <div class="chart-canvas"><canvas bind:this={chartWien}></canvas></div>
      </div>
      <div class="chart-card">
        <div class="chart-title"><b>Rayleigh-Jeans 对照</b><span>短波端紫外灾难</span></div>
        <div class="chart-canvas"><canvas bind:this={chartRj}></canvas></div>
      </div>
      <div class="chart-card">
        <div class="chart-title"><b>普朗克分布与采样</b><span>光子样本累积直方图</span></div>
        <div class="chart-canvas"><canvas bind:this={chartPlanck}></canvas></div>
      </div>
    </div>
  </div>
</div>

<style>
  .view-root.blackbody-layout {
    flex: 1 1 auto;
    min-height: 0;
  }
  .view-root.blackbody-layout .viz-primary {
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
  .view-root.blackbody-layout .viz-primary > .canvas-wrap {
    grid-area: canvas;
    width: auto;
    height: 100%;
    aspect-ratio: 0.85 / 1;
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
  .blackbody-readout-host {
    position: absolute;
    top: 26px;
    left: 66px;
    z-index: 1;
    width: max-content;
    max-width: 340px;
    padding: 4px 8px 4px 2px;
    background: transparent;
    pointer-events: none;
  }
  :global(.blackbody-readout-host .readout-legend) {
    width: 100%;
    min-width: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }
  :global(.blackbody-readout-host .legend-grid) {
    display: grid;
    grid-template-columns: max-content max-content;
    column-gap: 1.2ch;
    row-gap: 0;
    justify-content: start;
  }
  :global(.blackbody-readout-host .readout-item) {
    display: contents;
  }
  :global(.blackbody-readout-host .readout-label) {
    font-size: 15px;
    line-height: 1.65;
    text-align: left;
  }
  :global(.blackbody-readout-host .readout-value) {
    justify-self: end;
    gap: 0.32em;
    line-height: 1.65;
  }
  :global(.blackbody-readout-host .readout-value b) {
    font-size: 15px;
    line-height: 1.65;
  }
  :global(.blackbody-readout-host .readout-value em) {
    font-size: 14px;
  }
</style>
