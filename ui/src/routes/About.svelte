<script lang="ts">
  import generated from "../../../assets/fonts/fonts.generated.json";
  import sources from "../../../assets/fonts/SOURCES.json";

  interface Slice {
    file: string;
    bytes: number;
    codepoints: number;
  }
  interface Face {
    id: string;
    css_family: string;
    css_weight: number;
    css_style: string;
    upstream: string;
    bytes: number;
    slices: Slice[];
  }
  interface FontGen {
    charset: {
      gb2312_total: number;
      gb2312_hanzi: number;
      dynamic_chars: number;
      first_screen_chars: number;
    };
    budgets: {
      bundled_woff2_bytes: number;
      katex_woff2_bytes: number;
      total_woff2_bytes: number;
      total_woff2_max: number;
      first_screen_woff2_bytes: number;
      first_screen_woff2_max: number;
      single_slice_max: number;
    };
    families: Face[];
  }
  interface Upstream {
    id: string;
    family: string;
    version: string;
    license: string;
    license_files: string[];
    license_source?: string;
  }
  interface FontSources {
    upstreams: Upstream[];
  }

  let { onBack }: { onBack: () => void } = $props();
  const gen = generated as unknown as FontGen;
  const src = sources as unknown as FontSources;

  const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
  const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

  const familyRows = $derived.by(() => {
    const byFamily = new Map<string, { family: string; faces: Face[]; upstream: string }>();
    for (const f of gen.families) {
      const row = byFamily.get(f.css_family) ?? { family: f.css_family, faces: [], upstream: f.upstream };
      row.faces.push(f);
      byFamily.set(f.css_family, row);
    }
    return [...byFamily.values()].map((row) => ({
      ...row,
      bytes: row.faces.reduce((a, f) => a + f.bytes, 0),
      slices: row.faces.reduce((a, f) => a + f.slices.length, 0),
      meta: src.upstreams.find((u) => u.id === row.upstream),
      styles: row.faces
        .map((f) => `${f.css_weight}${f.css_style === "italic" ? " italic" : ""}`)
        .join(", "),
    }));
  });

  const licenseFiles = $derived(
    [...new Set(src.upstreams.flatMap((u) => u.license_files.map((p) => p.split("/").pop() ?? "")))].filter(Boolean),
  );

  let license = $state<{ name: string; text: string; loading: boolean; error: string } | null>(null);

  async function openLicense(name: string) {
    license = { name, text: "", loading: true, error: "" };
    try {
      const url = new URL(`./licenses/${encodeURIComponent(name)}`, document.baseURI).toString();
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (license?.name === name) license = { name, text, loading: false, error: "" };
    } catch (err) {
      if (license?.name === name) {
        license = { name, text: "", loading: false, error: `无法读取许可文件：${err instanceof Error ? err.message : String(err)}` };
      }
    }
  }
</script>

<div class="page">
  <button class="back" type="button" onclick={onBack}>返回全部章节</button>

  <section class="hero">
    <div class="eyebrow">字体、许可与开源致谢</div>
    <h2>随包内嵌字体与许可</h2>
    <p class="lead">
      本发行版使用的开源字体全部列在下表，并以 WOFF2 子集随包内嵌，运行期不访问网络；数学公式使用 KaTeX 字体。
      每张切片由 <code>unicode-range</code> 声明覆盖范围，浏览器只加载当前页面用到的切片。
    </p>
    <p class="contact-line">
      项目主页：<a href="https://github.com/chichuyun/PhysSim">github.com/chichuyun/PhysSim</a><br />
      作者与版权持有人：<a href="https://github.com/chichuyun">chichuyun</a> ·
      问题反馈邮箱：<a href="mailto:442307054@qq.com">442307054@qq.com</a>
    </p>
  </section>

  <section class="block" aria-label="软件许可协议">
    <h3>软件许可协议</h3>
    <p>
      PhysSim 以 <b>GNU General Public License v3.0 or later</b> (<code>GPL-3.0-or-later</code>) 发布，
      Copyright (C) 2026 <a href="https://github.com/chichuyun">chichuyun</a>。
    </p>
    <p>
      GPL 是 <b>copyleft</b> 许可证：你可以自由使用、研究、修改和再分发本软件；再分发修改版或二进制时，
      须保留版权与许可声明、以同一 GPL 许可提供或书面承诺提供完整对应源代码，不得附加额外的法律或技术限制。
      第三方字体、KaTeX、Svelte、Tauri 等仍遵循其各自随包许可。
    </p>
    <ul class="licenses">
      <li><button class="license-link" type="button" onclick={() => openLicense("GPL-3.0-or-later.txt")}>GPL-3.0-or-later.txt</button></li>
    </ul>
  </section>

  <section class="stats" aria-label="字体统计">
    <div class="stat"><b>{mb(gen.budgets.total_woff2_bytes)}</b><span>WOFF2 总量 / 上限 {mb(gen.budgets.total_woff2_max)}</span></div>
    <div class="stat"><b>{kb(gen.budgets.first_screen_woff2_bytes)}</b><span>首屏加载 / 上限 {kb(gen.budgets.first_screen_woff2_max)}</span></div>
    <div class="stat"><b>{kb(gen.budgets.single_slice_max)}</b><span>单切片上限</span></div>
    <div class="stat"><b>{gen.charset.gb2312_hanzi}</b><span>GB2312 汉字覆盖</span></div>
  </section>

  <section class="block">
    <h3>字体族</h3>
    <table>
      <thead>
        <tr>
          <th>字体族名</th>
          <th>上游与版本</th>
          <th>许可</th>
          <th>字重 / 样式</th>
          <th>切片</th>
          <th>体积</th>
        </tr>
      </thead>
      <tbody>
        {#each familyRows as row (row.family)}
          <tr>
            <td><b>{row.family}</b></td>
            <td>{row.meta?.family ?? row.upstream} <span class="muted">{row.meta?.version ?? ""}</span></td>
            <td>{row.meta?.license ?? "-"}</td>
            <td>{row.styles}</td>
            <td>{row.slices}</td>
            <td>{kb(row.bytes)}</td>
          </tr>
        {/each}
        <tr>
          <td><b>KaTeX 数学字体</b></td>
          <td>KaTeX 0.16.22 <span class="muted">npm 包原样使用</span></td>
          <td>MIT-package</td>
          <td>400</td>
          <td>-</td>
          <td>{kb(gen.budgets.katex_woff2_bytes)}</td>
        </tr>
      </tbody>
    </table>
    <p class="note">
      字表覆盖 GB2312 全部 {gen.charset.gb2312_hanzi} 个汉字与符号(共 {gen.charset.gb2312_total} 个双字节字符)、
      GB2312 以外的 {gen.charset.dynamic_chars} 个界面动态字符，以及首屏 {gen.charset.first_screen_chars} 个字符。字体已按字符覆盖范围分片，浏览器只加载当前页面用到的切片。
    </p>
  </section>

  <section class="block">
    <h3>许可文本(离线可读)</h3>
    <ul class="licenses">
      {#each licenseFiles as f (f)}
        <li><button class="license-link" type="button" onclick={() => openLicense(f)}>{f}</button></li>
      {/each}
    </ul>
    <p class="note">
      派生字体已按 OFL 1.1 / GUST Font License 1.0 的要求改名，保留原版权与许可元数据。
      当前未引入 AI 生成装饰图。
    </p>
  </section>
</div>

{#if license}
  <div class="license-modal" role="dialog" aria-modal="true" aria-label={`许可文本：${license.name}`}>
    <button class="license-backdrop" type="button" aria-label="关闭许可文本" onclick={() => (license = null)}></button>
    <div class="license-sheet">
      <header>
        <h3>{license.name}</h3>
        <button class="license-close" type="button" onclick={() => (license = null)}>关闭</button>
      </header>
      {#if license.loading}
        <p class="license-status">正在读取许可文本...</p>
      {:else if license.error}
        <p class="license-status license-error">{license.error}</p>
      {:else}
        <pre>{license.text}</pre>
      {/if}
    </div>
  </div>
{/if}

<style>
  .page {
    height: 100%;
    overflow-y: auto;
    padding: 26px var(--page-margin) 44px;
    max-width: 1240px;
    margin: 0 auto;
  }

  .back {
    min-height: 34px;
    padding: 0 var(--space-3);
    margin-bottom: 18px;
    border: var(--stroke-width) solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-body);
    cursor: pointer;
  }

  .eyebrow {
    color: var(--color-accent-text);
    font-size: 15px;
    letter-spacing: 0.03em;
    margin-bottom: 6px;
  }

  h2 {
    font-size: 36px;
    line-height: 1.2;
    font-weight: var(--font-weight-h1);
    margin-bottom: 10px;
  }

  .lead {
    margin: 0;
    max-width: 920px;
    font-family: var(--font-kai);
    font-size: 17px;
    line-height: 1.7;
  }

  .contact-line {
    margin: 14px 0 0;
    font-size: 15px;
    line-height: 1.75;
    color: var(--color-body);
  }

  .contact-line a {
    color: var(--color-speed);
    text-decoration: none;
  }

  .contact-line a:hover {
    text-decoration: underline;
  }

  .stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 14px;
    margin: 24px 0 8px;
  }

  .stat {
    padding: 14px 18px;
    border-radius: var(--radius-md);
    background: var(--color-surface);
    border: var(--stroke-width) solid var(--color-border-soft);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .stat b {
    font-family: var(--font-latin);
    font-size: 26px;
    line-height: 1.15;
    color: var(--color-ink);
  }

  .stat span {
    font-size: 13px;
    color: var(--color-muted);
  }

  .block {
    margin-top: 26px;
  }

  h3 {
    font-size: 20px;
    margin-bottom: 10px;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    background: var(--color-surface);
    border: var(--stroke-width) solid var(--color-border-soft);
    border-radius: var(--radius-md);
    overflow: hidden;
    font-size: 14px;
  }

  th,
  td {
    text-align: left;
    padding: 9px 12px;
    border-bottom: var(--stroke-width) solid var(--color-border-soft);
    vertical-align: top;
  }

  th {
    font-size: 13px;
    color: var(--color-muted);
    font-weight: 600;
    background: var(--color-surface-soft);
  }

  tr:last-child td {
    border-bottom: 0;
  }

  .muted {
    color: var(--color-muted);
    font-size: 12.5px;
  }

  .note {
    margin: 10px 0 0;
    font-size: 13px;
    color: var(--color-muted);
    line-height: 1.7;
  }

  code {
    font-family: var(--font-mono);
    font-size: 0.92em;
    color: var(--color-deep);
  }

  .licenses {
    margin: 0;
    padding: 14px 18px;
    list-style: none;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 24px;
    background: var(--color-surface);
    border: var(--stroke-width) solid var(--color-border-soft);
    border-radius: var(--radius-md);
  }

  .license-link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-speed);
    text-decoration: none;
    font-family: var(--font-latin);
    font-size: 14px;
    cursor: pointer;
    text-align: left;
  }

  .license-link:hover {
    text-decoration: underline;
  }

  .license-modal {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 28px;
  }

  .license-backdrop {
    position: absolute;
    inset: 0;
    border: 0;
    background: rgba(10, 20, 30, 0.55);
    cursor: zoom-out;
  }

  .license-sheet {
    position: relative;
    width: min(920px, 90vw);
    max-height: 88vh;
    display: flex;
    flex-direction: column;
    gap: 10px;
    background: var(--color-surface);
    border: var(--stroke-width) solid var(--color-border);
    border-radius: var(--radius-md);
    padding: 16px 20px 18px;
    box-shadow: var(--shadow-overlay);
  }

  .license-sheet header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .license-sheet h3 {
    margin: 0;
    font-size: 18px;
  }

  .license-close {
    border: var(--stroke-width) solid var(--color-border);
    background: var(--color-surface);
    color: var(--color-body);
    border-radius: var(--radius-sm);
    padding: 3px 12px;
    cursor: pointer;
  }

  .license-sheet pre {
    margin: 0;
    overflow: auto;
    white-space: pre-wrap;
    word-break: break-word;
    font-family: var(--font-mono);
    font-size: 13px;
    line-height: 1.55;
    color: var(--color-ink);
    background: var(--color-surface-soft);
    border: var(--stroke-width) solid var(--color-border-soft);
    border-radius: var(--radius-sm);
    padding: 12px 14px;
  }

  .license-status {
    margin: 4px 0;
    font-size: 14px;
    color: var(--color-body);
  }

  .license-error {
    color: #b42318;
  }
</style>
