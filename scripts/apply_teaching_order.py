# -*- coding: utf-8 -*-
"""Apply the lecture-order overlay (teaching_order.csv) to the 65 manifests and catalog sources.

teaching_order.csv is the single authority for:
  * the visible order of experiments inside each chapter;
  * exactly one primary knowledge point per experiment;
  * the "basic / comprehensive" teaching role;
  * the prerequisite knowledge point after which a comprehensive experiment is placed;
  * a short lecture reference used for teacher-facing traceability.

Running it is idempotent. Re-run it after any chapter builder to restore the reviewed
teaching sequence. It also reconciles chapter membership: the forced damped pendulum
chaos experiment is taught after forced oscillation, hence it belongs to chapter 2.
"""
from __future__ import annotations

import csv
import json
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "项目文档" / "data"
SIMS = BASE / "content" / "simulations"


def read_csv(name: str) -> tuple[list[str], list[dict[str, str]]]:
    with (DATA / name).open(encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        return list(reader.fieldnames or []), list(reader)


def write_csv(name: str, fields: list[str], rows: list[dict[str, object]]) -> None:
    with (DATA / name).open("w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def main() -> int:
    _, order = read_csv("teaching_order.csv")
    fields, topics = read_csv("simulation_topics.csv")
    summary_fields, summary = read_csv("chapter_summary.csv")
    by_id = {o["id"]: o for o in order}
    by_title = {o["title"]: o for o in order}
    manifest_paths = {p.stem: p for p in SIMS.glob("*.json")}
    if set(by_id) != set(manifest_paths) or len(order) != 65:
        print("teaching_order.csv must cover exactly the 65 manifests", file=sys.stderr)
        return 1
    if len(by_title) != 65 or set(by_title) != {t["title"] for t in topics}:
        print("teaching_order.csv titles must match simulation_topics.csv exactly", file=sys.stderr)
        return 1
    chapter_names = {int(s["chapter_id"]): s["chapter"] for s in summary}
    counts = Counter(int(o["chapter_id"]) for o in order)
    if set(counts) != set(chapter_names):
        print("teaching_order.csv must use all eight chapters", file=sys.stderr)
        return 1
    for cid in sorted(chapter_names):
        seq = sorted(int(o["sequence"]) for o in order if int(o["chapter_id"]) == cid)
        if seq != list(range(1, len(seq) + 1)):
            print(f"chapter {cid}: sequence must be contiguous 1..N", file=sys.stderr)
            return 1

    # Reconcile chapter membership and replace multi-point tags by the single primary point.
    for o in order:
        path = manifest_paths[o["id"]]
        m = json.loads(path.read_text(encoding="utf-8"))
        if m["title"] != o["title"]:
            print(f"title mismatch for {o['id']}", file=sys.stderr)
            return 1
        cid = int(o["chapter_id"])
        m["chapter_id"] = cid
        m["chapter"] = chapter_names[cid]
        m["knowledge_points"] = [o["primary_knowledge_point"]]
        path.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Keep the planning table in the same visible order, and update moved chapters.
    new_topics: list[dict[str, object]] = []
    for o in sorted(order, key=lambda x: (int(x["chapter_id"]), int(x["sequence"]))):
        t = next(t for t in topics if t["title"] == o["title"])
        cid = int(o["chapter_id"])
        row: dict[str, object] = dict(t)
        row["chapter_id"] = cid
        row["chapter"] = chapter_names[cid]
        row["knowledge_points"] = o["primary_knowledge_point"]
        new_topics.append(row)
    write_csv("simulation_topics.csv", fields, new_topics)

    # Recompute counts; chapter intro becomes the ordered one-point-per-experiment chain.
    for s in summary:
        cid = int(s["chapter_id"])
        mine = [t for t in new_topics if int(t["chapter_id"]) == cid]
        s["total"] = len(mine)
        s["flagship"] = sum(t["level"] == "旗舰" for t in mine)
        s["standard"] = sum(t["level"] == "标准" for t in mine)
        s["knowledge_points"] = " → ".join(str(t["knowledge_points"]) for t in mine)
    write_csv("chapter_summary.csv", summary_fields, summary)

    result = subprocess.run([sys.executable, str(BASE / "scripts" / "build_catalog.py")], cwd=BASE)
    if result.returncode:
        return result.returncode
    roles = Counter(o["teaching_role"] for o in order)
    print("teaching order applied:", len(order), "manifests;", dict(counts), "roles", dict(roles))
    return 0


if __name__ == "__main__":
    sys.exit(main())
