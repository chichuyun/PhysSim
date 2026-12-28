<script lang="ts">
  import { onMount } from "svelte";
  import catalog from "@content/catalog.json";
  import Home from "./routes/Home.svelte";
  import Chapter from "./routes/Chapter.svelte";
  import Instance from "./routes/Instance.svelte";
  import About from "./routes/About.svelte";
  import InfoCardPrint from "./components/InfoCardPrint.svelte";
  import { manifestById, manifests } from "./lib/content/registry";
  import { getPlatform } from "./lib/platform";

  type Route = { name: "home" } | { name: "chapter"; id: number } | { name: "topic"; id: string } | { name: "about" };

  function parseRoute(hash: string): Route {
    if (/^#\/about\b/.test(hash)) return { name: "about" };
    const mc = hash.match(/^#\/chapter\/(\d+)/);
    if (mc) return { name: "chapter", id: Number(mc[1]) };
    const mt = hash.match(/^#\/topic\/([a-z0-9-]+)/);
    if (mt) return { name: "topic", id: mt[1] };
    return { name: "home" };
  }

  function initialRoute(): Route {
    if (typeof window === "undefined") return { name: "home" };
    if (window.__PHYSSIM_INITIAL_HASH__) return parseRoute(window.__PHYSSIM_INITIAL_HASH__);
    return parseRoute(window.location.hash);
  }

  const platform = getPlatform();
  let route = $state<Route>(initialRoute());
  let isFullscreen = $state(false);
  let fsBusy = false;

  function openTopic(id: string) {
    window.location.hash = `#/topic/${id}`;
  }

  function openChapter(id: number) {
    window.location.hash = `#/chapter/${id}`;
  }

  function goHome() {
    window.location.hash = "#/";
  }

  function openAbout() {
    window.location.hash = "#/about";
  }

  async function toggleFullscreen() {
    if (fsBusy) return;
    fsBusy = true;
    try {
      const next = !isFullscreen;
      await platform.setFullscreen(next);
      isFullscreen = await platform.isFullscreen();
    } catch {
      // Keep the previous state if the shell rejects the request.
    } finally {
      fsBusy = false;
    }
  }

  async function exitFullscreen() {
    if (!isFullscreen || fsBusy) return;
    fsBusy = true;
    try {
      await platform.setFullscreen(false);
      isFullscreen = await platform.isFullscreen();
    } catch {
      // ignore
    } finally {
      fsBusy = false;
    }
  }

  onMount(() => {
    const onHash = () => {
      route = parseRoute(window.location.hash);
    };
    window.addEventListener("hashchange", onHash);

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isFullscreen) void exitFullscreen();
    };
    window.addEventListener("keydown", onKey);

    const syncFs = async () => {
      try {
        const cur = await platform.isFullscreen();
        if (cur !== isFullscreen) isFullscreen = cur;
      } catch {
        // ignore
      }
    };
    void syncFs();
    const fsTimer = window.setInterval(syncFs, 600);

    // Startup benchmark hooks (moved from the removed self-check page):
    // first frame -> report_ready, then 2 s of frame counting -> report_stats.
    let benchRaf = 0;
    let benchStart: number | null = null;
    let benchFrames = 0;
    let benchReady = false;
    const benchLoop = (ts: number) => {
      if (!benchReady) {
        benchReady = true;
        platform.benchReady?.(performance.now());
      }
      if (benchStart === null) benchStart = ts;
      benchFrames += 1;
      if (ts - benchStart >= 2000) {
        platform.benchStats?.(benchFrames, ts - benchStart);
        return;
      }
      benchRaf = requestAnimationFrame(benchLoop);
    };
    if (window.__PHYSSIM_BENCH__) benchRaf = requestAnimationFrame(benchLoop);

    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("keydown", onKey);
      window.clearInterval(fsTimer);
      cancelAnimationFrame(benchRaf);
    };
  });
</script>

<div class="shell app-shell">
  <header class="topbar">
    <div class="brand">
      <img class="mark" src="./brand/physsim-mark.svg" alt="" width="30" height="30" />
      <div>
        <div class="kicker">西安航空学院 · PhysSim 大学物理交互式仿真</div>
        <h1>物理仿真工作台</h1>
      </div>
    </div>

    <nav aria-label="主导航">
      <button class={{ active: route.name === "home" }} type="button" onclick={goHome}>全部章节</button>
      <button class={{ active: route.name === "about" }} type="button" onclick={openAbout}>字体与许可</button>
    </nav>

    <div class="meta">
      <span class="badge">教学序 · {manifests.length}/{catalog.total} 个</span>
      <span class="badge">平台:{platform.kind === "tauri" ? "桌面" : "浏览器"}</span>
      <button class="ghost" type="button" title="再次点击或按 Esc 退出全屏" onclick={() => void toggleFullscreen()}>
        {isFullscreen ? "退出全屏" : "全屏"}
      </button>
    </div>
  </header>

  <main>
    {#if route.name === "chapter"}
      <Chapter chapterId={route.id} onBack={goHome} onOpenTopic={openTopic} />
    {:else if route.name === "topic"}
      {#key route.id}
        <Instance manifestId={route.id} />
      {/key}
    {:else if route.name === "about"}
      <About onBack={goHome} />
    {:else}
      <Home onOpenChapter={openChapter} />
    {/if}
  </main>
</div>

{#if route.name === "topic" && manifestById(route.id)}
  <div class="print-sheet app-print">
    <InfoCardPrint manifest={manifestById(route.id)!} />
  </div>
{/if}

<style>
  .print-sheet {
    display: none;
  }

  .shell {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--color-bg);
  }

  .topbar {
    height: var(--topbar-height);
    flex: 0 0 var(--topbar-height);
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding: 0 var(--page-margin);
    background: var(--color-surface);
    border-bottom: var(--stroke-width) solid var(--color-border);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 280px;
  }

  .mark {
    display: block;
    flex: 0 0 auto;
    width: 30px;
    height: 30px;
    border-radius: 7px;
  }

  .kicker {
    font-size: var(--font-size-meta);
    color: var(--color-muted);
    font-family: var(--font-latin);
    letter-spacing: 0.02em;
  }

  h1 {
    font-size: 18px;
    line-height: 1.25;
    font-weight: var(--font-weight-h2);
  }

  nav {
    display: flex;
    gap: var(--space-1);
    margin-left: auto;
  }

  nav button,
  .ghost {
    min-height: 32px;
    padding: 0 var(--space-3);
    border: var(--stroke-width) solid transparent;
    border-radius: var(--radius-sm);
    background: transparent;
    font-size: var(--font-size-ui);
    font-weight: var(--font-weight-ui);
    cursor: pointer;
    color: var(--color-body);
  }

  nav button:hover,
  .ghost:hover {
    background: var(--color-surface-soft);
  }

  nav button.active {
    color: var(--color-deep);
    background: var(--color-surface-soft);
    border-color: var(--color-border);
  }

  .meta {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }

  .badge {
    padding: 3px var(--space-1);
    border-radius: var(--radius-sm);
    background: var(--color-surface-soft);
    color: var(--color-muted);
    font-size: var(--font-size-meta);
    white-space: nowrap;
  }

  main {
    flex: 1 1 auto;
    min-height: 0;
  }
</style>
