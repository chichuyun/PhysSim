# -*- coding: utf-8 -*-
"""Read-only audit of the reviewed lecture ordering and one-to-one knowledge-point mapping."""
from __future__ import annotations
import csv, json
from collections import Counter, defaultdict
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "项目文档" / "data"
SIMS = BASE / "content" / "simulations"


def main() -> int:
    with (DATA / "teaching_order.csv").open(encoding="utf-8-sig", newline="") as fh:
        order = list(csv.DictReader(fh))
    catalog = json.loads((BASE / "content" / "catalog.json").read_text(encoding="utf-8"))
    manifests = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in SIMS.glob("*.json")}
    errors = []
    if len(order) != 65 or len({r["id"] for r in order}) != 65:
        errors.append("teaching_order must contain 65 unique experiment ids")
    kp = [r["primary_knowledge_point"] for r in order]
    if len(set(kp)) != len(kp) or any(not x.strip() for x in kp):
        errors.append("primary knowledge points must be non-empty and unique (one experiment per point)")
    bad_roles = sorted({r["teaching_role"] for r in order} - {"基础型", "综合型"})
    if bad_roles:
        errors.append("teaching_role must be exactly 基础型 or 综合型: " + ", ".join(bad_roles))
    chapters = []
    for ch in catalog["chapters"]:
        cid = int(ch["id"])
        expected = [r for r in order if int(r["chapter_id"]) == cid]
        got = ch["topics"]
        if [int(t["teaching_order"]) for t in got] != list(range(1, len(expected) + 1)):
            errors.append(f"chapter {cid}: catalog sequence not contiguous")
        if [t["id"] for t in got] != [r["id"] for r in expected]:
            errors.append(f"chapter {cid}: catalog order differs from teaching_order")
        for t, r in zip(got, expected):
            if t["knowledge_points"] != r["primary_knowledge_point"] or t["teaching_role"] != r["teaching_role"]:
                errors.append(f"{r['id']}: catalog point/role mismatch")
            if t["teaching_anchor"] != r["anchor_after"] or t["lecture_ref"] != r["lecture_ref"]:
                errors.append(f"{r['id']}: catalog anchor/reference mismatch")
        chapters.append({"chapter_id": cid, "chapter": ch["name"], "count": len(got), "sequence": [{"order": t["teaching_order"], "id": t["id"], "title": t["title"], "primary_knowledge_point": t["knowledge_points"], "role": t["teaching_role"], "anchor_after": t["teaching_anchor"]} for t in got]})
    for r in order:
        m = manifests.get(r["id"])
        if not m:
            errors.append(f"missing manifest {r['id']}")
        elif str(m["chapter_id"]) != r["chapter_id"] or m["knowledge_points"] != [r["primary_knowledge_point"]]:
            errors.append(f"{r['id']}: manifest chapter/primary point mismatch")
    by_chapter = {str(c["chapter_id"]): c["count"] for c in chapters}
    report = {"schema_version": "1.0", "title": "授课顺序与一题一知识点审计", "generated_on": "2026-12-28",
              "experiment_count": len(order), "unique_primary_knowledge_points": len(set(kp)), "roles": dict(Counter(r["teaching_role"] for r in order)),
              "per_chapter_count": by_chapter, "errors": errors, "all_ok": not errors, "chapters": chapters}
    (DATA / "teaching_order_audit.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"all_ok": not errors, "experiments": len(order), "unique_primary_knowledge_points": len(set(kp)), "per_chapter": by_chapter, "roles": report["roles"], "errors": errors[:10]}, ensure_ascii=False))
    return 0 if not errors else 1


if __name__ == "__main__":
    raise SystemExit(main())
