# -*- coding: utf-8 -*-
"""Render M2.2 result figures (PNG + SVG) from 项目文档/data/m22."""
from __future__ import annotations

import csv
from collections import defaultdict
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import rcParams, font_manager
from matplotlib.patches import Circle, Rectangle

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "项目文档" / "data" / "m22"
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
rcParams["svg.hashsalt"] = "physsim"
rcParams["savefig.bbox"] = "standard"
rcParams["savefig.pad_inches"] = 0.06
BLUE, ORANGE, GREEN, RED, PURPLE, GRAY, GRID = "#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#7f7f7f", "#dfe6ee"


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


def thermal():
    g = defaultdict(lambda: ([], []))
    for r in rows("thermal_profiles.csv"):
        g[float(r["time_s"])][0].append(float(r["x_mm"]))
        g[float(r["time_s"])][1].append(float(r["temperature_k"]))
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    cols = [GRAY, BLUE, ORANGE, GREEN, PURPLE, RED]
    for (t, (x, temp)), c in zip(g.items(), cols):
        ax.plot(x, temp, color=c, lw=1.8, label=rf"$t={t:g}$ s")
    for b in (5, 15, 18):
        ax.axvline(b, color="#8a99a8", lw=0.9, ls="--")
    ax.set_xlim(0, 18)
    ax.set_xlabel(r"厚度坐标 $x$ / mm")
    ax.set_ylabel(r"温度 $T$ / K")
    ax.set_title("三层热防护结构的温度剖面：主要温降在气凝胶层", fontsize=12)
    ax.legend(frameon=False, fontsize=10, ncol=2, loc="lower left")
    style(ax)
    save(fig, "thermal-protection-fd", "rf_profiles")
    h = rows("thermal_history.csv")
    t = np.array([float(r["time_s"]) for r in h])
    front = np.array([float(r["front_k"]) for r in h])
    back = np.array([float(r["back_k"]) for r in h])
    flux = np.array([float(r["heat_flux_hot_w_m2"]) for r in h])
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    l1, = ax.plot(t, front, color=ORANGE, lw=2, label="热面温度")
    l2, = ax.plot(t, back, color=BLUE, lw=2, label="冷面温度")
    ax.axhline(373.15, color=GRAY, lw=0.9, ls=":")
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel(r"温度 $T$ / K")
    style(ax)
    ax2 = ax.twinx()
    l3, = ax2.plot(t, flux / 1000, color=PURPLE, lw=1.5, ls="--", label="热面热流")
    ax2.set_ylabel(r"热流 $q''_{\mathrm{hot}}$ / (kW/m$^2$)")
    ax2.tick_params(axis="y", direction="in", width=1.5, colors=PURPLE)
    ax2.spines["right"].set_color(PURPLE)
    ax.set_title("冷热面升温历史与热面热流", fontsize=12)
    ax.legend([l1, l2, l3], [l1.get_label(), l2.get_label(), l3.get_label()], frameon=False, fontsize=10, loc="center right")
    save(fig, "thermal-protection-fd", "rf_history")
    sens = rows("thermal_sensitivity.csv")
    names = {"default": "默认", "thick20": "加厚至20 mm", "low-k": "低导热 k", "high-h": "强对流 h"}
    vals = [float(r["back_k"]) for r in sens]
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    bars = ax.bar(range(len(vals)), vals, color=[BLUE, ORANGE, GREEN, PURPLE], width=0.62)
    for i, v in enumerate(vals):
        ax.text(i, v + 3, f"{v:.1f} K", ha="center", fontsize=10.5, color="#222222")
    ax.set_xticks(range(len(vals)))
    ax.set_xticklabels([names.get(r["case"], r["case"]) for r in sens])
    ax.set_ylabel(r"$t=t_{\mathrm{end}}$ 时冷面温度 / K")
    ax.set_ylim(300, max(vals) * 1.08)
    ax.set_title("隔热参数对照：冷面温度越低，防护越好", fontsize=12)
    style(ax)
    save(fig, "thermal-protection-fd", "rf_sensitivity")


def gas_diffusion():
    ms = rows("gas_msd.csv")
    t = np.array([float(r["time_s"]) for r in ms]) * 1e9
    m = np.array([float(r["msd_m2"]) for r in ms]) * 1e12
    th = np.array([float(r["theory_m2"]) for r in ms]) * 1e12
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    ax.plot(t, m, "o", ms=2.8, color=BLUE, label="三维随机飞行样本")
    ax.plot(t, th, color=ORANGE, lw=1.8, ls="--", label=r"理论 $6Dt$")
    ax.set_xlabel(r"时间 $t$ / ns")
    ax.set_ylabel(r"均方位移 $\langle r^2\rangle$ / $\mathrm{\mathcal{\mu}m^2}$")
    ax.set_title("均方位移随时间线性增长：随机飞行符合 Einstein 关系", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="upper left")
    style(ax)
    save(fig, "gas-diffusion-random-walk", "rf_msd")
    hi = rows("gas_hist.csv")
    x = np.array([float(r["dx_um"]) for r in hi])
    h = np.array([float(r["hist_pdf_per_um"]) for r in hi])
    gp = np.array([float(r["gauss_pdf_per_um"]) for r in hi])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.bar(x, h, width=x[1] - x[0], color=BLUE, alpha=0.55, edgecolor="white", label="Monte Carlo 直方图")
    ax.plot(x, gp, color=ORANGE, lw=2.0, label="高斯扩散 pdf")
    ax.set_xlabel(r"末态 $x$ 位移 / $\mathrm{\mathcal{\mu}m}$")
    ax.set_ylabel(r"概率密度 / $\mathrm{\mathcal{\mu}m^{-1}}$")
    ax.set_title("末态位移分布：样本直方图与扩散高斯分布对照", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="upper left")
    style(ax)
    save(fig, "gas-diffusion-random-walk", "rf_hist")
    gr = defaultdict(lambda: ([], []))
    for r in rows("gas_traj.csv"):
        gr[int(r["particle"])][0].append(float(r["x_um"]))
        gr[int(r["particle"])][1].append(float(r["y_um"]))
    fig, ax = plt.subplots(figsize=(6.2, 4.0))
    cmap = plt.get_cmap("tab20")
    for ip, (x, y) in gr.items():
        ax.plot(x, y, color=cmap(ip % 20), lw=0.85, alpha=0.9)
        ax.plot(x[0], y[0], "o", color="#16324a", ms=2.5)
    ax.set_aspect("equal", adjustable="datalim")
    ax.set_xlabel(r"$x$ / $\mathrm{\mathcal{\mu}m}$")
    ax.set_ylabel(r"$y$ / $\mathrm{\mathcal{\mu}m}$")
    ax.set_title("前 12 个粒子的 x--y 投影随机飞行轨迹", fontsize=12)
    style(ax)
    save(fig, "gas-diffusion-random-walk", "rf_traj")


def hard_sphere():
    sn = rows("hs_snapshot.csv")
    xs = np.array([float(r["x_m"]) for r in sn]) * 1e6
    ys = np.array([float(r["y_m"]) for r in sn]) * 1e6
    # radius from phi=0.04, N=36, L=1 um
    rad = np.sqrt(0.04 * 1.0 / (np.pi * 36)) * 1.0
    fig, ax = plt.subplots(figsize=(6.2, 4.4))
    ax.add_patch(Rectangle((0, 0), 1, 1, fill=False, ec="#16324a", lw=1.8))
    for x, y in zip(xs, ys):
        ax.add_patch(Circle((x, y), rad, facecolor=BLUE, edgecolor="white", lw=0.8, alpha=0.85))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.set_aspect("equal")
    ax.set_xlabel(r"$x/L$")
    ax.set_ylabel(r"$y/L$")
    ax.set_title("二维硬圆盘末帧快照(N=36，φ=0.04)", fontsize=12)
    style(ax)
    save(fig, "hard-sphere-md", "rf_snapshot")
    sp = rows("hs_speed.csv")
    v = np.array([float(r["speed_m_s"]) for r in sp])
    h = np.array([float(r["hist_pdf"]) for r in sp])
    th = np.array([float(r["theory_pdf"]) for r in sp])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.bar(v, h, width=v[1] - v[0], color=BLUE, alpha=0.55, edgecolor="white", label="事件驱动 MD 采样")
    ax.plot(v, th, color=ORANGE, lw=2.0, label="二维 Maxwell 理论")
    ax.set_xlabel(r"速率 $v$ / (m/s)")
    ax.set_ylabel(r"概率密度 / (s/m)")
    ax.set_title("硬圆盘速率分布：与二维麦克斯韦分布对照", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="upper right")
    style(ax)
    save(fig, "hard-sphere-md", "rf_speed")
    ps = rows("hs_pressure_scan.csv")
    phi = np.array([float(r["packing"]) for r in ps])
    ratio = np.array([float(r["pressure_ratio"]) for r in ps])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(phi, ratio, "o-", color=BLUE, lw=1.8, ms=5)
    ax.axhline(1.0, color=GRAY, lw=1.0, ls="--", label="二维理想气体")
    ax.set_xlabel(r"面积填充率 $\phi$")
    ax.set_ylabel(r"$p_{\mathrm{wall}}/p_{\mathrm{ideal}}$")
    ax.set_title("硬圆盘排斥关联使压强比随填充率上升", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5)
    style(ax)
    save(fig, "hard-sphere-md", "rf_pressure_scan")


def otto():
    pv = rows("otto_pv.csv")
    v = np.array([float(r["v_m3_per_mol"]) for r in pv]) * 1000
    p = np.array([float(r["p_kpa"]) for r in pv])
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    ax.plot(v, p, color=BLUE, lw=2.0)
    ax.fill_between(v, p, p.min(), color=BLUE, alpha=0.08)
    ax.set_xlabel(r"摩尔体积 $V$ / (L/mol)")
    ax.set_ylabel(r"压强 $p$ / kPa")
    ax.set_title("奥托循环 p–V 图(r=10，最高温度 1800 K)", fontsize=12)
    style(ax)
    save(fig, "otto-cycle-integration", "rf_pv")
    ts = rows("otto_ts.csv")
    s = np.array([float(r["entropy_j_per_mol_k"]) for r in ts])
    t = np.array([float(r["temperature_k"]) for r in ts])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(s, t, color=PURPLE, lw=2.0)
    ax.set_xlabel(r"熵 $S$ / (J mol$^{-1}$ K$^{-1}$)")
    ax.set_ylabel(r"温度 $T$ / K")
    ax.set_title("奥托循环 T–S 图：两条等熵线与两条等容线", fontsize=12)
    style(ax)
    save(fig, "otto-cycle-integration", "rf_ts")
    es = rows("otto_ratio_scan.csv")
    r = np.array([float(x["ratio"]) for x in es])
    ea = np.array([float(x["efficiency_analytic"]) for x in es])
    en = np.array([float(x["efficiency_numeric"]) for x in es])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(r, ea * 100, color=BLUE, lw=2.0, label="解析 $1-r^{1-\\gamma}$")
    ax.plot(r[::3], en[::3] * 100, "o", color=ORANGE, ms=4.0, label="辛普森数值效率")
    ax.set_xlabel(r"压缩比 $r$")
    ax.set_ylabel(r"热效率 $\mathcal{\eta}$ / %")
    ax.set_title("压缩比升高提高理想奥托循环效率", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="lower right")
    style(ax)
    save(fig, "otto-cycle-integration", "rf_efficiency")


def dsmc():
    fl = rows("dsmc_flow.csv")
    x = np.array([float(r["x_m"]) for r in fl])
    y = np.array([float(r["y_m"]) for r in fl])
    sp = np.array([float(r["speed_m_s"]) for r in fl])
    fig, ax = plt.subplots(figsize=(6.2, 3.5))
    sc = ax.scatter(x, y, c=sp, s=12, cmap="plasma", alpha=0.85, linewidths=0)
    ax.add_patch(Rectangle((0, -0.3), 1.2, 0.6, fill=False, ec="#16324a", lw=1.5))
    ax.add_patch(Circle((0.35, 0.0), 0.1, facecolor="#9aa7b4", edgecolor="#16324a", lw=1.5, zorder=4))
    cb = fig.colorbar(sc, ax=ax, pad=0.02)
    cb.set_label(r"速率 $v$ / (m/s)")
    ax.set_xlim(0, 1.2)
    ax.set_ylim(-0.3, 0.3)
    ax.set_aspect("equal")
    ax.set_xlabel(r"$x$ / m")
    ax.set_ylabel(r"$y$ / m")
    ax.set_title(r"稀薄气体绕圆柱末帧粒子分布($\mathrm{Kn}=0.3$，$M=0.6$)", fontsize=12)
    save(fig, "dsmc-rarefied-flow", "rf_flow")
    sh = rows("dsmc_speed.csv")
    v = np.array([float(r["speed_m_s"]) for r in sh])
    h = np.array([float(r["hist_pdf"]) for r in sh])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.bar(v, h, width=v[1] - v[0], color=ORANGE, alpha=0.65, edgecolor="white")
    ax.set_xlabel(r"速率 $v$ / (m/s)")
    ax.set_ylabel(r"概率密度 / (s/m)")
    ax.set_title("DSMC 采样速率分布：后半程 600 个模拟粒子合并", fontsize=12)
    style(ax)
    save(fig, "dsmc-rarefied-flow", "rf_speed")
    tm = rows("dsmc_temperature.csv")
    t = np.array([float(r["time_s"]) for r in tm]) * 1000
    temp = np.array([float(r["temperature_k"]) for r in tm])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(t, temp, color=BLUE, lw=1.6, label="采样热运动温度")
    ax.axhline(300.0, color=ORANGE, lw=1.4, ls="--", label="来流静温 300 K")
    ax.set_xlabel(r"时间 $t$ / ms")
    ax.set_ylabel(r"热运动温度 $T$ / K")
    ax.set_ylim(260, 310)
    ax.set_title("稀薄绕流的统计温度采样：平均约 283 K", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="lower right")
    style(ax)
    save(fig, "dsmc-rarefied-flow", "rf_temperature")


def carnot():
    pv = rows("carnot_pv.csv")
    v = np.array([float(r["v_m3_per_mol"]) for r in pv])
    p = np.array([float(r["p_kpa"]) for r in pv])
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    ax.plot(v, p, color=BLUE, lw=2.0)
    ax.set_xlabel(r"摩尔体积 $V$ / (m$^3$/mol)")
    ax.set_ylabel(r"压强 $p$ / kPa")
    ax.set_title("卡诺循环 p–V 图：两等温线、两绝热线闭合", fontsize=12)
    style(ax)
    save(fig, "carnot-refrigerator", "rf_pv")
    ts = rows("carnot_ts.csv")
    s = np.array([float(r["entropy_j_per_mol_k"]) for r in ts])
    t = np.array([float(r["temperature_k"]) for r in ts])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(s, t, color=PURPLE, lw=2.0)
    ax.set_xlabel(r"熵 $S$ / (J mol$^{-1}$ K$^{-1}$)")
    ax.set_ylabel(r"温度 $T$ / K")
    ax.set_title("卡诺循环 T–S 图：矩形面积即净功", fontsize=12)
    style(ax)
    save(fig, "carnot-refrigerator", "rf_ts")
    sc = rows("carnot_scan.csv")
    tc = np.array([float(r["t_cold_k"]) for r in sc])
    e0 = np.array([float(r["efficiency"]) for r in sc]) * 100
    e1 = np.array([float(r["efficiency_loss30"]) for r in sc]) * 100
    c0 = np.array([float(r["cop_cooling"]) for r in sc])
    c1 = np.array([float(r["cop_cooling_loss30"]) for r in sc])
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    l1, = ax.plot(tc, e0, color=BLUE, lw=1.9, label="可逆效率")
    l2, = ax.plot(tc, e1, color=BLUE, lw=1.5, ls="--", label="30%损失效率")
    ax.set_xlabel(r"低温热源 $T_c$ / K")
    ax.set_ylabel(r"热机效率 $\mathcal{\eta}$ / %")
    style(ax)
    ax2 = ax.twinx()
    l3, = ax2.plot(tc, c0, color=ORANGE, lw=1.8, label="可逆制冷系数")
    l4, = ax2.plot(tc, c1, color=ORANGE, lw=1.4, ls=":", label="30%损失制冷系数")
    ax2.set_ylabel(r"制冷系数 COP$_c$")
    ax2.tick_params(axis="y", direction="in", width=1.5, colors=ORANGE)
    ax2.spines["right"].set_color(ORANGE)
    ax.set_title("低温热源降低：可逆效率与制冷系数同时提高", fontsize=12)
    ax.legend([l1, l2, l3, l4], [l1.get_label(), l2.get_label(), l3.get_label(), l4.get_label()], frameon=False, fontsize=10, loc="upper right")
    save(fig, "carnot-refrigerator", "rf_scan")


def equipartition():
    df = rows("equip_pdf.csv")
    x = np.array([float(r["energy_kt"]) for r in df])
    mc = np.array([float(r["pdf_mc"]) for r in df])
    th = np.array([float(r["pdf_theory"]) for r in df])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.bar(x, mc, width=x[1] - x[0], color=BLUE, alpha=0.55, edgecolor="white", label="蒙特卡洛直方图")
    ax.plot(x, th, color=ORANGE, lw=2.0, label=r"理论 $\Gamma(i/2,1)$")
    ax.set_xlabel(r"约化能量 $x=E/(k_BT)$")
    ax.set_ylabel("概率密度")
    ax.set_title("五个二次自由度的能量分布：均值 2.5 kBT", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="upper right")
    style(ax)
    save(fig, "equipartition-heat-capacity", "rf_pdf")
    rr = rows("equip_running.csv")
    n = np.array([float(r["samples"]) for r in rr])
    mu = np.array([float(r["running_mean_kt"]) for r in rr])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(n, mu, color=BLUE, lw=1.7)
    ax.axhline(2.5, color=ORANGE, lw=1.4, ls="--", label=r"能量均分 $i/2=2.5$")
    ax.set_xscale("log")
    ax.set_xlabel("蒙特卡洛样本数 $N$")
    ax.set_ylabel(r"累计平均能量 / $k_BT$")
    ax.set_title("运行样本均值向能量均分值收敛", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="upper right")
    style(ax)
    save(fig, "equipartition-heat-capacity", "rf_running")
    cp = rows("equip_capacity.csv")
    dof = np.array([float(r["dof"]) for r in cp])
    cv = np.array([float(r["cv_molar"]) for r in cp])
    cpv = np.array([float(r["cp_molar"]) for r in cp])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(dof, cv, "o-", color=BLUE, lw=1.8, ms=4.5, label="$C_V$")
    ax.plot(dof, cpv, "s-", color=ORANGE, lw=1.8, ms=4.5, label="$C_p$")
    ax.set_xlabel("二次自由度 $i$")
    ax.set_ylabel(r"摩尔热容 / (J mol$^{-1}$ K$^{-1}$)")
    ax.set_title("每个经典二次自由度贡献 $k_B/2$，C_p 比 C_V 高 R", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="upper left")
    style(ax)
    save(fig, "equipartition-heat-capacity", "rf_capacity")


def mean_free_path():
    df = rows("mfp_pdf.csv")
    v = np.array([float(r["relative_speed_m_s"]) for r in df])
    mc = np.array([float(r["pdf_mc"]) for r in df])
    th = np.array([float(r["pdf_theory"]) for r in df])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.bar(v, mc, width=v[1] - v[0], color=BLUE, alpha=0.55, edgecolor="white", label="8000 对样本")
    ax.plot(v, th, color=ORANGE, lw=2.0, label="Maxwell 型相对速率理论")
    ax.set_xlabel(r"相对速率 $g$ / (m/s)")
    ax.set_ylabel(r"概率密度 / (s/m)")
    ax.set_title("平均相对速率验证：样本均值 664.1 m/s", fontsize=12)
    ax.legend(frameon=False, fontsize=10, loc="upper right")
    style(ax)
    save(fig, "mean-free-path-collisions", "rf_pdf")
    ps = rows("mfp_pressure.csv")
    p = np.array([float(r["pressure_kpa"]) for r in ps])
    la = np.array([float(r["lambda_m"]) for r in ps]) * 1e9
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(p, la, color=BLUE, lw=2.0)
    ax.set_xlabel(r"压强 $p$ / kPa")
    ax.set_ylabel(r"平均自由程 $\mathcal{\lambda}$ / nm")
    ax.set_title("平均自由程与压强成反比", fontsize=12)
    style(ax)
    save(fig, "mean-free-path-collisions", "rf_pressure")
    ds = rows("mfp_diameter.csv")
    d = np.array([float(r["diameter_nm"]) for r in ds])
    ld = np.array([float(r["lambda_nm"]) for r in ds])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(d * d, ld, color=ORANGE, lw=2.0)
    ax.set_xlabel(r"有效直径平方 $d^2$ / nm$^2$")
    ax.set_ylabel(r"平均自由程 $\mathcal{\lambda}$ / nm")
    ax.set_title("平均自由程与有效直径平方成反比", fontsize=12)
    style(ax)
    save(fig, "mean-free-path-collisions", "rf_diameter")


if __name__ == "__main__":
    thermal()
    gas_diffusion()
    hard_sphere()
    otto()
    dsmc()
    carnot()
    equipartition()
    mean_free_path()
