<script lang="ts">
  import { onMount } from "svelte";
  import type { SimulationManifest } from "../lib/content/manifest";
  import { getAdapter } from "../lib/viz/adapters";
  import { drawLineChart } from "../lib/viz/chart";
  import { getTheme, type VizTheme } from "../lib/viz/theme";
  import type { ReadoutSpec, ViewAdapter } from "../lib/viz/stage";
  import { StageSession, type SessionUpdate } from "../lib/state/stageSession";
  import { StateBus } from "../lib/state/stateBus";
  import MixedTex from "./MixedTex.svelte";
  import SpeedControl from "./SpeedControl.svelte";

  let { manifest, params }: { manifest: SimulationManifest; params: Record<string, number> } = $props();

  const adapter = getAdapter(manifest.id) as ViewAdapter<unknown> | undefined;
  const MODES = adapter?.modes ?? [];
  const DURATION = adapter?.duration ?? 4;
  // These animations are naturally square/vertical. Put their readouts beside
  // the stage so wide windows do not leave the canvas half empty.
  const SIDE_STAGE_IDS = new Set([
    "flywheel-rotation",
    "gravity-assist-flyby",
    "double-pendulum-chaos",
    "rocket-equation",
    "kepler-verlet",
    "central-force-orbit",
    "driven-pendulum-chaos",
    "mercury-precession",
    "otto-cycle-integration",
    "carnot-refrigerator",
  ]);

  let stageWrap: HTMLDivElement;
  let stageCanvas: HTMLCanvasElement;
  let chartA: HTMLCanvasElement;
  let chartB: HTMLCanvasElement;
  let chartC: HTMLCanvasElement | undefined;
  let ghostCanvas: HTMLCanvasElement | null = null;
  let T: VizTheme;

  // Single source of truth: StateBus (params, cursor, transport, mode, probe,
  // revision, ghost) + FrameStore (SoA ring in the StageSession).
  const bus = new StateBus({
    params,
    mode: adapter?.defaultMode ?? MODES[0]?.id ?? "",
    duration: DURATION,
    ghost: true,
    rate: 0.5,
  });
  let session: StageSession<unknown> | undefined;

  let result = $state<unknown>(null);
  let ghostPayload = $state<unknown>(null);
  let frac = $state(0);
  let readoutFrac = $state(0);
  let playing = $state(true);
  let showGhost = $state(false);
  let rate = $state(0.5);
  let mode = $state(adapter?.defaultMode ?? MODES[0]?.id ?? "");
  let sideStage = $derived(
    SIDE_STAGE_IDS.has(manifest.id) && (manifest.id !== "driven-pendulum-chaos" || mode === "pendulum"),
  );
  let errorMsg = $state<string | null>(null);
  let status = $state("正在计算…");
  let chartTitles = $state<[string, string, string]>(["", "", ""]);
  let chartHints = $state<[string, string, string]>(["", "", ""]);

  let raf = 0;
  let lastTs: number | null = null;
  let lastChart = 0;
  let lastReadout = 0;
  let lastKey = JSON.stringify(manifest.params.map((p) => params[p.key] ?? p.default));

  function onUpdate(u: SessionUpdate<unknown>) {
    if (u.status.phase === "running") {
      status = "正在计算…";
      return;
    }
    if (u.status.phase === "error") {
      errorMsg = u.status.message;
      status = u.store ? "计算失败,保留上一次有效结果" : "计算失败";
      return;
    }
    if (u.store) {
      result = u.store.payload;
      ghostPayload = u.ghost?.payload ?? null;
      status = u.status.message;
      errorMsg = null;
      frac = 0;
      readoutFrac = 0;
      playing = true;
      lastReadout = 0;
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

  let readouts: ReadoutSpec[] = $derived(
    adapter && result ? adapter.readouts(result, { frac: readoutFrac, mode }) : [],
  );
  let cursorText = $derived(
    adapter && result && adapter.cursorLabel
      ? adapter.cursorLabel(result, readoutFrac)
      : `$t = ${(readoutFrac * DURATION).toFixed(2)}\\ \\mathrm{s}$`,
  );

  function resizeStage() {
    if (!stageCanvas || !stageWrap) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(240, stageWrap.clientWidth);
    const h = Math.max(180, stageWrap.clientHeight);
    stageCanvas.width = Math.round(w * dpr);
    stageCanvas.height = Math.round(h * dpr);
    stageCanvas.style.width = `${w}px`;
    stageCanvas.style.height = `${h}px`;
  }

  function drawGhost(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number) {
    if (!adapter || ghostPayload === null || ghostPayload === undefined) return;
    if (!ghostCanvas) ghostCanvas = document.createElement("canvas");
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);
    if (ghostCanvas.width !== bw || ghostCanvas.height !== bh) {
      ghostCanvas.width = bw;
      ghostCanvas.height = bh;
    }
    const g = ghostCanvas.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    adapter.draw(g, w, h, ghostPayload, { frac: bus.cursor, mode }, T);
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = 0.5;
    ctx.drawImage(ghostCanvas, 0, 0, w, h);
    ctx.restore();
  }

  function drawStage() {
    if (!adapter || !stageCanvas || !T) return;
    const ctx = stageCanvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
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
      ctx.fillText(errorMsg ? "暂无有效结果" : "正在计算…", 24, 40);
      return;
    }
    adapter.draw(ctx, w, h, result, { frac: bus.cursor, mode }, T);
    if (showGhost) drawGhost(ctx, w, h, dpr);
  }

  function drawCharts() {
    if (!adapter || !result || !T) return;
    const [a, b, c] = adapter.charts(result, { frac: bus.cursor, mode }, T);
    chartTitles = [a.title, b.title, c?.title ?? ""];
    chartHints = [a.hint ?? "", b.hint ?? "", c?.hint ?? ""];
    drawLineChart(chartA, a.series, a.opts);
    drawLineChart(chartB, b.series, b.opts);
    if (c && chartC) drawLineChart(chartC, c.series, c.opts);
  }

  function loop(ts: number) {
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (playing && result) {
      // Default 0.5x: the base durations felt too fast; rate is adjustable.
      const next = Math.min(1, bus.cursor + (dt / DURATION) * rate);
      bus.setCursor(next, false);
      frac = next;
      if (next >= 1) {
        playing = false;
        bus.setPlaying(false, false);
      }
    }
    drawStage();
    if (ts - lastChart > 40 || !playing) {
      drawCharts();
      lastChart = ts;
    }
    // Readouts refresh at 10 Hz so digits stay stable.
    if (ts - lastReadout >= 100 || !playing) {
      readoutFrac = bus.cursor;
      lastReadout = ts;
    }
    raf = requestAnimationFrame(loop);
  }

  function seek(next: number) {
    playing = false;
    bus.setPlaying(false, false);
    bus.setCursor(next, false);
    frac = next;
    readoutFrac = next;
  }

  function togglePlay() {
    if (frac >= 1) seek(0);
    playing = !playing;
    bus.setPlaying(playing, false);
  }

  function resetTransport() {
    bus.setCursor(0, false);
    frac = 0;
    readoutFrac = 0;
    playing = true;
    bus.setPlaying(true, false);
  }

  function setMode(next: string) {
    if (next === mode) return;
    mode = next;
    bus.setMode(next);
    frac = 0;
    readoutFrac = 0;
    playing = true;
    bus.setPlaying(true, false);
  }

  function toggleGhost() {
    showGhost = !showGhost;
    bus.setGhost(showGhost);
  }

  function changeRate(next: number) {
    rate = next;
    bus.setRate(next);
  }

  onMount(() => {
    if (!adapter) {
      status = "该题目的视图尚未接入";
      return;
    }
    T = getTheme();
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
  <div class="unimpl">该题目清单已通过校验,但视图尚未接入。</div>
{:else}
  <div class="view-root" class:layout-side={sideStage}>
    <div class="viz-primary">
      <div class="canvas-wrap tall" bind:this={stageWrap}>
        <canvas bind:this={stageCanvas} aria-label={manifest.title}></canvas>
        {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
      </div>
      <div class="readout-row">
        {#each readouts as r (r.label)}
          <div class="readout" class:accent={r.accent}>
            <span><MixedTex text={r.label} /></span><b><MixedTex text={r.value} /></b><em>{#if r.unit}<MixedTex text={r.unit} />{/if}</em>
          </div>
        {/each}
      </div>
      <div class="view-actions">
        <button class="primary" type="button" onclick={togglePlay}>
          {playing ? "暂停" : "播放"}
        </button>
        <button type="button" onclick={resetTransport}>重置</button>
        {#if MODES.length > 0}
          <div class="seg" role="group" aria-label="视图切换">
            {#each MODES as m (m.id)}
              <button class:active={mode === m.id} type="button" onclick={() => setMode(m.id)}>
                <MixedTex text={m.label} refresh={mode === m.id} />
              </button>
            {/each}
          </div>
        {/if}
        <SpeedControl value={rate} onchange={changeRate} />
        <button
          class:active={showGhost}
          type="button"
          disabled={!ghostPayload}
          title={ghostPayload ? "叠加显示上一组参数的结果(幽灵对照)" : "修改参数后保留上一组结果作幽灵对照"}
          onclick={toggleGhost}
        >
          幽灵对照
        </button>
        <label class="slider-row" style="flex:1 1 180px">
          <span>时间轴</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.002"
            value={frac}
            oninput={(e) => seek(Number(e.currentTarget.value))}
          />
          <output><MixedTex text={cursorText} /></output>
        </label>
        <span class="status">{status}</span>
      </div>
    </div>

    <div class="chart-row" class:three={!!chartTitles[2]}>
      <div class="chart-card">
        <div class="chart-title"><b><MixedTex text={chartTitles[0]} /></b><span><MixedTex text={chartHints[0]} /></span></div>
        <div class="chart-canvas"><canvas bind:this={chartA}></canvas></div>
      </div>
      <div class="chart-card">
        <div class="chart-title"><b><MixedTex text={chartTitles[1]} /></b><span><MixedTex text={chartHints[1]} /></span></div>
        <div class="chart-canvas"><canvas bind:this={chartB}></canvas></div>
      </div>
      {#if chartTitles[2]}
        <div class="chart-card">
          <div class="chart-title"><b><MixedTex text={chartTitles[2]} /></b><span><MixedTex text={chartHints[2]} /></span></div>
          <div class="chart-canvas"><canvas bind:this={chartC}></canvas></div>
        </div>
      {/if}
    </div>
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
</style>
