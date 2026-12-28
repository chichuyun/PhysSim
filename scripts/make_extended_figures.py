# -*- coding: utf-8 -*-
"""Extended result figures for X.1 content enrichment (first batch, data already exported)."""
from pathlib import Path
import csv
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import rcParams, font_manager

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "项目文档" / "data"
OUT = BASE / "ui" / "public" / "figures"
cjk = BASE / "temp" / "fonts-src" / "SourceHanSerifCN-Regular.otf"
if cjk.exists():
    font_manager.fontManager.addfont(str(cjk))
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
rcParams["legend.fontsize"] = 10
rcParams["axes.linewidth"] = 1.5
rcParams["xtick.direction"] = "in"
rcParams["ytick.direction"] = "in"
rcParams["savefig.dpi"] = 190
rcParams["svg.fonttype"] = "path"
rcParams["svg.hashsalt"] = "physsim-extended"
rcParams["savefig.bbox"] = "standard"
rcParams["savefig.pad_inches"] = 0.06
B, O, G, R, P, GRAY, GRID = "#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#7f7f7f", "#dfe6ee"

def rows(rel):
    with (DATA / rel).open(encoding="utf-8-sig", newline="") as fh:
        return list(csv.DictReader(fh))
def col(a, k):
    return np.array([float(r[k]) for r in a])
def style(ax):
    ax.grid(color=GRID, lw=.7); ax.set_axisbelow(True)
def save(fig, mid, fid):
    d = OUT / mid; d.mkdir(parents=True, exist_ok=True)
    fig.tight_layout(); fig.savefig(d / f"{fid}.png", facecolor="white"); fig.tight_layout(); fig.savefig(d / f"{fid}.svg", facecolor="white", format="svg")
    plt.close(fig); print("wrote", mid, fid)
def line(mid, fid, title, xl, yl, series, legend=False):
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    for x, y, c, lab, dash in series:
        ax.plot(x, y, color=c, lw=1.7, label=lab, **({"ls": "--"} if dash else {}))
    ax.set_xlabel(xl); ax.set_ylabel(yl); ax.set_title(title, fontsize=12)
    if legend: ax.legend(frameon=False, fontsize=10)
    style(ax); save(fig, mid, fid)

def main():
    # Existing simulation CSV -> genuine additional analysis views, no fabricated paper numbers.
    a = rows("m12/brownian_hist.csv")
    line("brownian-diffusion", "rf_hist", "布朗粒子位移分布：模拟统计直方图与高斯分布对照", "位移中心 / μm", "概率密度", [
        (col(a, "center_um"), col(a, "pdf"), B, "模拟统计直方图(归一)", False),
        (col(a, "center_um"), col(a, "gauss_pdf"), O, "同方差高斯理论", True)], True)
    a = rows("m13/driven_wave.csv")
    line("driven-pendulum-chaos", "rf_wave", "受迫阻尼单摆角位移时域波形：稳态周期响应与拍/混沌前置", "t / s", "角位移 θ / rad", [(col(a, "t_s"), col(a, "theta_rad"), B, "θ(t)", False)])
    a = rows("m21/guitar_spectrum.csv")
    line("guitar-string-fd", "rf_spectrum", "拨弦弦振动的频谱：基频与高次泛音的能量分布", "频率 / Hz", "幅度谱(归一)", [(col(a, "frequency_hz"), col(a, "magnitude"), P, "频谱幅度", False)])
    a = rows("m22/dsmc_kn_scan.csv")
    fig, ax = plt.subplots(figsize=(6.2, 3.1))
    ax.plot(col(a, "kn"), col(a, "collisions"), "o-", color=B, lw=1.7, label="总采样碰撞数")
    ax.set_xlabel("Knudsen 数 Kn"); ax.set_ylabel("碰撞数", color=B); ax.tick_params(axis="y", colors=B)
    ax2 = ax.twinx(); ax2.plot(col(a, "kn"), col(a, "temp_rel_error") * 100, "s--", color=O, lw=1.5, label="温度相对误差 / %"); ax2.set_ylabel("温度相对误差 / %", color=O); ax2.tick_params(axis="y", colors=O)
    ax.set_title("DSMC稀薄度扫描：Kn增大时碰撞减少、涨落误差上升", fontsize=12); style(ax); save(fig, "dsmc-rarefied-flow", "rf_kn_scan")
    cpath = DATA / "m31" / "capacitor_coax.csv"
    with cpath.open(encoding="utf-8-sig", newline="") as fh: a2 = list(csv.DictReader(fh))
    rs = sorted({float(r["r_mm"]) for r in a2}); zs = sorted({float(r["z_mm"]) for r in a2}); zgrid = np.zeros((len(zs), len(rs)))
    for r in a2: zgrid[zs.index(float(r["z_mm"])), rs.index(float(r["r_mm"]))] = float(r["potential_v"])
    fig, ax = plt.subplots(figsize=(6.2, 3.5)); im = ax.pcolormesh(rs, zs, zgrid, shading="auto", cmap="viridis"); ax.set_xlabel("r / mm"); ax.set_ylabel("z / mm"); ax.set_title("同轴圆柱电容器(r,z)子午面电势云图", fontsize=12); fig.colorbar(im, ax=ax, pad=.02).set_label("电势 Φ / V"); save(fig, "capacitor-field-fd", "rf_coax_map")
    a = rows("m32/frame_energy.csv")
    fig, ax = plt.subplots(figsize=(6.2, 3.1)); ax.plot(col(a, "time_ms"), col(a, "kinetic_j"), color=G, lw=1.7, label="动能 K")
    ax.set_xlabel("t / ms"); ax.set_ylabel("K / J", color=G); ax.tick_params(axis="y", colors=G)
    ax2 = ax.twinx(); ax2.plot(col(a, "time_ms"), col(a, "magnetic_j") * 1e6, color=R, lw=1.4, label="磁场能 ×10^6"); ax2.set_ylabel("磁场能 / μJ (×10^6 scaled)", color=R); ax2.tick_params(axis="y", colors=R)
    ax.set_title("导体框制动过程中的动能衰减与自感磁场能储存", fontsize=12); style(ax); save(fig, "conductor-frame-braking", "rf_energy")

if __name__ == "__main__":
    main()
