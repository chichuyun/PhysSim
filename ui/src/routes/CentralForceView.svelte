<script lang="ts">
  import { onMount } from "svelte";
  import type { KeplerResult } from "../lib/models/types";
  import { drawLineChart } from "../lib/viz/chart";
  import { getAdapter } from "../lib/viz/adapters";
  import ReadoutLegend from "../components/ReadoutLegend.svelte";
  import MixedTex from "../components/MixedTex.svelte";
  import type { ChartSpec, ReadoutSpec, ViewAdapter } from "../lib/viz/stage";
  import type { PlaybackState } from "../lib/playback";
  import { fitCanvas, getTheme, type VizTheme } from "../lib/viz/theme";
  import { uiPixelRatio } from "../lib/viz/theme";

  let { params, playback }: { params: Record<string, number>; playback: PlaybackState } = $props();

  const adapter = getAdapter("central-force-orbit") as ViewAdapter<KeplerResult> | undefined;
  const DURATION = adapter?.duration ?? 4.5;
  const INTEGRATORS = [
    { id: "verlet", label: "速度 Verlet", code: 0 },
    { id: "leapfrog", label: "蛙跳法", code: 1 },
    { id: "rk4", label: "RK4", code: 2 },
    { id: "euler", label: "显式欧拉", code: 3 },
  ] as const;

  let wrap: HTMLDivElement;
  let stageSlot: HTMLDivElement;
  let gridWrap: HTMLDivElement;
  let stageCanvas: HTMLCanvasElement;
  let chartA: HTMLCanvasElement | undefined;
  let chartB: HTMLCanvasElement | undefined;
  let chartC: HTMLCanvasElement | undefined;
  let chartD: HTMLCanvasElement | undefined;
  let T: VizTheme;

  let result = $state<KeplerResult | null>(null);
  let errorMsg = $state<string | null>(null);
  let frac = $state(0);
  let readoutFrac = $state(0);
  let chartTitles = $state<string[]>([]);
  let chartHints = $state<string[]>([]);
  let stageSide = $state(0);
  let timer: number | undefined;
  let raf = 0;
  let lastTs: number | null = null;
  let lastChart = 0;
  let lastReadout = 0;
  let revision = 0;
  let lastKey = "";

  let readouts = $derived<ReadoutSpec[]>(
    adapter && result ? adapter.readouts(result, { frac: readoutFrac, mode: "" }) : [],
  );

  let sweepLine = $derived.by(() => {
    if (!result) return "";
    const sweep = Math.max(1, Math.min(50, params.sweep_percent ?? 2));
    const period = result.period_kepler * (sweep / 100);
    return `$\\Delta t = ${sweep.toFixed(1)}\\%\\ T = ${period.toFixed(3)}\\ \\text{yr}$；每个扇区面积相等`;
  });

  function updateCursorText(f: number) {
    if (!adapter || !result) return;
    playback.timeText = adapter.cursorLabel
      ? adapter.cursorLabel(result, f)
      : `$t = ${(f * DURATION).toFixed(2)}\\ \\text{yr}$`;
  }

  async function run() {
    if (!adapter) return;
    const rev = ++revision;
    const t0 = performance.now();
    try {
      playback.status = "正在计算...";
      const mode = playback.mode || "verlet";
      const code = INTEGRATORS.find((m) => m.id === mode)?.code ?? 0;
      const r = await adapter.run({ ...params, integrator: code });
      if (rev !== revision) return;
      result = r;
      errorMsg = null;
      playback.duration = DURATION;
      playback.currentTime = 0;
      playback.playing = true;
      frac = 0;
      readoutFrac = 0;
      lastReadout = 0;
      playback.status = `求解 ${(performance.now() - t0).toFixed(1)} ms`;
      updateCursorText(0);
    } catch (err) {
      if (rev !== revision) return;
      errorMsg = err instanceof Error ? err.message : String(err);
      playback.status = result ? "计算失败，保留上一次有效结果" : "计算失败";
    }
  }

  $effect(() => {
    const key = JSON.stringify([
      params.a_au,
      params.e,
      params.power,
      params.sweep_percent,
      params.steps_per_orbit,
      playback.mode,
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

  function updateStageSide() {
    if (!stageSlot) return;
    const side = Math.max(180, Math.floor(Math.min(stageSlot.clientWidth, stageSlot.clientHeight)));
    if (side !== stageSide) stageSide = side;
  }

  function drawStage() {
    if (!T || !stageCanvas) return;
    const fit = fitCanvas(stageCanvas);
    if (!fit) return;
    const { w, h, ctx } = fit;
    const dpr = uiPixelRatio(2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!result || !adapter) {
      ctx.fillStyle = T.paper;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = T.muted;
      ctx.font = `15px ${T.fontSong}`;
      ctx.fillText(errorMsg ? "暂无有效结果" : "正在计算...", 24, 40);
      return;
    }
    adapter.draw(ctx, w, h, result, { frac, mode: playback.mode ?? "verlet" }, T);
  }

  function drawCharts() {
    if (!result || !adapter || !T) return;
    const charts = adapter.charts(result, { frac, mode: playback.mode ?? "verlet" }, T);
    const titles = charts.map((c) => c.title);
    const hints = charts.map((c) => c.hint ?? "");
    const same =
      titles.length === chartTitles.length &&
      titles.every((v, i) => v === chartTitles[i]) &&
      hints.every((v, i) => v === chartHints[i]);
    if (!same) {
      chartTitles = titles;
      chartHints = hints;
    }
    const canvases = [chartA, chartB, chartC, chartD];
    charts.forEach((spec: ChartSpec, i: number) => {
      const cv = canvases[i];
      if (cv) drawLineChart(cv, spec.series, spec.opts);
    });
  }

  function loop(ts: number) {
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    const duration = playback.duration > 0 ? playback.duration : DURATION;
    if (playback.playing && result) {
      const nextTime = Math.min(duration, playback.currentTime + dt * playback.rate);
      playback.currentTime = nextTime;
      const next = duration > 0 ? nextTime / duration : 1;
      if (Math.abs(next - frac) > 1e-6) frac = next;
      if (next >= 1) playback.playing = false;
    } else if (result) {
      const next = duration > 0 ? Math.min(1, Math.max(0, playback.currentTime / duration)) : 0;
      if (Math.abs(next - frac) > 1e-6) frac = next;
    }
    drawStage();
    if (ts - lastChart > 40 || !playback.playing) {
      drawCharts();
      lastChart = ts;
    }
    if (ts - lastReadout >= 100 || !playback.playing) {
      if (Math.abs(readoutFrac - frac) > 1e-6) {
        readoutFrac = frac;
        updateCursorText(readoutFrac);
      }
      lastReadout = ts;
    }
    raf = requestAnimationFrame(loop);
  }

  onMount(() => {
    if (!adapter) {
      playback.status = "该实验暂不可用";
      return;
    }
    T = getTheme();
    playback.modes = INTEGRATORS.map((m) => ({ id: m.id, label: m.label }));
    playback.mode = "verlet";
    playback.timeLabel = "时间轴";
    playback.timeText = "$t = 0.00\\ \\text{yr}$";
    playback.duration = DURATION;
    playback.currentTime = 0;
    playback.playing = true;
    playback.rate = playback.rate > 0 ? playback.rate : 0.5;
    playback.status = "正在计算...";
    const ro = new ResizeObserver(() => {
      updateStageSide();
      drawStage();
      drawCharts();
    });
    ro.observe(stageSlot);
    ro.observe(wrap);
    if (gridWrap) ro.observe(gridWrap);
    updateStageSide();
    raf = requestAnimationFrame(loop);
    void run();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (timer !== undefined) window.clearTimeout(timer);
      revision++;
    };
  });
</script>

<div class="view-root central-force-layout">
  <div class="viz-primary central-primary">
    <div class="central-body">
      <div class="central-left">
        <div class="central-stage-slot" bind:this={stageSlot}>
          <div
            class="canvas-wrap tall square"
            bind:this={wrap}
            style={stageSide > 0 ? `width:${stageSide}px;height:${stageSide}px;` : "width:100%;aspect-ratio:1/1;"}
          >
            <div class="central-note">
              <p>开普勒第二定律：相等时间扫过相等面积</p>
              <p><MixedTex text={sweepLine} tight /></p>
            </div>
            <div class="central-readouts">
              <ReadoutLegend
                readouts={readouts.map((r) => ({ ...r, label: /[:：]\s*$/.test(r.label) ? r.label : `${r.label}:` }))}
                mathScale={1}
              />
            </div>
            <canvas bind:this={stageCanvas} aria-label="有心力场中质点轨道的数值模拟"></canvas>
            {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
          </div>
        </div>
        {#if chartTitles.length > 3}
          <div class="chart-card central-energy-card">
            <div class="chart-title"><b><MixedTex text={chartTitles[3] ?? ""} /></b><span><MixedTex text={chartHints[3] ?? ""} /></span></div>
            <div class="chart-canvas"><canvas bind:this={chartD}></canvas></div>
          </div>
        {/if}
      </div>
      <div class="central-chart-grid" bind:this={gridWrap}>
        {#if chartTitles.length > 0}
          <div class="chart-card">
            <div class="chart-title"><b><MixedTex text={chartTitles[0] ?? ""} /></b><span><MixedTex text={chartHints[0] ?? ""} /></span></div>
            <div class="chart-canvas"><canvas bind:this={chartA}></canvas></div>
          </div>
        {/if}
        {#if chartTitles.length > 1}
          <div class="chart-card">
            <div class="chart-title"><b><MixedTex text={chartTitles[1] ?? ""} /></b><span><MixedTex text={chartHints[1] ?? ""} /></span></div>
            <div class="chart-canvas"><canvas bind:this={chartB}></canvas></div>
          </div>
        {/if}
        {#if chartTitles.length > 2}
          <div class="chart-card">
            <div class="chart-title"><b><MixedTex text={chartTitles[2] ?? ""} /></b><span><MixedTex text={chartHints[2] ?? ""} /></span></div>
            <div class="chart-canvas"><canvas bind:this={chartC}></canvas></div>
          </div>
        {/if}
      </div>
    </div>
  </div>
</div>

<style>
  .view-root.central-force-layout {
    flex: 1 1 auto;
    min-height: 0;
  }
  .central-primary {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-2);
  }
  .central-body {
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 631px) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: var(--space-3);
    justify-content: space-between;
    align-items: stretch;
  }
  .central-left {
    min-width: 0;
    min-height: 0;
    display: grid;
    grid-template-rows: minmax(0, 1fr) 232px;
    gap: var(--space-2);
  }
  .central-stage-slot {
    min-width: 0;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .canvas-wrap.square {
    position: relative;
    flex: 0 0 auto;
    min-height: 0;
    min-width: 0;
    height: auto;
    aspect-ratio: 1 / 1;
  }
  .central-note {
    position: absolute;
    top: 8px;
    left: 10px;
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 1px;
    color: var(--color-body);
    font-size: 13px;
    line-height: 1.42;
    white-space: nowrap;
    pointer-events: none;
  }
  .central-note p {
    margin: 0;
  }
  .central-readouts {
    position: absolute;
    top: 8px;
    right: 10px;
    z-index: 2;
    width: 158px;
    pointer-events: none;
  }
  .central-readouts :global(.readout-legend) {
    width: 100%;
    min-width: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }
  .central-readouts :global(.legend-grid) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    row-gap: 1px;
    width: 100%;
  }
  .central-readouts :global(.readout-item) {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 6px;
    min-width: 0;
  }
  .central-readouts :global(.readout-label) {
    font-size: 13px;
    line-height: 1.42;
    text-align: left;
    white-space: nowrap;
  }
  .central-readouts :global(.readout-value) {
    gap: 0.2em;
    line-height: 1.42;
    white-space: nowrap;
  }
  .central-readouts :global(.readout-value b) {
    font-size: 13.5px;
    line-height: 1.42;
  }
  .central-readouts :global(.readout-value em) {
    font-size: 12.5px;
  }
  .central-chart-grid {
    min-width: 0;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: repeat(3, minmax(0, 1fr));
    gap: var(--space-2);
  }
  .central-chart-grid .chart-card,
  .central-energy-card {
    min-height: 0;
    height: 100%;
    padding: 6px 8px 4px;
  }
  .central-energy-card {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .central-chart-grid .chart-title,
  .central-energy-card .chart-title {
    font-size: 15px;
    gap: 2px 6px;
    flex-wrap: wrap;
  }
  .central-chart-grid .chart-title span,
  .central-energy-card .chart-title span {
    font-size: 14px;
    color: var(--color-muted);
  }
  .central-chart-grid .chart-canvas,
  .central-energy-card .chart-canvas {
    flex: 1 1 auto;
    height: auto;
    min-height: 0;
  }
</style>
