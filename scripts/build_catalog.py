# -*- coding: utf-8 -*-
"""Build content/catalog.json from the 65-topic planning data.

Sources (single origin, read-only for this script):
  项目文档/data/chapter_summary.csv
  项目文档/data/simulation_topics.csv
  项目文档/data/teaching_order.csv

Output:
  content/catalog.json  (chapters + planned topics, consumed by the UI shell)

Usage:
  python scripts/build_catalog.py          # write catalog
  python scripts/build_catalog.py --check  # verify catalog is up to date
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "项目文档" / "data"
OUT = BASE / "content" / "catalog.json"


def load_rows(name: str) -> list[dict[str, str]]:
    with (DATA / name).open(encoding="utf-8-sig", newline="") as fh:
        return list(csv.DictReader(fh))


def build() -> dict:
    summary = load_rows("chapter_summary.csv")
    topics = load_rows("simulation_topics.csv")
    order = load_rows("teaching_order.csv")
    by_title = {t["title"]: t for t in topics}
    if len(order) != len(topics) or {o["title"] for o in order} != set(by_title) or len({o["id"] for o in order}) != len(order):
        raise SystemExit("teaching_order.csv must map all 65 unique topics exactly once")
    chapters = []
    for ch in summary:
        cid = int(ch["chapter_id"])
        mine = sorted((o for o in order if int(o["chapter_id"]) == cid), key=lambda o: int(o["sequence"]))
        if [int(o["sequence"]) for o in mine] != list(range(1, len(mine) + 1)):
            raise SystemExit(f"chapter {cid}: teaching sequence must be 1..N")
        if len(mine) != int(ch["total"]):
            raise SystemExit(f"chapter {cid}: summary total does not match teaching_order")
        chapters.append(
            {
                "id": cid,
                "name": ch["chapter"],
                "track": ch["track"],
                "total": int(ch["total"]),
                "flagship": int(ch["flagship"]),
                "standard": int(ch["standard"]),
                "knowledge_points": ch["knowledge_points"],
                "topics": [
                    {
                        "id": o["id"],
                        "title": o["title"],
                        "engine": t["engine"],
                        "level": t["level"],
                        "knowledge_points": o["primary_knowledge_point"],
                        "teaching_order": int(o["sequence"]),
                        "teaching_role": o["teaching_role"],
                        "teaching_anchor": o["anchor_after"],
                        "lecture_ref": o["lecture_ref"],
                    }
                    for o in mine
                    for t in [by_title[o["title"]]]
                ],
            }
        )
    doc = {
        "schema_version": "0.1",
        "generated_from": [
            "项目文档/data/chapter_summary.csv",
            "项目文档/data/simulation_topics.csv",
            "项目文档/data/teaching_order.csv",
        ],
        "note": "由 scripts/build_catalog.py 生成，勿手改；章节与题目口径以规划文档附录 A 为准。题序、单一主知识点、模拟类型与综合型安排以 teaching_order.csv 为准。",
        "total": len(topics),
        "chapters": chapters,
    }
    assert len(chapters) == 8, len(chapters)
    assert doc["total"] == 65, doc["total"]
    assert sum(c["total"] for c in chapters) == doc["total"]
    assert all(len(c["topics"]) == c["total"] for c in chapters)
    return doc


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    text = json.dumps(build(), ensure_ascii=False, indent=2) + "\n"
    if args.check:
        if not OUT.exists():
            print("catalog missing:", OUT)
            return 1
        if OUT.read_text(encoding="utf-8") != text:
            print("catalog out of date; run python scripts/build_catalog.py")
            return 1
        print("catalog up to date: 8 chapters, 65 topics")
        return 0
    OUT.write_text(text, encoding="utf-8")
    print("wrote", OUT, "chapters=8 topics=65")
    return 0


if __name__ == "__main__":
    sys.exit(main())
