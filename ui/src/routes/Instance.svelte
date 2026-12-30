<script lang="ts">
  import InfoCard from "../components/InfoCard.svelte";
  import ModelStage from "../components/ModelStage.svelte";
  import MixedTex from "../components/MixedTex.svelte";
  import rawCatalog from "@content/catalog.json";
  import { manifestById, manifestByTitle } from "../lib/content/registry";
  import { getAdapter } from "../lib/viz/adapters";
  import AirdropView from "./AirdropView.svelte";
  import BlackbodyView from "./BlackbodyView.svelte";
  import CentralForceView from "./CentralForceView.svelte";
  import PhotoelectricView from "./PhotoelectricView.svelte";
  import ComptonView from "./ComptonView.svelte";
  import BrownianView from "./BrownianView.svelte";
  import SolitonView from "./SolitonView.svelte";
  import TunnelingView from "./TunnelingView.svelte";
  import type { PlaybackState } from "../lib/playback";

  let { manifestId }: { manifestId: string } = $props();
  const manifest = manifestById(manifestId);
  // Global teaching order (chapters in catalog order, topics in each chapter's listed order).
  const orderedManifests = ((rawCatalog as any).chapters ?? []).flatMap((c: any) =>
    (c.topics ?? []).map((t: any) => manifestById(t.id) ?? manifestByTitle(t.title)).filter(Boolean),
  );
  const navIndex = $derived(orderedManifests.findIndex((m: any) => m.id === manifestId));
  const prevManifest = $derived(navIndex > 0 ? orderedManifests[navIndex - 1] : null);
  const nextManifest = $derived(navIndex >= 0 && navIndex < orderedManifests.length - 1 ? orderedManifests[navIndex + 1] : null);
  let params = $state<Record<string, number>>(
    manifest ? Object.fromEntries(manifest.params.map((p) => [p.key, p.default])) : {},
  );
  let playback = $state<PlaybackState>({
    playing: true,
    rate: manifest?.id === "airdrop-drag" ? 1 : 0.5,
    currentTime: 0,
    duration: 0,
    status: "正在计算...",
  });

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
    <p>该实验暂不可用。</p>
    <button type="button" onclick={() => (window.location.hash = "#/")}>返回全部章节</button>
  </div>
{:else}
  <div class="instance">
    <div class="inst-head">
      <button class="back" type="button" onclick={() => (window.location.hash = `#/chapter/${manifest.chapter_id}`)}>返回第 {manifest.chapter_id} 章</button>
      <div class="crumb">
        <span class="chapter">第 {manifest.chapter_id} 章 | {manifest.chapter}</span>
        <span class="sep">/</span>
        <span class="title"><MixedTex text={manifest.title} /></span>
      </div>
      <div class="nav-btns">
        <button class="nav-btn" type="button" disabled={!prevManifest}
          onclick={() => prevManifest && (window.location.hash = `#/topic/${prevManifest.id}`)}>← 上一个小节</button>
        <button class="nav-btn" type="button" disabled={!nextManifest}
          onclick={() => nextManifest && (window.location.hash = `#/topic/${nextManifest.id}`)}>下一个小节 →</button>
      </div>
    </div>

    <div class="inst-body">
      <div class="left">
        {#if manifest.id === "blackbody-planck"}
          <BlackbodyView {params} playback={playback} />
        {:else if manifest.id === "photoelectric-effect"}
          <PhotoelectricView {params} playback={playback} />
        {:else if manifest.id === "compton-scattering"}
          <ComptonView {params} playback={playback} />
        {:else if manifest.id === "central-force-orbit"}
          <CentralForceView {params} playback={playback} />
        {:else if getAdapter(manifest.id)}
          <ModelStage {manifest} {params} {playback} />
        {:else if manifest.id === "airdrop-drag"}
          <AirdropView {manifest} {params} playback={playback} />
        {:else if manifest.id === "brownian-diffusion"}
          <BrownianView {params} playback={playback} />
        {:else if manifest.id === "barrier-tunneling"}
          <TunnelingView {params} {playback} />
        {:else if manifest.id === "fiber-soliton"}
          <SolitonView {params} {playback} />
        {:else}
          <div class="unimpl">该实验暂不可用。</div>
        {/if}
      </div>
      <div class="right">
        <div class="right-card">
          <InfoCard {manifest} {activeParams} {params} oninput={setParam} onpreset={applyPreset} playback={playback} />
        </div>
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

  .nav-btns {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 0 0 auto;
  }

  .nav-btn {
    border: var(--stroke-width) solid var(--color-border);
    background: var(--color-surface);
    border-radius: var(--radius-sm);
    padding: 3px 9px;
    font-size: var(--font-size-caption);
    cursor: pointer;
    color: var(--color-body);
    white-space: nowrap;
  }

  .nav-btn:hover:not(:disabled) {
    background: var(--color-surface-soft);
  }

  .nav-btn:disabled {
    opacity: 0.38;
    cursor: default;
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
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding-right: 2px;
  }

  .right {
    min-height: 0;
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .right :global(.params) {
    flex: 0 0 auto;
  }

  .right-card {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .right-card :global(.card) {
    flex: 1 1 auto;
    min-height: 0;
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
