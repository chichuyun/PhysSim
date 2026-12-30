<script lang="ts">
  import { normalizeMixedText, splitInlineMath, tightenInlineMathParts } from "../lib/viz/inlineMath";
  import Tex from "./Tex.svelte";

  let { text, refresh = 0, wrapRaw = true, mathScale = 1, tight = false }: { text: string; refresh?: unknown; wrapRaw?: boolean; mathScale?: number; tight?: boolean } = $props();

  let host: HTMLSpanElement | undefined = $state();
  let size = $state(12);
  let weight = $state("400");

  $effect(() => {
    void text;
    void refresh;
    if (!host) return;
    const cs = getComputedStyle(host);
    const px = parseFloat(cs.fontSize);
    if (Number.isFinite(px) && px > 0) size = px;
    weight = cs.fontWeight || "400";
  });

  const parts = $derived.by(() => {
    const pieces = splitInlineMath(normalizeMixedText(text ?? "", wrapRaw));
    return tight ? tightenInlineMathParts(pieces) : pieces;
  });
</script>

<span class="mixed-tex" class:tight bind:this={host}>{#each parts as part}{#if part.math}<Tex tex={part.value} size={size * mathScale} {weight} {refresh} />{:else}{part.value}{/if}{/each}</span>

<style>
  .mixed-tex {
    display: inline;
  }
  /* Paragraph prose: cancel the canvas ink-safety padding visually so inline
     formulas sit tight against Chinese text without clipping glyph overhang. */
  .mixed-tex.tight :global(.tex-inline) {
    margin-left: -0.06em;
    margin-right: -0.24em;
  }
</style>
