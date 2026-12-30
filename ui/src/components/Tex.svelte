<script lang="ts">
  import { onMount } from "svelte";
  import { texToPlain } from "../lib/viz/inlineMath";
  import { drawMath, mathTextWidth } from "../lib/viz/mathText";
  import { uiPixelRatio } from "../lib/viz/theme";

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
  let fontTick = $state(0);

  // Canvas text does not reflow when a web font finishes loading.  Listen for
  // every `loadingdone` (lazy unicode-range slices can arrive well after the
  // first document.fonts.ready) and explicitly request the faces used by the
  // formula renderer before measuring the canvas width.
  const FONT_SPECS = [
    '400 16px "KaTeX_Main"',
    'italic 400 16px "KaTeX_Math"',
    'italic 700 16px "KaTeX_Math"',
    '400 16px "KaTeX_Typewrite"',
    '400 16px "PhysSim Song"',
    '600 16px "PhysSim Song"',
    '400 16px "PhysSim Bookman"',
    '700 16px "PhysSim Bookman"',
    'italic 400 16px "PhysSim Bookman"',
    'italic 700 16px "PhysSim Bookman"',
    '400 16px "PhysSim Mono"',
  ];

  onMount(() => {
    let alive = true;
    const bump = () => { if (alive) fontTick += 1; };
    const fonts = document.fonts;
    const requestFaces = () => {
      if (!fonts) { bump(); return; }
      const sample = tex || "公式 r(t) 0123456789";
      Promise.all(FONT_SPECS.map((spec) => fonts.load(spec, sample).catch(() => [])))
        .then(() => fonts.ready)
        .then(bump)
        .catch(bump);
    };
    const onDone = () => bump();
    fonts?.addEventListener?.("loadingdone", onDone);
    window.addEventListener("resize", bump);
    requestFaces();
    // Safety retry for slices that are only requested after the first DOM paint.
    const retry = window.setTimeout(requestFaces, 180);
    return () => {
      alive = false;
      window.clearTimeout(retry);
      fonts?.removeEventListener?.("loadingdone", onDone);
      window.removeEventListener("resize", bump);
    };
  });

  $effect(() => {
    // Deliberate dependencies: every prop plus fontsReady repaints the canvas.
    void refresh;
    void fontTick;
    const c = canvas;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = uiPixelRatio(2);
    let width = mathTextWidth(ctx, tex, size);
    if (!Number.isFinite(width) || width < 0.5) width = 0.5;
    // measureText returns the advance width, but italic glyphs (notably T and
    // superscripted variables) paint past their advance box.  A canvas clips
    // that overhang, which used to cut the right half of the final T in b/T.
    // Reserve a little ink room on both sides while keeping the same baseline.
    const padLeft = Math.ceil(size * 0.06);
    const padRight = Math.ceil(size * 0.24);
    const w = Math.ceil(width) + padLeft + padRight;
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
    drawMath(ctx, tex, padLeft, baseline, { size, color: fill, weight, baseline: "alphabetic", align: "left" });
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
