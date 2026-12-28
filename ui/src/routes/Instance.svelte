<script lang="ts">
  import InfoCard from "../components/InfoCard.svelte";
  import ModelStage from "../components/ModelStage.svelte";
  import ParamPanel from "../components/ParamPanel.svelte";
  import { manifestById } from "../lib/content/registry";
  import { getAdapter } from "../lib/viz/adapters";
  import AirdropView from "./AirdropView.svelte";
  import BrownianView from "./BrownianView.svelte";
  import PhaseShiftView from "./PhaseShiftView.svelte";
  import SolitonView from "./SolitonView.svelte";
  import TunnelingView from "./TunnelingView.svelte";

  let { manifestId }: { manifestId: string } = $props();
  const manifest = manifestById(manifestId);
  let params = $state<Record<string, number>>(
    manifest ? Object.fromEntries(manifest.params.map((p) => [p.key, p.default])) : {},
  );

  function setParam(key: string, value: number) {
    params = { ...params, [key]: value };
  }

  function applyPreset(values: Record<string, number>) {
    params = { ...params, ...values };
  }

  // Parameters moved away from their defaults drive the formula highlight.
  let activeParams = $derived(
    manifest ? manifest.params.filter((p) => params[p.key] !== p.default).map((p) => p.key) : [],
  );
</script>

{#if !manifest}
  <div class="missing">
    <h2>未找到实例</h2>
    <p>清单 <code>{manifestId}</code> 尚未接入或未通过 schema 校验。</p>
    <button type="button" onclick={() => (window.location.hash = "#/")}>返回全部章节</button>
  </div>
{:else}
  <div class="instance">
    <div class="inst-head">
      <button class="back" type="button" onclick={() => (window.location.hash = `#/chapter/${manifest.chapter_id}`)}>← 返回第 {manifest.chapter_id} 章</button>
      <div class="crumb">
        <span class="chapter">第 {manifest.chapter_id} 章 · {manifest.chapter}</span>
        <span class="sep">/</span>
        <span class="title">{manifest.title}</span>
      </div>
      <span class="manifest-id">manifest {manifest.id} · v{manifest.schema_version}</span>
    </div>

    <div class="inst-body">
      <div class="left">
        {#if getAdapter(manifest.id)}
          <ModelStage {manifest} {params} />
        {:else if manifest.id === "airdrop-drag"}
          <AirdropView {manifest} {params} />
        {:else if manifest.id === "brownian-diffusion"}
          <BrownianView {params} />
        {:else if manifest.id === "barrier-tunneling"}
          <TunnelingView {params} />
        {:else if manifest.id === "phase-shift-interferometry"}
          <PhaseShiftView {params} />
        {:else if manifest.id === "fiber-soliton"}
          <SolitonView {params} />
        {:else}
          <div class="unimpl">该题目清单已通过校验，但视图尚未接入。</div>
        {/if}
        <ParamPanel {manifest} values={params} oninput={setParam} onpreset={applyPreset} />
      </div>
      <div class="right">
        <InfoCard {manifest} {activeParams} />
      </div>
    </div>
  </div>
{/if}

<style>
  .instance {
    height: 100%;
    display: flex;
    flex-direction: column;
    padding: var(--space-2) var(--page-margin) var(--space-3);
    gap: var(--space-2);
    min-height: 0;
  }

  .inst-head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: 30px;
    flex: 0 0 auto;
  }

  .back {
    border: var(--stroke-width) solid var(--color-border);
    background: var(--color-surface);
    border-radius: var(--radius-sm);
    padding: 3px 10px;
    font-size: var(--font-size-caption);
    cursor: pointer;
    color: var(--color-body);
    white-space: nowrap;
  }

  .back:hover {
    background: var(--color-surface-soft);
  }

  .crumb {
    display: flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
  }

  .crumb .chapter {
    font-size: var(--font-size-caption);
    color: var(--color-accent-text);
    flex: 0 0 auto;
  }

  .crumb .sep {
    color: var(--color-muted);
  }

  .crumb .title {
    font-family: var(--font-title);
    font-size: 18px;
    font-weight: 600;
    color: var(--color-ink);
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .manifest-id {
    margin-left: auto;
    font-family: var(--font-mono);
    font-size: 12.5px;
    color: var(--color-body);
    white-space: nowrap;
  }

  .inst-body {
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) var(--card-width);
    gap: var(--stage-card-gap);
  }

  .left {
    min-width: 0;
    min-height: 0;
    overflow-y: hidden;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding-right: 2px;
  }

  .right {
    min-height: 0;
    height: 100%;
  }

  .missing,
  .unimpl {
    background: var(--color-surface);
    border: var(--stroke-width) solid var(--color-border-soft);
    border-radius: var(--radius-md);
    padding: var(--space-4);
    color: var(--color-body);
  }

  .missing h2 {
    margin-bottom: var(--space-1);
  }

  .missing button {
    margin-top: var(--space-2);
    padding: 4px 12px;
    border: var(--stroke-width) solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    cursor: pointer;
  }
</style>
