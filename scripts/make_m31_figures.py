# -*- coding: utf-8 -*-
"""Render M3.1 result figures (PNG + SVG) from 项目文档/data/m31."""
from __future__ import annotations

import csv
from collections import defaultdict
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import rcParams, font_manager
from matplotlib.colors import LinearSegmentedColormap
from matplotlib.patches import Circle, Rectangle

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "项目文档" / "data" / "m31"
OUT = BASE / "ui" / "public" / "figures"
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
rcParams["svg.hashsalt"] = "physsim-m31"
rcParams["savefig.bbox"] = "standard"
rcParams["savefig.pad_inches"] = 0.06
BLUE, ORANGE, GREEN, RED, PURPLE, GRAY, GRID = "#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#7f7f7f", "#dfe6ee"
CMAP = LinearSegmentedColormap.from_list("phys_blue_red", ["#1f3b73", "#4fa3e0", "#f4f4ec", "#ef9a63", "#9b2226"])


def style(ax):
    ax.grid(color=GRID, lw=0.7)
    ax.set_axisbelow(True)


def rows(name):
    with (DATA / name).open(encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh))


def save(fig, manifest, fig_id):
    d = OUT / manifest
    d.mkdir(parents=True, exist_ok=True)
    fig.tight_layout(); fig.savefig(d / f"{fig_id}.png", facecolor="white")
    fig.tight_layout(); fig.savefig(d / f"{fig_id}.svg", facecolor="white", format="svg")
    plt.close(fig)
    print("wrote", manifest, fig_id)


def heatgrid(data, xk, yk, vk):
    xs = np.array(sorted({float(r[xk]) for r in data}))
    ys = np.array(sorted({float(r[yk]) for r in data}))
    grid = np.full((len(ys), len(xs)), np.nan)
    for r in data:
        i = int(np.searchsorted(xs, float(r[xk])))
        j = int(np.searchsorted(ys, float(r[yk])))
        grid[j, i] = float(r[vk])
    return xs, ys, grid


def capacitor():
    xs, ys, z = heatgrid(rows("capacitor_plate.csv"), "x_mm", "y_mm", "potential_v")
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    im = ax.pcolormesh(xs, ys, z, shading="auto", cmap=CMAP)
    ax.contour(xs, ys, z, levels=10, colors="white", linewidths=0.45, alpha=0.8)
    ax.set_aspect("equal")
    ax.set_xlabel(r"$x$ / mm")
    ax.set_ylabel(r"$y$ / mm")
    ax.set_title("有限长平行板电容器的二维电势：板间近均匀、板端出现边缘场", fontsize=12)
    cb = fig.colorbar(im, ax=ax, pad=0.02)
    cb.set_label(r"电势 $\varphi$ / V")
    save(fig, "capacitor-field-fd", "rf_plate")
    mid = rows("capacitor_mid.csv")
    r = np.array([float(x["r_mm"]) for x in mid])
    en = np.array([float(x["e_numeric_v_m"]) for x in mid])
    ea = np.array([float(x["e_analytic_v_m"]) for x in mid])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(r, en, "o", ms=2.8, color=BLUE, label="有限差分")
    ax.plot(r, ea, color=ORANGE, lw=1.7, ls="--", label=r"解析 $E_r=V/(r\ln(R_2/R_1))$")
    ax.set_xlabel(r"$r$ / mm")
    ax.set_ylabel(r"$E_r$ / (V/m)")
    ax.set_title("同轴电容器中截面径向场：数值解与解析对数曲线对照", fontsize=12)
    ax.legend(frameon=False, loc="upper right")
    style(ax)
    save(fig, "capacitor-field-fd", "rf_coax")
    cc = rows("capacitor_compare.csv")
    labels = ["平行板", "同轴"]
    num = [float(x["numeric_pf_per_m"]) for x in cc]
    ana = [float(x["analytic_pf_per_m"]) for x in cc]
    xx = np.arange(2)
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.bar(xx - 0.18, num, width=0.34, color=BLUE, label="有限差分数值")
    ax.bar(xx + 0.18, ana, width=0.34, color=ORANGE, label="解析近似")
    for i in range(2):
        ax.text(xx[i] - 0.18, num[i] + 1.2, f"{num[i]:.2f}", ha="center", fontsize=10)
        ax.text(xx[i] + 0.18, ana[i] + 1.2, f"{ana[i]:.2f}", ha="center", fontsize=10)
    ax.set_xticks(xx); ax.set_xticklabels(labels)
    ax.set_ylabel("单位长度电容 / (pF/m)")
    ax.set_ylim(0, max(num) * 1.16)
    ax.set_title("数值电容与解析基准相比：平行板含边缘场，同轴差 0.16%", fontsize=12)
    ax.legend(frameon=False, fontsize=10, loc="upper right")
    style(ax)
    save(fig, "capacitor-field-fd", "rf_compare")


def dipole():
    data = rows("dipole_lines.csv")
    g = defaultdict(lambda: ([], []))
    for x in data:
        g[int(x["line"])][0].append(float(x["x_mm"])); g[int(x["line"])][1].append(float(x["y_mm"]))
    fig, ax = plt.subplots(figsize=(6.2, 5.0))
    cols = plt.get_cmap("tab20")
    for k, (x, y) in g.items():
        ax.plot(x, y, lw=0.9, color=cols(k % 20))
    ax.add_patch(Circle((0, 2), 0.20, color=RED, zorder=4))
    ax.add_patch(Circle((0, -2), 0.20, color=BLUE, zorder=4))
    ax.text(0.5, 2, "+q", color=RED, fontsize=12, va="center")
    ax.text(0.5, -2, "−q", color=BLUE, fontsize=12, va="center")
    ax.set_aspect("equal", adjustable="datalim")
    ax.set_xlabel(r"$x$ / mm"); ax.set_ylabel(r"$y$ / mm")
    ax.set_title("电偶极子的电场线追踪：从正电荷出发，部分终止于负电荷", fontsize=12)
    style(ax)
    save(fig, "dipole-field-lines", "rf_lines")
    f = rows("dipole_flux.csv")
    rr = np.array([float(x["radius_mm"]) for x in f])
    plus = np.array([float(x["plus_centered_vm"]) for x in f])
    origin = np.array([float(x["origin_centered_vm"]) for x in f])
    exp = np.array([float(x["expected_plus_vm"]) for x in f])
    qeps = float(exp.max())
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    sp = int(np.argmax(np.diff(rr) > 0.5)) + 1
    ax.plot(rr[:sp], plus[:sp] / qeps, "o", ms=3.0, color=BLUE, label=r"球心在 $+q$ 的数值通量")
    ax.plot(rr[sp:], plus[sp:] / qeps, "o", ms=3.0, color=BLUE)
    ax.plot(rr[:sp], exp[:sp] / qeps, color=ORANGE, lw=1.5, ls="--", label="高斯定律预期")
    ax.plot(rr[sp:], exp[sp:] / qeps, color=ORANGE, lw=1.5, ls="--")
    ax.plot(rr, origin / qeps, "s", ms=2.8, color=GREEN, label=r"球心在原点($q_{\rm enc}=0$)")
    ax.set_xlabel(r"高斯球半径 $R$ / mm")
    ax.set_ylabel(r"电通量 $\Phi_e/(q/\varepsilon_0)$")
    ax.set_title("Gauss 定理：包含单个电荷时通量恒定，包含等量异号电荷时为零", fontsize=12)
    ax.legend(frameon=False, fontsize=10, loc="center right")
    style(ax)
    save(fig, "dipole-field-lines", "rf_flux")


def droplet():
    tr = rows("droplet_trajectory.csv")
    x = np.array([float(r["x_mm"]) for r in tr]); y = np.array([float(r["y_mm"]) for r in tr])
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    ax.axhline(10, color=GRAY, lw=1.5); ax.axhline(-10, color=GRAY, lw=1.5)
    ax.plot([0, 80], [10, 10], color=GRAY, lw=1.5)
    ax.plot([0, 80], [-10, -10], color=GRAY, lw=1.5)
    ax.axvspan(0, 80, color="#f8d68b", alpha=0.08)
    ax.plot(x, y, color=BLUE, lw=2.0)
    ax.plot(x[-1], y[-1], "o", color=ORANGE, ms=5)
    ax.set_xlabel(r"水平坐标 $x$ / mm"); ax.set_ylabel(r"竖直偏转 $y$ / mm")
    ax.set_ylim(-10.5, 10.5)
    ax.set_title("带电液滴穿过平行板偏转场并进入漂移区(默认向上偏转)", fontsize=12)
    style(ax)
    save(fig, "charged-droplet-deflection", "rf_trajectory")
    vv = rows("droplet_voltage_scan.csv")
    V = np.array([float(r["voltage_v"]) for r in vv]); S = np.array([float(r["screen_y_mm"]) for r in vv]); hit = np.array([r["hits_plate"] == "true" for r in vv])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    m = ~hit
    ax.plot(V[m], S[m], "o-", ms=4, color=BLUE, label="穿出并到达屏")
    ax.plot(V[hit], np.full(hit.sum(), 10.0), "x", ms=7, color=RED, label="撞击上板")
    ax.set_xlabel(r"板间电压 $U$ / V"); ax.set_ylabel(r"屏幕偏转 $y$ / mm")
    ax.set_title("电压升高使偏转场增强：超过阈值后液滴打到极板", fontsize=12)
    ax.legend(frameon=False, fontsize=10, loc="center right")
    style(ax)
    save(fig, "charged-droplet-deflection", "rf_voltage")
    qq = rows("droplet_charge_scan.csv")
    Q = np.array([float(r["charge_fc"]) for r in qq]); SQ = np.array([float(r["screen_y_mm"]) for r in qq]); HQ = np.array([r["hits_plate"] == "true" for r in qq])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(Q[~HQ], SQ[~HQ], "o-", color=GREEN, lw=1.7, ms=4, label="屏幕偏转")
    if HQ.any(): ax.plot(Q[HQ], np.full(HQ.sum(), 10.0), "x", color=RED, label="撞击上板")
    ax.axvline(10, color=GRAY, ls="--", lw=1.0)
    ax.text(10.5, ax.get_ylim()[1] * 0.82, "默认 10 fC", color=GRAY, fontsize=10)
    ax.set_xlabel(r"液滴电荷 $q$ / fC"); ax.set_ylabel(r"屏幕偏转 $y$ / mm")
    ax.set_title("电荷越大，电场力越强，屏幕偏转越大", fontsize=12)
    ax.legend(frameon=False, fontsize=10, loc="lower right")
    style(ax)
    save(fig, "charged-droplet-deflection", "rf_charge")


def image():
    data = rows("image_lines.csv"); g = defaultdict(lambda: ([], []))
    for x in data:
        g[int(x["line"])][0].append(float(x["x_mm"])); g[int(x["line"])][1].append(float(x["y_mm"]))
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    for k, (x, y) in g.items(): ax.plot(x, y, lw=0.9, color=plt.get_cmap("tab20")(k % 20))
    ax.axhline(0, color="#16324a", lw=2.2)
    ax.add_patch(Circle((0, 10), 0.22, color=RED, zorder=4))
    ax.text(0.7, 10, "+q", color=RED, fontsize=12, va="center")
    ax.text(-28, -3.6, "接地导体平面  y = 0", color="#16324a", fontsize=10.5)
    ax.set_aspect("equal", adjustable="datalim")
    ax.set_xlabel(r"$x$ / mm"); ax.set_ylabel(r"$y$ / mm")
    ax.set_title("镜像法：正电荷的电场线垂直终止于接地导体平面", fontsize=12)
    style(ax)
    save(fig, "image-charge-conductor", "rf_lines")
    sf = rows("image_surface.csv")
    xs = np.array([float(r["x_mm"]) for r in sf]); sig = np.array([float(r["sigma_nc_m2"]) for r in sf])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(xs, sig, color=BLUE, lw=1.9)
    ax.fill_between(xs, sig, sig.min(), color=BLUE, alpha=0.12)
    ax.set_xlabel(r"平面坐标 $x$ / mm"); ax.set_ylabel(r"感应面电荷密度 $\sigma$ / (nC/m²)")
    ax.set_title("接地平面上的感应电荷：中心负电荷最多，远处按 $1/r^3$ 衰减", fontsize=12)
    style(ax)
    save(fig, "image-charge-conductor", "rf_surface")
    fs = rows("image_force_scan.csv")
    hh = np.array([float(r["height_mm"]) for r in fs]); F = np.array([float(r["force_n"]) for r in fs]) * 1e9
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(hh, F, "o-", color=PURPLE, ms=4.2, lw=1.6)
    ax.set_xlabel(r"电荷高度 $d$ / mm"); ax.set_ylabel(r"镜像吸引力 $F$ / nN")
    ax.set_title("镜像力随高度按 $1/d^2$ 衰减", fontsize=12)
    style(ax)
    save(fig, "image-charge-conductor", "rf_force")


def mixed():
    p = rows("mixed_profile.csv")
    y = np.array([float(r["y_mm"]) for r in p]); mc = np.array([float(r["phi_mc_v"]) for r in p]); an = np.array([float(r["phi_analytic_v"]) for r in p]); e = np.array([float(r["std_error_v"]) for r in p])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.errorbar(y, mc, yerr=e, fmt="o", ms=3.2, color=BLUE, ecolor=BLUE, elinewidth=0.8, capsize=2, label="Monte Carlo 随机游走")
    ax.plot(y, an, color=ORANGE, lw=1.9, label="分层介质解析解")
    ax.set_xlabel(r"高度 $y$ / mm"); ax.set_ylabel(r"电势 $\varphi$ / V")
    ax.set_title("随机游走电势剖面与两层介质的解析解对照", fontsize=12)
    ax.legend(frameon=False, fontsize=10, loc="upper left")
    style(ax)
    save(fig, "mixed-dielectric-mc", "rf_profile")
    xs, ys, z = heatgrid(rows("mixed_grid.csv"), "x_mm", "y_mm", "potential_v")
    fig, ax = plt.subplots(figsize=(6.2, 3.6))
    im = ax.pcolormesh(xs, ys, z, shading="auto", cmap=CMAP)
    ax.contour(xs, ys, z, levels=10, colors="white", lw=0.45, alpha=0.75)
    ax.axhline(9.75, color="white", lw=1.0, ls="--")
    ax.set_aspect("equal")
    ax.set_xlabel(r"$x$ / mm"); ax.set_ylabel(r"$y$ / mm")
    ax.set_title("混合边界二维电势：导电极板、介质界面与绝缘侧壁", fontsize=12)
    cb = fig.colorbar(im, ax=ax, pad=0.02); cb.set_label(r"电势 $\varphi$ / V")
    save(fig, "mixed-dielectric-mc", "rf_potential")
    w = rows("mixed_walk.csv"); g = defaultdict(lambda: ([], []))
    for x in w: g[int(x["walker"])][0].append(float(x["x_mm"])); g[int(x["walker"])][1].append(float(x["y_mm"]))
    fig, ax = plt.subplots(figsize=(6.2, 3.5))
    for k, (x, y) in g.items(): ax.plot(x, y, lw=0.7, alpha=0.8, color=plt.get_cmap("tab10")(k % 10))
    ax.set_xlim(0, 20); ax.set_ylim(0, 20)
    ax.set_xlabel(r"$x$ / mm"); ax.set_ylabel(r"$y$ / mm")
    ax.axhline(9.75, color=GRAY, lw=1.0, ls="--")
    ax.set_title("从界面出发的 6 条随机游走路径：到达上下电极即被吸收", fontsize=12)
    style(ax)
    save(fig, "mixed-dielectric-mc", "rf_walk")


if __name__ == "__main__":
    capacitor(); dipole(); droplet(); image(); mixed()
