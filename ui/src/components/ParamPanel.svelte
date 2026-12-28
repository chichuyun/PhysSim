<script lang="ts">
  import type { SimulationManifest } from "../lib/content/manifest";
  import MixedTex from "./MixedTex.svelte";

  let {
    manifest,
    values,
    oninput,
    onpreset,
  }: {
    manifest: SimulationManifest;
    values: Record<string, number>;
    oninput: (key: string, value: number) => void;
    onpreset: (params: Record<string, number>) => void;
  } = $props();

  function decimals(step: number | null | undefined): number {
    if (!step) return 2;
    const text = String(step);
    const dot = text.indexOf(".");
    return dot < 0 ? 0 : Math.min(5, text.length - dot - 1);
  }

  function format(step: number | null | undefined, value: number): string {
    return value.toFixed(decimals(step));
  }

  let presetTip = $state<string | null>(null);
</script>

<section class="params" aria-label="参数控制" onmouseleave={() => (presetTip = null)}>
  <div class="preset-row">
    <span class="label">预设</span>
    {#each manifest.presets as preset (preset.id)}
      <button
        type="button"
        onclick={() => onpreset(preset.params)}
        onmouseenter={() => (presetTip = preset.description ?? "")}
        onmouseleave={() => (presetTip = null)}
        onfocus={() => (presetTip = preset.description ?? "")}
        onblur={() => (presetTip = null)}
      >
        <MixedTex text={preset.label} />
      </button>
    {/each}
    {#if presetTip}
      <div class="preset-tooltip" role="tooltip"><MixedTex text={presetTip} /></div>
    {/if}
  </div>
  <div class="sliders">
    {#each manifest.params as p (p.key)}
      <label class="slider">
        <span class="slider-label"><MixedTex text={p.label} /><em><MixedTex text={p.unit ?? ""} /></em></span>
        <input
          type="range"
          min={p.min}
          max={p.max}
          step={p.step ?? (p.max - p.min) / 100}
          value={values[p.key]}
          oninput={(e) => oninput(p.key, Number(e.currentTarget.value))}
        />
        <output>{format(p.step, values[p.key] ?? p.default)}</output>
      </label>
    {/each}
  </div>
</section>

<style>
  .params {
    background: var(--color-surface);
    border: var(--stroke-width) solid var(--color-border-soft);
    border-radius: var(--radius-md);
    padding: var(--space-2) var(--space-3);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .preset-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    position: relative;
  }

  .preset-tooltip {
    position: absolute;
    left: 0;
    top: calc(100% + 4px);
    z-index: 20;
    max-width: min(620px, 90vw);
    padding: 6px 10px;
    border: var(--stroke-width) solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-body);
    box-shadow: var(--shadow-overlay);
    font-size: var(--font-size-caption);
    pointer-events: none;
  }

  .label {
    font-size: var(--font-size-meta);
    color: var(--color-body);
    margin-right: 2px;
  }

  .preset-row button {
    border: var(--stroke-width) solid var(--color-border);
    background: var(--color-surface);
    border-radius: var(--radius-sm);
    padding: 4px 10px;
    font-size: var(--font-size-caption);
    font-weight: 500;
    cursor: pointer;
    color: var(--color-body);
  }

  .preset-row button:hover {
    background: var(--color-surface-soft);
    border-color: var(--color-speed);
  }

  .sliders {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(215px, 1fr));
    gap: 6px var(--space-3);
  }

  .slider {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 92px;
    grid-template-areas:
      "label out"
      "input input";
    align-items: center;
    gap: 2px 6px;
  }

  .slider-label {
    grid-area: label;
    font-size: var(--font-size-caption);
    color: var(--color-body);
    display: flex;
    gap: 2px 4px;
    align-items: baseline;
    flex-wrap: wrap;
    white-space: normal;
    overflow: visible;
    line-height: 1.3;
    min-width: 0;
  }
  .slider-label :global(.math) { white-space: normal; }
  .slider-label em { white-space: nowrap; }

  .slider-label em {
    font-style: normal;
    font-size: var(--font-size-meta);
    color: var(--color-body);
    font-family: var(--font-latin);
  }

  input[type="range"] {
    grid-area: input;
    width: 100%;
    accent-color: var(--color-speed);
  }

  output {
    grid-area: out;
    text-align: right;
    font-family: var(--font-latin);
    font-size: var(--font-size-caption);
    color: var(--color-deep);
  }
</style>
