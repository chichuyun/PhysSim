<script lang="ts">
  import type { Snippet } from "svelte";
  import type { LegendSwatch, ReadoutSpec } from "../lib/viz/stage";
  import MixedTex from "./MixedTex.svelte";

  let {
    readouts,
    swatches = [],
    children,
    mathScale = 1.3,
  }: { readouts: ReadoutSpec[]; swatches?: LegendSwatch[]; children?: Snippet; mathScale?: number } = $props();

  const GREEK: Record<string, string> = {
    "\u03b1": "\\alpha", "\u03b2": "\\beta", "\u03b3": "\\gamma", "\u03b4": "\\delta", "\u03b5": "\\epsilon", "\u03b6": "\\zeta",
    "\u03b7": "\\eta", "\u03b8": "\\theta", "\u03b9": "\\iota", "\u03ba": "\\kappa", "\u03bb": "\\lambda", "\u03bc": "\\mu",
    "\u03bd": "\\nu", "\u03be": "\\xi", "\u03c0": "\\pi", "\u03c1": "\\rho", "\u03c3": "\\sigma", "\u03c4": "\\tau",
    "\u03c5": "\\upsilon", "\u03c6": "\\phi", "\u03c7": "\\chi", "\u03c8": "\\psi", "\u03c9": "\\omega",
    "\u0393": "\\Gamma", "\u0394": "\\Delta", "\u0398": "\\Theta", "\u039b": "\\Lambda", "\u039e": "\\Xi",
    "\u03a0": "\\Pi", "\u03a3": "\\Sigma", "\u03a6": "\\Phi", "\u03a8": "\\Psi", "\u03a9": "\\Omega",
  };
  const SYMBOL: Record<string, string> = {
    "\u00b1": "\\pm", "\u2213": "\\mp", "\u00d7": "\\times", "\u00f7": "\\div", "\u00b7": "\\cdot",
    "\u2248": "\\approx", "\u2264": "\\le", "\u2265": "\\ge", "\u2260": "\\neq", "\u221e": "\\infty",
    "\u221d": "\\propto", "\u2192": "\\to", "\u2190": "\\leftarrow", "\u2202": "\\partial", "\u2207": "\\nabla",
  };
  const SUP: Record<string, string> = { "\u2070": "0", "\u00b9": "1", "\u00b2": "2", "\u00b3": "3", "\u2074": "4", "\u2075": "5", "\u2076": "6", "\u2077": "7", "\u2078": "8", "\u2079": "9", "\u207a": "+", "\u207b": "-" };
  const SUB: Record<string, string> = { "\u2080": "0", "\u2081": "1", "\u2082": "2", "\u2083": "3", "\u2084": "4", "\u2085": "5", "\u2086": "6", "\u2087": "7", "\u2088": "8", "\u2089": "9" };

  /** Units stay upright prose; only Greek letters, degrees and super/subscripts
   *  are emitted as compact formula runs. */
  function unitMixed(unit: string): string {
    if (unit.includes("$")) return unit;
    let out = "";
    for (let i = 0; i < unit.length; i++) {
      const ch = unit[i];
      if (ch === "\u03bc" && /[A-Za-z]/.test(unit[i + 1] ?? "")) {
        out += "$\\mu$";
      } else if (ch === "\u00b0" && unit[i + 1] === "C") {
        out += "$^{\\circ}\\text{C}$"; i++;
      } else if (ch === "\u00b0") {
        out += "$^{\\circ}$";
      } else if (ch === "\u2103") {
        out += "$^{\\circ}\\text{C}$";
      } else if (ch in SUP) {
        let run = ch;
        while (unit[i + 1] in SUP) { i++; run += unit[i]; }
        out += `$^{${[...run].map((c) => SUP[c]).join("")}}$`;
      } else if (ch in SUB) {
        let run = ch;
        while (unit[i + 1] in SUB) { i++; run += unit[i]; }
        out += `$_{${[...run].map((c) => SUB[c]).join("")}}$`;
      } else if (ch in GREEK) {
        out += `$${GREEK[ch]}$`;
      } else if (ch in SYMBOL) {
        out += `$${SYMBOL[ch]}$`;
      } else {
        out += ch;
      }
    }
    return out;
  }
</script>

<section class="readout-legend" aria-label="读数与图例">
  {#if swatches.length}
    <div class="swatch-grid">
      {#each swatches as s (s.label)}
        <div class="swatch-item">
          <i class="swatch-line" class:dashed={s.dash} class:dot={s.dot} style={`--swatch-color: ${s.color}`}></i>
          <span><MixedTex text={s.label} {mathScale} /></span>
        </div>
      {/each}
    </div>
  {/if}
  <div class="legend-grid">
    {#each readouts as r (r.label)}
      <div class="readout-item" class:accent={r.accent}>
        <span class="readout-label"><MixedTex text={r.label} {mathScale} /></span>
        <span class="readout-value">
          <b><MixedTex text={r.value} /></b>
          {#if r.unit}<em><MixedTex text={unitMixed(r.unit)} wrapRaw={false} /></em>{/if}
        </span>
      </div>
    {/each}
  </div>
  {@render children?.()}
</section>

<style>
  .readout-legend {
    align-self: start;
    min-width: 0;
    box-sizing: border-box;
    padding: 8px 14px;
    border: var(--stroke-width) solid var(--color-border-soft);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-body);
  }

  .legend-grid {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    row-gap: 5px;
  }

  .swatch-grid {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    row-gap: 3px;
    margin-bottom: 5px;
  }

  .readout-item {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
  }

  .readout-label {
    color: var(--color-body);
    font-size: var(--font-size-caption);
    line-height: 1.3;
    white-space: nowrap;
  }

  .readout-value {
    display: inline-flex;
    align-items: baseline;
    gap: 0.32em;
    flex: 0 0 auto;
    white-space: nowrap;
  }

  .readout-value b {
    font-family: var(--font-latin);
    font-size: 18px;
    font-weight: 600;
    line-height: 1.2;
    color: var(--color-ink);
  }

  .readout-value em {
    font-style: normal;
    font-family: var(--font-latin);
    font-size: var(--font-size-meta);
    color: var(--color-body);
  }

  .readout-item.accent b {
    color: var(--color-accent-text);
  }

  .swatch-item {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    color: var(--color-body);
    font-size: var(--font-size-caption);
    line-height: 1.3;
    white-space: nowrap;
  }

  .swatch-line {
    display: inline-block;
    flex: 0 0 22px;
    width: 22px;
    height: 0;
    border-top: 3px solid var(--swatch-color);
  }

  .swatch-line.dashed {
    border-top-style: dashed;
  }

  .swatch-line.dot {
    flex: 0 0 auto;
    width: 10px;
    height: 10px;
    margin: 0 6px;
    border: 0;
    border-radius: 50%;
    background: var(--swatch-color);
  }
</style>
