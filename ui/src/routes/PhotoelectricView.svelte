<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { runModel } from "../lib/models";
  import type { PhotoelectricResult } from "../lib/models/types";
  import { drawLineChart, niceIntegerAxis, revealSeries, type LineSeries } from "../lib/viz/chart";
  import { getAdapter } from "../lib/viz/adapters";
  import ReadoutLegend from "../components/ReadoutLegend.svelte";
  import type { ReadoutSpec, ViewAdapter } from "../lib/viz/stage";
  import type { PlaybackState } from "../lib/playback";
  import { fitCanvas, getTheme, type VizTheme } from "../lib/viz/theme";
  import { uiPixelRatio } from "../lib/viz/theme";

  let { params, playback }: { params: Record<string, number>; playback: PlaybackState } = $props();

  let wrap: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let chartIv: HTMLCanvasElement;
  let chartCutoff: HTMLCanvasElement;
  let chartIntensity: HTMLCanvasElement;
  let T: VizTheme;

  const adapter = getAdapter("photoelectric-effect") as ViewAdapter<PhotoelectricResult> | undefined;
  const DURATION = 20;
  const TRACE_DURATION = 2.4;
  const HC_EV_NM = 1239.841984;

  let result = $state<PhotoelectricResult | null>(null);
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
      const r = await runModel("photoelectric", {
        wavelength_nm: params.wavelength_nm,
        work_function_ev: params.work_function_ev,
        voltage_v: params.voltage_v,
        intensity: params.intensity,
      });
      if (rev !== revision) return;
      result = r;
      playback.duration = DURATION;
      playback.currentTime = 0;
      playback.playing = true;
      errorMsg = null;
      playback.status = `求解 ${(performance.now() - t0).toFixed(1)} ms | ${r.voltage_scan_v.length} 电压扫描点`;
    } catch (err) {
      if (rev !== revision) return;
      errorMsg = err instanceof Error ? err.message : String(err);
      playback.status = result ? "计算失败，保留上一次有效结果" : "计算失败";
    }
  }

  $effect(() => {
    const key = JSON.stringify([params.wavelength_nm, params.work_function_ev, params.voltage_v, params.intensity]);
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
    }, 70);
  });

  let photoelectricReadouts = $derived<ReadoutSpec[]>(
    result && adapter
      ? adapter.readouts(result, { frac: reveal, mode: "iv" }).map((r) => ({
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
    adapter.draw(ctx, w, h, result, { frac: reveal, mode: "iv" }, T);
  }

  function drawCharts() {
    if (!result || !T) return;
    const f = Math.max(0, Math.min(1, reveal));
    const common = {
      textSize: 15,
      pad: { l: 56, r: 12, t: 12, b: 48 },
      xLabel: "",
      yLabel: "",
      legend: false,
      yMin: 0,
    };

    // 1. Idealized I-V scan with saturation plateau.
    const nv = result.voltage_scan_v.length;
    const ivCount = Math.max(2, Math.round(f * (nv - 1)) + 1);
    const sat = Math.max(0, ...result.current_scan_na);
    const yTop = sat > 1e-9 ? sat * 1.15 : 1;
    const yi = niceIntegerAxis(yTop, 4);
    const yMax = yi.step * Math.max(2, Math.ceil(yTop / yi.step));
    const ivSeries: LineSeries[] = [
      ...revealSeries(
        [{ x: result.voltage_scan_v, y: result.current_scan_na, color: T.speed, width: 1.9, label: "I(U)" }],
        ivCount,
      ),
      {
        x: result.voltage_scan_v,
        y: result.voltage_scan_v.map(() => sat),
        color: T.external,
        width: 1.3,
        dash: true,
        label: "饱和电流",
      },
      {
        x: [result.voltage_v],
        y: [result.current_na],
        color: T.accent,
        points: true,
        pointSize: 4.2,
      },
    ];
    drawLineChart(chartIv, ivSeries, {
      ...common,
      xLabel: "U_{\\text{AK}}\\,/\\,\\text{V}",
      yLabel: "I\\,/\\,\\text{nA}",
      legend: true,
      xMin: -5,
      xMax: 7,
      xStep: 3,
      yMax,
      yStep: yi.step,
      markerX: result.voltage_v,
    });

    // 2. Maximum kinetic energy vs wavelength with the cutoff wavelength.
    const lam = Array.from({ length: 241 }, (_, i) => 100 + i * 10);
    const kmax = lam.map((l) => Math.max(0, HC_EV_NM / l - result!.work_function_ev));
    const kSeries: LineSeries[] = [
      { x: lam, y: kmax, color: T.external, width: 1.9 },
      { x: [result.cutoff_wavelength_nm, result.cutoff_wavelength_nm], y: [0, 12], color: T.error, width: 1.4, dash: true },
      { x: [result.wavelength_nm], y: [result.max_kinetic_ev], color: T.accent, points: true, pointSize: 4.2 },
    ];
    drawLineChart(chartCutoff, kSeries, {
      ...common,
      xLabel: "\\lambda\\,/\\,\\text{nm}",
      yLabel: "K_{\\max}\\,/\\,\\text{eV}",
      xMin: 0,
      xMax: 2500,
      xStep: 500,
      yMax: 12,
      yStep: 3,
    });

    // 3. Saturation photocurrent vs relative intensity.
    const inten = Array.from({ length: 51 }, (_, i) => i * 0.2);
    const satCurve = inten.map((x) => (result!.emits ? 5 * x : 0));
    const iSeries: LineSeries[] = [
      { x: inten, y: satCurve, color: T.speed, width: 1.9 },
      { x: [result.intensity], y: [result.saturation_current_na], color: T.accent, points: true, pointSize: 4.2 },
    ];
    drawLineChart(chartIntensity, iSeries, {
      ...common,
      xLabel: "\\text{相对光强}",
      yLabel: "I_s\\,/\\,\\text{nA}",
      xMin: 0,
      xMax: 10,
      xStep: 2,
      yMax: result.emits ? 50 : 5,
      yStep: result.emits ? 10 : 1,
      markerX: result.intensity,
    });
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

<div class="view-root layout-side photoelectric-layout">
  <div class="viz-primary">
    <div class="canvas-wrap tall" bind:this={wrap}>
      <canvas bind:this={canvas} aria-label="光电效应与光子"></canvas>
      <div class="photoelectric-readout-host">
        <ReadoutLegend readouts={photoelectricReadouts} mathScale={1} />
      </div>
      {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
    </div>
    <div class="chart-stack">
      <div class="chart-card">
        <div class="chart-title"><b>I-V 特性曲线</b><span>理想化饱和模型</span></div>
        <div class="chart-canvas"><canvas bind:this={chartIv}></canvas></div>
      </div>
      <div class="chart-card">
        <div class="chart-title"><b>最大初动能与红限</b><span>红限 {result?.cutoff_wavelength_nm.toFixed(1) ?? "-"} nm</span></div>
        <div class="chart-canvas"><canvas bind:this={chartCutoff}></canvas></div>
      </div>
      <div class="chart-card">
        <div class="chart-title">
          <b>饱和光电流与光强</b>
          <span>{result?.emits ? "饱和电流随光强线性增大" : "当前低于红限，无光电子逸出"}</span>
        </div>
        <div class="chart-canvas"><canvas bind:this={chartIntensity}></canvas></div>
      </div>
    </div>
  </div>
</div>

<style>
  .view-root.photoelectric-layout {
    flex: 1 1 auto;
    min-height: 0;
  }
  .view-root.photoelectric-layout .viz-primary {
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
  .view-root.photoelectric-layout .viz-primary > .canvas-wrap {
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
  .photoelectric-readout-host {
    position: absolute;
    top: 26px;
    left: 66px;
    z-index: 1;
    width: max-content;
    max-width: 330px;
    padding: 4px 8px 4px 2px;
    background: transparent;
    pointer-events: none;
  }
  :global(.photoelectric-readout-host .readout-legend) {
    width: 100%;
    min-width: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }
  :global(.photoelectric-readout-host .legend-grid) {
    display: grid;
    grid-template-columns: max-content max-content;
    column-gap: 1.2ch;
    row-gap: 0;
    justify-content: start;
  }
  :global(.photoelectric-readout-host .readout-item) {
    display: contents;
  }
  :global(.photoelectric-readout-host .readout-label) {
    font-size: 15px;
    line-height: 1.65;
    text-align: left;
  }
  :global(.photoelectric-readout-host .readout-value) {
    justify-self: end;
    gap: 0.32em;
    line-height: 1.65;
  }
  :global(.photoelectric-readout-host .readout-value b) {
    font-size: 15px;
  }
  :global(.photoelectric-readout-host .readout-value em) {
    font-size: 14px;
  }
</style>
