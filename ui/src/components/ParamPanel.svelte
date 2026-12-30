<script lang="ts">
  import type { SimulationManifest } from "../lib/content/manifest";
  import MixedTex from "./MixedTex.svelte";

  let {
    manifest,
    values,
    oninput,
    onpreset,
    embedded = false,
    modes = [],
    mode = "",
    onmode = undefined,
    modes2 = [],
    mode2 = "",
    onmode2 = undefined,
    visibleKeys = undefined,
  }: {
    manifest: SimulationManifest;
    values: Record<string, number>;
    oninput: (key: string, value: number) => void;
    onpreset: (params: Record<string, number>) => void;
    embedded?: boolean;
    modes?: { id: string; label: string }[];
    mode?: string;
    onmode?: (id: string) => void;
    modes2?: { id: string; label: string }[];
    mode2?: string;
    onmode2?: (id: string) => void;
    visibleKeys?: string[];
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
  let shownParams = $derived(
    visibleKeys
      ? manifest.params.filter((p) => visibleKeys.includes(p.key))
      : manifest.params,
  );
</script>

<section class="params" class:embedded aria-label="参数控制" onmouseleave={() => (presetTip = null)}>
  {#if modes.length > 0}
    <div class="preset-row mode-row" role="group" aria-label="视图切换">
      {#each modes as m (m.id)}
        <button
          type="button"
          class:active={mode === m.id}
          onclick={() => onmode?.(m.id)}
        >
          <MixedTex text={m.label} refresh={mode === m.id} />
        </button>
      {/each}
    </div>
  {/if}
  {#if modes2.length > 0}
    <div class="preset-row mode-row" role="group" aria-label="构型切换">
      {#each modes2 as m (m.id)}
        <button
          type="button"
          class:active={mode2 === m.id}
          onclick={() => onmode2?.(m.id)}
        >
          <MixedTex text={m.label} refresh={mode2 === m.id} />
        </button>
      {/each}
    </div>
  {/if}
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
    {#each shownParams as p (p.key)}
      <label class="slider" class:no-wrap={manifest.id === "mercury-precession"}>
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
    padding: 8px var(--space-2);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .params.embedded {
    border: 0;
    border-radius: 0;
    padding: 2px 0 0;
    background: transparent;
  }

  .preset-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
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
    padding: 3px 9px;
    font-size: var(--font-size-meta);
    font-weight: 500;
    line-height: 1.4;
    display: inline-flex;
    align-items: center;
    cursor: pointer;
    color: var(--color-body);
  }

  .preset-row button:hover {
    background: var(--color-surface-soft);
    border-color: var(--color-speed);
  }

  .mode-row button.active {
    color: var(--color-deep);
    border-color: var(--color-speed);
    background: var(--color-surface-soft);
  }

  .sliders {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .slider {
    display: grid;
    grid-template-columns: minmax(0, 1.25fr) minmax(90px, 1.15fr) 58px;
    grid-template-areas: "label input out";
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .slider-label {
    grid-area: label;
    font-size: 13px;
    color: var(--color-body);
    display: flex;
    gap: 1px 3px;
    align-items: baseline;
    flex-wrap: nowrap;
    white-space: nowrap;
    overflow: hidden;
    line-height: 1.25;
    min-width: 0;
  }
  .slider.no-wrap .slider-label {
    flex-wrap: nowrap;
    white-space: nowrap;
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
