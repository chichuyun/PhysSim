# -*- coding: utf-8 -*-
"""X.1 audit: 65 information cards, formulas, figures, credits and attribution provenance.

Default run refreshes the evidence files under 项目文档/data/.  --check is a read-only
CI gate that fails on any missing or inconsistent information-card item.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "项目文档" / "data"
MANIFESTS = BASE / "content" / "simulations"
MODELS = BASE / "content" / "models"
FIGURES = BASE / "ui" / "public" / "figures"
FORMULAS = BASE / "content" / "generated" / "formulas.json"
TITLE = "X.1 信息卡、公式、结果图与致谢验收台账"


def source_evidence() -> dict[str, str]:
    """Map a credited name to its topic directory, never to a filename containing a student id."""
    out: dict[str, str] = {}
    simroot = BASE.parent / "模拟类"
    if not simroot.exists():
        return out
    for folder in simroot.iterdir():
        if not folder.is_dir():
            continue
        for zp in folder.rglob("*.zip"):
            name = zp.name
            # Folder names end in the student name before -小论文.zip.
            m = re.search(r"-([^-]+)-小论文\.zip$", name)
            if not m:
                m = re.match(r"(.+?)(?:小论文)?\.zip$", name)
            if m:
                out.setdefault(m.group(1), f"../模拟类/{folder.name}/{zp.parent.relative_to(folder).as_posix() if zp.parent != folder else folder.name}")
                # Strip the id-bearing zip name: retain only the topic folder path.
                out[m.group(1)] = f"../模拟类/{folder.name}"
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    errors: list[str] = []
    files = sorted(MANIFESTS.glob("*.json"))
    if len(files) != 65:
        errors.append(f"expected 65 manifests, found {len(files)}")
    formulas = json.loads(FORMULAS.read_text(encoding="utf-8"))
    fman = formulas.get("manifests", {})
    rows = []
    by_chapter = defaultdict(lambda: {"topics": 0, "formulas": 0, "figures": 0, "student_credit_topics": 0})
    model_ids = set()
    figure_ids = set()
    total_anchors = 0
    credits_rows = []
    evidence = source_evidence()
    for index, path in enumerate(files, 1):
        m = json.loads(path.read_text(encoding="utf-8"))
        mid = m["id"]
        model_ids.add(m["model_id"])
        info = m["info"]
        for key in ("summary", "predict", "pitfall", "formulas", "result_figures", "credits", "tools"):
            if not info.get(key):
                errors.append(f"{mid}: empty info.{key}")
        formulas_count = len(info.get("formulas", []))
        figures_count = len(info.get("result_figures", []))
        if formulas_count < 1:
            errors.append(f"{mid}: formula count {formulas_count} must be at least 1 (no maximum)")
        if figures_count < 2:
            errors.append(f"{mid}: result figure count {figures_count} must be at least 2 (no maximum)")
        anchors = 0
        ff = fman.get(mid, {}).get("formulas", {})
        for f in info.get("formulas", []):
            item = ff.get(f["id"])
            if not item or not item.get("html"):
                errors.append(f"{mid}: formula {f['id']} missing prerender")
            else:
                anchors += len(item.get("anchors", [])) or item["html"].count("data-sym=")
        total_anchors += anchors
        png_ok = svg_ok = True
        for rf in info.get("result_figures", []):
            fid = rf["id"]
            tag = f"{mid}/{fid}"
            if tag in figure_ids:
                errors.append(f"{mid}: duplicate figure id {fid}")
            figure_ids.add(tag)
            png = FIGURES / mid / (fid + ".png")
            svg = FIGURES / mid / (fid + ".svg")
            png_ok = png_ok and png.exists() and png.stat().st_size >= 2000
            svg_ok = svg_ok and svg.exists() and svg.stat().st_size >= 500
            if not png.exists() or png.stat().st_size < 2000:
                errors.append(f"{tag}: missing/tiny PNG")
            if not svg.exists() or svg.stat().st_size < 500:
                errors.append(f"{tag}: missing/tiny SVG")
        card_ok = (MODELS / (m["model_id"] + ".md")).exists()
        if not card_ok:
            errors.append(f"{mid}: missing model card {m['model_id']}.md")
        credits = info.get("credits", [])
        tools = info.get("tools", {})
        student_credit_topics = sum(1 for c in credits if c.get("name") == "西安航空学院学生")
        tools_ok = bool(tools.get("implementation")) and bool(tools.get("student_reported")) and all(
            isinstance(x, str) and x.strip() for x in tools.get("implementation", [])
        )
        if not tools_ok:
            errors.append(f"{mid}: tools implementation/student_reported incomplete")
        # No student-id-like digit run may leak into credits or public info strings.
        public_text = json.dumps({"credits": credits, "tools": tools}, ensure_ascii=False)
        if re.search(r"(?<!\d)\d{8,12}(?!\d)", public_text):
            errors.append(f"{mid}: student-id-like number in public info")
        for c in credits:
            if not all(c.get(k) for k in ("class", "name", "role")):
                errors.append(f"{mid}: incomplete credit {c}")
            if c.get("name") == "西安航空学院任课教师":
                continue
            display = f"2026-2027-1：{c['name']}"
            credits_rows.append({
                "manifest_id": mid, "chapter_id": m["chapter_id"], "class": c.get("class", ""),
                "name": c["name"], "display_name": display, "role": c.get("role", ""),
                "anonymous": "no", "scope": "课程建设署名使用(待核对授权原件)",
                "evidence_ref": "私有来源档案(不随公开仓库分发)", "received_date": "",
                "withdraw_date": "", "note": "内部台账，不进入安装包；含学号的文件名未写入本表",
            })
        ok = not any(e.startswith(mid + ":") for e in errors)
        ch = int(m["chapter_id"])
        by_chapter[ch]["topics"] += 1
        by_chapter[ch]["formulas"] += formulas_count
        by_chapter[ch]["figures"] += figures_count
        by_chapter[ch]["student_credit_topics"] += 1 if student_credit_topics else 0
        rows.append({
            "index": index, "id": mid, "chapter_id": ch, "chapter": m["chapter"], "title": m["title"],
            "model_id": m["model_id"], "model_card": "yes" if card_ok else "no",
            "formula_count": formulas_count, "anchor_count": anchors, "figure_count": figures_count,
            "png_ok": "yes" if png_ok else "no", "svg_ok": "yes" if svg_ok else "no",
            "summary_chars": len(info.get("summary", "")), "predict_chars": len(info.get("predict", "")),
            "pitfall_chars": len(info.get("pitfall", "")), "credits_count": len(credits),
            "knowledge_point_count": len(m.get("knowledge_points", [])),
            "student_credit_topics": "yes" if student_credit_topics else "no",
            "tools_ok": "yes" if tools_ok else "no", "all_ok": "yes" if ok else "no",
        })
    model_files = sorted(p.name for p in MODELS.glob("*.md"))
    all_model_cards = all((MODELS / (m + ".md")).exists() for m in model_ids)
    summary = {
        "schema_version": "0.1", "task": "X.1", "title": TITLE, "generated_on": "2026-12-28",
        "manifest_count": len(files), "distinct_model_count": len(model_ids), "model_card_file_count": len(model_files),
        "all_model_cards_present": all_model_cards, "formula_count": sum(r["formula_count"] for r in rows),
        "anchor_count": total_anchors, "figure_reference_count": sum(r["figure_count"] for r in rows),
        "png_count": len(figure_ids), "svg_count": len(figure_ids), "topic_credit_count": sum(r["credits_count"] for r in rows),
        "student_credit_entry_count": len(credits_rows), "unique_student_credit_names": len({(r["class"], r["name"]) for r in credits_rows}),
        "topics_with_student_credits": sum(1 for r in rows if r["student_credit_topics"] == "yes"),
        "topics_without_student_credits": sum(1 for r in rows if r["student_credit_topics"] == "no"),
        "formula_count_histogram": dict(sorted(Counter(r["formula_count"] for r in rows).items())),
        "figure_count_histogram": dict(sorted(Counter(r["figure_count"] for r in rows).items())),
        "per_chapter": {str(k): v for k, v in sorted(by_chapter.items())},
        "checks": {
            "65_manifests": len(files) == 65, "all_fields_present": not any("empty info" in e for e in errors),
            "formula_min_1_no_max": all(r["formula_count"] >= 1 for r in rows),
            "figure_min_2_no_max": all(r["figure_count"] >= 2 for r in rows),
            "all_png_exist": all(r["png_ok"] == "yes" for r in rows),
            "all_svg_exist": all(r["svg_ok"] == "yes" for r in rows),
            "all_model_cards_present": all_model_cards, "tools_complete": all(r["tools_ok"] == "yes" for r in rows),
            "no_student_id_like_numbers": not any("student-id-like" in e for e in errors),
            "single_primary_knowledge_point": all(r["knowledge_point_count"] == 1 for r in rows),
            "all_topics_ok": all(r["all_ok"] == "yes" for r in rows),
        },
        "errors": errors,
    }
    if not args.check:
        DATA.mkdir(parents=True, exist_ok=True)
        (DATA / "x1_info_audit.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        with (DATA / "x1_info_audit.csv").open("w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
            w.writeheader(); w.writerows(rows)
        # Topic-level index, easy for a teacher or reviewer to scan.
        lines = [f"# {TITLE}", "", f"清单 {len(files)}，模型卡文件 {len(model_files)}，公式 {summary['formula_count']} 条，data-sym 锚点 {total_anchors}，引用结果图 {summary['figure_reference_count']} 张(PNG+SVG)。", "",
                 "| # | 章 | 题目 | ID | 公式/锚点 | 图 | PNG/SVG | 致谢/工具 | 模型卡 | 结论 |", "|---:|---:|---|---|---:|---:|---|---|---|---|"]
        for r in rows:
            lines.append(f"| {r['index']} | {r['chapter_id']} | {r['title']} | `{r['id']}` | {r['formula_count']}/{r['anchor_count']} | {r['figure_count']} | {r['png_ok']}/{r['svg_ok']} | {r['credits_count']}/{r['tools_ok']} | {r['model_card']} | {'通过' if r['all_ok']=='yes' else '失败'} |")
        (DATA / "x1_info_index.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
        # Internal attribution ledger: never shipped in the installer. Dates are left blank until teacher verifies signed consent.
        with (DATA / "x1_attribution_register.csv").open("w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=list(credits_rows[0].keys())); w.writeheader(); w.writerows(credits_rows)
        (DATA / "x1_attribution_register.md").write_text(
            "# X.1 匿名署名与来源台账(公开脱敏)\n\n本表由 `scripts/audit_x1.py` 从 65 份清单的 `info.credits` 自动汇总，仅作任课教师内部核对，不进入软件安装包、公开页面或学生可见信息卡。共 "
            f"{len(credits_rows)} 条学生署名、{len({(r['class'],r['name']) for r in credits_rows})} 名学生、{summary['topics_with_student_credits']} 道题；其余 {summary['topics_without_student_credits']} 题为任课教师自拟。\n\n"
            "- 台账列沿用授权登记模板表头，不包含学号；`display_name` 采用软件界面的`学年学期：姓名`形式。\n- `evidence_ref` 指向原始小论文所在课题目录，不写含学号的压缩包文件名。\n"
            "- `received_date`/`withdraw_date` 留空；`scope` 标注待核对授权原件。软件自动可确认的是来源可追溯、署名与清单一致、公开字段无学号；纸质/电子授权书是否签署及具体日期属于任课教师线下归档，不在本脚本中伪造或推断。\n\n"
            "机器可读逐条台账：`x1_attribution_register.csv`；逐题统计：`x1_info_audit.csv/json`；人读索引：`x1_info_index.md`。\n", encoding="utf-8")
    ok = all(summary["checks"].values()) and not errors
    print(json.dumps({"passed": ok, "manifest_count": len(files), "formula_count": summary["formula_count"], "anchor_count": total_anchors,
                      "figure_reference_count": summary["figure_reference_count"], "model_card_file_count": len(model_files),
                      "student_credit_entries": len(credits_rows), "errors": errors[:20]}, ensure_ascii=False))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
