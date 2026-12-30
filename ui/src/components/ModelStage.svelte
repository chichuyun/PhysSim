<script lang="ts">
  import { onMount } from "svelte";
  import type { SimulationManifest } from "../lib/content/manifest";
  import type { PlaybackState } from "../lib/playback";
  import { getAdapter } from "../lib/viz/adapters";
  import { drawLineChart } from "../lib/viz/chart";
  import { getTheme, type VizTheme } from "../lib/viz/theme";
  import type { ReadoutSpec, ViewAdapter } from "../lib/viz/stage";
  import { StageSession, type SessionUpdate } from "../lib/state/stageSession";
  import { StateBus } from "../lib/state/stateBus";
  import MixedTex from "./MixedTex.svelte";
  import ReadoutLegend from "./ReadoutLegend.svelte";
  import { uiPixelRatio } from "../lib/viz/theme";

  let {
    manifest,
    params,
    playback,
  }: { manifest: SimulationManifest; params: Record<string, number>; playback: PlaybackState } = $props();

  const adapter = getAdapter(manifest.id) as ViewAdapter<unknown> | undefined;
  const MODES = adapter?.modes ?? [];
  const DURATION = adapter?.duration ?? 4;
  // These stages are wide 2-D plots: keep the animation area compact and let
  // the linked time histories use the freed vertical space.
  const COMPACT_STAGE_IDS = new Set(["projectile-drag"]);
  const HALF_STAGE_IDS = new Set([
    "newton-inertial-frame",
    "variable-force-work",
    "damped-oscillator-rk4",
    "lissajous-figures",
    "beats-timbre-spectrum",
    "coupled-pendulums",
    "wave-equation-fdtd",
    "guitar-string-fd",
  ]);
  // Heatmap stages fill the canvas with dark colour bands; give the readout
  // overlay a soft surface backing so the numbers remain legible.
  const FIELD_LEGEND_IDS = new Set<string>();
  // Parameter-heavy views scroll the left column instead of squeezing the stage.
  const SCROLL_STAGE_IDS = new Set<string>();
  // Right-heavy drawings (optical screens, detectors, solenoid) keep the
  // readout overlay in the top-left corner instead.
  const LEGEND_LEFT_IDS = new Set([
    "multi-slit-interference",
    "diffraction-aperture",
    "grating-diffraction",
    "fresnel-zone-aperture",
    "magnetic-coil-solenoid",
    "debroglie-electron",
    "schwarzschild-lensing",
  ]);
  const LEGEND_BOTTOM_IDS = new Set(["schwarzschild-lensing"]);
  const LEGEND_DARK_IDS = new Set(["schwarzschild-lensing"]);
  // Pages whose curve-description swatches stay top-right while the numeric
  // readouts are placed separately in the top-left corner.
  const SPLIT_LEGEND_IDS = new Set(["projectile-drag"]);

  let stageWrap: HTMLDivElement;
  let stageCanvas: HTMLCanvasElement;
  let chartA: HTMLCanvasElement | undefined;
  let chartB: HTMLCanvasElement | undefined;
  let chartC: HTMLCanvasElement | undefined;
  let chartD: HTMLCanvasElement | undefined;
  let T: VizTheme;

  // Single source of truth: StateBus (params, cursor, transport, mode, probe,
  // revision) + FrameStore (SoA ring in the StageSession).
  const bus = new StateBus({
    params,
    mode: adapter?.defaultMode ?? MODES[0]?.id ?? "",
    duration: DURATION,
    rate: playback.rate,
  });
  let session: StageSession<unknown> | undefined;

  let result = $state<unknown>(null);
  let frac = $state(0);
  let readoutFrac = $state(0);
  let mode = $derived(playback.mode ?? adapter?.defaultMode ?? MODES[0]?.id ?? "");
  let effMode = $derived.by(() => {
    if (manifest.id === "diffraction-aperture") {
      return `${playback.diffType ?? "fraunhofer"}:${playback.diffKind ?? "slit"}:${playback.scanAxis ?? "size"}`;
    }
    if (manifest.id === "multi-slit-interference") {
      return playback.mode === "white" ? `white:${playback.scanAxis ?? "separation"}` : (playback.scanAxis ?? "separation");
    }
    if (manifest.id === "grating-diffraction") {
      return playback.mode === "white" ? `white:${playback.scanAxis ?? "period"}` : (playback.scanAxis ?? "period");
    }
    return mode;
  });
  const INSET_CHART_IDS = new Set(["diffraction-aperture", "multi-slit-interference", "grating-diffraction", "thin-film-characteristic-matrix", "wedge-interference", "newton-rings", "carrying-loop-solenoid", "charged-droplet-deflection"]);
  const PAIR_INSET_IDS = new Set(["cyclotron-helix"]);
  const INSET_CHART = INSET_CHART_IDS.has(manifest.id);
  const DIPOLE_INSET = manifest.id === "dipole-field-lines";
  const DROPLET_INSET = manifest.id === "charged-droplet-deflection";
  const PAIR_INSET = PAIR_INSET_IDS.has(manifest.id);
  let stageSwatches = $derived.by(() => {
    const sw = adapter?.swatches;
    if (!sw) return [];
    return typeof sw === "function" ? sw(effMode) : sw;
  });
  const compactStage = COMPACT_STAGE_IDS.has(manifest.id);
  let errorMsg = $state<string | null>(null);
  let chartTitles = $state<string[]>([]);
  let chartHints = $state<string[]>([]);

  let raf = 0;
  let lastTs: number | null = null;
  let lastChart = 0;
  let lastReadout = 0;
  let lastMode = adapter?.defaultMode ?? MODES[0]?.id ?? "";
  let lastKey = JSON.stringify(manifest.params.map((p) => params[p.key] ?? p.default));

  function updateCursorText() {
    if (!adapter || !result) return;
    playback.timeText = adapter.cursorLabel
      ? adapter.cursorLabel(result, readoutFrac, effMode)
      : `$t = ${(readoutFrac * DURATION).toFixed(2)}\\ \\text{s}$`;
  }

  function onUpdate(u: SessionUpdate<unknown>) {
    if (u.status.phase === "running") {
      playback.status = "正在计算...";
      return;
    }
    if (u.status.phase === "error") {
      errorMsg = u.status.message;
      playback.status = u.store ? "计算失败,保留上一次有效结果" : "计算失败";
      return;
    }
    if (u.store) {
      result = u.store.payload;
      playback.status = u.status.message;
      errorMsg = null;
      frac = 0;
      readoutFrac = 0;
      playback.currentTime = 0;
      playback.playing = true;
      lastReadout = 0;
      updateCursorText();
    }
  }

  // Parameter changes are debounced (80 ms) and revision-guarded by StageSession.
  // Cursor/transport interactions never reach this effect.
  $effect(() => {
    const key = JSON.stringify(manifest.params.map((p) => params[p.key] ?? p.default));
    if (!session || key === lastKey) return;
    lastKey = key;
    session.requestRun(params);
  });

  $effect(() => {
    const next = effMode;
    if (!next || next === lastMode) return;
    lastMode = next;
    bus.setMode(next);
    bus.setCursor(0, false);
    playback.currentTime = 0;
    playback.playing = true;
    frac = 0;
    readoutFrac = 0;
    lastReadout = 0;
    updateCursorText();
  });

  let readouts: ReadoutSpec[] = $derived(
    adapter && result ? adapter.readouts(result, { frac: readoutFrac, mode: effMode }) : [],
  );

  function resizeStage() {
    if (!stageCanvas || !stageWrap) return;
    const dpr = uiPixelRatio(2);
    const w = Math.max(240, stageWrap.clientWidth);
    const h = Math.max(180, stageWrap.clientHeight);
    stageCanvas.width = Math.round(w * dpr);
    stageCanvas.height = Math.round(h * dpr);
    stageCanvas.style.width = `${w}px`;
    stageCanvas.style.height = `${h}px`;
  }

  function drawStage() {
    if (!adapter || !stageCanvas || !T) return;
    const ctx = stageCanvas.getContext("2d");
    if (!ctx) return;
    const dpr = uiPixelRatio(2);
    const w = stageCanvas.clientWidth;
    const h = stageCanvas.clientHeight;
    if (w < 20 || h < 20) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!result) {
      ctx.fillStyle = T.paper;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = T.muted;
      ctx.font = `13px ${T.fontSong}`;
      ctx.fillText(errorMsg ? "暂无有效结果" : "正在计算...", 24, 40);
      return;
    }
    adapter.draw(ctx, w, h, result, { frac, mode: effMode }, T);
  }

  function drawCharts() {
    if (!adapter || !result || !T) return;
    const charts = adapter.charts(result, { frac, mode: effMode }, T);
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
    if (chartA && charts[0]) drawLineChart(chartA, charts[0].series, charts[0].opts);
    if (chartB && charts[1]) drawLineChart(chartB, charts[1].series, charts[1].opts);
    if (chartC && charts[2]) drawLineChart(chartC, charts[2].series, charts[2].opts);
    if (chartD && charts[3]) drawLineChart(chartD, charts[3].series, charts[3].opts);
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
      if (Math.abs(next - frac) > 1e-6) {
        bus.setCursor(next, false);
        frac = next;
      }
      if (next >= 1) {
        if (manifest.id === "bohr-hydrogen") {
          playback.currentTime = 0;
          playback.playing = true;
          bus.setCursor(0, false);
          frac = 0;
          readoutFrac = 0;
          updateCursorText();
        } else {
          playback.playing = false;
          bus.setPlaying(false, false);
        }
      }
    } else if (result) {
      const next = duration > 0 ? Math.min(1, Math.max(0, playback.currentTime / duration)) : 0;
      if (Math.abs(next - frac) > 1e-6) {
        bus.setCursor(next, false);
        frac = next;
      }
    }
    drawStage();
    if (ts - lastChart > 40 || !playback.playing) {
      drawCharts();
      lastChart = ts;
    }
    // Readouts refresh at 10 Hz so digits stay stable.
    if (ts - lastReadout >= 100 || !playback.playing) {
      if (Math.abs(readoutFrac - frac) > 1e-6) {
        readoutFrac = frac;
        updateCursorText();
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
    playback.modes = MODES;
    playback.mode = adapter.defaultMode ?? MODES[0]?.id ?? "";
    if (manifest.id === "diffraction-aperture") {
      playback.scanAxis = playback.scanAxis ?? "size";
      playback.diffType = playback.diffType ?? "fraunhofer";
      playback.diffKind = playback.diffKind ?? "slit";
    } else if (manifest.id === "multi-slit-interference") {
      playback.scanAxis = playback.scanAxis ?? "separation";
    } else if (manifest.id === "grating-diffraction") {
      playback.scanAxis = playback.scanAxis ?? "period";
    }
    playback.duration = DURATION;
    playback.currentTime = 0;
    playback.playing = true;
    playback.rate = playback.rate > 0 ? playback.rate : 0.5;
    playback.timeLabel = adapter.timeLabel ?? "时间轴";
    playback.timeText = `$t = 0.00\\ \\text{s}$`;
    playback.status = "正在计算...";
    lastMode = playback.mode;
    bus.setRate(playback.rate);
    resizeStage();
    const ro = new ResizeObserver(() => {
      resizeStage();
      drawStage();
    });
    ro.observe(stageWrap);
    session = new StageSession(adapter, bus, onUpdate);
    session.requestRun(params);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      session?.dispose();
    };
  });
</script>

{#if !adapter}
  <div class="unimpl">该实验暂不可用。</div>
{:else}
  <div
    class="view-root"
    class:layout-overlay={true}
    class:half-stage={HALF_STAGE_IDS.has(manifest.id)}
    class:no-charts={chartTitles.length === 0}
    class:layout-compact={compactStage}
    class:layout-scroll={SCROLL_STAGE_IDS.has(manifest.id)}
    class:layout-inset-chart={INSET_CHART || PAIR_INSET}
    class:tall-charts={manifest.id === "relativistic-accelerator"}
  >
    <div class="viz-primary">
      <div class="canvas-wrap tall" bind:this={stageWrap}>
        <canvas bind:this={stageCanvas} aria-label={manifest.title}></canvas>
        {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
      {#if manifest.id === "double-pendulum-chaos"}
        <div class="stage-overlay double-swatch">
          <ReadoutLegend readouts={[]} swatches={stageSwatches} />
        </div>
        <div class="stage-overlay double-readouts">
          <ReadoutLegend readouts={readouts.map((r) => ({ ...r, label: /[:：]\s*$/.test(r.label) ? r.label : `${r.label}:` }))} swatches={[]} />
        </div>
      {:else if manifest.id === "large-angle-pendulum" || manifest.id === "driven-pendulum-chaos"}
        <div class="stage-overlay legend-inset-right" class:large-legend={manifest.id === "large-angle-pendulum"} class:driven-legend={manifest.id === "driven-pendulum-chaos"}>
          <ReadoutLegend readouts={readouts.map((r) => ({ ...r, label: /[:：]\s*$/.test(r.label) ? r.label : `${r.label}:` }))} swatches={stageSwatches} />
        </div>
      {:else if manifest.id === "lissajous-figures"}
        <div class="stage-overlay liss-legend">
          <ReadoutLegend readouts={readouts.map((r) => ({ ...r, label: /[:：]\s*$/.test(r.label) ? r.label : `${r.label}:` }))} swatches={[]} />
        </div>
      {:else if SPLIT_LEGEND_IDS.has(manifest.id)}
        <div class="stage-overlay">
          <ReadoutLegend readouts={[]} swatches={stageSwatches} />
        </div>
        <div class="stage-overlay at-left stage-plot-left">
          <ReadoutLegend
            readouts={readouts.map((r) => ({ ...r, label: /[:：]\s*$/.test(r.label) ? r.label : `${r.label}:` }))}
            swatches={[]}
          />
        </div>
      {:else if manifest.id !== "jones-polarization"}
        <div class="stage-overlay" class:at-left={LEGEND_LEFT_IDS.has(manifest.id)} class:at-bottom={LEGEND_BOTTOM_IDS.has(manifest.id)} class:at-dark={LEGEND_DARK_IDS.has(manifest.id)} class:at-field={FIELD_LEGEND_IDS.has(manifest.id)} class:dsmc-legend={manifest.id === "dsmc-rarefied-flow"} class:equip-legend={manifest.id === "equipartition-heat-capacity"}>
          <ReadoutLegend readouts={readouts.map((r) => ({ ...r, label: /[:：]\s*$/.test(r.label) ? r.label : `${r.label}:` }))} swatches={stageSwatches} />
        </div>
      {/if}
      {#if (INSET_CHART || DIPOLE_INSET) && chartTitles.length > 0}
        <div class="chart-card stage-inset-chart" class:dipole-inset-chart={DIPOLE_INSET} class:droplet-inset-chart={DROPLET_INSET}>
          <div class="chart-title"><b><MixedTex text={chartTitles[0] ?? ""} /></b><span><MixedTex text={chartHints[0] ?? ""} /></span></div>
          <div class="chart-canvas"><canvas bind:this={chartA}></canvas></div>
        </div>
      {/if}
      {#if PAIR_INSET && chartTitles.length > 0}
        <div class="stage-inset-pair">
          <div class="chart-card stage-inset-chart" class:square-inset-chart={manifest.id === "cyclotron-helix"}>
            <div class="chart-title"><b><MixedTex text={chartTitles[0] ?? ""} /></b><span><MixedTex text={chartHints[0] ?? ""} /></span></div>
            <div class="chart-canvas"><canvas bind:this={chartA}></canvas></div>
          </div>
          {#if chartTitles.length > 1}
          <div class="chart-card stage-inset-chart">
            <div class="chart-title"><b><MixedTex text={chartTitles[1] ?? ""} /></b><span><MixedTex text={chartHints[1] ?? ""} /></span></div>
            <div class="chart-canvas"><canvas bind:this={chartB}></canvas></div>
          </div>
          {/if}
        </div>
      {/if}
      </div>
    </div>

    {#if DIPOLE_INSET && chartTitles.length > 1}
    <div class="chart-row three">
      {#each [{ title: chartTitles[1], hint: chartHints[1], ref: "b" }, { title: chartTitles[2], hint: chartHints[2], ref: "c" }, { title: chartTitles[3], hint: chartHints[3], ref: "d" }] as item, i (i)}
        {#if item.title !== undefined}
        <div class="chart-card">
          <div class="chart-title"><b><MixedTex text={item.title ?? ""} /></b><span><MixedTex text={item.hint ?? ""} /></span></div>
          <div class="chart-canvas">
            {#if item.ref === "b"}<canvas bind:this={chartB}></canvas>
            {:else if item.ref === "c"}<canvas bind:this={chartC}></canvas>
            {:else}<canvas bind:this={chartD}></canvas>{/if}
          </div>
        </div>
        {/if}
      {/each}
    </div>
    {:else if chartTitles.length > 0 && !INSET_CHART && !PAIR_INSET}
    <div class="chart-row" class:three={chartTitles.length === 3} class:one={chartTitles.length === 1} class:four={chartTitles.length >= 4}>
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
      {#if chartTitles.length > 3}
        <div class="chart-card">
          <div class="chart-title"><b><MixedTex text={chartTitles[3] ?? ""} /></b><span><MixedTex text={chartHints[3] ?? ""} /></span></div>
          <div class="chart-canvas"><canvas bind:this={chartD}></canvas></div>
        </div>
      {/if}
    </div>
    {/if}
  </div>
{/if}

<style>
  .readout :global(sub) {
    font-size: 0.72em;
    line-height: 0;
    vertical-align: -0.22em;
  }

  .readout :global(sup) {
    font-size: 0.72em;
    line-height: 0;
    vertical-align: 0.48em;
  }

  .status {
    font-family: var(--font-latin);
    font-size: var(--font-size-meta);
    color: var(--color-muted);
  }

  .stage-header {
    flex: 0 0 auto;
    min-width: 0;
    display: flex;
    align-items: flex-start;
  }

  .stage-header :global(.readout-legend) {
    width: 100%;
    min-width: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }

  .stage-header :global(.swatch-grid) {
    flex-direction: row;
    flex-wrap: wrap;
    column-gap: 16px;
    row-gap: 2px;
    margin-bottom: 2px;
  }

  .stage-header :global(.legend-grid) {
    display: grid;
    grid-template-columns: repeat(3, max-content max-content);
    column-gap: 1.2ch;
    row-gap: 0;
    justify-content: space-between;
    width: 100%;
  }

  .stage-header :global(.readout-item) {
    display: contents;
  }

  .stage-header :global(.readout-label) {
    font-size: 15px;
    line-height: 1.5;
    text-align: left;
  }

  .stage-header :global(.readout-value) {
    justify-self: end;
    line-height: 1.5;
  }

  .stage-header :global(.readout-value b) {
    font-size: 15px;
    line-height: 1.5;
  }

  .stage-header :global(.readout-value em) {
    font-size: 14px;
  }
</style>
