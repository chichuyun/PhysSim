# -*- coding: utf-8 -*-
"""Verify that every chapter page renders the reviewed teaching order and single primary point."""
from __future__ import annotations
import argparse, base64, json, os, shutil, subprocess, sys, time, urllib.request
from pathlib import Path
import websocket

BASE = Path(__file__).resolve().parent.parent


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--exe", default="dist/teaching/PhysSimTeaching.exe")
    ap.add_argument("--out", default="项目文档/data/teaching_order_runtime.json")
    args = ap.parse_args()
    exe = (BASE / args.exe).resolve()
    catalog = json.loads((BASE / "content" / "catalog.json").read_text(encoding="utf-8"))
    figdir = BASE / "项目文档" / "figs" / "teaching_order"
    figdir.mkdir(parents=True, exist_ok=True)
    results = []
    for ch in catalog["chapters"]:
        cid = ch["id"]
        port = 9570 + cid
        profile = BASE / "temp" / "teachshots" / f"chapter{cid}"
        shutil.rmtree(profile, ignore_errors=True)
        env = os.environ.copy()
        env["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = f"--no-sandbox --remote-debugging-port={port}"
        env["WEBVIEW2_USER_DATA_FOLDER"] = str(profile)
        proc = subprocess.Popen([str(exe), "--route", f"#/chapter/{cid}"], env=env)
        ws = None
        try:
            ws_url = None
            t0 = time.time()
            while time.time() - t0 < 30 and not ws_url:
                try:
                    with urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list", timeout=2) as r:
                        ws_url = next(t["webSocketDebuggerUrl"] for t in json.loads(r.read().decode()) if t.get("type") == "page")
                except Exception:
                    time.sleep(.2)
            if not ws_url:
                raise RuntimeError(f"no CDP for chapter {cid}")
            ws = websocket.create_connection(ws_url, timeout=60, suppress_origin=True)
            mid = [0]
            def send(method, params=None):
                mid[0] += 1
                ws.send(json.dumps({"id": mid[0], "method": method, "params": params or {}}))
                while True:
                    m = json.loads(ws.recv())
                    if m.get("id") == mid[0]:
                        if "error" in m:
                            raise RuntimeError(str(m["error"]))
                        return m.get("result", {})
            def ev(expr):
                for attempt in range(20):
                    try:
                        r = send("Runtime.evaluate", {"expression": expr, "awaitPromise": True, "returnByValue": True})
                        if "exceptionDetails" in r:
                            raise RuntimeError(str(r["exceptionDetails"])[:500])
                        return r.get("result", {}).get("value")
                    except Exception:
                        if attempt == 19:
                            raise
                        time.sleep(.3)
            actual = ev("""(async()=>{for(let i=0;i<100;i++){if(document.querySelectorAll('.topic h3').length)break;await new Promise(r=>setTimeout(r,100));}await new Promise(r=>setTimeout(r,300));return [...document.querySelectorAll('.topic')].map(x=>({num:(x.querySelector('.num')?.textContent||'').trim(),title:(x.querySelector('h3')?.textContent||'').trim(),role:(x.querySelector('.tag.role')?.textContent||'').trim(),point:(x.querySelector('.topic-kp')?.textContent||'').trim(),teach:(x.querySelector('.topic-teach')?.textContent||'').replace(/\\s+/g,' ').trim()}));})()""")
            exp = [{"num": f"{t['teaching_order']:02d}", "title": t["title"], "role": t["teaching_role"], "point": t["knowledge_points"]} for t in ch["topics"]]
            ok = len(actual) == len(exp) and all(a["num"] == e["num"] and a["title"] == e["title"] and a["role"] == e["role"] and a["point"] == e["point"] for a, e in zip(actual, exp))
            ok = ok and all(("对应知识点" in a["teach"]) or ("建议安排" in a["teach"] and "学完" in a["teach"]) for a in actual)
            shot = send("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": False})
            (figdir / f"chapter{cid}.png").write_bytes(base64.b64decode(shot["data"]))
            if not ok:
                for i, (a, e) in enumerate(zip(actual, exp)):
                    if any(a[k] != e[k] for k in ("num", "title", "role", "point")):
                        print("DIFF", cid, i, "actual", a, "expected", e, flush=True)
                print("TEACH_SAMPLE", [a["teach"] for a in actual][:2], flush=True)
            results.append({"chapter_id": cid, "chapter": ch["name"], "ok": ok, "rendered_count": len(actual), "expected_count": len(exp), "actual": actual})
            print("PASS" if ok else "FAIL", cid, ch["name"], len(actual), [a["role"][0] for a in actual])
        finally:
            if ws is not None:
                try: ws.close()
                except Exception: pass
            try:
                proc.terminate(); proc.wait(timeout=5)
            except Exception:
                try: proc.kill()
                except Exception: pass
            shutil.rmtree(profile, ignore_errors=True)
    report = {"all_ok": all(r["ok"] for r in results), "chapters": results}
    (BASE / args.out).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0 if report["all_ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
