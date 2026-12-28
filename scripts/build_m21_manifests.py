# -*- coding: utf-8 -*-
"""Build the seven Chapter-2 manifests for PhysSim M2.1.

The titles/chapter/track/level/engine are cross-checked against the planning
CSV at validation time.  All numeric values are SI; units are display-only.
"""
from __future__ import annotations

import csv
import json
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
TOPICS = BASE / "项目文档" / "data" / "simulation_topics.csv"
OUT = BASE / "content" / "simulations"
IMPL = ["phys-core 0.1.0", "Tauri 2.13.1", "Svelte 5.45", "Canvas 2D"]
COURSE_CREDIT = [{"class": "任课教师", "name": "任课教师", "role": "模型与验证"}]
COURSE_TOOLS = ["任课教师题库题，无学生自报 AI 工具(任课教师自研)"]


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


def tools(student):
    return {"student_reported": [student] if isinstance(student, str) else student, "implementation": IMPL}


def linkage(cursor, pf, readouts, ghost=True):
    return {"cursor_views": cursor, "param_formulas": pf, "param_readouts": readouts, "ghost": ghost}


def info(summary, predict, pitfall, formulas, figs, credits, tool):
    return {
        "summary": summary,
        "predict": predict,
        "pitfall": pitfall,
        "formulas": formulas,
        "result_figures": figs,
        "credits": credits,
        "tools": tools(tool),
    }


STUDENT_TOOLS = "原文自报 AI 工具(任课教师按原论文核对登记)"
SPECS = {}

# 1 -------------------------------------------------------------------------
SPECS["damped-oscillator-rk4"] = dict(
    model_id="damped-oscillator-rk4",
    title="阻尼振动的RK4相图与能量",
    level="standard",
    engine="ode-event",
    kp=["欠阻尼与过阻尼", "临界阻尼", "相平面", "能量耗散"],
    params=[
        P("omega0", "固有角频率 $\\omega_0$", "rad/s", 0.5, 15, 6.283185307179586, 0.1),
        P("zeta", "阻尼比 $\\zeta$", "1", 0, 2.5, 0.15, 0.01),
        P("x0", "初位移 $x_0$", "m", -1, 1, 1.0, 0.05),
        P("v0", "初速度 $v_0$", "m/s", -2, 2, 0.0, 0.05),
        P("t_end", "模拟时长", "s", 2, 20, 8.0, 0.5),
    ],
    presets=[
        Pr("under", "欠阻尼 $\\zeta=0.15$", {"zeta": 0.15}),
        Pr("free", "无阻尼等幅", {"zeta": 0.0}, "机械能守恒，周期为 $T_0$"),
        Pr("critical", "临界阻尼", {"zeta": 1.0}, "不振荡且回到平衡最快"),
        Pr("over", "过阻尼", {"zeta": 2.0}, "缓慢的非振荡衰减"),
        Pr("light", "弱阻尼长时程", {"zeta": 0.05, "t_end": 20.0}, "振幅包络按指数衰减"),
    ],
    views=["motion", "phase", "energy"],
    link=linkage(
        ["motion", "phase", "energy"],
        {
            "omega0": ["f_equation", "f_period", "f_energy"],
            "zeta": ["f_equation", "f_period", "f_energy"],
            "x0": ["f_initial"],
            "v0": ["f_initial"],
        },
        ["x", "v", "energy", "ediss"],
    ),
    info=info(
        "质量为 1 kg 的振子在无外力下自由衰减。调节固有角频率 $\\omega_0$ 与阻尼比 $\\zeta$，在位移、速度相平面中比较欠阻尼、临界阻尼和过阻尼；同时检查机械能与累计耗散能之和是否守恒。",
        "保持 $\\omega_0=2\\pi\\ \\mathrm{rad/s}$ 不变，把 $\\zeta$ 从 0 增大到 1，相邻峰值间隔怎样变化？$\\zeta=0.15$ 时一个阻尼周期后机械能还剩多少？",
        "有阻尼时相轨迹不再闭合，但 $\\zeta>0$ 时机械能始终不增；临界阻尼 $\\zeta=1$ 既不是无阻尼也不是过阻尼，只有 $0<\\zeta<1$ 才有振荡周期。阻尼周期 $T_d$ 比无阻尼周期 $T_0$ 长。",
        [
            F("f_equation", 1, "\\ddot x+2\\zeta\\omega_0\\dot x+\\omega_0^2x=0",
              "质量归一为 1 kg，阻力与速度成正比，无外加驱动力",
              [S("x", "相对平衡位置的位移", "m"), S("\\omega_0", "固有角频率", "rad/s"), S("\\zeta", "阻尼比", "1")]),
            F("f_initial", 2, "x(0)=x_0,\\qquad \\dot x(0)=v_0",
              "初始条件；本文默认从正位移静止释放", [S("x_0", "初位移", "m"), S("v_0", "初速度", "m/s")]),
            F("f_period", 3, "T_d=\\frac{2\\pi}{\\omega_0\\sqrt{1-\\zeta^2}}\\quad(\\zeta<1)",
              "欠阻尼情形；$\\zeta\\ge1$ 时不再定义振荡周期", [S("T_d", "阻尼振动周期", "s"), S("\\zeta", "阻尼比", "1")]),
            F("f_energy", 4, "E=\\frac12\\dot x^2+\\frac12\\omega_0^2x^2,\\qquad P_{\\mathrm{diss}}=2\\zeta\\omega_0\\dot x^2",
              "机械能仅含动能与弹性势能；耗散功率来自线性阻力", [S("E", "机械能", "J"), S("P_{\\mathrm{diss}}", "瞬时耗散功率", "W")]),
        ],
        [
            RF("rf_waveforms", "四种阻尼情形的位移—时间曲线：无阻尼、欠阻尼、临界阻尼与过阻尼", "software_recompute",
               "软件复算：phys-core 0.1.0，RK4，$\\omega_0=2\\pi\\ \\mathrm{rad/s}$，$x_0=1\\ \\mathrm{m}$"),
            RF("rf_phase", "相平面 $(x,\\dot x)$：欠阻尼螺旋、临界与过阻尼的非闭合衰减", "software_recompute",
               "软件复算：phys-core 0.1.0，RK4；不同 $\\zeta$ 的相轨迹"),
            RF("rf_energy", "无阻尼与欠阻尼的机械能及累计耗散比例($\\zeta=0$ 与 0.15)", "software_recompute",
               "软件复算：phys-core 0.1.0，RK4；能量闭合残差小于 $10^{-11}$"),
        ],
        [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}],
        STUDENT_TOOLS,
    ),
    verify={"analytic": "under-critical-overdamped-exact", "tolerance": 0.01, "expected_order": 4, "checks": ["analytic", "energy-balance", "limit-checks"]},
)

# 2 -------------------------------------------------------------------------
SPECS["lissajous-figures"] = dict(
    model_id="lissajous-figures",
    title="李萨如图形的参数扫描与识别",
    level="standard",
    engine="spectral",
    kp=["相互垂直的简谐振动", "频率比与相位", "李萨如图形", "频谱峰值识别"],
    params=[
        P("fx", "水平频率 $f_x$", "Hz", 1.0, 5.0, 1.5, 0.05),
        P("fy", "竖直频率 $f_y$", "Hz", 1.0, 5.0, 2.25, 0.05),
        P("phase_deg", "相位差 $\\varphi$", "°", 0, 360, 30, 5),
        P("amp_ratio", "振幅比 $A_y/A_x$", "1", 0.1, 2.0, 0.8, 0.05),
        P("noise", "加性噪声幅值", "1", 0, 0.3, 0.02, 0.005),
        P("duration", "观测时长", "s", 3.0, 8, 4.0, 0.5),
    ],
    presets=[
        Pr("two-three", "2:3 默认图形", {"fx": 1.5, "fy": 2.25, "phase_deg": 30, "amp_ratio": 0.8}),
        Pr("circle", "1:1 圆", {"fx": 1.5, "fy": 1.5, "phase_deg": 90, "amp_ratio": 1.0}, "等幅正交时退化为圆"),
        Pr("one-two", "1:2 抛物线形", {"fx": 1.0, "fy": 2.0, "phase_deg": 0, "amp_ratio": 1.0}),
        Pr("three-four", "3:4 多瓣图形", {"fx": 1.5, "fy": 2.0, "phase_deg": 45, "amp_ratio": 0.85}),
        Pr("noisy", "强噪声识别", {"noise": 0.2}, "检验频谱峰值识别是否仍给出 2:3"),
    ],
    views=["curve", "spectrum"],
    link=linkage(
        ["curve", "spectrum"],
        {
            "fx": ["f_parametric", "f_ratio"],
            "fy": ["f_parametric", "f_ratio"],
            "phase_deg": ["f_parametric"],
            "amp_ratio": ["f_parametric"],
        },
        ["fx_est", "fy_est", "ratio_x", "ratio_y"],
    ),
    info=info(
        "两个方向互相垂直的简谐振动合成李萨如图形。内核在加性噪声中采集 $x(t)$、$y(t)$，用 Hann 窗离散傅里叶扫描定位两个基频，并用分母不超过 8 的互质整数给出最接近的频率比。",
        "固定 $f_x=1.5\\ \\mathrm{Hz}$，把 $f_y$ 从 2.25 Hz 调到 3 Hz，图形与识别出的整数比怎样变？噪声从 0.02 增到 0.20 时，峰值频率和频率比是否仍稳定？",
        "李萨如图形只对可通约的频率比闭合；任意实数比都能被某个小数分母近似，因此识别结果必须和失配度、信噪比一起看。相位改变图形取向，但不改变频率比；有限观测时长与噪声决定谱峰能否分辨。",
        [
            F("f_parametric", 1, "x=A_x\\sin(2\\pi f_x t+\\varphi),\\qquad y=A_y\\sin(2\\pi f_y t)",
              "两个理想单频分量，振幅恒定；观测信号另加均匀噪声",
              [S("A_x", "水平振幅", "m"), S("A_y", "竖直振幅", "m"), S("\\varphi", "相位差", "rad"), S("f_x", "水平频率", "Hz"), S("f_y", "竖直频率", "Hz")]),
            F("f_ratio", 2, "\\frac{f_x}{f_y}=\\frac{p}{q},\\qquad \\gcd(p,q)=1",
              "图形闭合且为简单李萨如图形时；$p,q$ 为互质小整数", [S("p", "水平方向整数比", "1"), S("q", "竖直方向整数比", "1")]),
            F("f_spectrum", 3, "X(f)=\\left|\\sum_{n=0}^{N-1}w_n x_n e^{-i2\\pi fn/f_s}\\right|",
              "有限长 Hann 窗离散傅里叶扫描；频率分辨率受观测时长限制", [S("w_n", "Hann 窗系数", "1"), S("f_s", "采样频率", "Hz")]),
        ],
        [
            RF("rf_patterns", "四组典型频率比的李萨如图形：1:1、1:2、2:3、3:4", "software_recompute",
               "软件复算：phys-core 0.1.0，无噪声参数扫描，$t\\in[0,4]\\ \\mathrm{s}$"),
            RF("rf_spectrum", "默认 2:3 加噪信号的 $x$、$y$ 归一化频谱峰值($f_x=1.5\\ \\mathrm{Hz}$，$f_y=2.25\\ \\mathrm{Hz}$)", "software_recompute",
               "软件复算：phys-core 0.1.0，Hann 窗 DFT 精细扫描"),
            RF("rf_noise", "信噪比与频率比失配度随加性噪声幅值的变化", "sweep_or_validation",
               "软件复算与噪声扫描：phys-core 0.1.0，固定 2:3 频率比"),
        ],
        COURSE_CREDIT,
        COURSE_TOOLS,
    ),
    verify={"analytic": "equal-frequency-diagonal-and-circle", "tolerance": 0.01, "checks": ["analytic", "peak-estimation", "noise-response"]},
)

# 3 -------------------------------------------------------------------------
SPECS["wave-equation-fdtd"] = dict(
    model_id="wave-equation-fdtd",
    title="一维波动方程的FDTD模拟",
    level="flagship",
    engine="grid-field",
    kp=["一维波动方程", "显式蛙跳格式", "CFL 稳定性", "行波与驻波", "波的能量密度"],
    params=[
        P("amplitude", "初始振幅 $A$", "m", 0.05, 1.0, 0.5, 0.05),
        P("c", "波速 $c$", "m/s", 0.3, 2.0, 1.0, 0.05),
        P("mode", "空间模数 $m$", "1", 1, 4, 1, 1),
        P("traveling", "行波分量 $\\tau$", "1", 0, 1, 1.0, 0.1),
        P("cfl", "Courant 数 $r$", "1", 0.1, 0.95, 0.8, 0.05),
        P("rho", "线密度 $\\rho$", "kg/m", 0.2, 3, 1.0, 0.1),
        P("t_end", "模拟时长", "s", 2, 12, 8.0, 0.5),
    ],
    presets=[
        Pr("traveling", "右行波 $\\tau=1$", {"traveling": 1.0}, "平均能流方向确定，能量密度达到行波理论值"),
        Pr("standing", "驻波 $\\tau=0$", {"traveling": 0.0}, "相向行波叠加，平均能量密度只有行波的一半"),
        Pr("mixed", "混合波 $\\tau=0.5$", {"traveling": 0.5}, "能量密度满足 $(1+\\tau^2)/2$ 因子"),
        Pr("higher-mode", "高阶模式 $m=4$", {"mode": 4.0, "c": 0.8}, "同一区域内包含四个波长"),
        Pr("near-limit", "近 CFL 极限 $r=0.95$", {"cfl": 0.95}, "数值色散较小，检查稳定性边界"),
    ],
    views=["field", "probe", "density"],
    link=linkage(
        ["field", "probe", "density"],
        {
            "amplitude": ["f_wave", "f_density"],
            "c": ["f_pde", "f_scheme", "f_wave"],
            "mode": ["f_wave"],
            "traveling": ["f_wave", "f_density"],
            "cfl": ["f_scheme"],
            "rho": ["f_density"],
            "t_end": ["f_scheme"],
        },
        ["probe_u", "energy_density", "density_ratio", "max_abs_u"],
    ),
    info=info(
        "在长度 $L=2\\ \\mathrm{m}$ 的周期弦上数值求解 $u_{tt}=c^2u_{xx}$。二阶中心差分与蛙跳时间推进把时空离散为 $192$ 个格点；初始余弦位形配合行波分量 $\\tau$，在右行波、驻波与混合波之间连续调节，并实测平均能量密度与平面波理论对照。",
        "保持 $A$、$c$、$m$ 不变，把 $\\tau$ 从 1 调到 0，平均能量密度变为原来的几倍？$r$ 从 0.8 调到 0.95 时能量漂移和波形是否改变？",
        "$r=c\\Delta t/\\Delta x$ 必须不大于 1，否则蛙跳格式会指数发散；行波的平均能量密度为 $\\frac12\\rho A^2\\omega^2$，驻波只有一半。离散网格的初值 Taylor 启动会带来相位误差，升级启动阶数不能替代 CFL 条件。",
        [
            F("f_pde", 1, "\\frac{\\partial^2u}{\\partial t^2}=c^2\\frac{\\partial^2u}{\\partial x^2}",
              "理想一维弦的小振幅横波，无阻尼，取周期区间 $[0,L)$", [S("u", "横向位移", "m"), S("c", "波速", "m/s")]),
            F("f_wave", 2, "u_0=A\\cos(kx),\\quad \\dot u_0=\\tau\\omega A\\sin(kx),\\quad k=\\frac{2\\pi m}{L},\\quad \\omega=ck",
              "初始余弦模与行波分量的组合；$\\tau=1$ 为右行波，$\\tau=0$ 为驻波", [S("A", "初始振幅", "m"), S("m", "空间模数", "1"), S("\\tau", "行波分量", "1"), S("\\omega", "角频率", "rad/s")]),
            F("f_scheme", 3, "u_i^{n+1}=2u_i^n-u_i^{n-1}+r^2\\left(u_{i-1}^n-2u_i^n+u_{i+1}^n\\right),\\quad r=\\frac{c\\Delta t}{\\Delta x}",
              "显式二阶中心差分、蛙跳推进；稳定条件 $0<r\\le1$", [S("r", "Courant 数", "1"), S("\\Delta t", "时间步长", "s")]),
            F("f_density", 4, "\\bar w=\\frac14\\rho A^2\\omega^2(1+\\tau^2)",
              "对余弦模在一个空间周期和若干时间周期上取平均；$\\tau=1$ 时退化为 $\\frac12\\rho A^2\\omega^2$", [S("\\bar w", "平均能量密度", "J/m"), S("\\rho", "线密度", "kg/m")]),
        ],
        [
            RF("rf_spacetime", "行波模态 $u(x,t)$ 的时空图：波前以速度 $c$ 向右传播", "software_recompute",
               "软件复算：phys-core 0.1.0，FDTD $N=192,r=0.8,L=2\\ \\mathrm{m}$，241 帧"),
            RF("rf_snapshots", "行波的五个位移快照：同一位形在空间平移而不改变形状", "software_recompute",
               "软件复算：phys-core 0.1.0，$t=0$ 至 $4\\ \\mathrm{s}$，中心时间约一个周期"),
            RF("rf_density_scan", "平均能量密度随行波分量 $\\tau$ 的扫描：实测与理论 $(1+\\tau^2)/2$ 对比", "sweep_or_validation",
               "软件复算与参数扫描：phys-core 0.1.0，21 个 $\\tau$ 值；默认比值 0.9998"),
        ],
        [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}],
        STUDENT_TOOLS,
    ),
    verify={"analytic": "traveling-standing-energy-density", "tolerance": 0.01, "expected_order": 2, "checks": ["analytic", "energy-conservation", "cfl-boundary"]},
)

# 4 -------------------------------------------------------------------------
SPECS["beats-timbre-spectrum"] = dict(
    model_id="beats-timbre-spectrum",
    title="拍与乐器音的时域合成频谱",
    level="standard",
    engine="spectral",
    kp=["拍与差频", "谐波叠加", "音色与频谱包络", "Hann 窗 FFT"],
    params=[
        P("f1", "基音频率 $f_1$", "Hz", 100, 440, 440.0, 1),
        P("beat_hz", "拍频 $\\Delta f$", "Hz", 1, 12, 4.0, 0.1),
        P("harmonics", "谐波数 $K$", "1", 1, 8, 1, 1),
        P("rolloff", "谱衰减指数 $p$", "1", 0.5, 2.5, 1.0, 0.1),
        P("even_gain", "偶次谐波增益 $g_e$", "1", 0, 1, 1.0, 0.05),
        P("duration", "观测时长", "s", 0.5, 2.0, 1.0, 0.25),
    ],
    presets=[
        Pr("pure", "纯双音拍频", {"f1": 440, "beat_hz": 4, "harmonics": 1}, "时域包络周期 $1/\\Delta f=0.25\\ \\mathrm{s}$"),
        Pr("flute", "柔和长笛音色", {"harmonics": 4, "rolloff": 2.0}, "高次谐波快速衰减"),
        Pr("guitar", "明亮拨弦音色", {"harmonics": 8, "rolloff": 0.8}, "高次谐波丰富，频谱质心升高"),
        Pr("clarinet", "近似单簧管奇次谐波", {"harmonics": 7, "rolloff": 1.2, "even_gain": 0.0}, "偶次谐波被抑制"),
        Pr("slow", "慢拍 2 Hz", {"beat_hz": 2.0, "duration": 2.0}, "拍周期变为 0.5 s"),
    ],
    views=["waveform", "spectrum", "timbre"],
    link=linkage(
        ["waveform", "spectrum", "timbre"],
        {
            "f1": ["f_pair", "f_beat"],
            "beat_hz": ["f_pair", "f_beat"],
            "harmonics": ["f_pair"],
            "rolloff": ["f_amp"],
            "even_gain": ["f_amp"],
            "duration": ["f_resolution"],
        },
        ["wave", "rms", "peak1_hz", "peak2_hz"],
    ),
    info=info(
        "两个频率相差 $\\Delta f$ 的谐波梳叠加：基频附近形成拍振，谐波阶数与谱衰减指数决定乐器音色。内核按 8192 Hz 采样，合成时域波形，并用 Hann 窗 FFT 同时读出差拍、基频双峰、谱质心与 Parseval 能量误差。",
        "谐波数为 1 时，包络相邻极小值相隔多少秒？把衰减指数 $p$ 从 0.8 调到 2.0，谱质心与听感明暗怎样变化？为何偶次谐波增益为 0 时，波形仍不等于纯正弦？",
        "观测时长 $T$ 决定频率分辨率 $\\Delta f_{\\mathrm{res}}=1/T$，补零只能插值谱线，不能提高物理分辨本领；高于 Nyquist 频率的谐波会混叠。拍频是两音频率之差，不是平均频率；音色由各谐波相对幅度决定，不是由基频决定。",
        [
            F("f_pair", 1, "x(t)=\\frac{1}{\\sum_{k=1}^{K}a_k}\\sum_{k=1}^{K}a_k\\left[\\sin(2\\pi k f_1t)+\\sin(2\\pi k(f_1+\\Delta f)t)\\right]",
              "两个同相起振的谐波梳，采样率 8192 Hz；第 $k$ 次谐波幅值为 $a_k$", [S("K", "谐波总数", "1"), S("f_1", "较低音的基频", "Hz"), S("\\Delta f", "拍频", "Hz"), S("a_k", "第 k 次谐波幅值", "1")]),
            F("f_amp", 2, "a_k=k^{-p}g_k,\\qquad g_k=\\begin{cases}1,&k\\ \\text{odd}\\\\g_e,&k\\ \\text{even}\\end{cases}",
              "$k=1,\\ldots,K$；$p$ 控制谐波滚降，$g_e=0$ 时只保留奇次谐波", [S("p", "谱衰减指数", "1"), S("g_e", "偶次谐波增益", "1")]),
            F("f_beat", 3, "\\nu_{\\mathrm{beat}}=|\\Delta f|,\\qquad T_{\\mathrm{beat}}=\\frac{1}{|\\Delta f|}",
              "等幅双音、无多谐波时包络严格按此周期起伏；多谐波时各对谐波有各自的拍频", [S("\\nu_{\\mathrm{beat}}", "拍频", "Hz"), S("T_{\\mathrm{beat}}", "拍周期", "s")]),
            F("f_resolution", 4, "\\Delta f_{\\mathrm{res}}=\\frac{1}{T_{\\mathrm{obs}}}",
              "矩形窗的主瓣分辨率量级；Hann 窗会加宽主瓣但压低旁瓣", [S("T_{\\mathrm{obs}}", "观测时长", "s")]),
        ],
        [
            RF("rf_waveform", "纯双音 440 Hz 与 444 Hz 的时域波形及拍频包络($|\\cos(\\pi\\Delta ft)|$ 上界)", "software_recompute",
               "软件复算：phys-core 0.1.0，$f_1=440\\ \\mathrm{Hz}$，$\\Delta f=4\\ \\mathrm{Hz}$，8192 Hz 采样"),
            RF("rf_spectrum", "四种音色的归一化幅度谱：纯音、柔和、明亮与偶次抑制", "software_recompute",
               "软件复算：phys-core 0.1.0，Hann 窗 FFT，基频 440 Hz，拍频 4 Hz"),
            RF("rf_timbre", "谱质心随谱衰减指数 $p$ 的变化($K=8$，基频 440 Hz)", "sweep_or_validation",
               "软件复算与参数扫描：phys-core 0.1.0，$p\\in[0.5,2.5]$"),
        ],
        [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}],
        STUDENT_TOOLS,
    ),
    verify={"analytic": "two-tone-beat-and-parseval", "tolerance": 0.01, "expected_order": 1, "checks": ["analytic", "parseval", "spectrum-peaks"]},
)

# 5 -------------------------------------------------------------------------
SPECS["coupled-pendulums"] = dict(
    model_id="coupled-pendulums",
    title="双自由度耦合摆的拍振与能量交换",
    level="flagship",
    engine="ode-event",
    kp=["双自由度微振动", "弹簧耦合", "简正模", "拍与能量交换", "阻尼"],
    params=[
        P("m", "单摆质量 $m$", "kg", 0.3, 3.0, 1.0, 0.1),
        P("l", "摆长 $l$", "m", 0.3, 1.5, 1.0, 0.05),
        P("k", "弹簧刚度 $k$", "N/m", 0.5, 8.0, 2.0, 0.1),
        P("theta1_deg", "摆 1 初角 $\\theta_{10}$", "°", 0, 30, 20.0, 1),
        P("theta2_deg", "摆 2 初角 $\\theta_{20}$", "°", -30, 30, 0.0, 1),
        P("damping", "阻尼系数 $\\gamma$", "1/s", 0, 0.2, 0.0, 0.005),
        P("t_end", "模拟时长", "s", 4, 30, 12.0, 0.5),
    ],
    presets=[
        Pr("exchange", "默认拍振交换", {"k": 2.0, "theta1_deg": 20, "theta2_deg": 0}),
        Pr("in-phase", "同相简正模", {"theta1_deg": 15, "theta2_deg": 15}, "两摆始终同相，频率为 $\\omega_s$"),
        Pr("anti-phase", "反相简正模", {"theta1_deg": 15, "theta2_deg": -15}, "两摆始终反相，频率为 $\\omega_a$"),
        Pr("strong", "强耦合快速交换", {"k": 6.0, "t_end": 10.0}, "拍周期显著缩短"),
        Pr("damped", "阻尼衰减", {"damping": 0.05, "t_end": 16.0}, "总能量与耗散能之和守恒"),
        Pr("moderate", "中等角度 28°", {"k": 3.0, "theta1_deg": 28, "theta2_deg": 0, "t_end": 20.0}, "在水平投影近似的有效范围内观察非线性失谐"),
    ],
    views=["motion", "exchange", "scan"],
    link=linkage(
        ["motion", "exchange", "scan"],
        {
            "m": ["f_equation", "f_energy", "f_modes"],
            "l": ["f_equation", "f_energy", "f_modes"],
            "k": ["f_equation", "f_energy", "f_modes"],
            "theta1_deg": ["f_initial"],
            "theta2_deg": ["f_initial"],
            "damping": ["f_equation"],
            "t_end": ["f_equation"],
        },
        ["theta1_deg", "theta2_deg", "e1", "e2", "e_spring"],
    ),
    info=info(
        "两个相同摆通过水平投影近似的轻弹簧耦合，构成双自由度系统，参数限制在正负 30 度内以控制与真实斜弹簧的偏差。非线性方程同时包含重力、水平投影弹簧恢复力与可调粘滞阻尼；右侧对比两摆局部能量与弹簧势能，调节刚度 $k$ 可看到拍频与交换周期随耦合增强而缩短。",
        "仅释放摆 1，经过多长时间摆 2 的振幅首次达到最大？$k$ 从 1 N/m 增到 4 N/m，拍周期大约缩短几倍？同相或反相释放时还会发生能量交换吗？",
        "两个摆的局部机械能之和不是常量，还要加上弹簧势能；实际能量在两个摆之间往返，阻尼时总和单调减少。简正模 $\\omega_s$、$\\omega_a$ 只在微振动线性极限下成立，大角度时频率随振幅漂移，能量交换不完全。",
        [
            F("f_equation", 1, "\\ddot\\theta_1+\\frac{g}{l}\\sin\\theta_1+\\frac{k}{m}(\\sin\\theta_1-\\sin\\theta_2)\\cos\\theta_1+2\\gamma\\dot\\theta_1=0",
              "两个相同摆，弹簧在竖直平衡时无形变，耦合项按两摆球的水平投影长度近似；$\\theta_2$ 方程把耦合项反号", [S("\\theta_1", "摆 1 偏角", "rad"), S("m", "单摆质量", "kg"), S("l", "摆长", "m"), S("k", "弹簧刚度", "N/m"), S("\\gamma", "阻尼系数", "1/s")]),
            F("f_energy", 2, "E=\\frac12ml^2(\\dot\\theta_1^2+\\dot\\theta_2^2)+mgl(2-\\cos\\theta_1-\\cos\\theta_2)+\\frac12kl^2(\\sin\\theta_1-\\sin\\theta_2)^2",
              "无阻尼时严格守恒；有阻尼时机械能加累计耗散能守恒", [S("E", "总机械能", "J"), S("\\theta_2", "摆 2 偏角", "rad")]),
            F("f_modes", 3, "\\omega_s=\\sqrt{\\frac{g}{l}},\\qquad \\omega_a=\\sqrt{\\frac{g}{l}+\\frac{2k}{m}},\\qquad T_{\\mathrm{beat}}=\\frac{2\\pi}{\\omega_a-\\omega_s}",
              "仅小角度线性化；$T_{\\mathrm{beat}}$ 是振幅包络完成一次完全交换的时间量级", [S("\\omega_s", "同相简正频率", "rad/s"), S("\\omega_a", "反相简正频率", "rad/s"), S("T_{\\mathrm{beat}}", "线性拍周期", "s")]),
            F("f_initial", 4, "\\theta_1(0)=\\theta_{10},\\quad\\theta_2(0)=\\theta_{20},\\quad\\dot\\theta_1(0)=\\dot\\theta_2(0)=0",
              "从静止释放的四种初始条件组合", [S("\\theta_{10}", "摆 1 初角", "rad"), S("\\theta_{20}", "摆 2 初角", "rad")]),
        ],
        [
            RF("rf_beats", "默认参数下两摆偏角的时间演化：摆 2 从静止达到最大继而回流", "software_recompute",
               "软件复算：phys-core 0.1.0，RK4，$t_{\\mathrm{end}}=12\\ \\mathrm{s}$，最大摆 2 能量比 0.991"),
            RF("rf_energy", "摆 1、摆 2 的局部机械能与弹簧势能占比：总机械能保持水平", "software_recompute",
               "软件复算：phys-core 0.1.0，RK4，$m=l=1$，$k=2\\ \\mathrm{N/m}$，$\\gamma=0$"),
            RF("rf_scan", "弹簧刚度 $k$ 扫描：拍周期与最大能量交换比", "sweep_or_validation",
               "软件复算与参数扫描：phys-core 0.1.0，$k\\in[0.5,8]\\ \\mathrm{N/m}$，$t_{\\mathrm{end}}=40\\ \\mathrm{s}$"),
        ],
        [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}],
        STUDENT_TOOLS,
    ),
    verify={"analytic": "linear-normal-mode-frequencies", "tolerance": 0.01, "expected_order": 4, "checks": ["analytic", "energy-balance", "mode-symmetry"]},
)

# 6 -------------------------------------------------------------------------
SPECS["guitar-string-fd"] = dict(
    model_id="guitar-string-fd",
    title="吉他弦拨弦振动的有限差分模拟：数值色散、能量与音高偏差",
    level="standard",
    engine="grid-field",
    kp=["弦振动的波动方程", "三角拨弦初值", "显式蛙跳有限差分", "数值色散与音高偏差", "离散能量守恒"],
    params=[
        P("tension", "弦张力 $T$", "N", 20, 150, 81.8, 1),
        P("mu", "线密度 $\\mu$", "kg/m", 0.0005, 0.01, 0.004, 0.0005),
        P("length", "有效弦长 $L$", "m", 0.4, 0.8, 0.65, 0.01),
        P("pluck", "拨弦位置 $L_p/L$", "1", 0.1, 0.5, 0.2, 0.01),
        P("courant", "Courant 数 $r$", "1", 0.1, 0.95, 0.55, 0.05),
        P("n_cells", "空间网格数 $N$", "1", 8, 256, 16, 4),
    ],
    presets=[
        Pr("study", "研究默认粗网格", {"n_cells": 16, "courant": 0.55}, "基频约 110 Hz，音高偏低约 1.94 音分"),
        Pr("coarse", "很粗网格 $N=8$", {"n_cells": 8, "courant": 0.5}, "数值色散更强，音高偏差更明显"),
        Pr("fine", "细网格验证", {"n_cells": 96, "courant": 0.9}, "数值色散显著减小，逼近连续弦"),
        Pr("near-limit", "近稳定性边界 $r=0.95$", {"n_cells": 32, "courant": 0.95}, "与 $r=0.55$ 比较 B 类误差"),
        Pr("lower-tension", "低张力松弦", {"tension": 50}, "波速、频率降低，但离散色散仍由 $N,r$ 控制"),
    ],
    views=["string", "pitch", "energy"],
    link=linkage(
        ["string", "pitch", "energy"],
        {
            "tension": ["f_pde", "f_fund"],
            "mu": ["f_pde", "f_fund"],
            "length": ["f_fund"],
            "courant": ["f_dispersion"],
            "n_cells": ["f_dispersion"],
            "pluck": ["f_initial"],
        },
        ["f_target", "f_fund_num", "pitch_theory_cents", "energy_rel_max"],
    ),
    info=info(
        "把吉他弦理想化为两端固定的均匀弦，以 $L/5$ 处的三角拨弦、零初速释放。显式有限差分给出慢动作波形；网格数 $N$ 与 Courant 数 $r$ 控制数值色散，使高次谐波和基频偏低。内核从模拟中点信号做窗谱测频，与离散色散公式对照，并检查离散能量。",
        "只把网格数 $N$ 加倍，基频偏差与高次谐波偏差哪个下降更快？保持 $N$ 不变，把 $r$ 从 0.5 增到 0.95，连续弦极限是否改变？为何网格很粗时听到的音会比理论目标略低？",
        "连续弦的 $f_0=c/(2L)$ 与网格无关；有限差分中相速度随波数变化，造成数值色散。$r\\le1$ 只是稳定性条件，并不是精度保证；$r=1$ 时波动格式在网格点上无色散，但三角拨弦的尖点仍需要足够 $N$ 才能准确采样。能量守恒不能证明频谱准确，二者必须同时检查。",
        [
            F("f_pde", 1, "\\mu\\frac{\\partial^2u}{\\partial t^2}=T\\frac{\\partial^2u}{\\partial x^2},\\qquad c=\\sqrt{\\frac{T}{\\mu}}",
              "理想柔性弦、小振幅横波、无阻尼；固定端 $u(0,t)=u(L,t)=0$", [S("T", "弦张力", "N"), S("\\mu", "线密度", "kg/m"), S("u", "横向位移", "m")]),
            F("f_fund", 2, "f_0=\\frac{1}{2L}\\sqrt{\\frac{T}{\\mu}}",
              "连续极限的基频；实际可调参数还决定网格精度", [S("L", "有效弦长", "m"), S("f_0", "连续弦基频", "Hz")]),
            F("f_initial", 3, "u_i^0=A\\begin{cases}i/p,&i\\le p\\\\ (N-i)/(N-p),&i>p\\end{cases},\\qquad p=\\mathrm{round}(L_pN/L)",
              "三角拨弦初值，$u_0^0=u_N^0=0$，初始速度为零", [S("A", "拨弦振幅", "m"), S("p", "拨弦节点序号", "1")]),
            F("f_dispersion", 4, "\\frac{f_1^{\\mathrm{num}}}{f_0}=\\frac{\\arcsin(r\\sin\\frac{\\pi}{2N})}{r\\sin\\frac{\\pi}{2N}},\\qquad r=\\frac{c\\Delta t}{\\Delta x}",
              "蛙跳格式的离散色散关系；这里取基频 $n=1$，一般第 $n$ 阶把 $\\pi/2N$ 换为 $n\\pi/2N$", [S("N", "空间网格数", "1"), S("r", "Courant 数", "1"), S("f_1^{\\mathrm{num}}", "数值基频", "Hz")]),
        ],
        [
            RF("rf_frames", "默认粗网格 $N=16,r=0.55$ 的拨弦波形快照：初始三角位形与演化", "software_recompute",
               "软件复算：phys-core 0.1.0，蛙跳有限差分，$L=0.65\\ \\mathrm{m}$，$T=81.8\\ \\mathrm{N}$，$\\mu=4\\ \\mathrm{g/m}$"),
            RF("rf_pitch_scan", "基频音高偏差随网格数 $N$ 的变化：$r=0.5,0.7,0.9$ 的离散色散理论", "sweep_or_validation",
               "软件复算与解析公式扫描：phys-core 0.1.0，$N=8\\ldots128$"),
            RF("rf_energy", "默认粗网格的离散总能量与初始能量之比：长时间守恒", "software_recompute",
               "软件复算：phys-core 0.1.0，蛙跳格式辛结构，能量相对漂移小于 $10^{-12}$"),
        ],
        [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}],
        STUDENT_TOOLS,
    ),
    verify={"analytic": "discrete-dispersion-relation", "tolerance": 0.01, "expected_order": 2, "checks": ["analytic", "energy-conservation", "pitch-measurement"]},
)

# 7 -------------------------------------------------------------------------
SPECS["large-angle-pendulum"] = dict(
    model_id="large-angle-pendulum",
    title="大角度单摆非线性振动的RK4数值模拟：周期修正与能量守恒验证",
    level="standard",
    engine="ode-event",
    kp=["非线性单摆方程", "有限振幅周期", "椭圆积分", "RK4 数值积分", "机械能守恒"],
    params=[
        P("length", "摆长 $l$", "m", 0.2, 2.0, 1.0, 0.05),
        P("theta0_deg", "初始摆角 $\\theta_0$", "°", 3, 179, 120.0, 1),
        P("t_end", "模拟时长", "s", 20, 40, 25.0, 1),
    ],
    presets=[
        Pr("large120", "默认大角度 $120^\\circ$", {"theta0_deg": 120}, "周期比约 1.373"),
        Pr("small", "小角度准简谐 $10^\\circ$", {"theta0_deg": 10}, "周期接近 $T_0$"),
        Pr("medium", "中角度 $60^\\circ$", {"theta0_deg": 60}, "周期修正约 7.3%"),
        Pr("near-separatrix", "近分界线 $170^\\circ$", {"theta0_deg": 170}, "周期显著拉长，能量仍守恒"),
        Pr("short", "短摆 $l=0.4\\ \\mathrm{m}$", {"length": 0.4, "theta0_deg": 120}, "频率约放大 $\\sqrt{2.5}$ 倍"),
    ],
    views=["motion", "phase", "energy"],
    link=linkage(
        ["motion", "phase", "energy"],
        {
            "length": ["f_eom", "f_small", "f_elliptic"],
            "theta0_deg": ["f_elliptic", "f_series"],
        },
        ["theta", "omega", "period_num", "energy_norm"],
    ),
    info=info(
        "从静止释放有限振幅单摆，用四阶 Runge–Kutta 积分 $\\ddot\\theta+(g/l)\\sin\\theta=0$。内核通过过零插值估计实际周期，并与小角周期、第一类完全椭圆积分精确周期和级数展开对照；同时监测归一化机械能是否守恒。",
        "摆角从 $10^\\circ$ 增到 $120^\\circ$，周期比从多少变到多少？$170^\\circ$ 时还能用 $1+\\theta_0^2/16$ 近似吗？RK4 的误差会让能量单调漂移吗？",
        "大角度时 $\\sin\\theta\\ne\\theta$，周期不再与振幅无关；小角近似和低阶级数在大振幅下失效，但能量守恒仍成立。数值周期是从有限时长轨迹估计的，RK4 的离散能量误差会随时间累积，需比较相对漂移而非要求逐位不变。",
        [
            F("f_eom", 1, "\\ddot\\theta+\\frac{g}{l}\\sin\\theta=0",
              "理想单摆：无阻尼、无驱动力、固定支点、摆杆无质量；从静止释放", [S("\\theta", "摆角", "rad"), S("g", "重力加速度", "m/s²"), S("l", "摆长", "m")]),
            F("f_small", 2, "T_0=2\\pi\\sqrt{\\frac{l}{g}}",
              "仅小角度线性化 $\\sin\\theta\\approx\\theta$ 时的周期", [S("T_0", "小角周期", "s")]),
            F("f_elliptic", 3, "T=4\\sqrt{\\frac{l}{g}}\\,K\\!\\left(\\sin\\frac{\\theta_0}{2}\\right)",
              "零初速有限振幅的精确周期；$K(k)$ 为第一类完全椭圆积分", [S("\\theta_0", "初始摆角", "rad"), S("K(k)", "第一类完全椭圆积分", "1")]),
            F("f_series", 4, "T\\simeq T_0\\left(1+\\frac{\\theta_0^2}{16}+\\frac{11\\theta_0^4}{3072}\\right)",
              "小至中等摆角的两项幂级数近似；$\\theta_0$ 以弧度代入，大角度时不适用", [S("\\theta_0", "初始摆角", "rad")]),
        ],
        [
            RF("rf_waveforms", "不同初始摆角的角位移—时间曲线：振幅越大周期越长", "software_recompute",
               "软件复算：phys-core 0.1.0，RK4，$\\theta_0=10^\\circ,60^\\circ,120^\\circ,170^\\circ$，$l=1\\ \\mathrm{m}$"),
            RF("rf_period_scan", "周期比随初始摆角的变化：RK4 实测、椭圆积分与级数展开", "sweep_or_validation",
               "软件复算与参数扫描：phys-core 0.1.0，$\\theta_0=3^\\circ\\ldots179^\\circ$"),
            RF("rf_energy", "默认 $120^\\circ$ 单摆的归一化机械能误差随时间的变化", "software_recompute",
               "软件复算：phys-core 0.1.0，RK4；能量相对漂移量级 $10^{-13}$"),
        ],
        [{"class": "西安航空学院", "name": "西安航空学院学生", "role": "模型与结果图"}],
        STUDENT_TOOLS,
    ),
    verify={"analytic": "elliptic-integral-period", "tolerance": 0.01, "expected_order": 4, "checks": ["analytic", "energy-conservation", "period-measurement"]},
)


def main():
    with TOPICS.open(encoding="utf-8-sig", newline="") as f:
        by_title = {r["title"]: r for r in csv.DictReader(f)}
    assert len(SPECS) == 7
    for sid, spec in SPECS.items():
        topic = by_title.get(spec["title"])
        if topic is None:
            raise SystemExit(f"title missing from planning CSV: {spec['title']}")
        assert int(topic["chapter_id"]) == 2, (sid, topic["chapter_id"])
        manifest = {
            "schema_version": "0.1",
            "id": sid,
            "model_id": spec["model_id"],
            "title": spec["title"],
            "chapter_id": 2,
            "chapter": topic["chapter"],
            "track": topic["track"],
            "level": topic["level"] == "旗舰" and "flagship" or "standard",
            "knowledge_points": spec["kp"],
            "engine": spec["engine"],
            "params": spec["params"],
            "presets": spec["presets"],
            "views": spec["views"],
            "linkage": spec["link"],
            "info": spec["info"],
            "verification": spec["verify"],
            "teaching": {"quiz": True},
            "reviewed": True,
        }
        out = OUT / f"{sid}.json"
        out.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("wrote", out.relative_to(BASE))


if __name__ == "__main__":
    main()
