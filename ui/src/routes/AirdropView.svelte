<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { SimulationManifest } from "../lib/content/manifest";
  import { runModel } from "../lib/models";
  import type { AirdropResult, Frame } from "../lib/platform/types";
  import { drawLineChart, niceIntegerAxis, revealSeries } from "../lib/viz/chart";
  import { drawMath } from "../lib/viz/mathText";
  import { arrow } from "../lib/viz/stage";
  import { getTheme, type VizTheme } from "../lib/viz/theme";
  import type { PlaybackState } from "../lib/playback";
  import { uiPixelRatio } from "../lib/viz/theme";

  let {
    params,
    playback,
  }: { manifest: SimulationManifest; params: Record<string, number>; playback: PlaybackState } = $props();

  let stageWrap: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let chartY: HTMLCanvasElement;
  let chartV: HTMLCanvasElement;
  let chartA: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D | null = null;
  let T: VizTheme;
  let lastParams = { h0: 800, vx0: 25, k: 0.004 };

  let result = $state<AirdropResult | null>(null);
  let errorMsg = $state<string | null>(null);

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

  let cur = $derived(result ? frameAt(result, playback.currentTime) : null);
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
      const solveMs = performance.now() - t0;
      result = res;
      playback.duration = res.impact_time;
      playback.currentTime = 0;
      playback.playing = true;
      errorMsg = null;
      playback.status = `求解 ${solveMs.toFixed(1)} ms | ${res.frames.length} 帧`;
    } catch (err) {
      if (rev !== revision) return;
      errorMsg = err instanceof Error ? err.message : String(err);
      playback.status = result ? "计算失败，保留上一次有效结果" : "计算失败";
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
      playback.playing = false;
      void run();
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
    const c = ctx;
    c.fillStyle = T.paper;
    c.fillRect(0, 0, W, H);
    const pad = { l: 74, r: 20, t: 20, b: 52 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;
    if (!result) {
      c.fillStyle = T.muted;
      c.font = `18px ${T.fontSong}`;
      c.fillText("暂无有效结果", pad.l, pad.t + 28);
      return;
    }
    const res = result;
    const xAxis = niceIntegerAxis(Math.max(res.impact_x, res.vacuum_range, 1), 5);
    const yAxis = niceIntegerAxis(Math.max(lastParams.h0, 1), 4);
    const maxX = xAxis.step * xAxis.count;
    const maxY = yAxis.step * yAxis.count;
    const sx = (x: number) => pad.l + (x / maxX) * pw;
    const sy = (y: number) => pad.t + (1 - y / maxY) * ph;

    c.lineWidth = 1;
    c.font = `18px ${T.fontLatin}, ${T.fontSong}`;
    c.fillStyle = T.muted;
    c.strokeStyle = T.grid;
    for (let i = 0; i <= xAxis.count; i++) {
      const xv = xAxis.step * i;
      c.beginPath();
      c.moveTo(sx(xv), pad.t);
      c.lineTo(sx(xv), pad.t + ph);
      c.stroke();
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(i === 0 ? "0" : xv.toLocaleString(), sx(xv), pad.t + ph + 20);
    }
    for (let i = 0; i <= yAxis.count; i++) {
      const yv = yAxis.step * i;
      c.beginPath();
      c.moveTo(pad.l, sy(yv));
      c.lineTo(pad.l + pw, sy(yv));
      c.stroke();
      c.textAlign = "right";
      c.textBaseline = "middle";
      c.fillText(yv.toLocaleString(), pad.l - 9, sy(yv) + 1);
    }
    drawMath(c, "\\text{水平位移 }x\\,/\\,\\text{m}", pad.l + pw / 2, H - 4, { size: 18, color: T.body, align: "center", baseline: "bottom" });
    c.save();
    c.translate(20, pad.t + ph / 2);
    c.rotate(-Math.PI / 2);
    drawMath(c, "\\text{高度 }y\\,/\\,\\text{m}", 0, 0, { size: 18, color: T.body, align: "center", baseline: "middle" });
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
    drawPath(playback.currentTime, T.speed, 2.6);

    const point = frameAt(res, playback.currentTime);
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

    const g = 9.80665, k = lastParams.k, sp = Math.max(1e-9, point.speed);
    const dragRatio = (k * sp * sp) / g;
    // The x and y axes use different pixel scales here, so the screen-space
    // tangent is (vx * pw / maxX, -vy * ph / maxY), not (vx, -vy).
    const vDirX = point.vx * (pw / maxX);
    const vDirY = -point.vy * (ph / maxY);
    const vDirLen = Math.hypot(vDirX, vDirY);
    const ux = vDirLen > 1e-9 ? vDirX / vDirLen : 1;
    const uy = vDirLen > 1e-9 ? vDirY / vDirLen : 0;
    let vLen = 84;
    if (ux > 1e-6) vLen = Math.min(vLen, (W - pad.r - px) / ux);
    if (uy > 1e-6) vLen = Math.min(vLen, (H - 8 - py) / uy);
    vLen = Math.max(30, vLen);
    const vTipX = px + ux * vLen, vTipY = py + uy * vLen;
    arrow(c, px, py, vTipX, vTipY, T.speed, 3.6);
    const vOnRight = vTipX > W - 70;
    drawMath(c, "\\vec v", vTipX + (vOnRight ? -10 : 10), vTipY - 4, {
      size: 18, color: T.speed, align: vOnRight ? "right" : "left",
    });

    // Force analysis moves with the material point.
    const gLen = Math.min(72, Math.max(28, H - 8 - py));
    arrow(c, px, py, px, py + gLen, T.error, 4.4);
    const gOnLeft = px - 156 > pad.l;
    drawMath(c, "\\vec{G}=m\\vec{g}", px + (gOnLeft ? -10 : 10), Math.min(H - 14, py + gLen + (gOnLeft ? -2 : 14)), {
      size: 18, color: T.error, align: gOnLeft ? "right" : "left", baseline: "middle",
    });
    if (dragRatio > 1e-6) {
      let dLen = 2 * Math.max(24, Math.min(48, 26 + 18 * Math.min(2, dragRatio)));
      if (ux > 1e-6) dLen = Math.min(dLen, (px - 24) / ux);
      if (uy > 1e-6) dLen = Math.min(dLen, (py - 8) / uy);
      dLen = Math.max(30, dLen);
      const dx = px - ux * dLen, dy = py - uy * dLen;
      arrow(c, px, py, dx, dy, T.external, 4.4);
      const dOnRight = dx >= px;
      drawMath(c, "\\vec{F}_D", dx + (dOnRight ? 8 : -8), dy + (dy < py ? -8 : 8), {
        size: 18, color: T.external, align: dOnRight ? "left" : "right", baseline: "middle",
      });
    } else {
      drawMath(c, "\\vec{F}_D=0", px - 10, py - 14, {
        size: 18, color: T.external, align: "right", baseline: "middle",
      });
    }
  }

  function drawCharts() {
    if (!result) return;
    const frames = result.frames;
    const ts = frames.map((f) => f.t);
    const ys = frames.map((f) => f.y);
    const vs = frames.map((f) => f.speed);
    const g = 9.80665, k = lastParams.k;
    const as = frames.map((f) => Math.hypot(-k * f.vx * f.speed, -g - k * f.vy * f.speed));
    let reached = 0;
    for (let i = 0; i < frames.length; i++) {
      if (frames[i].t <= playback.currentTime + 1e-9) reached = i + 1;
      else break;
    }
    const upto = Math.min(frames.length, Math.max(2, reached));
    const common = {
      xLabel: "t\\,/\\,\\text{s}",
      xMin: 0,
      xMax: result.impact_time,
      markerX: playback.currentTime,
      legend: false,
      integerTicks: true,
      pad: { l: 70, r: 12, t: 10, b: 54 },
    };
    drawLineChart(
      chartY,
      revealSeries([{ x: ts, y: ys, color: T.speed, width: 1.8 }], upto),
      { ...common, yLabel: "y\\,/\\,\\text{m}", yMin: 0, yMax: lastParams.h0 },
    );
    drawLineChart(
      chartV,
      revealSeries([{ x: ts, y: vs, color: T.external, width: 1.8 }], upto),
      { ...common, yLabel: "|v|\\,/\\,(\\text{m\\,s^{-1}})", yMin: 0 },
    );
    drawLineChart(
      chartA,
      revealSeries([{ x: ts, y: as, color: T.error, width: 1.8 }], upto),
      { ...common, yLabel: "|a|\\,/\\,(\\text{m\\,s^{-2}})", yMin: 0 },
    );
  }

  function loop(ts: number) {
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (playback.playing && result) {
      playback.currentTime = Math.min(result.impact_time, playback.currentTime + dt * playback.rate);
      if (playback.currentTime >= result.impact_time) playback.playing = false;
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
      <div class="airdrop-legend" aria-label="轨迹图例">
        <div class="legend-item"><i class="legend-line"></i><span>有阻力轨迹</span></div>
        <div class="legend-item"><i class="legend-line dashed"></i><span>无阻力参考</span></div>
        <div class="legend-item"><i class="legend-dot"></i><span>当前物资</span></div>
      </div>
      <div class="airdrop-stats" aria-label="落地统计">
        <div><span class="stat-label">落地时间:</span><span class="stat-value"><b>{result ? result.impact_time.toFixed(2) : "-"}</b><em>s</em></span></div>
        <div><span class="stat-label">有阻力射程:</span><span class="stat-value"><b>{result ? result.impact_x.toFixed(1) : "-"}</b><em>m</em></span></div>
        <div><span class="stat-label">无阻力射程:</span><span class="stat-value"><b>{result ? result.vacuum_range.toFixed(1) : "-"}</b><em>m</em></span></div>
        <div class="accent"><span class="stat-label">射程缩短:</span><span class="stat-value"><b>{reductionPct !== null ? reductionPct.toFixed(1) : "-"}</b><em>%</em></span></div>
      </div>
      {#if errorMsg}<div class="view-error" role="alert">{errorMsg}</div>{/if}
    </div>
  </div>

  <div class="chart-row three">
    <div class="chart-card">
      <div class="chart-title"><b>加速度 - 时间</b><span>合加速度随阻力变化</span></div>
      <div class="chart-canvas"><canvas bind:this={chartA}></canvas></div>
    </div>
    <div class="chart-card">
      <div class="chart-title"><b>速率 - 时间</b><span>阻力使速率趋终端</span></div>
      <div class="chart-canvas"><canvas bind:this={chartV}></canvas></div>
    </div>
    <div class="chart-card">
      <div class="chart-title"><b>高度 - 时间</b><span>当前时刻联动</span></div>
      <div class="chart-canvas"><canvas bind:this={chartY}></canvas></div>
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
  .airdrop-legend {
    position: absolute;
    top: 10px;
    right: 12px;
    z-index: 1;
    display: flex;
    flex-direction: column;
    gap: 0;
    padding: 0;
    background: transparent;
    text-shadow: 0 0 3px var(--color-surface);
    color: var(--color-body);
    font-family: var(--font-song);
    font-size: 18px;
    line-height: 20pt;
    pointer-events: none;
  }
  .legend-item {
    display: flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
  }
  .legend-line {
    display: inline-block;
    flex: 0 0 24px;
    width: 24px;
    height: 0;
    border-top: 3px solid var(--color-speed);
  }
  .legend-line.dashed {
    border-top-style: dashed;
    border-color: var(--color-muted);
  }
  .legend-dot {
    display: inline-block;
    flex: 0 0 auto;
    width: 10px;
    height: 10px;
    margin: 0 7px;
    border-radius: 50%;
    background: var(--color-external);
  }
  .airdrop-stats {
    position: absolute;
    left: 82px;
    bottom: 60px;
    z-index: 1;
    display: grid;
    grid-template-columns: max-content max-content;
    column-gap: 1ch;
    row-gap: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--color-body);
    font-family: var(--font-song);
    font-size: 18px;
    line-height: 20pt;
    text-shadow: 0 0 3px var(--color-surface), 0 0 6px var(--color-surface);
    white-space: nowrap;
    pointer-events: none;
  }
  .airdrop-stats > div {
    display: contents;
  }
  .stat-label {
    text-align: left;
    white-space: nowrap;
  }
  .stat-value {
    text-align: right;
    justify-self: end;
    white-space: nowrap;
  }
  .airdrop-stats b {
    font-family: var(--font-latin);
    font-size: 18px;
    font-weight: 600;
    color: var(--color-ink);
  }
  .airdrop-stats em {
    margin-left: 0.28em;
    font-style: normal;
    font-family: var(--font-latin);
    font-size: 18px;
    color: var(--color-body);
  }
  .airdrop-stats .accent .stat-value b {
    color: var(--color-accent-text);
  }
</style>
