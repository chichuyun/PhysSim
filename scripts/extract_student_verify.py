# -*- coding: utf-8 -*-
"""Extract public-safe scalar verification metrics from anonymous student code packages.

The original student archives are private and stay outside this repository. A local-only
mapping (temp/private_student_sources.json, git-ignored) links a manifest to its private
archive. Without that mapping this script keeps the existing anonymized ledger untouched.
"""
from __future__ import annotations
import json, math, re, zipfile
from pathlib import Path
BASE = Path(__file__).resolve().parent.parent
OUT = BASE / "项目文档" / "data"
INTEREST = re.compile(r"(error|err_|rel_|rmse|residual|energy|period|radius|pitch|closure|order|ratio|threshold|fidelity|mean|temperature|capacity|coeff|range|drift|slope)", re.I)
INSTITUTION = "西安航空学院"

def flatten(x, prefix=""):
    out = []
    if isinstance(x, dict):
        for k, v in x.items():
            if str(k).startswith("_") or str(k).lower() in {"meta", "source", "note", "notes", "environment", "params", "timestamp"}: continue
            out += flatten(v, prefix + ("." if prefix else "") + str(k))
    elif isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(float(x)):
        out.append((prefix, float(x)))
    return out

def main():
    ledger = OUT / "student_verify_metrics.json"
    private_path = BASE / "temp" / "private_student_sources.json"
    if not private_path.exists():
        if ledger.exists():
            print("private source mapping not present; keeping existing anonymized student_verify_metrics.json")
            return
        raise SystemExit("private source mapping missing and no anonymized ledger to preserve")
    private = json.loads(private_path.read_text(encoding="utf-8"))
    manifests = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((BASE / "content" / "simulations").glob("*.json"))]
    result = []
    for m in manifests:
        if not any(c["name"] == INSTITUTION + "学生" for c in m["info"]["credits"]): continue
        mid = m["id"]
        row = {"manifest_id": mid, "chapter_id": m["chapter_id"], "institution": INSTITUTION, "anonymous": True, "zip_found": False, "verify_found": False, "code_files": 0, "metric_count": 0, "metrics": []}
        z = private.get(mid)
        if z and Path(z).exists():
            try:
                with zipfile.ZipFile(z) as zf:
                    names = zf.namelist(); row["zip_found"] = True; row["code_files"] = sum(n.lower().endswith(".py") for n in names)
                    vf = [n for n in names if n.lower().endswith("verify.json")]
                    if vf:
                        row["verify_found"] = True
                        try: data = json.loads(zf.read(vf[0]).decode("utf-8-sig"))
                        except Exception as e: data = {}; row["parse_error"] = str(e)[:120]
                        leaves = flatten(data); row["metric_count"] = len(leaves)
                        ranked = sorted(leaves, key=lambda kv: (0 if INTEREST.search(kv[0]) else 1, len(kv[0])))
                        picked = []
                        for label, value in ranked:
                            if not label.isascii() or len(label) > 78: continue
                            short = label.split(".")[-1]
                            if len(short) > 40: short = short[:39] + "…"
                            picked.append({"path": label, "label": short, "value": value})
                            if len(picked) >= 8: break
                        row["metrics"] = picked
            except Exception as e:
                row["read_error"] = str(e)[:120]
        result.append(row)
    ledger.write_text(json.dumps({"generated_by": "scripts/extract_student_verify.py", "institution": INSTITUTION, "anonymized": True, "source": "西安航空学院学生论文代码包 verify.json，仅摘录数值标量；公开文件不含姓名、班级、学号或压缩包文件名", "records": result}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"institution": INSTITUTION, "student_topics": len(result), "verify_found": sum(r["verify_found"] for r in result), "with_3plus_metrics": sum(len(r["metrics"]) >= 3 for r in result)}, ensure_ascii=False))
if __name__ == "__main__": main()
