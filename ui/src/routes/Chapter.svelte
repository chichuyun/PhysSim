<script lang="ts">
  import rawCatalog from "@content/catalog.json";
  import { manifestByTitle } from "../lib/content/registry";
  import MixedTex from "../components/MixedTex.svelte";
  import ArrowIcon from "../components/ArrowIcon.svelte";

  interface CatalogTopic {
    id: string;
    title: string;
    engine: string;
    level: string;
    knowledge_points: string;
    teaching_order: number;
    teaching_role: string;
    teaching_anchor: string;
    lecture_ref: string;
  }

  interface CatalogChapter {
    id: number;
    name: string;
    track: string;
    total: number;
    flagship: number;
    standard: number;
    knowledge_points: string;
    learning_summary: string;
    topics: CatalogTopic[];
  }

  interface Catalog {
    total: number;
    chapters: CatalogChapter[];
  }

  let { chapterId, onBack, onOpenTopic }: { chapterId: number; onBack: () => void; onOpenTopic: (id: string) => void } = $props();

  const catalog = rawCatalog as Catalog;
  const chapter = $derived(catalog.chapters.find((c) => c.id === chapterId));
  const done = $derived(chapter ? chapter.topics.filter((t) => manifestByTitle(t.title)).length : 0);
</script>

{#if !chapter}
  <div class="missing">
    <h2>未找到章节</h2>
    <p>章节编号 <code>{chapterId}</code> 不存在。</p>
    <button type="button" onclick={onBack}>返回全部章节</button>
  </div>
{:else}
  <div class="page">
    <div class="head">
      <button class="back" type="button" onclick={onBack}>全部章节</button>
      <div class="head-main">
        <div class="chapter-line">
          <span class="index">第 {chapter.id} 章</span>
          <span class="tag {chapter.track === 'main' ? 'main' : 'parallel'}">
            {chapter.track === "main" ? "主线" : "并行机动"}
          </span>
          <span class="tag">{chapter.total} 个</span>
          <span class="tag">已接入 {done}/{chapter.total}</span>
        </div>
        <h2>{chapter.name}</h2>
        <p class="kp-intro"><MixedTex text={chapter.learning_summary || chapter.knowledge_points} tight /></p>
      </div>
    </div>

    <ul class="topics" aria-label="本章模拟实验">
      {#each chapter.topics as topic, idx (topic.title)}
        {@const hit = manifestByTitle(topic.title)}
        <li class="topic-item">
          <button
            class="topic-card"
            class:pending={!hit}
            type="button"
            disabled={!hit}
            aria-label={hit ? `进入 ${topic.title}` : `${topic.title} 待接入`}
            onclick={() => hit && onOpenTopic(hit.id)}
          >
            <span class="topic-top">
              <span class="num">{String(idx + 1).padStart(2, "0")}</span>
              <span class="tag role" class:comprehensive={topic.teaching_role === "综合型"}>{topic.teaching_role}</span>
              <span class="tag engine">{topic.engine}</span>
              {#if !hit}<span class="tag pending-tag">待接入</span>{/if}
            </span>
            <span class="topic-title"><MixedTex text={topic.title} /></span>
            <span class="topic-kp"><MixedTex text={topic.knowledge_points} /></span>
            <span class="topic-foot">
              <span class="topic-teach">
                {#if topic.teaching_role === "基础型"}
                  对应知识点 | {topic.lecture_ref}
                {:else}
                  建议安排：学完「{topic.teaching_anchor}」后 | {topic.lecture_ref}
                {/if}
              </span>
              {#if hit}<span class="go" aria-hidden="true"><ArrowIcon size={20} /></span>{/if}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  </div>
{/if}

<style>
  .page {
    height: 100%;
    overflow-y: auto;
    padding: 26px var(--page-margin) 40px;
  }

  .head {
    display: flex;
    align-items: flex-start;
    gap: 22px;
    margin-bottom: 24px;
  }

  .back {
    flex: 0 0 auto;
    border: var(--stroke-width) solid var(--color-border);
    background: var(--color-surface);
    border-radius: var(--radius-sm);
    padding: 8px 16px;
    font-size: 15px;
    cursor: pointer;
    color: var(--color-body);
    white-space: nowrap;
  }

  .back:hover {
    background: var(--color-surface-soft);
  }

  .head-main {
    min-width: 0;
    flex: 1 1 auto;
  }

  .chapter-line {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 6px;
  }

  .index {
    color: var(--color-accent-text);
    font-family: var(--font-latin);
    font-size: 15px;
  }

  h2 {
    font-size: 36px;
    line-height: 1.25;
    font-weight: var(--font-weight-h1);
    margin-bottom: 8px;
  }

  .kp-intro {
    margin: 0;
    font-size: 16px;
    line-height: 1.65;
    color: var(--color-body);
    max-width: 1100px;
  }

  .topics {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
    gap: 14px;
    align-content: start;
  }

  .topic-item {
    display: flex;
    min-width: 0;
  }

  /* Chapter tiles deliberately differ from the two-column homepage cards:
     a compact experiment tile with a left accent, number pill and whole-card
     hit area. No separate "打开仿真" button. */
  .topic-card {
    position: relative;
    appearance: none;
    width: 100%;
    text-align: left;
    font: inherit;
    color: inherit;
    cursor: pointer;
    background: var(--color-surface);
    border: var(--stroke-width) solid var(--color-border-soft);
    border-radius: var(--radius-md);
    padding: 15px 18px 13px 21px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 196px;
    min-width: 0;
    overflow: hidden;
    transition: border-color var(--motion-fast) var(--motion-ease-out), box-shadow var(--motion-fast) var(--motion-ease-out), transform var(--motion-fast) var(--motion-ease-out);
  }

  .topic-card::before {
    content: "";
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 4px;
    background: var(--color-border);
  }

  .topic-card:not(.pending)::before {
    background: var(--color-speed);
  }

  .topic-card:not(.pending):hover {
    border-color: var(--color-speed);
    box-shadow: var(--shadow-overlay);
    transform: translateY(-1px);
  }

  .topic-card:focus-visible {
    outline: 2px solid var(--color-speed);
    outline-offset: 2px;
  }

  .topic-card.pending {
    background: var(--color-surface-soft);
    cursor: not-allowed;
  }

  .topic-top {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  .num {
    flex: 0 0 auto;
    font-family: var(--font-latin);
    font-size: 14px;
    color: var(--color-deep);
    background: var(--color-surface-soft);
    border: var(--stroke-width) solid var(--color-border-soft);
    border-radius: 999px;
    padding: 2px 9px;
    min-width: 44px;
    text-align: center;
  }

  .topic-title {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-family: var(--font-title);
    font-size: 20px;
    line-height: 1.35;
    font-weight: 600;
    color: var(--color-ink);
    min-height: 54px;
  }

  .topic-kp {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-size: 13.5px;
    line-height: 1.5;
    color: var(--color-muted);
    min-height: 40px;
  }

  .topic-foot {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 10px;
    margin-top: auto;
    padding-top: 2px;
  }

  .topic-teach {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    flex: 1 1 auto;
    min-width: 0;
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--color-muted);
  }

  .go {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
    color: var(--color-muted);
    transition: color var(--motion-fast) var(--motion-ease-out), transform var(--motion-fast) var(--motion-ease-out);
  }

  .topic-card:hover .go {
    color: var(--color-speed);
    transform: translate(2px, -2px);
  }

  .tag {
    font-size: 13px;
    padding: 2px 9px;
    border-radius: var(--radius-sm);
    background: var(--color-surface-soft);
    color: var(--color-muted);
    white-space: nowrap;
  }

  .tag.main {
    color: var(--color-deep);
  }

  .tag.flagship {
    color: var(--color-accent-text);
  }

  .tag.level {
    color: var(--color-deep);
  }

  .tag.engine {
    background: var(--color-surface);
    border: var(--stroke-width) solid var(--color-border-soft);
  }

  .tag.role {
    color: var(--color-deep);
    border: var(--stroke-width) solid var(--color-border-soft);
  }

  .tag.role.comprehensive {
    color: var(--color-accent-text);
    background: var(--color-surface-soft);
  }

  .tag.pending-tag {
    color: var(--color-muted);
  }

  .missing {
    margin: 40px var(--page-margin);
    background: var(--color-surface);
    border: var(--stroke-width) solid var(--color-border-soft);
    border-radius: var(--radius-md);
    padding: var(--space-4);
  }

  .missing button {
    margin-top: var(--space-2);
    padding: 6px 14px;
    border: var(--stroke-width) solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    cursor: pointer;
  }
</style>
