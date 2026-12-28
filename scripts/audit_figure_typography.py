# -*- coding: utf-8 -*-
"""Audit result-figure typography as displayed in the fixed-width information card."""
from __future__ import annotations
import json, re
from collections import Counter, defaultdict
from pathlib import Path
from PIL import Image

BASE = Path(__file__).resolve().parent.parent
FIG = BASE / "ui" / "public" / "figures"
DATA = BASE / "项目文档" / "data"
SCRIPTS = ["make_m12_figures.py", "make_m13_figures.py", "make_m14_residual_figures.py", "make_m21_figures.py", "make_m22_figures.py", "make_m31_figures.py", "make_m32_figures.py", "make_m33_figures.py", "make_p1_figures.py", "make_extended_figures.py"]

def main():
    manifests = []
    for p in (BASE / "content" / "simulations").glob("*.json"):
        manifests.append(json.loads(p.read_text(encoding="utf-8")))
    refs = [(m["id"], m["chapter_id"], f["id"], f["kind"]) for m in manifests for f in m["info"]["result_figures"]]
    errors = []
    widths = Counter(); rows = []
    for mid, cid, fid, kind in refs:
        png = FIG / mid / f"{fid}.png"; svg = FIG / mid / f"{fid}.svg"
        if not png.exists() or not svg.exists():
            errors.append(f"missing {mid}/{fid}"); continue
        w, h = Image.open(png).size; widths[w] += 1
        if w != 1178: errors.append(f"{mid}/{fid}: width {w} != 1178")
        rows.append({"manifest_id": mid, "chapter_id": cid, "figure_id": fid, "kind": kind, "png_width": w, "png_height": h, "svg_exists": True})
    scripts = []
    for name in SCRIPTS:
        s = (BASE / "scripts" / name).read_text(encoding="utf-8")
        vals = {k: re.findall(r'rcParams\["?' + re.escape(k) + r'"?\]\s*=\s*([^;\n]+)', s) for k in ["font.size", "axes.labelsize", "axes.titlesize", "xtick.labelsize", "ytick.labelsize", "legend.fontsize", "savefig.dpi", "savefig.bbox"]}
        # Last assignment wins in these scripts; every generated script must have the standardized values.
        last = {k: (v[-1].strip().strip('"') if v else None) for k, v in vals.items()}
        literals = [float(v) for v in re.findall(r'fontsize=(\d+(?:\.\d+)?)', s)]
        good = last.get("font.size") == "11" and last.get("axes.labelsize") == "14" and last.get("axes.titlesize") == "12" and last.get("legend.fontsize") == "10" and last.get("savefig.dpi") == "190" and last.get("savefig.bbox") == "standard"
        has_tight_layout = "tight_layout" in s
        min_literal = min(literals) if literals else None
        widths_fig = set(re.findall(r'figsize=\(\s*([0-9.]+)\s*,', s))
        if not good or not has_tight_layout or (min_literal is not None and min_literal < 10) or widths_fig != {"6.2"}:
            errors.append(f"{name}: typography settings not canonical: {last}, literals_min={min_literal}, widths={sorted(widths_fig)}")
        scripts.append({"script": name, "font_size": last.get("font.size"), "axes_label_size": last.get("axes.labelsize"), "title_size": last.get("axes.titlesize"), "tick_size": last.get("xtick.labelsize"), "legend_size": last.get("legend.fontsize"), "dpi": last.get("savefig.dpi"), "bbox": last.get("savefig.bbox"), "canvas_width_in": "6.2", "explicit_fontsize_min": min_literal, "tight_layout": has_tight_layout})
    cards = Counter(len(m["info"]["result_figures"]) for m in manifests)
    report = {
        "schema_version": "1.0", "title": "结果图插入信息卡后的字体大小审核", "generated_on": "2026-12-28",
        "display_basis": "InfoCard .thumb img width:100%; figure column = fixed right card inner width; all PNG intrinsic width=1178 px (6.2 in x 190 dpi), bbox=standard + tight_layout",
        "standard_pt": {"body": 11, "tick": 11, "legend": 10, "axes_label": 14, "title": 12, "explicit_min": 10},
        "measured_in_app_at_1600x900": {"card_client_width_px": 530, "figure_client_width_px": 492, "browser_natural_width_css_px": 595, "runtime_report": "项目文档/figs/teaching_order/typography_runtime_brownian.json"},
        "effective_css_px_at_measured_492": {"body_11pt": round(11 * 492 / (6.2 * 72), 2), "legend_10pt": round(10 * 492 / (6.2 * 72), 2), "axes_label_14pt": round(14 * 492 / (6.2 * 72), 2), "title_12pt": round(12 * 492 / (6.2 * 72), 2)},
        "reference_figure_count": len(refs), "png_files_referenced": len(rows), "all_png_width_1178": len(rows) == len(refs) and set(widths) == {1178}, "width_histogram": {str(k): v for k, v in widths.items()},
        "per_chapter": {str(ch): {"figures": sum(1 for r in rows if r["chapter_id"] == ch), "topics": sum(1 for m in manifests if m["chapter_id"] == ch)} for ch in range(8)},
        "figure_count_distribution": {str(k): v for k, v in sorted(cards.items())}, "scripts": scripts, "errors": errors, "all_ok": not errors,
    }
    (DATA / "figure_typography_audit.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"all_ok": not errors, "figures": len(rows), "widths": dict(widths), "errors": errors[:10], "effective_px": report["effective_css_px_at_measured_492"]}, ensure_ascii=False))
    return 0 if not errors else 1

if __name__ == "__main__":
    raise SystemExit(main())
