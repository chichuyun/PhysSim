<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { runModel } from "../lib/models";
  import type { SolitonResult } from "../lib/models/types";
  import { drawLineChart, revealSeries } from "../lib/viz/chart";
  import { drawMath } from "../lib/viz/mathText";
  import { drawHeatmap, getTheme, type VizTheme } from "../lib/viz/theme";
  import MixedTex from "../components/MixedTex.svelte";
  import ReadoutLegend from "../components/ReadoutLegend.svelte";
  import type { PlaybackState } from "../lib/playback";
  import type { ReadoutSpec } from "../lib/viz/stage";
  import { sciLabel } from "../lib/viz/sci";
  import { uiPixelRatio } from "../lib/viz/theme";

  let { params, playback }: { params: Record<string, number>; playback: PlaybackState } = $props();

  let wrap: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let chartProfiles: HTMLCanvasElement;
  let chartPeak: HTMLCanvasElement;
  let T: VizTheme;

  let result = $state<SolitonResult | null>(null);
  let errorMsg = $state<string | null>(null);

  let timer: number | undefined;
  let raf = 0;
  let lastTs: number | null = null;
  let lastChart = 0;
  let revision = 0;
  const PLAY_SECONDS = 4.5;
  let lastKey = "";

  let zFrac = $derived(
    playback.duration > 0 ? Math.min(1, Math.max(0, playback.currentTime / playback.duration)) : 0,
  );

  $effect(() => {
    if (result) {
      playback.timeText = `$${(zFrac * params.z_ld).toFixed(2)}\\,L_D$`;
    }
  });

  async function run() {
    const rev = ++revision;
    const t0 = performance.now();
    try {
      const r = await runModel("soliton", {
        order: params.order,
        t0_ps: params.t0_ps,
        beta2_ps2_km: params.beta2_ps2_km,
        gamma_per_w_km: params.gamma_per_w_km,
        z_ld: params.z_ld,
      });
      if (rev !== revision) return;
      result = r;
      playback.modes = [];
      playback.duration = PLAY_SECONDS;
      playback.currentTime = 0;
      playback.playing = true;
      playback.timeLabel = "传输位置";
      playback.timeText = `$0.00\\,L_D$`;
      errorMsg = null;
      playback.status = `求解 ${(performance.now() - t0).toFixed(0)} ms | FFT 1024 点 | ${r.map_z_ld.length} 个 z 采样`;
    } catch (err) {
      if (rev !== revision) return;
      errorMsg = err instanceof Error ? err.message : String(err);
      playback.status = result ? "计算失败，保留上一次有效结果" : "计算失败";
    }
  }

  $effect(() => {
    const key = JSON.stringify([
      params.order,
      params.t0_ps,
      params.beta2_ps2_km,
      params.gamma_per_w_km,
      params.z_ld,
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

  let rows = $derived(result ? result.map_z_ld.length : 0);
  let cols = $derived(result ? result.map_t_ps.length : 0);
  let rowIndex = $derived(result ? Math.min(rows - 1, Math.max(0, Math.round(zFrac * (rows - 1)))) : 0);
  let solitonReadouts = $derived<ReadoutSpec[]>([
    { label: "色散长度 $L_D$", value: result ? result.l_d_km.toFixed(4) : "-", unit: "km" },
    { label: "传输距离", value: result ? (zFrac * result.z_end_km).toFixed(4) : "-", unit: "km" },
    { label: "当前峰值功率", value: result ? result.peak_power[rowIndex].toFixed(1) : "-", unit: "W", accent: true },
    { label: "基孤子峰值 $P_s$", value: result ? result.p_soliton_w.toFixed(2) : "-", unit: "W" },
    { label: "能量相对误差", value: result ? sciLabel(result.energy_rel_err) : "-" },
    { label: "演化图", value: result ? `${rows}x${cols}` : "-", unit: "$z\\times T$" },
  ]);

  function draw() {
    if (!result || !T) return;
    // Zoom the time window around the pulse instead of showing ±8 ps of almost
    // empty background. 2.5x the initial width keeps the breathing soliton and
    // its side lobes in view while filling the wide stage.
    const half = 2.5 * Math.max(0.3, Number(params.t0_ps ?? 1));
    let c0 = 0;
    let c1 = cols - 1;
    while (c0 < cols - 1 && result.map_t_ps[c0] < -half) c0 += 1;
    while (c1 > c0 && result.map_t_ps[c1] > half) c1 -= 1;
    const vc = c1 - c0 + 1;
    let values: ArrayLike<number> = result.map_power;
    if (vc < cols) {
      const sub = new Float32Array(rows * vc);
      for (let r = 0; r < rows; r++) sub.set(result.map_power.slice(r * cols + c0, r * cols + c1 + 1), r * vc);
      values = sub;
    }
    drawHeatmap(canvas, values, rows, vc, { cmap: "inferno", invertY: true });
    const ctx = canvas.getContext("2d")!;
    const dpr = uiPixelRatio(2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // axis labels over the map
    drawMath(ctx, "z\\,/\\,L_D\\ \\uparrow", 8, 16, { size: 18, color: "rgba(255,255,255,0.92)" });
    drawMath(ctx, "T\\,/\\,\\text{ps}\\ \\rightarrow", w - 8, h - 7, { size: 18, color: "rgba(255,255,255,0.92)", align: "right" });
    // cursor line at current z
    const y = (1 - zFrac) * h;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(w - 12, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCharts() {
    if (!result || !T) return;
    const start = rowIndex * cols;
    const current = result.map_power.slice(start, start + cols);
    const progress = Math.max(0, Math.min(1, zFrac));
    const profileCount = Math.max(2, Math.round(progress * (result.profile_t_ps.length - 1)) + 1);
    drawLineChart(
      chartProfiles,
      revealSeries([
        { x: result.profile_t_ps, y: result.profile_init, color: T.muted, dash: true, width: 1.6, label: "z = 0" },
        { x: result.profile_t_ps, y: current, color: T.speed, width: 2.0, label: "\\text{当前 }z" },
      ], profileCount),
      {
        xLabel: "T\\,/\\,\\text{ps}",
        yLabel: "|A|^2\\,/\\,\\text{W}",
        xMin: -6,
        xMax: 6,
        yMin: 0,
        legend: true,
      },
    );
    const peakCount = Math.max(2, Math.round(progress * (result.peak_z_ld.length - 1)) + 1);
    drawLineChart(
      chartPeak,
      revealSeries([{ x: result.peak_z_ld, y: result.peak_power, color: T.external, width: 1.8, label: "\\text{峰值功率}" }], peakCount),
      {
        xLabel: "z\\,/\\,L_D",
        yLabel: "P_{\\max}\\,/\\,\\text{W}",
        xMin: 0,
        xMax: params.z_ld,
        markerX: zFrac * params.z_ld,
        markerY: result.peak_power[rowIndex],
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
    if (ts - lastChart > 40 || !playback.playing) {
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

<div class="view-root soliton-layout">
  <div class="viz-primary">
    <div class="canvas-wrap tall" bind:this={wrap}>
      <canvas bind:this={canvas} aria-label="孤子强度演化图"></canvas>
      <div class="soliton-stats">
        <ReadoutLegend readouts={solitonReadouts} />
      </div>
      {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
    </div>
  </div>

  <div class="chart-row">
    <div class="chart-card">
      <div class="chart-title"><b>脉冲波形 - 延迟</b><span><MixedTex text="虚线为初态,实线为当前 $z$ 处" /></span></div>
      <div class="chart-canvas"><canvas bind:this={chartProfiles}></canvas></div>
    </div>
    <div class="chart-card">
      <div class="chart-title"><b>峰值功率 - 距离</b><span>游标与演化图位置联动</span></div>
      <div class="chart-canvas"><canvas bind:this={chartPeak}></canvas></div>
    </div>
  </div>
</div>

<style>
  .soliton-layout .viz-primary {
    flex: 0 0 54%;
    min-height: 230px;
  }
  .soliton-layout .canvas-wrap {
    height: auto;
    min-height: 0;
    flex: 1 1 auto;
  }
  .soliton-layout .chart-row {
    flex: 1 1 auto;
    min-height: 0;
  }
  .soliton-layout .chart-card,
  .soliton-layout .chart-canvas {
    min-height: 0;
  }
  .soliton-layout .chart-canvas {
    flex: 1 1 auto;
    height: auto;
  }
  .soliton-stats {
    position: absolute;
    top: 12px;
    right: 16px;
    z-index: 2;
    pointer-events: none;
  }
  .soliton-stats :global(.readout-legend) {
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    min-width: 250px;
    width: max-content;
    color: rgba(255, 255, 255, 0.88);
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.8), 0 0 8px rgba(0, 0, 0, 0.8);
  }
  .soliton-stats :global(.legend-grid) {
    row-gap: 2px;
  }
  .soliton-stats :global(.readout-label) {
    color: rgba(255, 255, 255, 0.88);
    font-size: 15px;
    line-height: 1.35;
  }
  .soliton-stats :global(.readout-value b) {
    color: #ffffff;
    font-size: 18px;
    line-height: 1.3;
  }
  .soliton-stats :global(.readout-value em) {
    color: rgba(255, 255, 255, 0.86);
    font-size: 14px;
  }
  .soliton-stats :global(.readout-item.accent b) {
    color: #ffd27a;
  }
</style>
