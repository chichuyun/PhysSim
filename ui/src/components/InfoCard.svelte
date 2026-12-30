<script lang="ts">
  import { formulaHtml } from "../lib/content/formulas";
  import type { SimulationManifest } from "../lib/content/manifest";
  import { texToPlain } from "../lib/viz/inlineMath";
  import MixedTex from "./MixedTex.svelte";
  import ParamPanel from "./ParamPanel.svelte";
  import SpeedControl from "./SpeedControl.svelte";
  import type { PlaybackState } from "../lib/playback";

  let {
    manifest,
    activeParams = [],
    params = {},
    oninput = () => {},
    onpreset = () => {},
    playback = undefined,
  }: {
    manifest: SimulationManifest;
    activeParams?: string[];
    params?: Record<string, number>;
    oninput?: (key: string, value: number) => void;
    onpreset?: (values: Record<string, number>) => void;
    playback?: PlaybackState;
  } = $props();

  const engineNames: Record<string, string> = {
    "ode-event": "ODE + 事件",
    "grid-field": "网格 / 场计算",
    spectral: "谱方法",
    "particle-mc": "粒子 / 蒙特卡洛",
    "matrix-linear": "矩阵与线性系统",
  };
  const TOP_MODE_IDS = new Set(["newton-inertial-frame", "central-force-orbit", "carnot-refrigerator", "hard-sphere-md", "dipole-field-lines", "barrier-tunneling", "multi-slit-interference", "grating-diffraction", "debroglie-electron", "carrying-loop-solenoid", "capacitor-field-fd"]);
  // For these pages the illumination toggle stays above the presets;
  // all parameter-scan buttons are shown below the playback controls.
  const TOP_SPECIAL_MODES: Record<string, string[]> = {
    "multi-slit-interference": ["mono", "white"],
    "grating-diffraction": ["mono", "white"],
  };
  const DIFF_TYPE_MODES: { id: string; label: string }[] = [
    { id: "fraunhofer", label: "夫琅和费衍射" },
    { id: "fresnel", label: "菲涅尔衍射" },
  ];
  const DIFF_KIND_MODES: { id: string; label: string }[] = [
    { id: "slit", label: "单缝" },
    { id: "circle", label: "圆孔" },
    { id: "polygon", label: "多边形孔" },
  ];
  const SCAN_AXIS_DEFAULT: Record<string, string> = {
    "diffraction-aperture": "size",
    "multi-slit-interference": "separation",
    "grating-diffraction": "period",
  };
  let usesTopModes = $derived(TOP_MODE_IDS.has(manifest.id));
  let topModes = $derived(
    playback
      ? (playback.modes ?? []).filter((m) => {
          const only = TOP_SPECIAL_MODES[manifest.id];
          return !only || only.includes(m.id);
        })
      : [],
  );
  let topModeActive = $derived(
    manifest.id === "multi-slit-interference" || manifest.id === "grating-diffraction"
      ? (playback?.mode === "white" ? "white" : "mono")
      : (playback?.mode ?? ""),
  );
  let belowModes = $derived.by(() => {
    if (!playback) return [];
    if (usesTopModes && !TOP_SPECIAL_MODES[manifest.id]) return [];
    const special = TOP_SPECIAL_MODES[manifest.id] ?? [];
    let list = (playback.modes ?? []).filter((m) => !special.includes(m.id));
    if ((manifest.id === "multi-slit-interference" || manifest.id === "grating-diffraction") && playback.mode === "white") {
      list = list.filter((m) => m.id !== "wavelength");
    }
    return list;
  });
  let paramModes = $derived(
    manifest.id === "diffraction-aperture" ? DIFF_TYPE_MODES : usesTopModes && playback ? topModes : [],
  );
  let paramModeActive = $derived(
    manifest.id === "diffraction-aperture" ? (playback?.diffType ?? "fraunhofer") : topModeActive,
  );
  let paramMode2Active = $derived(manifest.id === "diffraction-aperture" ? (playback?.diffKind ?? "slit") : "");
  let visibleKeys = $derived.by(() => {
    if (manifest.id === "debroglie-electron") {
      const cell = playback?.mode ?? "sc";
      return cell === "hcp"
        ? ["accelerating_voltage_v", "cell_a_nm", "cell_c_nm", "order_max"]
        : ["accelerating_voltage_v", "cell_a_nm", "order_max"];
    }
    if (manifest.id === "wedge-interference") return ["wavelength_nm", "wedge_angle_arcsec", "medium_n"];
    if (manifest.id !== "diffraction-aperture") return undefined;
    if ((playback?.diffType ?? "fraunhofer") === "fresnel") {
      return ["wavelength_nm", "aperture_radius_mm", "distance_m", "scan_points"];
    }
    const kind = playback?.diffKind ?? "slit";
    if (kind === "circle") return ["wavelength_nm", "aperture_radius_um", "angle_span_deg", "samples"];
    if (kind === "polygon") return ["wavelength_nm", "polygon_sides", "polygon_edge_um", "angle_span_deg", "samples"];
    return ["wavelength_nm", "slit_width_um", "angle_span_deg", "samples"];
  });

  function resetPlaybackClock() {
    if (!playback) return;
    playback.currentTime = 0;
    playback.playing = true;
  }

  function pickTopMode(id: string) {
    if (!playback) return;
    if (manifest.id === "multi-slit-interference") {
      playback.mode = id === "white" ? "white" : (playback.scanAxis ?? SCAN_AXIS_DEFAULT[manifest.id]);
    } else if (manifest.id === "grating-diffraction") {
      playback.mode = id === "white" ? "white" : (playback.scanAxis ?? SCAN_AXIS_DEFAULT[manifest.id]);
    } else {
      playback.mode = id;
    }
    resetPlaybackClock();
  }

  function pickParamMode(id: string) {
    if (!playback) return;
    playback.diffType = id === "fresnel" ? "fresnel" : "fraunhofer";
    resetPlaybackClock();
  }

  function pickParamMode2(id: string) {
    if (!playback) return;
    playback.diffKind = id === "circle" || id === "polygon" ? id : "slit";
    resetPlaybackClock();
  }

  function pickBelowMode(m: { id: string }) {
    if (!playback) return;
    if (manifest.id === "diffraction-aperture") {
      playback.scanAxis = m.id.replace(/^scan:/, "");
    } else if (manifest.id === "multi-slit-interference" || manifest.id === "grating-diffraction") {
      playback.scanAxis = m.id;
      if (playback.mode !== "white") playback.mode = m.id;
    } else {
      playback.mode = m.id;
    }
    resetPlaybackClock();
  }

  function belowActive(m: { id: string }): boolean {
    if (manifest.id === "diffraction-aperture") return `scan:${playback?.scanAxis ?? "size"}` === m.id;
    if (manifest.id === "multi-slit-interference" || manifest.id === "grating-diffraction") {
      return (playback?.scanAxis ?? SCAN_AXIS_DEFAULT[manifest.id]) === m.id;
    }
    return playback?.mode === m.id;
  }
  let preview = $state<{ src: string; caption: string } | null>(null);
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

  function onKey(event: KeyboardEvent) {
    if (event.key === "Escape") preview = null;
  }
</script>

<svelte:window onkeydown={onKey} />

<aside class="card" aria-label="实例信息卡">
  <header class="card-head">
    <div class="chapter-line">
      <span class="badge chapter">第 {manifest.chapter_id} 章 | {manifest.chapter}</span>
      <span class="badge">{manifest.level === "flagship" ? "旗舰" : "标准"}</span>
      <span class="badge">{manifest.track === "main" ? "主线" : "并行机动"}</span>
      <span class="badge">{engineNames[manifest.engine] ?? manifest.engine}</span>
    </div>
    <h2><MixedTex text={manifest.title} /></h2>
    <div class="chips">
      {#each manifest.knowledge_points as kp (kp)}
        <span class="chip"><MixedTex text={kp} /></span>
      {/each}
    </div>
  </header>

  <section class="block">
    <h3><span>01</span>导读与知识点</h3>
    <p class="lead"><MixedTex text={manifest.info.summary} tight /></p>
    <div class="callout predict">
      <b>先预测</b>
      <p><MixedTex text={manifest.info.predict} tight /></p>
    </div>
    <div class="callout pitfall">
      <b>易错点</b>
      <p><MixedTex text={manifest.info.pitfall} tight /></p>
    </div>
  </section>

  <section class="block">
    <h3><span>02</span>参数设置</h3>
    <ParamPanel
      {manifest}
      values={params}
      {oninput}
      {onpreset}
      embedded
      modes={playback ? paramModes : []}
      mode={playback ? paramModeActive : ""}
      onmode={(id) => (manifest.id === "diffraction-aperture" ? pickParamMode(id) : pickTopMode(id))}
      modes2={playback && manifest.id === "diffraction-aperture" ? DIFF_KIND_MODES : []}
      mode2={playback ? paramMode2Active : ""}
      onmode2={pickParamMode2}
      {visibleKeys}
    />
    {#if playback}
      <div class="playback-controls" aria-label="时间播放控制">
        <div class="playback-row">
          <button
            class="primary"
            type="button"
            onclick={() => {
              if (!playback.playing && playback.duration > 0 && playback.currentTime >= playback.duration - 1e-9) {
                playback.currentTime = 0;
              }
              playback.playing = !playback.playing;
            }}
          >
            {playback.playing ? "暂停" : "播放"}
          </button>
          <button type="button" onclick={() => { playback.currentTime = 0; playback.playing = true; }}>重置</button>
          <SpeedControl value={playback.rate} onchange={(r) => (playback.rate = r)} />
        </div>
        {#if belowModes.length > 0}
          <div class="mode-row below-playback" role="group" aria-label="参数扫描方式">
            {#each belowModes as m (m.id)}
              <button
                class:active={belowActive(m)}
                type="button"
                onclick={() => pickBelowMode(m)}
              >
                <MixedTex text={m.label} refresh={belowActive(m)} />
              </button>
            {/each}
          </div>
        {/if}
        {#if manifest.id !== "bohr-hydrogen"}
        <label class="playback-time">
          <span>{playback.timeLabel ?? "时间"}</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.001"
            value={playback.duration > 0 ? playback.currentTime / playback.duration : 0}
            oninput={(e) => {
              if (playback.duration <= 0) return;
              playback.playing = false;
              playback.currentTime = Number(e.currentTarget.value) * playback.duration;
            }}
          />
          <output>
            {#if playback.timeText}
              <MixedTex text={playback.timeText} />
            {:else}
              {playback.currentTime.toFixed(2)} s
            {/if}
          </output>
        </label>
        {/if}
      </div>
    {/if}
  </section>

  <section class="block">
    <h3><span>03</span>关键公式</h3>
    {#each formulas as f, i (f.id)}
      <div class="formula" class:is-active={formulaActive(f.bound)}>
        <div class="formula-head"><b>({f.no})</b><span><MixedTex text={f.condition} tight /></span></div>
        <div class="formula-body" bind:this={formulaBoxes[i]}>{@html f.html}</div>
        <details>
          <summary>符号说明</summary>
          <ul class="symbols">
            {#each f.symbols as s (s.symbol)}
              <li><code><MixedTex text={s.symbol} /></code><span><MixedTex text={s.meaning} tight /></span><em><MixedTex text={s.unit ?? ""} /></em></li>
            {/each}
          </ul>
        </details>
      </div>
    {/each}
  </section>

  <section class="block">
    <h3><span>04</span>结果图</h3>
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
              onclick={() => (preview = { src: figSrc(rf.id), caption: rf.caption })}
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
            <b><MixedTex text={rf.caption} tight /></b>
          </figcaption>
        </figure>
      {/each}
    </div>
  </section>

  <section class="block">
    <h3><span>05</span>工具使用说明</h3>
    <div class="tools">
      <div>
        <span class="label">本页面使用的工具</span>
        <div class="tool-chips">
          {#each manifest.info.tools.implementation as t (t)}<span class="chip mono">{t}</span>{/each}
        </div>
      </div>
    </div>
  </section>

  <div class="card-actions">
      <button
        class="export-pdf"
        type="button"
        title="按 A4 单页打印信息卡(在打印对话框中选择“另存为 PDF”)"
        onclick={() => window.print()}
      >
        导出信息卡 PDF
      </button>
      <span class="export-hint">A4 单页 | 含公式与结果图</span>
  </div>
</aside>

{#if preview}
  <div class="modal" role="dialog" aria-modal="true" aria-label="结果图放大">
    <button class="backdrop" type="button" aria-label="关闭放大图" onclick={() => (preview = null)}></button>
    <figure class="modal-body">
      <img src={preview.src} alt={texToPlain(preview.caption)} />
      <figcaption>
        <b><MixedTex text={preview.caption} tight /></b>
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

  .playback-controls {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 6px;
    border-top: 1px dashed var(--color-border-soft);
  }

  .mode-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  .mode-row.below-playback {
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px dashed var(--color-border-soft);
  }

  .mode-row button {
    border: var(--stroke-width) solid var(--color-border);
    background: var(--color-surface);
    color: var(--color-body);
    border-radius: var(--radius-sm);
    padding: 3px 10px;
    font-size: var(--font-size-meta);
    cursor: pointer;
  }

  .mode-row button.active {
    color: var(--color-deep);
    border-color: var(--color-speed);
    background: var(--color-surface-soft);
  }

  .playback-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  .playback-row button {
    border: var(--stroke-width) solid var(--color-border);
    background: var(--color-surface);
    color: var(--color-body);
    border-radius: var(--radius-sm);
    padding: 3px 10px;
    font-size: var(--font-size-meta);
    cursor: pointer;
  }

  .playback-row button.primary {
    background: var(--color-deep);
    border-color: var(--color-deep);
    color: var(--color-surface);
  }

  .playback-row :global(.speed-row) {
    font-size: var(--font-size-meta);
    color: var(--color-body);
  }

  .playback-row :global(select) {
    min-height: 26px;
    font-size: var(--font-size-meta);
  }

  .playback-status {
    margin-left: auto;
    font-family: var(--font-latin);
    font-size: var(--font-size-meta);
    color: var(--color-muted);
    white-space: nowrap;
  }

  .playback-time {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) 146px;
    align-items: center;
    gap: 6px;
    font-size: var(--font-size-caption);
    color: var(--color-body);
  }

  .playback-time input[type="range"] {
    width: 100%;
    accent-color: var(--color-deep);
  }

  .playback-time output {
    text-align: right;
    font-family: var(--font-latin);
    font-size: var(--font-size-meta);
    color: var(--color-ink);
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
    overflow: visible;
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

  .mfp-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px 10px;
  }

  .mfp-grid > div {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 5px 7px;
    border: var(--stroke-width) solid var(--color-border-soft);
    border-radius: var(--radius-sm);
    background: var(--color-surface-soft, transparent);
  }

  .mfp-grid span {
    color: var(--color-muted);
    font-size: 12px;
  }

  .mfp-grid b {
    color: var(--color-body);
    font-size: 13px;
    font-weight: 600;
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
    /* Explicitly enlarge the clicked figure instead of showing its natural CSS size. */
    width: min(88vw, 1400px);
    height: auto;
    max-width: none;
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
