<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { runModel } from "../lib/models";
  import type { TunnelingResult } from "../lib/models/types";
  import { drawLineChart } from "../lib/viz/chart";
  import { drawMath } from "../lib/viz/mathText";
  import { fitCanvas, getTheme, type VizTheme } from "../lib/viz/theme";
  import SpeedControl from "../components/SpeedControl.svelte";
  import MixedTex from "../components/MixedTex.svelte";
  import { sciLabel } from "../lib/viz/sci";

  let { params }: { params: Record<string, number> } = $props();

  let wrap: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let chartTe: HTMLCanvasElement;
  let chartProb: HTMLCanvasElement;
  let T: VizTheme;

  let result = $state<TunnelingResult | null>(null);
  let frame = $state(0);
  let playing = $state(true);
  let rate = $state(0.5);
  let errorMsg = $state<string | null>(null);
  let status = $state("正在计算…");

  let timer: number | undefined;
  let raf = 0;
  let lastTs: number | null = null;
  let lastFrameAdvance = 0;
  let lastChart = 0;
  let revision = 0;
  let lastKey = "";

  let frameCount = $derived(result ? result.frame_times_fs.length : 0);
  let frameIndex = $derived(Math.min(frameCount - 1, Math.max(0, Math.round(frame))));

  async function run() {
    const rev = ++revision;
    const t0 = performance.now();
    try {
      const r = await runModel("tunneling", {
        v0_ev: params.v0_ev,
        width_nm: params.width_nm,
        energy_ev: params.energy_ev,
        sigma_nm: params.sigma_nm,
      });
      if (rev !== revision) return;
      result = r;
      frame = 0;
      playing = true;
      errorMsg = null;
      status = `求解 ${(performance.now() - t0).toFixed(0)} ms · ${r.frame_times_fs.length} 帧 · 网格 ${r.grid_n} 点`;
    } catch (err) {
      if (rev !== revision) return;
      errorMsg = err instanceof Error ? err.message : String(err);
      status = result ? "计算失败，保留上一次有效结果" : "计算失败";
    }
  }

  $effect(() => {
    const key = JSON.stringify([params.v0_ev, params.width_nm, params.energy_ev, params.sigma_nm]);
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

  function draw() {
    const fit = fitCanvas(canvas);
    if (!fit || !T) return;
    const { w, h, ctx } = fit;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, w, h);
    const pad = { l: 50, r: 16, t: 22, b: 34 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    if (!result) {
      ctx.fillStyle = T.muted;
      ctx.font = `13px ${T.fontSong}`;
      ctx.fillText("暂无有效结果", pad.l, pad.t + 24);
      return;
    }
    const r = result;
    const n = r.grid_n;
    const nf = r.frame_times_fs.length;
    const fpos = Math.min(nf - 1, Math.max(0, frame)), f0 = Math.floor(fpos), f1 = Math.min(nf - 1, f0 + 1), fa = fpos - f0;
    const fi = f0;
    const sample = (k: number) => r.frames[f0 * n + k] * (1 - fa) + r.frames[f1 * n + k] * fa;
    const xMin = r.x_min;
    const xMax = r.x_max;
    let yMax = 1e-6;
    for (let k = 0; k < n; k++) yMax = Math.max(yMax, sample(k), r.frames[k]);
    yMax *= 1.12;
    const sx = (x: number) => pad.l + ((x - xMin) / (xMax - xMin)) * pw;
    const sy = (y: number) => pad.t + (1 - y / yMax) * ph;

    // barrier band
    const bx0 = sx(-r.barrier_half_nm);
    const bx1 = sx(r.barrier_half_nm);
    ctx.fillStyle = T.surface;
    ctx.fillRect(bx0, pad.t, Math.max(2, bx1 - bx0), ph);
    ctx.fillStyle = `${T.muted}33`;
    ctx.fillRect(bx0, pad.t, Math.max(2, bx1 - bx0), ph);
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx0, pad.t, Math.max(2, bx1 - bx0), ph);

    ctx.font = `10px ${T.fontLatin}, ${T.fontSong}`;
    ctx.strokeStyle = T.grid;
    ctx.fillStyle = T.muted;
    for (let i = 0; i <= 4; i++) {
      const xv = xMin + ((xMax - xMin) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(sx(xv), pad.t);
      ctx.lineTo(sx(xv), pad.t + ph);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillText(Math.round(xv).toString(), sx(xv), pad.t + ph + 14);
    }
    for (let i = 0; i <= 4; i++) {
      const yv = (yMax * i) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.l, sy(yv));
      ctx.lineTo(pad.l + pw, sy(yv));
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(yv.toFixed(2), pad.l - 6, sy(yv) + 3);
    }
    drawMath(ctx, "x\\,/\\,\\mathrm{nm}", pad.l + pw / 2, h - 4, { size: 15, color: T.body, align: "center", baseline: "bottom" });
    ctx.save();
    ctx.translate(14, pad.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    drawMath(ctx, "|\\psi(x,t)|^2\\,/\\,\\mathrm{nm^{-1}}", 0, 0, { size: 15, color: T.body, align: "center", baseline: "middle" });
    ctx.restore();

    const drawCurve = (idx: number, color: string, lw: number, dash: number[], alpha = 1) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.setLineDash(dash);
      ctx.beginPath();
      for (let k = 0; k < n; k++) {
        const x = xMin + ((xMax - xMin) * k) / (n - 1);
        const y = r.frames[f0 * n + k] * (1 - fa) + r.frames[f1 * n + k] * fa;
        if (k === 0) ctx.moveTo(sx(x), sy(y));
        else ctx.lineTo(sx(x), sy(y));
      }
      ctx.stroke();
      ctx.restore();
    };
    drawCurve(0, T.muted, 1.4, [5, 4], 0.8);
    drawCurve(fi, T.speed, 2.1, []);
    // fill under current curve lightly
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = T.speed;
    ctx.beginPath();
    ctx.moveTo(sx(xMin), sy(0));
    for (let k = 0; k < n; k++) {
      const x = xMin + ((xMax - xMin) * k) / (n - 1);
      ctx.lineTo(sx(x), sy(r.frames[f0 * n + k] * (1 - fa) + r.frames[f1 * n + k] * fa));
    }
    ctx.lineTo(sx(xMax), sy(0));
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawMath(ctx, `t = ${(r.frame_times_fs[f0] * (1 - fa) + r.frame_times_fs[f1] * fa).toFixed(1)}\\,\\mathrm{fs}`, pad.l + 6, pad.t + 16, { size: 15, color: T.ink });
    drawMath(ctx, `\\text{势垒 }${(2 * r.barrier_half_nm).toFixed(2)}\\,\\mathrm{nm}`, bx1 + 4, pad.t + 16, { size: 15, color: T.ink });
  }

  function drawCharts() {
    if (!result || !T) return;
    drawLineChart(
      chartTe,
      [
        {
          x: result.te_energy_ev,
          y: result.te_log10,
          color: T.speed,
          width: 2.0,
          label: "\\log_{10} T(E)",
        },
      ],
      {
        xLabel: "E\\,/\\,\\mathrm{eV}",
        yLabel: "\\log_{10} T",
        xMin: 0,
        xMax: Math.max(2.5, params.v0_ev * 1.8),
        yMin: -9,
        yMax: 0.5,
        markerX: params.energy_ev,
        markerY: Math.log10(Math.max(1e-12, result.t_at_e0)),
      },
    );
    const t = result.frame_times_fs;
    drawLineChart(
      chartProb,
      [
        { x: t, y: result.p_left, color: T.speed, width: 1.7, label: "P_L\\ (\\text{左区})" },
        { x: t, y: result.p_barrier, color: T.external, width: 1.7, label: "P_B\\ (\\text{势垒区})" },
        { x: t, y: result.p_right, color: T.energy, width: 1.8, label: "P_R\\ (\\text{右区})" },
      ],
      {
        xLabel: "t\\,/\\,\\mathrm{fs}",
        yLabel: "P",
        xMin: 0,
        xMax: t[t.length - 1],
        yMin: 0,
        yMax: 1.02,
        markerX: result.frame_times_fs[frameIndex],
      },
    );
  }

  function loop(ts: number) {
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (playing && result && frameCount > 1) {
      lastFrameAdvance += dt * rate;
      if (lastFrameAdvance >= 0.085) {
        lastFrameAdvance = 0;
        if (frame >= frameCount - 1) playing = false;
        else frame = Math.min(frameCount - 1, frame + 1);
      }
    }
    draw();
    if (ts - lastChart > 100) {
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
      <canvas bind:this={canvas} aria-label="量子波包隧穿动画"></canvas>
      {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
      <div class="legend-inline">
        <span><i style="border-color: var(--color-muted)"></i><MixedTex text="初态 $|\psi|^2$" /></span>
        <span><i></i><MixedTex text="当前 $|\psi|^2$" /></span>
      </div>
    </div>
    <div class="readout-row">
      <div class="readout accent"><span><MixedTex text={`$T_{\\mathrm{CN}}$(终态右区)`} /></span><b>{result ? (result.t_cn * 100).toPrecision(3) : "—"}</b><em>%</em></div>
      <div class="readout"><span><MixedTex text="$T$ 加权理论" /></span><b>{result ? (result.t_weighted * 100).toPrecision(3) : "—"}</b><em>%</em></div>
      <div class="readout"><span><MixedTex text="$T(E_0)$" /></span><b>{result ? (result.t_at_e0 * 100).toPrecision(3) : "—"}</b><em>%</em></div>
      <div class="readout"><span>归一误差</span><b><MixedTex text={result ? sciLabel(result.norm_error) : "—"} /></b><em></em></div>
      <div class="readout"><span>当前时刻</span><b>{result ? result.frame_times_fs[frameIndex].toFixed(1) : "—"}</b><em>fs</em></div>
      <div class="readout"><span>当前右区概率</span><b>{result ? (result.p_right[frameIndex] * 100).toPrecision(3) : "—"}</b><em>%</em></div>
    </div>
    <div class="view-actions">
      <button class="primary" type="button" onclick={() => { if (frame >= frameCount - 1) frame = 0; playing = !playing; }}>
        {playing ? "暂停" : "播放"}
      </button>
      <button type="button" onclick={() => { frame = 0; playing = true; }}>重置</button>
      <SpeedControl value={rate} onchange={(r) => (rate = r)} />
      <label class="slider-row" style="flex:1 1 220px">
        <span>演化时刻</span>
        <input
          type="range"
          min="0"
          max={Math.max(1, frameCount - 1)}
          step="1"
          value={frameIndex}
          oninput={(e) => { playing = false; frame = Number(e.currentTarget.value); }}
        />
        <output>{result ? result.frame_times_fs[frameIndex].toFixed(0) : "0"} fs</output>
      </label>
      <span class="status">{status}</span>
    </div>
  </div>

  <div class="chart-row">
    <div class="chart-card">
      <div class="chart-title"><b>透射系数 — 能量</b><span><MixedTex text="传输矩阵 $T(E)$,游标为当前 $E_0$" /></span></div>
      <div class="chart-canvas"><canvas bind:this={chartTe}></canvas></div>
    </div>
    <div class="chart-card">
      <div class="chart-title"><b>分区概率 — 时间</b><span><MixedTex text="$P_L + P_B + P_R \equiv 1$" /></span></div>
      <div class="chart-canvas"><canvas bind:this={chartProb}></canvas></div>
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
