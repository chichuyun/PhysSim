# -*- coding: utf-8 -*-
"""Render M2.1 result figures from Rust-exported CSV data in 项目文档/data/m21.

Outputs PNG and SVG to ui/public/figures/<manifest-id>/<figure-id>.*, matching
the result_figures ids in content/simulations/*.json.
"""
from __future__ import annotations

from collections import defaultdict
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import rcParams, font_manager

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "项目文档" / "data" / "m21"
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
rcParams["axes.spines.top"] = True
rcParams["axes.spines.right"] = True

BLUE = "#1f77b4"
ORANGE = "#ff7f0e"
GREEN = "#2ca02c"
RED = "#d62728"
PURPLE = "#9467bd"
GRAY = "#7f7f7f"
GRID = "#dfe6ee"


def style(ax):
    ax.grid(color=GRID, lw=0.7)
    ax.set_axisbelow(True)


def rows(name):
    import csv

    with (DATA / name).open(encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh))


def save(fig, manifest, fig_id):
    d = OUT / manifest
    d.mkdir(parents=True, exist_ok=True)
    fig.tight_layout(); fig.savefig(d / f"{fig_id}.png", facecolor="white")
    fig.tight_layout(); fig.savefig(d / f"{fig_id}.svg", facecolor="white", format="svg")
    plt.close(fig)
    print("wrote", manifest, fig_id)


def grouped(name, key):
    g = defaultdict(lambda: ([], []))
    for r in rows(name):
        g[r[key]][0].append(r)
    return g


# ------------------------------------------------------------------ damped
def damped():
    colors = {"undamped": GRAY, "underdamped": BLUE, "critical": ORANGE, "overdamped": PURPLE}
    styles = {"undamped": "--", "underdamped": "-", "critical": "-", "overdamped": "-"}
    labels = {
        "undamped": r"无阻尼 $\mathcal{\zeta}=0$",
        "underdamped": r"欠阻尼 $\mathcal{\zeta}=0.15$",
        "critical": r"临界阻尼 $\mathcal{\zeta}=1$",
        "overdamped": r"过阻尼 $\mathcal{\zeta}=2$",
    }
    data = defaultdict(lambda: ([], []))
    for r in rows("damped_waveforms.csv"):
        data[r["case"]][0].append(float(r["t_s"]))
        data[r["case"]][1].append(float(r["x_m"]))
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    for name in ["undamped", "underdamped", "critical", "overdamped"]:
        t, x = data[name]
        ax.plot(t, x, color=colors[name], ls=styles[name], lw=2.0, label=labels[name])
    ax.axhline(0, color="#8a99a8", lw=0.8)
    ax.set_xlim(0, 8)
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel(r"位移 $x$ / m")
    ax.set_title(r"不同阻尼比下的自由衰减($\mathcal{\omega}_0=2\mathcal{\pi}\ \mathrm{rad/s}$)", fontsize=12)
    ax.legend(frameon=False, fontsize=10, ncol=2, loc="upper right")
    style(ax)
    save(fig, "damped-oscillator-rk4", "rf_waveforms")

    data2 = defaultdict(lambda: ([], []))
    for r in rows("damped_phase.csv"):
        data2[r["case"]][0].append(float(r["x_m"]))
        data2[r["case"]][1].append(float(r["v_m_s"]))
    labels2 = {
        "underdamped": r"$\mathcal{\zeta}=0.15$",
        "moderate": r"$\mathcal{\zeta}=0.40$",
        "critical": r"$\mathcal{\zeta}=1$",
        "overdamped": r"$\mathcal{\zeta}=2$",
    }
    cols2 = {"underdamped": BLUE, "moderate": ORANGE, "critical": PURPLE, "overdamped": GRAY}
    fig, ax = plt.subplots(figsize=(6.2, 3.8))
    for name in ["underdamped", "moderate", "critical", "overdamped"]:
        x, v = data2[name]
        ax.plot(x, v, color=cols2[name], lw=1.8, label=labels2[name])
    ax.set_xlabel(r"位移 $x$ / m")
    ax.set_ylabel(r"速度 $\mathcal{\dot{x}}$ / (m/s)")
    ax.set_title("相平面轨迹：螺旋与不振荡衰减", fontsize=12)
    ax.legend(frameon=False, fontsize=10)
    style(ax)
    save(fig, "damped-oscillator-rk4", "rf_phase")

    e = defaultdict(lambda: ([], [], []))
    for r in rows("damped_energy.csv"):
        e[r["case"]][0].append(float(r["t_s"]))
        e[r["case"]][1].append(float(r["e_rel"]))
        e[r["case"]][2].append(float(r["dissipated_rel"]))
    fig, ax = plt.subplots(figsize=(6.2, 3.2))
    t, en, _ = e["undamped"]
    ax.plot(t, en, color=GRAY, ls="--", lw=1.8, label="无阻尼 $E/E_0$")
    t, en, dis = e["underdamped"]
    ax.plot(t, en, color=BLUE, lw=2.0, label=r"欠阻尼 $E/E_0$")
    ax.plot(t, dis, color=ORANGE, lw=2.0, label=r"欠阻尼 $E_{\mathrm{diss}}/E_0$")
    ax.plot(t, np.array(en) + np.array(dis), color=PURPLE, ls=":", lw=1.8, label=r"$(E+E_{\mathrm{diss}})/E_0$")
    ax.set_xlim(0, 8)
    ax.set_ylim(0, 1.12)
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel("能量比")
    ax.set_title("机械能、累计耗散与守恒校验", fontsize=12)
    ax.legend(frameon=False, fontsize=10)
    style(ax)
    save(fig, "damped-oscillator-rk4", "rf_energy")


# ---------------------------------------------------------------- lissajous
def lissajous():
    groups = defaultdict(lambda: ([], []))
    meta = {}
    for r in rows("lissajous_patterns.csv"):
        groups[r["label"]][0].append(float(r["x"]))
        groups[r["label"]][1].append(float(r["y"]))
        meta[r["label"]] = (float(r["fx_hz"]), float(r["fy_hz"]), float(r["phase_deg"]))
    fig, axes = plt.subplots(2, 2, figsize=(6.2, 4.8))
    cols = [BLUE, ORANGE, PURPLE, GREEN]
    for ax, (name, col) in zip(axes.flat, zip(["1:1", "1:2", "2:3", "3:4"], cols)):
        x, y = groups[name]
        ax.plot(x, y, color=col, lw=1.8)
        fx, fy, ph = meta[name]
        ax.set_title(f"{name}，$f_x={fx:g}$ Hz，$\\mathcal{{\\varphi}}={ph:g}^\\circ$", fontsize=10)
        ax.set_xlim(-1.25, 1.25)
        ax.set_ylim(-1.25, 1.25)
        ax.set_aspect("equal")
        ax.set_xticks([-1, 0, 1])
        ax.set_yticks([-1, 0, 1])
        ax.tick_params(labelsize=9)
        style(ax)
    fig.suptitle("典型频率比的李萨如图形", fontsize=12, y=0.985)
    fig.tight_layout(rect=(0, 0, 1, 0.96), h_pad=1.2, w_pad=1.3)
    save(fig, "lissajous-figures", "rf_patterns")

    sp = rows("lissajous_spectrum.csv")
    f = np.array([float(r["frequency_hz"]) for r in sp])
    mx = np.array([float(r["mag_x"]) for r in sp])
    my = np.array([float(r["mag_y"]) for r in sp])
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    ax.plot(f, mx, color=BLUE, lw=1.7, label=r"$x$ 方向频谱")
    ax.plot(f, my, color=ORANGE, lw=1.6, label=r"$y$ 方向频谱")
    for fv in (1.5, 2.25):
        ax.axvline(fv, color=GRAY, lw=0.9, ls="--", alpha=0.8)
    ax.annotate(r"$f_x=1.5$ Hz", xy=(1.5, 0.9), xytext=(1.62, 0.9), fontsize=10.5, color=BLUE)
    ax.annotate(r"$f_y=2.25$ Hz", xy=(2.25, 0.9), xytext=(2.40, 0.9), fontsize=10.5, color=ORANGE)
    ax.set_xlim(0.4, 4.0)
    ax.set_ylim(0, 1.08)
    ax.set_xlabel(r"频率 $f$ / Hz")
    ax.set_ylabel("归一化幅度")
    ax.set_title("加噪信号的频谱双峰与 2:3 频率比识别", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="upper right")
    style(ax)
    save(fig, "lissajous-figures", "rf_spectrum")

    ns = rows("lissajous_noise.csv")
    noise = np.array([float(r["noise"]) for r in ns])
    sx = np.array([float(r["snr_x_db"]) for r in ns])
    sy = np.array([float(r["snr_y_db"]) for r in ns])
    mm = np.array([float(r["ratio_mismatch"]) for r in ns])
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    l1, = ax.plot(noise, sx, "o-", ms=3.3, color=BLUE, lw=1.6, label=r"$x$ 轴 SNR")
    l2, = ax.plot(noise, sy, "s--", ms=3.0, color=ORANGE, lw=1.5, label=r"$y$ 轴 SNR")
    ax.set_xlabel("加性噪声幅值")
    ax.set_ylabel("信噪比 / dB")
    ax.set_xlim(0, 0.2)
    style(ax)
    ax2 = ax.twinx()
    l3, = ax2.plot(noise, mm * 100, color=PURPLE, lw=1.6, label="频率比失配度")
    ax2.set_ylabel("失配度 / %")
    ax2.tick_params(axis="y", direction="in", width=1.5, colors=PURPLE)
    ax2.spines["right"].set_color(PURPLE)
    ax.set_title("噪声增大时信噪比下降，但 2:3 识别仍稳定", fontsize=12)
    ax.legend([l1, l2, l3], [l1.get_label(), l2.get_label(), l3.get_label()], frameon=False, fontsize=10, loc="center right")
    save(fig, "lissajous-figures", "rf_noise")


# -------------------------------------------------------------------- wave
def wave_fdtd():
    mp = rows("wave_spacetime.csv")
    ts = sorted({float(r["t_s"]) for r in mp})
    xs = sorted({float(r["x_m"]) for r in mp})
    ti = {v: i for i, v in enumerate(ts)}
    xi = {v: i for i, v in enumerate(xs)}
    arr = np.zeros((len(ts), len(xs)))
    for r in mp:
        arr[ti[float(r["t_s"])], xi[float(r["x_m"])]] = float(r["u_m"])
    fig, ax = plt.subplots(figsize=(6.2, 3.3))
    im = ax.pcolormesh(xs, ts, arr, shading="auto", cmap="RdBu_r", vmin=-0.5, vmax=0.5)
    ax.set_xlabel(r"位置 $x$ / m")
    ax.set_ylabel(r"时间 $t$ / s")
    ax.set_title("右行波的时空图：同相波前以速度 $c$ 平移", fontsize=12)
    cb = fig.colorbar(im, ax=ax, pad=0.02)
    cb.set_label(r"位移 $u$ / m")
    save(fig, "wave-equation-fdtd", "rf_spacetime")

    gr = defaultdict(lambda: ([], []))
    tm = {}
    for r in rows("wave_snapshots.csv"):
        key = r["frame"]
        gr[key][0].append(float(r["x_m"]))
        gr[key][1].append(float(r["u_m"]))
        tm[key] = float(r["t_s"])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    cols = [GRAY, BLUE, ORANGE, PURPLE, GREEN]
    for idx, (key, (xs, u)) in enumerate(gr.items()):
        if idx >= len(cols):
            break
        ax.plot(xs, u, color=cols[idx], lw=2.0 if idx == 0 else 1.45, alpha=0.95, label=rf"$t={tm[key]:.2f}$ s")
    ax.set_xlim(0, 2)
    ax.set_ylim(-0.58, 0.58)
    ax.set_xlabel(r"位置 $x$ / m")
    ax.set_ylabel(r"位移 $u$ / m")
    ax.set_title(r"行波位移快照：波形整体平移($\mathcal{\tau}=1$)", fontsize=12)
    ax.legend(frameon=False, fontsize=10, ncol=3, loc="upper center", bbox_to_anchor=(0.5, -0.22))
    style(ax)
    save(fig, "wave-equation-fdtd", "rf_snapshots")

    ds = rows("wave_density_scan.csv")
    tau = np.array([float(r["traveling"]) for r in ds])
    ex = np.array([float(r["expected_density"]) for r in ds])
    me = np.array([float(r["measured_density"]) for r in ds])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(tau, ex, color=GRAY, ls="--", lw=1.8, label="解析 $(1+\\mathcal{\\tau}^2)/2$")
    ax.plot(tau[::2], me[::2], "o", ms=5.5, color=BLUE, label="FDTD 实测")
    ax.set_xlim(0, 1)
    ax.set_xlabel(r"行波分量 $\mathcal{\tau}$")
    ax.set_ylabel(r"平均能量密度 $\mathcal{\bar{w}}$ / (J/m)")
    ax.set_title("行波—驻波连续调节：实测能量密度与理论一致", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="upper left")
    style(ax)
    save(fig, "wave-equation-fdtd", "rf_density_scan")


# ------------------------------------------------------------------- beats
def beats():
    wv = rows("beats_waveform.csv")
    t = np.array([float(r["t_s"]) for r in wv])
    y = np.array([float(r["wave"]) for r in wv])
    env = np.array([float(r["envelope"]) for r in wv])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(t, y, color=BLUE, lw=0.55, alpha=0.58, label="合成波形")
    ax.plot(t, env, color=ORANGE, lw=1.9, label=r"包络上界 $2|\cos(\mathcal{\pi}\Delta ft)|$")
    ax.plot(t, -env, color=ORANGE, lw=1.3, alpha=0.55)
    ax.set_xlim(0, 0.55)
    ax.set_ylim(-2.1, 2.2)
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel("归一化位移")
    ax.set_title(r"440 Hz 与 444 Hz 叠加：拍周期 $T_{\mathrm{beat}}=0.25$ s", fontsize=12)
    ax.legend(frameon=False, fontsize=10, loc="upper right")
    style(ax)
    save(fig, "beats-timbre-spectrum", "rf_waveform")

    sp = defaultdict(lambda: ([], []))
    for r in rows("beats_spectrum.csv"):
        sp[r["case"]][0].append(float(r["frequency_hz"]))
        sp[r["case"]][1].append(float(r["magnitude"]))
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    palette = {"pure": BLUE, "mellow": ORANGE, "bright": PURPLE, "odd": GREEN}
    labels = {"pure": "纯双音 $K=1$", "mellow": "柔和 $K=4,p=2$", "bright": "明亮 $K=8,p=0.8$", "odd": "奇次谐波 $K=8,g_e=0$"}
    for name in ["pure", "mellow", "bright", "odd"]:
        f, m = sp[name]
        ax.plot(f, m, color=palette[name], lw=1.1, alpha=0.9, label=labels[name])
    ax.set_xlim(0, 3600)
    ax.set_ylim(0, 1.08)
    ax.set_xlabel(r"频率 $f$ / Hz")
    ax.set_ylabel("归一化幅度")
    ax.set_title("谐波结构与音色：基频双峰和八次谐波", fontsize=12)
    ax.legend(frameon=False, fontsize=10, ncol=2, loc="upper right")
    style(ax)
    save(fig, "beats-timbre-spectrum", "rf_spectrum")

    tb = rows("beats_timbre.csv")
    p = np.array([float(r["rolloff"]) for r in tb])
    c = np.array([float(r["centroid_hz"]) for r in tb])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(p, c, "o-", color=BLUE, lw=1.9, ms=4.5)
    ax.fill_between(p, 0, c, color=BLUE, alpha=0.08)
    ax.set_xlabel(r"谱衰减指数 $p$")
    ax.set_ylabel(r"谱质心 $\mathcal{\bar{f}}$ / Hz")
    ax.set_xlim(0.45, 2.55)
    ax.set_ylim(300, 1050)
    ax.set_title("衰减指数越大，高次谐波越弱、音色越暗", fontsize=12)
    style(ax)
    save(fig, "beats-timbre-spectrum", "rf_timbre")


# ---------------------------------------------------------------- coupled
def coupled():
    ct = rows("coupled_time.csv")
    t = np.array([float(r["t_s"]) for r in ct])
    th1 = np.array([float(r["theta1_deg"]) for r in ct])
    th2 = np.array([float(r["theta2_deg"]) for r in ct])
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    ax.plot(t, th1, color=BLUE, lw=1.5, label=r"摆 1 $\mathcal{\theta}_1$")
    ax.plot(t, th2, color=ORANGE, lw=1.5, label=r"摆 2 $\mathcal{\theta}_2$")
    ax.axhline(0, color="#8a99a8", lw=0.7)
    ax.set_xlim(0, 12)
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel(r"偏角 / $(^\circ)$")
    ax.set_title(r"默认弱耦合的拍振：摆 1 的振幅逐渐转移到摆 2", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="upper right")
    style(ax)
    save(fig, "coupled-pendulums", "rf_beats")

    ce = rows("coupled_energy.csv")
    t = np.array([float(r["t_s"]) for r in ce])
    e1 = np.array([float(r["e1_frac"]) for r in ce])
    e2 = np.array([float(r["e2_frac"]) for r in ce])
    es = np.array([float(r["e_spring_frac"]) for r in ce])
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    ax.plot(t, e1, color=BLUE, lw=1.8, label=r"$E_1/E_0$")
    ax.plot(t, e2, color=ORANGE, lw=1.8, label=r"$E_2/E_0$")
    ax.plot(t, es, color=PURPLE, lw=1.6, label=r"$E_s/E_0$")
    ax.plot(t, e1 + e2 + es, color=GRAY, lw=1.0, ls=":", label=r"总机械能 $E/E_0$")
    ax.set_xlim(0, 12)
    ax.set_ylim(0, 1.1)
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel("能量占比")
    ax.set_title("拍振中的能量交换：局部机械能此消彼长", fontsize=12)
    ax.legend(frameon=False, fontsize=10, loc="upper right", ncol=2)
    style(ax)
    save(fig, "coupled-pendulums", "rf_energy")

    cs = rows("coupled_scan.csv")
    k = np.array([float(r["k_n_m"]) for r in cs])
    tb = np.array([float(r["beat_period_s"]) for r in cs])
    mx = np.array([float(r["max_e2_fraction"]) for r in cs])
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    l1, = ax.plot(k, tb, "o-", color=BLUE, lw=1.8, ms=5.0, label="线性拍周期")
    ax.set_xlabel(r"弹簧刚度 $k$ / (N/m)")
    ax.set_ylabel(r"拍周期 $T_{\mathrm{beat}}$ / s")
    ax.set_xlim(0, 8.5)
    style(ax)
    ax2 = ax.twinx()
    l2, = ax2.plot(k, mx * 100, "s--", color=ORANGE, lw=1.6, ms=4.5, label="摆 2 最大能量占比")
    ax2.set_ylabel("最大能量占比 / %")
    ax2.set_ylim(80, 102)
    ax2.tick_params(axis="y", direction="in", width=1.5, colors=ORANGE)
    ax2.spines["right"].set_color(ORANGE)
    ax.set_title("耦合增强使拍周期缩短，能量仍几乎完全交换", fontsize=12)
    ax.legend([l1, l2], [l1.get_label(), l2.get_label()], frameon=False, fontsize=10, loc="upper right")
    save(fig, "coupled-pendulums", "rf_scan")


# ------------------------------------------------------------------ guitar
def guitar():
    fr = defaultdict(lambda: ([], []))
    tm = {}
    for r in rows("guitar_frames.csv"):
        key = r["frame"]
        if key not in tm:
            tm[key] = float(r["t_s"])
        mm = float(r["u_m"]) * 1000.0
        fr[key][0].append(float(r["x_m"]))
        fr[key][1].append(mm)
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    palette = [GRAY, BLUE, ORANGE, GREEN, PURPLE, RED, "#17becf"]
    for idx, (key, (x, u)) in enumerate(fr.items()):
        ax.plot(x, u, color=palette[idx % len(palette)], lw=1.8 if idx == 0 else 1.25, alpha=0.95, label=rf"$t={tm[key]*1000:.2f}$ ms")
    ax.axhline(0, color="#8a99a8", lw=0.7)
    ax.set_xlim(0, 0.65)
    ax.set_ylim(-5.7, 5.7)
    ax.set_xlabel(r"位置 $x$ / m")
    ax.set_ylabel(r"横向位移 $u$ / mm")
    ax.set_title(r"三角拨弦的有限差分解($N=16,r=0.55$)", fontsize=12)
    ax.legend(frameon=False, fontsize=10, ncol=4, loc="upper center", bbox_to_anchor=(0.5, -0.21))
    style(ax)
    save(fig, "guitar-string-fd", "rf_frames")

    dd = defaultdict(lambda: ([], []))
    for r in rows("guitar_dispersion.csv"):
        dd[r["courant"]][0].append(float(r["cells"]))
        dd[r["courant"]][1].append(float(r["pitch_theory_cents"]))
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    cols = ["0.50", "0.70", "0.90"]
    palette = [BLUE, ORANGE, PURPLE]
    for c, col in zip(cols, palette):
        n, cents = dd[c]
        ax.plot(n, cents, color=col, lw=1.9, label=rf"$r={c}$")
    ax.axhline(0, color=GRAY, lw=0.9, ls="--")
    ax.axvline(16, color=GRAY, lw=0.9, ls=":", alpha=0.9)
    ax.set_xscale("log", base=2)
    ax.set_xticks([8, 16, 32, 64, 128])
    ax.set_xticklabels(["8", "16", "32", "64", "128"])
    ax.set_xlabel(r"空间网格数 $N$")
    ax.set_ylabel("基频音高偏差 / 音分")
    ax.set_title("数值色散使音高偏低：网格越粗偏差越大", fontsize=12)
    ax.legend(frameon=False, fontsize=10.5, loc="lower right")
    style(ax)
    save(fig, "guitar-string-fd", "rf_pitch_scan")

    ge = rows("guitar_energy.csv")
    t = np.array([float(r["t_s"]) for r in ge]) * 1000.0
    rel = np.array([float(r["energy_rel"]) for r in ge])
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.plot(t, (rel - 1.0) * 1e12, color=BLUE, lw=1.35)
    ax.axhline(0, color=GRAY, lw=0.8, ls="--")
    ax.set_xlabel(r"时间 $t$ / ms")
    ax.set_ylabel(r"$(E/E_0-1)\times10^{12}$")
    ax.set_title("蛙跳格式的离散总能量长期守恒", fontsize=12)
    style(ax)
    save(fig, "guitar-string-fd", "rf_energy")


# ---------------------------------------------------------- large pendulum
def large_pendulum():
    gr = defaultdict(lambda: ([], []))
    for r in rows("pendulum_waveforms.csv"):
        gr[r["theta0_deg"]][0].append(float(r["t_s"]))
        gr[r["theta0_deg"]][1].append(float(np.degrees(float(r["theta_rad"]))))
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    cols = {"10.0": GRAY, "60.0": BLUE, "120.0": ORANGE, "170.0": PURPLE}
    for name in ["10.0", "60.0", "120.0", "170.0"]:
        t, th = gr[name]
        ax.plot(t, th, color=cols[name], lw=1.65, label=rf"$\mathcal{{\theta}}_0={float(name):.0f}^\circ$")
    ax.set_xlim(0, 12)
    ax.axhline(0, color="#8a99a8", lw=0.7)
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel(r"摆角 $\mathcal{\theta}$ / $(^\circ)$")
    ax.set_title("初始摆角越大，非线性单摆周期越长", fontsize=12)
    ax.legend(frameon=False, fontsize=10, ncol=2, loc="upper right")
    style(ax)
    save(fig, "large-angle-pendulum", "rf_waveforms")

    ps = rows("pendulum_period_scan.csv")
    deg = np.array([float(r["theta0_deg"]) for r in ps])
    re = np.array([float(r["ratio_elliptic"]) for r in ps])
    rn = np.array([float(r["ratio_num"]) for r in ps])
    # series is only meaningful at small/moderate angles; mask above 80 deg for display
    series_rows = rows("pendulum_period_scan.csv")
    rs = []
    for r, d in zip(series_rows, deg):
        ratio = float(r["period_series_s"]) / (float(r["period_elliptic_s"]) / float(r["ratio_elliptic"]))
        rs.append(ratio if d <= 90 else np.nan)
    rs = np.array(rs)
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    ax.plot(deg, re, color=BLUE, lw=2.1, label="椭圆积分精确解")
    ax.plot(deg[::6], rn[::6], "o", color=ORANGE, ms=3.8, label="RK4 数值测量")
    ax.plot(deg, rs, color=PURPLE, lw=1.6, ls="--", label="两项级数(小至中角)")
    ax.axvline(120, color=GRAY, lw=0.9, ls=":")
    ax.annotate(r"$120^\circ$：$T/T_0=1.373$", xy=(120, 1.373), xytext=(92, 1.95), fontsize=10.5, color=GRAY, arrowprops=dict(arrowstyle="->", color=GRAY, lw=1))
    ax.set_xlim(0, 180)
    ax.set_ylim(0.98, 2.55)
    ax.set_xlabel(r"初始摆角 $\mathcal{\theta}_0$ / $(^\circ)$")
    ax.set_ylabel(r"周期比 $T/T_0$")
    ax.set_title("有限振幅周期修正：数值测量与解析曲线重合", fontsize=12)
    ax.legend(frameon=False, fontsize=10, loc="upper left")
    style(ax)
    save(fig, "large-angle-pendulum", "rf_period_scan")

    pe = rows("pendulum_energy.csv")
    t = np.array([float(r["t_s"]) for r in pe])
    err = np.array([float(r["energy_rel_error"]) for r in pe])
    mask = err > 0
    fig, ax = plt.subplots(figsize=(6.2, 3.0))
    ax.semilogy(t[mask], err[mask], color=BLUE, lw=1.15)
    ax.set_xlim(0, 25)
    ax.set_xlabel(r"时间 $t$ / s")
    ax.set_ylabel("相对能量偏差")
    ax.set_title(r"RK4 的机械能守恒校验($\mathcal{\theta}_0=120^\circ$)", fontsize=12)
    style(ax)
    save(fig, "large-angle-pendulum", "rf_energy")


if __name__ == "__main__":
    damped()
    lissajous()
    wave_fdtd()
    beats()
    coupled()
    guitar()
    large_pendulum()
