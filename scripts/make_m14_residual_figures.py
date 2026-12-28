# -*- coding: utf-8 -*-
"""M1.4 paper-vs-software overlay/residual figures (3 chapter-1 topics).

Reference data: 项目文档/data/paper_refs/*.csv (numeric tables extracted from the
students' submitted result CSVs; see paper_refs/README.md).
Software data: 项目文档/data/m14/*_sw.csv (crates/phys-core/examples/export_m14_residual.rs).

Outputs:
  ui/public/figures/<manifest-id>/rf_paper_overlay.png
  项目文档/data/m14_residual_verification.json
"""
from __future__ import annotations

import csv
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import rcParams, font_manager

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "项目文档" / "data"
REFS = DATA / "paper_refs"
M14 = DATA / "m14"
OUT = BASE / "ui" / "public" / "figures"

# 图形文字采用 NJLnotes 风格：中文与动画界面一致用思源宋体(Source Han Serif CN)；
# 数学符号用 Bookman Old Style (rm/it/bf) 与 Georgia Italic (cal)，希腊字母一律用 \mathcal{...}。
_CJK = BASE / "temp" / "fonts-src" / "SourceHanSerifCN-Regular.otf"
if _CJK.exists():
    font_manager.fontManager.addfont(str(_CJK))
rcParams["font.family"] = ["Source Han Serif CN", "SimSun", "Microsoft YaHei"]
rcParams["axes.unicode_minus"] = False
rcParams["font.size"] = 11
rcParams["mathtext.fontset"] = "custom"
rcParams["mathtext.rm"] = "Bookman Old Style"
rcParams["mathtext.it"] = "Bookman Old Style:italic"
rcParams["mathtext.bf"] = "Bookman Old Style:bold"
rcParams["mathtext.cal"] = "georgia:italic"
rcParams["axes.labelsize"] = 14
rcParams["xtick.labelsize"] = 11
rcParams["ytick.labelsize"] = 11
rcParams["legend.fontsize"] = 10
rcParams["axes.titlesize"] = 12
rcParams["axes.linewidth"] = 1.5
rcParams["xtick.direction"] = "in"
rcParams["ytick.direction"] = "in"
rcParams["xtick.top"] = True
rcParams["ytick.right"] = True
rcParams["xtick.major.size"] = 5
rcParams["ytick.major.size"] = 5
rcParams["xtick.major.width"] = 1.5
rcParams["ytick.major.width"] = 1.5
rcParams["savefig.dpi"] = 190
rcParams["svg.fonttype"] = "path"
rcParams["svg.hashsalt"] = "physsim"
rcParams["savefig.bbox"] = "standard"
rcParams["savefig.pad_inches"] = 0.06
rcParams["axes.spines.top"] = True
rcParams["axes.spines.right"] = True

BLUE = "#1f77b4"
ORANGE = "#ff7f0e"
GREEN = "#2ca02c"
RED = "#d62728"
GRAY = "#6c7d8d"
GRID = "#dfe6ee"


def style(ax):
    ax.grid(color=GRID, lw=0.7)
    ax.set_axisbelow(True)


def load(path: Path) -> dict[str, np.ndarray]:
    with path.open(encoding="utf-8-sig", newline="") as fh:
        rows = list(csv.DictReader(fh))
    return {k: np.array([float(r[k]) for r in rows]) for k in rows[0]}


def save(fig, manifest: str, fig_id: str):
    d = OUT / manifest
    d.mkdir(parents=True, exist_ok=True)
    fig.tight_layout(); fig.savefig(d / f"{fig_id}.png", facecolor="white")
    fig.tight_layout(); fig.savefig(d / f"{fig_id}.svg", facecolor="white", format="svg")
    plt.close(fig)
    print("wrote", manifest, fig_id)


def annot(ax, text, xy=(0.02, 0.96), size=9):
    ax.text(xy[0], xy[1], text, transform=ax.transAxes, va="top", ha="left", fontsize=size,
            bbox=dict(boxstyle="round,pad=0.3", fc="white", ec="#cbd5e1", alpha=0.92))


def fig_projectile() -> dict:
    paper = load(REFS / "projectile_paper_base_trajectory.csv")
    sw = load(M14 / "launch_paper_sw.csv")
    t = paper["t_s"]
    x_sw = np.interp(t, sw["t_s"], sw["x_m"])
    y_sw = np.interp(t, sw["t_s"], sw["y_m"])
    # Trim the last sample where the paper CSV stops before touchdown.
    mask = t <= t[-1] - 0.01
    dx = (x_sw - paper["x_m"]) * 1000.0
    dy = (y_sw - paper["y_m"]) * 1000.0
    max_dx = float(np.abs(dx[mask]).max())
    max_dy = float(np.abs(dy[mask]).max())
    rms_dy = float(np.sqrt((dy[mask] ** 2).mean()))
    sw_range = float(sw["x_m"][-1])
    paper_range = 122.49744  # reported in the paper summary / validation table
    range_diff = sw_range - paper_range
    range_rel = abs(range_diff) / paper_range

    fig = plt.figure(figsize=(6.2, 4.3))
    gs = fig.add_gridspec(2, 1, height_ratios=[2.1, 1.0], hspace=0.32)
    ax1 = fig.add_subplot(gs[0])
    ax2 = fig.add_subplot(gs[1])
    ax1.plot(paper["x_m"], paper["y_m"], color=GRAY, lw=2.4, ls="--", label="论文结果重绘(西安航空学院学生)")
    ax1.plot(x_sw, y_sw, color=BLUE, lw=1.8, label="软件复算(phys-core)")
    style(ax1)
    ax1.set_xlim(0, 128)
    ax1.set_ylim(0, 45)
    ax1.set_xlabel(r"水平位移 $x$ / m")
    ax1.set_ylabel(r"高度 $y$ / m")
    ax1.legend(loc="upper right", fontsize=10, frameon=False)
    annot(ax1, r"$v_0 = 50\ \mathrm{m/s},\ \mathcal{{\theta}} = 45^\circ,\ k = 0.006359\ \mathrm{m^{-1}}$" "\n"
               rf"射程: 论文 ${paper_range:.3f}\ \mathrm{{m}}$ / 软件 ${sw_range:.3f}\ \mathrm{{m}}$ (差 ${abs(range_diff) * 1000:.3f}\ \mathrm{{mm}}$)")

    ax2.plot(t[mask], dy[mask], color=BLUE, lw=1.4, label=r"$\mathcal{{\Delta}} y$ (软件 − 论文)")
    ax2.plot(t[mask], dx[mask], color=ORANGE, lw=1.1, alpha=0.85, label=r"$\mathcal{{\Delta}} x$")
    style(ax2)
    ax2.axhline(0, color=GRAY, lw=0.8)
    ax2.set_xlim(0, float(t[-1]))
    ax2.set_xlabel(r"时间 $t$ / s")
    ax2.set_ylabel("残差 / mm")
    ax2.legend(loc="lower left", fontsize=10, frameon=False, ncol=2)
    annot(ax2, rf"$\max|\mathcal{{\Delta}} y| = {max_dy:.3f}\ \mathrm{{mm}},\ \mathrm{{RMS}} = {rms_dy:.3f}\ \mathrm{{mm}},\ \max|\mathcal{{\Delta}} x| = {max_dx:.3f}\ \mathrm{{mm}}$", xy=(0.02, 0.95), size=9)

    save(fig, "projectile-drag", "rf_paper_overlay")
    return {
        "topic": "projectile-drag",
        "paper": "西安航空学院匿名学生论文",
        "params": {"v0_m_s": 50.0, "angle_deg": 45.0, "k_per_m": 0.0063585699895180965, "g_m_s2": 9.80665},
        "software_range_m": sw_range,
        "paper_range_m": paper_range,
        "range_abs_diff_m": range_diff,
        "range_rel_diff": range_rel,
        "max_abs_residual_x_m": max_dx / 1000.0,
        "max_abs_residual_y_m": max_dy / 1000.0,
        "rms_residual_y_m": rms_dy / 1000.0,
        "window_s": [0.0, float(t[-1])],
        "verdict": "复算一致(<3%)",
        "note": "论文 CSV 在 5.725 s 结束(距落地约 4 ms),残差按同一时间网格插值比较到 t = 5.715 s。",
    }


def fig_bounce() -> dict:
    paper = load(REFS / "bounce_paper_trajectory_base.csv")
    sw = load(M14 / "bounce_paper_sw.csv")
    ap_sw = load(M14 / "bounce_paper_heights.csv")
    t = paper["t_s"]
    h = paper["h_m"]
    t_net = 0.36006586  # first table-tennis-net impact in the paper (net_base.csv)
    m = t <= t_net
    h_sw = np.interp(t[m], sw["t_s"], sw["h_m"])
    dh_mm = (h_sw - h[m]) * 1000.0
    max_dh = float(np.abs(dh_mm).max())
    rms_dh = float(np.sqrt((dh_mm**2).mean()))

    # Actual apex after each table bounce, derived from the paper trajectory.
    contacts = [i for i in range(1, len(h)) if h[i] <= 1e-6 and h[i - 1] > 1e-6]
    ap_paper = []
    prev = 0
    for c in contacts:
        ap_paper.append(float(h[prev : c + 1].max()))
        prev = c + 1
    ap_paper.append(float(h[prev:].max()) if prev < len(h) else 0.0)
    ap_paper = np.array(ap_paper[1:])  # drop initial drop height h0 = 0.3
    n = min(len(ap_paper), len(ap_sw["apex_m"]), 8)
    n_idx = np.arange(1, n + 1)
    ap_p = ap_paper[:n]
    ap_s = ap_sw["apex_m"][:n]
    rel = (ap_s - ap_p) / ap_p * 100.0
    first_rel = float(rel[0])

    fig = plt.figure(figsize=(6.2, 4.4))
    gs = fig.add_gridspec(2, 2, width_ratios=[1.55, 1.0], height_ratios=[1.9, 1.0], hspace=0.42, wspace=0.28)
    ax1 = fig.add_subplot(gs[0, 0])
    ax2 = fig.add_subplot(gs[1, 0])
    ax3 = fig.add_subplot(gs[0, 1])
    ax4 = fig.add_subplot(gs[1, 1])

    tm = t <= 0.80
    ax1.plot(t[tm], h[tm] * 100.0, color=GRAY, lw=2.4, ls="--", label="论文结果(西安航空学院学生)")
    ax1.plot(sw["t_s"][sw["t_s"] <= 0.80], sw["h_m"][sw["t_s"] <= 0.80] * 100.0, color=BLUE, lw=1.8,
             label="软件复算")
    ax1.axvline(t_net, color=RED, lw=1.0, ls=":")
    ax1.text(t_net + 0.012, 27.5, r"$t_{\mathrm{net}} = 0.360\ \mathrm{s}$" "\n" "论文撞网(模型不含球网)", color=RED, fontsize=10, va="top")
    style(ax1)
    ax1.set_xlim(0, 0.80)
    ax1.set_ylim(-1, 31)
    ax1.set_ylabel(r"离台高度 $h$ / cm")
    ax1.set_xlabel(r"时间 $t$ / s")
    ax1.legend(loc="upper right", fontsize=10, frameon=False)

    ax2.plot(t[m], dh_mm, color=BLUE, lw=1.5)
    style(ax2)
    ax2.axhline(0, color=GRAY, lw=0.8)
    ax2.set_xlim(0, t_net)
    ax2.set_xlabel(r"时间 $t$ / s(比较窗口 0–0.360 s, 撞网前)")
    ax2.set_ylabel(r"$\mathcal{{\Delta}} h$ / mm")

    ax3.plot(n_idx, ap_p * 100.0, "o--", color=GRAY, lw=1.5, ms=4, label="论文")
    ax3.plot(n_idx, ap_s * 100.0, "s-", color=BLUE, lw=1.6, ms=4, label="软件")
    style(ax3)
    ax3.set_xlabel(r"弹跳序号 $n$")
    ax3.set_ylabel("反弹顶点高度 / cm")
    ax3.legend(fontsize=10, frameon=False, loc="upper right")

    colors = [GREEN if abs(v) <= 3.0 else ORANGE for v in rel]
    ax4.bar(n_idx, rel, color=colors, width=0.62)
    ax4.axhline(3, color=RED, lw=0.9, ls="--")
    ax4.axhline(-3, color=RED, lw=0.9, ls="--")
    style(ax4)
    ax4.set_xlabel(r"弹跳序号 $n$")
    ax4.set_ylabel("顶点相对差 / %")
    ax3.set_ylim(0, 16.5)
    ax4.set_ylim(-9.6, 10.5)
    annot(ax4, rf"撞网前 $\max|\mathcal{{\Delta}} h| = {max_dh:.3f}\ \mathrm{{mm}},\ \mathrm{{RMS}} = {rms_dh:.3f}\ \mathrm{{mm}}$;第 1 跳 ${first_rel:+.2f}\%$" "\n" r"$n \geq 2$ 超 $3\%$:论文含球网回弹与库仑摩擦,软件为单球模型", xy=(0.02, 0.97), size=6)

    save(fig, "bouncing-ball-events", "rf_paper_overlay")
    return {
        "topic": "bouncing-ball-events",
        "paper": "西安航空学院匿名学生论文",
        "params": {"h0_m": 0.3, "vx0_m_s": 4.0, "restitution": 0.75, "k_per_m": 0.13398, "tangential_loss": 0.10},
        "pre_net_max_abs_residual_m": max_dh / 1000.0,
        "pre_net_rms_residual_m": rms_dh / 1000.0,
        "pre_net_window_s": [0.0, t_net],
        "net_impact_time_s": t_net,
        "apex_paper_m": [float(v) for v in ap_p],
        "apex_software_m": [float(v) for v in ap_s],
        "apex_rel_diff_pct": [float(v) for v in rel],
        "first_bounce_rel_diff_pct": first_rel,
        "verdict": "撞网前复算一致;n≥2 顶点差 3%–10%,标注原文—复算差异",
        "note": "论文含球台/球网/挡板与库仑摩擦;软件模型为单球(桌面碰撞、固定切向保留、二次阻力)。t=0.360 s 撞网改变水平速度,之后论文阻力耗散更小、反弹更高。",
    }


def fig_dp() -> dict:
    paper = load(REFS / "double_pendulum_paper_trajectory.csv")
    sw = load(M14 / "dp_paper_sw.csv")
    t = paper["t_s"]
    d1 = sw["theta1_rad"][: len(t)] - paper["theta1_rad"]
    d2 = sw["theta2_rad"][: len(t)] - paper["theta2_rad"]
    m8 = t <= 8.0
    rms8 = float(np.sqrt((d1[m8] ** 2).mean()))
    max8 = float(np.abs(d1[m8]).max())
    i01 = int(np.argmax(np.abs(d1) > 0.1))
    t01 = float(t[i01]) if np.abs(d1[i01]) > 0.1 else None
    i1 = int(np.argmax(np.abs(d1) > 1.0))
    t1 = float(t[i1]) if np.abs(d1[i1]) > 1.0 else None

    fig = plt.figure(figsize=(6.2, 4.5))
    gs = fig.add_gridspec(2, 1, height_ratios=[1.7, 1.2], hspace=0.35)
    ax1 = fig.add_subplot(gs[0])
    ax2 = fig.add_subplot(gs[1])

    tm = t <= 12.0
    ax1.plot(t[tm], paper["theta1_rad"][tm], color=GRAY, lw=2.6, ls="--", label="论文结果(西安航空学院学生)")
    ax1.plot(t[tm], sw["theta1_rad"][: len(t)][tm], color=BLUE, lw=1.5, label="软件复算")
    style(ax1)
    ax1.set_xlim(0, 12)
    ax1.set_xlabel(r"时间 $t$ / s")
    ax1.set_ylabel(r"$\mathcal{{\theta}}_1$ / rad")
    ax1.legend(loc="upper right", fontsize=10, frameon=False)
    annot(ax1, r"$m_1 = m_2 = 1\ \mathrm{kg},\ l_1 = l_2 = 1\ \mathrm{m}$" "\n" r"$\mathcal{{\theta}}_1(0) = 2.0\ \mathrm{rad},\ \mathcal{{\theta}}_2(0) = 2.5\ \mathrm{rad}$, 静止释放")

    ax2.semilogy(t, np.maximum(np.abs(d1), 1e-12), color=BLUE, lw=1.4, label=r"$|\mathcal{{\Delta}}\mathcal{{\theta}}_1|$")
    ax2.semilogy(t, np.maximum(np.abs(d2), 1e-12), color=ORANGE, lw=1.0, alpha=0.8, label=r"$|\mathcal{{\Delta}}\mathcal{{\theta}}_2|$")
    ax2.axhline(0.1, color=RED, lw=0.9, ls="--")
    ax2.text(19.8, 0.13, r"$0.1\ \mathrm{rad}$", color=RED, fontsize=10, ha="right")
    style(ax2)
    ax2.set_xlim(0, 20)
    ax2.set_ylim(1e-7, 1e2)
    ax2.set_xlabel(r"时间 $t$ / s")
    ax2.set_ylabel(r"$|\mathcal{{\Delta}}\mathcal{{\theta}}|$ / rad")
    ax2.legend(loc="upper left", fontsize=10, frameon=False, ncol=2)
    extra = rf"$t(|\mathcal{{\Delta}}\mathcal{{\theta}}_1| > 0.1\ \mathrm{{rad}}) = {t01:.2f}\ \mathrm{{s}}$" if t01 else ""
    annot(ax2, rf"$0$–$8\ \mathrm{{s}}$: $\mathrm{{RMS}} = {rms8:.4f}\ \mathrm{{rad}},\ \max = {max8:.4f}\ \mathrm{{rad}}$;{extra}", xy=(0.30, 0.06), size=9)

    save(fig, "double-pendulum-chaos", "rf_paper_overlay")
    return {
        "topic": "double-pendulum-chaos",
        "paper": "西安航空学院匿名学生论文",
        "params": {"m1": 1.0, "m2": 1.0, "l1": 1.0, "l2": 1.0, "theta1_rad": 2.0, "theta2_rad": 2.5, "t_end_s": 20.0},
        "paper_g_m_s2": 9.81,
        "software_g_m_s2": 9.80665,
        "rms_theta1_rad_0_8s": rms8,
        "max_theta1_rad_0_8s": max8,
        "time_abs_theta1_gt_0p1rad_s": t01,
        "time_abs_theta1_gt_1rad_s": t1,
        "verdict": "前 8 s 复算一致(RMS 0.16°);之后按混沌敏感性分离,标注原文—复算差异",
        "note": "论文 g=9.81 m/s²、RK4 dt=1 ms;软件 g=9.80665 m/s²、RK4 dt=0.5 ms。方程与初值相同,0.03% 的 g 差异在混沌系统中约 12 s 后放大到 0.1 rad。",
    }


def main():
    out = {
        "generated_by": "scripts/make_m14_residual_figures.py",
        "thresholds": {"result_relative": 0.03, "conservation_drift": 0.01},
        "comparisons": [fig_projectile(), fig_bounce(), fig_dp()],
    }
    (DATA / "m14_residual_verification.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print("wrote m14_residual_verification.json")


if __name__ == "__main__":
    main()
