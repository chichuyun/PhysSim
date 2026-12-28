<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { runModel } from "../lib/models";
  import type { PhaseShiftResult } from "../lib/models/types";
  import { drawLineChart } from "../lib/viz/chart";
  import SpeedControl from "../components/SpeedControl.svelte";
  import MixedTex from "../components/MixedTex.svelte";
  import { drawHeatmap, getTheme, type VizTheme } from "../lib/viz/theme";

  let { params }: { params: Record<string, number> } = $props();

  let mapBox: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let chartProfile: HTMLCanvasElement;
  let chartScan: HTMLCanvasElement;
  let T: VizTheme;
  const FRINGE_LABELS = ["$0$", "$\\pi/2$", "$\\pi$", "$3\\pi/2$"];

  let result = $state<PhaseShiftResult | null>(null);
  let mode = $state<"phase" | "wrapped" | "fringes">("phase");
  let rate = $state(0.5);
  let fringeStep = $state(0);
  let errorMsg = $state<string | null>(null);
  let status = $state("正在计算…");

  let timer: number | undefined;
  let raf = 0;
  let lastTs = 0;
  let animPhase = 0, showFinal = false, clock = 0, lastLoop = 0, lastChartLoop = 0, synthBuf: Float32Array | undefined;
  let revision = 0;
  let lastKey = "";

  async function run() {
    const rev = ++revision;
    const t0 = performance.now();
    try {
      const r = await runModel("phase_shift", {
        defocus_waves: params.defocus_waves,
        bump_waves: params.bump_waves,
        bump_width: params.bump_width,
        noise: params.noise,
      });
      if (rev !== revision) return;
      result = r;
      fringeStep = 0; animPhase = 0; showFinal = false; clock = 0;
      errorMsg = null;
      status = `求解 ${(performance.now() - t0).toFixed(1)} ms · ${r.n}×${r.n} 像素 × 4 帧`;
      requestDraw();
    } catch (err) {
      if (rev !== revision) return;
      errorMsg = err instanceof Error ? err.message : String(err);
      status = result ? "计算失败，保留上一次有效结果" : "计算失败";
    }
  }

  $effect(() => {
    const key = JSON.stringify([params.defocus_waves, params.bump_waves, params.bump_width, params.noise]);
    if (lastKey === "") {
      lastKey = key;
      return;
    }
    if (key === lastKey) return;
    lastKey = key;
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(() => void run(), 80);
  });

  function drawMap() {
    if (!result) return;
    const n = result.n;
    // Synthesise the fringe intensity at the continuously advancing phase δ from the four
    // measured frames: I(δ) = I0 + A cosδ + B sinδ, where I0=(F0+F2)/2, A=(F0−F2)/2, B=(F1−F3)/2.
    // This gives smooth motion instead of only four fixed snapshots.
    if (mode === "fringes" || !showFinal) {
      const nn = n * n; if (!synthBuf || synthBuf.length !== nn) synthBuf = new Float32Array(nn);
      const F = result.fringe_frames, c = Math.cos(animPhase), s = Math.sin(animPhase);
      for (let j = 0; j < nn; j++) synthBuf[j] = (F[j] + F[2 * nn + j]) / 2 + (F[j] - F[2 * nn + j]) / 2 * c + (F[nn + j] - F[3 * nn + j]) / 2 * s;
      drawHeatmap(canvas, synthBuf, n, n, { cmap: "gray", vmin: 0.15, vmax: 1.85 });
      return;
    }
    if (mode === "phase") {
      let lo = Infinity;
      let hi = -Infinity;
      for (const v of result.unwrapped) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      drawHeatmap(canvas, result.unwrapped, n, n, { vmin: lo, vmax: hi, cmap: "viridis" });
    } else if (mode === "wrapped") {
      drawHeatmap(canvas, result.wrapped, n, n, {
        vmin: -Math.PI,
        vmax: Math.PI,
        cmap: "viridis",
      });
    }
  }

  function drawCharts() {
    if (!result || !T) return;
    const idx = Array.from({ length: result.n }, (_, i) => i);
    drawLineChart(
      chartProfile,
      [
        { x: idx, y: result.profile_truth, color: T.speed, width: 2.2, label: "\\text{真值(对齐活塞)}" },
        { x: idx, y: result.profile_retrieved, color: T.external, width: 1.5, dash: true, label: "\\text{四步法重建}" },
      ],
      { xLabel: "\\text{中心行像素}", yLabel: "\\varphi\\,/\\,\\mathrm{rad}", xMin: 0, xMax: result.n - 1, legend: true },
    );
    drawLineChart(
      chartScan,
      [{ x: result.scan_noise, y: result.scan_rmse, color: T.speed, width: 1.8, points: true, label: "\\mathrm{RMSE}\\ (\\text{噪声})" }],
      {
        xLabel: "\\text{强度噪声}",
        yLabel: "\\mathrm{RMSE}\\,/\\,\\mathrm{rad}",
        xMin: 0,
        xMax: 0.16,
        yMin: 0,
        markerX: params.noise,
        markerY: result.error_rms,
      },
    );
  }

  let pending = false;
  function requestDraw() {
    if (pending) return;
    pending = true;
    requestAnimationFrame((ts) => {
      pending = false;
      drawMap();
      if (ts - lastTs > 40) {
        drawCharts();
        lastTs = ts;
      }
    });
  }

  function loop(ts: number) {
    if (!lastLoop) lastLoop = ts;
    const dt = Math.min(0.05, (ts - lastLoop) / 1000); lastLoop = ts;
    if (result) {
      clock += dt * rate;
      const period = mode === "fringes" ? 2.4 : 4.8, cyc = (clock % period) / period;
      if (mode === "fringes") { showFinal = false; animPhase = cyc * Math.PI * 2; }
      else if (cyc < 0.72) { showFinal = false; animPhase = cyc / 0.72 * Math.PI * 2; }
      else { showFinal = true; }
      drawMap();
      if (ts - lastChartLoop > 100) { drawCharts(); lastChartLoop = ts; }
    }
    raf = requestAnimationFrame(loop);
  }

  onMount(() => {
    T = getTheme();
    const ro = new ResizeObserver(() => {
      drawMap();
    });
    ro.observe(mapBox);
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
    <div class="map-row">
      <div class="map-box" bind:this={mapBox}>
        <canvas bind:this={canvas} aria-label="相位图或干涉条纹"></canvas>
        {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
      </div>
      <div class="map-side">
        <div class="readout-row vertical">
          <div class="readout accent"><span>相位误差 RMS</span><b>{result ? result.error_rms.toFixed(4) : "—"}</b><em>rad</em></div>
          <div class="readout"><span>最大误差</span><b>{result ? result.error_max.toFixed(3) : "—"}</b><em>rad</em></div>
          <div class="readout"><span>强度噪声</span><b>{params.noise.toFixed(3)}</b><em>相对调制</em></div>
          <div class="readout"><span>网格</span><b>{result ? `${result.n}×${result.n}` : "—"}</b><em>像素</em></div>
        </div>
        <div class="view-actions seg">
          <button class={{ active: mode === "phase" }} type="button" onclick={() => { mode = "phase"; drawMap(); }}>重建相位</button>
          <button class={{ active: mode === "wrapped" }} type="button" onclick={() => { mode = "wrapped"; drawMap(); }}>包裹相位</button>
          <button class={{ active: mode === "fringes" }} type="button" onclick={() => { mode = "fringes"; drawMap(); }}>相移条纹</button>
        </div>
        {#if mode === "fringes"}
          <div class="view-actions">
            {#each [0, 1, 2, 3] as k (k)}
              <button class={{ primary: fringeStep === k }} type="button" onclick={() => { fringeStep = k; drawMap(); }}>
                <MixedTex text={FRINGE_LABELS[k]} refresh={fringeStep === k} />
              </button>
            {/each}
            <SpeedControl value={rate} onchange={(r) => (rate = r)} />
          </div>
        {/if}
        <p class="note">
          {#if mode === "phase"}
            解包裹后的连续相位(单位 rad);颜色越亮相位越大。
          {:else if mode === "wrapped"}
            <MixedTex text={`四步法得到的包裹相位 $\\mathrm{atan2}(I_3-I_1,\\,I_0-I_2)$,范围 $(-\\pi,\\,\\pi]$。`} />
          {:else}
            <MixedTex text="四幅相移干涉图循环播放,步进 $0\to 3\pi/2$。" />
          {/if}
        </p>
        <span class="status">{status}</span>
      </div>
    </div>
  </div>

  <div class="chart-row">
    <div class="chart-card">
      <div class="chart-title"><b>中心行相位剖面</b><span>真值与重建对比,活塞已对齐</span></div>
      <div class="chart-canvas"><canvas bind:this={chartProfile}></canvas></div>
    </div>
    <div class="chart-card">
      <div class="chart-title"><b>相位误差 — 噪声</b><span>游标为当前噪声与 RMSE</span></div>
      <div class="chart-canvas"><canvas bind:this={chartScan}></canvas></div>
    </div>
  </div>
</div>

<style>
  .map-row {
    display: grid;
    grid-template-columns: minmax(0, 340px) minmax(0, 1fr);
    gap: var(--space-3);
    align-items: start;
  }
  .map-box {
    width: 100%;
    aspect-ratio: 1 / 1;
    position: relative;
    max-width: 340px;
  }
  .map-box canvas {
    display: block;
    width: 100%;
    height: 100%;
    border: var(--stroke-width) solid var(--color-border-soft);
    border-radius: var(--radius-sm);
  }
  .map-side {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }
  .readout-row.vertical {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .note {
    margin: 0;
    font-size: var(--font-size-meta);
    line-height: 1.55;
    color: var(--color-muted);
  }
  .status {
    font-family: var(--font-latin);
    font-size: var(--font-size-meta);
    color: var(--color-muted);
  }
</style>
