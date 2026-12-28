<script lang="ts">
  import { normalizeMixedText, splitInlineMath } from "../lib/viz/inlineMath";
  import Tex from "./Tex.svelte";

  let { text, refresh = 0 }: { text: string; refresh?: unknown } = $props();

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

  const parts = $derived(splitInlineMath(normalizeMixedText(text ?? "")));
</script>

<span class="mixed-tex" bind:this={host}>{#each parts as part}{#if part.math}<Tex tex={part.value} {size} {weight} {refresh} />{:else}{part.value}{/if}{/each}</span>

<style>
  .mixed-tex {
    display: inline;
  }
</style>
