<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { SimulationManifest } from "../lib/content/manifest";
  import { runModel } from "../lib/models";
  import type { AirdropResult, Frame } from "../lib/platform/types";
  import { drawLineChart } from "../lib/viz/chart";
  import { drawMath } from "../lib/viz/mathText";
  import { arrow } from "../lib/viz/stage";
  import { getTheme, type VizTheme } from "../lib/viz/theme";
  import SpeedControl from "../components/SpeedControl.svelte";
  import MixedTex from "../components/MixedTex.svelte";

  let { params }: { manifest: SimulationManifest; params: Record<string, number> } = $props();

  let stageWrap: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let chartY: HTMLCanvasElement;
  let chartV: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D | null = null;
  let T: VizTheme;
  let lastParams = { h0: 800, vx0: 25, k: 0.004 };

  let result = $state<AirdropResult | null>(null);
  let currentTime = $state(0);
  let playing = $state(true);
  let rate = $state(1);
  let solveMs = $state<number | null>(null);
  let errorMsg = $state<string | null>(null);
  let statusText = $state("正在计算…");

  let revision = 0;
  let timer: number | undefined;
  let raf = 0;
  let lastTs: number | null = null;
  let lastChartTs = 0;
  let lastKey = "";

  function frameAt(res: AirdropResult, t: number): Frame {
    const frames = res.frames;
    if (t >= res.impact_time) return frames[frames.length - 1];
    const idx = Math.min(frames.length - 2, Math.max(0, Math.floor(t / res.dt)));
    const a = frames[idx];
    const b = frames[idx + 1];
    const span = b.t - a.t;
    const u = span > 0 ? Math.min(1, Math.max(0, (t - a.t) / span)) : 0;
    return {
      t,
      x: a.x + (b.x - a.x) * u,
      y: a.y + (b.y - a.y) * u,
      vx: a.vx + (b.vx - a.vx) * u,
      vy: a.vy + (b.vy - a.vy) * u,
      speed: a.speed + (b.speed - a.speed) * u,
    };
  }

  let cur = $derived(result ? frameAt(result, currentTime) : null);
  let reductionPct = $derived(
    result && result.vacuum_range > 0 ? (1 - result.impact_x / result.vacuum_range) * 100 : null,
  );

  async function run() {
    const rev = ++revision;
    const p = { h0: params.h0, vx0: params.vx0, k: params.k };
    lastParams = p;
    const t0 = performance.now();
    try {
      const res = await runModel("airdrop", { h0: p.h0, vx0: p.vx0, vy0: 0, k: p.k });
      if (rev !== revision) return;
      solveMs = performance.now() - t0;
      result = res;
      currentTime = 0;
      playing = true;
      errorMsg = null;
      statusText = `求解 ${solveMs.toFixed(1)} ms · ${res.frames.length} 帧`;
    } catch (err) {
      if (rev !== revision) return;
      errorMsg = err instanceof Error ? err.message : String(err);
      statusText = result ? "计算失败，保留上一次有效结果" : "计算失败";
    }
  }

  $effect(() => {
    const key = JSON.stringify([params.h0, params.vx0, params.k]);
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

  function resizeCanvas() {
    if (!ctx || !canvas || !stageWrap) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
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
    const c = ctx;
    c.fillStyle = T.paper;
    c.fillRect(0, 0, W, H);
    const pad = { l: 62, r: 22, t: 22, b: 44 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;
    if (!result) {
      c.fillStyle = T.muted;
      c.font = `13px ${T.fontSong}`;
      c.fillText("暂无有效结果", pad.l, pad.t + 24);
      return;
    }
    const res = result;
    const maxX = Math.max(res.impact_x, res.vacuum_range, 1) * 1.06;
    const maxY = Math.max(lastParams.h0, 1) * 1.08;
    const sx = (x: number) => pad.l + (x / maxX) * pw;
    const sy = (y: number) => pad.t + (1 - y / maxY) * ph;

    c.lineWidth = 1;
    c.font = `11px ${T.fontLatin}, ${T.fontSong}`;
    c.fillStyle = T.muted;
    c.strokeStyle = T.grid;
    for (let i = 0; i <= 5; i++) {
      const xv = (maxX * i) / 5;
      c.beginPath();
      c.moveTo(sx(xv), pad.t);
      c.lineTo(sx(xv), pad.t + ph);
      c.stroke();
      c.textAlign = "center";
      c.fillText(i === 0 ? "0" : Math.round(xv).toLocaleString(), sx(xv), pad.t + ph + 18);
    }
    for (let i = 0; i <= 4; i++) {
      const yv = (maxY * i) / 4;
      c.beginPath();
      c.moveTo(pad.l, sy(yv));
      c.lineTo(pad.l + pw, sy(yv));
      c.stroke();
      c.textAlign = "right";
      c.fillText(Math.round(yv).toLocaleString(), pad.l - 8, sy(yv) + 4);
    }
    drawMath(c, "\\text{水平位移 }x\\,/\\,\\mathrm{m}", pad.l + pw / 2, H - 4, { size: 15, color: T.body, align: "center", baseline: "bottom" });
    c.save();
    c.translate(18, pad.t + ph / 2);
    c.rotate(-Math.PI / 2);
    drawMath(c, "\\text{高度 }y\\,/\\,\\mathrm{m}", 0, 0, { size: 15, color: T.body, align: "center", baseline: "middle" });
    c.restore();

    c.save();
    c.setLineDash([7, 5]);
    c.strokeStyle = T.muted;
    c.lineWidth = 1.7;
    c.globalAlpha = 0.8;
    c.beginPath();
    res.vacuum_path.forEach(([x, y], i) => {
      if (i === 0) c.moveTo(sx(x), sy(y));
      else c.lineTo(sx(x), sy(y));
    });
    c.stroke();
    c.restore();

    const stride = Math.max(1, Math.floor(res.frames.length / 1400));
    const drawPath = (upTo: number, color: string, width: number, alpha = 1) => {
      c.save();
      c.globalAlpha = alpha;
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      let started = false;
      for (let i = 0; i < res.frames.length; i += stride) {
        const f = res.frames[i];
        if (f.t > upTo) break;
        if (!started) {
          c.moveTo(sx(f.x), sy(f.y));
          started = true;
        } else c.lineTo(sx(f.x), sy(f.y));
      }
      if (started) {
        const head = frameAt(res, upTo);
        c.lineTo(sx(head.x), sy(head.y));
        c.stroke();
      }
      c.restore();
    };
    drawPath(res.impact_time, T.speed, 2.2, 0.22);
    drawPath(currentTime, T.speed, 2.6);

    const point = frameAt(res, currentTime);
    const px = sx(point.x);
    const py = sy(point.y);
    c.save();
    c.setLineDash([3, 4]);
    c.strokeStyle = T.speed;
    c.globalAlpha = 0.4;
    c.beginPath();
    c.moveTo(px, py);
    c.lineTo(px, sy(0));
    c.moveTo(px, py);
    c.lineTo(pad.l, py);
    c.stroke();
    c.restore();
    c.beginPath();
    c.arc(px, py, 8.5, 0, Math.PI * 2);
    c.fillStyle = T.external;
    c.globalAlpha = 0.25;
    c.fill();
    c.globalAlpha = 1;
    c.beginPath();
    c.arc(px, py, 5, 0, Math.PI * 2);
    c.fillStyle = T.external;
    c.fill();
    c.lineWidth = 1.4;
    c.strokeStyle = T.paper;
    c.stroke();
    // Real-time free-body diagram: gravity mg downward, quadratic drag opposite v.
    const g = 9.80665, k = lastParams.k, sp = Math.max(1e-9, point.speed);
    const dragRatio = (k * sp * sp) / g;                 // |F_d| / |mg| = k v^2 / g
    const gLen = 54, dLen = Math.min(110, gLen * dragRatio);
    const cDx = (-k * sp * point.vx / g) * gLen, cDy = (k * sp * point.vy / g) * gLen; // screen y is down
    // Velocity direction (thin dashed) helps read why drag points opposite to it.
    const vLen = 46 / Math.max(1, Math.hypot(point.vx, point.vy)) * Math.max(1, Math.hypot(point.vx, point.vy));
    arrow(c, px, py, px + point.vx / sp * vLen, py - point.vy / sp * vLen, T.speed, 1.8);
    drawMath(c, "v", px + point.vx / sp * vLen + 10, py - point.vy / sp * vLen - 4, { size: 15, color: T.speed });
    arrow(c, px, py, px, py + gLen, T.error, 2.3);
    drawMath(c, "mg", px + 9, py + gLen * .72, { size: 15, color: T.error });
    if (dLen > 2) {
      arrow(c, px, py, px + cDx, py + cDy, T.external, 2.6);
      const dl = Math.hypot(cDx, cDy) || 1;
      drawMath(c, "F_D", px + cDx + cDx / dl * 13, py + cDy + cDy / dl * 11, { size: 15, color: T.external });
    }
    // Force ledger in the upper-right corner (away from the trajectory).
    c.save(); c.textAlign = "right"; c.font = `12px ${T.fontSong}`; c.fillStyle = T.body;
    c.fillText(`受力分析:  mg = m g ↓,  F_D = −m k |v| v`, W - pad.r - 8, pad.t + 16);
    c.fillText(`|F_D| / (mg) = k v² / g = ${dragRatio.toFixed(4)}`, W - pad.r - 8, pad.t + 34);
    c.restore();
    c.save(); c.strokeStyle = T.external; c.lineWidth = 2.6; c.beginPath(); c.moveTo(W - pad.r - 88, pad.t + 52); c.lineTo(W - pad.r - 66, pad.t + 52); c.stroke(); c.restore();
    c.save(); c.fillStyle = T.external; c.textAlign = "right"; c.font = `11.5px ${T.fontSong}`; c.fillText("阻力", W - pad.r - 6, pad.t + 56); c.restore();
  }

  function drawCharts() {
    if (!result) return;
    const frames = result.frames;
    const ts = frames.map((f) => f.t);
    const ys = frames.map((f) => f.y);
    const vs = frames.map((f) => f.speed);
    drawLineChart(
      chartY,
      [{ x: ts, y: ys, color: T.speed, width: 1.8 }],
      { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "y\\,/\\,\\mathrm{m}", xMin: 0, xMax: result.impact_time, yMin: 0, yMax: lastParams.h0 * 1.06, markerX: currentTime, legend: false },
    );
    drawLineChart(
      chartV,
      [{ x: ts, y: vs, color: T.external, width: 1.8 }],
      { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "|v|\\,/\\,(\\mathrm{m\\,s^{-1}})", xMin: 0, xMax: result.impact_time, markerX: currentTime, legend: false },
    );
  }

  function loop(ts: number) {
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (playing && result) {
      currentTime = Math.min(result.impact_time, currentTime + dt * rate);
      if (currentTime >= result.impact_time) playing = false;
    }
    draw();
    if (ts - lastChartTs > 40) {
      drawCharts();
      lastChartTs = ts;
    }
    raf = requestAnimationFrame(loop);
  }

  onMount(() => {
    T = getTheme();
    ctx = canvas.getContext("2d", { alpha: false });
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(stageWrap);
    resizeCanvas();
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
    <div class="canvas-wrap" bind:this={stageWrap}>
      <canvas bind:this={canvas} aria-label="抛体轨迹动画"></canvas>
      {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
      <div class="legend-inline">
        <span><i></i>有阻力轨迹</span>
        <span><i class="dashed"></i>无阻力参考</span>
        <span><i class="dot"></i>当前物资</span>
      </div>
    </div>
    <div class="readout-row">
      <div class="readout"><span><MixedTex text="高度 $y$" /></span><b>{cur ? cur.y.toFixed(1) : "—"}</b><em>m</em></div>
      <div class="readout"><span><MixedTex text="水平位移 $x$" /></span><b>{cur ? cur.x.toFixed(1) : "—"}</b><em>m</em></div>
      <div class="readout"><span><MixedTex text="速率 $|v|$" /></span><b>{cur ? cur.speed.toFixed(1) : "—"}</b><em>m/s</em></div>
      <div class="readout"><span>落地时间</span><b>{result ? result.impact_time.toFixed(2) : "—"}</b><em>s</em></div>
      <div class="readout"><span>有阻力射程</span><b>{result ? result.impact_x.toFixed(1) : "—"}</b><em>m</em></div>
      <div class="readout"><span>无阻力射程</span><b>{result ? result.vacuum_range.toFixed(1) : "—"}</b><em>m</em></div>
      <div class="readout accent"><span>射程缩短</span><b>{reductionPct !== null ? reductionPct.toFixed(1) : "—"}</b><em>%</em></div>
    </div>
    <div class="view-actions">
      <button class="primary" type="button" onclick={() => (playing = !playing)}>{playing ? "暂停" : "播放"}</button>
      <button type="button" onclick={() => { currentTime = 0; playing = true; }}>重置</button>
      <SpeedControl value={rate} onchange={(r) => (rate = r)} />
      <label class="slider-row" style="flex:1 1 200px">
        <span>时间</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.001"
          value={result && result.impact_time > 0 ? currentTime / result.impact_time : 0}
          oninput={(e) => {
            if (!result) return;
            playing = false;
            currentTime = Number(e.currentTarget.value) * result.impact_time;
          }}
        />
        <output>{currentTime.toFixed(2)} s</output>
      </label>
      <span class="status">{statusText}</span>
    </div>
  </div>

  <div class="chart-row">
    <div class="chart-card">
      <div class="chart-title"><b>高度 — 时间</b><span>当前时刻游标与动画联动</span></div>
      <div class="chart-canvas"><canvas bind:this={chartY}></canvas></div>
    </div>
    <div class="chart-card">
      <div class="chart-title"><b>速率 — 时间</b><span>阻力使速率趋于终端速度</span></div>
      <div class="chart-canvas"><canvas bind:this={chartV}></canvas></div>
    </div>
  </div>
</div>

<style>
  .status {
    font-family: var(--font-latin);
    font-size: var(--font-size-meta);
    color: var(--color-muted);
  }
  .canvas-wrap {
    min-height: 300px;
  }
</style>
