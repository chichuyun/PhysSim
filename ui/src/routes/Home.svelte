<script lang="ts">
  import rawCatalog from "@content/catalog.json";
  import { manifests } from "../lib/content/registry";
  import ArrowIcon from "../components/ArrowIcon.svelte";

  interface CatalogTopic {
    title: string;
    engine: string;
    level: string;
    knowledge_points: string;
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
    schema_version: string;
    total: number;
    chapters: CatalogChapter[];
  }

  let { onOpenChapter }: { onOpenChapter: (id: number) => void } = $props();

  const catalog = rawCatalog as Catalog;
  const integrated = manifests.length;
  const integratedByChapter = (id: number) => manifests.filter((m) => m.chapter_id === id).length;
</script>

<div class="page">
  <section class="overview">
    <div class="intro">
      <div class="eyebrow">课程物理仿真 | 共 {catalog.chapters.length} 章 | {catalog.total} 个</div>
      <h2>选择章节</h2>
      <p class="muted">
        每个章节包含一组同主题的互动实验。进入章节后点击实验卡片即可开始；已接入 {integrated} / {catalog.total} 个。
      </p>
    </div>
    <div class="stats">
      <div class="stat">
        <b>{catalog.chapters.length}</b>
        <span>章节</span>
      </div>
      <div class="stat">
        <b>{catalog.total}</b>
        <span>总数</span>
      </div>
      <div class="stat accent">
        <b>{integrated}</b>
        <span>已接入</span>
      </div>
    </div>
  </section>

  <section class="chapters" aria-label="章节列表">
    {#each catalog.chapters as chapter (chapter.id)}
      {@const done = integratedByChapter(chapter.id)}
      <button class="chapter-card" type="button" onclick={() => onOpenChapter(chapter.id)}>
        <div class="card-left">
          <span class="index">第 {chapter.id} 章</span>
          <h3>{chapter.name}</h3>
          <div class="tags">
            <span class="tag {chapter.track === 'main' ? 'main' : 'parallel'}">
              {chapter.track === "main" ? "主线" : "并行机动"}
            </span>
            <span class="tag strong">{chapter.total} 个</span>
            <span class="tag">已接入 {done}/{chapter.total}</span>
          </div>
          <div class="card-foot">
            <div class="progress" aria-hidden="true">
              <span style={`width:${chapter.total ? (done / chapter.total) * 100 : 0}%`}></span>
            </div>
            <span class="enter">进入章节</span>
          </div>
        </div>
        <div class="card-right">
          <span class="arrow" aria-hidden="true"><ArrowIcon size={24} /></span>
          <p class="kp">{chapter.learning_summary || chapter.knowledge_points}</p>
        </div>
      </button>
    {/each}
  </section>
</div>

<style>
  .page {
    height: 100%;
    overflow: hidden;
    padding: 20px var(--page-margin) 22px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .overview {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-5);
    margin-bottom: 0;
    flex: 0 0 auto;
  }

  .eyebrow {
    color: var(--color-accent-text);
    font-size: 15px;
    letter-spacing: 0.03em;
    margin-bottom: 5px;
  }

  h2 {
    font-size: 40px;
    line-height: 1.2;
    font-weight: var(--font-weight-h1);
    margin-bottom: 6px;
  }

  .intro p {
    margin: 0;
    font-size: 17px;
    line-height: 1.6;
    max-width: 780px;
  }

  .stats {
    display: flex;
    gap: 14px;
    flex: 0 0 auto;
  }

  .stat {
    min-width: 118px;
    padding: 12px 18px;
    border-radius: var(--radius-md);
    background: var(--color-surface);
    border: var(--stroke-width) solid var(--color-border-soft);
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .stat b {
    font-family: var(--font-latin);
    font-size: 34px;
    line-height: 1.1;
    color: var(--color-ink);
  }

  .stat span {
    font-size: 14px;
    color: var(--color-muted);
  }

  .stat.accent b {
    color: var(--color-accent-text);
  }

  .chapters {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: repeat(4, minmax(0, 1fr));
    gap: 10px 16px;
    flex: 1 1 auto;
    min-height: 0;
  }

  .chapter-card {
    appearance: none;
    text-align: left;
    font: inherit;
    color: inherit;
    cursor: pointer;
    background: var(--color-surface);
    border: var(--stroke-width) solid var(--color-border-soft);
    border-radius: var(--radius-md);
    padding: 13px 18px 11px;
    display: grid;
    grid-template-columns: minmax(0, 0.86fr) minmax(0, 1.08fr);
    gap: 14px;
    align-items: stretch;
    min-height: 0;
    overflow: hidden;
    transition: border-color var(--motion-fast) var(--motion-ease-out), box-shadow var(--motion-fast) var(--motion-ease-out), transform var(--motion-fast) var(--motion-ease-out);
  }

  .chapter-card:hover {
    border-color: var(--color-speed);
    box-shadow: var(--shadow-overlay);
    transform: translateY(-1px);
  }

  .card-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .index {
    color: var(--color-muted);
    font-family: var(--font-latin);
    font-size: 14px;
  }

  h3 {
    font-size: 24px;
    line-height: 1.25;
    font-weight: var(--font-weight-h2);
    color: var(--color-ink);
  }

  .arrow {
    line-height: 1.2;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--color-muted);
    transition: transform var(--motion-fast) var(--motion-ease-out), color var(--motion-fast) var(--motion-ease-out);
  }

  .chapter-card:hover .arrow {
    color: var(--color-speed);
    transform: translateX(3px);
  }

  .tags {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .tag {
    font-size: 13px;
    padding: 3px 9px;
    border-radius: var(--radius-sm);
    background: var(--color-surface-soft);
    color: var(--color-muted);
    white-space: nowrap;
  }

  .tag.main {
    color: var(--color-deep);
  }

  .tag.strong {
    color: var(--color-ink);
    background: var(--color-surface-soft);
  }

  .tag.flagship {
    color: var(--color-accent-text);
  }

  .kp {
    margin: 0;
    font-size: 14.5px;
    line-height: 1.6;
    color: var(--color-body);
    display: -webkit-box;
    -webkit-line-clamp: 4;
    line-clamp: 4;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .card-foot {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: auto;
    padding-top: 4px;
  }

  .progress {
    flex: 1 1 auto;
    height: 6px;
    border-radius: 3px;
    background: var(--color-surface-soft);
    overflow: hidden;
  }

  .progress span {
    display: block;
    height: 100%;
    background: var(--color-speed);
    border-radius: 3px;
  }

  .enter {
    flex: 0 0 auto;
    font-size: 14px;
    color: var(--color-deep);
    font-weight: 600;
  }

  .card-left {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .card-right {
    position: relative;
    min-width: 0;
    padding: 2px 26px 2px 16px;
    border-left: 1px solid var(--color-border-soft);
    display: flex;
    flex-direction: column;
    justify-content: center;
  }

  .card-right .arrow {
    position: absolute;
    right: 0;
    top: 0;
  }

  @media (max-height: 760px) {
    .intro p,
    .kp {
      display: none;
    }
    h2 {
      font-size: 32px;
    }
    .overview {
      gap: var(--space-3);
    }
  }
</style>
