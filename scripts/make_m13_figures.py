# -*- coding: utf-8 -*-
"""Render M1.3 result figures (30 PNG) from Rust-exported CSV (项目文档/data/m13).

Output: ui/public/figures/<manifest-id>/<figure-id>.png
"""
from __future__ import annotations

import csv
import json
import math
from collections import defaultdict
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import rcParams, font_manager

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "项目文档" / "data" / "m13"
OUT = BASE / "ui" / "public" / "figures"
VER = json.loads((BASE / "项目文档" / "data" / "m13_verification.json").read_text(encoding="utf-8"))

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
PURPLE = "#9467bd"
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


def annot(ax, text, xy=(0.02, 0.96), size=9.5):
    ax.text(xy[0], xy[1], text, transform=ax.transAxes, va="top", ha="left", fontsize=size,
            bbox=dict(boxstyle="round,pad=0.32", fc="white", ec="#cbd5e1", alpha=0.9))


def sci(v, digits=1):
    """Mathtext scientific notation (×10^n), not Python's 1.2e-5 form."""
    v = float(v)
    if not np.isfinite(v) or v == 0:
        return "0"
    e = int(np.floor(np.log10(abs(v))))
    m = v / (10 ** e)
    if abs(round(m, digits)) >= 10:
        m /= 10
        e += 1
    return ("%." + str(digits) + "f\\times 10^{%d}") % (m, e)


# ---------------- 1 projectile-drag ----------------
def fig_projectile():
    data = defaultdict(lambda: ([], []))
    for r in rows("launch_traj.csv"):
        xs, ys = data[float(r["k"])]
        xs.append(float(r["x_m"]))
        ys.append(float(r["y_m"]))
    fig, ax = plt.subplots(figsize=(6.2, 3.3))
    cols = {0.0: GRAY, 0.006359: BLUE, 0.02: ORANGE, 0.04: RED}
    labels = {0.0: r"$k = 0$ (无阻力)", 0.006359: r"$k = 0.006359$ (论文基准)", 0.02: r"$k = 0.02$ (默认)", 0.04: r"$k = 0.04$"}
    for k in [0.0, 0.006359, 0.02, 0.04]:
        xs, ys = data[k]
        ax.plot(xs, ys, color=cols[k], lw=2.0, ls="--" if k == 0 else "-", label=labels[k])
    ax.axhline(0, color="#8a99a8", lw=1.0)
    paper_range = None
    # recomputed range at the student-paper parameter k=0.006359, angle 45 deg
    for r in rows("launch_range.csv"):
        if abs(float(r["angle_deg"]) - 45.0) < 1e-6 and abs(float(r["k"]) - 0.006359) < 1e-9:
            paper_range = float(r["range_m"])
    paper_ref = 122.49744
    txt = (r"$k = 0.006359$ 复算射程 $%.3f\ \mathrm{m}$" + "\n" + r"论文报告 $%.3f\ \mathrm{m}$(差 $%.3f\ \mathrm{mm}$)") % (
        paper_range, paper_ref, abs(paper_range - paper_ref) * 1000 if paper_range else float("nan"))
    annot(ax, txt)
    ax.set_xlabel(r"水平位移 $x$ / m")
    ax.set_ylabel(r"高度 $y$ / m")
    ax.set_xlim(left=0)
    ax.set_ylim(bottom=0)
    ax.legend(frameon=False, fontsize=10, loc="upper right")
    style(ax)
    save(fig, "projectile-drag", "rf_trajectories")

    fig, ax = plt.subplots(figsize=(6.2, 3.3))
    per_k = defaultdict(lambda: ([], []))
    for r in rows("launch_range.csv"):
        a, k = float(r["angle_deg"]), float(r["k"])
        per_k[k][0].append(a)
        per_k[k][1].append(float(r["range_m"]))
    for k, col, lab in [(0.0, GRAY, "k = 0"), (0.006359, BLUE, "k = 0.006359"), (0.02, ORANGE, "k = 0.02")]:
        xs, ys = per_k[k]
        order = np.argsort(xs)
        ax.plot(np.array(xs)[order], np.array(ys)[order], color=col, lw=2.0, ls="--" if k == 0 else "-", label=lab)
        i = int(np.argmax(ys))
        ax.plot([xs[i]], [ys[i]], "o", color=col, ms=4)
        ax.annotate("%.1f°" % xs[i], (xs[i], ys[i]), textcoords="offset points", xytext=(4, 5), fontsize=10, color=col)
    ax.axvline(45, color="#94a3b8", lw=1.0, ls=":")
    ax.set_xlabel(r"发射角 $\mathcal{{\theta}}$ / deg")
    ax.set_ylabel(r"水平射程 $R$ / m")
    ax.set_title(r"射程随发射角的变化:有阻力时最佳角小于 $45^\circ$", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5)
    style(ax)
    save(fig, "projectile-drag", "rf_range_angle")


# ---------------- 2 flywheel-rotation ----------------
def fig_flywheel():
    rs = rows("rotation_time.csv")
    t = np.array([float(r["t_s"]) for r in rs])
    om = np.array([float(r["omega_rad_s"]) for r in rs])
    ek = np.array([float(r["ek_j"]) for r in rs])
    pd = np.array([float(r["p_drive_w"]) for r in rs])
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    ax.plot(t, om, color=BLUE, lw=2.0, label=r"角速度 $\mathcal{\omega}$")
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel(r"$\mathcal{\omega}$ / (rad/s)", color=BLUE)
    ax.tick_params(axis="y", labelcolor=BLUE)
    ax2 = ax.twinx()
    ax2.plot(t, ek, color=ORANGE, lw=1.8, ls="--", label=r"转动动能 $E_k$")
    ax2.set_ylabel(r"$E_k$ / J", color=ORANGE)
    ax2.tick_params(axis="y", labelcolor=ORANGE)
    ax.axvline(2.0, color="#94a3b8", ls=":", lw=1.0)
    annot(ax, r"$\mathcal{\omega}_{\max} = %.1f\ \mathrm{rad/s}$" "\n" r"$t_{\mathrm{stop}} = %.2f\ \mathrm{s}$" % (VER["rotation"]["omega_max_rad_s"], VER["rotation"]["t_stop_s"]))
    style(ax)
    h1, l1 = ax.get_legend_handles_labels()
    h2, l2 = ax2.get_legend_handles_labels()
    ax.legend(h1 + h2, l1 + l2, frameon=False, fontsize=10.5, loc="upper right")
    fig.tight_layout(pad=0.6)
    save(fig, "flywheel-rotation", "rf_omega_energy")

    # cumulative work: drive work integrates p_drive; loss = W_drive - Ek
    w_drive = np.concatenate([[0.0], np.cumsum(0.5 * (pd[1:] + pd[:-1]) * np.diff(t))])
    w_loss = w_drive - ek
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    ax.plot(t, w_drive, color=BLUE, lw=2.0, label=r"驱动功 $W_{\mathrm{drive}}$")
    ax.plot(t, w_loss, color=RED, lw=1.8, label=r"耗散功 $W_f$")
    ax.plot(t, ek, color=ORANGE, lw=1.8, ls="--", label=r"$E_k$")
    ax.axvline(2.0, color="#94a3b8", ls=":", lw=1.0)
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel("能量 / J")
    annot(ax, r"终点:$W_{\mathrm{drive}} = %.2f\ \mathrm{J},\ W_f = %.2f\ \mathrm{J}$" "\n" r"能量闭合差 $%.2f\ \mathrm{J}$" % (
        VER["rotation"]["work_drive_J"], VER["rotation"]["work_friction_J"], VER["rotation"]["energy_balance_abs_err"]))
    ax.legend(frameon=False, fontsize=10.5, loc="center right")
    style(ax)
    save(fig, "flywheel-rotation", "rf_power_balance")


# ---------------- 3 gravity-assist-flyby ----------------
def fig_assist():
    rs = rows("assist_path.csv")
    data = defaultdict(lambda: ([], [], [], []))
    for r in rs:
        d = data[r["case"]]
        d[0].append(float(r["sc_x_au"]))
        d[1].append(float(r["sc_y_au"]))
        d[2].append(float(r["planet_x_au"]))
        d[3].append(float(r["planet_y_au"]))
    fig, ax = plt.subplots(figsize=(6.2, 4.4))
    th = np.linspace(0, 2 * math.pi, 400)
    ax.plot(5.2044 * np.cos(th), 5.2044 * np.sin(th), color="#94a3b8", lw=1.0, ls="--", label="木星轨道")
    cols = {"accel": BLUE, "decel": RED, "far": GREEN}
    labs = {"accel": r"加速 ($b=-0.12$)", "decel": r"减速 ($b=+0.12$)", "far": r"远距 ($b=-0.40$)"}
    for case in ["accel", "decel", "far"]:
        sx, sy, px, py = data[case]
        ax.plot(sx, sy, color=cols[case], lw=1.8, label=labs[case])
    sx, sy, px, py = data["accel"]
    ax.plot(px, py, color=PURPLE, lw=1.2, ls=":", label="木星位置轨迹")
    ax.plot([0], [0], "o", color="#f59e0b", ms=8, mfc="#fde68a", label="太阳")
    ax.set_aspect("equal", "box")
    ax.set_xlim(-1.0, 7.0)
    ax.set_ylim(-5.0, 5.5)
    ax.set_xlabel(r"$x$ / AU")
    ax.set_ylabel(r"$y$ / AU")
    ax.set_title(r"日心惯性系中的木星飞掠轨迹($v_\infty = 8\ \mathrm{km/s}$)", fontsize=12)
    ax.legend(frameon=False, fontsize=10, loc="lower left", ncol=1)
    style(ax)
    save(fig, "gravity-assist-flyby", "rf_flyby")

    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    per_v = defaultdict(lambda: ([], []))
    for r in rows("assist_sweep.csv"):
        v = float(r["v_inf_kms"])
        per_v[v][0].append(float(r["b_au"]))
        per_v[v][1].append(float(r["delta_v_kms"]))
    for v, col in [(5.0, GREEN), (8.0, BLUE), (12.0, ORANGE)]:
        xs, ys = per_v[v]
        ax.plot(xs, ys, color=col, lw=1.8, label=r"$v_\infty = %.0f\ \mathrm{km/s}$" % v)
    ax.axhline(0, color="#64748b", lw=1.0)
    ax.axvline(0, color="#64748b", lw=1.0, ls=":")
    ax.set_xlabel(r"带符号瞄准距离 $b$ / AU")
    ax.set_ylabel(r"日心速度增量 $\mathcal{{\Delta}} v$ / (km/s)")
    ax.set_title(r"$b<0$ 加速、$b>0$ 减速;$|b|$ 越小偏转越大", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5)
    style(ax)
    save(fig, "gravity-assist-flyby", "rf_dv_sweep")


# ---------------- 4 bouncing-ball-events ----------------
def fig_bounce():
    data = defaultdict(lambda: ([], []))
    for r in rows("bounce_path.csv"):
        xs, ys = data[r["case"]]
        xs.append(float(r["x_m"]))
        ys.append(float(r["y_m"]))
    fig, ax = plt.subplots(figsize=(6.2, 3.3))
    cols = {"default": BLUE, "elastic": GREEN, "lossy": ORANGE}
    labs = {"default": r"默认 ($e=0.85,\ k=0.05$)", "elastic": r"弹性 ($e=0.95,\ k=0$)", "lossy": r"低恢复 ($e=0.70,\ k=0.12$)"}
    for case in ["default", "elastic", "lossy"]:
        xs, ys = data[case]
        ax.plot(xs, ys, color=cols[case], lw=1.3, label=labs[case])
    ax.axhline(0, color="#64748b", lw=1.0)
    ax.set_xlabel(r"水平位移 $x$ / m")
    ax.set_ylabel(r"高度 $y$ / m")
    ax.set_title(r"弹跳轨迹($v_{x0} = 4\ \mathrm{m/s},\ h_0 = 1\ \mathrm{m}$)", fontsize=12)
    ax.legend(frameon=False, fontsize=10, loc="upper right")
    style(ax)
    save(fig, "bouncing-ball-events", "rf_trajectory")

    per_e = defaultdict(lambda: ([], []))
    for r in rows("bounce_heights.csv"):
        per_e[float(r["e"])][0].append(int(r["n"]))
        per_e[float(r["e"])][1].append(float(r["height_m"]))
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    for e, col in [(0.70, ORANGE), (0.85, BLUE), (0.92, GREEN)]:
        ns, hs = per_e[e]
        ax.semilogy(ns, hs, "o-", color=col, ms=3.2, lw=1.4, label=r"$e = %.2f$" % e)
    ax.set_xlabel(r"弹起序号 $n$")
    ax.set_ylabel(r"弹起最高点 $h_n$ / m")
    ax.set_title(r"反弹高度的衰减(有阻力时快于 $e^2$ 等比律)", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5)
    style(ax)
    save(fig, "bouncing-ball-events", "rf_bounce_heights")


# ---------------- 5 double pendulum ----------------
def fig_dp_chaos():
    rs = rows("dp_sensitivity.csv")
    t = np.array([float(r["t_s"]) for r in rs])
    a = np.array([float(r["theta1_deg_a"]) for r in rs])
    b = np.array([float(r["theta1_deg_b"]) for r in rs])
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(6.2, 3.2), gridspec_kw={"width_ratios": [1.25, 1.0]})
    ax1.plot(t, a, color=BLUE, lw=1.4, label=r"$\mathcal{{\theta}}_1(0) = 120^\circ$")
    ax1.plot(t, b, color=ORANGE, lw=1.4, ls="--", label=r"$\mathcal{{\theta}}_1(0) = 120.001^\circ$")
    ax1.set_xlabel(r"时间 $t$ / s")
    ax1.set_ylabel(r"$\mathcal{{\theta}}_1$ / deg")
    ax1.set_title("两条几乎相同的初始轨道", fontsize=12)
    ax1.legend(frameon=False, fontsize=10, loc="lower right")
    style(ax1)
    diff = np.maximum(np.abs(b - a), 1e-12)
    ax2.semilogy(t, diff, color=RED, lw=1.5)
    i1, i2 = 20, int(0.8 * len(t))
    slope = (np.log(diff[i2]) - np.log(diff[i1])) / (t[i2] - t[i1])
    tt = t[i1:i2]
    ax2.axhline(diff[i2] * 1.8, color="none")
    ax2.set_xlabel(r"时间 $t$ / s")
    ax2.set_ylabel(r"$|\mathcal{{\Delta}}\mathcal{{\theta}}_1|$ / deg")
    ax2.set_title(r"偏差 $|\mathcal{{\Delta}}\mathcal{{\theta}}_1|$ 的增长与饱和(对数纵轴)", fontsize=12)
    style(ax2)
    fig.tight_layout(pad=0.6)
    save(fig, "double-pendulum-chaos", "rf_sensitivity")

    rs = rows("dp_lambda.csv")
    tt = np.array([float(r["t_s"]) for r in rs])
    lam = np.array([float(r["lambda"]) for r in rs])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(tt, lam, color=BLUE, lw=1.8)
    ax.axhline(VER["double_pendulum"]["lambda_per_s"], color=ORANGE, ls="--", lw=1.2,
               label=r"末值 $\mathcal{\lambda} = %.3f\ \mathrm{s^{-1}}$" % VER["double_pendulum"]["lambda_per_s"])
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel(r"运行 $\mathcal{\lambda}(t)$ / s$^{-1}$")
    ax.set_title("李雅普诺夫指数的收敛(重正化间隔 0.25 s)", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5)
    style(ax)
    save(fig, "double-pendulum-chaos", "rf_lambda")

    # conservation variant
    rs = rows("dp_energy.csv")
    t2 = np.array([float(r["t_s"]) for r in rs])
    th1 = np.deg2rad(np.array([float(r["theta1_deg"]) for r in rs]))
    th2 = np.deg2rad(np.array([float(r["theta2_deg"]) for r in rs]))
    w1 = np.array([float(r["omega1"]) for r in rs])
    w2 = np.array([float(r["omega2"]) for r in rs])
    g = 9.80665
    m1 = m2 = l1 = l2 = 1.0
    T = 0.5 * (m1 + m2) * l1 * l1 * w1 ** 2 + 0.5 * m2 * l2 * l2 * w2 ** 2 + m2 * l1 * l2 * w1 * w2 * np.cos(th1 - th2)
    V = -(m1 + m2) * g * l1 * np.cos(th1) - m2 * g * l2 * np.cos(th2)
    E = T + V
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(6.2, 3.0), gridspec_kw={"width_ratios": [1.15, 1.0]})
    sc = ax1.scatter(np.rad2deg(th1), w1, c=t2, s=3.2, cmap="viridis", linewidths=0)
    ax1.set_xlabel(r"$\mathcal{{\theta}}_1$ / deg")
    ax1.set_ylabel(r"$\mathcal{\omega}_1$ / (rad/s)")
    ax1.set_title(r"相平面 ($\mathcal{{\theta}}_1, \mathcal{\omega}_1$) 轨迹(颜色为时间)", fontsize=12)
    cb = fig.colorbar(sc, ax=ax1, pad=0.02, fraction=0.05)
    cb.set_label(r"$t$ / s", fontsize=10)
    style(ax1)
    rel = np.abs((E - E[0]) / E[0])
    ax2.semilogy(t2, np.maximum(rel, 1e-16), color=RED, lw=1.3)
    ax2.set_xlabel(r"时间 $t$ / s")
    ax2.set_ylabel(r"$|(E-E_0)/E_0|$")
    ax2.set_title("机械能相对漂移(守恒量检验)", fontsize=12)
    ax2.set_ylim(1e-12, 1e-5)
    annot(ax2, rf"$\max = {sci(rel.max(), 2)}$", xy=(0.04, 0.12), size=9.5)
    style(ax2)
    fig.tight_layout(pad=0.6)
    save(fig, "double-pendulum-chaos", "rf_phase_portrait")
    save(fig, "double-pendulum-chaos", "rf_energy_conservation")


# ---------------- 6 inertial ----------------
def fig_inertial():
    rs = rows("inertial_cart.csv")
    t = np.array([float(r["t_s"]) for r in rs])
    th = np.array([float(r["theta_deg"]) for r in rs])
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    ax.plot(t, th, color=BLUE, lw=1.8, label=r"摆角 $\mathcal{{\theta}}(t)$")
    ax.axhline(VER["inertial"]["theta_eq_deg"], color=ORANGE, ls="--", lw=1.2,
               label=r"$\mathcal{{\theta}}_{\mathrm{eq}} = -\arctan(a/g) = %.2f^\circ$" % VER["inertial"]["theta_eq_deg"])
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel(r"摆角 $\mathcal{{\theta}}$ / deg")
    ax.set_title(r"加速车厢($a = 3\ \mathrm{m/s^2}$)中悬挂摆的平衡偏角", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="lower right")
    style(ax)
    save(fig, "newton-inertial-frame", "rf_cart_pendulum")

    rs = rows("inertial_turntable.csv")
    tt = np.array([float(r["t_s"]) for r in rs])
    ix = np.array([float(r["in_x"]) for r in rs])
    iy = np.array([float(r["in_y"]) for r in rs])
    rx = np.array([float(r["rot_x"]) for r in rs])
    ry = np.array([float(r["rot_y"]) for r in rs])
    fig, ax = plt.subplots(figsize=(6.2, 4.2))
    ax.plot(ix, iy, color=BLUE, lw=2.0, ls="--", label="惯性系:匀速直线")
    ax.plot(rx, ry, color=RED, lw=1.5, label=r"转盘系($\mathcal{\omega} = 1.5\ \mathrm{rad/s}$)")
    ax.plot([0], [0], "o", color="#475569", ms=3)
    ax.set_aspect("equal", "box")
    ax.set_xlabel(r"$x$ / m")
    ax.set_ylabel(r"$y$ / m")
    ax.set_title("转盘系中自由小球的轨迹", fontsize=12)
    ax.legend(frameon=False, fontsize=10, loc="upper left")
    style(ax)
    save(fig, "newton-inertial-frame", "rf_turntable")


# ---------------- 7 variable force ----------------
def fig_vf():
    rs = rows("vf_time.csv")
    t = np.array([float(r["t_s"]) for r in rs])
    f = np.array([float(r["force_n"]) for r in rs])
    p = np.array([float(r["power_w"]) for r in rs])
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    ax.plot(t, f, color=BLUE, lw=1.8, label=r"力 $F(t)$ / N")
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel(r"$F$ / N", color=BLUE)
    ax.tick_params(axis="y", labelcolor=BLUE)
    ax2 = ax.twinx()
    ax2.plot(t, p, color=ORANGE, lw=1.8, label=r"功率 $P(t)$ / W")
    ax2.axhline(0, color="#94a3b8", lw=0.8, ls=":")
    ax2.set_ylabel(r"$P$ / W", color=ORANGE)
    ax2.tick_params(axis="y", labelcolor=ORANGE)
    ax.axhline(0, color="#94a3b8", lw=0.8, ls=":")
    annot(ax, r"$F(x) = F_0 - kx$:$F_0 = 2\ \mathrm{N},\ k = 1\ \mathrm{N/m}$" "\n" r"$P_{\max} = %.2f\ \mathrm{W},\ P_{\min} = %.2f\ \mathrm{W}$" % (VER["variable_force"]["p_max_W"], VER["variable_force"]["p_min_W"]), xy=(0.02, 0.25))
    h1, l1 = ax.get_legend_handles_labels()
    h2, l2 = ax2.get_legend_handles_labels()
    ax.legend(h1 + h2, l1 + l2, frameon=False, fontsize=10.5, loc="upper right")
    style(ax)
    fig.tight_layout(pad=0.6)
    save(fig, "variable-force-work", "rf_power")

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(6.2, 3.1))
    rs1 = rows("vf_time.csv")
    tt = np.array([float(r["t_s"]) for r in rs1])
    w = np.array([float(r["work_j"]) for r in rs1])
    ke = np.array([float(r["ke_j"]) for r in rs1])
    ax1.plot(tt, w, color=BLUE, lw=2.0, label=r"累计功 $W$")
    ax1.plot(tt, ke, color=ORANGE, lw=1.5, ls="--", label=r"动能 $E_k$")
    ax1.set_xlabel(r"时间 $t$ / s")
    ax1.set_ylabel("能量 / J")
    ax1.set_title(r"恒力主导:$F_0 = 2\ \mathrm{N},\ k = 1\ \mathrm{N/m}$", fontsize=12)
    ax1.legend(frameon=False, fontsize=10)
    style(ax1)
    rs2 = rows("vf_spring.csv")
    ts = np.array([float(r["t_s"]) for r in rs2])
    ws = np.array([float(r["work_j"]) for r in rs2])
    ks = np.array([float(r["ke_j"]) for r in rs2])
    ax2.plot(ts, ws, color=BLUE, lw=1.8, label=r"累计功 $W(t)$")
    ax2.plot(ts, ks, color=GREEN, lw=1.8, label=r"动能 $E_k(t)$")
    ax2.axhline(0, color="#94a3b8", lw=0.8, ls=":")
    ax2.set_xlabel(r"时间 $t$ / s")
    ax2.set_title(r"纯弹簧:$W = \mathcal{{\Delta}} E_k$ 随振荡变号,$k = 2\ \mathrm{N/m}$", fontsize=12)
    ax2.legend(frameon=False, fontsize=10)
    style(ax2)
    fig.tight_layout(pad=0.6)
    save(fig, "variable-force-work", "rf_work_energy")


# ---------------- 8 particle system ----------------
def fig_ps():
    rs = rows("ps_time.csv")
    t = np.array([float(r["t_s"]) for r in rs])
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    ax.plot(t, [float(r["k_cm"]) for r in rs], color=BLUE, lw=1.8, label=r"$K_{\mathrm{cm}}$")
    ax.plot(t, [float(r["k_rel"]) for r in rs], color=ORANGE, lw=1.8, label=r"$K_{\mathrm{rel}}$")
    ax.plot(t, [float(r["pe_spring"]) for r in rs], color=GREEN, lw=1.6, label=r"$V_{\mathrm{spring}}$")
    ax.plot(t, [float(r["e_total"]) for r in rs], color=RED, lw=2.0, ls="--", label=r"$E_{\mathrm{total}}$")
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel("能量 / J")
    ax.set_title(rf"自由系统能量分解:总机械能守恒($\mathcal{{\Delta}} E = {sci(abs(VER['particle_system']['energy_change_J']))}\ \mathrm{{J}}$)", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, ncol=2, loc="lower right")
    style(ax)
    save(fig, "particle-system-theorems", "rf_energy_split")

    rs2 = rows("ps_external.csv")
    t2 = np.array([float(r["t_s"]) for r in rs2])
    wext = np.array([float(r["work_ext"]) for r in rs2])
    et = np.array([float(r["e_total"]) for r in rs2])
    de = et - et[0]
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    ax.plot(t2, wext, color=BLUE, lw=2.2, label=r"外力功 $W_{\mathrm{ext}}$")
    ax.plot(t2, de, color=RED, lw=1.6, ls="--", label=r"机械能增量 $\mathcal{{\Delta}} E$")
    ax.plot(t2, [float(r["k_total"]) for r in rs2], color=GRAY, lw=1.4, label=r"总动能 $K$")
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel("能量 / J")
    ax.set_title(r"外力 $3\ \mathrm{N}$:$W_{\mathrm{ext}}$ 与 $\mathcal{{\Delta}} E$ 重合(功能原理)", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="upper left")
    style(ax)
    save(fig, "particle-system-theorems", "rf_external_work")


# ---------------- 9 rocket ----------------
def fig_rocket():
    rs = rows("rocket_time.csv")
    t = np.array([float(r["t_s"]) for r in rs])
    v = np.array([float(r["v_m_s"]) for r in rs])
    h = np.array([float(r["h_m"]) for r in rs]) / 1000.0
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(6.2, 3.1))
    ax1.plot(t, v, color=BLUE, lw=1.9)
    ax1.axvline(VER["rocket"]["delta_v_ideal_m_s"] * 0 + 50.0, color="#94a3b8", ls=":", lw=1.0)
    ax1.set_xlabel(r"时间 $t$ / s")
    ax1.set_ylabel(r"速度 $v$ / (m/s)")
    ax1.set_title("速度:燃尽后继续减速上升", fontsize=12)
    annot(ax1, r"燃尽 $v = %.0f\ \mathrm{m/s}$" "\n" r"顶点 $%.0f\ \mathrm{s}$" % (VER["rocket"]["v_burn_m_s"], VER["rocket"]["t_apogee_s"]), xy=(0.04, 0.95), size=9)
    style(ax1)
    ax2.plot(t, h, color=ORANGE, lw=1.9)
    ax2.set_xlabel(r"时间 $t$ / s")
    ax2.set_ylabel(r"$h$ / km")
    ax2.set_title(r"高度:顶点 $%.1f\ \mathrm{km}$" % (VER["rocket"]["apogee_m"] / 1000.0), fontsize=12)
    style(ax2)
    fig.tight_layout(pad=0.6)
    save(fig, "rocket-equation", "rf_velocity_altitude")

    rs2 = rows("rocket_flow.csv")
    flow = np.array([float(r["mass_flow"]) for r in rs2])
    dv = np.array([float(r["dv_ideal"]) for r in rs2])
    vb = np.array([float(r["v_burn"]) for r in rs2])
    gl = np.array([float(r["gravity_loss"]) for r in rs2])
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    ax.plot(flow, dv, color=BLUE, lw=2.0, label=r"理想 $\mathcal{{\Delta}} v = u\ln(m_0/m_f)$")
    ax.plot(flow, vb, color=GREEN, lw=1.8, label=r"燃尽速度 $v_b$")
    ax.plot(flow, gl, color=RED, lw=1.8, label=r"重力损失 $g t_b$")
    ax.set_xlabel("质量流率 / (kg/s)")
    ax.set_ylabel("速度 / (m/s)")
    ax.set_title("质量流率对理想增量、燃尽速度与重力损失的影响", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="center right")
    style(ax)
    save(fig, "rocket-equation", "rf_gravity_loss")


# ---------------- 10 kepler ----------------
def fig_kepler():
    rs = rows("kepler_orbit.csv")
    x = np.array([float(r["x_au"]) for r in rs])
    y = np.array([float(r["y_au"]) for r in rs])
    fig, ax = plt.subplots(figsize=(6.2, 4.0))
    ax.plot(x, y, color=BLUE, lw=1.9)
    ax.plot([0], [0], "o", color="#f59e0b", ms=8, mfc="#fde68a", label="太阳(焦点)")
    ax.plot([x[0]], [y[0]], "o", color=RED, ms=4, label=r"近日点 $r = 0.5\ \mathrm{AU}$")
    ax.set_aspect("equal", "box")
    ax.set_xlabel(r"$x$ / AU")
    ax.set_ylabel(r"$y$ / AU")
    annot(ax, r"Velocity Verlet" "\n" r"$1000$ 步/轨道" "\n" rf"$E$ 相对漂移 ${sci(VER['kepler_verlet']['energy_rel_max'])}$" "\n" r"进动 $%.3f^\circ/\mathrm{orbit}$" % (
        VER["kepler_verlet"]["precession_deg_per_orbit"]), xy=(0.03, 0.95), size=9)
    ax.legend(frameon=False, fontsize=10, loc="lower left")
    ax.set_title(r"开普勒椭圆轨道($a = 1\ \mathrm{AU},\ e = 0.5,\ p = 2$)", fontsize=12)
    style(ax)
    save(fig, "kepler-verlet", "rf_orbit")

    rs2 = rows("kepler_drift.csv")
    n = np.array([float(r["steps_per_orbit"]) for r in rs2])
    e = np.array([float(r["energy_rel_max"]) for r in rs2])
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    ax.loglog(n, e, "o-", color=BLUE, lw=1.8, ms=5, label="实测能量相对误差")
    ref = e[0] * (n / n[0]) ** (-2.0)
    ax.loglog(n, ref, ls="--", color=GRAY, lw=1.2, label=r"参考斜率 $h^{-2}$")
    slope = (math.log(e[-1]) - math.log(e[0])) / (math.log(n[-1]) - math.log(n[0]))
    ax.set_xlabel("每轨道步数")
    ax.set_ylabel("最大相对能量误差")
    ax.set_title(r"速度 Verlet 能量误差随步长按 $h^2$ 缩小(实测指数 $%.2f$)" % slope, fontsize=12)
    ax.legend(frameon=False, fontsize=10.5)
    style(ax)
    save(fig, "kepler-verlet", "rf_energy_drift")


# ---------------- 11 central force ----------------
def fig_central():
    data = defaultdict(lambda: ([], []))
    for r in rows("central_orbits.csv"):
        xs, ys = data[float(r["power"])]
        xs.append(float(r["x_au"]))
        ys.append(float(r["y_au"]))
    fig, ax = plt.subplots(figsize=(6.2, 4.4))
    cols = {1.5: RED, 2.0: BLUE, 2.5: ORANGE}
    for p in [1.5, 2.0, 2.5]:
        xs, ys = data[p]
        ax.plot(xs, ys, color=cols[p], lw=1.7, label=r"$p = %.1f$" % p)
    ax.plot([0], [0], "o", color="#f59e0b", ms=8, mfc="#fde68a")
    ax.set_aspect("equal", "box")
    ax.set_xlabel(r"$x$ / AU")
    ax.set_ylabel(r"$y$ / AU")
    ax.set_title(r"幂律有心力轨道($e = 0.1$):$p = 2$ 闭合,$p \neq 2$ 进动", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="upper right")
    style(ax)
    save(fig, "central-force-orbit", "rf_orbits")

    rs = rows("central_precession.csv")
    p = np.array([float(r["power"]) for r in rs])
    prec = np.array([float(r["precession_deg_per_orbit"]) for r in rs])
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    ax.plot(p, prec, "o-", color=BLUE, lw=1.8, ms=4, label="数值进动")
    pp = np.linspace(1.15, 2.85, 200)
    theory = (2 * math.pi / np.sqrt(3 - pp) - 2 * math.pi) * 180 / math.pi
    ax.plot(pp, theory, ls="--", color=ORANGE, lw=1.4, label=r"近圆轨道 $2\mathcal{\pi}/\sqrt{3-p} - 2\mathcal{\pi}$")
    ax.axhline(0, color="#64748b", lw=1.0)
    ax.axvline(2.0, color="#64748b", lw=1.0, ls=":")
    ax.set_xlabel(r"力指数 $p$")
    ax.set_ylabel("每轨道进动 / deg")
    ax.set_title(r"进动方向与大小随力指数 $p$ 的变化", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="lower left")
    style(ax)
    save(fig, "central-force-orbit", "rf_precession_power")


# ---------------- 12 driven pendulum ----------------
def fig_driven():
    rs = rows("driven_poincare.csv")
    th = np.array([float(r["theta_rad"]) for r in rs])
    om = np.array([float(r["omega"]) for r in rs])
    fig, ax = plt.subplots(figsize=(6.2, 3.8))
    ax.scatter(th, om, s=14, color=BLUE, alpha=0.8, linewidths=0.3, edgecolors="white")
    ax.set_xlabel(r"$\mathcal{{\theta}}\ \mathrm{mod}\ 2\pi$ / rad")
    ax.set_ylabel(r"$\mathcal{\omega}$ / (rad/s)")
    ax.set_title(r"庞加莱截面($F = 1.10,\ \mathcal{\gamma} = 0.20,\ \mathcal{\omega}_d = 2/3$):90 个散射点", fontsize=12)
    style(ax)
    save(fig, "driven-pendulum-chaos", "rf_poincare")

    rs = rows("driven_lyapunov.csv")
    f = np.array([float(r["f"]) for r in rs])
    lam = np.array([float(r["lambda"]) for r in rs])
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    ax.plot(f, lam, color=BLUE, lw=1.8)
    ax.axhline(0, color="#64748b", lw=1.0, ls="--")
    ax.axvline(1.10, color=ORANGE, lw=1.0, ls=":", label=r"默认 $F = 1.10$")
    ax.axvline(0.90, color=GREEN, lw=1.0, ls=":", label=r"周期窗口 $F = 0.90$")
    ax.set_xlabel(r"驱动力幅值 $F$")
    ax.set_ylabel(r"最大李雅普诺夫指数 $\mathcal{\lambda}$")
    ax.set_title(r"$\mathcal{\lambda}$ 随 $F$ 的扫描:$\mathcal{\lambda}>0$ 为混沌,$\mathcal{\lambda}<0$ 为周期窗口", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="lower right")
    style(ax)
    save(fig, "driven-pendulum-chaos", "rf_lyapunov_scan")

    rs = rows("driven_bifurcation.csv")
    f = np.array([float(r["f"]) for r in rs])
    th = np.arctan2(np.sin([float(r["theta_rad"]) for r in rs]), np.cos([float(r["theta_rad"]) for r in rs]))
    fig, ax = plt.subplots(figsize=(6.2, 3.3))
    ax.scatter(f, th, s=0.9, color="#1d4ed8", alpha=0.75, linewidths=0)
    ax.set_xlabel(r"驱动力幅值 $F$")
    ax.set_ylabel(r"频闪角 $\mathcal{{\theta}}$ / rad")
    ax.set_title(r"倍周期分岔图:$F$ 扫描 48 点,每点 48 个频闪采样", fontsize=12)
    style(ax)
    save(fig, "driven-pendulum-chaos", "rf_bifurcation")

    rs = rows("driven_spectrum.csv")
    fr = np.array([float(r["freq_hz"]) for r in rs])
    db = np.array([float(r["power_db"]) for r in rs])
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    ax.plot(fr, db, color=BLUE, lw=1.3)
    ax.set_xlim(0, 1.2)
    ax.set_ylim(-90, 5)
    ax.axvline(0.106, color=ORANGE, lw=1.0, ls="--", label=r"驱动频率 $\mathcal{\omega}_d/2\mathcal{\pi} \approx 0.106\ \mathrm{Hz}$")
    ax.set_xlabel(r"频率 $f$ / Hz")
    ax.set_ylabel("相对功率 / dB")
    ax.set_title(r"稳态摆角的功率谱:$F = 1.10$ 混沌(连续宽带)", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="upper right")
    style(ax)
    save(fig, "driven-pendulum-chaos", "rf_spectrum")


# ---------------- 13 mercury ----------------
def fig_mercury():
    rs = rows("mercury_orbit.csv")
    per = defaultdict(lambda: ([], []))
    for r in rs:
        per[r["case"]][0].append(float(r["x_au"]))
        per[r["case"]][1].append(float(r["y_au"]))
    fig, ax = plt.subplots(figsize=(6.2, 4.3))
    gx, gy = per["gr1800"]
    nx, ny = per["newton"]
    ax.plot(gx, gy, color=BLUE, lw=1.4, label="GR 项放大 1800 倍(演示)")
    ax.plot(nx, ny, color=GRAY, lw=1.2, ls="--", label="关闭 GR 项(牛顿闭合)")
    ax.plot([0], [0], "o", color="#f59e0b", ms=9, mfc="#fde68a")
    ax.set_aspect("equal", "box")
    ax.set_xlabel(r"$x$ / AU")
    ax.set_ylabel(r"$y$ / AU")
    ax.set_title(r"放大倍数仅用于观察进动方向,物理读数取 $k = 1$", fontsize=12)
    ax.legend(frameon=False, fontsize=10, loc="upper right")
    style(ax)
    save(fig, "mercury-precession", "rf_orbit")

    rs = rows("mercury_perihelion.csv")
    orb = np.array([float(r["orbit"]) for r in rs])
    sh = np.array([float(r["shift_arcsec"]) for r in rs])
    A = np.vstack([orb, np.ones_like(orb)]).T
    slope, _ = np.linalg.lstsq(A, sh, rcond=None)[0]
    per_century = slope * VER["mercury"]["orbits_per_century"]
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    ax.plot(orb, sh, "o-", color=BLUE, lw=1.8, ms=4.5, label="仿真近日点偏移")
    ax.plot(orb, slope * orb, ls="--", color=RED, lw=1.2, label=r"线性拟合 $%.4f\ \mathrm{arcsec/orbit}$" % slope)
    ax.set_xlabel("轨道序号")
    ax.set_ylabel("累积进动 / arcsec")
    ax.set_title(r"真实 GR:每轨道 $%.4f\ \mathrm{arcsec}$,每世纪 $%.2f\ \mathrm{arcsec}$" % (slope, per_century), fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="upper left")
    style(ax)
    save(fig, "mercury-precession", "rf_perihelion")


def main():
    fig_projectile()
    fig_flywheel()
    fig_assist()
    fig_bounce()
    fig_dp_chaos()
    fig_inertial()
    fig_vf()
    fig_ps()
    fig_rocket()
    fig_kepler()
    fig_central()
    fig_driven()
    fig_mercury()
    n = sum(1 for p in OUT.glob("*/*.png") if p.parent.name in {
        "projectile-drag", "flywheel-rotation", "gravity-assist-flyby", "bouncing-ball-events",
        "double-pendulum-chaos", "newton-inertial-frame", "variable-force-work",
        "particle-system-theorems", "rocket-equation", "kepler-verlet",
        "driven-pendulum-chaos",
        "central-force-orbit", "mercury-precession"})
    print("chapter-1 PNG figures:", n)


if __name__ == "__main__":
    main()
