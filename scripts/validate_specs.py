# -*- coding: utf-8 -*-
"""Validate M0.4 normative artifacts against tokens, schema v0.1 and license policy."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
SPEC = BASE / "规范"
TOKENS = SPEC / "tokens" / "physsim.tokens.v0.1.css"
FONTS = SPEC / "fonts" / "font-manifest-v0.1.json"
CARD = SPEC / "cards" / "实例信息卡字段与版式-v0.1.md"
AUTH = SPEC / "templates" / "学生小论文使用授权书-v0.1.md"
REGISTRY = SPEC / "templates" / "学生授权登记表-v0.1.csv"
SCHEMA = BASE / "content" / "schemas" / "manifest.v0.1.schema.json"

errors: list[str] = []
passes: list[str] = []


def err(msg: str) -> None:
    errors.append(msg)


def ok(msg: str) -> None:
    passes.append(msg)


def parse_css_vars(text: str) -> dict[str, str]:
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    return {m.group(1): re.sub(r"\s+", " ", m.group(2)).strip() for m in re.finditer(r"(--[\w-]+)\s*:\s*([^;]+);", text)}


def validate_tokens() -> None:
    if not TOKENS.exists():
        err(f"missing {TOKENS}")
        return
    css = parse_css_vars(TOKENS.read_text(encoding="utf-8"))
    expected = {
        "--canvas-aspect": "16 / 9",
        "--window-width": "1600px",
        "--window-height": "900px",
        "--window-min-width": "1280px",
        "--window-min-height": "720px",
        "--grid-columns": "12",
        "--page-margin": "40px",
        "--grid-gutter": "24px",
        "--baseline": "8px",
        "--topbar-height": "56px",
        "--card-width": "clamp(440px, 36%, 580px)",
        "--space-1": "8px",
        "--space-2": "12px",
        "--space-3": "16px",
        "--space-4": "24px",
        "--space-5": "32px",
        "--radius-sm": "8px",
        "--radius-md": "12px",
        "--stroke-width": "1px",
        "--color-speed": "#1f77b4",
        "--color-energy": "#2ca02c",
        "--color-external": "#ff7f0e",
        "--color-error": "#d62728",
        "--compact-control-min": "40px",
        "--font-size-h1": "28px",
        "--font-size-h2": "18px",
        "--font-size-lead": "17px",
        "--font-size-body": "15px",
        "--font-size-formula": "18px",
        "--font-size-caption": "14px",
        "--font-size-ui": "14.5px",
        "--font-size-meta": "14px",
    }
    for k, v in expected.items():
        if k not in css:
            err(f"token missing: {k}")
        elif css[k].lower() != v.lower():
            err(f"token {k}={css[k]!r}, expected {v!r}")
    for k, prefix in {
        "--font-title": '"PhysSim Song"',
        "--font-song": '"PhysSim Song"',
        "--font-kai": '"PhysSim Kai"',
        "--font-latin": '"PhysSim Bookman"',
        "--font-mono": '"PhysSim Mono"',
        "--font-math": '"KaTeX_Main"',
    }.items():
        if css.get(k, "").strip().lower().find(prefix.lower()) < 0:
            err(f"font token {k} must start with {prefix}")
        if "simsun" in css.get(k, "").lower() or "kaiti" in css.get(k, "").lower() or "simhei" in css.get(k, "").lower():
            err(f"font token {k} must not depend on system CJK fonts: {css.get(k)}")
    if not errors:
        ok(f"tokens: {len(css)} custom properties, layout/type/colors/fonts match spec")


def validate_fonts() -> None:
    if not FONTS.exists():
        err(f"missing {FONTS}")
        return
    data = json.loads(FONTS.read_text(encoding="utf-8"))
    policy = data["policy"]
    if data.get("schema_version") != "0.1":
        err("font manifest schema_version != 0.1")
    if policy["total_woff2_bytes_max"] != 9 * 1024 * 1024:
        err("total font budget must be 9 MiB = 9437184 bytes")
    if policy["first_screen_woff2_bytes_max"] > 512000:
        err("first-screen font budget must be <= 500 KB = 512000 bytes")
    if policy["single_slice_bytes_max"] > 307200:
        err("single slice budget must be <= 300 KB = 307200 bytes")
    if set(policy["allowlist"]) != {"OFL-1.1", "GUST-Font-License-1.0", "MIT-package"}:
        err("license allowlist changed unexpectedly")

    fams = data["families"]
    roles = [r for f in fams for r in f["role"]]
    required_roles = {"title", "body", "ui", "lead", "caption", "credit", "latin", "numeral", "meta", "code", "math"}
    if set(roles) != required_roles:
        err(f"font roles mismatch: {sorted(set(roles))}")

    by_upstream = {f["upstream_family"]: f for f in fams}
    checks = [
        ("Source Han Serif SC", "OFL-1.1", {"Source"}, True),
        ("LXGW WenKai", "OFL-1.1", {"霞鹜", "LXGW"}, True),
        ("TeX Gyre Bonum", "GUST-Font-License-1.0", set(), True),
        ("JetBrains Mono", "OFL-1.1", set(), True),
        ("KaTeX default fonts (katex npm package)", "MIT-package", set(), False),
    ]
    for upstream, lic, rfn, renamed in checks:
        f = by_upstream.get(upstream)
        if not f:
            err(f"missing font family: {upstream}")
            continue
        if f["license_id"] != lic:
            err(f"{upstream}: license {f['license_id']} != {lic}")
        if not rfn.issubset(set(f["reserved_font_names"])):
            err(f"{upstream}: reserved_font_names missing {sorted(rfn)}")
        internal = f["internal_family"]
        for bad in rfn:
            if bad.lower() in internal.lower() or bad in f.get("subset_action", ""):
                err(f"{upstream}: derived internal family/action must not use reserved name {bad}")
        if renamed and "rename" not in f["subset_action"].lower():
            err(f"{upstream}: subset_action must include rename")
        if not renamed and "no rename" not in f["subset_action"].lower():
            err(f"{upstream}: unmodified third-party font must declare no rename")
        if f["clean_reference"]["redistributable_by_default"] and not upstream.startswith("KaTeX"):
            err(f"{upstream}: clean reference must not be marked redistributable")
    for alt in data.get("alternatives", []):
        if alt["upstream_family"] == "IBM Plex Mono":
            if alt["license_id"] != "OFL-1.1" or "Plex" not in alt["reserved_font_names"]:
                err("IBM Plex Mono alternative must record OFL-1.1 and RFN Plex")
    if data.get("charset", {}).get("gb2312_hanzi") != 6763:
        err("charset.gb2312_hanzi must be 6763")
    if not errors:
        ok(f"fonts: {len(fams)} families, 11 roles, license allowlist and reserved-name handling verified; budget 9 MiB")


def validate_schema_crosscheck() -> None:
    if not SCHEMA.exists():
        err(f"missing {SCHEMA}")
        return
    schema = json.loads(SCHEMA.read_text(encoding="utf-8"))
    info = schema["definitions"]["Info"]
    need_info = {"summary", "predict", "pitfall", "formulas", "result_figures", "credits", "tools"}
    if set(info["required"]) != need_info:
        err(f"Info required fields drift: {sorted(info['required'])}")
    min_bounds = {"formulas": 1, "result_figures": 2, "credits": 1}
    for field, lo in min_bounds.items():
        p = info["properties"][field]
        if p.get("minItems") != lo or "maxItems" in p:
            err(f"Info.{field} must keep minItems={lo} and have no maxItems (unlimited explanations/figures)")
    kp = schema["properties"]["knowledge_points"]
    if kp.get("minItems") != 1 or kp.get("maxItems") != 1:
        err("knowledge_points bounds drift: expected exactly 1 primary point")
    formula_sym = schema["definitions"]["Formula"]["properties"]["symbols"]
    if formula_sym.get("minItems") != 1:
        err("Formula.symbols must require at least one symbol definition")
    card_text = CARD.read_text(encoding="utf-8") if CARD.exists() else ""
    for token in ["info.summary", "info.predict", "info.pitfall", "info.formulas", "info.result_figures", "info.credits", "info.tools", "knowledge_points"]:
        if token not in card_text:
            err(f"info-card spec does not reference manifest field {token}")
    for token in ["1600×900", "clamp(440px, 36%, 580px)", "KaTeX", "班级 + 姓名", "学号", "1280×720"]:
        if token not in card_text:
            err(f"info-card spec missing required rule keyword: {token}")
    if not errors:
        ok("info-card spec covers all Info fields and counts match manifest schema v0.1")


def validate_auth() -> None:
    if not AUTH.exists():
        err(f"missing {AUTH}")
        return
    text = AUTH.read_text(encoding="utf-8")
    for token in ["同意署名使用", "同意匿名使用", "不同意使用", "撤回", "学号", "班级 + 姓名", "班级·匿名", "不用于商业售卖", "书面"]:
        if token not in text:
            err(f"authorization template missing clause keyword: {token}")
    if not REGISTRY.exists():
        err(f"missing {REGISTRY}")
        return
    lines = [l for l in REGISTRY.read_text(encoding="utf-8-sig").splitlines() if l.strip()]
    expected_header = "class,name,display_name,anonymous,scope,evidence_ref,received_date,withdraw_date,note"
    if not lines or lines[0] != expected_header:
        err("authorization registry header mismatch")
    if len(lines) != 1:
        err("authorization registry template must contain header only; real records stay internal")
    if "student_id" in (lines[0] if lines else "").lower():
        err("authorization registry must not expose student_id")
    if not errors:
        ok("authorization template: 3 choices + withdrawal + scope verified; registry header clean")


def main() -> int:
    validate_tokens()
    validate_fonts()
    validate_schema_crosscheck()
    validate_auth()
    for p in passes:
        print("PASS " + p)
    if errors:
        for e in errors:
            print("FAIL " + e)
        print(f"RESULT: FAIL ({len(errors)} errors, {len(passes)} passed)")
        return 1
    print(f"RESULT: PASS ({len(passes)} checks)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
