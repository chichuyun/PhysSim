<script lang="ts">
  import { formulaHtml } from "../lib/content/formulas";
  import type { SimulationManifest } from "../lib/content/manifest";
  import { COURSE_TERM, creditNames } from "../lib/content/term";
  import { texToPlain } from "../lib/viz/inlineMath";
  import MixedTex from "./MixedTex.svelte";

  let { manifest }: { manifest: SimulationManifest } = $props();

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

  const formulas = $derived(
    manifest.info.formulas.map((f) => ({ ...f, html: formulaHtml(manifest.id, f.id) })),
  );
  const figs = $derived(manifest.info.result_figures);
  const figCols = $derived(Math.min(3, Math.max(2, figs.length)));
  const figSrc = (id: string) => `./figures/${manifest.id}/${id}.svg`;
</script>

<article class="sheet" aria-label="实例信息卡 A4 打印版">
  <header class="sheet-head">
    <div class="head-main">
      <div class="badges">
        <span class="badge strong">第 {manifest.chapter_id} 章 · {manifest.chapter}</span>
        <span class="badge">{manifest.level === "flagship" ? "旗舰" : "标准"}</span>
        <span class="badge">{manifest.track === "main" ? "主线" : "并行机动"}</span>
        <span class="badge">{engineNames[manifest.engine] ?? manifest.engine}</span>
      </div>
      <h1>{manifest.title}</h1>
      <div class="kps">
        {#each manifest.knowledge_points as kp (kp)}<span class="kp">{kp}</span>{/each}
      </div>
    </div>
    <div class="sheet-meta">
      <div class="brand">PhysSim 实例信息卡</div>
      <div>manifest v{manifest.schema_version}</div>
      <div>{manifest.id}</div>
    </div>
  </header>

  <section>
    <h2><span>01</span>导读与知识点</h2>
    <p class="lead"><MixedTex text={manifest.info.summary} /></p>
    <div class="notes">
      <div class="note"><b>先预测</b><MixedTex text={manifest.info.predict} /></div>
      <div class="note warn"><b>易错点</b><MixedTex text={manifest.info.pitfall} /></div>
    </div>
  </section>

  <section>
    <h2><span>02</span>关键公式</h2>
    <div class="formulas">
      {#each formulas as f (f.id)}
        <div class="formula">
          <div class="fhead"><b>({f.no})</b><span><MixedTex text={f.condition} /></span></div>
          <div class="fbody">{@html f.html}</div>
          <div class="syms">
            {f.symbols.map((s) => `${s.symbol} ${s.meaning}${s.unit ? `(${s.unit})` : ""}`).join("；")}
          </div>
        </div>
      {/each}
    </div>
  </section>

  <section>
    <h2><span>03</span>结果图</h2>
    <div class="figs" class:many={figs.length >= 3} style="grid-template-columns: repeat({figCols}, minmax(0, 1fr))">
      {#each figs as rf (rf.id)}
        <figure class="fig">
          <img src={figSrc(rf.id)} alt={texToPlain(rf.caption)} />
          <figcaption>
            <span class="kind">{kindNames[rf.kind] ?? rf.kind}</span><MixedTex text={rf.caption} />
            <em><MixedTex text={rf.source} /></em>
          </figcaption>
        </figure>
      {/each}
    </div>
  </section>

  <section>
    <h2><span>04</span>致谢与工具</h2>
    <p class="credits"><b>{COURSE_TERM}：</b>{creditNames(manifest.info.credits)}</p>
    <div class="tools">
      <div><b>论文自报 AI 工具(自报)</b>{manifest.info.tools.student_reported.join("；")}</div>
      <div><b>本实例实现工具</b>{manifest.info.tools.implementation.join("；")}</div>
    </div>
  </section>

  <footer class="sheet-foot">
    <span>PhysSim · 大学物理交互式仿真 · 实例信息卡 v0.1</span>
    <span>model {manifest.model_id} · 已教师审定 · 教学归档用</span>
  </footer>
</article>

<style>
  .sheet {
    width: 210mm;
    height: 296mm;
    box-sizing: border-box;
    padding: 9mm 11mm 7mm;
    background: #ffffff;
    color: #16324a;
    display: flex;
    flex-direction: column;
    gap: 3mm;
    overflow: hidden;
    font-family: var(--font-song);
    font-size: 9pt;
    line-height: 1.5;
  }

  .sheet-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 4mm;
    border-bottom: 1.4pt solid #123b57;
    padding-bottom: 2mm;
  }

  .head-main {
    min-width: 0;
  }

  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 1.2mm;
  }

  .badge {
    font-size: 6.6pt;
    padding: 0 1.4mm;
    border-radius: 1mm;
    border: 0.3pt solid #d5dde5;
    color: #6c7d8d;
    background: #f4f7fa;
  }

  .badge.strong {
    color: #123b57;
    border-color: #9fb4c7;
  }

  h1 {
    font-family: var(--font-title);
    font-size: 18pt;
    line-height: 1.25;
    margin: 1.2mm 0 0.8mm;
    color: #16324a;
  }

  .kps {
    display: flex;
    flex-wrap: wrap;
    gap: 1mm;
  }

  .kp {
    font-size: 6.8pt;
    border: 0.3pt solid #d5dde5;
    padding: 0 1.2mm;
    border-radius: 0.8mm;
    color: #33475b;
    background: #fff;
  }

  .sheet-meta {
    text-align: right;
    font-family: var(--font-latin);
    font-size: 6.8pt;
    color: #6c7d8d;
    white-space: nowrap;
    line-height: 1.45;
  }

  .sheet-meta .brand {
    font-family: var(--font-title);
    font-size: 8.6pt;
    color: #123b57;
    margin-bottom: 0.6mm;
  }

  section {
    border-top: 0.4pt solid #e6ecf2;
    padding-top: 1.5mm;
  }

  h2 {
    display: flex;
    align-items: baseline;
    gap: 1.4mm;
    margin: 0 0 1mm;
    font-family: var(--font-title);
    font-size: 10.8pt;
    line-height: 1.3;
    color: #123b57;
  }

  h2 span {
    font-family: var(--font-latin);
    font-size: 6.6pt;
    color: #c75b00;
    border: 0.3pt solid #d5dde5;
    border-radius: 0.8mm;
    padding: 0 0.8mm;
  }

  .lead {
    margin: 0 0 1.2mm;
    font-family: var(--font-kai);
    font-size: 9.8pt;
    line-height: 1.58;
    color: #33475b;
  }

  .notes {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1.6mm;
  }

  .note {
    border-left: 1pt solid #1f77b4;
    background: #f4f7fa;
    padding: 0.7mm 1.6mm;
    font-size: 8.2pt;
    line-height: 1.48;
    color: #33475b;
  }

  .note.warn {
    border-left-color: #ff7f0e;
  }

  .note b {
    display: block;
    font-size: 6.4pt;
    font-weight: 600;
    color: #6c7d8d;
    margin-bottom: 0.2mm;
  }

  .formulas {
    display: flex;
    flex-direction: column;
    gap: 1.2mm;
  }

  .formula {
    border: 0.3pt solid #e6ecf2;
    border-radius: 1.2mm;
    padding: 0.7mm 1.8mm 0.9mm;
    background: #fbfcfd;
  }

  .fhead {
    display: flex;
    gap: 1.5mm;
    align-items: baseline;
    font-size: 6.6pt;
    color: #6c7d8d;
    line-height: 1.35;
  }

  .fhead b {
    font-family: var(--font-latin);
    color: #123b57;
    white-space: nowrap;
  }

  .fbody {
    font-size: 10.4pt;
    line-height: 1.2;
    overflow: hidden;
  }

  .fbody :global(.katex) {
    font-size: 0.96em;
  }

  .fbody :global(.katex-display) {
    margin: 0.12em 0;
  }

  .syms {
    font-size: 7pt;
    line-height: 1.4;
    color: #6c7d8d;
  }

  .figs {
    display: grid;
    gap: 1.6mm;
  }

  .fig {
    margin: 0;
    border: 0.3pt solid #e6ecf2;
    border-radius: 1.2mm;
    overflow: hidden;
    background: #fff;
    display: flex;
    flex-direction: column;
  }

  .fig img {
    display: block;
    width: 100%;
    height: 42mm;
    object-fit: contain;
    background: #fff;
  }

  .figs.many .fig img {
    height: 33mm;
  }

  .fig figcaption {
    padding: 0.5mm 1.2mm 0.7mm;
    font-size: 7pt;
    line-height: 1.4;
    color: #33475b;
  }

  .fig .kind {
    font-size: 5.8pt;
    color: #c75b00;
    margin-right: 1mm;
  }

  .fig em {
    display: block;
    font-style: normal;
    color: #6c7d8d;
    font-size: 6.3pt;
  }

  .credits {
    margin: 0 0 0.8mm;
    font-family: var(--font-kai);
    font-size: 8.6pt;
    color: #16324a;
  }

  .credits b {
    font-family: var(--font-latin);
    font-weight: 600;
    color: #123b57;
  }

  .tools {
    display: flex;
    flex-direction: column;
    gap: 0.5mm;
    font-size: 7.4pt;
    color: #33475b;
  }

  .tools b {
    color: #6c7d8d;
    font-weight: 400;
    margin-right: 1.2mm;
  }

  .sheet-foot {
    margin-top: auto;
    border-top: 0.4pt solid #e6ecf2;
    padding-top: 1mm;
    display: flex;
    justify-content: space-between;
    font-family: var(--font-latin);
    font-size: 6.2pt;
    color: #6c7d8d;
  }
</style>
