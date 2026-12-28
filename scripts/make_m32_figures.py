# -*- coding: utf-8 -*-
"""Render M3.2 chapter-5 results (PNG + SVG)."""
from pathlib import Path
import csv
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import rcParams, font_manager

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "项目文档" / "data" / "m32"
OUT = BASE / "ui" / "public" / "figures"
_CJK = BASE / "temp" / "fonts-src" / "SourceHanSerifCN-Regular.otf"
if _CJK.exists(): font_manager.fontManager.addfont(str(_CJK))
rcParams["font.family"] = ["Source Han Serif CN", "SimSun", "Microsoft YaHei"]
rcParams["axes.unicode_minus"] = False
rcParams["font.size"] = 11
rcParams["mathtext.fontset"] = "custom"
rcParams["mathtext.rm"] = "Bookman Old Style"
rcParams["mathtext.it"] = "Bookman Old Style:italic"
rcParams["mathtext.bf"] = "Bookman Old Style:bold"
rcParams["mathtext.cal"] = "georgia:italic"
rcParams["axes.labelsize"] = 14
rcParams["axes.titlesize"] = 12
rcParams["xtick.labelsize"] = 11
rcParams["ytick.labelsize"] = 11
rcParams["legend.fontsize"] = 10
rcParams["axes.linewidth"] = 1.5
rcParams["xtick.direction"] = "in"; rcParams["ytick.direction"] = "in"
rcParams["xtick.top"] = True; rcParams["ytick.right"] = True
rcParams["savefig.dpi"] = 190; rcParams["svg.fonttype"] = "path"; rcParams["svg.hashsalt"] = "physsim-m32"
rcParams["savefig.bbox"] = "standard"; rcParams["savefig.pad_inches"] = 0.06
BLUE, ORANGE, GREEN, RED, PURPLE, GRAY, GRID = "#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#7f7f7f", "#dfe6ee"
CMAP = plt.get_cmap("viridis")

def rows(name):
    with (DATA / name).open(encoding="utf-8", newline="") as f: return list(csv.DictReader(f))
def style(ax):
    ax.grid(color=GRID, lw=0.7); ax.set_axisbelow(True)
def save(fig, mid, fid):
    d = OUT / mid; d.mkdir(parents=True, exist_ok=True)
    fig.tight_layout(); fig.savefig(d / f"{fid}.png", facecolor="white"); fig.tight_layout(); fig.savefig(d / f"{fid}.svg", facecolor="white", format="svg"); plt.close(fig); print("wrote", mid, fid)
def heat(data, xk, yk, vk):
    xs = np.array(sorted({float(r[xk]) for r in data})); ys = np.array(sorted({float(r[yk]) for r in data}))
    z = np.full((len(ys), len(xs)), np.nan)
    for r in data: z[int(np.searchsorted(ys, float(r[yk]))), int(np.searchsorted(xs, float(r[xk])))] = float(r[vk])
    return xs, ys, z

def coil():
    a = rows("coil_axis.csv"); loop = [r for r in a if r["kind"] == "loop"]; sol = [r for r in a if r["kind"] == "solenoid"]
    z = np.array([float(r["z_mm"]) for r in loop]); b = np.array([float(r["bz_t"]) for r in loop]) * 1e3
    fig, ax = plt.subplots(figsize=(6.2, 3.1)); ax.plot(z, b, color=BLUE, lw=1.8)
    ax.set_xlabel(r"$z$ / mm"); ax.set_ylabel(r"$B_z$ / mT"); ax.set_title("载流圆环轴线上磁场：中心最强、两侧对称衰减", fontsize=12); style(ax); save(fig, "carrying-loop-solenoid", "rf_loop_axis")
    xs, ys, zz = heat(rows("coil_map.csv"), "x_mm", "z_mm", "loop_bmag_t")
    fig, ax = plt.subplots(figsize=(6.2, 3.6)); im = ax.pcolormesh(xs, ys, zz * 1e3, shading="auto", cmap=CMAP); ax.set_aspect("equal")
    ax.set_xlabel(r"$x$ / mm"); ax.set_ylabel(r"$z$ / mm"); ax.set_title("载流圆环子午面磁场模场分布", fontsize=12)
    fig.colorbar(im, ax=ax, pad=0.02).set_label(r"$|B|$ / mT"); save(fig, "carrying-loop-solenoid", "rf_loop_map")
    z2 = np.array([float(r["z_mm"]) for r in sol]); b2 = np.array([float(r["bz_t"]) for r in sol]) * 1e3
    fig, ax = plt.subplots(figsize=(6.2, 3.1)); ax.plot(z2, b2, color=ORANGE, lw=1.9, label="有限长螺线管逐匝叠加")
    ax.axhline(2.513274, color=GRAY, lw=1.0, ls="--", label=r"理想长螺线管 $\mu_0NI/L$"); ax.set_xlabel(r"$z$ / mm"); ax.set_ylabel(r"$B_z$ / mT"); ax.legend(frameon=False, fontsize=10)
    ax.set_title("有限长螺线管轴线磁场：中部近平、端口跌落", fontsize=12); style(ax); save(fig, "carrying-loop-solenoid", "rf_solenoid_axis")
def cyclotron():
    a = rows("cyclotron_trajectory.csv"); x = np.array([float(r["x_mm"]) for r in a]); y = np.array([float(r["y_mm"]) for r in a]); z = np.array([float(r["z_mm"]) for r in a])
    fig = plt.figure(figsize=(6.2, 4.3)); ax = fig.add_subplot(111, projection="3d"); ax.plot(x, y, z, color=BLUE, lw=1.2)
    ax.set_xlabel(r"$x$ / mm"); ax.set_ylabel(r"$y$ / mm"); ax.set_zlabel(r"$z$ / mm"); ax.set_title("质子均匀磁场中的螺旋轨迹"); save(fig, "cyclotron-helix", "rf_helix3d")
    fig, ax = plt.subplots(figsize=(6.2, 4.0)); ax.plot(x, y, color=BLUE, lw=1.6); ax.set_aspect("equal")
    ax.set_xlabel(r"$x$ / mm"); ax.set_ylabel(r"$y$ / mm"); ax.set_title("x–y 投影为拉莫尔圆"); style(ax); save(fig, "cyclotron-helix", "rf_circle")
    s = rows("cyclotron_scan.csv"); v = np.array([float(r["v_perp_m_s"]) for r in s]) * 1e-6; rr = np.array([float(r["radius_mm"]) for r in s]); pp = np.array([float(r["period_ns"]) for r in s])
    fig, ax = plt.subplots(figsize=(6.2, 3.1)); ax.plot(v, rr, "o-", color=BLUE, label=r"半径 $r=mv_\perp/(qB)$"); ax.set_xlabel(r"$v_\perp$ / ($10^6$ m/s)"); ax.set_ylabel(r"$r$ / mm")
    ax2 = ax.twinx(); ax2.plot(v, pp, "s--", color=ORANGE, ms=3, label="周期"); ax2.set_ylabel("周期 / ns", color=ORANGE); ax2.tick_params(axis="y", colors=ORANGE)
    ax.set_title("回旋半径随垂直速度线性增大，回旋周期保持不变"); ax.legend(frameon=False, loc="upper left"); style(ax); save(fig, "cyclotron-helix", "rf_scan")
def mirror():
    a = rows("mirror_trajectory.csv"); x = np.array([float(r["x_mm"]) for r in a]); y = np.array([float(r["y_mm"]) for r in a]); z = np.array([float(r["z_mm"]) for r in a])
    fig, ax = plt.subplots(figsize=(6.2, 3.1)); ax.plot(z, x, lw=1.1, color=BLUE, label=r"$x(z)$"); ax.plot(z, y, lw=0.9, color=ORANGE, alpha=0.8, label=r"$y(z)$")
    ax.set_xlabel(r"$z$ / mm"); ax.set_ylabel("横向坐标 / mm"); ax.set_title("磁镜中质子的回旋—反弹：轴向速度在镜点反向"); ax.legend(frameon=False, fontsize=10); style(ax); save(fig, "magnetic-mirror", "rf_orbit")
    axdata = rows("mirror_axis.csv"); zz = np.array([float(r["z_mm"]) for r in axdata]); b = np.array([float(r["b_t"]) for r in axdata]) * 1e3
    fig, ax = plt.subplots(figsize=(6.2, 3.1)); ax.plot(zz, b, color=PURPLE, lw=1.9); ax.axhline(50, color=GRAY, ls="--", lw=1, label="中心 B0=50 mT"); ax.axhline(200, color=GRAY, ls=":", lw=1, label="镜场 200 mT"); ax.set_xlabel(r"$z$ / mm"); ax.set_ylabel(r"$B_z$ / mT"); ax.legend(frameon=False, fontsize=10); ax.set_title("磁镜轴线上磁场：两端强、中间弱，约束带电粒子"); style(ax); save(fig, "magnetic-mirror", "rf_axis")
    cs = rows("mirror_cases.csv"); p = np.array([float(r["pitch_deg"]) for r in cs]); zmax = np.array([float(r["max_abs_z_mm"]) for r in cs]); tr = [r["trapped"] == "true" for r in cs]
    fig, ax = plt.subplots(figsize=(6.2, 3.1)); ax.plot(p[tr], zmax[tr], "o", color=BLUE, label="捕获：反弹点")
    if any(tr) is False: pass
    ax.axvline(30, color=RED, ls="--", lw=1.2, label="损失锥边界 30°"); ax.set_xlabel("投掷角 / (°)"); ax.set_ylabel("最大轴向位移 / mm"); ax.set_title("损失锥：小投掷角穿出，大投掷角被磁镜捕获"); ax.legend(frameon=False, fontsize=10); style(ax); save(fig, "magnetic-mirror", "rf_loss_cone")
def frame():
    a = rows("frame_series.csv"); t = np.array([float(r["time_ms"]) for r in a]); x = np.array([float(r["x_mm"]) for r in a]); v = np.array([float(r["v_m_s"]) for r in a]); cur = np.array([float(r["current_a"]) for r in a])
    fig, ax = plt.subplots(figsize=(6.2, 3.0)); ax.plot(t, x, color=BLUE, lw=1.8); ax.axvspan(0, 0, alpha=0); ax.set_xlabel(r"$t$ / ms"); ax.set_ylabel(r"$x$ / mm"); ax.set_title("导体框进入、完全在磁场内、离开三阶段位置"); style(ax); save(fig, "conductor-frame-braking", "rf_position")
    fig, ax = plt.subplots(figsize=(6.2, 3.0)); ax.plot(t, v, color=GREEN, lw=1.8); ax.axvline(t[np.argmax(np.abs(cur))], color=GRAY, ls="--", lw=1); ax.set_xlabel(r"$t$ / ms"); ax.set_ylabel(r"$v$ / (m/s)"); ax.set_title("导体框受安培阻力减速，离开磁场后速度不再下降"); style(ax); save(fig, "conductor-frame-braking", "rf_velocity")
    fig, ax = plt.subplots(figsize=(6.2, 3.0)); ax.plot(t, cur, color=ORANGE, lw=1.8); ax.axhline(0, color=GRAY, lw=1); ax.set_xlabel(r"$t$ / ms"); ax.set_ylabel(r"$I$ / A"); ax.set_title("感生电流随进入/离开反向，完全在磁场内按 L/R 衰减"); style(ax); save(fig, "conductor-frame-braking", "rf_current")
def eddy():
    a = rows("eddy_rl.csv"); t = np.array([float(r["time_ms"]) for r in a]); cur = np.array([float(r["current_a"]) for r in a]); b = np.array([float(r["field_t"]) for r in a])
    fig, ax = plt.subplots(figsize=(6.2, 3.0)); ax.plot(t, cur, color=BLUE, lw=1.8); ax.set_xlabel(r"$t$ / ms"); ax.set_ylabel(r"$I$ / A"); ax.set_title("RL 励磁电流：时间常数 τ=L/R=25 ms，五倍 τ 后接近稳态"); style(ax); save(fig, "eddy-em-electromagnet", "rf_rl")
    pr = rows("eddy_profile.csv"); z = np.array([float(r["z_mm"]) for r in pr]); ratio = np.array([float(r["field_ratio"]) for r in pr]); jj = np.array([float(r["j_amp_a_m2"]) for r in pr]) * 1e-6
    fig, ax = plt.subplots(figsize=(6.2, 3.0)); ax.plot(z, ratio, color=BLUE, lw=1.8, label="磁感应强度 B/B_surface"); ax.set_xlabel(r"$z$ / mm"); ax.set_ylabel(r"$B/B_s$"); ax.set_title("交变磁场向铝板内部扩散：表面为 1，中心约 0.66(10 kHz)")
    ax2 = ax.twinx(); ax2.plot(z, jj, color=ORANGE, lw=1.5, ls="--", label="涡流密度"); ax2.set_ylabel(r"$|J|$ / (MA/m²)", color=ORANGE); ax2.tick_params(axis="y", colors=ORANGE)
    style(ax); save(fig, "eddy-em-electromagnet", "rf_diffusion")
    fs = rows("eddy_frequency_scan.csv"); f = np.array([float(r["frequency_hz"]) for r in fs]); sh = np.array([float(r["shielding_factor"]) for r in fs]); pw = np.array([float(r["power_w_m2"]) for r in fs]) * 1e-6
    fig, ax = plt.subplots(figsize=(6.2, 3.0)); ax.semilogx(f, sh, "o-", color=BLUE, label="中心屏蔽因子"); ax.set_xlabel("频率 / Hz"); ax.set_ylabel(r"$B_{\rm center}/B_s$")
    ax2 = ax.twinx(); ax2.semilogx(f, pw, "s--", color=ORANGE, label="单位面积涡流损耗"); ax2.set_ylabel("功率 / (MW/m²)", color=ORANGE); ax2.tick_params(axis="y", colors=ORANGE)
    ax.set_title("频率升高：集肤深度减小、中心屏蔽增强、涡流损耗增大"); style(ax); save(fig, "eddy-em-electromagnet", "rf_frequency")

if __name__ == "__main__":
    coil(); cyclotron(); mirror(); frame(); eddy()
