# -*- coding: utf-8 -*-
"""Optional R0 runtime verification of embedded fonts (M1.5).

Launches the built desktop executable once per route with WebView2 remote
debugging, then asks the live page:
  * which @font-face slices actually loaded (81 = 61 PhysSim + 20 KaTeX);
  * whether every visible text character is covered by a bundled face in its
    computed font stack (no generic/system fallback needed).

This is a manual Windows check, not part of scripts/ci.py; it needs a desktop
session, WebView2 and websocket-client (pip install websocket-client).

Usage:
  python scripts/verify_fonts_runtime.py
  python scripts/verify_fonts_runtime.py --exe dist/m15/PhysSimM15.exe --out 项目文档/data/m15_fonts_runtime.json
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from datetime import datetime
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
JS = r"""
(async () => {
  await document.fonts.ready;
  await new Promise(r => setTimeout(r, 5000));
  await document.fonts.ready;
  let quiet = 0;
  for (let i = 0; i < 160; i++) {
    let loading = false;
    for (const f of document.fonts) if (f.status === 'loading') loading = true;
    quiet = loading ? 0 : quiet + 1;
    if (quiet >= 3) break;
    await new Promise(r => setTimeout(r, 250));
  }
  const faces = [];
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules; } catch (e) { continue; }
    for (const rule of rules) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const fam = rule.style.getPropertyValue('font-family').trim().replace(/^["']|["']$/g, '');
      faces.push({ fam, ur: rule.style.getPropertyValue('unicode-range') || 'U+0-10FFFF' });
    }
  }
  const ranges = new Map();
  const px = (h) => parseInt(h, 16);
  for (const f of faces) {
    if (!ranges.has(f.fam)) ranges.set(f.fam, []);
    for (const part of f.ur.split(',')) {
      const m = /U\+([0-9a-f]+)(?:-([0-9a-f]+))?/i.exec(part.trim());
      if (m) ranges.get(f.fam).push([px(m[1]), m[2] ? px(m[2]) : px(m[1])]);
    }
  }
  const covered = (fam, cp) => {
    const rs = ranges.get(fam);
    if (!rs) return false;
    for (const [a, b] of rs) if (cp >= a && cp <= b) return true;
    return false;
  };
  const generic = new Set(['serif','sans-serif','monospace','system-ui','ui-serif','ui-monospace','math','emoji','cursive','fantasy']);
  const stackOf = (cs) => cs.fontFamily.split(',').map(s => s.trim().replace(/^["']|["']$/g, '')).filter(s => s && !generic.has(s.toLowerCase()));
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const uncovered = new Map();
  const stacks = new Map();
  let checked = 0, skippedHidden = 0;
  let n;
  while ((n = walker.nextNode())) {
    const txt = n.nodeValue;
    if (!txt || !txt.trim()) continue;
    const el = n.parentElement;
    if (!el) continue;
    if (el.closest('script,style,noscript,.katex-mathml')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') { skippedHidden++; continue; }
    const range = document.createRange(); range.selectNodeContents(n);
    if (range.getClientRects().length === 0) { skippedHidden++; continue; }
    const stack = stackOf(cs);
    const key = stack.slice(0, 3).join(' > ');
    stacks.set(key, (stacks.get(key) || 0) + 1);
    for (const ch of txt) {
      const cp = ch.codePointAt(0);
      if (cp <= 0x20 || cp === 0xA0 || cp === 0x200B || cp === 0x200C || cp === 0x200D || cp === 0xFEFF) continue;
      if (cp >= 0xE000 && cp <= 0xF8FF) continue;
      checked++;
      let ok = false;
      for (const fam of stack) { if (covered(fam, cp)) { ok = true; break; } }
      if (!ok) {
        const k = ch + ' U+' + cp.toString(16).toUpperCase() + ' @ ' + (el.className && typeof el.className === 'string' ? el.className.slice(0, 40) : el.tagName);
        if (!uncovered.has(k)) uncovered.set(k, { ch, cp: 'U+' + cp.toString(16).toUpperCase(), where: el.tagName + (el.className && typeof el.className === 'string' ? '.' + el.className.split(/\s+/)[0] : ''), sample: txt.trim().slice(0, 40) });
      }
    }
  }
  await document.fonts.ready;
  for (let i = 0; i < 100; i++) {
    let loading = false;
    for (const f of document.fonts) if (f.status === 'loading') loading = true;
    if (!loading) break;
    await new Promise(r => setTimeout(r, 200));
  }
  const st = {};
  for (const f of document.fonts) st[f.status] = (st[f.status] || 0) + 1;
  const loadedFamilies = new Set();
  for (const f of document.fonts) if (f.status === 'loaded') loadedFamilies.add(f.family.replace(/^["']|["']$/g, ''));
  return {
    hash: location.hash, title: document.title, readyState: document.readyState,
    loadingList: [...document.fonts].filter(f => f.status === 'loading').map(f => ({family: f.family, weight: f.weight, style: f.style})),
    fonts: { faceRules: faces.length, statuses: st, total: document.fonts.size, loadedFamilies: [...loadedFamilies].sort(),
             checkSong: document.fonts.check('14px "PhysSim Song"'), checkKai: document.fonts.check('14px "PhysSim Kai"'),
             checkLatin: document.fonts.check('14px "PhysSim Bookman"'), checkMono: document.fonts.check('14px "PhysSim Mono"') },
    visibleCharsChecked: checked, hiddenTextNodesSkipped: skippedHidden,
    visibleStacks: Object.fromEntries([...stacks.entries()].slice(0, 12)),
    uncovered: [...uncovered.values()].slice(0, 25), uncoveredCount: uncovered.size
  };
})()
"""


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def run_route(exe: Path, route: str, idx: int, profile_base: Path, timeout_s: float = 180) -> dict:
    import websocket  # imported lazily so the rest of CI never needs it

    port = 9340 + idx
    profile = profile_base / f"route{idx}"
    shutil.rmtree(profile, ignore_errors=True)
    env = os.environ.copy()
    env["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = f"--no-sandbox --remote-debugging-port={port}"
    env["WEBVIEW2_USER_DATA_FOLDER"] = str(profile)
    proc = subprocess.Popen([str(exe), "--route", route], env=env)
    ws = None
    ws_url = None
    started = time.time()
    try:
        while time.time() - started < 45 and not ws_url:
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list", timeout=2) as r:
                    for t in json.loads(r.read().decode("utf-8")):
                        if t.get("type") == "page" and t.get("webSocketDebuggerUrl"):
                            ws_url = t["webSocketDebuggerUrl"]
            except Exception:
                pass
            if not ws_url:
                time.sleep(0.5)
        if not ws_url:
            raise RuntimeError(f"{route}: no CDP page target")
        ws = websocket.create_connection(ws_url, timeout=timeout_s, suppress_origin=True)
        mid = [0]

        def ev(expr: str, await_promise: bool = True):
            mid[0] += 1
            ws.send(json.dumps({"id": mid[0], "method": "Runtime.evaluate",
                                "params": {"expression": expr, "awaitPromise": await_promise, "returnByValue": True}}))
            while True:
                m = json.loads(ws.recv())
                if m.get("id") == mid[0]:
                    if "exceptionDetails" in m.get("result", {}):
                        raise RuntimeError(f"{route}: " + json.dumps(m["result"]["exceptionDetails"], ensure_ascii=False)[:800])
                    return m.get("result", {}).get("result", {}).get("value")

        for _ in range(160):
            try:
                if ev("location.href") != "about:blank" and ev("document.readyState") == "complete":
                    break
            except Exception:
                pass
            time.sleep(0.5)
        r = ev(JS)
        if not isinstance(r, dict):
            raise RuntimeError(f"{route}: unexpected evaluation result {r!r}")
        r["route"] = route
        return r
    finally:
        if ws is not None:
            try:
                ws.close()
            except Exception:
                pass
        try:
            proc.terminate()
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        shutil.rmtree(profile, ignore_errors=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--exe", default=str(BASE / "dist" / "m15" / "PhysSimM15.exe"))
    ap.add_argument("--out", default=str(BASE / "项目文档" / "data" / "m15_fonts_runtime.json"))
    ap.add_argument("--routes", default="#/|#/chapter/1|#/topic/projectile-drag|#/topic/double-pendulum-chaos|#/about")
    args = ap.parse_args()
    exe = Path(args.exe).resolve()
    if not exe.exists():
        print(f"FAIL: executable not found: {exe}")
        return 1
    routes = [r for r in args.routes.split("|") if r]
    profile_base = BASE / "temp" / "fontcheck"
    results = []
    failed = False
    for i, route in enumerate(routes):
        r = run_route(exe, route, i, profile_base)
        results.append(r)
        st = r["fonts"]["statuses"]
        print(f"{route}: loaded={st.get('loaded', 0)} unloaded={st.get('unloaded', 0)} "
              f"loading={st.get('loading', 0)} visibleChars={r['visibleCharsChecked']} uncovered={r['uncoveredCount']}")
        if r["uncoveredCount"] or st.get("loading", 0) or st.get("error", 0):
            failed = True
            if r["uncoveredCount"]:
                print("   uncovered:", r["uncovered"][:5])
    out = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "exe": str(exe.relative_to(BASE)).replace(os.sep, "/") if exe.is_relative_to(BASE) else str(exe),
        "exe_bytes": exe.stat().st_size,
        "exe_sha256": sha256_file(exe),
        "routes": results,
    }
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("saved", out_path)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
