# -*- coding: utf-8 -*-
"""Validate PhysSim manifest v0.1 against the generated JSON Schema and semantic rules.

Usage:
  python scripts/validate_content.py                 # validate fixtures + production manifests (if any)
  python scripts/validate_content.py --strict-complete   # release gate: require all 65 manifests
  python scripts/validate_content.py --no-fixtures       # validate production only
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import re
import sys
from pathlib import Path

from jsonschema import Draft7Validator

BASE = Path(__file__).resolve().parent.parent
SCHEMA_PATH = BASE / "content" / "schemas" / "manifest.v0.1.schema.json"
VALID_DIR = BASE / "content" / "schemas" / "examples" / "valid"
INVALID_DIR = BASE / "content" / "schemas" / "examples" / "invalid"
SIM_DIR = BASE / "content" / "simulations"
MODEL_DIR = BASE / "content" / "models"
TOPICS_CSV = BASE / "项目文档" / "data" / "simulation_topics.csv"
TEACHING_CSV = BASE / "项目文档" / "data" / "teaching_order.csv"

ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
KEY_RE = re.compile(r"^[a-z][a-z0-9_]*$")
STUDENT_ID_RE = re.compile(r"\d{6,}")
FORBIDDEN_LATEX = ("\\href", "\\url", "\\includegraphics", "\\input", "\\include", "<script")
ENGINE_CN = {
    "ode-event": "ODE+事件",
    "grid-field": "网格/场计算",
    "spectral": "谱方法",
    "particle-mc": "粒子/蒙特卡洛",
    "matrix-linear": "矩阵与线性系统",
}
LEVEL_CN = {"flagship": "旗舰", "standard": "标准"}


def load_topics() -> dict[str, dict]:
    with TOPICS_CSV.open(encoding="utf-8-sig", newline="") as f:
        return {r["title"]: r for r in csv.DictReader(f)}


def schema_errors(validator: Draft7Validator, data: dict) -> list[str]:
    errors = []
    for e in sorted(validator.iter_errors(data), key=lambda x: list(x.absolute_path)):
        path = ".".join(str(p) for p in e.absolute_path) or "(root)"
        errors.append(f"schema: {path}: {e.message}")
    return errors


def semantic_errors(d: dict, topics: dict[str, dict], allow_draft: bool = False) -> list[str]:
    errs: list[str] = []

    def err(msg: str) -> None:
        errs.append("semantic: " + msg)

    mid = d.get("model_id", "")
    iid = d.get("id", "")
    if not ID_RE.match(iid):
        err(f"id 必须为 kebab-case: {iid!r}")
    if not ID_RE.match(mid):
        err(f"model_id 必须为 kebab-case: {mid!r}")
    if not (MODEL_DIR / f"{mid}.md").exists():
        err(f"缺少模型卡 content/models/{mid}.md")

    topic = topics.get(d.get("title"))
    if not topic:
        err(f"题目名称不在总表: {d.get('title')!r}")
    else:
        if int(topic["chapter_id"]) != d.get("chapter_id"):
            err(f"chapter_id 与总表不一致: manifest={d.get('chapter_id')} table={topic['chapter_id']}")
        if topic["chapter"] != d.get("chapter"):
            err(f"chapter 与总表不一致: {d.get('chapter')} != {topic['chapter']}")
        if topic["track"] != d.get("track"):
            err(f"track 与总表不一致: {d.get('track')} != {topic['track']}")
        if topic["level"] != LEVEL_CN.get(d.get("level")):
            err(f"level 与总表不一致: {d.get('level')} != {topic['level']}")
        if topic["engine"] != ENGINE_CN.get(d.get("engine")):
            err(f"engine 与总表不一致: {d.get('engine')} != {topic['engine']}")

    kps = d.get("knowledge_points", [])
    if len(kps) != 1:
        err("knowledge_points 必须恰好 1 个主知识点(一题一知识点)")
    if any(not str(k).strip() for k in kps):
        err("knowledge_points 不得为空")

    params = d.get("params", [])
    keys: list[str] = []
    ranges: dict[str, tuple[float, float]] = {}
    for p in params:
        k = p["key"]
        if not KEY_RE.match(k):
            err(f"参数 key 非法: {k!r}")
        if k in keys:
            err(f"参数 key 重复: {k}")
        keys.append(k)
        vals = [p["min"], p["max"], p["default"]]
        if not all(isinstance(v, (int, float)) and math.isfinite(v) for v in vals):
            err(f"参数 {k} 的 min/max/default 必须为有限数")
        elif not (p["min"] < p["max"]):
            err(f"参数 {k} 必须 min < max")
        elif not (p["min"] <= p["default"] <= p["max"]):
            err(f"参数 {k} 的 default 超出 [min,max]")
        if p.get("step") is not None and not (p["step"] > 0 and math.isfinite(p["step"])):
            err(f"参数 {k} 的 step 必须为正数")
        if not p.get("unit", "").strip() or not p.get("label", "").strip():
            err(f"参数 {k} 缺少单位或标签")
        ranges[k] = (p["min"], p["max"])

    views = d.get("views", [])
    if len(set(views)) != len(views) or any(not v.strip() for v in views):
        err("views 不得重复或为空")
    view_set = set(views)

    presets = d.get("presets", [])
    pids = [p["id"] for p in presets]
    if len(set(pids)) != len(pids):
        err("preset id 重复")
    for pr in presets:
        if not ID_RE.match(pr["id"]):
            err(f"preset id 非法: {pr['id']!r}")
        for k, v in pr["params"].items():
            if k not in ranges:
                err(f"preset {pr['id']} 引用未知参数 {k}")
            elif not (ranges[k][0] <= v <= ranges[k][1]):
                err(f"preset {pr['id']} 的参数 {k}={v} 超出范围 {ranges[k]}")
            if not math.isfinite(v):
                err(f"preset {pr['id']} 的参数 {k} 非有限数")

    link = d["linkage"]
    if len(link["cursor_views"]) < 2 or len(set(link["cursor_views"])) != len(link["cursor_views"]):
        err("cursor_views 至少 2 项且不重复")
    for v in link["cursor_views"]:
        if v not in view_set:
            err(f"cursor_views 引用未声明视图: {v}")
    formula_ids = [f["id"] for f in d["info"]["formulas"]]
    if len(set(formula_ids)) != len(formula_ids):
        err("formula id 重复")
    for k, ids in link["param_formulas"].items():
        if k not in keys:
            err(f"param_formulas 引用未知参数: {k}")
        if not ids:
            err(f"param_formulas.{k} 不得为空")
        for fid in ids:
            if fid not in formula_ids:
                err(f"param_formulas.{k} 引用未知公式: {fid}")
    if not link["param_readouts"] or len(set(link["param_readouts"])) != len(link["param_readouts"]):
        err("param_readouts 必须非空且不重复")

    for f in d["info"]["formulas"]:
        if not f["id"] or not f["condition"].strip() or not f["latex"].strip():
            err(f"公式 {f.get('no')} 缺少 id/condition/latex")
        if any(tok in f["latex"].lower() for tok in FORBIDDEN_LATEX):
            err(f"公式 {f['id']} 含有禁止的链接或外部资源命令")
        syms = [s["symbol"] for s in f["symbols"]]
        if len(set(syms)) != len(syms):
            err(f"公式 {f['id']} 的符号定义重复")

    fids = [f["id"] for f in d["info"]["result_figures"]]
    if len(set(fids)) != len(fids):
        err("result_figures id 重复")
    for f in d["info"]["result_figures"]:
        if not f["caption"].strip() or not f["source"].strip():
            err(f"结果图 {f['id']} 缺少图注或来源")

    for c in d["info"]["credits"]:
        for field in ("class", "name", "role"):
            if not c[field].strip():
                err("credits 字段不得为空")
            if STUDENT_ID_RE.search(c[field]):
                err(f"credits.{field} 疑似包含学号数字串")
    for tool in d["info"]["tools"]["implementation"]:
        if not re.search(r"\d", tool):
            err(f"实现工具缺少版本号: {tool!r}")

    ver = d["verification"]
    if not (isinstance(ver["tolerance"], (int, float)) and 0 < ver["tolerance"] <= 0.1):
        err("verification.tolerance 必须在 (0, 0.1]")
    if ver.get("expected_order") is not None and not (1 <= ver["expected_order"] <= 8):
        err("verification.expected_order 必须在 1--8")
    if len(set(ver["checks"])) != len(ver["checks"]) or any(not c.strip() for c in ver["checks"]):
        err("verification.checks 不得重复或为空")
    if "analytic" in ver["checks"] and not (ver.get("analytic") or "").strip():
        err("checks 含 analytic 时必须提供 verification.analytic")

    if not allow_draft and not d.get("reviewed", False):
        err("reviewed=false：清单未经教师审定，不得进入构建产物")
    return errs


def validate_one(path: Path, validator: Draft7Validator, topics: dict[str, dict],
                 allow_draft: bool = False) -> tuple[dict | None, list[str]]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        return None, [f"json: {path.name}: {exc}"]
    errs = schema_errors(validator, data)
    if data.get("id") != path.stem:
        errs.append("file: id 必须与文件名一致: " + path.stem)
    errs += semantic_errors(data, topics, allow_draft=allow_draft)
    return data, errs


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-fixtures", action="store_true")
    ap.add_argument("--strict-complete", action="store_true")
    ap.add_argument("--allow-draft", action="store_true", help="fixtures only; production drafts still fail")
    args = ap.parse_args()

    if not SCHEMA_PATH.exists():
        print(f"FAIL schema not found: {SCHEMA_PATH}")
        return 1
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    validator = Draft7Validator(schema)
    Draft7Validator.check_schema(schema)
    topics = load_topics()
    print(f"schema: {SCHEMA_PATH.name} ({len(topics)} topics in reference table)")

    ok = True
    fixtures_checked = 0
    if not args.no_fixtures:
        for p in sorted(VALID_DIR.glob("*.json")):
            _, errs = validate_one(p, validator, topics, allow_draft=args.allow_draft)
            fixtures_checked += 1
            if errs:
                ok = False
                print(f"FAIL valid fixture {p.name}")
                for e in errs:
                    print("  - " + e)
            else:
                print(f"PASS valid fixture {p.name}")
        for p in sorted(INVALID_DIR.glob("*.json")):
            _, errs = validate_one(p, validator, topics, allow_draft=args.allow_draft)
            fixtures_checked += 1
            if not errs:
                ok = False
                print(f"FAIL invalid fixture unexpectedly passed: {p.name}")
            else:
                kinds = []
                for e in errs:
                    kinds.append(e.split(":", 1)[0])
                print(f"PASS invalid fixture {p.name} rejected ({len(errs)} errors; {', '.join(sorted(set(kinds)))})")

    production = sorted(SIM_DIR.glob("*.json")) if SIM_DIR.exists() else []
    seen_ids: set[str] = set()
    seen_titles: set[str] = set()
    for p in production:
        data, errs = validate_one(p, validator, topics)
        if data is not None:
            if data.get("id") in seen_ids:
                errs.append("semantic: id 重复: " + str(data.get("id")))
            if data.get("title") in seen_titles:
                errs.append("semantic: title 重复: " + str(data.get("title")))
            seen_ids.add(data.get("id"))
            seen_titles.add(data.get("title"))
        if errs:
            ok = False
            print(f"FAIL production {p.name}")
            for e in errs:
                print("  - " + e)
        else:
            print(f"PASS production {p.name}")

    # Teaching-order overlay: every production manifest must have exactly one
    # primary point matching the reviewed lecture sequence, and all 65 ids must
    # be present exactly once.
    if TEACHING_CSV.exists() and production:
        with TEACHING_CSV.open(encoding="utf-8-sig", newline="") as fh:
            order_rows = list(csv.DictReader(fh))
        order = {r["id"]: r for r in order_rows}
        if len(order_rows) != 65 or len(order) != 65:
            ok = False
            print(f"FAIL teaching_order: expected 65 unique ids, got rows={len(order_rows)} unique={len(order)}")
        prod_ids = []
        for p in production:
            d = json.loads(p.read_text(encoding="utf-8"))
            mid = d.get("id")
            prod_ids.append(mid)
            o = order.get(mid)
            if not o:
                ok = False
                print(f"FAIL teaching_order: missing id {mid}")
                continue
            if d.get("title") != o["title"]:
                ok = False
                print(f"FAIL teaching_order: title mismatch {mid}")
            if str(d.get("chapter_id")) != o["chapter_id"]:
                ok = False
                print(f"FAIL teaching_order: chapter mismatch {mid}")
            if d.get("knowledge_points") != [o["primary_knowledge_point"]]:
                ok = False
                print(f"FAIL teaching_order: primary knowledge point mismatch {mid}")
        missing_order = sorted(set(order) - set(prod_ids))
        if missing_order:
            ok = False
            print(f"FAIL teaching_order: manifest missing for {missing_order[:8]}")
        if ok:
            print("PASS teaching_order: 65/65 topics have one primary point and reviewed lecture order")

    if args.strict_complete:
        expected = set(topics)
        missing = sorted(expected - seen_titles)
        if len(production) != 65 or missing:
            ok = False
            print(f"FAIL strict-complete: production={len(production)}/65, missing={len(missing)}")
            for t in missing[:10]:
                print("  - missing: " + t)
        else:
            print("PASS strict-complete: 65/65 manifests cover all topics once")
    elif not production:
        print("INFO production manifests: 0 (allowed for M0.3 schema delivery; --strict-complete enables the 65-topic release gate)")
    else:
        print(f"INFO production manifests: {len(production)}/65")

    print(f"RESULT: {'PASS' if ok else 'FAIL'} (fixtures checked: {fixtures_checked})")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
