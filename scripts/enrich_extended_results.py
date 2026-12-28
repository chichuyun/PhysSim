# -*- coding: utf-8 -*-
"""Append the first batch of extended result figures to information cards (idempotent)."""
from __future__ import annotations
import json
from pathlib import Path
BASE = Path(__file__).resolve().parent.parent
SIMS = BASE / "content" / "simulations"
EXTRA = {
    "brownian-diffusion": {
        "id": "rf_hist", "kind": "sweep_or_validation",
        "caption": "布朗粒子位移分布：模拟统计直方图与同方差高斯理论对照",
        "source": "软件复算扩展：data/m12/brownian_hist.csv；补充统计分布与涨落误差讨论",
    },
    "driven-pendulum-chaos": {
        "id": "rf_wave", "kind": "software_recompute",
        "caption": "受迫阻尼单摆角位移时域波形：稳态周期响应",
        "source": "软件复算扩展：data/m13/driven_wave.csv；综合学生论文中的受迫振动、倍周期与混沌阈值讨论",
    },
    "guitar-string-fd": {
        "id": "rf_spectrum", "kind": "software_recompute",
        "caption": "拨弦弦振动的频谱：基频与高次泛音的能量分布",
        "source": "软件复算扩展：data/m21/guitar_spectrum.csv；与同题学生论文代码的音高、数值色散和能量结果对照",
    },
    "dsmc-rarefied-flow": {
        "id": "rf_kn_scan", "kind": "sweep_or_validation",
        "caption": "DSMC 稀薄度扫描：Kn 增大时采样碰撞数减少、温度相对误差上升",
        "source": "软件复算扩展：data/m22/dsmc_kn_scan.csv；综合同题学生论文的分子数密度、温度与输运参数扫描",
    },
    "capacitor-field-fd": {
        "id": "rf_coax_map", "kind": "software_recompute",
        "caption": "同轴圆柱电容器 (r,z) 子午面电势云图：内极板高电势、外极板接地",
        "source": "软件复算扩展：data/m31/capacitor_coax.csv；与同题学生论文的同轴电容解析/有限差分代码结果对照",
    },
    "conductor-frame-braking": {
        "id": "rf_energy", "kind": "software_recompute",
        "caption": "导体框制动过程的动能衰减与自感磁场能储存",
        "source": "软件复算扩展：data/m32/frame_energy.csv；综合同题学生论文的楞次定律、RL 电流与能量守恒结果",
    },
}
def main():
    for mid, rf in EXTRA.items():
        p = SIMS / f"{mid}.json"
        m = json.loads(p.read_text(encoding="utf-8"))
        figs = m["info"]["result_figures"]
        if not any(f["id"] == rf["id"] for f in figs):
            figs.append(rf)
            m["info"]["result_figures"] = figs
            p.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print("extended", mid, rf["id"], "now", len(figs), "figures")
        else:
            print("unchanged", mid, rf["id"], "figures", len(figs))
if __name__ == "__main__":
    main()
