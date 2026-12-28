<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { runModel } from "../lib/models";
  import type { SolitonResult } from "../lib/models/types";
  import { drawLineChart } from "../lib/viz/chart";
  import { drawMath } from "../lib/viz/mathText";
  import { drawHeatmap, getTheme, type VizTheme } from "../lib/viz/theme";
  import SpeedControl from "../components/SpeedControl.svelte";
  import MixedTex from "../components/MixedTex.svelte";
  import { sciLabel } from "../lib/viz/sci";

  let { params }: { params: Record<string, number> } = $props();

  let wrap: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let chartProfiles: HTMLCanvasElement;
  let chartPeak: HTMLCanvasElement;
  let T: VizTheme;

  let result = $state<SolitonResult | null>(null);
  let zFrac = $state(0);
  let playing = $state(true);
  let rate = $state(0.5);
  let errorMsg = $state<string | null>(null);
  let status = $state("正在计算…");

  let timer: number | undefined;
  let raf = 0;
  let lastTs: number | null = null;
  let lastChart = 0;
  let revision = 0;
  const PLAY_SECONDS = 4.5;
  let lastKey = "";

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
      zFrac = 0;
      playing = true;
      errorMsg = null;
      status = `求解 ${(performance.now() - t0).toFixed(0)} ms · FFT 1024 点 · ${r.map_z_ld.length} 个 z 采样`;
    } catch (err) {
      if (rev !== revision) return;
      errorMsg = err instanceof Error ? err.message : String(err);
      status = result ? "计算失败，保留上一次有效结果" : "计算失败";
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
      playing = false;
      void run();
    }, 80);
  });

  let rows = $derived(result ? result.map_z_ld.length : 0);
  let cols = $derived(result ? result.map_t_ps.length : 0);
  let rowIndex = $derived(result ? Math.min(rows - 1, Math.max(0, Math.round(zFrac * (rows - 1)))) : 0);

  function draw() {
    if (!result || !T) return;
    // Zoom the time window around the pulse instead of showing ±8 ps of almost
    // empty background. 2.5× the initial width keeps the breathing soliton and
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
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // axis labels over the map
    drawMath(ctx, "z\\,/\\,L_D\\ \\uparrow", 8, 16, { size: 14.5, color: "rgba(255,255,255,0.92)" });
    drawMath(ctx, "T\\,/\\,\\mathrm{ps}\\ \\rightarrow", w - 8, h - 7, { size: 14.5, color: "rgba(255,255,255,0.92)", align: "right" });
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
    drawLineChart(
      chartProfiles,
      [
        { x: result.profile_t_ps, y: result.profile_init, color: T.muted, dash: true, width: 1.6, label: "z = 0" },
        { x: result.profile_t_ps, y: current, color: T.speed, width: 2.0, label: "\\text{当前 }z" },
      ],
      {
        xLabel: "T\\,/\\,\\mathrm{ps}",
        yLabel: "|A|^2\\,/\\,\\mathrm{W}",
        xMin: -6,
        xMax: 6,
        yMin: 0,
        legend: true,
      },
    );
    drawLineChart(
      chartPeak,
      [{ x: result.peak_z_ld, y: result.peak_power, color: T.external, width: 1.8, label: "\\text{峰值功率}" }],
      {
        xLabel: "z\\,/\\,L_D",
        yLabel: "P_{\\max}\\,/\\,\\mathrm{W}",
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
    if (playing && result) {
      zFrac = Math.min(1, zFrac + (dt / PLAY_SECONDS) * rate);
      if (zFrac >= 1) playing = false;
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

<div class="view-root">
  <div class="viz-primary">
    <div class="canvas-wrap tall" bind:this={wrap}>
      <canvas bind:this={canvas} aria-label="孤子强度演化图"></canvas>
      {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
    </div>
    <div class="readout-row">
      <div class="readout"><span><MixedTex text="色散长度 $L_D$" /></span><b>{result ? result.l_d_km.toFixed(4) : "—"}</b><em>km</em></div>
      <div class="readout"><span>传输距离</span><b>{result ? (zFrac * result.z_end_km).toFixed(4) : "—"}</b><em>km</em></div>
      <div class="readout accent"><span>当前峰值功率</span><b>{result ? result.peak_power[rowIndex].toFixed(1) : "—"}</b><em>W</em></div>
      <div class="readout"><span><MixedTex text="基孤子峰值 $P_s$" /></span><b>{result ? result.p_soliton_w.toFixed(2) : "—"}</b><em>W</em></div>
      <div class="readout"><span>能量相对误差</span><b><MixedTex text={result ? sciLabel(result.energy_rel_err) : "—"} /></b><em></em></div>
      <div class="readout"><span>演化图</span><b>{result ? `${rows}×${cols}` : "—"}</b><em><MixedTex text="$z \times T$" /></em></div>
    </div>
    <div class="view-actions">
      <button class="primary" type="button" onclick={() => { if (zFrac >= 1) zFrac = 0; playing = !playing; }}>
        {playing ? "暂停" : "播放"}
      </button>
      <button type="button" onclick={() => { zFrac = 0; playing = true; }}>重置</button>
      <SpeedControl value={rate} onchange={(r) => (rate = r)} />
      <label class="slider-row" style="flex:1 1 220px">
        <span>传输位置</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.002"
          value={zFrac}
          oninput={(e) => { playing = false; zFrac = Number(e.currentTarget.value); }}
        />
        <output>{result ? (zFrac * params.z_ld).toFixed(2) : "0"} <MixedTex text="$L_D$" /></output>
      </label>
      <span class="status">{status}</span>
    </div>
  </div>

  <div class="chart-row">
    <div class="chart-card">
      <div class="chart-title"><b>脉冲波形 — 延迟</b><span><MixedTex text="虚线为初态,实线为当前 $z$ 处" /></span></div>
      <div class="chart-canvas"><canvas bind:this={chartProfiles}></canvas></div>
    </div>
    <div class="chart-card">
      <div class="chart-title"><b>峰值功率 — 距离</b><span>游标与演化图位置联动</span></div>
      <div class="chart-canvas"><canvas bind:this={chartPeak}></canvas></div>
    </div>
  </div>
</div>

<style>
  .status {
    font-family: var(--font-latin);
    font-size: var(--font-size-meta);
    color: var(--color-muted);
  }
</style>
