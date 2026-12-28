# -*- coding: utf-8 -*-
"""PhysSim M1.1 local CI gate.

Runs the checks that every merge must pass and archives a machine-readable
report under 项目文档/data/. Exit code 0 only if all selected steps pass.

Usage:
  python scripts/ci.py                 # full default gate
  python scripts/ci.py --with-app      # also build the Tauri desktop shell
  python scripts/ci.py --skip-ui-build # skip the Vite production build
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "项目文档" / "data"
UI = BASE / "ui"
PY = sys.executable

SKIP_DIRS = {
    "node_modules",
    "dist",
    "target",
    "temp",
    ".toolchain",
    ".git",
    "__pycache__",
    "gen",
    "icon",
    "icons",
}
TEXT_EXTS = {
    ".md",
    ".rs",
    ".ts",
    ".js",
    ".svelte",
    ".css",
    ".py",
    ".json",
    ".tex",
    ".csv",
    ".yml",
    ".yaml",
    ".toml",
    ".html",
}


def tracked_files():
    for root, dirs, files in os.walk(BASE):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for name in files:
            p = Path(root) / name
            if p.suffix.lower() in TEXT_EXTS:
                yield p


def check_ascii_parens() -> tuple[bool, str]:
    hits = []
    for p in tracked_files():
        try:
            text = p.read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue
        n = text.count("\uff08") + text.count("\uff09")
        if n:
            hits.append(f"{p.relative_to(BASE)}: {n}")
    if hits:
        return False, "full-width parentheses found:\n  " + "\n  ".join(hits[:20])
    return True, "no full-width parentheses in tracked text files"


def check_adapter_boundary() -> tuple[bool, str]:
    src = UI / "src"
    platform = src / "lib" / "platform"
    violations = []
    pattern = re.compile(r"@tauri-apps|__TAURI|platform/(tauri|web)")
    for p in src.rglob("*"):
        if p.suffix.lower() not in {".ts", ".svelte", ".js"}:
            continue
        if platform in p.parents:
            continue
        text = p.read_text(encoding="utf-8")
        for i, line in enumerate(text.splitlines(), 1):
            if pattern.search(line):
                violations.append(f"{p.relative_to(BASE)}:{i}: {line.strip()[:100]}")
    if violations:
        return False, "Tauri APIs used outside platform adapter:\n  " + "\n  ".join(violations[:20])
    required = ["types.ts", "tauri.ts", "web.ts", "index.ts"]
    missing = [name for name in required if not (platform / name).exists()]
    if missing:
        return False, "missing adapter files: " + ", ".join(missing)
    return True, "shared UI only imports platform adapter; tauri.ts is the sole Tauri boundary"


def check_no_hardcoded_fonts() -> tuple[bool, str]:
    """Components and routes must use token variables, not raw font-family names."""
    hits = []
    decl = re.compile(r"font-family\s*:\s*([^;}\n]+)")
    for p in (UI / "src").rglob("*"):
        if p.suffix.lower() not in {".css", ".svelte"}:
            continue
        if p.name == "fonts.generated.css":
            # Generated @font-face declarations are the one place raw family
            # names belong; check_theme_tokens validates them against tokens.
            continue
        for i, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
            for m in decl.finditer(line):
                if not m.group(1).strip().startswith("var("):
                    hits.append(f"{p.relative_to(BASE)}:{i}: {line.strip()[:90]}")
    if hits:
        return False, "font-family must use a --font-* token:\n  " + "\n  ".join(hits[:20])
    return True, "component styles reference --font-* tokens only"


def check_result_figures() -> tuple[bool, str]:
    """Every production manifest's result_figures must have a rendered PNG."""
    sim_dir = BASE / "content" / "simulations"
    fig_root = UI / "public" / "figures"
    manifests = sorted(sim_dir.glob("*.json"))
    if not manifests:
        return False, "no production manifests found"
    missing = []
    total = 0
    for mp in manifests:
        data = json.loads(mp.read_text(encoding="utf-8"))
        for rf in data["info"]["result_figures"]:
            total += 1
            img = fig_root / data["id"] / f"{rf['id']}.png"
            if not img.exists() or img.stat().st_size < 2000:
                missing.append(f"{data['id']}/{rf['id']}.png")
    if missing:
        return False, f"missing or tiny result figures: {', '.join(missing)}"
    return True, f"{total} result figure PNGs present for {len(manifests)} manifests"


def check_katex_build_only() -> tuple[bool, str]:
    """Formulas are prerendered at build time; the UI bundle must not import KaTeX JS."""
    hits = []
    pat = re.compile(r"(from\s+[\"']katex[\"']|require\([\"']katex[\"']\)|import\([\"']katex[\"']\))")
    for p in (UI / "src").rglob("*"):
        if p.suffix.lower() not in {".ts", ".js", ".svelte"}:
            continue
        for i, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
            if pat.search(line) and "katex.min.css" not in line:
                hits.append(f"{p.relative_to(BASE)}:{i}: {line.strip()[:100]}")
    if hits:
        return False, "runtime KaTeX import found (use content/generated/formulas.json):\n  " + "\n  ".join(hits[:20])
    return True, "UI imports no KaTeX JS; formulas are read from build-time prerender"


def parse_css_vars(text: str) -> dict[str, str]:
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    return {m.group(1): re.sub(r"\s+", " ", m.group(2)).strip()
            for m in re.finditer(r"(--[\w-]+)\s*:\s*([^;]+);", text)}


def check_theme_tokens() -> tuple[bool, str]:
    """M1.5: token font roles, embedded @font-face slices and imports must agree."""
    tokens_path = BASE / "规范" / "tokens" / "physsim.tokens.v0.1.css"
    gen_path = BASE / "assets" / "fonts" / "fonts.generated.json"
    css_path = UI / "src" / "styles" / "fonts.generated.css"
    main_path = UI / "src" / "main.ts"
    errors: list[str] = []
    for p in (tokens_path, gen_path, css_path, main_path):
        if not p.exists():
            errors.append(f"missing {p.relative_to(BASE)}")
    if errors:
        return False, "\n".join(errors)

    main_ts = main_path.read_text(encoding="utf-8")
    for imp in ("@tokens/physsim.tokens.v0.1.css", "./styles/fonts.generated.css", "katex/dist/katex.min.css"):
        if imp not in main_ts:
            errors.append(f"ui/src/main.ts does not import {imp}")

    tokens = parse_css_vars(tokens_path.read_text(encoding="utf-8"))
    generated = json.loads(gen_path.read_text(encoding="utf-8"))
    gen_families = {f["css_family"] for f in generated["families"]}
    css = css_path.read_text(encoding="utf-8")
    declared = set(re.findall(r'font-family:\s*"([^"]+)"', css))
    if declared != gen_families:
        errors.append(f"@font-face families {sorted(declared)} != generated manifest families {sorted(gen_families)}")
    faces = css.count("@font-face")
    slices = sum(len(f["slices"]) for f in generated["families"])
    if faces != slices:
        errors.append(f"@font-face count {faces} != generated slice count {slices}")
    if css.count("font-display: block") != faces:
        errors.append("every @font-face must declare font-display: block")

    primary = {
        "--font-title": "PhysSim Song",
        "--font-song": "PhysSim Song",
        "--font-kai": "PhysSim Kai",
        "--font-latin": "PhysSim Bookman",
        "--font-mono": "PhysSim Mono",
        "--font-math": "KaTeX_Main",
    }
    generic = {"serif", "sans-serif", "monospace", "system-ui"}
    for token, want in primary.items():
        value = tokens.get(token)
        if not value:
            errors.append(f"font token missing: {token}")
            continue
        families = re.findall(r'"([^"]+)"', value)
        bare = [p.strip() for p in value.split(",") if p.strip() and not p.strip().startswith('"')]
        if not families or families[0] != want:
            errors.append(f"{token} must lead with {want!r} (got {value!r})")
        for name in families:
            if name.startswith("KaTeX_"):
                continue
            if name not in gen_families:
                errors.append(f"{token} references unbundled family {name!r}")
        for name in bare:
            if name not in generic:
                errors.append(f"{token} references unbundled/system family {name!r}")

    used: set[str] = set()
    for p in (UI / "src").rglob("*"):
        if p.suffix.lower() not in {".svelte", ".css", ".ts"} or p.name == "fonts.generated.css":
            continue
        used |= set(re.findall(r"var\((--font-[\w-]+)", p.read_text(encoding="utf-8")))
    undefined = sorted(t for t in used if t not in tokens)
    if undefined:
        errors.append("used font tokens not defined in tokens CSS: " + ", ".join(undefined))
    if errors:
        return False, "theme token drift:\n  " + "\n  ".join(errors[:20])
    return True, (f"6 --font-* tokens map to {len(gen_families)} embedded families / {faces} slices; "
                  f"main.ts imports tokens+fonts; {len(used)} used font tokens all defined")


def run(cmd: list[str], cwd: Path = BASE, timeout: int = 900) -> tuple[bool, str]:
    printable = " ".join(cmd)
    env = os.environ.copy()
    env.setdefault("PYTHONIOENCODING", "utf-8")
    try:
        proc = subprocess.run(
            cmd,
            cwd=str(cwd),
            env=env,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
        )
    except FileNotFoundError:
        return False, f"command not found: {cmd[0]}"
    except subprocess.TimeoutExpired:
        return False, f"timeout after {timeout}s: {printable}"
    tail = (proc.stdout or "") + ("\n" + proc.stderr if proc.stderr else "")
    tail = tail.strip()
    if len(tail) > 3000:
        tail = tail[-3000:]
    return proc.returncode == 0, tail or f"(exit {proc.returncode})"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--with-app", action="store_true", help="build crates/phys-app in release")
    ap.add_argument("--skip-ui-build", action="store_true")
    args = ap.parse_args()

    results = []
    started = time.time()

    def record(name: str, ok: bool, detail: str, cmd: str = ""):
        results.append({"name": name, "ok": ok, "cmd": cmd, "detail": detail})
        mark = "PASS" if ok else "FAIL"
        first = detail.splitlines()[0] if detail else ""
        print(f"[{mark}] {name}: {first}")
        if not ok:
            print(detail)

    ok, detail = check_ascii_parens()
    record("ascii_parentheses", ok, detail)

    ok, detail = check_adapter_boundary()
    record("adapter_boundary", ok, detail)

    ok, detail = check_no_hardcoded_fonts()
    record("font_tokens_only", ok, detail)

    ok, detail = check_result_figures()
    record("result_figures_present", ok, detail)

    ok, detail = check_katex_build_only()
    record("katex_build_only", ok, detail)

    node = shutil.which("node")
    prerender_cmd = [node, "scripts/prerender_formulas.mjs", "--check"] if node else None
    if prerender_cmd:
        ok, detail = run(prerender_cmd)
        record("formula_prerender_fresh", ok, detail, "node scripts/prerender_formulas.mjs --check")
    else:
        record("formula_prerender_fresh", False, "node not found in PATH")

    for name, cmd in [
        ("catalog_freshness", [PY, "scripts/build_catalog.py", "--check"]),
        ("content_validation", [PY, "scripts/validate_content.py"]),
        ("x1_info_completeness", [PY, "scripts/audit_x1.py", "--check"]),
        ("spec_validation", [PY, "scripts/validate_specs.py"]),
        ("font_coverage_budget", [PY, "scripts/build_fonts.py", "--check"]),
        ("asset_credits", [PY, "scripts/validate_assets.py"]),
    ]:
        ok, detail = run(cmd)
        record(name, ok, detail, " ".join(cmd))

    ok, detail = check_theme_tokens()
    record("theme_tokens_applied", ok, detail)

    cargo = shutil.which("cargo")
    if not cargo:
        record("rust_core_tests", False, "cargo not found in PATH; set CARGO_HOME/PATH as in README")
    else:
        cmd = [cargo, "test", "--release", "-p", "phys-core", "-p", "phys-schema"]
        ok, detail = run(cmd)
        record("rust_core_tests", ok, detail, "cargo test --release -p phys-core -p phys-schema")

    npm = shutil.which("npm")
    if not npm:
        record("ui_steps", False, "npm not found in PATH")
    else:
        if not (UI / "node_modules").exists():
            ok, detail = run([npm, "ci", "--no-audit", "--no-fund"], cwd=UI, timeout=600)
            record("npm_ci", ok, detail, "npm ci")
        for name, npm_args in [
            ("ui_typecheck", ["run", "check"]),
            ("ui_unit_tests", ["test"]),
        ]:
            ok, detail = run([npm, *npm_args], cwd=UI)
            record(name, ok, detail, "npm " + " ".join(npm_args))
        if not args.skip_ui_build:
            ok, detail = run([npm, "run", "build"], cwd=UI)
            record("ui_build", ok, detail, "npm run build")

    if args.with_app:
        if not cargo:
            record("app_build", False, "cargo not found in PATH")
        else:
            ok, detail = run([cargo, "build", "-p", "phys-app", "--release"], timeout=1200)
            record("app_build", ok, detail, "cargo build -p phys-app --release")

    elapsed = round(time.time() - started, 2)
    passed = sum(1 for r in results if r["ok"])
    total = len(results)
    summary = f"CI gate {'PASS' if passed == total else 'FAIL'}: {passed}/{total} checks in {elapsed}s"
    lines = [
        f"PhysSim local CI report",
        f"generated_at: {datetime.now():%Y-%m-%d %H:%M:%S}",
        f"python: {sys.version.split()[0]}",
        f"summary: {summary}",
        "",
    ]
    for r in results:
        lines.append(f"[{'PASS' if r['ok'] else 'FAIL'}] {r['name']} ({r['cmd'] or 'built-in'})")
        for ln in r["detail"].splitlines()[-25:]:
            lines.append("    " + ln)
        lines.append("")

    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / "m1_ci_report.txt").write_text("\n".join(lines), encoding="utf-8")
    (DATA / "m1_ci_report.json").write_text(
        json.dumps(
            {
                "generated_at": datetime.now().isoformat(timespec="seconds"),
                "elapsed_s": elapsed,
                "passed": passed,
                "total": total,
                "results": results,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    print(summary)
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(main())
