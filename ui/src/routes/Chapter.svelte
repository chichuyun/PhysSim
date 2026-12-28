<script lang="ts">
  import rawCatalog from "@content/catalog.json";
  import { manifestByTitle } from "../lib/content/registry";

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
      <button class="back" type="button" onclick={onBack}>← 全部章节</button>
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
        <p class="kp-intro">{chapter.knowledge_points}</p>
      </div>
    </div>

    <ul class="topics" aria-label="本章模拟实验">
      {#each chapter.topics as topic, idx (topic.title)}
        {@const hit = manifestByTitle(topic.title)}
        <li class="topic" class:pending={!hit}>
          <div class="num">{String(idx + 1).padStart(2, "0")}</div>
          <div class="topic-main">
            <div class="topic-title-row">
              <h3>{topic.title}</h3>
              <span class="tag role" class:comprehensive={topic.teaching_role === "综合型"}>{topic.teaching_role}</span>
              {#if hit}
                <span class="tag engine">{topic.engine}</span>
              {:else}
                <span class="tag pending-tag">待接入</span>
              {/if}
            </div>
            <p class="topic-kp">{topic.knowledge_points}</p>
            <p class="topic-teach">
              {#if topic.teaching_role === "基础型"}
                对应知识点 · {topic.lecture_ref}
              {:else}
                建议安排：学完「{topic.teaching_anchor}」后 · {topic.lecture_ref}
              {/if}
            </p>
          </div>
          <button
            class="open"
            type="button"
            disabled={!hit}
            onclick={() => hit && onOpenTopic(hit.id)}
          >
            {hit ? "打开仿真" : "待接入"}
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
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .topic {
    display: flex;
    align-items: center;
    gap: 20px;
    background: var(--color-surface);
    border: var(--stroke-width) solid var(--color-border-soft);
    border-radius: var(--radius-md);
    padding: 18px 22px;
    transition: border-color var(--motion-fast) var(--motion-ease-out), box-shadow var(--motion-fast) var(--motion-ease-out);
  }

  .topic:not(.pending):hover {
    border-color: var(--color-speed);
    box-shadow: var(--shadow-overlay);
  }

  .topic.pending {
    background: var(--color-surface-soft);
  }

  .num {
    flex: 0 0 auto;
    font-family: var(--font-latin);
    font-size: 17px;
    color: var(--color-muted);
    min-width: 30px;
  }

  .topic-main {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .topic-title-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  h3 {
    font-size: 21px;
    line-height: 1.35;
    font-weight: var(--font-weight-h2);
    color: var(--color-ink);
  }

  .topic-kp {
    margin: 0;
    font-size: 14.5px;
    line-height: 1.55;
    color: var(--color-muted);
  }

  .topic-teach {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: var(--color-muted);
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

  .open {
    flex: 0 0 auto;
    min-width: 104px;
    border: var(--stroke-width) solid var(--color-speed);
    background: transparent;
    color: var(--color-deep);
    border-radius: var(--radius-sm);
    padding: 8px 18px;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
  }

  .open:hover:not(:disabled) {
    background: var(--color-surface-soft);
  }

  .open:disabled {
    border-color: var(--color-border);
    color: var(--color-muted);
    cursor: not-allowed;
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
