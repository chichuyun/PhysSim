<script lang="ts">
  import { formulaHtml } from "../lib/content/formulas";
  import type { SimulationManifest } from "../lib/content/manifest";
  import { COURSE_TERM, creditNames } from "../lib/content/term";
  import { texToPlain } from "../lib/viz/inlineMath";
  import MixedTex from "./MixedTex.svelte";

  let { manifest, activeParams = [] }: { manifest: SimulationManifest; activeParams?: string[] } = $props();

  const engineNames: Record<string, string> = {
    "ode-event": "ODE + 事件",
    "grid-field": "网格 / 场计算",
    spectral: "谱方法",
    "particle-mc": "粒子 / 蒙特卡洛",
    "matrix-linear": "矩阵与线性系统",
  };
  const kindNames: Record<string, string> = {
    paper_redraw: "论文重绘",
    software_recompute: "软件复算",
    overlay_residual: "叠图残差",
    sweep_or_validation: "参数扫描 / 验证",
  };

  let preview = $state<{ src: string; caption: string; source: string } | null>(null);
  let failed = $state<Record<string, boolean>>({});

  const formulas = $derived(
    manifest.info.formulas.map((f) => ({
      ...f,
      html: formulaHtml(manifest.id, f.id),
      bound: Object.entries(manifest.linkage.param_formulas ?? {})
        .filter(([, ids]) => ids.includes(f.id))
        .map(([key]) => key),
    })),
  );

  // Pre-rendered formula HTML is static; parameter changes only toggle the
  // highlight class on anchors and cards (0.15 s CSS transition).
  let formulaBoxes: HTMLDivElement[] = [];
  $effect(() => {
    const active = new Set(activeParams);
    for (const box of formulaBoxes) {
      if (!box) continue;
      box.querySelectorAll<HTMLElement>(".psym").forEach((el) => {
        el.classList.toggle("sym-active", active.has(el.dataset.sym ?? ""));
      });
    }
  });

  function formulaActive(bound: string[]): boolean {
    return bound.some((key) => activeParams.includes(key));
  }

  const figSrc = (id: string) => `./figures/${manifest.id}/${id}.svg`;
  const creditLine = $derived(`${COURSE_TERM}：${creditNames(manifest.info.credits)}`);

  function onKey(event: KeyboardEvent) {
    if (event.key === "Escape") preview = null;
  }
</script>

<svelte:window onkeydown={onKey} />

<aside class="card" aria-label="实例信息卡">
  <header class="card-head">
    <div class="chapter-line">
      <span class="badge chapter">第 {manifest.chapter_id} 章 · {manifest.chapter}</span>
      <span class="badge">{manifest.level === "flagship" ? "旗舰" : "标准"}</span>
      <span class="badge">{manifest.track === "main" ? "主线" : "并行机动"}</span>
      <span class="badge">{engineNames[manifest.engine] ?? manifest.engine}</span>
    </div>
    <h2>{manifest.title}</h2>
    <div class="chips">
      {#each manifest.knowledge_points as kp (kp)}
        <span class="chip">{kp}</span>
      {/each}
    </div>
  </header>

  <section class="block">
    <h3><span>01</span>导读与知识点</h3>
    <p class="lead"><MixedTex text={manifest.info.summary} /></p>
    <div class="callout predict">
      <b>先预测</b>
      <p><MixedTex text={manifest.info.predict} /></p>
    </div>
    <div class="callout pitfall">
      <b>易错点</b>
      <p><MixedTex text={manifest.info.pitfall} /></p>
    </div>
  </section>

  <section class="block">
    <h3><span>02</span>关键公式</h3>
    {#each formulas as f, i (f.id)}
      <div class="formula" class:is-active={formulaActive(f.bound)}>
        <div class="formula-head"><b>({f.no})</b><span><MixedTex text={f.condition} /></span></div>
        <div class="formula-body" bind:this={formulaBoxes[i]}>{@html f.html}</div>
        <details>
          <summary>符号说明</summary>
          <ul class="symbols">
            {#each f.symbols as s (s.symbol)}
              <li><code>{s.symbol}</code><span>{s.meaning}</span><em>{s.unit ?? ""}</em></li>
            {/each}
          </ul>
        </details>
      </div>
    {/each}
  </section>

  <section class="block">
    <h3><span>03</span>结果图</h3>
    <div class="fig-grid">
      {#each manifest.info.result_figures as rf (rf.id)}
        <figure class="fig-card">
          {#if failed[rf.id]}
            <div class="fig-missing">结果图待生成：{rf.id}</div>
          {:else}
            <button
              class="thumb"
              type="button"
              aria-label="放大 {texToPlain(rf.caption)}"
              onclick={() => (preview = { src: figSrc(rf.id), caption: rf.caption, source: rf.source })}
            >
              <img
                src={figSrc(rf.id)}
                alt={texToPlain(rf.caption)}
                loading="lazy"
                onerror={() => (failed = { ...failed, [rf.id]: true })}
              />
            </button>
          {/if}
          <figcaption>
            <span class="kind">{kindNames[rf.kind] ?? rf.kind}</span>
            <b><MixedTex text={rf.caption} /></b>
            <em><MixedTex text={rf.source} /></em>
          </figcaption>
        </figure>
      {/each}
    </div>
  </section>

  <section class="block">
    <h3><span>04</span>致谢与工具</h3>
    <p class="credits-line"><b>{COURSE_TERM}：</b>{creditNames(manifest.info.credits)}</p>
    <div class="tools">
      <div>
        <span class="label">论文自报 AI 工具(自报)</span>
        <div class="tool-chips">
          {#each manifest.info.tools.student_reported as t (t)}<span class="chip">{t}</span>{/each}
        </div>
      </div>
      <div>
        <span class="label">本实例实现工具</span>
        <div class="tool-chips">
          {#each manifest.info.tools.implementation as t (t)}<span class="chip mono">{t}</span>{/each}
        </div>
      </div>
    </div>
    <p class="meta">
      manifest v{manifest.schema_version} · model {manifest.model_id} · 已教师审定
    </p>
    <div class="card-actions">
      <button
        class="export-pdf"
        type="button"
        title="按 A4 单页打印信息卡(在打印对话框中选择“另存为 PDF”)"
        onclick={() => window.print()}
      >
        导出信息卡 PDF
      </button>
      <span class="export-hint">A4 单页 · 含公式、结果图与致谢</span>
    </div>
  </section>
</aside>

{#if preview}
  <div class="modal" role="dialog" aria-modal="true" aria-label="结果图放大">
    <button class="backdrop" type="button" aria-label="关闭放大图" onclick={() => (preview = null)}></button>
    <figure class="modal-body">
      <img src={preview.src} alt={texToPlain(preview.caption)} />
      <figcaption>
        <b><MixedTex text={preview.caption} /></b>
        <span><MixedTex text={preview.source} /></span>
        <button class="close" type="button" onclick={() => (preview = null)}>关闭</button>
      </figcaption>
    </figure>
  </div>
{/if}

<style>
  .card {
    height: 100%;
    overflow-y: auto;
    background: var(--color-surface);
    border: var(--stroke-width) solid var(--color-border);
    border-radius: var(--radius-md);
    padding: var(--space-3) 18px var(--space-4);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .card-head {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .chapter-line {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .badge {
    font-size: var(--font-size-meta);
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    border: var(--stroke-width) solid var(--color-border-soft);
    color: var(--color-body);
    white-space: nowrap;
  }

  .badge.chapter {
    color: var(--color-deep);
  }

  h2 {
    font-size: 20px;
    line-height: 1.35;
    font-weight: var(--font-weight-h1);
    font-family: var(--font-title);
    color: var(--color-ink);
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .chip {
    font-size: var(--font-size-meta);
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    border: var(--stroke-width) solid var(--color-border-soft);
    color: var(--color-body);
    background: var(--color-surface);
  }

  .chip.mono {
    font-family: var(--font-mono);
    font-size: 12.5px;
  }

  .block {
    border-top: var(--stroke-width) solid var(--color-border-soft);
    padding-top: var(--space-2);
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  h3 {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--font-size-h2);
    line-height: var(--line-height-h2);
    font-weight: var(--font-weight-h2);
    color: var(--color-ink);
    font-family: var(--font-title);
  }

  h3 span {
    font-family: var(--font-latin);
    font-size: var(--font-size-meta);
    color: var(--color-accent-text);
    border: var(--stroke-width) solid var(--color-border);
    border-radius: var(--radius-sm);
    padding: 0 4px;
  }

  .lead {
    margin: 0;
    font-family: var(--font-kai);
    font-size: var(--font-size-lead);
    line-height: var(--line-height-lead);
    color: var(--color-body);
  }

  .callout {
    border-left: 3px solid var(--color-speed);
    background: var(--color-surface);
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
    padding: 5px 8px;
  }

  .callout.pitfall {
    border-left-color: var(--color-external);
  }

  .callout b {
    display: block;
    font-size: var(--font-size-meta);
    color: var(--color-body);
    font-weight: 600;
    margin-bottom: 1px;
  }

  .callout p {
    margin: 0;
    font-size: var(--font-size-ui);
    line-height: 1.55;
  }

  .formula {
    border: var(--stroke-width) solid var(--color-border);
    border-radius: var(--radius-sm);
    padding: 6px 8px;
    background: var(--color-surface);
    transition: border-color var(--motion-fast) var(--motion-ease-out), box-shadow var(--motion-fast) var(--motion-ease-out);
  }

  .formula.is-active {
    border-color: var(--color-accent-text);
    box-shadow: 0 0 0 1px rgba(199, 91, 0, 0.18);
  }

  .formula-body :global(.psym) {
    border-radius: 3px;
    padding: 0 1px;
    transition: color var(--motion-fast) var(--motion-ease-out), background-color var(--motion-fast) var(--motion-ease-out);
  }

  .formula-body :global(.psym.sym-active) {
    color: var(--color-accent-text);
    background: rgba(199, 91, 0, 0.12);
  }

  .formula-head {
    display: flex;
    gap: 6px;
    font-size: var(--font-size-ui);
    color: var(--color-body);
    align-items: baseline;
  }

  .formula-head b {
    color: var(--color-deep);
    font-family: var(--font-latin);
    white-space: nowrap;
  }

  .formula-body {
    margin: 4px 0;
    font-size: 17px;
    overflow-x: auto;
  }

  .formula-body :global(.katex) {
    font-size: 1em;
  }

  .formula-body :global(.katex-display) {
    margin: 0.2em 0;
  }

  details {
    font-size: var(--font-size-ui);
    color: var(--color-body);
  }

  summary {
    cursor: pointer;
    user-select: none;
  }

  .symbols {
    list-style: none;
    margin: 4px 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .symbols li {
    display: grid;
    grid-template-columns: 62px 1fr auto;
    gap: 6px;
    align-items: baseline;
  }

  .symbols code {
    font-family: var(--font-mono);
    color: var(--color-deep);
  }

  .symbols em {
    font-style: normal;
    font-family: var(--font-latin);
  }

  .fig-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-2);
  }

  .fig-card {
    margin: 0;
    border: var(--stroke-width) solid var(--color-border-soft);
    border-radius: var(--radius-sm);
    overflow: hidden;
    background: var(--color-surface);
    display: flex;
    flex-direction: column;
  }

  .thumb {
    padding: 0;
    border: none;
    background: var(--color-surface);
    cursor: zoom-in;
    display: block;
  }

  .thumb img {
    display: block;
    width: 100%;
    height: auto;
  }

  .fig-missing {
    height: 140px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: var(--font-size-meta);
    color: var(--color-muted);
    background: var(--color-surface-soft);
    text-align: center;
    padding: 4px;
  }

  figcaption {
    padding: 4px 6px 6px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .kind {
    align-self: flex-start;
    font-size: 12.5px;
    padding: 0 6px;
    border-radius: var(--radius-sm);
    border: var(--stroke-width) solid var(--color-border);
    color: var(--color-body);
  }

  figcaption b {
    font-size: var(--font-size-meta);
    line-height: 1.4;
    color: var(--color-body);
    font-weight: 500;
  }

  figcaption em {
    font-style: normal;
    font-size: 12.5px;
    line-height: 1.35;
    color: var(--color-body);
  }

  .credits-line {
    margin: 0;
    font-size: var(--font-size-ui);
    line-height: 1.6;
    color: var(--color-ink);
    font-family: var(--font-kai);
  }

  .credits-line b {
    font-weight: 600;
    font-family: var(--font-latin);
    color: var(--color-deep);
  }

  .tools {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 4px;
  }

  .label {
    display: block;
    font-size: var(--font-size-meta);
    color: var(--color-body);
    margin-bottom: 2px;
  }

  .tool-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .meta {
    margin: 4px 0 0;
    font-family: var(--font-mono);
    font-size: 12.5px;
    color: var(--color-body);
  }

  .card-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-1);
    margin-top: 6px;
    padding-top: 8px;
    border-top: var(--stroke-width) dashed var(--color-border);
  }

  .export-pdf {
    border: var(--stroke-width) solid var(--color-border);
    background: var(--color-surface);
    color: var(--color-deep);
    border-radius: var(--radius-sm);
    padding: 4px 12px;
    font-size: var(--font-size-caption);
    font-weight: 600;
    cursor: pointer;
    transition: background-color var(--motion-fast) var(--motion-ease-out);
  }

  .export-pdf:hover {
    background: var(--color-surface-soft);
  }

  .export-hint {
    font-size: var(--font-size-meta);
    color: var(--color-muted);
  }

  .modal {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-4);
  }

  .backdrop {
    position: absolute;
    inset: 0;
    border: none;
    background: rgba(10, 20, 30, 0.55);
    cursor: zoom-out;
  }

  .modal-body {
    position: relative;
    margin: 0;
    max-width: 92vw;
    max-height: 92vh;
    background: var(--color-surface);
    border-radius: var(--radius-md);
    padding: var(--space-2);
    display: flex;
    flex-direction: column;
    gap: 6px;
    box-shadow: var(--shadow-overlay);
  }

  .modal-body img {
    display: block;
    width: auto;
    height: auto;
    max-width: 88vw;
    max-height: 78vh;
    object-fit: contain;
    align-self: center;
  }

  .modal-body figcaption {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 0 2px;
  }

  .modal-body figcaption .close {
    margin-top: 4px;
  }

  .modal-body figcaption span {
    font-size: var(--font-size-meta);
    color: var(--color-muted);
  }

  .close {
    align-self: flex-end;
    border: var(--stroke-width) solid var(--color-border);
    background: var(--color-surface);
    border-radius: var(--radius-sm);
    padding: 3px 10px;
    font-size: var(--font-size-meta);
    cursor: pointer;
  }
</style>
