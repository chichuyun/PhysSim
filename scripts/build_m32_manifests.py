# -*- coding: utf-8 -*-
"""Build the five Chapter-5 M3.2 manifests."""
from __future__ import annotations
import csv, json
from pathlib import Path
BASE = Path(__file__).resolve().parent.parent
TOPICS = BASE / "项目文档/data/simulation_topics.csv"
OUT = BASE / "content/simulations"
IMPL = ["phys-core 0.1.0", "Tauri 2.13.1", "Svelte 5.45", "Canvas 2D"]
ST = "原文自报 AI 工具(任课教师按原论文核对登记)"
def P(k,l,u,mi,ma,d,s): return {"key":k,"label":l,"unit":u,"min":mi,"max":ma,"default":d,"step":s}
def Pr(i,l,p,d=None):
    x={"id":i,"label":l,"params":p}
    if d: x["description"]=d
    return x
def S(s,m,u=None):
    x={"symbol":s,"meaning":m}
    if u: x["unit"]=u
    return x
def F(i,n,l,c,ss): return {"id":i,"no":n,"latex":l,"condition":c,"symbols":ss}
def RF(i,c,k,s): return {"id":i,"caption":c,"kind":k,"source":s}
def L(cv,pf,ro): return {"cursor_views":cv,"param_formulas":pf,"param_readouts":ro,"ghost":True}
def I(su,pr,pi,fo,fi,cr): return {"summary":su,"predict":pr,"pitfall":pi,"formulas":fo,"result_figures":fi,"credits":cr,"tools":{"student_reported":[ST],"implementation":IMPL}}
SPECS={}
SPECS["carrying-loop-solenoid"]=dict(title="载流圆环与螺线管磁场",engine="grid-field",
 kp=["毕奥-萨伐尔定律","载流圆环磁场","有限长螺线管","磁场叠加与理想近似"],
 params=[P("current_a","电流 $I$","A",1,100,10,1),P("loop_radius_mm","圆环半径 $R$","mm",5,100,30,1),P("solenoid_length_mm","螺线管长度 $L$","mm",20,300,100,10),P("turns","螺线管匝数 $N$","匝",5,100,20,1),P("axis_samples","轴线采样点数","个",101,501,201,10),P("grid_n","二维场图每边点数","个",21,61,41,2)],
 presets=[Pr("default","默认圆环 R=30 mm，螺线管 100 mm/20 匝",{"current_a":10,"loop_radius_mm":30,"solenoid_length_mm":100,"turns":20,"axis_samples":201,"grid_n":41}),Pr("short","短螺线管 50 mm",{"solenoid_length_mm":50}),Pr("turns40","加倍匝数 40",{"turns":40}),Pr("big-loop","更大圆环 50 mm",{"loop_radius_mm":50}),Pr("strong","电流增大至 20 A",{"current_a":20}),Pr("long","长螺线管 200 mm",{"solenoid_length_mm":200})],
 views=["loop","solenoid","map"],
 link=L(["loop","solenoid","map"],{"current_a":["f_biot","f_axis","f_ideal"],"loop_radius_mm":["f_axis"],"solenoid_length_mm":["f_ideal"],"turns":["f_ideal"]},["loop_center_bz_t","solenoid_center_bz_t","solenoid_ideal_bz_t","loop_center_quadrature_rel_error"]),
 info=I("用毕奥-萨伐尔定律对载流圆环作方位角积分，得到子午面上的磁场分布与轴线上解析公式；再叠加有限长螺线管的 N 个同轴圆环，与理想长螺线管 $B=\\mu_0NI/L$ 对照。",
 "圆环中心磁场与半径、电流怎样标度？螺线管长度增大时中心场怎样接近理想值？轴线上远离圆环时为什么按 $1/z^3$ 衰减？",
 "圆环轴线上磁场公式只适用于轴线，离轴子午面必须做数值积分。有限长螺线管轴线上中心场低于理想长螺线管；增加匝数同时保持长度固定会改变实际匝密度而非任意缩放。图示磁场模不含方向；中心场和理想值差约14.2%属于有限长度效应，不是数值错误。",
 [F("f_biot",1,"d\\vec B=\\frac{\\mu_0 I}{4\\pi}\\frac{d\\vec l\\times(\\vec r-\\vec r')}{|\\vec r-\\vec r'|^3}","真空中的稳恒电流元；沿圆环对 dl 积分", [S("I","圆环电流","A")]),
  F("f_axis",2,"B_z(z)=\\frac{\\mu_0IR^2}{2(R^2+z^2)^{3/2}}","圆环轴线上磁场，z 从环心起算；远场趋于磁偶极子公式", [S("R","圆环半径","m"),S("z","轴向坐标","m")]),
  F("f_ideal",3,"B_{\\rm ideal}=\\mu_0\\frac{N}{L}I","理想长螺线管内部均匀磁场近似；本软件同时返回有限长逐匝叠加值", [S("N","匝数","1"),S("L","螺线管长度","m")])],
 [RF("rf_loop_axis","载流圆环轴线上磁场：中心强、两侧对称衰减","software_recompute","软件复算：phys-core 0.1.0，254 μT 中心，数值与解析误差 6.5e-16"),RF("rf_loop_map","载流圆环子午面磁场模场分布热图","software_recompute","软件复算：phys-core 0.1.0，41×41 网格 Biot–Savart 积分"),RF("rf_solenoid_axis","有限长螺线管轴线磁场与理想长螺线管基准","software_recompute","软件复算：phys-core 0.1.0，20 匝，有限中心 2.156 mT 对理想 2.513 mT")],
 [{"class":"西安航空学院","name":"西安航空学院学生","role":"模型与结果图"}]),
 verify={"analytic":"biot-savart-loop-and-solenoid","tolerance":0.05,"checks":["loop-center","axis-symmetry","solenoid-scaling","determinism"]})
SPECS["cyclotron-helix"]=dict(title="带电粒子回旋与螺旋运动",engine="ode-event",
 kp=["洛伦兹力","回旋半径与回旋周期","螺旋运动与螺距","能量守恒"],
 params=[P("field_t","磁场 $B$","T",.01,1,.1,.01),P("v_perp_1e6","垂直速度 $v_\\perp$","10^6 m/s",.05,1,.1,.01),P("v_parallel_1e6","平行速度 $v_\\parallel$","10^6 m/s",-.5,.5,.03,.01),P("turns","回旋圈数","圈",1,10,5,1),P("steps_per_turn","每圈 RK4 步数","步",100,1000,400,50)],
 presets=[Pr("default","默认质子 0.1 T，$v_\\perp=0.1\\times10^6$ m/s",{"field_t":.1,"v_perp_1e6":.1,"v_parallel_1e6":.03,"turns":5,"steps_per_turn":400}),Pr("fast", "更大垂直速度",{"v_perp_1e6":.2}),Pr("back", "反向轴向速度",{"v_parallel_1e6":-.1}),Pr("more-turns", "10 圈",{"turns":10}),Pr("fine", "每圈 800 步",{"steps_per_turn":800}),Pr("weak-field", "较弱磁场 0.05 T",{"field_t":.05})],
 views=["helix","circle","scan"],
 link=L(["helix","circle","scan"],{"field_t":["f_radius","f_period","f_pitch"],"v_perp_1e6":["f_radius"],"v_parallel_1e6":["f_pitch"]},["radius_mm","period_ns","pitch_mm","energy_drift_rel"]),
 info=I("固定质子电荷与质量，均匀磁场沿 z 方向。由洛伦兹力方程用四阶 Runge–Kutta 推进初速度，分别合成二维圆形回旋和带轴向漂移的螺旋轨迹；解析计算拉莫尔半径、回旋周期和螺距，并扫描垂直速度验证半径线性、周期不变。",
 "磁场加倍时回旋半径与周期各怎样变？垂直速度增大时周期是否改变？轴向速度从 0 变为负值，螺旋是左旋还是右旋、螺距符号怎样？",
 "本模型固定为正电荷质子，电子会反向旋转且半径小1836倍；不包含相对论效应，仅当速度远小于光速时用经典回旋频率。均匀磁场没有电场与辐射阻尼，RK4 仅引入很小数值能量漂移。螺旋的“半径”指横截面圆半径，不是螺距；轴向速度为0时退化为圆而不是螺旋。",
 [F("f_radius",1,"r=\\frac{mv_\\perp}{qB}","非相对论洛伦兹力；垂直于磁场的速度分量决定回旋半径", [S("B","磁感应强度","T"),S("v_\\perp","垂直速度","m/s")]),
  F("f_period",2,"T_c=\\frac{2\\pi m}{qB}","回旋周期与速度无关；$q$ 为质子电荷", [S("T_c","回旋周期","s")]),
  F("f_pitch",3,"p=v_\\parallel T_c","螺旋每圈沿磁场方向的位移(螺距)", [S("v_\\parallel","平行速度","m/s"),S("p","螺距","m")])],
 [RF("rf_helix3d","质子均匀磁场中的三维螺旋轨迹","software_recompute","软件复算：phys-core 0.1.0，RK4，默认 5 圈，400 步/圈"),RF("rf_circle","螺旋轨迹的 x–y 投影为拉莫尔圆","software_recompute","软件复算：phys-core 0.1.0，半径 10.440 mm"),RF("rf_scan","回旋半径随垂直速度线性增大、周期不变","sweep_or_validation","软件复算与解析对照：phys-core 0.1.0，9 个速度点")],
 [{"class":"西安航空学院","name":"西安航空学院学生","role":"模型与结果图"}]),
 verify={"analytic":"uniform-b-cyclotron","tolerance":0.02,"checks":["radius-period","energy-drift","pitch","determinism"]})
SPECS["magnetic-mirror"]=dict(title="磁偶极子与磁镜约束",engine="ode-event",
 kp=["磁镜场位形","损失锥","磁矩绝热不变量","带电粒子反弹"],
 params=[P("b0_t","中心磁场 $B_0$","T",.01,.5,.05,.01),P("mirror_ratio","镜比 $R_m$","1",2,8,4,.5),P("length_mm","镜场特征长度 $L$","mm",50,200,100,10),P("pitch_angle_deg","投掷角 $\\theta_0$","°",10,85,60,5),P("speed_1e5_m_s","总速度","10^5 m/s",.05,1,.2,.05),P("duration_us","积分时长","μs",5,100,30,5),P("steps_per_gyro","每回旋周期步数","步",40,200,100,10)],
 presets=[Pr("default","默认 $R_m=4$，θ0=60°",{"b0_t":.05,"mirror_ratio":4,"length_mm":100,"pitch_angle_deg":60,"speed_1e5_m_s":.2,"duration_us":30,"steps_per_gyro":100}),Pr("passing","损失锥内 θ0=15°",{"pitch_angle_deg":15}, "粒子可能穿出磁镜"),Pr("strong-mirror","更强镜比 8",{"mirror_ratio":8}),Pr("slow","较慢粒子",{"speed_1e5_m_s":.1}),Pr("longer","更长积分 60 μs",{"duration_us":60}),Pr("finer","每回旋 200 步",{"steps_per_gyro":200})],
 views=["orbit","axis","loss_cone"],
 link=L(["orbit","axis","loss_cone"],{"b0_t":["f_axis","f_mirror_field"],"mirror_ratio":["f_axis","f_loss","f_mirror_field"],"length_mm":["f_axis"],"pitch_angle_deg":["f_loss","f_mirror_field"],"speed_1e5_m_s":["f_mu"]},["trapped","mirror_z_mm","mu_drift_rel","energy_drift_rel"]),
 info=I("采用近轴磁镜模型 $B_z(z)=B_0[1+(R_m-1)(z/L)^2]$，由 $\\nabla\\cdot\\vec B=0$ 取径向分量 $B_r=-r\\,dB_z/(2dz)$。质子以投掷角 θ0 从中心出发，用 RK4 积分三维洛伦兹力；(r,z) 轨迹显示回旋和反弹。比较理论损失锥、由 $\\sin^2θ_c=1/R_m$ 预测的镜点、绝热磁矩漂移与能量漂移。",
 "镜比从4增到8时损失锥角和镜点位置怎样变？为什么小投掷角粒子容易从两端逃逸？若粒子在镜点仍有轴向速度，损失锥判断是否可信？",
 "损失锥公式 $\\sin^2θ_c=1/R_m$ 假设中心场最小、投掷角在均匀中心区定义且粒子绝热运动。默认轨迹是质子而非电子的近轴模型；真实线圈磁场需椭圆积分，本模型只用于展示磁镜基本机制。投掷角越大越容易被捕获；磁矩 $\\mu=mv_\\perp^2/(2B)$ 在弱梯度下近似守恒，但在损失锥边界附近或强梯度下漂移增大。",
 [F("f_axis",1,"B_z(z)=B_0\\left[1+(R_m-1)(z/L)^2\\right]","近轴磁镜场；$z=0$ 为中部弱场，$|z|=L$ 达到鞍点场强 $R_mB_0$", [S("B_0","中心磁场","T"),S("R_m","镜比","1"),S("L","镜场特征长度","m")]),
  F("f_loss",2,"\\sin^2\\theta_c=\\frac{1}{R_m}","损失锥边界投掷角；$\\theta_0>\\theta_c$ 的粒子被反射，$\\theta_0<\\theta_c$ 的粒子可逃逸(近似)", [S("\\theta_c","损失锥半角","rad"),S("\\theta_0","中心投掷角","rad")]),
  F("f_mirror_field",3,"B_{\\rm mirror}=\\frac{B_0}{\\sin^2\\theta_0}","由磁矩守恒估计的镜点场强；相应 $z$ 由场位形反解", [S("B_{\\rm mirror}","镜点磁场","T")]),
  F("f_mu",4,"\\mu=\\frac{mv_\\perp^2}{2B},\\qquad M=m(v_\\parallel^2+v_\\perp^2)/2","绝热磁矩不变量与质子动能；$M$ 应近似守恒，$\\mu$ 在绝热区近似守恒", [S("\\mu","磁矩","J/T")])],
 [RF("rf_orbit","磁镜中质子的回旋—反弹轨迹：$z$ 方向在镜点反向","software_recompute","软件复算：phys-core 0.1.0，RK4，默认 30 μs，100 步/回旋"),RF("rf_axis","磁镜轴线上磁场：中间弱、两端强，镜比4","software_recompute","软件复算：phys-core 0.1.0；中心50 mT，镜端200 mT"),RF("rf_loss_cone","投掷角与最大轴向位移：30°损失锥边界","sweep_or_validation","软件复算与解析对照：phys-core 0.1.0，12 个投掷角")],
 [{"class":"西安航空学院","name":"西安航空学院学生","role":"模型与结果图"}]),
 verify={"analytic":"paraxial-magnetic-mirror-loss-cone","tolerance":0.04,"checks":["loss-cone","mirror-point","energy-conservation","adiabatic-mu"]})
SPECS["conductor-frame-braking"]=dict(title="导体框进出磁场的制动",engine="ode-event",
 kp=["法拉第电磁感应","楞次定律与安培阻力","动生电动势","RL 电路与自感","能量守恒"],
 params=[P("field_t","磁感应强度 $B$","T",.05,2,.5,.05),P("side_mm","方框边长 $l$","mm",20,200,100,5),P("mass_kg","方框质量 $m$","kg",.005,.1,.02,.005),P("resistance_ohm","总电阻 $R$","Ω",.002,1,.01,.002),P("inductance_h","自感 $L$","H",.00001,.01,.0001,.00005),P("field_length_mm","磁场区长度 $d$","mm",100,800,300,20),P("speed_m_s","初速度 $v_0$","m/s",.5,10,3,.5),P("initial_offset_mm","初始左边界位置","mm",-300,0,-50,5)],
 presets=[Pr("default","默认 3 m/s 进入 0.5 T 磁场",{"field_t":.5,"side_mm":100,"mass_kg":.02,"resistance_ohm":.01,"inductance_h":.0001,"field_length_mm":300,"speed_m_s":3,"initial_offset_mm":-50}),Pr("strong","更强磁场 1.0 T",{"field_t":1}),Pr("low-r","更低电阻 0.003 Ω",{"resistance_ohm":.003}),Pr("inductance","更大自感 0.001 H",{"inductance_h":.001}),Pr("slow","初速 2 m/s",{"speed_m_s":2}),Pr("long-field","更长磁场区 500 mm",{"field_length_mm":500})],
 views=["motion","circuit","energy"],
 link=L(["motion","circuit","energy"],{"field_t":["f_emf","f_force","f_circuit"],"side_mm":["f_emf","f_force"],"mass_kg":["f_force"],"resistance_ohm":["f_circuit"],"inductance_h":["f_circuit"],"speed_m_s":["f_emf","f_force"]},["final_v_m_s","peak_current_a","exited_field","energy_balance_rel_error"]),
 info=I("边长 l、质量 m、电阻 R、自感 L 的方形导体框从无场区沿 x 方向进入宽 d 的匀强磁场区。框与磁场重叠长度决定外磁通 Φ=Bl\\,overlap(x)。由法拉第定律得动生电动势 ε=-dΦ/dt，列 RL 方程 L di/dt=ε-Ri；安培力 F=i\\,dΦ/dx 反作用于速度，积分三阶段运动并核对初动能=末动能+磁场能+焦耳热。",
 "为什么导体框完全在均匀磁场内时电流会按 L/R 衰减而没有持续驱动力？增大电阻或自感会怎样改变制动？进入和离开阶段感生电流方向为何相反，但安培力都阻碍运动？",
 "本模型仅一个集总电流回路，假设磁场边界理想突变、线框刚性且忽略辐射与温升改变电阻。进入/离开时只有一竖边在磁场内，完全进入后磁通不变，但因自感电流不会立刻消失；若初速不足以穿出，会在离开段中途停下。方程在边界重叠处用光滑数值导数近似，极小尺度存在边界离散误差。",
 [F("f_emf",1,"\\varepsilon=-\\frac{d\\Phi}{dt}=-Blv\\,s(x),\\qquad \\Phi=Bl\\,\\mathrm{overlap}(x)","仅在框边跨过磁场边界时；s(x)=d overlap/dx=±1 进入/离开，完全在磁场内 s=0", [S("B","磁感应强度","T"),S("l","方框边长","m"),S("v","速度","m/s")]),
  F("f_circuit",2,"L\\frac{di}{dt}+Ri=\\varepsilon","一匝闭合回路自感与电阻；初始电流为0", [S("L","自感","H"),S("i","感生电流","A"),S("R","电阻","Ω")]),
  F("f_force",3,"m\\frac{dv}{dt}=iBl\\,s(x),\\qquad x<0\\ \\text{或}\\ x+l>d\\ \\text{时}\\ s\\ne0","楞次定律：安培力方向始终与相对运动相反；完全进入后净磁力为0", [S("m","方框质量","kg")]),
  F("f_energy",4,"\\frac12mv_0^2=\\frac12mv^2+\\frac12Li^2+\\int_0^{t}R i^2\\,dt","能量守恒；数值积分同时累计焦耳热，报告相对闭合误差", [S("v_0","初速度","m/s")])],
 [RF("rf_position","导体框进入、完全在磁场内与离开三阶段的位置—时间曲线","software_recompute","软件复算：phys-core 0.1.0，RK4 3000 步，自感 0.1 mH"),RF("rf_velocity","导体框受安培阻力减速，离开磁场后速度平台","software_recompute","软件复算：phys-core 0.1.0，初速3 m/s，末速约1.65 m/s"),RF("rf_current","感生电流随进入/离开反向，完全在磁场内按 L/R 衰减","software_recompute","软件复算：phys-core 0.1.0，峰值约11.6 A")],
 [{"class":"西安航空学院","name":"西安航空学院学生","role":"模型与结果图"}]),
 verify={"analytic":"lumped-rl-frame-energy-balance","tolerance":0.01,"checks":["lorentz-braking","rl-current","energy-balance","determinism"]})
SPECS["eddy-em-electromagnet"]=dict(title="电磁铁励磁与涡流磁扩散",engine="grid-field",
 kp=["RL 励磁暂态","安培环路定理与气隙磁场","法拉第定律","趋肤效应与磁扩散","涡流损耗"],
 params=[P("voltage_v","励磁电压 $U$","V",1,50,8,.5),P("turns","匝数 $N$","匝",50,500,200,10),P("resistance_ohm","电阻 $R$","Ω",.5,20,2,.5),P("inductance_h","电感 $L$","H",.01,1,.05,.01),P("gap_mm","气隙 $g$","mm",.5,10,1,.5),P("sigma_ms_m","电导率 $\\sigma$","MS/m",5,60,35,5),P("thickness_mm","铝板厚度 $d$","mm",.5,10,2,.5),P("frequency_hz","表面磁场频率 $f$","Hz",50,20000,10000,500)],
 presets=[Pr("default","默认 8 V 励磁、10 kHz 铝板",{"voltage_v":8,"turns":200,"resistance_ohm":2,"inductance_h":.05,"gap_mm":1,"sigma_ms_m":35,"thickness_mm":2,"frequency_hz":10000}),Pr("higher-voltage","励磁 16 V",{"voltage_v":16}),Pr("lower-frequency","5 kHz",{"frequency_hz":5000}),Pr("higher-frequency","20 kHz",{"frequency_hz":20000}),Pr("thicker","4 mm 铝板",{"thickness_mm":4}),Pr("higher-sigma","更高电导率 50 MS/m",{"sigma_ms_m":50}),Pr("lower-inductance","电感减半 0.025 H",{"inductance_h":.025})],
 views=["excitation","diffusion","loss"],
 link=L(["excitation","diffusion","loss"],{"voltage_v":["f_rl","f_gap"],"turns":["f_gap"],"resistance_ohm":["f_rl"],"inductance_h":["f_rl"],"gap_mm":["f_gap"],"sigma_ms_m":["f_skin","f_diff"],"thickness_mm":["f_diff"],"frequency_hz":["f_skin","f_diff"]},["current_ss_a","time_constant_s","shielding_factor","power_per_area_w_m2"]),
 info=I("第一部分是电磁铁 RL 励磁：电压 U 加在电阻 R、电感 L 的线圈上，i(t)=U/R[1-exp(-Rt/L)]，气隙磁场近似 B=μ0Ni/(2g)。第二部分是频率为 f 的表面交变磁场向厚度 d 的铝板内部扩散，用复数扩散解 B(z)=B_s cosh(kz)/cosh(kd/2)、k=(1+i)/δ 计算场、涡流密度、相位滞后与单位面积损耗。",
 "励磁电压增大时电流、磁场和最终磁能怎样变化？频率升高时趋肤深度、板中心场和涡流损耗分别怎样变化？铝板增厚时屏蔽是增强还是减弱？",
 "电磁铁模型是集总 RL 加两气隙近似，没有铁芯磁滞、饱和、漏磁与气隙边缘场。扩散部分是线性均质无限大平板的一维谐波解，铝磁导率取真空；B 表示与板面平行的切向磁感应强度，边界两侧同为 B_s。默认 2 mm 板在 10 kHz 下 δ=0.851 mm，中心场仍为表面的66%，不是完全屏蔽。涡流损耗为时间平均，未包含温升、非线性电导率或相邻结构。",
 [F("f_rl",1,"L\\frac{di}{dt}+Ri=U,\\quad i(t)=\\frac{U}{R}(1-e^{-Rt/L}),\\quad \\tau=\\frac{L}{R}","电磁铁线圈 RL 一阶电路，初始电流为0", [S("U","励磁电压","V"),S("R","电阻","Ω"),S("L","电感","H")]),
  F("f_gap",2,"B_{\\rm gap}\\simeq\\frac{\\mu_0 N i}{2g}","忽略铁芯磁阻与漏磁，按两处气隙近似；N 为匝数，g 为单处气隙长度", [S("N","匝数","1"),S("g","气隙长度","m")]),
  F("f_skin",3,"\\delta=\\sqrt{\\frac{1}{\\pi f\\mu_0\\sigma}}","良导体准静态近似趋肤深度", [S("f","频率","Hz"),S("\\sigma","电导率","S/m")]),
  F("f_diff",4,"B(z)=B_s\\frac{\\cosh(kz)}{\\cosh(kd/2)},\\qquad k=\\frac{1+i}{\\delta}","线性均质平板的一维谐波磁扩散解；板中心 z=0，表面 z=±d/2 固定为同相位 B_s", [S("d","板厚度","m"),S("B_s","表面磁场幅值","T")])],
 [RF("rf_rl","RL 励磁电流随时间的暂态：时间常数 τ=L/R=25 ms","software_recompute","软件复算：phys-core 0.1.0，默认 8 V，稳态 4 A；5τ 后误差约0.67%"),RF("rf_diffusion","10 kHz 下铝板内磁场幅值与涡流密度向中心扩散","software_recompute","软件复算：phys-core 0.1.0，δ=0.851 mm，中心场比0.660"),RF("rf_frequency","频率升高使屏蔽增强、涡流损耗增大","sweep_or_validation","软件复算与扫描：phys-core 0.1.0，500 Hz 到 20 kHz 六个频率点")],
 [{"class":"西安航空学院","name":"西安航空学院学生","role":"模型与结果图"}]),
 verify={"analytic":"rl-electromagnet-and-eddy-diffusion","tolerance":0.03,"checks":["rl-time-constant","skin-depth","shielding-monotonic","determinism"]})
def main():
    with TOPICS.open(encoding="utf-8-sig",newline="") as fh: rows=list(csv.DictReader(fh))
    by={r["title"]:r for r in rows}
    for sid,spec in SPECS.items():
        t=by[spec["title"]]; assert int(t["chapter_id"])==5
        m={"schema_version":"0.1","id":sid,"model_id":sid,"title":spec["title"],"chapter_id":5,"chapter":t["chapter"],"track":t["track"],"level":"flagship" if t["level"]=="旗舰" else "standard","knowledge_points":spec["kp"],"engine":spec["engine"],"params":spec["params"],"presets":spec["presets"],"views":spec["views"],"linkage":spec["link"],"info":spec["info"],"verification":spec["verify"],"teaching":{"quiz":True},"reviewed":True}
        (OUT/f"{sid}.json").write_text(json.dumps(m,ensure_ascii=False,indent=2)+"\n",encoding="utf-8"); print("wrote",sid)
if __name__=="__main__": main()
