# -*- coding: utf-8 -*-
"""M0.2 启动基线计时脚本。

前置：ui 已构建，crates/phys-app 已以 release 构建，且
dist/m0-prototype/PhysSimM0.exe 与 WebView2Loader.dll 位于同一目录。

测量点(由应用写出到 --log 文件，外部脚本以进程启动墙钟对齐)：
  进程创建 -> MAIN_ENTRY -> WINDOW_VISIBLE -> FIRST_INTERACTIVE -> FPS(2 s)

用法：
  python scripts/bench_startup.py [--cold 10] [--warm 10] [--warmup 2]
  python scripts/bench_startup.py --exe dist/skeleton/PhysSimSkeleton.exe --out-prefix m1_startup_baseline

环境变量 PHYSSIM_WEBVIEW_ARGS 会传给 WebView2(仅本机受限环境需要，
例如 --no-sandbox)；正式参考机应保持为空，使用默认 WebView2 启动。
"""
import argparse
import csv
import json
import os
import platform
import statistics
import subprocess
import sys
import time
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
EXE = BASE / "dist" / "m0-prototype" / "PhysSimM0.exe"
DATA = BASE / "项目文档" / "data"
TMP = BASE / "temp" / "bench"


def parse_log(path: Path):
    marks = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        parts = line.split("\t")
        if len(parts) < 3:
            continue
        name, wall, elapsed = parts[0], int(parts[1]), float(parts[2])
        marks[name] = {"wall_ms": wall, "elapsed_ms": elapsed}
        if len(parts) >= 4:
            marks[name]["value"] = float(parts[3])
    return marks


def run_once(exe: Path, label: str, profile: Path, log_dir: Path):
    log = log_dir / f"{label}.log"
    if log.exists():
        log.unlink()
    env = os.environ.copy()
    env["PHYSSIM_WEBVIEW_DATA"] = str(profile)
    if env.get("PHYSSIM_WEBVIEW_ARGS"):
        env["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = env["PHYSSIM_WEBVIEW_ARGS"]
    t0 = time.time_ns()
    proc = subprocess.Popen([str(exe), "--benchmark", "--log", str(log)], env=env)
    try:
        code = proc.wait(timeout=20)
    except subprocess.TimeoutExpired:
        proc.kill()
        raise RuntimeError(f"{label}: timeout waiting for benchmark exit")
    if code != 0:
        raise RuntimeError(f"{label}: exit code {code}")
    marks = parse_log(log)
    for required in ("MAIN_ENTRY", "WINDOW_VISIBLE", "FIRST_INTERACTIVE", "FPS"):
        if required not in marks:
            raise RuntimeError(f"{label}: missing marker {required}; got {list(marks)}")

    def from_spawn(key: str) -> float:
        return (marks[key]["wall_ms"] * 1_000_000 - t0) / 1e6

    return {
        "label": label,
        "process_to_main_ms": round(from_spawn("MAIN_ENTRY"), 2),
        "spawn_to_window_visible_ms": round(from_spawn("WINDOW_VISIBLE"), 2),
        "spawn_to_interactive_ms": round(from_spawn("FIRST_INTERACTIVE"), 2),
        "main_to_visible_ms": round(marks["WINDOW_VISIBLE"]["elapsed_ms"], 2),
        "main_to_interactive_ms": round(marks["FIRST_INTERACTIVE"]["elapsed_ms"], 2),
        "interactive_first_frame_ms": round(marks["FIRST_INTERACTIVE"].get("value", 0.0), 2),
        "fps_2s": round(marks["FPS"].get("value", 0.0), 2),
    }


def summary(rows, key):
    vals = sorted(r[key] for r in rows)
    return {
        "n": len(vals),
        "min": round(vals[0], 2),
        "median": round(statistics.median(vals), 2),
        "mean": round(statistics.fmean(vals), 2),
        "max": round(vals[-1], 2),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cold", type=int, default=10)
    ap.add_argument("--warm", type=int, default=10)
    ap.add_argument("--warmup", type=int, default=2)
    ap.add_argument("--exe", default=str(EXE), help="executable to benchmark (same markers contract)")
    ap.add_argument("--out-prefix", default="m0_startup_baseline", help="output file prefix under 项目文档/data")
    args = ap.parse_args()
    exe = Path(args.exe).resolve()

    if not exe.exists():
        sys.exit(f"missing executable: {exe}")
    TMP.mkdir(parents=True, exist_ok=True)
    log_dir = TMP / "logs"
    log_dir.mkdir(exist_ok=True)

    rows = []
    # 冷：每次使用全新的 WebView2 用户数据目录
    for i in range(1, args.cold + 1):
        profile = TMP / f"profile-cold-{i:02d}"
        if profile.exists():
            import shutil
            shutil.rmtree(profile)
        rows.append(run_once(exe, f"cold-{i:02d}", profile, log_dir))
        time.sleep(2.0)

    # 热：同一 WebView2 用户数据目录，先预热，再连续测量
    warm_profile = TMP / "profile-warm"
    for i in range(args.warmup):
        run_once(exe, f"warmup-{i + 1:02d}", warm_profile, log_dir)
        time.sleep(1.0)
    for i in range(1, args.warm + 1):
        rows.append(run_once(exe, f"warm-{i:02d}", warm_profile, log_dir))
        time.sleep(1.0)

    summary_obj = {}
    for group, prefix in (("cold", "cold-"), ("warm", "warm-")):
        subset = [r for r in rows if r["label"].startswith(prefix)]
        summary_obj[group] = {
            key: summary(subset, key)
            for key in (
                "process_to_main_ms",
                "spawn_to_window_visible_ms",
                "spawn_to_interactive_ms",
                "main_to_visible_ms",
                "main_to_interactive_ms",
                "fps_2s",
            )
        }

    payload = {
        "measured_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "exe": str(exe),
        "exe_bytes": exe.stat().st_size,
        "os": platform.platform(),
        "python": platform.python_version(),
        "webview_args": os.environ.get("PHYSSIM_WEBVIEW_ARGS", ""),
        "method_note": (
            "spawn_* 以外部脚本 Popen 前的墙钟为 0 点；main_* 为应用 main 入口起的内部计时；"
            "冷启动每次使用全新 WebView2 用户数据目录，热启动复用同一目录并预热 "
            f"{args.warmup} 次。操作系统文件缓存未清空。"
        ),
        "summary": summary_obj,
        "runs": rows,
    }
    DATA.mkdir(parents=True, exist_ok=True)
    json_path = DATA / f"{args.out_prefix}.json"
    csv_path = DATA / f"{args.out_prefix}.csv"
    json_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    with csv_path.open("w", newline="", encoding="utf-8-sig") as f:
        fields = list(rows[0].keys())
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)

    for group in ("cold", "warm"):
        s = summary_obj[group]
        print(f"[{group}] n={s['spawn_to_window_visible_ms']['n']}")
        print("  落地到窗口可见(外部墙钟): median %.1f ms (min %.1f, max %.1f)" % (
            s["spawn_to_window_visible_ms"]["median"], s["spawn_to_window_visible_ms"]["min"],
            s["spawn_to_window_visible_ms"]["max"]))
        print("  启动到可交互(外部墙钟): median %.1f ms (min %.1f, max %.1f)" % (
            s["spawn_to_interactive_ms"]["median"], s["spawn_to_interactive_ms"]["min"],
            s["spawn_to_interactive_ms"]["max"]))
        print("  main→窗口可见(内部): median %.1f ms; main→可交互(内部): median %.1f ms" % (
            s["main_to_visible_ms"]["median"], s["main_to_interactive_ms"]["median"]))
        print("  帧率(2 s): median %.1f fps" % s["fps_2s"]["median"])
    print("written:", json_path)
    print("written:", csv_path)


if __name__ == "__main__":
    main()
