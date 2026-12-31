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
    <div class="eyebrow">字体、许可、工具与致谢</div>
    <h2>随包内嵌字体与许可 · 工具汇总</h2>
    <p class="lead">
      本发行版使用的开源字体全部列在下表，并以 WOFF2 子集随包内嵌，运行期不访问网络；数学公式使用 KaTeX 字体。
      每张切片由 <code>unicode-range</code> 声明覆盖范围，浏览器只加载当前页面用到的切片。
      下方同时汇总全部仿真实验使用的软件工具，并向这些开源项目及其维护者致谢。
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

  <section class="block" aria-label="全部实验使用的工具汇总与致谢">
    <h3>全部实验使用的工具汇总与致谢</h3>
    <table class="tools-table">
      <thead>
        <tr>
          <th>类别</th>
          <th>工具与版本</th>
          <th>在仿真实验中的用途</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><b>数值内核</b></td>
          <td><b>phys-core 0.1.0</b> <span class="muted">Rust edition 2021</span></td>
          <td>全部实验的常微分方程/事件积分、矩阵与谱方法、有限差分与网格场、蒙特卡洛及分子动力学核心计算。感谢 Rust 语言社区与 phys-core 数值实现的贡献者。</td>
        </tr>
        <tr>
          <td><b>桌面容器</b></td>
          <td><b>Tauri 2.13.1</b> <span class="muted">@tauri-apps/api 2.13.0</span></td>
          <td>单文件桌面封装、前后端命令桥接与本地资源加载。感谢 Tauri 团队及 WebView2 运行时。</td>
        </tr>
        <tr>
          <td><b>交互界面</b></td>
          <td><b>Svelte 5.63.0</b> <span class="muted">TypeScript 5.9.3 · Vite 7.3.8</span></td>
          <td>参数面板、信息卡、状态联动与响应式布局；TypeScript 与 Vite 负责类型检查与前端构建。感谢 Svelte、TypeScript 与 Vite 团队。</td>
        </tr>
        <tr>
          <td><b>二维绘制</b></td>
          <td><b>Canvas 2D</b> <span class="muted">自研渲染器</span></td>
          <td>二维动画、场图、轨迹、曲线图、读数标签与行内公式的逐帧绘制。感谢浏览器 Canvas 2D 标准及所有测试反馈者的改进建议。</td>
        </tr>
        <tr>
          <td><b>三维场景</b></td>
          <td><b>Three.js 0.188.0</b> <span class="muted">WebGL</span></td>
          <td>三维器件、场线与粒子轨迹建模、光照材质与交互视角（16 个三维实验页面）。感谢 Three.js 作者与 WebGL 生态社区。</td>
        </tr>
        <tr>
          <td><b>公式排版</b></td>
          <td><b>KaTeX 0.16.22</b> <span class="muted">MIT</span></td>
          <td>关键公式预渲染、数学字体与行内公式字形的排版基础。感谢 KaTeX 项目及 Donald Knuth 的 TeX 排版体系。</td>
        </tr>
        <tr>
          <td><b>结果图生成</b></td>
          <td><b>Python 3.14.7</b> <span class="muted">NumPy 2.4.6 · Matplotlib 3.11.0</span></td>
          <td>离线生成并校验各实验的曲线图、相图、场分布与结果图。感谢 Python、NumPy 与 Matplotlib 社区。</td>
        </tr>
        <tr>
          <td><b>字体与资产</b></td>
          <td><b>fontTools 4.63.0</b> <span class="muted">brotlicffi 1.2.0.1</span></td>
          <td>将开源字体按字符覆盖范围切分为 WOFF2 子集并生成校验清单。感谢 fontTools、brotlicffi 及本页所列字体上游项目。</td>
        </tr>
        <tr>
          <td><b>构建与测试</b></td>
          <td><b>Vitest 3.2.7</b> <span class="muted">Ajv 8.21.0 · serde 1.0.230 · serde_json 1.0.157</span></td>
          <td>单元测试、JSON Schema 清单校验与 Rust 端数据序列化。感谢 Vitest、Ajv 与 Serde 项目的贡献者。</td>
        </tr>
      </tbody>
    </table>
    <p class="note">
      谨向以上所有开源工具、字体与标准项目的作者和维护者致以诚挚感谢。PhysSim 以 GPL-3.0-or-later 发布，各第三方组件仍遵循其各自的许可协议；没有这些开放工具与知识共享，全部仿真实验的建模、可视化、排版与发布都难以完成。
    </p>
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

  .tools-table th:first-child,
  .tools-table td:first-child {
    white-space: nowrap;
    min-width: 6.5em;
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
