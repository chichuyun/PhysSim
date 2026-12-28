# -*- coding: utf-8 -*-
"""Build the five Chapter-4 M3.1 production manifests."""
from __future__ import annotations

import csv
import json
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
TOPICS = BASE / "项目文档" / "data" / "simulation_topics.csv"
OUT = BASE / "content" / "simulations"
IMPL = ["phys-core 0.1.0", "Tauri 2.13.1", "Svelte 5.45", "Canvas 2D"]
ST = "原文自报 AI 工具(任课教师按原论文核对登记)"


def P(key, label, unit, mn, mx, default, step):
    return {"key": key, "label": label, "unit": unit, "min": mn, "max": mx, "default": default, "step": step}


def Pr(pid, label, params, desc=None):
    d = {"id": pid, "label": label, "params": params}
    if desc: d["description"] = desc
    return d


def S(symbol, meaning, unit=None):
    d = {"symbol": symbol, "meaning": meaning}
    if unit is not None: d["unit"] = unit
    return d


def F(fid, no, latex, condition, symbols):
    return {"id": fid, "no": no, "latex": latex, "condition": condition, "symbols": symbols}


def RF(fid, caption, kind, source):
    return {"id": fid, "caption": caption, "kind": kind, "source": source}


def L(cursor, pf, readouts):
    return {"cursor_views": cursor, "param_formulas": pf, "param_readouts": readouts, "ghost": True}


def I(summary, predict, pitfall, formulas, figs, credits, implementation=IMPL):
    return {"summary": summary, "predict": predict, "pitfall": pitfall, "formulas": formulas,
            "result_figures": figs, "credits": credits,
            "tools": {"student_reported": [ST], "implementation": implementation}}


SPECS = {
"capacitor-field-fd": dict(
    title="平行板与同轴电容器电场的有限差分解", engine="grid-field",
    kp=["二维 Laplace 方程", "平行板边缘效应", "同轴电容器", "电势梯度与单位长度电容"],
    params=[P("voltage_v", "极板电压 $V$", "V", 50, 1000, 300, 25),
            P("plate_separation_mm", "平行板间距 $d$", "mm", 1, 8, 4, 0.5),
            P("plate_width_mm", "平行板宽度 $W$", "mm", 10, 80, 40, 5),
            P("r_inner_mm", "同轴内半径 $R_1$", "mm", 1, 5, 2, 0.5),
            P("r_outer_mm", "同轴外半径 $R_2$", "mm", 3, 15, 8, 0.5),
            P("coax_length_mm", "同轴长度 $L$", "mm", 20, 200, 100, 10)],
    presets=[Pr("default", "基准 4 mm / 40 mm 与同轴 2–8 mm", {"voltage_v": 300, "plate_separation_mm": 4, "plate_width_mm": 40, "r_inner_mm": 2, "r_outer_mm": 8, "coax_length_mm": 100}),
             Pr("wider", "更宽平行板 60 mm", {"plate_width_mm": 60}, "边缘效应占比减小"),
             Pr("narrow", "窄间距 2 mm", {"plate_separation_mm": 2}, "单位长度电容增大"),
             Pr("coax-thin", "细同轴 1.5–5 mm", {"r_inner_mm": 1.5, "r_outer_mm": 5}, "保持 R2>R1+1 mm"),
             Pr("voltage", "高电压 600 V", {"voltage_v": 600}, "场与电势同倍放大，电容不变"),
             Pr("long", "更长同轴 200 mm", {"coax_length_mm": 200}, "数值电荷积分统计更长")],
    views=["plate", "coax", "compare"],
    link=L(["plate", "coax", "compare"],
           {"voltage_v": ["f_energy"], "plate_separation_mm": ["f_plate"], "plate_width_mm": ["f_plate"], "r_inner_mm": ["f_coax"], "r_outer_mm": ["f_coax"]},
           ["plate_cap_pf_per_m", "coax_cap_pf_per_m", "plate_rel_error", "coax_rel_error"]),
    info=I("分别求解平行板电容器的二维 Laplace 方程与同轴电容器的轴对称 Laplace 方程。平行板采用 Gauss–Seidel/SOR 在 121×81 网格上求电势、用全场能量积分得单位长度电容；同轴在 61×41 网格计算径向电场并与对数解析解比较。观察电势云图、径向场和电容偏差。",
           "把平行板间距从 4 mm 压到 2 mm，单位长度电容怎样变？如果平行板加宽到 60 mm，数值与解析电容的偏差会增大还是减小？同轴电压加倍时，电势、场与电容各怎样变？",
           "有限长平行板没有封闭的简单解析电容公式，解析 $\\epsilon_0 W/d$ 只是忽略边缘场的基准；数值电容 $97.2$ 对 $88.5$ pF/m 的 +9.8% 不是误差，而是有限宽板边缘场的贡献。外边界用 Neumann 条件近似开放空间，网格与域截断仍影响板端奇异场。同轴解析解 $2\\pi\\epsilon_0/\\ln(R_2/R_1)$ 是无限长理想同轴，二维有限长顶部/底部取解析边界，比较的只是离散误差。",
           [F("f_laplace", 1, "\\nabla^2\\varphi=0,\\qquad \\frac{\\partial^2\\varphi}{\\partial r^2}+\\frac1r\\frac{\\partial\\varphi}{\\partial r}+\\frac{\\partial^2\\varphi}{\\partial z^2}=0", "无自由电荷区域内；上式为直角坐标，下式为轴对称同轴坐标。导体边界固定电势，外侧绝缘边界为 ψ 的法向导数为 0", [S("\\varphi", "电势", "V")]),
            F("f_plate", 2, "C_{\\mathrm{plate}}'\\simeq\\frac{\\epsilon_0W}{d}", "忽略边缘场的平行板电容近似；本软件另用有限差分能量积分给出包含边缘场的结果", [S("W", "平行板宽度", "m"), S("d", "板间距", "m"), S("C'", "单位长度电容", "F/m")]),
            F("f_coax", 3, "C_{\\mathrm{coax}}'=\\frac{2\\pi\\epsilon_0}{\\ln(R_2/R_1)},\\qquad \\varphi(r)=\\frac{V\\ln(R_2/r)}{\\ln(R_2/R_1)}", "无限长理想同轴电容器，内导体加电压 V，外导体接地", [S("R_1", "内导体半径", "m"), S("R_2", "外导体半径", "m")]),
            F("f_energy", 4, "C'=\\frac{2U}{V^2},\\qquad U=\\frac{\\epsilon_0}{2}\\iint|\\nabla\\varphi|^2\\,dS", "无自由电荷的静电能积分；数值电容由全场电势的差分梯度得到", [S("U", "单位长度静电能", "J/m"), S("V", "极板电压", "V")])],
           [RF("rf_plate", "有限长平行板电容器二维电势云图：板间近均匀、板端弯曲", "software_recompute", "软件复算：phys-core 0.1.0，121×81 网格，SOR 电势解与能量电容"),
            RF("rf_coax", "同轴电容器中截面径向电场：有限差分数值与解析曲线对照", "software_recompute", "软件复算：phys-core 0.1.0，61×41 网格，数值与解析差 0.16%"),
            RF("rf_compare", "平行板与同轴的单位长度电容：数值与解析基准柱状对比", "sweep_or_validation", "软件复算与验证：phys-core 0.1.0，平行板含边缘场，同轴几乎精确")],
           [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}],),
    verify={"analytic": "parallel-plate-fringe-and-coax-log", "tolerance": 0.1, "checks": ["laplace-residual", "coax-analytic", "voltage-linearity", "geometry-response"]},
),
"dipole-field-lines": dict(
    title="电偶极子场线追踪与高斯定理验证", engine="grid-field",
    kp=["点电荷场强叠加", "电场线追踪", "高斯定理与电通量", "偶极子远场"],
    params=[P("charge_nc", "电荷量 $q$", "nC", 0.5, 20, 5, 0.5),
            P("separation_mm", "电荷间距 $a$", "mm", 1, 20, 4, 0.5),
            P("n_lines", "场线数", "条", 8, 48, 24, 2),
            P("line_steps", "单条积分步数上限", "步", 200, 1500, 600, 50),
            P("gauss_samples", "高斯球面积分点数", "个", 500, 8000, 4096, 256)],
    presets=[Pr("default", "默认偶极子 q=5 nC，a=4 mm", {"charge_nc": 5, "separation_mm": 4, "n_lines": 24, "line_steps": 600, "gauss_samples": 4096}),
             Pr("wide", "更远电荷间距 8 mm", {"separation_mm": 8}, "偶极矩增大，场线更长"),
             Pr("more-lines", "更多场线 36 条", {"n_lines": 36}, "采样更密"),
             Pr("precise-gauss", "高斯积分 8000 点", {"gauss_samples": 8000}, "更密球面积分"),
             Pr("hot-charge", "更高电荷 12 nC", {"charge_nc": 12}, "电通量同倍放大，归一化结论不变")],
    views=["lines", "flux"],
    link=L(["lines", "flux"], {"charge_nc": ["f_columb", "f_gauss", "f_dipole"], "separation_mm": ["f_columb", "f_dipole"], "line_steps": ["f_line_ode"]}, ["single_plus_flux_vm", "expected_single_plus_vm", "gauss_samples", "n_lines"]),
    info=I("在二维截面上放等量异号点电荷 $+q$、$-q$，等间距 $a$。由库仑场的矢量叠加追踪从正电荷附近发出的电场线，用四阶 Runge–Kutta 积分；同时用 Gauss–Legendre 球面积分计算以 $+q$ 或原点为中心的球面电通量，与高斯定理给出的 $q_{\\mathrm{enc}}/\\epsilon_0$ 对照。",
           "高斯球半径小于电荷间距且球心位于 $+q$ 时，通量是否随半径改变？若球心在偶极子中点，电通量为什么为零？把积分点数从 2000 增到 8000，数值通量误差怎样变？",
           "偶极子是等量异号点电荷的极限模型；二维平面里的场线图只能代表一个截面，真正电通量是三维球面积分。高斯球包含两个异号电荷时净通量为零，并不表示场或能量为零。有限步长与有限步数会让靠外的场线提前截断，边界和近电荷初始半径都会影响可视化，不应把截断当成物理终止。",
           [F("f_columb", 1, "\\vec E(\\vec r)=k\\sum_i q_i\\frac{\\vec r-\\vec r_i}{|\\vec r-\\vec r_i|^3}", "真空中的点电荷场强叠加；本模型取 $+q$ 在 $(0,a/2)$、$-q$ 在 $(0,-a/2)$", [S("q", "电荷量", "C"), S("a", "两电荷间距", "m")]),
            F("f_line_ode", 2, "\\frac{d\\vec r}{ds}=\\frac{\\vec E(\\vec r)}{|\\vec E(\\vec r)|}", "以弧长为参数的电场线方程；沿电场切线方向推进", [S("s", "弧长参数", "m")]),
            F("f_gauss", 3, "\\Phi_E=\\oint_S\\vec E\\cdot d\\vec S=\\frac{q_{\\rm enc}}{\\epsilon_0}", "高斯定理；仅球内的净电荷决定电通量，球外电荷净贡献为 0", [S("\\Phi_E", "电通量", "V m"), S("q_{\\rm enc}", "球内净电荷", "C")]),
            F("f_dipole", 4, "\\vec p=q\\vec a,\\qquad \\varphi_{\\rm far}\\simeq\\frac{k\\vec p\\cdot\\hat r}{r^2}", "电偶极矩；远场为点偶极近似。本软件同时用精确的两点电荷场追踪", [S("\\vec p", "电偶极矩", "C m")])],
           [RF("rf_lines", "等量异号点电荷的电场线：正电荷发出、部分终止于负电荷", "software_recompute", "软件复算：phys-core 0.1.0，四阶 Runge–Kutta，24 条场线，600 步上限"),
            RF("rf_flux", "高斯球电通量随半径变化：包含单个电荷时恒为 q/ε0，包含两电荷时为零", "software_recompute", "软件复算：phys-core 0.1.0，Gauss–Legendre 球面积分 4096 点，解析对照")],
           [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}],),
    verify={"analytic": "gauss-flux-and-coulomb-superposition", "tolerance": 0.02, "checks": ["flux-monopole", "flux-neutral", "line-trace", "determinism"]},
),
"charged-droplet-deflection": dict(
    title="静电偏转场中带电液滴的轨迹模拟", engine="ode-event",
    kp=["平行板匀强电场", "带电液滴受力与偏转", "电场力与重力竞争", "类平抛运动"],
    params=[P("voltage_v", "偏转电压 $U$", "V", 10, 500, 50, 5),
            P("gap_mm", "板间距 $d$", "mm", 10, 30, 20, 1),
            P("plate_length_mm", "偏转板长度 $L$", "mm", 40, 200, 80, 5),
            P("drift_mm", "出口到屏幕漂移距离 $D$", "mm", 0, 200, 60, 5),
            P("speed_m_s", "入口水平速度 $v_0$", "m/s", 0.5, 5, 2, 0.1),
            P("radius_um", "液滴半径 $r$", "μm", 2, 30, 8, 0.5),
            P("charge_fc", "液滴电荷 $q$", "fC", 1, 50, 10, 1)],
    presets=[Pr("default", "默认 50 V、20 mm 板距", {"voltage_v": 50, "gap_mm": 20, "plate_length_mm": 80, "drift_mm": 60, "speed_m_s": 2, "radius_um": 8, "charge_fc": 10}, "出射偏转 1.48 mm，屏幕 3.70 mm"),
             Pr("higher", "更高电压 60 V", {"voltage_v": 60}, "偏转更大但尚未撞板"),
             Pr("impact", "强电场 300 V", {"voltage_v": 300}, "液滴撞击上极板"),
             Pr("heavy", "较大液滴 12 μm", {"radius_um": 12}, "质量大、重力相对更强"),
             Pr("high-charge", "更高电荷 20 fC", {"charge_fc": 20}, "字段力更强，可能撞板"),
             Pr("slow", "更慢入口 1 m/s", {"voltage_v": 10, "speed_m_s": 1, "plate_length_mm": 100}, "重力使液滴撞击下极板")],
    views=["trajectory", "force"],
    link=L(["trajectory", "force"],
           {"voltage_v": ["f_field", "f_force", "f_exit"], "gap_mm": ["f_field", "f_force", "f_exit"], "plate_length_mm": ["f_exit"], "speed_m_s": ["f_exit"], "charge_fc": ["f_force", "f_exit"], "radius_um": ["f_mass"]},
           ["screen_y_mm", "exit_y_mm", "accel_m_s2", "hits_plate"]),
    info=I("半径 $r$、电荷 $q$ 的液滴以水平速度 $v_0$ 进入间距 $d$、长度 $L$ 的平行板偏转场。板间电场 $E=U/d$ 取竖直向上，液滴受向上电场力与向下重力，内部做类平抛运动；出射后无场区做匀速直线运动到屏幕。若液滴在到达出口前撞上极板则轨迹终止。",
           "保持几何不变，把电压从 10 V 增到 60 V，液滴偏转方向可能怎样改变？求使电场力恰好平衡重力的电压，并解释为什么它可能是几十伏。把液滴半径增至 12 μm 时加速度怎样变？",
           "这里把液滴看成一个带电点粒子，半径只用于求质量 $m=4\\pi\\rho r^3/3$，不模拟内部电荷分布、表面张力或蒸发。匀强场忽略边缘效应且忽略空气阻力与浮力；电压过低时重力使液滴撞下板，电压过高时撞上板。平衡电压 $U_{\\rm eq}=mgd/q$ 不是零；液滴电荷取 fC 量级，不能把宏观带电体参数直接套用。",
           [F("f_field", 1, "E=\\frac{U}{d}", "板间匀强电场近似；本模型取电场向上，电压为正", [S("U", "板间电压", "V"), S("d", "板间距", "m"), S("E", "电场强度", "V/m")]),
            F("f_mass", 2, "m=\\frac{4}{3}\\pi\\rho r^3", "液滴近似为密度 $\\rho=1000$ kg/m³ 的球形水滴；半径变化只通过质量影响动力学", [S("m", "液滴质量", "kg"), S("r", "液滴半径", "m")]),
            F("f_force", 3, "F_y=qE-mg,\\qquad a_y=\\frac{qE-mg}{m}", "坚直向上为正；水平方向无电场力，$v_x=v_0$ 恒定", [S("q", "液滴电荷", "C"), S("g", "重力加速度", "m/s²")]),
            F("f_exit", 4, "y_{\\rm exit}=\\frac{(qU/d-mg)L^2}{2mv_0^2},\\qquad y_{\\rm screen}=y_{\\rm exit}+\\frac{(qU/d-mg)L}{mv_0}\\frac{D}{v_0}", "液滴不撞板的出射偏转与屏幕偏转；若预计 $|y(t)|>d/2$ 且发生在 $x<L$ 内，则按撞板事件终止", [S("L", "偏转板长度", "m"), S("v_0", "入口速度", "m/s"), S("D", "漂移距离", "m")])],
           [RF("rf_trajectory", "默认液滴在偏转板内向上弯曲、出射后匀速漂移到屏幕", "software_recompute", "软件复算：phys-core 0.1.0，默认参数，出射 y=1.48 mm，屏幕 y=3.70 mm"),
            RF("rf_voltage", "屏幕偏转随电压的变化与撞板阈值", "sweep_or_validation", "软件复算与参数扫描：phys-core 0.1.0，16 个电压点；高电压撞击上板"),
            RF("rf_charge", "屏幕偏转随液滴电荷的变化", "sweep_or_validation", "软件复算与参数扫描：phys-core 0.1.0，12 个电荷点；默认 10 fC 标记")],
           [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}],),
    verify={"analytic": "uniform-field-projectile-and-impact-event", "tolerance": 0.01, "checks": ["analytic-deflection", "hit-boundary-event", "force-balance", "determinism"]},
),
"image-charge-conductor": dict(
    title="镜像法与导体边界的静电场模拟", engine="grid-field",
    kp=["接地导体边界", "镜像电荷法", "唯一性定理", "表面感应电荷"],
    params=[P("charge_nc", "点电荷 $q$", "nC", 0.5, 20, 5, 0.5),
            P("height_mm", "电荷高度 $d$", "mm", 1, 30, 10, 0.5),
            P("domain_mm", "平面计算宽度", "mm", 20, 120, 60, 5),
            P("n_lines", "场线数", "条", 8, 48, 24, 2),
            P("line_steps", "单条积分步数上限", "步", 200, 1500, 1000, 50),
            P("surface_points", "表面感应电荷采样数", "个", 101, 501, 161, 10)],
    presets=[Pr("default", "默认 q=5 nC，高度 10 mm", {"charge_nc": 5, "height_mm": 10, "domain_mm": 60, "n_lines": 24, "line_steps": 1000, "surface_points": 161}),
             Pr("close", "更靠近导体 5 mm", {"height_mm": 5, "domain_mm": 60}, "镜像力按 1/d² 增强"),
             Pr("far", "更高 20 mm", {"height_mm": 20, "domain_mm": 100}, "感应强弱与力均减小"),
             Pr("wide", "更宽平面 100 mm", {"domain_mm": 100}, "有限圆盘覆盖更多感应电荷"),
             Pr("dense-lines", "36 条场线", {"n_lines": 36}, "场线更密")],
    views=["lines", "surface", "force"],
    link=L(["lines", "surface", "force"],
           {"charge_nc": ["f_potential", "f_sigma", "f_force"], "height_mm": ["f_potential", "f_sigma", "f_force"], "line_steps": ["f_line_ode"]},
           ["image_force_n", "induced_charge_disk_nc", "boundary_plane_max_abs_v", "height_mm"]),
    info=I("真空中点电荷 $+q$ 位于无限大接地导体平面上方 $d$。由唯一性定理，上半空间的电势与场等效为真实 $+q$ 与平面下方镜像电荷 $-q$ 的叠加。软件由解析场追踪电场线、计算导体表面的感应面电荷密度 $\\sigma(x)$ 与有限圆盘内的感应总电荷，并比较 $1/d^2$ 的镜像吸引力。",
           "导体平面上方的真实正电荷与下方镜像负电荷之间的吸引公式是 $kq^2/(4d^2)$，不是普通两点电荷的 $kq^2/d^2$，为什么？高度增大为 20 mm 时镜像力变为原来的几分之一？把计算域扩大时，数值感应电荷总量怎样接近 $-q$？",
           "镜像电荷并不存在于物理导体下方，它只是满足 $y=0$ 电势为零边界条件的等效构造；导体内部真实场为零。有限计算宽度使圆盘积分只能覆盖部分感应电荷，因此有限域积分小于总感应电荷 $-q$，增大域才收敛。表面电荷密度与场线图采用无限大接地平面解析场，不能与有限圆盘积分混为同一几何。",
           [F("f_potential", 1, "\\varphi(x,y)=\\frac{kq}{\\sqrt{x^2+(y-d)^2}}-\\frac{kq}{\\sqrt{x^2+(y+d)^2}}", "上半空间 $y>0$；$y=0$ 平面上两项大小相等符号相反，故 $\\varphi=0$。下半空间物理场为零，不由此式描述", [S("q", "真实点电荷", "C"), S("d", "电荷到平面高度", "m")]),
            F("f_line_ode", 2, "\\frac{d\\vec r}{ds}=\\frac{\\vec E(\\vec r)}{|\\vec E(\\vec r)|}", "场线即电场切向积分；与镜像场的解析电势梯度一致", [S("s", "弧长参数", "m")]),
            F("f_sigma", 3, "\\sigma(x)=-\\frac{qd}{2\\pi(x^2+d^2)^{3/2}}", "无限大接地平面上的感应面电荷密度；积分 $\\int\\sigma\\,dS=-q$", [S("\\sigma", "感应面电荷密度", "C/m²"), S("x", "平面上到投影点的距离", "m")]),
            F("f_force", 4, "F=\\frac{kq^2}{4d^2}", "镜像力等于真实电荷与下方距离 $2d$ 的镜像电荷之间的库仑力；吸引方向指向导体", [S("F", "镜像吸引力", "N")])],
           [RF("rf_lines", "接地平面上方点电荷的电场线：垂直于平面终止", "software_recompute", "软件复算：phys-core 0.1.0，解析镜像场，RK4，24 条场线，1000 步上限"),
            RF("rf_surface", "接地导体平面的感应面电荷密度分布：中心负峰值，远处 1/r³ 衰减", "software_recompute", "软件复算：phys-core 0.1.0，161 个表面采样点"),
            RF("rf_force", "镜像吸引力随电荷高度的变化：严格按 1/d² 衰减", "sweep_or_validation", "软件复算与参数扫描：phys-core 0.1.0，11 个高度点")],
           [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}],),
    verify={"analytic": "grounded-plane-image-charge", "tolerance": 0.01, "checks": ["zero-plane-potential", "surface-charge", "image-force-scaling", "determinism"]},
),
"mixed-dielectric-mc": dict(
    title="介质与导体混合边界的电场蒙特卡洛模拟", engine="particle-mc",
    kp=["分层介质边界", "随机游走与电势", "导体极板边界", "电容与场强连续条件"],
    params=[P("voltage_v", "上极板电压 $V$", "V", 50, 1000, 400, 25),
            P("eps_lower", "下层相对介电常数 $\\epsilon_1$", "1", 1, 8, 2.3, 0.1),
            P("eps_upper", "上层相对介电常数 $\\epsilon_2$", "1", 1, 8, 4.2, 0.1),
            P("interface_fraction", "界面高度占比 $f$", "1", 0.15, 0.85, 0.5, 0.05),
            P("walkers", "每个探针的随机游走数 $N$", "个", 500, 10000, 2000, 500),
            P("max_steps", "单条游走步数上限", "步", 500, 10000, 4000, 500)],
    presets=[Pr("default", "默认双层介质 2.3 / 4.2", {"voltage_v": 400, "eps_lower": 2.3, "eps_upper": 4.2, "interface_fraction": 0.5, "walkers": 2000, "max_steps": 4000}),
             Pr("swap", "交换两层介质 4.2 / 2.3", {"eps_lower": 4.2, "eps_upper": 2.3}, "界面电势分布改变"),
             Pr("contrast", "高对比上层 ε=8", {"eps_upper": 8}, "电容与位移场响应增强"),
             Pr("lower-eps", "低介电下层 ε=1", {"eps_lower": 1}, "下层场强更大"),
             Pr("precise", "更多游走 6000", {"walkers": 6000}, "降低统计误差"),
             Pr("interface-low", "界面靠下 f=0.3", {"interface_fraction": 0.3}, "观察界面位置对电势分配")],
    views=["profile", "potential", "walk"],
    link=L(["profile", "potential", "walk"],
           {"voltage_v": ["f_lap", "f_interface", "f_cap"], "eps_lower": ["f_lap", "f_interface", "f_cap"], "eps_upper": ["f_lap", "f_interface", "f_cap"], "interface_fraction": ["f_interface", "f_cap"], "walkers": ["f_estimator"]},
           ["interface_phi_mc_v", "interface_phi_analytic_v", "rmse_mc_v", "truncated_walkers"]),
    info=I("矩形截面上下为导电极板(上极板 $V$、下极板接地)，左右绝缘，内部在高度 $d$ 处由相对介电常数 $\\epsilon_1$、$\\epsilon_2$ 的两层介质相接。将边值问题离散为电导网络，随机游走从探针节点出发，按相连边的电导权重转移，到达上下电极被吸收，吸收电位的样本均值给出 Monte Carlo 电势估计；同时以解析分层解和同一离散网络直接求解作对照。",
           "把上层介电常数从 2.3 提高到 8，界面处电势占比怎样变？两层的 $E$ 大小与 $D$ 大小的关系是什么？每个探针 2000 条游走改到 6000 条，标准差与截断游走数怎样变化？",
           "随机游走估计的是离散电导网络的调和测度，它模拟的不是单个带电粒子的真实布朗运动轨迹；吸收电位样本均值才有物理意义。电场强度在介质界面不连续，法向电位移 $D_n$ 连续(无自由面电荷时)，所以 $\\epsilon_1E_1=\\epsilon_2E_2$。上下极板是固定电势的导体，左右才是绝缘反射边界，不能把全部外边界都当作吸收。",
           [F("f_lap", 1, "\\nabla\\cdot(\\epsilon\\nabla\\varphi)=0", "介质内部无自由体电荷；界面两侧电势连续，法向 $D_n=\\epsilon\\partial\\varphi/\\partial n$ 连续", [S("\\varphi", "电势", "V"), S("\\epsilon", "相对介电常数", "1")]),
            F("f_interface", 2, "\\varphi_i=V\\frac{f/\\epsilon_1}{f/\\epsilon_1+(1-f)/\\epsilon_2}", "一维分层模型，界面在 $y=fL$；$f$ 为参数 interface_fraction，$L$ 为极板间距", [S("\\epsilon_1", "下层相对介电常数", "1"), S("\\epsilon_2", "上层相对介电常数", "1"), S("f", "界面高度占比", "1"), S("V", "上极板电压", "V")]),
            F("f_cap", 3, "\\frac{C}{A}=\\frac{\\epsilon_0}{fL/\\epsilon_1+(1-f)L/\\epsilon_2}", "两层介质相当于串联面积电容；本软件默认 $L=20$ mm，$A$ 为单位面积", [S("C/A", "单位面积电容", "F/m²"), S("\\epsilon_0", "真空介电常数", "F/m")]),
            F("f_estimator", 4, "\\hat\\varphi(\\vec r)=\\frac1N\\sum_{k=1}^N V_{\\rm absorb}^{(k)},\\qquad \\mathrm{SE}=\\frac{s}{\\sqrt N}", "吸收边界取上极板电位 $V$ 或下极板 0；截断游走用其当前位置的线性电位作近似回退，该回退有偏不是严格无偏；标准误按样本标准差 $s/\\sqrt N$ 计算而不是二项式近似", [S("N", "每个探针的游走数", "1"), S("\\hat\\varphi", "电势 MC 估计", "V"), S("\\hat p", "到达上极板的比例", "1")])],
           [RF("rf_profile", "探针高度上的电势：Monte Carlo 随机游走、解析分层解与有限差分解", "software_recompute", "软件复算：phys-core 0.1.0，2000 条游走/探针，固定种子；RMSE 约 4.4 V"),
            RF("rf_potential", "混合边界二维电势云图：上下导体、左右绝缘、介质界面", "software_recompute", "软件复算：phys-core 0.1.0，41×41 电导网络；虚线为介质界面"),
            RF("rf_walk", "从介质界面出发的 6 条随机游走样本路径，到达上下电极即被吸收", "software_recompute", "软件复算：phys-core 0.1.0，固定种子；路径只用于可视化")],
           [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}],),
    verify={"analytic": "layered-dielectric-1d", "tolerance": 0.03, "checks": ["interface-priority", "mc-vs-analytic", "fd-network", "seed-reproducibility"]},
),
}


def main():
    with TOPICS.open(encoding="utf-8-sig", newline="") as fh:
        rows = list(csv.DictReader(fh))
    by_title = {r["title"]: r for r in rows}
    for sid, spec in SPECS.items():
        topic = by_title[spec["title"]]
        assert int(topic["chapter_id"]) == 4
        manifest = {
            "schema_version": "0.1", "id": sid, "model_id": sid, "title": spec["title"],
            "chapter_id": 4, "chapter": topic["chapter"], "track": topic["track"],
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
