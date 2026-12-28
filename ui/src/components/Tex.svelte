<script lang="ts">
  import { onMount } from "svelte";
  import { texToPlain } from "../lib/viz/inlineMath";
  import { drawMath, mathTextWidth } from "../lib/viz/mathText";

  let {
    tex,
    size = 12,
    weight = undefined,
    color = "",
    refresh = 0,
  }: {
    tex: string;
    size?: number;
    weight?: string;
    color?: string;
    /** Pass any reactive value to repaint when the inherited CSS colour changes. */
    refresh?: unknown;
  } = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
  let fontsReady = $state(false);

  onMount(() => {
    let alive = true;
    void document.fonts?.ready.then(() => {
      if (alive) fontsReady = true;
    });
    return () => {
      alive = false;
    };
  });

  $effect(() => {
    // Deliberate dependencies: every prop plus fontsReady repaints the canvas.
    void refresh;
    void fontsReady;
    const c = canvas;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let width = mathTextWidth(ctx, tex, size);
    if (!Number.isFinite(width) || width < 0.5) width = 0.5;
    const w = Math.ceil(width);
    const h = Math.ceil(size * 1.72);
    const baseline = Math.round(size * 1.24);
    c.width = Math.max(1, Math.ceil(w * dpr));
    c.height = Math.ceil(h * dpr);
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    c.style.verticalAlign = `-${h - baseline}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    let fill = color;
    if (!fill) fill = getComputedStyle(c).color || "#000";
    if (fill.startsWith("var(")) {
      fill = getComputedStyle(c).getPropertyValue(fill.slice(4, -1)).trim() || "#000";
    }
    drawMath(ctx, tex, 0, baseline, { size, color: fill, weight, baseline: "alphabetic", align: "left" });
  });
</script>

<canvas bind:this={canvas} class="tex-inline" role="img" aria-label={texToPlain(tex)}></canvas>

<style>
  .tex-inline {
    display: inline-block;
    vertical-align: baseline;
    margin: 0;
    padding: 0;
  }
</style>
