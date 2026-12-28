<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { runModel } from "../lib/models";
  import type { BrownianResult } from "../lib/models/types";
  import { drawLineChart } from "../lib/viz/chart";
  import { drawMath } from "../lib/viz/mathText";
  import SpeedControl from "../components/SpeedControl.svelte";
  import MixedTex from "../components/MixedTex.svelte";
  import { fitCanvas, getTheme, type VizTheme } from "../lib/viz/theme";

  let { params }: { params: Record<string, number> } = $props();

  let wrap: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let chartMsd: HTMLCanvasElement;
  let chartDr: HTMLCanvasElement;
  let T: VizTheme;

  let result = $state<BrownianResult | null>(null);
  let playing = $state(true);
  let rate = $state(0.5);
  let reveal = $state(0);
  let errorMsg = $state<string | null>(null);
  let status = $state("正在计算…");

  let timer: number | undefined;
  let raf = 0;
  let lastTs: number | null = null;
  let lastChart = 0;
  let revision = 0;
  const TRACE_DURATION = 2.4;
  let lastKey = "";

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
      });
      if (rev !== revision) return;
      result = r;
      reveal = 0;
      playing = true;
      errorMsg = null;
      status = `求解 ${(performance.now() - t0).toFixed(1)} ms · ${Math.round(params.particles)} 粒子 × 160 步`;
    } catch (err) {
      if (rev !== revision) return;
      errorMsg = err instanceof Error ? err.message : String(err);
      status = result ? "计算失败，保留上一次有效结果" : "计算失败";
    }
  }

  $effect(() => {
    const key = JSON.stringify([
      params.temp_k,
      params.radius_um,
      params.eta_mpa_s,
      params.particles,
      params.time_s,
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

  let relErrPct = $derived(
    result ? (Math.abs(result.d_fit - result.d_theory) / result.d_theory) * 100 : null,
  );

  function draw() {
    const fit = fitCanvas(canvas);
    if (!fit || !T) return;
    const { w, h, ctx } = fit;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, w, h);
    if (!result) {
      ctx.fillStyle = T.muted;
      ctx.font = `14px ${T.fontSong}`;
      ctx.fillText("暂无有效结果", 18, 30);
      return;
    }
    const side = Math.min(w - 30, h - 46);
    const ox = (w - side) / 2;
    const oy = Math.max(4, (h - 36 - side) / 2 + 2);
    let extent = 1e-6;
    for (let i = 0; i < result.trace_um.length; i++) {
      extent = Math.max(extent, Math.abs(result.trace_um[i]));
    }
    const lim = extent * 1.12;
    const sx = (x: number) => ox + side / 2 + (x / lim) * (side / 2);
    const sy = (y: number) => oy + side / 2 - (y / lim) * (side / 2);

    ctx.strokeStyle = T.grid;
    ctx.lineWidth = 1;
    ctx.font = `13px ${T.fontLatin}, ${T.fontSong}`;
    ctx.fillStyle = T.muted;
    for (let i = -4; i <= 4; i++) {
      const v = (lim * i) / 4;
      const px = sx(v);
      const py = sy(v);
      ctx.beginPath();
      ctx.moveTo(px, oy);
      ctx.lineTo(px, oy + side);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ox, py);
      ctx.lineTo(ox + side, py);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillText(v.toFixed(1), px, oy + side + 12);
      ctx.textAlign = "right";
      ctx.fillText(v.toFixed(1), ox - 4, py + 3);
    }
    ctx.strokeStyle = T.border;
    ctx.strokeRect(ox, oy, side, side);
    drawMath(ctx, "x\\,/\\,\\mu\\mathrm{m}", ox + side / 2, h - 2, { size: 14.5, color: T.body, align: "center", baseline: "bottom" });
    ctx.save();
    ctx.translate(Math.max(8, ox - 52), oy + side / 2);
    ctx.rotate(-Math.PI / 2);
    drawMath(ctx, "y\\,/\\,\\mu\\mathrm{m}", 0, 0, { size: 14.5, color: T.body, align: "center", baseline: "middle" });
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
      ctx.lineWidth = 1.25;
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
      const hi = Math.min(pts - 1, upto);
      ctx.fillStyle = palette[p % palette.length];
      ctx.beginPath();
      ctx.arc(sx(result.trace_um[base + hi * 2]), sy(result.trace_um[base + hi * 2 + 1]), 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = T.external;
    ctx.beginPath();
    ctx.arc(sx(0), sy(0), 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCharts() {
    if (!result || !T) return;
    const t = result.msd_times;
    const msd = result.msd_m2.map((v) => v * 1e12);
    const theory = t.map((v) => 4 * result!.d_theory * v * 1e12);
    drawLineChart(
      chartMsd,
      [
        { x: t, y: theory, color: T.external, dash: true, width: 1.7, label: "\\text{理论 }4Dt" },
        { x: t, y: msd, color: T.speed, width: 1.5, points: true, label: "\\text{样本 MSD}" },
      ],
      {
        xLabel: "t\\,/\\,\\mathrm{s}",
        yLabel: "\\langle r^2\\rangle\\,/\\,\\mu\\mathrm{m}^2",
        xMin: 0,
        xMax: params.time_s,
        markerX: reveal * params.time_s,
      },
    );
    const curR = params.radius_um;
    const dScan = Array.from(result.scan_d_um2_s);
    drawLineChart(
      chartDr,
      [{ x: Array.from(result.scan_radius_um), y: dScan, color: T.speed, width: 1.8, label: "D(r)\\propto 1/r" }],
      {
        xLabel: "r\\,/\\,\\mu\\mathrm{m}",
        yLabel: "D\\,/\\,(\\mu\\mathrm{m}^2/\\mathrm{s})",
        xMin: 0.1,
        xMax: 2.0,
        markerX: curR,
        markerY: result.d_theory * 1e12,
      },
    );
  }

  function loop(ts: number) {
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (playing && result) {
      reveal = Math.min(1, reveal + (dt / TRACE_DURATION) * rate);
      if (reveal >= 1) playing = false;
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

<div class="view-root layout-side">
  <div class="viz-primary">
    <div class="canvas-wrap tall" bind:this={wrap}>
      <canvas bind:this={canvas} aria-label="布朗粒子二维随机游走"></canvas>
      {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
    </div>
    <div class="readout-row">
      <div class="readout accent"><span><MixedTex text="理论 $D$" /></span><b>{result ? (result.d_theory * 1e12).toFixed(3) : "—"}</b><em><MixedTex text={`$\\mathrm{\\mu m^2/s}$`} /></em></div>
      <div class="readout"><span><MixedTex text="拟合 $D$" /></span><b>{result ? (result.d_fit * 1e12).toFixed(3) : "—"}</b><em><MixedTex text={`$\\mathrm{\\mu m^2/s}$`} /></em></div>
      <div class="readout"><span>相对偏差</span><b>{relErrPct !== null ? relErrPct.toFixed(1) : "—"}</b><em>%</em></div>
      <div class="readout"><span><MixedTex text="拟合 $R^2$" /></span><b>{result ? result.r2.toFixed(5) : "—"}</b><em></em></div>
      <div class="readout"><span><MixedTex text="轴向 $\sigma$" /></span><b>{result ? result.sigma_axis_um.toFixed(2) : "—"}</b><em>μm</em></div>
      <div class="readout"><span>粒子数</span><b>{Math.round(params.particles)}</b><em>个</em></div>
    </div>
    <div class="view-actions">
      <button class="primary" type="button" onclick={() => { if (reveal >= 1) reveal = 0; playing = !playing; }}>
        {playing ? "暂停" : "播放"}
      </button>
      <button type="button" onclick={() => { reveal = 0; playing = true; }}>重置</button>
      <SpeedControl value={rate} onchange={(r) => (rate = r)} />
      <label class="slider-row" style="flex:1 1 220px">
        <span>轨迹揭示</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.002"
          value={reveal}
          oninput={(e) => { playing = false; reveal = Number(e.currentTarget.value); }}
        />
        <output>{(reveal * params.time_s).toFixed(2)} s</output>
      </label>
      <span class="status">{status}</span>
    </div>
  </div>

  <div class="chart-row">
    <div class="chart-card">
      <div class="chart-title"><b>均方位移 — 时间</b><span>样本点与 Einstein 理论直线</span></div>
      <div class="chart-canvas"><canvas bind:this={chartMsd}></canvas></div>
    </div>
    <div class="chart-card">
      <div class="chart-title"><b>扩散系数 — 半径</b><span>虚线游标对应当前参数</span></div>
      <div class="chart-canvas"><canvas bind:this={chartDr}></canvas></div>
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
