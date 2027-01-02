<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { runModel } from "../lib/models";
  import type { ComptonResult } from "../lib/models/types";
  import { drawLineChart } from "../lib/viz/chart";
  import { getAdapter } from "../lib/viz/adapters";
  import MixedTex from "../components/MixedTex.svelte";
  import type { ReadoutSpec, ViewAdapter } from "../lib/viz/stage";
  import type { PlaybackState } from "../lib/playback";
  import { getTheme, type VizTheme } from "../lib/viz/theme";
  import { uiPixelRatio } from "../lib/viz/theme";

  let { params, playback }: { params: Record<string, number>; playback: PlaybackState } = $props();

  let stageWrap: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let chartShift: HTMLCanvasElement;
  let chartEnergy: HTMLCanvasElement;
  let chartRecoil: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D | null = null;
  let T: VizTheme;

  const adapter = getAdapter("compton-scattering") as ViewAdapter<ComptonResult> | undefined;
  const DURATION = 4;
  const swatches = [
    { label: "光子", color: "#e05a47" },
    { label: "电子", color: "#2b8ae2" },
  ];

  let result = $state<ComptonResult | null>(null);
  let errorMsg = $state<string | null>(null);
  let timer: number | undefined;
  let raf = 0;
  let lastTs: number | null = null;
  let lastChart = 0;
  let lastParamRun = 0;
  let revision = 0;
  let lastKey = "";

  let reveal = $derived(
    playback.duration > 0 ? Math.min(1, Math.max(0, playback.currentTime / playback.duration)) : 0,
  );

  let comptonReadouts = $derived<ReadoutSpec[]>(
    result && adapter
      ? adapter.readouts(result, { frac: reveal, mode: "shift" }).map((r) => ({
          ...r,
          label: r.label.endsWith(":") ? r.label : `${r.label}:`,
        }))
      : [],
  );

  function scanMode(): "angle" | "energy" {
    return playback.mode === "energy" ? "energy" : "angle";
  }
  function effectiveParams(): { energy_kev: number; angle_deg: number } {
    const f = Math.max(0, Math.min(1, reveal));
    if (scanMode() === "energy") {
      // logarithmic sweep covers 1 keV .. 10 MeV with visible spacing at low energy
      const e = 10 ** (4 * f);
      return { energy_kev: e, angle_deg: params.angle_deg };
    }
    return { energy_kev: params.energy_kev, angle_deg: 180 * f };
  }

  async function run(energy_kev = params.energy_kev, angle_deg = params.angle_deg, reset = true) {
    const rev = ++revision;
    const t0 = performance.now();
    try {
      const r = await runModel("compton", { energy_kev, angle_deg });
      if (rev !== revision) return;
      result = r;
      playback.duration = DURATION;
      if (reset) {
        playback.currentTime = 0;
        playback.playing = true;
      }
      errorMsg = null;
      playback.status = `求解 ${(performance.now() - t0).toFixed(1)} ms`;
    } catch (err) {
      if (rev !== revision) return;
      errorMsg = err instanceof Error ? err.message : String(err);
      playback.status = result ? "计算失败，保留上一次有效结果" : "计算失败";
    }
  }

  $effect(() => {
    const key = JSON.stringify([params.energy_kev, params.angle_deg]);
    if (lastKey === "") {
      lastKey = key;
      return;
    }
    if (key === lastKey) return;
    lastKey = key;
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      void run(params.energy_kev, params.angle_deg, true);
    }, 80);
  });

  function resizeCanvas() {
    if (!ctx || !canvas || !stageWrap) return;
    const dpr = uiPixelRatio(2);
    const w = Math.max(320, stageWrap.clientWidth);
    const h = Math.max(220, stageWrap.clientHeight);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function draw() {
    if (!ctx || !canvas || !T) return;
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (W < 10 || H < 10) return;
    if (!result || !adapter) {
      ctx.fillStyle = T.paper;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = T.muted;
      ctx.font = `15px ${T.fontSong}`;
      ctx.fillText("暂无有效结果", 24, 40);
      return;
    }
    adapter.draw(ctx, W, H, result, { frac: reveal, mode: "shift" }, T);
  }

  function drawCharts() {
    if (!adapter || !result || !T) return;
    const [shift, energy, recoil] = adapter.charts(result, { frac: reveal, mode: "shift" }, T);
    const pad = { l: 62, r: 14, t: 12, b: 54 };
    drawLineChart(chartShift, shift.series, { ...shift.opts, yMin: 0, yMax: 5, yStep: 1, pad });
    const ey = ((energy.series[0]?.y ?? []) as number[]).filter((v) => Number.isFinite(v));
    let eMin = Infinity, eMax = -Infinity;
    for (const v of ey) { if (v < eMin) eMin = v; if (v > eMax) eMax = v; }
    const eSpan = Number.isFinite(eMin) ? Math.max(1e-12, eMax - eMin) : 1;
    const eDec = eSpan < 0.002 ? 5 : eSpan < 0.02 ? 4 : eSpan < 0.2 ? 3 : eSpan < 2 ? 2 : 1;
    drawLineChart(chartEnergy, energy.series, { ...energy.opts, pad: { ...pad, l: eDec >= 4 ? 98 : eDec >= 3 ? 92 : eDec >= 2 ? 86 : 82 }, yFormat: (v: number) => v.toFixed(eDec) });
    if (recoil) drawLineChart(chartRecoil, recoil.series, { ...recoil.opts, yMin: 0, yMax: 90, yStep: 30, pad });
  }

  function loop(ts: number) {
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (playback.playing && playback.duration > 0) {
      playback.currentTime = Math.min(
        playback.duration,
        playback.currentTime + dt * playback.rate,
      );
      if (playback.currentTime >= playback.duration) playback.playing = true; // loop scan
    }
    const mode = scanMode();
    playback.timeLabel = mode === "energy" ? "入射光子能量" : "散射角";
    if (result && ts - lastParamRun > 45) {
      const eff = effectiveParams();
      const lastE = (result as any).energy_kev as number;
      const lastA = (result as any).angle_deg as number;
      const dE = Math.abs(eff.energy_kev - lastE) / Math.max(1e-6, lastE);
      const dA = Math.abs(eff.angle_deg - lastA);
      if ((mode === "energy" && dE > 0.015) || (mode === "angle" && dA > 0.6)) {
        lastParamRun = ts;
        void run(eff.energy_kev, eff.angle_deg, false);
      }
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
    ctx = canvas.getContext("2d", { alpha: false });
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(stageWrap);
    resizeCanvas();
    playback.modes = adapter?.modes ?? [];
    if (!playback.mode) playback.mode = adapter?.defaultMode ?? "angle";
    playback.timeLabel = scanMode() === "energy" ? "入射光子能量" : "散射角";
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

<div class="view-root compton-layout">
  <div class="viz-primary">
    <div class="canvas-wrap" bind:this={stageWrap}>
      <canvas bind:this={canvas} aria-label="康普顿散射动画"></canvas>
      <div class="compton-swatches" aria-label="图例">
        {#each swatches as s (s.label)}
          <span class="swatch-item"><i style={`--swatch-color: ${s.color}`}></i><MixedTex text={s.label} /></span>
        {/each}
      </div>
      <div class="compton-readout-host" aria-label="读数">
        <div class="compton-grid">
          {#each comptonReadouts as r (r.label)}
            <div class="compton-row" class:accent={r.accent}>
              <span class="ro-label"><MixedTex text={r.label} /></span>
              <span class="ro-value">
                <b><MixedTex text={r.value} /></b>
                {#if r.unit}<em><MixedTex text={r.unit} /></em>{/if}
              </span>
            </div>
          {/each}
        </div>
      </div>
      {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
    </div>
  </div>

  <div class="chart-row three">
    <div class="chart-card">
      <div class="chart-title"><b><MixedTex text="康普顿波长差 $\Delta\lambda$" /></b><span><MixedTex text="仅由 $\theta$ 决定，与 $E$ 无关" /></span></div>
      <div class="chart-canvas"><canvas bind:this={chartShift}></canvas></div>
    </div>
    <div class="chart-card">
      <div class="chart-title"><b><MixedTex text="散射光子能量 $E^\prime$" /></b></div>
      <div class="chart-canvas"><canvas bind:this={chartEnergy}></canvas></div>
    </div>
    <div class="chart-card">
      <div class="chart-title"><b><MixedTex text="电子反冲角 $\phi$" /></b></div>
      <div class="chart-canvas"><canvas bind:this={chartRecoil}></canvas></div>
    </div>
  </div>
</div>

<style>
  .viz-primary {
    flex: 0 0 calc(80% - 217px);
    min-height: 230px;
  }
  .canvas-wrap {
    height: auto;
    min-height: 0;
    flex: 1 1 auto;
  }
  .chart-row.three {
    flex: 1 1 auto;
    min-height: 0;
    gap: 8px;
  }
  .chart-row.three .chart-card {
    min-height: 0;
  }
  .chart-row.three .chart-title {
    gap: 4px;
    flex-wrap: wrap;
  }
  .chart-row.three .chart-title span {
    font-size: 14px;
    color: var(--color-muted);
    white-space: nowrap;
  }
  .chart-row.three .chart-canvas {
    flex: 1 1 auto;
    height: auto;
    min-height: 0;
  }
  .compton-swatches {
    position: absolute;
    top: 12px;
    left: 16px;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 3px;
    width: max-content;
    font-family: var(--font-song);
    font-size: 18px;
    line-height: 20pt;
    color: var(--color-body);
    text-shadow: 0 0 3px var(--color-surface), 0 0 6px var(--color-surface);
    pointer-events: none;
  }
  .compton-readout-host {
    position: absolute;
    right: 16px;
    top: 12px;
    z-index: 1;
    width: max-content;
    max-width: 340px;
    padding: 0;
    background: transparent;
    color: var(--color-body);
    font-family: var(--font-song);
    font-size: 18px;
    line-height: 20pt;
    text-shadow: 0 0 3px var(--color-surface), 0 0 6px var(--color-surface);
    pointer-events: none;
  }
  .swatch-item {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
  }
  .swatch-item i {
    display: inline-block;
    flex: 0 0 auto;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--swatch-color);
  }
  .compton-grid {
    display: grid;
    grid-template-columns: max-content max-content;
    column-gap: 1.2ch;
    row-gap: 0;
  }
  .compton-row {
    display: contents;
  }
  .ro-label {
    text-align: left;
    white-space: nowrap;
  }
  .ro-value {
    display: inline-flex;
    align-items: baseline;
    justify-self: end;
    gap: 0.32em;
    white-space: nowrap;
  }
  .ro-value b {
    font-family: var(--font-latin);
    font-size: 18px;
    font-weight: 600;
    line-height: 20pt;
    color: var(--color-ink);
  }
  .ro-value em {
    font-style: normal;
    font-family: var(--font-latin);
    font-size: 18px;
    color: var(--color-body);
  }
  .compton-row.accent .ro-value b {
    color: var(--color-accent-text);
  }
  @media (max-height: 860px) {
    .compton-swatches,
    .compton-readout-host {
      font-size: 15px;
      line-height: 1.55;
    }
    .compton-swatches {
      gap: 2px;
    }
    .swatch-item {
      gap: 6px;
    }
    .ro-value b {
      font-size: 15px;
      line-height: 1.55;
    }
    .ro-value em {
      font-size: 14px;
    }
  }
</style>
