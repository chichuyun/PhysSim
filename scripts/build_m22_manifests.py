# -*- coding: utf-8 -*-
"""Build the eight Chapter-3 M2.2 production manifests."""
from __future__ import annotations

import csv
import json
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
TOPICS = BASE / "项目文档" / "data" / "simulation_topics.csv"
OUT = BASE / "content" / "simulations"
IMPL = ["phys-core 0.1.0", "Tauri 2.13.1", "Svelte 5.45", "Canvas 2D"]
CC = [{"class": "任课教师", "name": "任课教师", "role": "模型与验证"}]
CT = ["任课教师题库题，无学生自报 AI 工具(任课教师自研)"]
ST = "原文自报 AI 工具(任课教师按原论文核对登记)"


def P(key, label, unit, mn, mx, default, step):
    return {"key": key, "label": label, "unit": unit, "min": mn, "max": mx, "default": default, "step": step}


def Pr(pid, label, params, desc=None):
    d = {"id": pid, "label": label, "params": params}
    if desc:
        d["description"] = desc
    return d


def S(symbol, meaning, unit=None):
    d = {"symbol": symbol, "meaning": meaning}
    if unit is not None:
        d["unit"] = unit
    return d


def F(fid, no, latex, condition, symbols):
    return {"id": fid, "no": no, "latex": latex, "condition": condition, "symbols": symbols}


def RF(fid, caption, kind, source):
    return {"id": fid, "caption": caption, "kind": kind, "source": source}


def L(cursor, pf, readouts, ghost=True):
    return {"cursor_views": cursor, "param_formulas": pf, "param_readouts": readouts, "ghost": ghost}


def I(summary, predict, pitfall, formulas, figs, credits, tool, implementation=IMPL):
    return {
        "summary": summary, "predict": predict, "pitfall": pitfall, "formulas": formulas,
        "result_figures": figs, "credits": credits,
        "tools": {"student_reported": [tool] if isinstance(tool, str) else tool, "implementation": implementation},
    }


SPECS = {}

SPECS["thermal-protection-fd"] = dict(
    model_id="thermal-protection-fd", title="多层热防护结构温度场的有限差分模拟", engine="grid-field",
    kp=["一维瞬态热传导", "多层复合介质", "Robin 边界与串联热阻", "Crank–Nicolson 隐式格式"],
    params=[P("t_hot_k", "热气温度 $T_{\\mathrm{gas}}$", "K", 600, 1800, 1200, 50),
            P("h_hot", "热面对流系数 $h_{\\mathrm{hot}}$", "W/(m²K)", 20, 800, 200, 25),
            P("k_ins", "隔热层导热系数 $k$", "W/(m·K)", 0.01, 0.15, 0.02, 0.005),
            P("ins_mm", "隔热层厚度 $L_{\\mathrm{ins}}$", "mm", 4, 20, 10, 1),
            P("h_cold", "冷面对流系数 $h_{\\mathrm{cold}}$", "W/(m²K)", 2, 50, 10, 1),
            P("t_end", "模拟时长", "s", 60, 1200, 800, 50)],
    presets=[Pr("default", "基准 18 mm 三层结构", {"ins_mm": 10, "k_ins": 0.02, "t_end": 800}),
             Pr("thicker", "加厚隔热层 20 mm", {"ins_mm": 20}, "冷面升温明显变慢"),
             Pr("low-k", "更低导热系数", {"k_ins": 0.01}, "气凝胶隔热性能提升"),
             Pr("high-flux", "更强热气冲刷", {"h_hot": 500}, "热面更接近热气温度"),
             Pr("thin", "薄隔热层 4 mm", {"ins_mm": 4}, "冷面更快升温")],
    views=["profile", "flux"],
    link=L(["profile", "flux"],
           {"t_hot_k": ["f_flux"], "h_hot": ["f_flux", "f_resistance"], "k_ins": ["f_heat"], "h_cold": ["f_resistance"], "t_end": ["f_heat"]},
           ["front_temp_k", "back_temp_k", "heat_flux_hot", "back_rise_time_s"]),
    info=I("一维碳酚醛/气凝胶/铝合金三层结构，冷热面均为第三类对流边界，层间用串联热阻连续热流。空间有限体积、时间 Crank–Nicolson 隐式推进；观察热面、冷面温度与热流随隔热层厚度和导热系数的变化。",
           "隔热层从 10 mm 增至 20 mm，800 s 时冷面温度下降多少？冷面首次升到 373.15 K 的时间是否接近翻倍？",
           "温度场连续不等于热流密度连续：稳态时热流连续而温降正比于各层热阻；瞬态时各层热容决定延迟。网格只有 84 个控制体，不能把界面温度近似当作真实材料界面的毫米级精度。",
           [F("f_heat", 1, "\\rho_i c_i\\frac{\\partial T}{\\partial t}=k_i\\frac{\\partial^2T}{\\partial x^2}", "各层材料均匀、物性取常数、一维导热，忽略接触热阻", [S("T", "温度", "K"), S("k_i", "第 i 层导热系数", "W/(m·K)"), S("\\rho_i", "密度", "kg/m³"), S("c_i", "比热容", "J/(kg·K)")]),
            F("f_flux", 2, "q''=-k\\frac{\\partial T}{\\partial x},\\qquad q''=h_{\\mathrm{hot}}(T_{\\mathrm{gas}}-T_{\\mathrm{front}})", "热面 Robin 边界；冷面类似地取 $h_{\\mathrm{cold}}(T_{\\mathrm{back}}-300)$", [S("q''", "热流密度", "W/m²"), S("h_{\\mathrm{hot}}", "热面对流系数", "W/(m²K)"), S("T_{\\mathrm{gas}}", "热气温度", "K")]),
            F("f_resistance", 3, "R''=\\frac{1}{h_{\\mathrm{hot}}}+\\sum_i\\frac{L_i}{k_i}+\\frac{1}{h_{\\mathrm{cold}}}", "稳态总热阻；三层分别为碳酚醛 5 mm、气凝胶、铝合金 3 mm", [S("R''", "单位面积总热阻", "m²K/W"), S("L_i", "第 i 层厚度", "m"), S("h_{\\mathrm{cold}}", "冷面对流系数", "W/(m²K)")])],
           [RF("rf_profiles", "六个时刻的厚度方向温度剖面：温降主要集中在气凝胶隔热层", "software_recompute", "软件复算：phys-core 0.1.0，84 控制体隐式有限体积，Crank–Nicolson"),
            RF("rf_history", "冷面、热面温度与热面热流随时间的变化(默认 800 s)", "software_recompute", "软件复算：phys-core 0.1.0，默认三层结构；冷面 373.15 K 首次到达约 649 s"),
            RF("rf_sensitivity", "隔热层厚度、导热系数与热面对流强度的冷面峰值温度对比", "sweep_or_validation", "软件复算与参数扫描：phys-core 0.1.0，四个对照算例")],
           [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}], ST),
    verify={"analytic": "thermal-resistance-steady-state", "tolerance": 0.01, "checks": ["steady-state", "monotonic-insulation", "determinism"]},
)

SPECS["gas-diffusion-random-walk"] = dict(
    model_id="gas-diffusion-random-walk", title="气体扩散的随机游走与布朗运动模拟", engine="particle-mc",
    kp=["平均自由程", "随机飞行", "三维各向同性扩散", "Einstein 关系"],
    params=[P("temp_k", "温度 $T$", "K", 200, 800, 300, 10),
            P("pressure_kpa", "压强 $p$", "kPa", 1, 300, 101.325, 5),
            P("diameter_nm", "分子有效直径 $d$", "nm", 0.1, 1.0, 0.364, 0.01),
            P("particles", "粒子数 $N$", "个", 100, 1500, 800, 100),
            P("steps", "飞行步数", "步", 100, 2000, 800, 100)],
    presets=[Pr("default", "氮气 300 K 常压", {"temp_k": 300, "pressure_kpa": 101.325, "diameter_nm": 0.364, "particles": 800, "steps": 800}),
             Pr("low-p", "低压 20 kPa", {"pressure_kpa": 20}, "平均自由程与 D 约增大 5 倍"),
             Pr("high-p", "高压 250 kPa", {"pressure_kpa": 250}, "自由程与 D 约减小为 2/5"),
             Pr("large-d", "较大分子直径", {"diameter_nm": 0.5}, "散射截面增大，D 下降"),
             Pr("long-run", "更长时间统计", {"particles": 1500, "steps": 1500}, "减小统计涨落")],
    views=["paths", "histogram"],
    link=L(["paths", "histogram"], {"temp_k": ["f_lambda", "f_vbar"], "pressure_kpa": ["f_lambda"], "diameter_nm": ["f_lambda"], "steps": ["f_msd"]}, ["d_fit", "d_theory", "lambda_m", "r2"]),
    info=I("用三维各向同性指数自由飞行描述氮气分子扩散。每步长度均值为平均自由程 $\\lambda$、平均耗时为 $\\tau=\\lambda/\\bar v$；统计所有粒子的均方位移并拟合 $D_{\\mathrm{fit}}$，与 $D=\\bar v\\lambda/3$ 对照，同时检查末态位移的高斯分布。",
           "压强加倍时平均自由程怎样变？$D_{\\mathrm{fit}}$ 应由整个 MSD—时间直线斜率得到还是取单个粒子终点？固定种子后改变粒子数，拟合相对误差怎样变？",
           "$D=\\bar v\\lambda/3$ 只适用于稀薄平衡气体；随机飞行模型忽略了速度记忆，故不用硬球碰撞的频率公式推 D。均方位移的线性拟合必须包含时间零点，单次访问的轨迹不代表系综平均；固定种子只保证可复现，不消除有限样本统计误差。",
           [F("f_lambda", 1, "\\lambda=\\frac{k_BT}{\\sqrt2\\,\\pi d^2p}", "稀薄平衡氮气；硬球有效直径 d，数密度 n=p/(k_BT)", [S("\\lambda", "平均自由程", "m"), S("T", "温度", "K"), S("d", "分子有效直径", "m"), S("p", "压强", "Pa")]),
            F("f_vbar", 2, "\\bar v=\\sqrt{\\frac{8RT}{\\pi M}}", "麦克斯韦速率分布的算术平均速率；本模型 M=0.028 kg/mol", [S("\\bar v", "平均速率", "m/s"), S("M", "摩尔质量", "kg/mol")]),
            F("f_D", 3, "D=\\frac13\\bar v\\lambda,\\qquad \\tau=\\frac{\\lambda}{\\bar v}", "三维各向同性随机飞行；每步平均耗时 τ", [S("D", "自扩散系数", "m²/s"), S("\\tau", "相邻飞行平均时间", "s")]),
            F("f_msd", 4, "\\langle r^2(t)\\rangle=6Dt,\\qquad D_{\\mathrm{fit}}=\\frac16\\frac{d\\langle r^2\\rangle}{dt}", "长时间线性扩散区；本模拟含平均自由程尺度的弹道起始阶段很短", [S("\\langle r^2\\rangle", "系综均方位移", "m²")])],
           [RF("rf_msd", "三维均方位移随时间：随机飞行样本拟合与 $6Dt$ 理论直线", "software_recompute", "软件复算：phys-core 0.1.0，800 粒子×800 步，D_fit 与理论相对差 4.8%"),
            RF("rf_hist", "末态 x 位移归一化直方图与高斯扩散分布对照", "software_recompute", "软件复算：phys-core 0.1.0，固定种子；直方图积分归一"),
            RF("rf_traj", "前 12 个粒子的 x–y 投影随机飞行轨迹(起点为原点)", "software_recompute", "软件复算：phys-core 0.1.0，轨迹只作可视化抽样，不参与 D 拟合")],
           [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}], ST),
    verify={"analytic": "einstein-msd", "tolerance": 0.08, "checks": ["msd-fit", "scaling", "histogram-normalization"]},
)

SPECS["hard-sphere-md"] = dict(
    model_id="hard-sphere-md", title="硬球分子动力学模拟理想气体", engine="particle-mc",
    kp=["二维硬球模型", "弹性碰撞与动量能量守恒", "维里壁面压强", "麦克斯韦速率分布"],
    params=[P("temperature_k", "设定温度 $T$", "K", 100, 1000, 300, 25),
            P("packing_fraction", "面积填充率 $\\phi$", "1", 0.01, 0.2, 0.04, 0.01),
            P("particles", "粒子数 $N$", "个", 9, 64, 36, 1),
            P("collisions", "碰撞事件数", "次", 100, 5000, 1200, 100)],
    presets=[Pr("dilute", "稀薄二维气体", {"packing_fraction": 0.04, "particles": 36, "collisions": 1200}, "压强接近理想值"),
             Pr("moderate", "中等密度", {"packing_fraction": 0.10}, "有限尺度关联使压强高于理想气体"),
             Pr("dense", "高填充率", {"packing_fraction": 0.20, "collisions": 2000}, "分子排斥关联更强"),
             Pr("hot", "高温 600 K", {"temperature_k": 600}, "速率增大，碰撞更频繁但状态方程不变"),
             Pr("small", "少粒子 16 个", {"particles": 16, "collisions": 800}, "统计涨落更大")],
    views=["molecules", "speed"],
    link=L(["molecules", "speed"], {"temperature_k": ["f_ideal", "f_maxwell", "f_wall"], "particles": ["f_ideal", "f_wall"], "packing_fraction": ["f_wall"], "collisions": ["f_wall"]}, ["temp_measured_k", "pressure_ratio", "mean_speed_mc_m_s"]),
    info=I("在二维硬壁方盒中放入 $N$ 个等质量硬圆盘，以事件驱动方式推进：每次找最早的壁面或两体弹性碰撞，更新位置与速度，利用壁面冲量求压强，并统计全部采样时刻的速率分布。圆盘直径由面积填充率决定，初始速度整体缩放至设定温度。",
           "把面积填充率从 0.04 增到 0.20，归一化压强 $p/p_{\\mathrm{ideal}}$ 增大还是减小？速率分布的峰值、平均速率与理论值不一致时，应优先怀疑初始化温度还是硬球关联？",
           "本模型是二维硬圆盘而非三维硬球；$pL^2/(Nk_BT)=1$ 仅在稀薄极限成立，有限密度下碰撞维里贡献使比值大于 1。事件驱动碰撞总动能守恒至舍入误差，但壁面动量交换改变总动量，不能用总动量守恒检验。",
           [F("f_ideal", 1, "p_{\\mathrm{ideal}}L^2=Nk_BT,\\qquad T=\\frac{2}{2Nk_B}\\sum_i\\frac12m v_i^2", "二维理想气体状态方程；本内核先按设定 T 缩放初速", [S("N", "粒子数", "1"), S("T", "热力学温度", "K"), S("L", "正方盒边长", "m")]),
            F("f_maxwell", 2, "f(v)=\\frac{m}{k_BT}v\\exp\\left(-\\frac{mv^2}{2k_BT}\\right)", "二维平衡麦克斯韦速率分布；$v\\ge0$", [S("m", "单粒子质量", "kg"), S("v", "速率", "m/s")]),
            F("f_wall", 3, "p_{\\mathrm{wall}}=\\frac{\\sum J_{\\mathrm{wall}}}{4L\\Delta t}", "由全部壁面法向冲量累计求得二维压强；与理想值比较", [S("J_{\\mathrm{wall}}", "壁面冲量", "N·s"), S("\\Delta t", "累计时间", "s")])],
           [RF("rf_snapshot", "默认稀薄体系末帧的二维硬圆盘快照(归一化坐标)", "software_recompute", "软件复算：phys-core 0.1.0，事件驱动，N=36，φ=0.04，1200 次碰撞"),
            RF("rf_speed", "采样速率分布与二维麦克斯韦分布理论对照", "software_recompute", "软件复算：phys-core 0.1.0，全部采样时刻合并统计"),
            RF("rf_pressure_scan", "压强比随面积填充率从 0.02 到 0.20 的变化", "sweep_or_validation", "软件复算与参数扫描：phys-core 0.1.0，N=36；φ=0.04 时约 1.13")],
           [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}], ST),
    verify={"analytic": "ideal-gas-and-maxwell-2d", "tolerance": 0.02, "checks": ["energy-conservation", "maxwell-speed", "packing-response"]},
)

SPECS["otto-cycle-integration"] = dict(
    model_id="otto-cycle-integration", title="奥托循环 p-V 图的数值积分", engine="ode-event",
    kp=["奥托循环四过程", "绝热关系", "复合辛普森数值积分", "热机效率与熵"],
    params=[P("p1_kpa", "初压 $p_1$", "kPa", 50, 200, 100, 5),
            P("t1_k", "初温 $T_1$", "K", 250, 450, 300, 10),
            P("t3_k", "最高温度 $T_3$", "K", 800, 3000, 1800, 50),
            P("compression_ratio", "压缩比 $r$", "1", 4, 16, 10, 0.5),
            P("gamma", "比热比 $\\gamma$", "1", 1.2, 1.67, 1.4, 0.02),
            P("samples", "每过程积分节点数", "个", 100, 2000, 600, 100)],
    presets=[Pr("default", "空气标准奥托循环", {"p1_kpa": 100, "t1_k": 300, "t3_k": 1800, "compression_ratio": 10, "gamma": 1.4, "samples": 600}, "η≈60.19%，W≈13.09 kJ/mol"),
             Pr("low-r", "低压缩比 r=6", {"compression_ratio": 6}, "效率降低"),
             Pr("high-r", "高压缩比 r=16", {"compression_ratio": 16}, "理想效率升高"),
             Pr("hot", "更高最高温度 2400 K", {"t3_k": 2400}, "净功增大，效率不变"),
             Pr("gamma", "较高比热比 γ=1.6", {"gamma": 1.6, "compression_ratio": 8}, "效率显著提高")],
    views=["pv", "ts", "budget"],
    link=L(["pv", "ts", "budget"], {"t1_k": ["f_states"], "t3_k": ["f_states", "f_heat"], "compression_ratio": ["f_states", "f_eff"], "gamma": ["f_states", "f_eff", "f_heat"], "samples": ["f_work"]}, ["net_work_numeric", "efficiency_numeric", "q_in", "q_out"]),
    info=I("理想气体奥托循环：1→2 等熵压缩、2→3 等容吸热、3→4 等熵膨胀、4→1 等容放热。四个过程分别用复合辛普森公式计算 $\\int p\\,dV$，与解析净功和效率对照，同时画出 p–V 与 T–S 图并核验循环熵变为零。",
           "压缩比从 6 增到 10，理论效率提高多少？每过程节点数从 100 增到 800，数值净功误差按什么阶下降？最高温度 $T_3$ 增大时效率为什么不变？",
           "奥托效率的 $1-r^{1-\\gamma}$ 只对定比热、完全可逆的闭合理想循环成立；$T_3$ 决定净功大小与吸热量，却不出现在效率公式中。等容过程 $W=0$ 但有热量和熵变，不能用“熵变为零”误判所有过程。数值积分必须保证 $T_3>T_2$，否则没有正吸热。",
           [F("f_states", 1, "T_2=T_1r^{\\gamma-1},\\qquad T_4=T_3r^{1-\\gamma}", "理想气体、定比热、1→2 与 3→4 可逆绝热；$r=V_1/V_2$", [S("T_1", "初温", "K"), S("T_3", "最高温度", "K"), S("r", "压缩比", "1"), S("\\gamma", "比热比", "1")]),
            F("f_eff", 2, "\\eta=1-r^{1-\\gamma}=\\frac{W_{\\mathrm{net}}}{Q_{\\mathrm{in}}}", "理想定比热可逆奥托循环", [S("\\eta", "热效率", "1")]),
            F("f_heat", 3, "Q_{\\mathrm{in}}=\\nu C_V(T_3-T_2),\\quad Q_{\\mathrm{out}}=\\nu C_V(T_4-T_1),\\quad C_V=\\frac{R}{\\gamma-1}", "2→3 等容吸热、4→1 等容放热，取 1 mol", [S("Q_{\\mathrm{in}}", "吸热量", "J"), S("C_V", "定容摩尔热容", "J/(mol·K)")]),
            F("f_work", 4, "W_{\\mathrm{net}}=\\oint p\\,dV\\approx\\sum_{\\mathrm{stroke}}\\frac{1}{3n}\\left(f_0+f_n+4\\sum_{j\\ \\mathrm{odd}}f_j+2\\sum_{j\\ \\mathrm{even}}f_j\\right)", "每过程 n 个等距参数节点(n 为偶数)，f_j=p_j\\,dV/ds_j；等容过程贡献 0", [S("W_{\\mathrm{net}}", "循环净功", "J/mol")])],
           [RF("rf_pv", "奥托循环 p–V 图：四过程闭合曲线与四个状态点", "software_recompute", "软件复算：phys-core 0.1.0，r=10，T3=1800 K，每过程 600 节点"),
            RF("rf_ts", "奥托循环 T–S 图：两条等熵竖直线与两条等容吸放热线", "software_recompute", "软件复算：phys-core 0.1.0，C_V=20.786 J/(mol·K)，循环熵变之和 0"),
            RF("rf_efficiency", "理论效率与辛普森数值效率随压缩比的变化", "sweep_or_validation", "软件复算与参数扫描：phys-core 0.1.0，r∈[4,16]")],
           [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}], ST),
    verify={"analytic": "constant-specific-heat-otto", "tolerance": 0.01, "expected_order": 4, "checks": ["analytic", "simpson-convergence", "entropy-closure"]},
)

SPECS["dsmc-rarefied-flow"] = dict(
    model_id="dsmc-rarefied-flow", title="稀薄气体绕流的直接模拟蒙特卡洛", engine="particle-mc",
    kp=["克努森数与稀薄气体", "直接模拟蒙特卡洛", "随机弹性碰撞", "漫反射壁面"],
    params=[P("kn", "克努森数 $\\mathrm{Kn}$", "1", 0.05, 5, 0.3, 0.05),
            P("mach", "来流马赫数 $M$", "1", 0.1, 2.0, 0.6, 0.1),
            P("particles", "模拟粒子数 $N$", "个", 200, 1200, 600, 100),
            P("temp_inf_k", "来流静温 $T_\\infty$", "K", 100, 1000, 300, 50),
            P("steps", "时间步数", "步", 80, 300, 160, 10)],
    presets=[Pr("transitional", "过渡区 Kn=0.3", {"kn": 0.3, "mach": 0.6}, "默认算例，碰撞与壁面效应并存"),
             Pr("dense", "较密 Kn=0.1", {"kn": 0.1}, "碰撞频率高，绕流减速更明显"),
             Pr("free", "近自由分子流 Kn=2", {"kn": 2.0}, "碰撞稀少，分子近似直线绕行"),
             Pr("fast", "较高马赫数 M=1.2", {"mach": 1.2}, "来流惯性增强，尾流拉长"),
             Pr("hot", "较高温度 600 K", {"temp_inf_k": 600}, "分子热运动与声速增大")],
    views=["flow", "speed"],
    link=L(["flow", "speed"], {"kn": ["f_flux"], "mach": ["f_mach"], "particles": ["f_collision"], "temp_inf_k": ["f_mach", "f_flux"], "steps": ["f_collision"]}, ["collisions", "mean_vx_m_s", "temp_measured_k", "kn"]),
    info=I("在二维方腔内用直接模拟蒙特卡洛方法演示稀薄气体绕圆柱障碍：粒子按自由飞行、上下镜面边界、左侧来流与右侧出流更新，在障碍表面按漫反射重新发射；随机配对碰撞保持动量与能量。改变 $\\mathrm{Kn}$、$M$ 与粒子数，观察碰撞次数、平均流向速度与温度变化。",
           "Kn 从 0.1 增到 2 时，同样时间内的碰撞次数怎样变？来流平均流向速度为何在更稠密气体中下降？二维显示中的粒子数不是真实分子总数，它只是统计样本。",
           "本内核是二维教学级 DSMC，碰撞抽样采用全局 BGK 型随机配对而非 Bird 的网格 NTC，障碍为漫反射等温壁，不能用于工程气动热定量预测。Kn 越小越接近连续介质，Kn 越大越接近自由分子流；增加模拟粒子数降低统计噪声但不改变物理 Kn。",
           [F("f_mach", 1, "M=\\frac{u_\\infty}{\\sqrt{\\gamma k_BT_\\infty/m}},\\qquad c_s=\\sqrt{\\frac{\\gamma k_BT_\\infty}{m}}", "二维单原子气体，取 $\\gamma=5/3$，$m=6.63\\times10^{-26}\\,\\mathrm{kg}$；$u_\\infty=M c_s$", [S("M", "来流马赫数", "1"), S("T_\\infty", "来流静温", "K"), S("u_\\infty", "来流速度", "m/s")]),
            F("f_flux", 2, "\\nu=\\frac{\\bar v}{\\lambda},\\qquad \\lambda=\\kappa D,\\qquad \\bar v=\\sqrt{\\frac{8k_BT}{\\pi m}}", "κ 为参数 Kn，D=0.2 m 为圆柱直径；ν 为单个粒子的平均碰撞率", [S("\\kappa", "克努森数 Kn", "1"), S("\\nu", "平均碰撞率", "1/s"), S("\\lambda", "平均自由程", "m")]),
            F("f_collision", 3, "N_{\\mathrm{pair}}\\simeq\\frac12N\\nu\\Delta t", "每时间步随机配对的平均碰撞对数，取整后不超过 N/2", [S("N", "模拟粒子数", "1"), S("\\Delta t", "时间步长", "s")])],
           [RF("rf_flow", "来流绕圆柱末帧的粒子位置与速率：较密气体的尾流与减速", "software_recompute", "软件复算：phys-core 0.1.0，二维 DSMC，Kn=0.3，M=0.6，600 粒子"),
            RF("rf_speed", "模拟粒子速率分布直方图(后 2/3 时段采样合并)", "software_recompute", "软件复算：phys-core 0.1.0，40 个等宽分箱，归一化概率密度"),
            RF("rf_temperature", "全局热运动温度随模拟时间的采样：接近来流静温 300 K", "software_recompute", "软件复算：phys-core 0.1.0，采样温度约 283 K，相对偏差约 5.6%")],
           [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}], ST),
    verify={"analytic": "mach-sound-speed-and-collision-scaling", "tolerance": 0.1, "checks": ["collision-conservation", "kn-response", "determinism"]},
)

SPECS["carnot-refrigerator"] = dict(
    model_id="carnot-refrigerator", title="卡诺循环、制冷机与热力学第二定律", engine="ode-event",
    kp=["卡诺循环", "热机效率", "制冷系数与热泵", "熵增与不可逆性"],
    params=[P("t_hot_k", "高温热源 $T_h$", "K", 400, 1200, 600, 50),
            P("t_cold_k", "低温热源 $T_c$", "K", 180, 1000, 300, 10),
            P("volume_ratio", "等温膨胀比 $r=V_2/V_1$", "1", 1.2, 8, 2.0, 0.2),
            P("gamma", "比热比 $\\gamma$", "1", 1.2, 1.6, 1.4, 0.02),
            P("loss_fraction", "不可逆损失比例 $\\lambda_s$", "1", 0, 0.8, 0.0, 0.05),
            P("samples", "每过程积分节点数", "个", 100, 2000, 600, 100)],
    presets=[Pr("default", "600 K / 300 K 可逆卡诺", {"t_hot_k": 600, "t_cold_k": 300, "volume_ratio": 2, "gamma": 1.4, "loss_fraction": 0, "samples": 600}, "η=50%，COP_c=1，COP_h=2"),
             Pr("hot", "高温热源 900 K", {"t_hot_k": 900, "t_cold_k": 300}, "效率提高到 66.7%"),
             Pr("deep", "深冷热汇 $T_c=250$ K", {"t_hot_k": 600, "t_cold_k": 250}, "制冷系数与热泵收益提高"),
             Pr("irrev", "30% 不可逆损失", {"loss_fraction": 0.3}, "效率降为 35%，熵产生大于零"),
             Pr("fridge", "制冷工况观察", {"t_hot_k": 500, "t_cold_k": 300, "loss_fraction": 0.1}, "COP_c≈1.35，注意泵功方向")],
    views=["pv", "ts"],
    link=L(["pv", "ts"], {"t_hot_k": ["f_eff", "f_cop", "f_q"], "t_cold_k": ["f_eff", "f_cop", "f_q"], "volume_ratio": ["f_q"], "loss_fraction": ["f_loss"]}, ["efficiency", "efficiency_carnot", "cop_cooling", "cop_heating", "entropy_generation_j_k"]),
    info=I("一摩尔理想气体在高温 $T_h$ 与低温 $T_c$ 之间经历两条等温线与两条绝热线组成的卡诺循环。计算等温膨胀比 $r$ 对应的吸热、放热、净功、卡诺效率与可逆/实际制冷系数；引入不可逆损失比例后，热机少做功并向冷源多放热，而制冷机移走同样 $Q_c$ 需多输入功，两条支路分别满足 $S_{\\mathrm{gen}}>0$，检验第二定律。",
           "保持 $T_h=600$ K，把 $T_c$ 从 300 K 降到 250 K，卡诺效率与制冷系数各怎样变？损失比例为 0.3 时，制冷系数与热泵系数为何同时下降、熵产生在哪里？",
           "卡诺效率 $1-T_c/T_h$ 只依赖两热源温度，与工质和 $r$ 无关；$r$ 改变一次循环的吸、放热量和净功大小。制冷系数和热泵系数不是效率，不能大于 1 就判断违反能量守恒。不可逆损失要分支处理：热机 $W_{\\mathrm{out}}<W_{\\mathrm{rev}}$ 并向冷源多放热；制冷机移走同样 $Q_c$ 需 $W_{\\mathrm{in}}>W_{\\mathrm{rev}}$，此时 $\\mathrm{COP}_h=1+\\mathrm{COP}_c$ 而不是把可逆热泵系数简单乘 $1-\\lambda_s$。两支路均有 $S_{\\mathrm{gen}}>0$；可逆时工质和宇宙总熵变均为 0。",
           [F("f_eff", 1, "\\eta_{\\mathrm{C}}=1-\\frac{T_c}{T_h},\\qquad \\eta=\\frac{W}{Q_h}=(1-\\lambda_s)\\eta_{\\mathrm{C}}", "可逆卡诺热机；λ_s 为相对可逆功的不可逆损失比例", [S("T_h", "高温热源温度", "K"), S("T_c", "低温热源温度", "K"), S("\\eta", "实际热效率", "1")]),
            F("f_cop", 2, "\\mathrm{COP}_{c,\\mathrm{rev}}=\\frac{T_c}{T_h-T_c},\\qquad \\mathrm{COP}_{h,\\mathrm{rev}}=\\frac{T_h}{T_h-T_c}", "可逆卡诺制冷机与热泵；制冷支路 $\\mathrm{COP}_c=\\mathrm{COP}_{c,\\mathrm{rev}}(1-\\lambda_s)$，$\\mathrm{COP}_h=1+\\mathrm{COP}_c$", [S("\\mathrm{COP}_c", "制冷系数", "1"), S("\\mathrm{COP}_h", "热泵系数", "1")]),
            F("f_q", 3, "Q_h=RT_h\\ln r,\\qquad Q_c=RT_c\\ln r,\\qquad W_{\\mathrm{rev}}=R(T_h-T_c)\\ln r", "1 mol 理想气体，等温膨胀比 $r=V_2/V_1=V_3/V_4$；两条绝热线可逆", [S("r", "等温膨胀比", "1"), S("Q_h", "每循环吸热", "J"), S("Q_c", "每循环放热", "J")]),
            F("f_loss", 4, "W_{\\mathrm{out}}=W_{\\mathrm{rev}}(1-\\lambda_s),\\qquad W_{\\mathrm{in}}=\\frac{W_{\\mathrm{rev}}}{1-\\lambda_s},\\qquad \\mathrm{COP}_c=\\frac{Q_c}{W_{\\mathrm{in}}},\\qquad \\mathrm{COP}_h=1+\\mathrm{COP}_c", "热机支路向冷源多放热；制冷支路移走同样 $Q_c$ 而多输入功。两支路分别检查 $S_{\\mathrm{gen}}\\ge0$，可逆时取等号", [S("\\lambda_s", "不可逆损失比例", "1"), S("S_{\\mathrm{gen}}", "每循环熵产生", "J/K")])],
           [RF("rf_pv", "卡诺循环 p–V 图：两条等温线、两条绝热线与四个状态点", "software_recompute", "软件复算：phys-core 0.1.0，1 mol，600/300 K，r=2，γ=1.4"),
            RF("rf_ts", "卡诺循环 T–S 图：两条水平等温线与两条竖直径熵线", "software_recompute", "软件复算：phys-core 0.1.0，熵轴 0 到 R ln r，循环闭合"),
            RF("rf_scan", "卡诺效率与制冷系数随低温热源温度 $T_c$ 的变化(可逆与 30% 损失)", "sweep_or_validation", "软件复算与参数扫描：phys-core 0.1.0，$T_h=600$ K")],
           CC, CT),
    verify={"analytic": "carnot-efficiency-cop-and-entropy", "tolerance": 0.01, "expected_order": 4, "checks": ["analytic", "second-law", "quadrature"]},
)

SPECS["equipartition-heat-capacity"] = dict(
    model_id="equipartition-heat-capacity", title="能量均分定理与自由度热容", engine="particle-mc",
    kp=["能量均分定理", "二次自由度", "定容与定压热容", "双原子气体"],
    params=[P("temp_k", "温度 $T$", "K", 100, 2000, 300, 25),
            P("dof", "二次型自由度数 $i$", "个", 3, 10, 5, 1),
            P("molecules", "蒙特卡洛样本数 $N$", "个", 500, 20000, 4000, 500),
            P("moles", "物质的量 $\\nu$", "mol", 0.1, 5, 1.0, 0.1)],
    presets=[Pr("diatomic", "刚性双原子 $i=5$", {"dof": 5, "molecules": 4000, "moles": 1}, "每个二次自由度平均能量 kBT/2"),
             Pr("monatomic", "单原子 $i=3$", {"dof": 3, "molecules": 5000}, "C_V=3R/2，γ=5/3"),
             Pr("nonlinear", "刚性非线性分子 $i=6$", {"dof": 6}, "三个平动+三个转动自由度"),
             Pr("vibration", "含一个振动模 $i=7$", {"dof": 7}, "经典振动模贡献两个二次自由度"),
             Pr("precise", "更多统计样本", {"molecules": 16000, "dof": 5}, "减小蒙特卡洛均值误差")],
    views=["distribution", "convergence", "capacity"],
    link=L(["distribution", "convergence", "capacity"], {"temp_k": ["f_equip", "f_u"], "dof": ["f_u", "f_cv", "f_dist"], "molecules": ["f_dist"], "moles": ["f_u"]}, ["mean_energy_kt_mc", "mean_rel_error", "cv_molar", "gamma"]),
    info=I("经典能量均分定理给每个独立二次自由度平均能量 $\\frac12k_BT$。把分子内部能量视为 $i$ 个独立标准正态平方和，用蒙特卡洛分布验证 $\\langle E/(k_BT)\\rangle=i/2$、方差 $i/2$，并计算 $U$、$C_V$、$C_p$ 与 $\\gamma=C_p/C_V$。",
           "单原子到刚性双原子，$i$ 从 3 变 5 时 $\\gamma$ 和 $C_V$ 怎样变？为什么一个经典振动模计入两个二次自由度而不是一个？$T$ 改变时 $U$ 和 $\\gamma$ 各怎样变？",
           "$i$ 是哈密顿量中的二次项个数，不是“原子个数”：双原子 3 个平动+2 个转动 $i=5$，每个经典振动模再加动能与势能两个二次项。能量均分只在经典高温极限成立，真实双原子气体的振动在常温下常被量子冻结，不能把 $i=5$ 的经典结果当成所有温度下的实验热容。",
           [F("f_equip", 1, "\\left\\langle E_{\\mathrm{dof}}\\right\\rangle=\\frac12k_BT", "经典、平衡、每个独立二次自由度；无量子冻结", [S("T", "热力学温度", "K"), S("k_B", "玻尔兹曼常数", "J/K")]),
            F("f_u", 2, "U=\\nu\\frac{i}{2}RT,\\qquad \\Delta U=\\nu\\frac{i}{2}R\\Delta T", "理想气体，内能只依赖温度；ν 为物质的量", [S("U", "内能", "J"), S("\\nu", "物质的量", "mol"), S("i", "二次型自由度数", "1")]),
            F("f_cv", 3, "C_V=\\frac{i}{2}R,\\qquad C_p=C_V+R,\\qquad \\gamma=\\frac{C_p}{C_V}=1+\\frac{2}{i}", "1 mol 经典理想气体；$C_p-C_V=R$", [S("C_V", "定容摩尔热容", "J/(mol·K)"), S("C_p", "定压摩尔热容", "J/(mol·K)"), S("\\gamma", "比热比", "1")]),
            F("f_dist", 4, "f(x)=\\frac{x^{i/2-1}e^{-x}}{\\Gamma(i/2)},\\qquad x=\\frac{E}{k_BT}", "$i$ 个独立标准正态变量平方和的缩放分布；用蒙特卡洛直方图核验", [S("x", "约化能量", "1"), S("\\Gamma", "伽马函数", "1")])],
           [RF("rf_pdf", "每个分子约化能量的蒙特卡洛直方图与伽马分布理论曲线(i=5)", "software_recompute", "软件复算：phys-core 0.1.0，4000 个样本，固定种子；均值误差约 0.1%"),
            RF("rf_running", "样本均值随蒙特卡洛样本数增加的收敛过程(目标 i/2=2.5)", "software_recompute", "软件复算：phys-core 0.1.0，4000 个样本均值 2.5027"),
            RF("rf_capacity", "二次自由度 i=3–10 的定容、定压摩尔热容与比热比", "sweep_or_validation", "软件复算与解析关系：phys-core 0.1.0；C_V=iR/2，γ=1+2/i")],
           CC, CT),
    verify={"analytic": "equipartition-gaussian-chi-square", "tolerance": 0.04, "checks": ["monte-carlo-mean", "distribution-normalization", "heat-capacity"]},
)

SPECS["mean-free-path-collisions"] = dict(
    model_id="mean-free-path-collisions", title="分子碰撞频率与平均自由程", engine="particle-mc",
    kp=["平均自由程", "平均相对速率", "碰撞频率", "压强与分子直径的标度"],
    params=[P("diameter_nm", "分子有效直径 $d$", "nm", 0.1, 2.0, 0.37, 0.01),
            P("pressure_kpa", "压强 $p$", "kPa", 1, 500, 101.325, 1),
            P("temp_k", "温度 $T$", "K", 100, 1500, 300, 25),
            P("molar_mass_g", "摩尔质量 $M$", "g/mol", 1, 200, 28.97, 0.5),
            P("samples", "相对速率样本数", "对", 500, 50000, 8000, 500)],
    presets=[Pr("air", "干燥空气 300 K 常压", {"diameter_nm": 0.37, "pressure_kpa": 101.325, "temp_k": 300, "molar_mass_g": 28.97}, "λ≈67 nm，碰撞频率约 $7.0\\times10^{9}\\,\\mathrm{s^{-1}}$"),
             Pr("low-p", "低气压 10 kPa", {"pressure_kpa": 10}, "自由程增大约 10 倍"),
             Pr("high-p", "高气压 300 kPa", {"pressure_kpa": 300}, "自由程缩小到约 1/3"),
             Pr("helium", "氦气 He", {"molar_mass_g": 4.0, "diameter_nm": 0.26, "temp_k": 300, "pressure_kpa": 101.325}, "轻分子平均速率更大"),
             Pr("hot", "高温 900 K", {"temp_k": 900}, "热运动更剧烈，碰撞频率升高"),
             Pr("large", "较大分子直径 0.6 nm", {"diameter_nm": 0.6}, "碰撞截面按 d² 增大")],
    views=["distribution", "pressure"],
    link=L(["distribution", "pressure"], {"diameter_nm": ["f_lambda", "f_z"], "pressure_kpa": ["f_lambda"], "temp_k": ["f_lambda", "f_vbar"], "molar_mass_g": ["f_vbar"], "samples": ["f_time"]}, ["vbar_m_s", "gbar_m_s", "collision_frequency_s", "mean_free_path_m"]),
    info=I("由理想气体数密度 $n=p/(k_BT)$、硬球截面 $\\sigma=\\pi d^2$ 与麦克斯韦速率分布给出平均相对速率 $\\bar g=\\sqrt2\\bar v$，计算碰撞频率 $Z=\\sigma\\bar g n$、平均自由程 $\\lambda=\\bar v/Z$。蒙特卡洛直接抽样两分子相对速度向量，用样本均值复核解析值并显示相对速率分布。",
           "压强加倍，碰撞频率和平均自由程各怎样变？直径加倍时 λ 变为原来的几倍？把气体从空气换成氦气，$\\lambda$ 是否主要因为摩尔质量小而变化？",
           "公式中的 $\\bar g$ 是两分子平均相对速率，等于 $\\sqrt2\\bar v$，不是 $\\bar v$ 或方均根速率；单分子碰撞频率 $Z$ 与单位体积总碰撞数 $Z n/2$ 相差 1/2。平均自由程与数密度成反比，与温度成正比；有效直径是一个模型参数，不能由 $p,V,T$ 唯一确定。",
           [F("f_lambda", 1, "\\lambda=\\frac{1}{\\sqrt2\\,\\pi d^2n}=\\frac{k_BT}{\\sqrt2\\,\\pi d^2p}", "稀薄平衡硬球气体；n=p/(k_BT)，平均自由程按平均相对速率定义", [S("\\lambda", "平均自由程", "m"), S("d", "分子有效直径", "m"), S("p", "压强", "Pa"), S("T", "温度", "K")]),
            F("f_z", 2, "Z=\\sqrt2\\,\\pi d^2\\bar v\\,n=\\frac{\\bar v}{\\lambda}", "单个分子的平均碰撞频率", [S("Z", "碰撞频率", "1/s"), S("\\bar v", "平均速率", "m/s")]),
            F("f_vbar", 3, "\\bar g=\\sqrt2\\bar v,\\qquad \\bar v=\\sqrt{\\frac{8RT}{\\pi M}}", "同种分子平衡麦克斯韦分布；$\\bar g$ 为平均相对速率", [S("\\bar g", "平均相对速率", "m/s"), S("M", "摩尔质量", "kg/mol")]),
            F("f_time", 4, "\\tau=\\frac{1}{Z}=\\frac{\\lambda}{\\bar v}", "两次碰撞之间的平均时间；由蒙特卡洛样本与解析值分别给出", [S("\\tau", "平均碰撞时间", "s")])],
           [RF("rf_pdf", "两分子相对速率的蒙特卡洛直方图与麦克斯韦型理论分布", "software_recompute", "软件复算：phys-core 0.1.0，8000 对独立相对速度，固定种子"),
            RF("rf_pressure", "平均自由程随压强 $p$ 的变化：严格 $\\lambda\\propto1/p$", "software_recompute", "软件复算：phys-core 0.1.0，300 K 空气，p=1–200 kPa"),
            RF("rf_diameter", "平均自由程随分子有效直径 $d$ 的变化：严格 $\\lambda\\propto1/d^2$", "software_recompute", "软件复算：phys-core 0.1.0，300 K 常压，d=0.15–1.75 nm")],
           CC, CT),
    verify={"analytic": "hard-sphere-mean-free-path", "tolerance": 0.02, "checks": ["analytic", "ensemble-relative-speed", "scaling"]},
)


def main():
    rows = list(csv.DictReader(TOPICS.open(encoding="utf-8-sig", newline="")))
    by_title = {r["title"]: r for r in rows}
    assert len(SPECS) == 8
    for sid, spec in SPECS.items():
        topic = by_title[spec["title"]]
        assert int(topic["chapter_id"]) == 3
        manifest = {
            "schema_version": "0.1", "id": sid, "model_id": spec["model_id"], "title": spec["title"],
            "chapter_id": 3, "chapter": topic["chapter"], "track": topic["track"],
            "level": "flagship" if topic["level"] == "旗舰" else "standard",
            "knowledge_points": spec["kp"], "engine": spec["engine"],
            "params": spec["params"], "presets": spec["presets"], "views": spec["views"],
            "linkage": spec["link"], "info": spec["info"], "verification": spec["verify"],
            "teaching": {"quiz": True}, "reviewed": True,
        }
        out = OUT / f"{sid}.json"
        out.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("wrote", out.relative_to(BASE))


if __name__ == "__main__":
    main()
