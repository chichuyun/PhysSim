# -*- coding: utf-8 -*-
"""Render public-safe verification-metric cards extracted from student code verify.json and append them to info cards."""
from __future__ import annotations
import json
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import rcParams, font_manager
BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "项目文档" / "data"
OUT = BASE / "ui" / "public" / "figures"
SIMS = BASE / "content" / "simulations"
cjk = BASE / "temp" / "fonts-src" / "SourceHanSerifCN-Regular.otf"
if cjk.exists(): font_manager.fontManager.addfont(str(cjk))
rcParams["font.family"] = ["Source Han Serif CN", "SimSun", "Microsoft YaHei"]
rcParams["axes.unicode_minus"] = False; rcParams["font.size"] = 11
rcParams["mathtext.fontset"] = "custom"; rcParams["mathtext.rm"] = "Bookman Old Style"; rcParams["mathtext.it"] = "Bookman Old Style:italic"; rcParams["mathtext.bf"] = "Bookman Old Style:bold"; rcParams["mathtext.cal"] = "georgia:italic"
rcParams["axes.labelsize"] = 14; rcParams["axes.titlesize"] = 12; rcParams["xtick.labelsize"] = 11; rcParams["ytick.labelsize"] = 11; rcParams["legend.fontsize"] = 10
rcParams["axes.linewidth"] = 1.5; rcParams["xtick.direction"] = "in"; rcParams["ytick.direction"] = "in"
rcParams["savefig.dpi"] = 190; rcParams["svg.fonttype"] = "path"; rcParams["svg.hashsalt"] = "physsim-student-verify"; rcParams["savefig.bbox"] = "standard"; rcParams["savefig.pad_inches"] = 0.06
B, O, G, R, P, GRAY, GRID = "#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#7f7f7f", "#dfe6ee"

def fmt(v):
    if v == 0: return "0"
    a = abs(v)
    if a >= 1e4 or a < 1e-3: return f"{v:.4e}"
    return f"{v:.6g}"

def main():
    records = json.loads((DATA / "student_verify_metrics.json").read_text(encoding="utf-8"))["records"]
    made = 0; manifest_updates = 0
    for rec in records:
        if len(rec["metrics"]) < 3: continue
        mid = rec["manifest_id"]; m = json.loads((SIMS / f"{mid}.json").read_text(encoding="utf-8"))
        rows = rec["metrics"][:8]; n = len(rows)
        fig, ax = plt.subplots(figsize=(6.2, 3.4)); ax.axis("off")
        ax.set_title("西安航空学院 · 学生论文代码包 verify.json 数值复验摘要", fontsize=12, pad=12)
        ax.text(0.02, 0.94, "metric in verify.json", transform=ax.transAxes, fontsize=10.5, fontweight="bold", va="center")
        ax.text(0.98, 0.94, "value", transform=ax.transAxes, fontsize=10.5, fontweight="bold", ha="right", va="center")
        top = 0.86; step = 0.095 if n >= 7 else 0.11
        for i, row in enumerate(rows):
            y = top - i * step
            label = row["path"]
            if len(label) > 56: label = label[:55] + "…"
            ax.text(0.02, y, label, transform=ax.transAxes, fontsize=9.6, va="center", color="#1f2937")
            ax.text(0.98, y, fmt(row["value"]), transform=ax.transAxes, fontsize=9.8, ha="right", va="center", color="#1f2937")
            ax.plot([0.02, 0.98], [y - step * 0.47, y - step * 0.47], transform=ax.transAxes, color=GRID, lw=0.7)
        ax.text(0.02, 0.015, "西安航空学院 · 原样摘录匿名学生代码包的数值标量；不含姓名、班级、学号", transform=ax.transAxes, fontsize=9.2, color="#4b5563")
        d = OUT / mid; d.mkdir(parents=True, exist_ok=True)
        fig.tight_layout(pad=0.55)
        fig.savefig(d / "rf_student_verify.png", facecolor="white"); fig.savefig(d / "rf_student_verify.svg", facecolor="white", format="svg"); plt.close(fig)
        made += 1
        rf = {"id": "rf_student_verify", "kind": "sweep_or_validation", "caption": "学生论文代码包 verify.json 数值复验摘要", "source": "西安航空学院 · 匿名学生论文代码包 verify.json；数值原样摘录，用于和本软件独立复算对照"}
        figs = m["info"]["result_figures"]
        old = next((i for i, f in enumerate(figs) if f["id"] == "rf_student_verify"), None)
        if old is None:
            figs.append(rf); manifest_updates += 1
        else:
            figs[old] = rf
        (SIMS / f"{mid}.json").write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"student verify evidence figures: {made}; manifests appended: {manifest_updates}")
if __name__ == "__main__": main()
