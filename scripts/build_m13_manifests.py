# -*- coding: utf-8 -*-
"""Build the 15 chapter-1 (M1.3) production manifests.

Titles, chapter, track and level are taken from 项目文档/data/simulation_topics.csv
so that the validator's cross-check with the planning table holds by construction.
"""
from __future__ import annotations

import csv
import json
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
TOPICS = BASE / "项目文档" / "data" / "simulation_topics.csv"
OUT = BASE / "content" / "simulations"
OUT.mkdir(parents=True, exist_ok=True)

IMPL = ["phys-core 0.1.0", "Tauri 2.13.1", "Svelte 5.45", "Canvas 2D"]
COURSE_CREDIT = [{"class": "任课教师", "name": "任课教师", "role": "模型与验证"}]
COURSE_TOOLS = ["任课教师题库题,无学生自报 AI 工具(任课教师自研)"]


def P(key, label, unit, mn, mx, default, step):
    return {"key": key, "label": label, "unit": unit, "min": mn, "max": mx, "default": default, "step": step}


def Pr(pid, label, params, desc=None):
    d = {"id": pid, "label": label, "params": params}
    if desc:
        d["description"] = desc
    return d


def S(symbol, meaning, unit):
    return {"symbol": symbol, "meaning": meaning, "unit": unit}


def F(fid, no, latex, condition, symbols):
    return {"id": fid, "no": no, "latex": latex, "condition": condition, "symbols": symbols}


def RF(fid, caption, kind, source):
    return {"id": fid, "caption": caption, "kind": kind, "source": source}


def C(cls, name, role):
    return {"class": cls, "name": name, "role": role}


def tools(student, impl=IMPL):
    return {"student_reported": [student] if isinstance(student, str) else student, "implementation": impl}


def linkage(cursor, pf, readouts, ghost=True):
    return {"cursor_views": cursor, "param_formulas": pf, "param_readouts": readouts, "ghost": ghost}


def info(summary, predict, pitfall, formulas, figs, credits, tool):
    return {
        "summary": summary, "predict": predict, "pitfall": pitfall,
        "formulas": formulas, "result_figures": figs, "credits": credits, "tools": tool,
    }


SPECS = {}

# 1 flagship projectile
SPECS[0] = dict(
    id="projectile-drag", model_id="projectile-quadratic-drag", level="flagship",
    kp=["牛顿第二定律", "二次阻力", "发射角与射程", "数值积分"],
    params=[P("v0", "初速度 $v_0$", "m/s", 10, 120, 50, 1),
            P("angle_deg", "发射角 $\\theta$", "°", 10, 85, 45, 1),
            P("k", "阻力参数 $k$", "1/m", 0, 0.06, 0.01, 0.001)],
    presets=[Pr("vacuum", "无阻力", {"k": 0}, "退化为抛物线,与解析射程对照"),
             Pr("baseball-paper", "论文棒球基准", {"v0": 50, "angle_deg": 45, "k": 0.006359}, "学生论文参数 $k=0.006359$:复算射程 122.497 m,与论文 122.497 m 一致"),
             Pr("default-drag", "默认阻力", {"k": 0.01}),
             Pr("heavy-drag", "大阻力", {"k": 0.03})],
    views=["trajectory", "height_time", "speed_time", "range_angle"],
    link=linkage(["trajectory", "height_time", "speed_time"],
                 {"v0": ["f_dynamics", "f_range"], "angle_deg": ["f_range", "f_traj"],
                  "k": ["f_dynamics", "f_terminal"]},
                 ["x", "y", "speed", "t"]),
    info=info(
        "从地面以初速度 $v_0$、发射角 $\\theta$ 斜抛出质点:无阻力时为抛物线,射程由 $v_0$、$\\theta$ 决定;加入与速率平方成正比的空气阻力后轨迹前后不对称、射程显著缩短,最佳发射角小于 $45^\\circ$。",
        "阻力参数从 0 增到 $0.02\\ \\mathrm{m^{-1}}$,射程与最大高度各下降多少?最佳发射角向哪个方向移动?",
        "有阻力时射程不能再使用 $R=v_0^2\\sin(2\\theta)/g$;最佳发射角小于 $45^\\circ$(阻力越大越小);轨迹在上升段比下降段更平缓。",
        [F("f_dynamics", 1, r"m\dot{\vec v}=m\vec g-\beta|\vec v|\vec v,\quad k=\beta/m",
           "质点、空气静止、阻力与速率平方成正比、$g$ 为常量", [S("v", "速度", "m/s"), S("beta", "二次阻力系数", "kg/m"), S("k", "beta/m", "1/m")]),
         F("f_traj", 2, r"\vec r(t)=\vec r_0+\vec v_0t+\tfrac12\vec gt",
           "仅 $k=0$ 的无阻力极限", [S("r0", "初始位置", "m"), S("v0", "初速度", "m/s"), S("g", "重力加速度", "m/s^2")]),
         F("f_range", 3, r"R=\frac{v_0^2\sin 2\theta}{g}",
           "仅 $k=0$、落点与抛出点等高", [S("R", "水平射程", "m"), S("theta", "发射角", "rad")]),
         F("f_terminal", 4, r"v_\infty=\sqrt{g/k}",
           "竖直下落达到稳态,$k>0$", [S("v_infty", "终端速度", "m/s"), S("k", "阻力参数", "1/m")])],
        [RF("rf_trajectories", "不同阻力下的轨迹(v0=50 m/s, θ=45°,含论文基准 k=0.006359)", "software_recompute",
            "软件复算:phys-core 0.1.0,RK4 dt=1/240 s;论文基准复算射程 122.497 m,与论文报告 122.497 m 一致"),
         RF("rf_range_angle", "射程随发射角的变化:k=0、0.006359(论文基准)与 0.02", "sweep_or_validation",
            "软件复算与参数扫描:phys-core 0.1.0,扫描 5°–85°"),
         RF("rf_paper_overlay", "论文基准弹道重绘与软件复算叠图及高度残差(v0=50 m/s, θ=45°, k=0.006359)", "overlay_residual",
            "论文结果数据:base_trajectory.csv(西安航空学院学生);软件复算:phys-core 0.1.0;max|Δy|=0.049 mm,射程差 0.004 mm")],
        [C("西安航空学院", "西安航空学院学生", "模型与结果图"), C("西安航空学院", "西安航空学院学生", "参数与验证")],
        tools("原文自报 AI 工具(任课教师按原论文核对登记)")),
    verify={"analytic": "vacuum-parabola", "tolerance": 0.01, "expected_order": 4, "checks": ["analytic", "convergence", "energy-monotone"]},
)

# 2 flywheel
SPECS[1] = dict(
    id="flywheel-rotation", model_id="flywheel-rotation", level="standard",
    kp=["定轴转动", "转动定律", "转动惯量", "转动动能定理"],
    params=[P("inertia", "转动惯量 $J$", "$\\mathrm{kg\\cdot m^2}$", 0.05, 1.0, 0.20, 0.01),
            P("m_drive", "驱动力矩", "$\\mathrm{N\\cdot m}$", 0.5, 10, 3.0, 0.1),
            P("m_fric", "恒定阻力矩", "$\\mathrm{N\\cdot m}$", 0, 3, 0.5, 0.05),
            P("t_drive", "启动时长", "s", 0.5, 6, 2.0, 0.1),
            P("drag_b", "粘滞阻尼", "$\\mathrm{N\\cdot m}$·s", 0, 0.5, 0.05, 0.01)],
    presets=[Pr("default", "默认", {"inertia": 0.2, "m_drive": 3.0, "m_fric": 0.5, "t_drive": 2.0, "drag_b": 0.05}),
             Pr("heavy-friction", "大摩擦", {"m_fric": 1.2}, "制动更快,峰值角速度略低"),
             Pr("long-drive", "长时启动", {"t_drive": 4.0}),
             Pr("light-wheel", "轻飞轮", {"inertia": 0.08}, "惯量小,加速与制动都更快")],
    views=["flywheel", "omega_time", "energy_time"],
    link=linkage(["flywheel", "omega_time", "energy_time"],
                 {"inertia": ["f_rotlaw", "f_energy"], "m_drive": ["f_rotlaw"], "m_fric": ["f_rotlaw", "f_loss"],
                  "t_drive": ["f_rotlaw", "f_loss"], "drag_b": ["f_rotlaw", "f_loss"]},
                 ["omega", "theta", "alpha", "ek"]),
    info=info(
        "飞轮在驱动力矩下从静止启动,启动结束时撤去驱动力矩,飞轮在恒定摩擦与粘滞阻尼作用下制动至停转。观察角速度、角位移、动能与驱动/耗散功的动态变化。",
        "转动惯量加倍,最大角速度如何变化?制动时间变长还是变短?",
        "角加速度并非常量:摩擦项与粘滞项随角速度变化;最大角速度由启动结束时净冲量矩决定,而不是由 $M_{\\mathrm{drive}}/J$ 乘 $t_{\\mathrm{drive}}$ 唯一决定。",
        [F("f_rotlaw", 1, r"J\frac{d\omega}{dt}=M(t)-M_f\tanh\frac{\omega}{\omega_s}-b\omega",
           "刚体定轴转动、阻力矩含恒定摩擦与粘滞项,$\\omega_s=0.02\\ \\mathrm{rad/s}$ 仅用于平滑换向",
           [S("J", "转动惯量", "kg m^2"), S("M", "驱动力矩", "N m"), S("M_f", "恒定阻力矩", "N m"), S("b", "粘滞阻尼", "N m s")]),
         F("f_energy", 2, r"\tfrac12J\omega^2=\int M(t)\omega\,dt-W_f",
           "从静止启动,轴上无其他功率流入", [S("omega", "角速度", "rad/s"), S("W_f", "耗散功", "J")]),
         F("f_loss", 3, r"W_f=\int\left(M_f|\omega|+b\omega^2\right)dt",
           "耗散功由恒定摩擦项与粘滞项组成", [S("W_f", "耗散功", "J"), S("M_f", "恒定阻力矩", "N m"), S("b", "粘滞阻尼", "N m s")])],
        [RF("rf_omega_energy", "角速度与转动动能随时间的变化(启动 2 s 后制动)", "software_recompute",
            "软件复算:phys-core 0.1.0,RK4 dt=1/2000 s"),
         RF("rf_power_balance", "驱动功、动能与耗散功的累计曲线(k=默认)", "software_recompute",
            "软件复算:phys-core 0.1.0,能量闭合差 0.02 J(0.03%)")],
        COURSE_CREDIT, tools(COURSE_TOOLS)),
    verify={"analytic": "constant-torque-kinematics", "tolerance": 0.01, "expected_order": 4, "checks": ["analytic", "conservation", "limit-checks"]},
)

# 3 gravity assist
SPECS[2] = dict(
    id="gravity-assist-flyby", model_id="gravity-assist-flyby", level="standard",
    kp=["万有引力", "圆轨道", "引力弹弓", "参考系与动量"],
    params=[P("v_inf_kms", "双曲余速 $v_\\infty$", "km/s", 3, 15, 8.0, 0.5),
            P("b_au", "瞄准距离 $b$", "AU", -0.45, 0.45, -0.12, 0.01)],
    presets=[Pr("accelerate", "加速飞越$(b<0)$", {"v_inf_kms": 8.0, "b_au": -0.12}, "日心速度 17.03→18.32 km/s"),
             Pr("decelerate", "减速飞越$(b>0)$", {"v_inf_kms": 8.0, "b_au": 0.12}, "日心速度 17.02→15.44 km/s"),
             Pr("close-flyby", "近距大偏折", {"v_inf_kms": 8.0, "b_au": -0.07}),
             Pr("far-flyby", "远距小偏折", {"v_inf_kms": 10.0, "b_au": -0.38})],
    views=["flyby", "dv_b", "deflection_b"],
    link=linkage(["flyby", "dv_b", "deflection_b"],
                 {"v_inf_kms": ["f_patched", "f_energy_gain"], "b_au": ["f_patched", "f_energy_gain"]},
                 ["v_inf_in", "v_inf_out", "delta_v", "deflection"]),
    info=info(
        "探测器从木星轨道附近经过:日心惯性系中受太阳与木星引力作用,行星沿圆轨道运动。飞掠后探测器相对木星的速度大小近似不变,但方向偏转,从而在日心系中获得或失去能量。",
        "瞄准距离反号时,探测器被加速还是减速?减小 $|b|$ 会怎样改变偏转角与速度增量?",
        "引力弹弓不改变行星相对速率(只改变方向);探测器能量来自行星公转动能;偏转角随 |b| 减小而增大,但速度增量在极小 |b| 时趋于饱和并下降。",
        [F("f_patched", 1, r"\delta=2\arctan\frac{\mu_p}{b\,v_\infty^2}",
           "拼接圆锥近似:行星引力作用范围远小于轨道半径、双曲轨道偏转",
           [S("delta", "相对速度偏转角", "rad"), S("mu_p", "行星引力参数", "AU^3/yr^2"), S("b", "瞄准距离", "AU"), S("v_infty", "双曲余速", "km/s")]),
         F("f_energy_gain", 2, r"\Delta E=V_p\cdot(\vec v_{\infty,\mathrm{out}}-\vec v_{\infty,\mathrm{in}})",
           "行星速度 $V_p$ 近似常量、飞掠时间短;日心能量变化等于行星对探测器的功",
           [S("V_p", "行星公转速度", "km/s"), S("v_infty", "相对速度", "km/s")]),
         F("f_force", 3, r"\ddot{\vec r}=-\frac{\mu_\odot\vec r}{r^3}-\frac{\mu_p(\vec r-\vec r_p)}{|\vec r-\vec r_p|^3}",
           "限制性三体、行星为解析圆轨道、忽略其它天体",
           [S("r", "探测器日心位置", "AU"), S("r_p", "行星位置", "AU"), S("mu_sun", "太阳引力参数", "AU^3/yr^2")])],
        [RF("rf_flyby", "日心系飞掠轨迹:加速(b=-0.12 AU)、减速(b=+0.12 AU)与远距(b=-0.40 AU)", "software_recompute",
            "软件复算:phys-core 0.1.0,RK4 dt=1/8000 yr,行星解析圆轨道"),
         RF("rf_dv_sweep", "日心速度增量随带符号瞄准距离 $b$ 的变化(v∞=5/8/12 km/s)", "sweep_or_validation",
            "软件复算与参数扫描:phys-core 0.1.0,拼接圆锥作对照")],
        [C("西安航空学院", "西安航空学院学生", "模型与结果图"), C("西安航空学院", "西安航空学院学生", "参数与验证")],
        tools("原文自报 AI 工具(任课教师按原论文核对登记)")),
    verify={"analytic": "patched-conic-deflection", "tolerance": 0.05, "checks": ["analytic", "conservation", "reference-frame"]},
)

# 4 bounce
SPECS[3] = dict(
    id="bouncing-ball-events", model_id="bouncing-ball-events", level="standard",
    kp=["抛体运动", "动量定理", "恢复系数", "事件检测"],
    params=[P("h0", "初始高度 $h_0$", "m", 0.05, 2.0, 1.0, 0.05),
            P("vx0", "水平初速度", "m/s", 0, 15, 4.0, 0.5),
            P("restitution", "恢复系数 $e$", "1", 0.4, 0.98, 0.85, 0.01),
            P("k", "阻力参数 $k$", "1/m", 0, 0.3, 0.05, 0.01),
            P("tangential_loss", "切向损失 $\\mu_t$", "1", 0, 0.3, 0.02, 0.01)],
    presets=[Pr("default", "默认", {"h0": 1.0, "vx0": 4.0, "restitution": 0.85, "k": 0.05, "tangential_loss": 0.02}),
             Pr("elastic", "弹性极限", {"restitution": 0.98, "k": 0, "tangential_loss": 0}, "接近无耗散,对照解析反弹"),
             Pr("table-tennis", "论文基准(低起点)", {"h0": 0.3, "vx0": 4.0, "restitution": 0.75, "k": 0.05}),
             Pr("soft-return", "低恢复", {"restitution": 0.6}, "很快停止弹跳")],
    views=["trajectory", "height_time", "bounce_heights"],
    link=linkage(["trajectory", "height_time"],
                 {"h0": ["f_drag", "f_bounce_time"], "vx0": ["f_drag"], "restitution": ["f_height_n", "f_bounce_time"],
                  "k": ["f_drag"], "tangential_loss": ["f_impact"]},
                 ["bounces", "x", "y", "speed"]),
    info=info(
        "乒乓球从高度 h0 水平抛出,在重力与二次空气阻力作用下飞行,每次与桌面碰撞按恢复系数 $e$ 反弹。内核用二分法精确定位每次碰撞时刻,观察反弹高度与水平射程如何衰减。",
        "恢复系数 0.85 与 0.70 时,第 3 次弹起高度之比是否等于 $(0.85/0.70)^6$?有阻力时偏差向哪边?",
        "有阻力时反弹高度不严格按 $h_n=e^{2n}h_0$ 衰减;按固定步长检测 $y<0$ 再翻速度会引入能量误差,必须用事件定位。",
        [F("f_drag", 1, r"\dot{\vec v}=\vec g-k|\vec v|\vec v",
           "质点、空气阻力与速率平方成正比", [S("k", "阻力参数", "1/m"), S("v", "速度", "m/s")]),
         F("f_height_n", 2, r"h_n=e^{2n}h_0",
           "仅 $k=0$、桌面固定、每次碰撞只做正碰、无水平损失", [S("h_n", "第 n 次弹起最高点", "m"), S("e", "恢复系数", "1"), S("h0", "初始高度", "m")]),
         F("f_bounce_time", 3, r"\Delta t_n=2e^n\sqrt{2h_0/g}",
           "仅 $k=0$ 的无阻力情形;第 $n$ 次落地到第 $n+1$ 次落地", [S("Delta t_n", "第 n 次飞行时间", "s"), S("e", "恢复系数", "1")]),
         F("f_impact", 4, r"v_y^+=-e\,v_y^-,\qquad v_x^+=(1-\mu_t)v_x^-",
           "碰撞瞬间法向冲量由恢复系数给出,切向按模型损失", [S("e", "恢复系数", "1"), S("mu_t", "切向损失", "1")])],
        [RF("rf_trajectory", "三种参数下的弹跳轨迹(默认、弹性极限、低恢复)", "software_recompute",
            "软件复算:phys-core 0.1.0,RK4 dt=1/1000 s,二分事件定位"),
         RF("rf_bounce_heights", "每次弹起最高点随碰撞序号 n 的衰减(e=0.70/0.85/0.92)", "sweep_or_validation",
            "软件复算与参数扫描:phys-core 0.1.0"),
         RF("rf_paper_overlay", "论文预撞网弹道重绘与软件复算叠图、残差与反弹顶点序列(h0=0.3 m, e=0.75, k=0.13398 1/m)", "overlay_residual",
            "论文结果数据:trajectory_base.csv(西安航空学院学生);软件复算:phys-core 0.1.0;撞网前 max|Δh|=0.123 mm;n≥2 顶点差 3%-10%,原文含球网与库仑摩擦")],
        [C("西安航空学院", "西安航空学院学生", "模型与结果图"), C("西安航空学院", "西安航空学院学生", "参数与验证"), C("西安航空学院", "西安航空学院学生", "结果图核对")],
        tools("原文自报 AI 工具(任课教师按原论文核对登记)")),
    verify={"analytic": "elastic-bounce", "tolerance": 0.01, "checks": ["analytic", "energy-monotone", "event-localisation"]},
)

# 5 double pendulum flagship
def dp_spec(pid, title_idx, level, kp, summary, predict, pitfall, figs, credits, extra_presets=None, default_theta2=-10.0):
    presets = [Pr("chaotic", "混沌初值$(120^\\circ,-10^\\circ)$", {"theta1_deg": 120, "theta2_deg": -10}),
               Pr("regular", "小振幅规则", {"theta1_deg": 4, "theta2_deg": 4}, "$\\lambda<0.35$,规则运动"),
               Pr("swing-150", "大摆角$(150^\\circ,-30^\\circ)$", {"theta1_deg": 150, "theta2_deg": -30}),
               Pr("long-run", "长时演化 20 s", {"t_end": 20.0})]
    if extra_presets:
        presets = presets + extra_presets
    return dict(
        id=pid, model_id="double-pendulum-chaos", level=level, kp=kp,
        params=[P("m1", "上摆质量 $m_1$", "kg", 0.2, 3, 1.0, 0.1), P("m2", "下摆质量 $m_2$", "kg", 0.2, 3, 1.0, 0.1),
                P("l1", "上摆杆长 $l_1$", "m", 0.2, 2.0, 1.0, 0.05), P("l2", "下摆杆长 $l_2$", "m", 0.2, 2.0, 1.0, 0.05),
                P("theta1_deg", "初始角 $\\theta_1$", "°", -170, 170, 120, 1), P("theta2_deg", "初始角 $\\theta_2$", "°", -170, 170, default_theta2, 1),
                P("t_end", "模拟时长", "s", 3, 20, 12, 0.5)],
        presets=presets,
        views=["pendulum", "angles_time", "lyapunov_time", "phase_portrait", "energy_time"] if pid == "double-pendulum-chaos" else ["pendulum", "phase_portrait", "energy_time"],
        link=linkage(["pendulum", "angles_time"] if pid == "double-pendulum-chaos" else ["pendulum", "phase_portrait"],
                     {"theta1_deg": ["f_lagrange", "f_energy"], "theta2_deg": ["f_lagrange"], "m1": ["f_lagrange", "f_energy"],
                      "m2": ["f_lagrange", "f_energy"], "l1": ["f_lagrange"], "l2": ["f_lagrange"], "t_end": ["f_lyap"]},
                     ["lambda", "theta1", "omega1", "energy"]),
        info=info(summary, predict, pitfall,
                  [F("f_lagrange", 1, r"\frac{d}{dt}\frac{\partial L}{\partial\dot\theta_i}-\frac{\partial L}{\partial\theta_i}=0,\quad L=T-V",
                     "理想平面双摆:无摩擦、无阻尼、刚性杆、固定支点",
                     [S("L", "拉格朗日量", "J"), S("theta_i", "两摆角坐标", "rad")]),
                   F("f_energy", 2, r"E=T+V,\quad V=-(m_1+m_2)gl_1\cos\theta_1-m_2gl_2\cos\theta_2",
                     "无耗散;T 见正文模型卡", [S("E", "机械能", "J"), S("T", "动能", "J"), S("V", "势能", "J")]),
                   F("f_lyap", 3, r"\lambda=\lim_{T\to\infty}\frac1T\sum_k\ln\frac{\|\delta\mathbf z_k\|}{\|\delta\mathbf z_{k-1}\|}",
                     "按固定时间间隔重正化扰动,$\\delta z_0=10^{-8}$;短时间估计依赖 $t_{\\mathrm{end}}$", [S("lambda", "最大李雅普诺夫指数", "1/s"), S("delta z", "相空间偏差", "1")])],
                  figs, credits, tools(COURSE_TOOLS)),
        verify={"analytic": "small-angle-normal-modes", "tolerance": 0.01, "expected_order": 4, "checks": ["analytic", "energy-conservation", "lyapunov"]},
    )

SPECS[4] = dp_spec("double-pendulum-chaos", 4, "flagship",
    ["拉格朗日方程", "约束与自由度", "机械能守恒", "混沌与李雅普诺夫指数", "相空间"],
    "等长等质量平面双摆自 $120^\\circ$、$-10^\\circ$ 静止释放:系统无耗散,机械能精确守恒,但轨道对初值极端敏感。内核同时积分两条相差 $10^{-8}\\ \\mathrm{rad}$ 的轨道并周期重正化,给出 $\\lambda\\approx 1.06\\ \\mathrm{s^{-1}}$ 的混沌判据;切换到“相图/守恒”模式可查看相平面轨迹与能量漂移。",
    "把初始角差从 $10^{-8}\\ \\mathrm{rad}$ 改成 $10^{-3}\\ \\mathrm{rad}$,两条轨道在第几秒变得完全不同?小振幅 $4^\\circ$ 时 $\\lambda$ 是多少?混沌轨道的机械能是否仍守恒?",
    "双摆是不可积系统,长期轨道不能逐点复现;混沌不是随机;$\\lambda$ 是统计量,短时间估计依赖时长与重正化间隔,小振幅为规则运动($\\lambda$ 显著更小);混沌轨道在相空间不闭合但能量仍守恒。",
    [RF("rf_sensitivity", "两条初值相差 0.001° 的 θ1(t) 演化:约 6 s 后完全分离", "software_recompute",
        "软件复算:phys-core 0.1.0,RK4 dt=1/2000 s"),
     RF("rf_lambda", "运行李雅普诺夫指数 lambda(t) 的收敛(重正化间隔 0.25 s)", "software_recompute",
        "软件复算:phys-core 0.1.0,默认参数 lambda=1.055 s^-1"),
     RF("rf_phase_portrait", "相平面 (θ1, ω1) 轨迹(θ1=120°, θ2=-10°, 30 s, 颜色为时间)", "software_recompute",
        "软件复算:phys-core 0.1.0,RK4 dt=1/2000 s;能量相对漂移 < 1e-8"),
     RF("rf_paper_overlay", "论文 θ1(t) 重绘与软件复算叠图及偏差增长(对数坐标, θ1=2.0 rad, θ2=2.5 rad)", "overlay_residual",
        "论文结果数据:trajectory.csv(西安航空学院学生);软件复算:phys-core 0.1.0;0-8 s RMS=0.0029 rad, t(|Δθ1|>0.1 rad)=12.26 s")],
    [C("西安航空学院", "西安航空学院学生", "模型与结果图"), C("西安航空学院", "西安航空学院学生", "结果图与守恒验证"), C("西安航空学院", "西安航空学院学生", "参数与验证")],
    extra_presets=[Pr("equal-120", "两摆同高 $120^\\circ,120^\\circ$", {"theta1_deg": 120, "theta2_deg": 120}, "对称起摆,感受对称破缺")])

# 6 inertial
SPECS[5] = dict(
    id="newton-inertial-frame", model_id="inertial-frames-demo", level="standard",
    kp=["牛顿第一定律", "惯性参考系", "非惯性系与惯性力", "科里奥利效应"],
    params=[P("a_cart", "车厢加速度 $a$", "$\\mathrm{m/s^2}$", 0, 12, 3.0, 0.5),
            P("omega", "转盘角速度 $\\omega$", "rad/s", 0, 6, 1.5, 0.1),
            P("v0", "小球初速度 $v_0$", "m/s", -6, 6, 1.2, 0.1)],
    presets=[Pr("default", "默认", {"a_cart": 3.0, "omega": 1.5, "v0": 1.2}),
             Pr("no-accel", "无加速度", {"a_cart": 0.0}, "摆线竖直,惯性定律的直接体现"),
             Pr("fast-turn", "快转盘", {"omega": 3.0}, "转盘系轨迹卷绕更紧"),
             Pr("strong-cart", "急加速车厢", {"a_cart": 8.0}, "平衡偏角约 $-39^\\circ$")],
    views=["cart_demo", "turntable", "theta_time", "puck_paths"],
    link=linkage(["cart_demo", "theta_time"],
                 {"a_cart": ["f_pseudo", "f_theta_eq"], "omega": ["f_inertial", "f_coriolis"], "v0": ["f_inertial"]},
                 ["theta_eq", "theta", "theta_end", "omega_r"]),
    info=info(
        "两个惯性系演示:加速车厢内悬挂摆向后方偏转至平衡角,切到转盘后,惯性系做匀速直线运动的小球在旋转转盘系中走出一条弯曲轨迹。",
        "$a=3\\ \\mathrm{m/s^2}$ 时摆线偏离竖直方向多少度?转盘系中小球的轨迹弯曲是否说明它受到真实的横向力?",
        "惯性力(平移惯性力、离心力、科里奥利力)只在非惯性系中引入;在惯性系中自由小球严格走直线;车厢平衡角只由 a/g 决定。",
        [F("f_inertial", 1, r"m\ddot{\vec r}=0",
           "惯性参考系、质点不受合外力(牛顿第一定律)", [S("r", "位置矢量", "m")]),
         F("f_pseudo", 2, r"m\vec a'=\vec F_{\mathrm{real}}-m\vec a_{\mathrm{frame}}",
           "平移加速参考系;$a_{\\mathrm{frame}}$ 为参考系相对惯性系的加速度", [S("a'", "参考系内加速度", "m/s^2"), S("a_frame", "参考系加速度", "m/s^2")]),
         F("f_theta_eq", 3, r"\theta_{eq}=-\arctan\frac{a}{g}",
           "恒定加速度车厢、摆线稳态、无其余外力", [S("theta_eq", "平衡偏角", "rad"), S("a", "车厢加速度", "m/s^2")]),
         F("f_coriolis", 4, r"\vec a'=-2\vec\omega\times\vec v'-\vec\omega\times(\vec\omega\times\vec r')",
           "匀速转动参考系(角速度恒定、无平移加速度)", [S("omega", "转盘角速度", "rad/s"), S("v'", "转盘系速度", "m/s")])],
        [RF("rf_cart_pendulum", "加速车厢中摆角向平衡值 -arctan(a/g) 收敛(a=3 $\\mathrm{m/s^2}$)", "software_recompute",
            "软件复算:phys-core 0.1.0,RK4 dt=1/1000 s"),
         RF("rf_turntable", "转盘系小球轨迹与外摆线对照(惯性系为直线)", "software_recompute",
            "软件复算:phys-core 0.1.0,omega=1.5 rad/s,v0=1.2 m/s")],
        COURSE_CREDIT, tools(COURSE_TOOLS)),
    verify={"analytic": "theta-eq-arctan", "tolerance": 0.01, "expected_order": 4, "checks": ["analytic", "frame-transform", "limit-checks"]},
)

# 7 variable force
SPECS[6] = dict(
    id="variable-force-work", model_id="variable-force-work", level="standard",
    kp=["变力做功", "瞬时功率", "动能定理", "功率-时间曲线"],
    params=[P("mass", "质量 $m$", "kg", 0.2, 5, 1.0, 0.1),
            P("f0", "恒力分量 $F_0$", "N", -10, 20, 2.0, 0.5),
            P("k", "刚度 $k$", "N/m", -5, 20, 1.0, 0.1),
            P("v0", "初速度 $v_0$", "m/s", -5, 5, 0.0, 0.1),
            P("t_end", "模拟时长", "s", 0.5, 8, 4.0, 0.5)],
    presets=[Pr("default", "默认", {"mass": 1.0, "f0": 2.0, "k": 1.0, "v0": 0.0, "t_end": 4.0}),
             Pr("spring", "弹簧回复力", {"f0": 0.0, "k": 2.0, "v0": 4.0, "t_end": 3.0}, "$W$ 与 $E_k$ 交替换号,机械能守恒"),
             Pr("constant", "恒力", {"f0": 4.0, "k": 0.0, "v0": 0.0, "t_end": 2.0}, "匀加速直线运动"),
             Pr("opposing", "减速变力", {"f0": -2.0, "k": 2.0, "v0": 3.0, "t_end": 2.0})],
    views=["motion", "power_time", "work_energy"],
    link=linkage(["motion", "power_time", "work_energy"],
                 {"mass": ["f_newton", "f_work"], "f0": ["f_force", "f_power"], "k": ["f_force"],
                  "v0": ["f_work"], "t_end": ["f_work"]},
                 ["x", "v", "power", "work_residual"]),
    info=info(
        "质点在位置相关力 $F(x)=F_0-kx$ 作用下做直线运动:观察力、速度、功率 $P=Fv$、累计功 $W=\\int F\\,\\mathrm{d}x$ 与动能 $E_k$ 的同步变化,验证动能定理 $W=\\Delta E_k$。",
        "功率在何时变号?弹簧模型中 W(t) 与 Ek(t) 互补时总机械能是否守恒?",
        "功与功率都是标量但可为负;$W=Fx$ 只适用于恒力;必须沿轨迹积分 $F\\,\\mathrm{d}x$ 并与末动能减初动能比较,而不是只看末时刻的力。",
        [F("f_force", 1, r"F(x)=F_0-kx", "一维、力只与位置有关(线性弹簧+恒力)", [S("F0", "恒力分量", "N"), S("k", "刚度", "N/m"), S("x", "位置", "m")]),
         F("f_newton", 2, r"m\ddot x=F(x)", "质点、忽略摩擦,初速度 $v_0$", [S("m", "质量", "kg")]),
         F("f_power", 3, r"P=F(x)\,v", "瞬时功率定义", [S("P", "功率", "W"), S("v", "速度", "m/s")]),
         F("f_work", 4, r"W=\int_{x_0}^{x}F(x')\,dx'=\tfrac12mv^2-\tfrac12mv_0^2",
           "质点、只有该变力做功", [S("W", "功", "J"), S("v0", "初速度", "m/s")])],
        [RF("rf_power", "变力 F(t) 与瞬时功率 P(t)=Fv(默认参数)", "software_recompute",
            "软件复算:phys-core 0.1.0,RK4 dt=1/2000 s"),
         RF("rf_work_energy", "累计功 W(t) 与动能 Ek(t) 对照:差值 2.9e-15 J", "software_recompute",
            "软件复算:phys-core 0.1.0;弹簧预设下显示能量交替转化")],
        COURSE_CREDIT, tools(COURSE_TOOLS)),
    verify={"analytic": "constant-force-kinematics", "tolerance": 0.01, "expected_order": 4, "checks": ["analytic", "work-energy", "conservation"]},
)

# 8 particle system
SPECS[7] = dict(
    id="particle-system-theorems", model_id="particle-system-theorems", level="standard",
    kp=["质点系动能定理", "功能原理", "质心运动定理", "柯尼希定理"],
    params=[P("m1", "质量 $m_1$", "kg", 0.2, 10, 2.0, 0.1), P("m2", "质量 $m_2$", "kg", 0.2, 10, 1.0, 0.1),
            P("k", "弹簧刚度 $k$", "N/m", 5, 200, 40, 1), P("l0", "弹簧自然长度 $l_0$", "m", 0.2, 1.5, 0.6, 0.05),
            P("v1_0", "初速度 $v_1$", "m/s", -3, 3, 0.0, 0.1), P("v2_0", "初速度 $v_2$", "m/s", -3, 3, 1.2, 0.1),
            P("f_ext", "外力 $F_{\\mathrm{ext}}$(作用于 $m_2$)", "N", -10, 10, 0.0, 0.5), P("t_end", "模拟时长", "s", 0.5, 6, 3.0, 0.1)],
    presets=[Pr("default", "自由系统", {"f_ext": 0.0}, "动量守恒,总能量守恒,弹簧做内力功"),
             Pr("external", "加外力 $F_{\\mathrm{ext}}=3\\ \\mathrm{N}$", {"f_ext": 3.0}, "质心匀加速;$W_{\\mathrm{ext}}$ 等于机械能增量"),
             Pr("no-stretch", "相对静止", {"v2_0": 0.0}, "两质点同速,弹簧保持原长"),
             Pr("light-m1", "轻 $m_1$", {"m1": 0.5}, "质心更靠近 $m_2$")],
    views=["two_body", "energy_split", "work_energy"],
    link=linkage(["two_body", "energy_split", "work_energy"],
                 {"m1": ["f_koenig", "f_com"], "m2": ["f_koenig", "f_com"], "k": ["f_spring"],
                  "l0": ["f_spring"], "v1_0": ["f_koenig"], "v2_0": ["f_koenig", "f_com"], "f_ext": ["f_com", "f_work"]},
                 ["x_cm", "v_cm", "k_total", "k_koenig_residual"]),
    info=info(
        "两个由轻弹簧相连的质点在光滑直线上运动:可切换是否施加外力。观察总动能如何分解为质心动能与相对(内禀)动能、质心如何按外力加速、弹簧内力如何做功并改变机械能。",
        "$F_{\\mathrm{ext}}$ 从 0 增到 3 N 时,质心速度变化多少?总动能中质心项与相对项各占多少?",
        "内力对质点系总动量无贡献,但对动能可做功(弹簧伸缩);只有外力改变质心动量;Koenig 分解 $K=K_{\\mathrm{cm}}+K_{\\mathrm{rel}}$ 要求相对动能用质心系速度。",
        [F("f_koenig", 1, r"E_k=\tfrac12Mv_{cm}^2+\sum_i\tfrac12m_iv_i'^2",
           "质心系分解(Koenig 定理)", [S("M", "总质量", "kg"), S("v_cm", "质心速度", "m/s"), S("v_i'", "相对质心速度", "m/s")]),
         F("f_com", 2, r"\vec F^{ext}=M\vec a_{cm}",
           "质点系(任意内力不影响总动量);$F_{\\mathrm{ext}}$ 仅作用于 $m_2$", [S("F_ext", "外力", "N"), S("a_cm", "质心加速度", "m/s^2")]),
         F("f_work", 3, r"W^{ext}+W^{int}=\Delta E_k,\qquad W^{int}=-\Delta E_p",
           "功能原理;弹簧内力为保守力,$E_p=\\frac{1}{2}ks^2$", [S("W_ext", "外力功", "J"), S("E_p", "弹性势能", "J")]),
         F("f_spring", 4, r"E_p=\tfrac12k\,[\,(x_2-x_1)-l_0\,]^2",
           "一维轻弹簧、自然长度 $l_0$、刚度 $k$", [S("k", "刚度", "N/m"), S("x1", "m1 位置", "m"), S("x2", "m2 位置", "m")])],
        [RF("rf_energy_split", "自由系统的能量分解:K_cm、K_rel、弹性势能与总机械能", "software_recompute",
            "软件复算:phys-core 0.1.0,RK4 dt=1/2000 s;dE=-1.4e-13 J,Koenig 残差 2e-16"),
         RF("rf_external_work", "外力 3 N 时外力功 W_ext 与机械能增量 ΔE 随时间重合(W_ext=16.94 J)", "software_recompute",
            "软件复算:phys-core 0.1.0")],
        COURSE_CREDIT, tools(COURSE_TOOLS)),
    verify={"analytic": "two-body-free-conservation", "tolerance": 0.01, "expected_order": 4, "checks": ["conservation", "koenig-identity", "work-energy"]},
)

# 9 rocket
SPECS[8] = dict(
    id="rocket-equation", model_id="rocket-equation", level="standard",
    kp=["变质量系统", "动量定理", "齐奥尔科夫斯基公式", "重力损失"],
    params=[P("m_dry", "结构质量 $m_{\\mathrm{dry}}$", "kg", 50, 2000, 400, 10),
            P("m_fuel", "燃料质量 $m_{\\mathrm{fuel}}$", "kg", 50, 2000, 600, 10),
            P("exhaust_speed", "喷气速度 $u$", "m/s", 1000, 4000, 2500, 50),
            P("mass_flow", "质量流率", "kg/s", 2, 60, 12, 1)],
    presets=[Pr("default", "默认", {"m_dry": 400, "m_fuel": 600, "exhaust_speed": 2500, "mass_flow": 12}),
             Pr("high-thrust", "大推力(24 kg/s)", {"mass_flow": 24}, "燃烧更快,重力损失减半"),
             Pr("low-flow", "慢燃烧", {"mass_flow": 6, "exhaust_speed": 3000}, "重力损失更大,但理想 $\\Delta v$ 更高"),
             Pr("heavy", "重型(900 kg 燃料)", {"m_fuel": 900})],
    views=["rocket", "velocity_time", "mass_thrust"],
    link=linkage(["rocket", "velocity_time"],
                 {"m_dry": ["f_tsiolkovsky"], "m_fuel": ["f_tsiolkovsky", "f_gravity_loss"], "exhaust_speed": ["f_tsiolkovsky", "f_motion"],
                  "mass_flow": ["f_motion", "f_gravity_loss"]},
                 ["v", "h", "m", "a"]),
    info=info(
        "单级火箭竖直起飞,燃料以恒定流率燃烧并以相对速度 u 向后喷出;燃料耗尽后火箭在重力下继续上升到最高点。对照齐奥尔科夫斯基理想速度增量与带重力的实际燃尽速度,观察重力损失。",
        "质量比从 2.5 增到 4 时,理想 $\\Delta v$ 增加多少?质量流率加倍时重力损失如何变化?",
        "齐奥尔科夫斯基公式忽略重力与阻力,只是上限;燃烧越快重力损失 $g\\,t_b$ 越小但初始推力与过载越大;燃料耗尽后高度仍在增加。",
        [F("f_motion", 1, r"m\frac{dv}{dt}=u\dot m_f-mg,\qquad \dot m_f=\text{const}",
           "竖直起飞、无空气阻力、喷气速度恒定、燃料流率恒定", [S("m", "火箭瞬时质量", "kg"), S("u", "喷气速度", "m/s"), S("m_f", "燃料质量流率", "kg/s")]),
         F("f_tsiolkovsky", 2, r"\Delta v=u\ln\frac{m_0}{m_f}",
           "无外力(无重力、无阻力);$m_0$ 初始总质量,$m_f$ 结构质量", [S("Delta v", "理想速度增量", "m/s"), S("m0", "初始总质量", "kg"), S("m_f", "结构质量", "kg")]),
         F("f_gravity_loss", 3, r"\Delta v_g\approx g\,t_b=g\frac{m_{fuel}}{\dot m_f}",
           "恒定重力、燃烧时间远小于地球半径尺度时的一阶估计", [S("t_b", "燃烧时间", "s"), S("g", "重力加速度", "m/s^2")])],
        [RF("rf_velocity_altitude", "速度 v(t) 与高度 h(t):燃烧 50 s 后滑行至 201.6 km 最高点", "software_recompute",
            "软件复算:phys-core 0.1.0,RK4 dt=0.002 s"),
         RF("rf_gravity_loss", "理想 Δv、实际燃尽速度与重力损失随质量流率的变化", "sweep_or_validation",
            "软件复算与参数扫描:phys-core 0.1.0")],
        COURSE_CREDIT, tools(COURSE_TOOLS)),
    verify={"analytic": "tsiolkovsky-zero-gravity", "tolerance": 0.01, "expected_order": 4, "checks": ["analytic", "limit-checks", "conservation"]},
)

# 10 kepler verlet
SPECS[9] = dict(
    id="kepler-verlet", model_id="-", level="standard",  # filled below
    kp=["开普勒问题", "Velocity Verlet", "能量守恒", "轨道稳定性"],
    params=None,
)
SPECS[9].update(dict(
    model_id="central-force-verlet",
    params=[P("a_au", "半长轴 $a$", "AU", 0.3, 5.0, 1.0, 0.1), P("e", "偏心率 $e$", "1", 0, 0.85, 0.5, 0.05),
            P("power", "力指数 $p$", "1", 1.0, 3.0, 2.0, 0.1), P("steps_per_orbit", "每轨道步数", "1", 200, 3000, 1000, 50)],
    presets=[Pr("default", "椭圆轨道", {"a_au": 1.0, "e": 0.5, "power": 2.0, "steps_per_orbit": 1000}),
             Pr("circular", "圆轨道", {"e": 0.0}, "$r$ 恒为 $a$,周期最短"),
             Pr("eccentric", "高偏心", {"e": 0.8}, "近点速度快,步长误差更明显"),
             Pr("coarse", "粗步长(200 步/轨道)", {"steps_per_orbit": 200}, "观察能量误差按 $h^2$ 增大")],
    views=["orbit", "energy_drift", "orbit_rates"],
    link=linkage(["orbit", "energy_drift"],
                 {"a_au": ["f_orbit", "f_period"], "e": ["f_orbit", "f_period"], "power": ["f_force"], "steps_per_orbit": ["f_verlet"]},
                 ["r_au", "v_au_yr", "energy_rel", "precession"]),
    info=info(
        "二维开普勒问题用速度 Verlet 积分 4 个轨道周期。可调半长轴、偏心率、力指数与步长:观察椭圆轨道的形状、$r_{\\min}/r_{\\max}$、能量相对漂移与近日点进动,并检验能量误差随步长按 $h^2$ 缩小。",
        "步长从 200 增到 400 步/轨道,能量误差缩小几倍?力指数 $$p=2.5$$ 时轨道还闭合吗?",
        "速度 Verlet 是二阶方法,能量误差有界不长期漂移,不能按四阶比较步长误差;$p\\neq 2$ 时轨道不闭合,不能用椭圆公式解释。",
        [F("f_verlet", 1, r"\vec v_{n+1/2}=\vec v_n+\tfrac12\vec a_n\Delta t,\ \vec x_{n+1}=\vec x_n+\vec v_{n+1/2}\Delta t,\ \vec v_{n+1}=\vec v_{n+1/2}+\tfrac12\vec a_{n+1}\Delta t",
           "速度 Verlet(蛙跳的等价形式),一阶微分方程系统的辛积分", [S("Delta t", "步长", "yr"), S("a", "加速度", "AU/yr^2")]),
         F("f_force", 2, r"\vec F=-\frac{\mu_p}{r^p}\hat r,\qquad \mu_p=\mu_\odot a^{2-p}",
           "平面幂律有心力,$p=2$ 为牛顿平方反比", [S("mu_p", "有效引力参数", "AU^3/yr^2"), S("p", "力指数", "1")]),
         F("f_orbit", 3, r"r(\theta)=\frac{a(1-e^2)}{1+e\cos\theta}",
           "仅 $p=2$ 的闭合椭圆轨道", [S("a", "半长轴", "AU"), S("e", "偏心率", "1")]),
         F("f_period", 4, r"T=2\pi\sqrt{a^3/\mu_\odot}",
           "$p=2$ 的开普勒第三定律", [S("T", "轨道周期", "yr")])],
        [RF("rf_orbit", "Velocity Verlet 计算的椭圆轨道(a=1 AU,e=0.5,p=2,1000 步/轨道)", "software_recompute",
            "软件复算:phys-core 0.1.0;能量最大相对漂移 1.07e-4,r∈[0.5,1.5] AU"),
         RF("rf_energy_drift", "能量相对误差随每轨道步数的变化(双对数,斜率约 -2)", "sweep_or_validation",
            "软件复算与步长扫描:phys-core 0.1.0")],
        COURSE_CREDIT, tools(COURSE_TOOLS)),
    verify={"analytic": "kepler-ellipse", "tolerance": 0.01, "expected_order": 2, "checks": ["analytic", "convergence", "symplectic-energy"]},
))

# 12 driven chaos threshold
def driven_spec(pid, level, kp, views, summary, predict, pitfall, figs):
    return dict(
        id=pid, model_id="driven-damped-pendulum", level=level, kp=kp,
        params=[P("f", "驱动力幅值 $F$", "1", 0.4, 1.6, 1.10, 0.01), P("gamma", "阻尼系数 $\\gamma$", "1", 0.05, 0.6, 0.20, 0.01),
                P("wd", "驱动频率比 $\\omega_d$", "1", 0.4, 1.4, 0.6667, 0.01), P("theta0_deg", "初始角 $\\theta_0$", "°", -50, 50, 20, 1)],
        presets=[Pr("chaotic", "混沌$(F=1.10)$", {"f": 1.10, "gamma": 0.20, "wd": 0.6667, "theta0_deg": 20}, "$\\lambda=0.111\\ \\mathrm{s^{-1}}$"),
                 Pr("periodic", "周期窗口$(F=0.90)$", {"f": 0.90}, "$\\lambda<0$,庞加莱截面为闭合环"),
                 Pr("small-drive", "小驱动周期", {"f": 0.50, "gamma": 0.30, "theta0_deg": 10}, "准线性受迫振动"),
                 Pr("deep-chaos", "强驱动$(F=1.30)$", {"f": 1.30}, "最大摆角更大")],
        views=views,
        link=linkage(["pendulum", "poincare"] if "poincare" in views else ["pendulum", "bifurcation"],
                     {"f": ["f_eq", "f_lyap"], "gamma": ["f_eq"], "wd": ["f_eq", "f_poincare"], "theta0_deg": ["f_eq"]},
                     ["lambda", "max_theta", "poincare_points", "period"]),
        info=info(summary, predict, pitfall,
                  [F("f_eq", 1, r"\ddot\theta+\gamma\dot\theta+\sin\theta=F\cos(\omega_d t)",
                     "无量纲单位 $\\omega_0=1$;单摆受周期力矩与线性阻尼", [S("theta", "摆角", "rad"), S("F", "驱动力幅值", "1"), S("gamma", "阻尼系数", "1")]),
                   F("f_poincare", 2, r"\theta_n=\theta(t_0+nT_d)\bmod 2\pi,\quad \omega_n=\dot\theta(t_0+nT_d),\quad T_d=\frac{2\pi}{\omega_d}",
                     "每个驱动周期同一相位的频闪采样(庞加莱截面)", [S("T_d", "驱动周期", "1"), S("theta_n", "采样摆角", "rad")]),
                   F("f_lyap", 3, r"\lambda=\frac1T\ln\frac{|\delta\mathbf z(T)|}{|\delta\mathbf z(0)|}",
                     "重正化后的最大李雅普诺夫指数;$\\lambda>0$ 为混沌的必要判据", [S("delta z", "相空间偏差", "1")])],
                  figs, COURSE_CREDIT, tools(COURSE_TOOLS)),
        verify={"analytic": "small-amplitude-linear-response", "tolerance": 0.02, "checks": ["lyapunov", "poincare", "period-doubling"]},
    )

SPECS[10] = driven_spec("driven-pendulum-chaos", "standard",
    ["受迫振动", "阻尼", "倍周期分岔", "混沌阈值", "功率谱"],
    ["pendulum", "poincare", "bifurcation", "spectrum"],
    "受迫阻尼单摆在驱动力幅值 $F$ 变化时经历周期运动、倍周期分岔与混沌。摆动模式显示受迫摆与驱动力；庞加莱截面、分岔图($48\\times 48$)与功率谱三种模式分别给出频闪采样、通向混沌的倍周期路径，以及“离散峰/连续宽带”的谱判据；默认 $F=1.10$ 时 $\\lambda>0$，$F=0.90$ 处于周期窗口。",
    "$F$ 从 0.90 增到 1.10 时,庞加莱截面从几个点变成什么?$\\lambda$ 的符号怎样改变?分岔图上周期 1、2、4 的分岔点在哪里?",
    "固定 $(\\gamma,\\omega_d)$ 时存在周期窗口(如 $F=0.90$ 落入周期窗,$\\lambda<0$);混沌区间与周期窗交替,判断阈值需要扫描而不是单点测试;倍周期分岔只是通向混沌的一条路径,有限分辨率的分岔图可能漏掉窄周期窗。",
    [RF("rf_poincare", "默认参数(F=1.10,γ=0.20,ω_d=2/3)的庞加莱截面:90 个散射点", "software_recompute",
        "软件复算:phys-core 0.1.0,RK4 dt=P/48,预热 60 周期"),
     RF("rf_lyapunov_scan", "最大李雅普诺夫指数随驱动力幅值 $F$ 的扫描(36 点)", "sweep_or_validation",
        "软件复算与参数扫描:phys-core 0.1.0"),
     RF("rf_bifurcation", "倍周期分岔图:F∈[0.60,1.50] 的 48 个值,每个 F 记录 48 个频闪点", "sweep_or_validation",
        "软件复算与参数扫描:phys-core 0.1.0,RK4 每驱动周期 48 步"),
     RF("rf_spectrum", "稳态摆角的功率谱(相对 dB):离散谐波峰与连续宽带", "software_recompute",
        "软件复算:phys-core 0.1.0,1024 点 Hann 窗 DFT")])

# 13 central force general
SPECS[11] = dict(
    id="central-force-orbit", model_id="central-force-verlet", level="standard",
    kp=["有心力场", "轨道方程", "进动", "能量与角动量守恒"],
    params=[P("a_au", "参考半径 $a$", "AU", 0.3, 5.0, 1.0, 0.1), P("e", "偏心率 $e$", "1", 0, 0.85, 0.1, 0.05),
            P("power", "力指数 $p$", "1", 1.0, 3.0, 2.0, 0.1), P("steps_per_orbit", "每轨道步数", "1", 200, 3000, 1200, 50)],
    presets=[Pr("inverse-square", "平方反比(闭合)", {"a_au": 1.0, "e": 0.3, "power": 2.0}, "闭合椭圆,进动$\\approx 0$"),
             Pr("p15", "$p=1.5$", {"e": 0.1, "power": 1.5}, "反向进动约 $-66^\\circ/\\mathrm{orbit}$"),
             Pr("p25", "$p=2.5$", {"e": 0.1, "power": 2.5}, "正向进动约 $+151^\\circ/\\mathrm{orbit}$"),
             Pr("p30", "$p=3.0$(临界)", {"e": 0.1, "power": 3.0}, "近圆轨道失稳,近点强烈进动")],
    views=["orbit", "precession_power", "energy_time"],
    link=linkage(["orbit", "energy_time"],
                 {"a_au": ["f_force", "f_energy"], "e": ["f_apsidal"], "power": ["f_force", "f_apsidal"], "steps_per_orbit": ["f_verlet"]},
                 ["precession", "r_min", "r_max", "energy_rel"]),
    info=info(
        "质点在幂律有心力 $F\\propto r^{-p}$ 下运动:改变力指数 $p$ 与偏心率 $e$,观察轨道从闭合椭圆变为花瓣形进动轨道。$p=2$ 时轨道闭合,进动仅来自数值误差;$p\\neq 2$ 时每轨道进动角与近圆公式 $2\\pi/\\sqrt{3-p}$ 的符号与量级一致。",
        "$p$ 从 1.5 到 2.5,进动方向如何变化?哪一个 $p$ 给出闭合轨道?$p=3$ 会发生什么?",
        "只有平方反比 $p=2$(以及谐振子 $p=-1$)给出闭合轨道;$p>3$ 时近圆轨道径向不稳定;进动角测量要扣除 $2\\pi$ 并做插值。",
        [F("f_force", 1, r"\vec F=-\frac{\mu_p}{r^p}\hat r,\qquad \mu_p=\mu_\odot a^{2-p}",
           "平面有心力,势能 $V=-\\mu_p/((p-1)r^{p-1})$($p\\neq 1$)", [S("p", "力指数", "1"), S("mu_p", "有效引力参数", "AU^3/yr^2")]),
         F("f_apsidal", 2, r"\Delta\theta\approx\frac{2\pi}{\sqrt{3-p}}",
           "近圆轨道径向周期对应的幅角(仅 $p<3$)", [S("Delta theta", "相邻近点幅角间隔", "rad")]),
         F("f_verlet", 3, r"\vec v_{n+1/2}=\vec v_n+\tfrac12\vec a_n\Delta t,\ \vec x_{n+1}=\vec x_n+\vec v_{n+1/2}\Delta t,\ \vec v_{n+1}=\vec v_{n+1/2}+\tfrac12\vec a_{n+1}\Delta t",
           "速度 Verlet 辛积分", [S("Delta t", "步长", "yr")]),
         F("f_energy", 4, r"E=\tfrac12v^2-\frac{\mu_p}{(p-1)r^{p-1}}",
           "单位质量机械能($p\\neq 1$)", [S("E", "比能", "AU^2/yr^2"), S("r", "半径", "AU")])],
        [RF("rf_orbits", "不同力指数 $p$ 的轨道(e=0.1):$p=1.5$ 反向进动、p=2 闭合、$p=2.5$ 正向进动", "software_recompute",
            "软件复算:phys-core 0.1.0,Velocity Verlet,1200 步/轨道"),
         RF("rf_precession_power", "每轨道进动角随力指数 $p$ 的变化(p=1.1–2.9)", "sweep_or_validation",
            "软件复算与参数扫描:phys-core 0.1.0;近圆公式 2π/√(3-p)-2π 作对照")],
        COURSE_CREDIT, tools(COURSE_TOOLS)),
    verify={"analytic": "apsidal-angle-near-circular", "tolerance": 0.02, "expected_order": 2, "checks": ["analytic", "convergence", "energy-conservation"]},
)

# 14 mercury
SPECS[12] = dict(
    id="mercury-precession", model_id="mercury-precession", level="standard",
    kp=["中心力场", "后牛顿修正", "水星近日点进动", "轨道方程"],
    params=[P("a_au", "半长轴 $a$", "AU", 0.30, 0.60, 0.387098, 0.001), P("e", "偏心率 $e$", "1", 0.05, 0.30, 0.20563, 0.001),
            P("gr_on", "广义相对论项 $(1/0)$", "1", 0, 1, 1, 1), P("gr_boost", "GR 项放大倍数", "1", 1, 5000, 1, 1),
            P("orbits", "积分轨道数", "1", 4, 40, 12, 1)],
    presets=[Pr("gr-real", "真实 GR(每世纪 $42.98^{\\prime\\prime}$)", {"a_au": 0.387098, "e": 0.20563, "gr_on": 1, "gr_boost": 1, "orbits": 12}),
             Pr("newton", "关闭 GR(牛顿闭合轨道)", {"gr_on": 0}, "进动读数 $0.0000^{\\prime\\prime}$"),
             Pr("amplified", "放大 1800 倍(演示)", {"gr_on": 1, "gr_boost": 1800, "orbits": 6}, "玫瑰花结,仅用于视觉演示"),
             Pr("high-e", "高偏心 $e=0.28$", {"e": 0.28}, "每世纪进动增大")],
    views=["orbit", "perihelion", "century_rate"],
    link=linkage(["orbit", "perihelion"],
                 {"a_au": ["f_precession", "f_period"], "e": ["f_precession", "f_period"], "gr_on": ["f_binet", "f_precession"],
                  "gr_boost": ["f_binet"], "orbits": ["f_precession"]},
                 ["prec_orbit", "prec_century", "orbit", "t_orbit"]),
    info=info(
        "水星在太阳引力下运动,加入 1PN 后牛顿项后轨道不再闭合:用 Binet 轨道方程在极角方向积分,测得每轨道 $0.1035^{\\prime\\prime}$、每世纪 $42.98^{\\prime\\prime}$ 的近日点进动,与解析公式 $6\\pi\\mu/(a(1-e^2)c^2)$ 一致;关闭 GR 项时进动为 0。",
        "关闭 GR 项后每世纪进动是多少?把放大倍数调到 1800 时轨道形状如何变化?进动读数是否随放大倍数线性变化?",
        "$43^{\\prime\\prime}$/世纪是广义相对论效应,不是牛顿行星摄动;牛顿二体轨道严格闭合,不要把数值误差当作进动;放大倍数只是演示,物理读数以 $k=1$ 为准。",
        [F("f_binet", 1, r"\frac{d^2u}{d\theta^2}+u=\frac{\mu}{h^2}+\frac{3k\mu}{c^2}u^2",
           "轨道方程 $u=1/r$;1PN 近似;$k=0$ 牛顿、$k=1$ 广义相对论", [S("u", "1/r", "1/AU"), S("h", "比角动量", "AU^2/yr"), S("c", "光速", "AU/yr")]),
         F("f_precession", 2, r"\Delta\varpi=\frac{6\pi\mu}{a(1-e^2)c^2}",
           "1PN 一阶、弱场、近圆/小 $e$ 的每轨道进动(rad);乘以每世纪轨道数换算角秒", [S("Delta varpi", "每轨道进动", "rad"), S("a", "半长轴", "AU"), S("e", "偏心率", "1")]),
         F("f_period", 3, r"T=2\pi\sqrt{\frac{a^3}{\mu}}",
           "开普勒第三定律;每世纪轨道数$=100/T$", [S("T", "轨道周期", "yr")])],
        [RF("rf_orbit", "GR 项放大 1800 倍的进动轨道与牛顿闭合椭圆对照(仅演示;物理读数取 k=1)", "software_recompute",
            "软件复算:phys-core 0.1.0,Binet 方程 RK4,32768 步/轨道"),
         RF("rf_perihelion", "真实 GR 的近日点偏移随轨道序号的变化:每轨道 0.1035″,每世纪 42.98″", "software_recompute",
            "软件复算:phys-core 0.1.0;解析进动 42.98″/世纪")],
        COURSE_CREDIT, tools(COURSE_TOOLS)),
    verify={"analytic": "einstein-precession", "tolerance": 0.01, "expected_order": 4, "checks": ["analytic", "limit-check-newton", "scaling"]},
)


def main():
    with TOPICS.open(encoding="utf-8-sig", newline="") as fh:
        rows = [r for r in csv.DictReader(fh) if r["chapter_id"] == "1"]
    assert len(rows) == 13, len(rows)
    written = []
    for idx, row in enumerate(rows):
        spec = SPECS[idx]
        level_cn = {"flagship": "旗舰", "standard": "标准"}[spec["level"]]
        assert row["level"] == level_cn, (idx, row["level"], spec["level"])
        doc = {
            "schema_version": "0.1",
            "id": spec["id"],
            "model_id": spec["model_id"],
            "title": row["title"],
            "chapter_id": 1,
            "chapter": row["chapter"],
            "track": row["track"],
            "level": spec["level"],
            "knowledge_points": spec["kp"],
            "engine": "ode-event",
            "params": spec["params"],
            "presets": spec["presets"],
            "views": spec["views"],
            "linkage": spec["link"],
            "info": spec["info"],
            "verification": spec["verify"],
            "teaching": {"quiz": True},
            "reviewed": True,
        }
        assert doc["engine"].replace("ode-event", "ODE+事件") == row["engine"]
        p = OUT / f"{spec['id']}.json"
        p.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        written.append((p.name, row["title"]))
    for n, t in written:
        print("wrote", n, "|", t)


if __name__ == "__main__":
    main()
