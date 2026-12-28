# -*- coding: utf-8 -*-
"""Render M1.2 result figures from Rust-exported CSV data (项目文档/data/m12).

Outputs to ui/public/figures/<manifest-id>/<figure-id>.png, matching the
result_figures ids used by content/simulations/*.json.
"""
from __future__ import annotations

import csv
from collections import defaultdict
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import rcParams, font_manager

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "项目文档" / "data" / "m12"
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
GRAY = "#7f7f7f"
GRID = "#dfe6ee"


def style(ax):
    ax.grid(color=GRID, lw=0.7)
    ax.set_axisbelow(True)


def rows(name):
    with (DATA / name).open(encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def save(fig, manifest, fig_id):
    d = OUT / manifest
    d.mkdir(parents=True, exist_ok=True)
    fig.tight_layout(); fig.savefig(d / f"{fig_id}.png", facecolor="white")
    fig.tight_layout(); fig.savefig(d / f"{fig_id}.svg", facecolor="white", format="svg")
    plt.close(fig)
    print("wrote", manifest, fig_id)


# ---------------- airdrop ----------------
def airdrop():
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    data = defaultdict(lambda: ([], []))
    for r in rows("airdrop_traj.csv"):
        xs, ys = data[float(r["k"])]
        xs.append(float(r["x_m"]))
        ys.append(float(r["y_m"]))
    colors = {0.0: GRAY, 0.004: BLUE, 0.008: GREEN, 0.015: ORANGE}
    for k in [0.0, 0.004, 0.008, 0.015]:
        xs, ys = data[k]
        ax.plot(xs, ys, color=colors[k], lw=2.0 if k not in (0.0, 0.004) else 2.2,
                ls="--" if k == 0.0 else "-", label=r"$k = %.3g\,\mathrm{m^{-1}}$" % k + ("(无阻力)" if k == 0 else ""))
    ax.axhline(0, color="#8a99a8", lw=1.0)
    ax.set_xlabel(r"水平位移 $x$ / m")
    ax.set_ylabel(r"高度 $y$ / m")
    ax.set_xlim(left=0)
    ax.set_ylim(bottom=0)
    ax.legend(frameon=False, fontsize=10.5, loc="upper right")
    ax.set_title(r"$h_0 = 800\ \mathrm{m},\ v_0 = 25\ \mathrm{m/s}$ 的水平投放轨迹", fontsize=12)
    style(ax)
    save(fig, "airdrop-drag", "rf_trajectories")

    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    ks, ranges = [], []
    vac = 0.0
    for r in rows("airdrop_range.csv"):
        ks.append(float(r["k"]))
        ranges.append(float(r["range_m"]))
        vac = float(r["vacuum_m"])
    ax.plot(ks, ranges, color=BLUE, lw=2.2, label="有阻力射程")
    ax.axhline(vac, color=GRAY, ls="--", lw=1.4, label=r"无阻力解析 $R = %.1f\ \mathrm{m}$" % vac)
    ax.plot([0.004], [168.33], "o", color=ORANGE, ms=6, zorder=5)
    ax.annotate(r"$k = 0.004$" + "\n" + r"$R = 168.3\ \mathrm{m}$", xy=(0.004, 168.33), xytext=(0.009, 235),
                fontsize=10.5, arrowprops=dict(arrowstyle="->", color=ORANGE, lw=1))
    ax.set_xlabel(r"阻力参数 $k$ / m$^{-1}$")
    ax.set_ylabel(r"射程 $R$ / m")
    ax.set_xlim(0, 0.03)
    ax.set_ylim(0, vac * 1.08)
    ax.legend(frameon=False, fontsize=10.5)
    ax.set_title("射程随阻力参数的变化(参数扫描)", fontsize=12)
    style(ax)
    save(fig, "airdrop-drag", "rf_range_k")


# ---------------- brownian ----------------
def brownian():
    msd = rows("brownian_msd.csv")
    t = np.array([float(r["t_s"]) for r in msd])
    m = np.array([float(r["msd_m2"]) for r in msd]) * 1e12
    th = np.array([float(r["theory_m2"]) for r in msd]) * 1e12
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    ax.plot(t, m, "o-", color=BLUE, ms=4, lw=1.6, label=r"蒙特卡洛样本 $\mathrm{MSD}$ ($N = 2000$)")
    ax.plot(t, th, "--", color=ORANGE, lw=1.8, label=r"理论 $4Dt$")
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel(r"均方位移 $\langle r^2\rangle\ /\ \mathrm{\mathcal{\mu} m^2}$")
    ax.legend(frameon=False, fontsize=10.5)
    ax.set_title("均方位移随时间线性增长(Einstein 关系)", fontsize=12)
    style(ax)
    save(fig, "brownian-diffusion", "rf_msd")

    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    groups = defaultdict(lambda: ([], []))
    for r in rows("brownian_paths.csv"):
        xs, ys = groups[int(r["particle"])]
        xs.append(float(r["x_um"]))
        ys.append(float(r["y_um"]))
    cmap = plt.get_cmap("tab20")
    for i in sorted(groups):
        xs, ys = groups[i]
        ax.plot(xs, ys, color=cmap(i % 20), lw=0.9, alpha=0.85)
        ax.plot(xs[0], ys[0], "o", color="#16324a", ms=2.5)
    ax.plot(0, 0, "o", color=ORANGE, ms=5, zorder=6)
    ax.set_aspect("equal", adjustable="datalim")
    ax.set_xlabel(r"$x$ / $\mathcal{\mu}\mathrm{m}$")
    ax.set_ylabel(r"$y$ / $\mathcal{\mu}\mathrm{m}$")
    ax.set_title("16 条样本粒子的二维随机游走(4 s)", fontsize=12)
    style(ax)
    save(fig, "brownian-diffusion", "rf_paths")


# ---------------- tunneling ----------------
def tunneling():
    te = rows("tunnel_te.csv")
    e = np.array([float(r["energy_ev"]) for r in te])
    l0 = np.array([float(r["log10_t_default"]) for r in te])
    l1 = np.array([float(r["log10_t_high"]) for r in te])
    l2 = np.array([float(r["log10_t_wide"]) for r in te])
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    ax.plot(e, l0, color=BLUE, lw=2.2, label=r"$V_0 = 0.8\ \mathrm{eV},\ a = 0.8\ \mathrm{nm}$")
    ax.plot(e, l1, color=ORANGE, lw=1.6, ls="--", label=r"$V_0 = 1.0\ \mathrm{eV},\ a = 0.8\ \mathrm{nm}$")
    ax.plot(e, l2, color=GREEN, lw=1.6, ls=":", label=r"$V_0 = 0.8\ \mathrm{eV},\ a = 1.2\ \mathrm{nm}$")
    ax.axvline(0.5, color=GRAY, lw=1.0, ls="-.")
    ax.plot([0.5], [float(np.log10(0.041273))], "o", color=RED, ms=6, zorder=6)
    ax.annotate(r"$E_0 = 0.5\ \mathrm{eV}$" + "\n" + r"$T = 4.13\%$", xy=(0.5, -1.384), xytext=(0.63, -3.1),
                fontsize=10.5, arrowprops=dict(arrowstyle="->", color=RED, lw=1))
    ax.set_xlabel(r"入射能量 $E$ / eV")
    ax.set_ylabel(r"$\log_{10} T$")
    ax.set_ylim(-9, 0.4)
    ax.legend(frameon=False, fontsize=10.5, loc="lower right")
    ax.set_title("方势垒透射系数随能量变化(传输矩阵)", fontsize=12)
    style(ax)
    save(fig, "barrier-tunneling", "rf_te_curve")

    frames = defaultdict(lambda: ([], []))
    ftimes = {}
    for r in rows("tunnel_frames.csv"):
        fi = int(r["frame"])
        ftimes[fi] = float(r["t_fs"])
        xs, ys = frames[fi]
        xs.append(float(r["x_nm"]))
        ys.append(float(r["psi2"]))
    fig, ax = plt.subplots(figsize=(6.2, 3.3))
    cols = [GRAY, "#2ca02c", BLUE, ORANGE, RED]
    for idx, (fi, (xs, ys)) in enumerate(sorted(frames.items())):
        ax.plot(xs, ys, color=cols[idx % len(cols)], lw=1.6 if idx not in (0, 4) else 2.0,
                alpha=0.9, label=r"$t = %.0f\ \mathrm{fs}$" % ftimes[fi])
    ax.axvspan(-0.4, 0.4, color="#d9dde2", alpha=0.8, label="势垒 0.8 nm")
    ax.set_xlim(-90, 90)
    ax.set_xlabel(r"位置 $x$ / nm")
    ax.set_ylabel(r"$|\mathcal{\psi}(x,t)|^2\ /\ \mathrm{nm^{-1}}$")
    ax.legend(frameon=False, fontsize=10.5, loc="upper right")
    ax.set_title("高斯波包入射方势垒的 Crank–Nicolson 演化", fontsize=12)
    style(ax)
    save(fig, "barrier-tunneling", "rf_wavepacket")

    prob = rows("tunnel_prob.csv")
    t = np.array([float(r["t_fs"]) for r in prob])
    pl = np.array([float(r["p_left"]) for r in prob])
    pb = np.array([float(r["p_barrier"]) for r in prob])
    pr = np.array([float(r["p_right"]) for r in prob])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(t, pl, color=BLUE, lw=1.8, label=r"左侧 $P_L$")
    ax.plot(t, pb, color=ORANGE, lw=1.8, label=r"势垒区 $P_B$")
    ax.plot(t, pr, color=GREEN, lw=1.8, label=r"右侧(透射) $P_R$")
    ax.set_xlabel(r"时间 $t$ / fs")
    ax.set_ylabel("概率")
    ax.set_ylim(0, 1.02)
    ax.legend(frameon=False, fontsize=10.5, loc="center right")
    ax.set_title("分区概率随时间的演化(总概率守恒)", fontsize=12)
    style(ax)
    save(fig, "barrier-tunneling", "rf_probability")


# ---------------- phase shift ----------------
def phase_shift():
    n = 96
    fr = np.zeros((4, n, n))
    for r in rows("phase_fringes.csv"):
        fr[int(r["frame"]), int(r["iy"]), int(r["ix"])] = float(r["val"])
    fig, axes = plt.subplots(2, 2, figsize=(6.2, 4.4))
    labels = [r"(1) $0$", r"(2) $\mathcal{\pi}/2$", r"(3) $\mathcal{\pi}$", r"(4) $3\mathcal{\pi}/2$"]
    for k, ax in enumerate(axes.flat):
        ax.imshow(fr[k], cmap="gray", origin="lower", vmin=0.1, vmax=1.9)
        ax.set_title(labels[k], fontsize=10.5)
        ax.set_xticks([])
        ax.set_yticks([])
    fig.suptitle("四步相移干涉图(含噪声 0.03)", fontsize=12)
    fig.tight_layout(rect=(0, 0, 1, 0.96))
    save(fig, "phase-shift-interferometry", "rf_fringes")

    prof = rows("phase_profile.csv")
    idx = np.arange(len(prof))
    truth = np.array([float(r["truth_rad"]) for r in prof])
    got = np.array([float(r["retrieved_rad"]) for r in prof])
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    ax.plot(idx, truth, color=BLUE, lw=2.4, label="输入相位(对齐活塞后)")
    ax.plot(idx, got, color=ORANGE, lw=1.6, ls="--", label="四步法解包裹重建")
    ax.set_xlabel("中心行像素序号")
    ax.set_ylabel(r"相位 $\mathcal{\varphi}$ / rad")
    ax.legend(frameon=False, fontsize=10.5)
    ax.set_title("中心行相位剖面：真值与重建(噪声 0.03, RMSE 0.021 rad)", fontsize=12)
    style(ax)
    save(fig, "phase-shift-interferometry", "rf_profile")

    scan = rows("phase_noise_scan.csv")
    nz = np.array([float(r["noise"]) for r in scan])
    rm = np.array([float(r["rmse_rad"]) for r in scan])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(nz, rm, "o-", color=BLUE, lw=1.8, ms=5)
    ax.axvline(0.03, color=ORANGE, ls="--", lw=1.2)
    ax.plot([0.03], [0.02137], "o", color=ORANGE, ms=6, zorder=5)
    ax.annotate(r"默认噪声 $0.03$" + "\n" + r"$\mathrm{RMSE} = 0.021\ \mathrm{rad}$", xy=(0.03, 0.02137), xytext=(0.055, 0.018),
                fontsize=10.5, arrowprops=dict(arrowstyle="->", color=ORANGE, lw=1))
    ax.set_xlabel("强度噪声水平(相对调制幅度)")
    ax.set_ylabel(r"相位重建 $\mathrm{RMSE}$ / rad")
    ax.set_title("相位误差随噪声的变化", fontsize=12)
    style(ax)
    save(fig, "phase-shift-interferometry", "rf_noise_scan")


# ---------------- soliton ----------------
def soliton():
    mp = rows("soliton_map.csv")
    zs = sorted({float(r["z_ld"]) for r in mp})
    ts = sorted({float(r["t_ps"]) for r in mp})
    zidx = {v: i for i, v in enumerate(zs)}
    tidx = {v: i for i, v in enumerate(ts)}
    arr = np.zeros((len(zs), len(ts)))
    for r in mp:
        arr[zidx[float(r["z_ld"])], tidx[float(r["t_ps"])]] = float(r["power_w"])
    fig, ax = plt.subplots(figsize=(6.2, 3.4))
    im = ax.pcolormesh(ts, zs, arr, shading="auto", cmap="inferno")
    ax.set_xlim(-6, 6)
    ax.set_xlabel(r"延迟 $T$ / ps")
    ax.set_ylabel(r"传输距离 $z\ /\ L_D$")
    ax.set_title(r"二阶孤子 $(N = 2)$ 强度演化：周期压缩与恢复", fontsize=12)
    cbar = fig.colorbar(im, ax=ax, pad=0.02)
    cbar.set_label(r"功率 $|A|^2\ /\ \mathrm{W}$")
    save(fig, "fiber-soliton", "rf_evolution")

    prof = rows("soliton_n1_profiles.csv")
    t = np.array([float(r["t_ps"]) for r in prof])
    init = np.array([float(r["init_w"]) for r in prof])
    fin = np.array([float(r["final_w"]) for r in prof])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(t, init, color=BLUE, lw=2.4, label=r"$z = 0$")
    ax.plot(t, fin, color=ORANGE, lw=1.7, ls="--", label=r"$z = 4\,L_D$")
    ax.set_xlim(-6, 6)
    ax.set_xlabel(r"延迟 $T$ / ps")
    ax.set_ylabel(r"功率 $|A|^2$ / W")
    ax.legend(frameon=False, fontsize=10.5)
    ax.set_title(r"基孤子 $(N = 1)$ 波形在传输中保持不变", fontsize=12)
    style(ax)
    save(fig, "fiber-soliton", "rf_n1_profiles")

    pk = rows("soliton_n2_peak.csv")
    z = np.array([float(r["z_ld"]) for r in pk])
    p = np.array([float(r["peak_w"]) for r in pk])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(z, p, color=BLUE, lw=2.0)
    ax.axhline(p[0], color=GRAY, ls="--", lw=1.2, label=f"初始峰值 {p[0]:.1f} W")
    ax.set_xlabel(r"传输距离 $z$ / $L_D$")
    ax.set_ylabel("峰值功率 / W")
    ax.legend(frameon=False, fontsize=10.5)
    ax.set_title("二阶孤子峰值功率随距离的呼吸振荡", fontsize=12)
    style(ax)
    save(fig, "fiber-soliton", "rf_n2_peak")


if __name__ == "__main__":
    airdrop()
    brownian()
    tunneling()
    phase_shift()
    soliton()
