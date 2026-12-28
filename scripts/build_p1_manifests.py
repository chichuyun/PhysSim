# -*- coding: utf-8 -*-
"""Build all thirteen Chapter-7 P.1 manifests."""
from __future__ import annotations
import csv,json
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent;TOP=ROOT/"项目文档/data/simulation_topics.csv";OUT=ROOT/"content/simulations"
IMPL=["phys-core 0.1.0","Tauri 2.13.1","Svelte 5.45","Canvas 2D"];ST="原文自报 AI 工具(任课教师按原论文核对登记)";TT="任课教师题库题，无学生自报 AI 工具(任课教师自研)"
CC=[{"class":"任课教师","name":"任课教师","role":"模型与验证"}]
def P(k,l,u,mi,ma,d,s):return{"key":k,"label":l,"unit":u,"min":mi,"max":ma,"default":d,"step":s}
def Pr(i,l,p):return{"id":i,"label":l,"params":p}
def S(s,m,u=None):
 x={"symbol":s,"meaning":m}
 if u:x["unit"]=u
 return x
def F(i,n,l,c,ss):return{"id":i,"no":n,"latex":l,"condition":c,"symbols":ss}
def RF(i,c):return{"id":i,"caption":c,"kind":"software_recompute","source":"软件复算：phys-core 0.1.0，默认参数，详见 data/p1_verification.json"}
def L(cv,pf,ro):return{"cursor_views":cv,"param_formulas":pf,"param_readouts":ro,"ghost":True}
def I(su,pr,pi,fo,fi,cr,tool=ST):return{"summary":su,"predict":pr,"pitfall":pi,"formulas":fo,"result_figures":fi,"credits":cr,"tools":{"student_reported":[tool],"implementation":IMPL}}
M={}
M["sech2-wavepacket-tunneling"]=dict(title="sech²势垒中电子波包的隧穿：透射率、分裂与参数敏感性",engine="spectral",kp=["含时薛定谔方程","sech²势垒","波包分裂","隧穿参数敏感性"],
params=[P("energy_ev","波包平均动能 $E_0$","eV",.05,2,.5,.05),P("barrier_ev","势垒峰值 $V_0$","eV",.1,3,1,.1),P("barrier_width_nm","势垒宽度参数","nm",.4,5,1,.2),P("packet_width_nm","高斯波包宽度","nm",2,20,8,1),P("x_span_nm","计算区间长度","nm",60,300,160,20),P("duration_fs","演化时长","fs",20,200,80,10)],
presets=[Pr("default","默认 E0=0.5 eV，V0=1 eV",{"energy_ev":.5,"barrier_ev":1,"barrier_width_nm":1,"packet_width_nm":8,"x_span_nm":160,"duration_fs":80}),Pr("high-barrier","更高势垒2 eV",{"barrier_ev":2}),Pr("wide-barrier","更宽势垒2 nm",{"barrier_width_nm":2}),Pr("above","高于势垒 E0=1.9 eV",{"energy_ev":1.9,"barrier_ev":.1}),Pr("narrow","更窄波包4 nm",{"packet_width_nm":4}),Pr("long","更长演化120 fs",{"duration_fs":120})],views=["wave","scan"],
link=L(["wave","scan"],{"energy_ev":["f_energy"],"barrier_ev":["f_hamiltonian"],"barrier_width_nm":["f_hamiltonian"],"packet_width_nm":["f_packet"],"duration_fs":["f_hamiltonian"]},["transmission","reflection","norm_error","mean_x_final_nm"]),
info=I("在 512 点均匀网格上以分裂步 Fourier 法推进含时薛定谔方程，电子初态为带平均动量 k0=sqrt(E0/K) 的高斯波包，势能 V(x)=V0 sech²(x/a)。每个时间步依次乘 V 的半相位、在动量空间乘 e^{-i K k² dt/hbar}、再乘 V 半相位。输出初末概率密度、动量谱、左右透射/反射概率与范数误差。",
"势垒高度或宽度增大时透射率怎样变？入射动能高于势垒峰值时波包是否仍会部分反射？波包透射与反射概率之和是否守恒？",
"一维定态/含时标量电子模型，忽略自旋、相对论、声子与多电子效应；sech²势是平滑模型不是实际半导体异质结势。FFT 网格参数 K=hbar²/(2m_e)，需保证动量谱覆盖 k0，当前 512点/160nm 对默认及高能预设满足。概率密度为模拟末时刻快照，颜色图只表示几率不含相位；数值弱反射的干涉纹可能对网格分辨率和区间截断敏感。",
[F("f_hamiltonian",1,"i\\hbar\\frac{\\partial\\psi}{\\partial t}=-K\\frac{\\partial^2\\psi}{\\partial x^2}+V_0\\operatorname{sech}^2(x/a)\\psi,\\quad K=\\frac{\\hbar^2}{2m_e}=0.0381\\,\\mathrm{eV\\,nm^2}","一维电子波包含时薛定谔方程；a为势垒宽度参数", [S("V_0","势垒峰值","eV"),S("a","势垒宽度参数","nm")]),
F("f_energy",2,"E_0=\\frac{\\hbar^2k_0^2}{2m_e},\\qquad v_g=\\frac{\\hbar k_0}{m_e}","高斯波包中心动能与群速度", [S("E_0","平均动能","eV"),S("k_0","中心波数","nm^-1")]),
F("f_packet",3,"\\psi(x,0)=A\\exp\\left[-\\frac{(x-x_0)^2}{4\\sigma_x^2}\\right]e^{ik_0x},\\quad |A|^2=1","归一化初始波包；sigma_x为波包宽度", [S("\\sigma_x","波包宽度","nm"),S("A","归一化振幅","nm^-1/2")]),
F("f_prob",4,"T=\\int_0^{L/2}|\\psi(x,t_f)|^2dx,\\qquad R=\\int_{-L/2}^0|\\psi(x,t_f)|^2dx,\\qquad T+R=1","末时刻透射与反射概率；采用分裂步 Fourier 保持离散范数", [S("T","透射概率","1"),S("R","反射概率","1")])],
[RF("rf_wave","sech²势垒中电子波包的反射与透射分裂"),RF("rf_scan","势垒升高时隧穿透射率迅速下降")],[{"class":"西安航空学院","name":"西安航空学院学生","role":"模型与结果图"}]),
verify={"analytic":"split-step-sech2-wavepacket","tolerance":0.02,"checks":["norm","split","barrier-suppression","above-barrier","determinism"]})
M["schwarzschild-lensing"]=dict(title="史瓦西黑洞引力透镜效应的数值模拟与光线追踪",engine="ode-event",kp=["史瓦西度规","零测地线","引力偏折","光线追踪与临界碰撞参数"],
params=[P("impact_b","碰撞参数 $b/M$","M",2,30,10,.5),P("max_phi_deg","最大积分方位角","°",180,1440,720,60),P("steps","RK4 积分步数","步",1000,30000,6000,500)],
presets=[Pr("default","b=10 M",{"impact_b":10,"max_phi_deg":720,"steps":6000}),Pr("weak","弱场 b=30 M",{"impact_b":30}),Pr("strong","强场 b=5.21 M",{"impact_b":5.21,"max_phi_deg":1080,"steps":10000}),Pr("capture","低于临界 b=5.19 M 被捕获",{"impact_b":5.19}),Pr("photon","近临界多圈 b=5.201 M",{"impact_b":5.201,"max_phi_deg":1440,"steps":14000})],views=["ray","deflection"],
link=L(["ray","deflection"],{"impact_b":["f_orbit","f_weak","f_critical"],"max_phi_deg":["f_orbit"],"steps":["f_orbit"]},["impact_b","critical_b","captured","deflection_deg","min_r","windings"]),
info=I("采用 G=c=M=1 的单位制。零测地线轨道方程 d²u/dφ²+u=3Mu²，u=1/r；初值由远场 b 与 u=1/R 给出，RK4 固定方位角步长积分。若 u 到达视界附近判为捕获，否则越过转向点返回远场并由总方位角减去有限半径直射基线得偏折角。返回主光线轨迹、b 从2到30M的扫描、临界值3sqrt(3)M和绕行圈数。",
"碰撞参数从30M减小到10M时偏折角怎样增大？b为什么在约5.2M两侧发生捕获/逃逸突变？临界附近的光线为什么会绕黑洞多圈？",
"仅模拟史瓦西真空球对称静态黑洞的零测地线，不含自旋Kerr、吸积盘辐射转移、等离子体折射、观测者有限频率和星系源分布；光线偏折角测量依赖有限起点R=1000M和修正基线。b在临界附近对步长非常敏感，图中扫描在b=5.2附近分辨率有限；默认图不宣称与某篇论文逐点叠图。",
[F("f_orbit",1,"\\frac{d^2u}{d\\varphi^2}+u=3Mu^2,\\qquad u=\\frac{1}{r}","史瓦西时空零测地线轨道方程，长度单位为 M=GM/c²", [S("u","逆半径","M^-1"),S("\\varphi","方位角","rad"),S("M","黑洞质量长度","m")]),
F("f_weak",2,"\\alpha\\simeq\\frac{4GM}{c^2b}=\\frac{4M}{b}","弱场小偏折极限；b为碰撞参数", [S("b","碰撞参数","M"),S("\\alpha","偏折角","rad")]),
F("f_critical",3,"b_c=3\\sqrt{3}M\\simeq5.196M","光子球对应的临界碰撞参数；小于它时零测地线坠入视界", [S("b_c","临界碰撞参数","M")]),
F("f_turn",4,"\\left(\\frac{du}{d\\varphi}\\right)^2=\\frac{1}{b^2}-u^2+2Mu^3","零测地线首次积分；转向点满足 du/dφ=0", [S("M","质量参数","1")])],
[RF("rf_ray","史瓦西黑洞周围光线偏折轨迹 b=10M"),RF("rf_deflection","引力透镜偏折角随碰撞参数变化：临界值附近急剧增大")],[{"class":"西安航空学院","name":"西安航空学院学生","role":"模型与结果图"}]),
verify={"analytic":"schwarzschild-null-geodesics","tolerance":0.03,"checks":["weak-field","critical-b","multiple-windings","determinism"]})
M["open-quantum-decoherence"]=dict(title="开放量子系统中退相干动力学与量子纠错阈值的协同机制研究",engine="matrix-linear",kp=["开放量子系统","T2退相干","重复码多数表决","量子纠错准阈值"],
params=[P("t2_us","相干时间 $T_2$","μs",5,500,50,5),P("cycle_us","纠错周期 $t_r$","μs",.1,50,5,.1),P("code_distance","重复码码距 d","1",3,9,3,2),P("physical_error","单轮物理错误率 p","1",0,0.5,.02,.005),P("rounds","纠错轮数","轮",1,50,10,1)],
presets=[Pr("default","默认 T2=50 μs，d=3，p=0.02",{"t2_us":50,"cycle_us":5,"code_distance":3,"physical_error":.02,"rounds":10}),Pr("d5","码距5",{"code_distance":5}),Pr("d9","码距9",{"code_distance":9}),Pr("noisy","更高物理错误0.06",{"physical_error":.06}),Pr("short-t2","短相干20 μs",{"t2_us":20}),Pr("long","30轮",{"rounds":30})],views=["coherence","threshold"],
link=L(["coherence","threshold"],{"t2_us":["f_decay"],"cycle_us":["f_decay"],"code_distance":["f_logical"],"physical_error":["f_logical"],"rounds":["f_fail"]},["coherence_decay_rate_us_inv","coherence_at_cycle","logical_error_per_round","logical_failure_over_rounds","threshold_d3"]),
info=I("用两能级纯退相干模型描述单量子比特：相干项按 exp(-t/T2) 指数衰减，密度矩阵纯度由 sqrt((1+γ²)/2) 给出。纠错部分采用现象学 bit-flip 重复码：d 个数据比特每轮独立错误率 p，多数表决可纠正最多 (d-1)/2 个错误，逻辑错误率 p_L=sum_{k>(d-1)/2} C(d,k)p^k(1-p)^{d-k}；扫描 p 并求 p_L=p 的交叉点，多轮失败概率 1-(1-p_L)^rounds。",
"T2 越短相干项衰减越快吗？为什么 p 很小时增大重复码 d 会降低逻辑错误率？p_L=p 的交叉点是不是通用量子纠错阈值？",
"这是退相干唯象曲线与重复码比特翻转的简化组合，不是完整Lindblad主方程、表面码解码或真实容错阈值；求出的交叉点约0.5是重复码多数表决的比特翻转阈值，不能宣称为真实超导/离子阱通用阈值。相干衰减与纠错逻辑没有从同一微观噪声模型推导，参数化协同仅具教学示意价值；不包含泄漏、测量错误、关联噪声和非马尔可夫记忆。",
[F("f_decay",1,"\\rho_{01}(t)=\\rho_{01}(0)e^{-t/T_2},\\qquad \\gamma=\\frac1{T_2}","纯退相干单比特相干项指数衰减；周期t_r后的相干因子为exp(-t_r/T2)", [S("T_2","相干时间","s"),S("t_r","纠错周期","s")]),
F("f_logical",2,"p_L(d,p)=\\sum_{k=(d+1)/2}^{d}\\binom{d}{k}p^k(1-p)^{d-k}","d为奇数重复码多数表决仍失败的概率；每轮独立bit-flip错误", [S("d","码距","1"),S("p","单轮物理错误率","1")]),
F("f_fail",3,"P_{\\rm fail}(R)=1-[1-p_L(d,p)]^R","独立轮次下R轮至少一次逻辑失败；用于比较码距与纠错频率", [S("R","轮数","1")]),
F("f_threshold",4,"p_L(d,p_*)=p_*\\quad\\Longrightarrow\\quad p_*^{\\rm(rep)}\\simeq0.5","重复码比特翻转交叉点由二分法求得；仅作模型阈值，不是表面码阈值", [S("p_*","交叉阈值","1")])],
[RF("rf_coherence","开放量子系统：T2=50 μs时相干性指数衰减"),RF("rf_threshold","重复码多数表决：低于交叉阈值时更大码距抑制逻辑错误")],[{"class":"西安航空学院","name":"西安航空学院学生","role":"模型与结果图"}]),
verify={"analytic":"dephasing-and-repetition-threshold","tolerance":0.02,"checks":["t2-decay","logical-suppression","threshold","determinism"]})
M["lorentz-transforms"]=dict(title="洛伦兹变换、尺缩效应与时间膨胀(μ子与飞船)",engine="matrix-linear",kp=["狭义相对性原理","洛伦兹因子","时间膨胀与μ子寿命","长度收缩"],
params=[P("beta","速度 $\\beta=v/c$","1",.01,.99999,.995,.005),P("proper_lifetime_us","固有寿命 $\\tau_0$","μs",.1,10,2.2,.1),P("lab_distance_m","实验室传播距离","m",1,1000000,1000,10),P("rest_length_m","飞船固有长度","m",.1,10000,100,10),P("scan_points","速度扫描点数","点",21,501,101,10)],
presets=[Pr("default","μ子 β=0.995，τ0=2.2 μs",{"beta":.995,"proper_lifetime_us":2.2,"lab_distance_m":1000,"rest_length_m":100,"scan_points":101}),Pr("muon-low","较低能 μ子 β=0.9",{"beta":.9}),Pr("ultra","超高能 β=0.9999",{"beta":.9999}),Pr("long","传播距离5 km",{"lab_distance_m":5000}),Pr("ship","飞船固有长200 m",{"rest_length_m":200}),Pr("slow","低速对照 β=0.1",{"beta":.1})],views=["gamma","contraction"],
link=L(["gamma","contraction"],{"beta":["f_gamma","f_survival"],"proper_lifetime_us":["f_time","f_survival"],"lab_distance_m":["f_survival"],"rest_length_m":["f_length"]},["gamma","dilated_lifetime_us","mean_decay_length_m","survival_probability","contracted_length_m"]),
info=I("对速度β计算洛伦兹因子γ=1/sqrt(1-β²)，把μ子固有寿命τ0换算为实验室寿命γτ0，平均衰变长度βcγτ0，穿行给定距离的存活概率 exp(-L/(βcγτ0))；飞船静止长度L0在实验室系收缩为L0/γ。输出β从0.01到0.999的γ与收缩长度扫描。",
"β→1时γ、时间膨胀和长度收缩各怎样变化？为什么高速μ子比按固有寿命2.2μs估计飞得更远？在哪个参考系固有寿命最短？",
"仅匀速惯性系狭义相对论；不含加速启动、广义引力红移、Muon g-2或宇宙射线产生过程。μ子寿命以理想指数衰变描述，存活概率仅对给定实验室距离和单粒子均值；'飞船'为假想惯性飞船的固有长度，没有材料在极端加速下的结构限制。",
[F("f_gamma",1,"\\gamma=\\frac1{\\sqrt{1-\\beta^2}},\\qquad \\beta=\\frac{v}{c}","洛伦兹因子；真空中光速c=299792458m/s", [S("\\beta","速度与光速之比","1"),S("\\gamma","洛伦兹因子","1")]),
F("f_time",2,"\\tau_{\\rm lab}=\\gamma\\tau_0,\\qquad L_{\\rm decay}=\\beta c\\gamma\\tau_0","时间膨胀、实验室系平均衰变长度；tau0为固有寿命", [S("\\tau_0","固有寿命","s")]),
F("f_length",3,"L=\\frac{L_0}{\\gamma}","长度收缩；L0为静止长度，L为沿运动方向测得的长度", [S("L_0","固有长度","m")]),
F("f_survival",4,"P(L_{\\rm lab})=e^{-L_{\\rm lab}/(\\beta c\\gamma\\tau_0)}","指数衰变模型下μ子穿过给定实验室距离的存活概率", [S("L_{\\rm lab}","实验室距离","m")])],
[RF("rf_gamma","洛伦兹因子随β增大而发散"),RF("rf_contraction","尺缩效应：高速时静止长度被洛伦兹收缩")],[{"class":"任课教师","name":"任课教师","role":"模型与验证"}],TT),
verify={"analytic":"special-relativity-boost-kinematics","tolerance":0.01,"checks":["gamma","time-dilation","length-contraction","survival-monotonic"]})
M["relativistic-accelerator"]=dict(title="相对论动力学与质能关系(粒子加速器)",engine="ode-event",kp=["相对论动量","相对论能量","质能关系","电势差加速与超光速禁戒"],
params=[P("rest_energy_mev","静能 $mc^2$","MeV",.01,2000,.511,.01),P("potential_kv","加速电压 $U$","kV",0,1000000,200,50),P("initial_kinetic_mev","初始动能 $K_0$","MeV",0,1000000,0,1),P("length_m","加速段长度","m",.001,1000,.2,.05),P("steps","RK4 步数","步",50,5000,600,50)],
presets=[Pr("default","电子静能0.511 MeV，200 kV",{"rest_energy_mev":.511,"potential_kv":200,"initial_kinetic_mev":0,"length_m":.2,"steps":600}),Pr("high-voltage","电子1 MV加速",{"potential_kv":1000}),Pr("proton","质子静能938.27 MeV",{"rest_energy_mev":938.272,"potential_kv":200000}),Pr("with-initial","带初动能0.5 MeV",{"initial_kinetic_mev":.5}),Pr("longer","更长加速段1 m",{"length_m":1}),Pr("fine","更细步数2000",{"steps":2000})],views=["trajectory","beta"],
link=L(["trajectory","beta"],{"rest_energy_mev":["f_total"],"potential_kv":["f_force","f_energy"],"initial_kinetic_mev":["f_force"],"length_m":["f_force"]},["final_kinetic_mev","beta_final","gamma_final","final_momentum_mev_c","energy_balance_rel_error"]),
info=I("以c=1的自然单位把能量、动量都用MeV表示。总能量E=K+mc²、动量p=sqrt(K(K+2mc²))、速度β=p/E。均匀加速段内场力F=qU/L；用RK4积分 dp/dt=F、dx/dt=β(p)，直到x达到L，记录时间、位置、动能、动量与β轨迹；与解析总能Kf=K0+qU及βf=pf/Ef比较，并扫描加速电压。",
"电子经200 kV升压后动能增加多少MeV？为什么动能可以超过静能，而速度β始终小于1？同一电压下质子与电子谁更快？",
"固定靶点、一维匀强有效加速场、忽略辐射反作用、空间电荷、磁聚焦与边缘场；电子始终是非约束经典点粒子，未处理量子隧穿或真空击穿。用c=1单位时时间单位m/c，图中横轴已标为m/c；E=p²/(2m)等牛顿公式不适用于本模型的高能区。",
[F("f_total",1,"E=\\gamma mc^2=K+mc^2,\\qquad \\gamma=1+\\frac{K}{mc^2}","相对论总能量、静能与动能关系；c=1时E单位MeV", [S("mc^2","静能","MeV"),S("K","动能","MeV")]),
F("f_momentum",2,"p=\\sqrt{K(K+2mc^2)},\\qquad \\beta=\\frac{p}{E}=\\frac{pc^2}{E}","相对论动量与速度关系；自然单位c=1时β=p/E", [S("p","动量","MeV/c"),S("\\beta","速度与c之比","1")]),
F("f_force",3,"\\frac{dp}{dt}=\\frac{qU}{L},\\qquad \\frac{dx}{dt}=\\beta(p)","匀强加速段一维RK4状态方程；qU为总加速能量，L为长度", [S("U","加速电势差","kV"),S("L","加速段长度","m")]),
F("f_energy",4,"K_f=K_0+qU,\\qquad K_f=(\\sqrt{p_f^2c^2+m^2c^4}-mc^2)","能量守恒和质能关系的 RK4 对照；数值终点截断在x>=L", [S("q","粒子电荷","C")])],
[RF("rf_trajectory","电子被200 kV加速：相对论动能随位置线性增加"),RF("rf_beta","加速电压升高时末速度趋于光速但不超过c")],[{"class":"任课教师","name":"任课教师","role":"模型与验证"}],TT),
verify={"analytic":"relativistic-energy-work","tolerance":0.01,"checks":["energy-gain","beta-bound","mass-dependence","determinism"]})
M["blackbody-planck"]=dict(title="黑体辐射与普朗克公式(温度、峰值与总辐出度)",engine="spectral",kp=["黑体辐射","普朗克公式","维恩位移定律","斯特藩-玻尔兹曼定律","紫外灾难"],
params=[P("temperature_k","绝对温度 $T$","K",100,20000,5800,100),P("wavelength_max_nm","波长上限","nm",500,10000,2000,100),P("samples","波长采样点数","点",100,5000,800,50)],
presets=[Pr("default","5800 K太阳表面",{"temperature_k":5800,"wavelength_max_nm":2000,"samples":800}),Pr("cool","3000 K暖星",{"temperature_k":3000}),Pr("hot","9000 K热星",{"temperature_k":9000}),Pr("room","室温300 K",{"temperature_k":300,"wavelength_max_nm":10000}),Pr("wide","更宽波段5000 nm",{"wavelength_max_nm":5000,"samples":2500}),Pr("fine","更密采样2000点",{"samples":2000})],views=["spectrum","temperatures"],
link=L(["spectrum","temperatures"],{"temperature_k":["f_planck","f_wien","f_stefan"],"wavelength_max_nm":["f_planck"],"samples":["f_planck"]},["peak_wavelength_nm","peak_exitance_w_m2_per_nm","total_exitance_w_m2","integrated_exitance_w_m2","stefan_relative_error"]),
info=I("用普朗克定律 Mλ=2πhc²/[λ^5(exp(hc/(λkT))-1)] 计算黑体单色辐出度(W m^-2 nm^-1)；同一图中叠加Rayleigh-Jeans经典式作紫外灾难对照。解析给出Wien峰值λmax=b/T、总辐出度M=σT^4，并对数值曲线做梯形积分验证Stefan-Boltzmann；返回不同温度谱和谱峰。",
"温度从3000 K升到9000 K时峰值波长与总辐出度分别怎样变？短波端Rayleigh-Jeans公式为什么发散而普朗克有限？曲线下面积与σT^4关系如何验证？",
"模型为真空黑体/理想热辐射体，发射率ε=1、各向同性且无介质吸收/反射；实际恒星有光谱线、大气吸收和非黑体连续谱。数值梯形积分在默认波长上限仅到2000 nm，会少计长波尾部约6%，因此验证Stefan-Boltzmann时需提高wavelength_max_nm到5000 nm；解析总辐出度独立于波长采样范围。",
[F("f_planck",1,"M_\\lambda=\\frac{2\\pi hc^2}{\\lambda^5}\\frac1{e^{hc/(\\lambda k_BT)}-1}","黑体单色辐出度；乘1e-9换算为每nm",""== "1" and [S("T","绝对温度","K"),S("\\lambda","波长","m")] or [S("T","绝对温度","K"),S("\\lambda","波长","m")]),
F("f_wien",2,"\\lambda_{\\max}T=b,\\quad b=2.897771955\\times10^{-3}\\,\\mathrm{m\\,K}","维恩位移定律，普朗克谱峰值在波长坐标", [S("b","维恩常数","m K")]),
F("f_stefan",3,"M=\\int_0^\\infty M_\\lambda\\,d\\lambda=\\sigma T^4","斯特藩-玻尔兹曼定律，σ为黑体辐射常数", [S("\\sigma","斯特藩常数","W m^-2 K^-4")]),
F("f_rj",4,"M_\\lambda^{\\rm RJ}=\\frac{2ck_BT}{\\lambda^4}","Rayleigh-Jeans紫外灾难；长波极限与普朗克一致、短波发散", [S("k_B","玻尔兹曼常数","J/K"),S("c","光速","m/s")])],
[RF("rf_spectrum","5800 K黑体辐射谱：普朗克公式消除紫外发散"),RF("rf_temperatures","温度升高：峰值向短波移动且总辐出度迅速增大")],[{"class":"任课教师","name":"任课教师","role":"模型与验证"}],TT),
verify={"analytic":"planck-wien-stefan","tolerance":0.02,"checks":["wien-peak","stefan-integral","temperature-scaling","determinism"]})
M["photoelectric-effect"]=dict(title="光电效应与光子(遏止电压、红限与光强)",engine="matrix-linear",kp=["光子能量","逸出功","光电效应方程","红限与截止波长","饱和光电流"],
params=[P("wavelength_nm","入射光波长 $\\lambda$","nm",100,2000,400,5),P("work_function_ev","逸出功 $W$","eV",.5,8,2.3,.1),P("voltage_v","阳极电压 $U$","V",-50,100,0,1),P("intensity","相对光强","倍",.05,10,1,.1)],
presets=[Pr("default","λ=400 nm，W=2.3 eV",{"wavelength_nm":400,"work_function_ev":2.3,"voltage_v":0,"intensity":1}),Pr("reverse","反向遏止电压-0.8 V",{"voltage_v":-.8}),Pr("red","红光700 nm低于红限",{"wavelength_nm":700}),Pr("lower-work","逸出功1.5 eV",{"work_function_ev":1.5}),Pr("uv","紫外250 nm",{"wavelength_nm":250}),Pr("bright","光强加倍",{"intensity":2})],views=["iv","cutoff"],
link=L(["iv","cutoff"],{"wavelength_nm":["f_photon","f_stop","f_cutoff"],"work_function_ev":["f_stop","f_cutoff"],"voltage_v":["f_current"],"intensity":["f_current"]},["photon_energy_ev","max_kinetic_ev","stopping_potential_v","cutoff_wavelength_nm","current_na","saturation_current_na"]),
info=I("由光子能量Eγ=hc/λ和爱因斯坦方程 Kmax=Eγ-W 判定是否发射光电子，计算最大初动能与遏止电压Uc=Kmax/e、红限截止波长λc=hc/W。I–V特性采用教学理想化饱和模型：U≤-Uc时电流0，U>-Uc时饱和电流按光强线性增大并以小尺度平滑上升；输出I–V扫描和不同波长下的Kmax与饱和电流。",
"增大光强为什么只提高饱和光电流而不改变遏止电压？波长从400 nm增至700 nm时Kmax和电流怎样变？若更换逸出功更小的材料红限向哪边移动？",
"本模块为光电效应唯象教学模型，I–V曲线不是从第一性原理或实测数据拟合；饱和电流设定为5*光强 nA，上升宽度0.15 V只是示意。忽略暗电流、漏电、空间电荷、表面势垒、材料能带结构、光强对多光子发射和电子收集效率的影响；爱因斯坦方程、红限与遏止电压是解析关系严格，I–V形状为建模近似。",
[F("f_photon",1,"E_\\gamma=h\\nu=\\frac{hc}{\\lambda},\\qquad hc=1239.841984\\,\\mathrm{eV\\,nm}","光子能量；波长单位nm时hc取eV nm", [S("h","普朗克常数","J s"),S("\\lambda","入射波长","nm"),S("c","光速","m/s")]),
F("f_stop",2,"K_{\\max}=\\frac{hc}{\\lambda}-W=eU_c","爱因斯坦光电方程；W为逸出功，Uc为遏止电压(大小)", [S("W","逸出功","eV"),S("U_c","遏止电压","V")]),
F("f_cutoff",3,"\\lambda_c=\\frac{hc}{W},\\qquad \\nu_c=\\frac{W}{h}","红限截止波长与截止频率；Eγ<W时不发射光电子", [S("\\lambda_c","红限波长","nm"),S("\\nu_c","红限频率","Hz")]),
F("f_current",4,"I_s\\propto I_{\\rm light},\\quad I(U)=I_s\\left[1-e^{-(U+U_c)/0.15\\,\\mathrm{V}}\\right]\\ (U>-U_c),\\quad I=0\\ (U\\le-U_c)","理想化I–V模型；饱和电流按光强线性标度，0.15V为教学平滑尺度", [S("I_s","饱和光电流","nA"),S("U","阳极电压","V")])],
[RF("rf_iv","光电效应饱和光电流与遏止电压：理想化I–V曲线"),RF("rf_cutoff","光子能量与逸出功：短波发射电子、长波低于红限无发射")],[{"class":"任课教师","name":"任课教师","role":"模型与验证"}],TT),
verify={"analytic":"einstein-photoelectric","tolerance":0.01,"checks":["einstein-equation","red-limit","intensity-scaling","determinism"]})
M["compton-scattering"]=dict(title="康普顿散射(波长差—散射角与反冲电子)",engine="ode-event",kp=["康普顿散射","波长差与散射角","光子动量","能量动量守恒与反冲角"],
params=[P("energy_kev","入射光子能量 $E$","keV",1,10000,500,10),P("angle_deg","散射角 $\\theta$","°",0,180,90,5)],
presets=[Pr("default","E=500 keV，θ=90°",{"energy_kev":500,"angle_deg":90}),Pr("forward","前向0°",{"angle_deg":0}),Pr("back","背散射180°",{"angle_deg":180}),Pr("soft","软X射线50 keV",{"energy_kev":50}),Pr("hard","高能2 MeV",{"energy_kev":2000}),Pr("small","小角30°",{"angle_deg":30})],views=["shift","energy"],
link=L(["shift","energy"],{"energy_kev":["f_shift","f_energy"],"angle_deg":["f_shift","f_energy","f_recoil"]},["lambda_shift_pm","scattered_energy_kev","electron_kinetic_kev","electron_recoil_angle_deg","electron_momentum_kev_c"]),
info=I("用康普顿波长λC=h/(m_e c)=2.426310 pm计算Δλ=λC(1-cosθ)。入射光子λ0=hc/E，散射光子能量E'=hc/(λ0+Δλ)，电子反冲动能Ke=E-E'，反冲角φ=atan[E' sinθ/(E-E'cosθ)]；由能量、动量守恒构造反冲电子动量。扫描θ=0..180°返回波长差、散射光子能量和反冲角。",
"为什么Δλ只依赖散射角θ，与入射光子能量无关？θ=180°时波长差、散射光子能量和电子动能各怎样？反冲电子为何在高能入射时不能忽略相对论动能？",
"自由静止电子、单色光子的单次散射，忽略电子束缚能、材料晶格、多光子过程和辐射修正；光子能量与电子静能相当时必须用相对论能量动量守恒，本模型电子静能取510.99895 keV。Δλ是波长差，不是散射光子的绝对波长；θ=180°反冲角公式分子为零，电子取前向反冲。",
[F("f_shift",1,"\\Delta\\lambda=\\lambda'-\\lambda_0=\\lambda_C(1-\\cos\\theta),\\qquad \\lambda_C=\\frac{h}{m_ec}","康普顿波长差；λC=2.42631023867pm", [S("\\theta","散射角","rad"),S("\\lambda_C","康普顿波长","m")]),
F("f_energy",2,"\\lambda_0=\\frac{hc}{E},\\quad E'=\\frac{E}{1+\\frac{E}{m_ec^2}(1-\\cos\\theta)},\\quad K_e=E-E'","入射/散射光子能量及反冲电子动能；E为入射光子能量", [S("E","入射光子能量","keV"),S("K_e","电子反冲动能","keV")]),
F("f_recoil",3,"\\tan\\phi=\\frac{E'\\sin\\theta}{E-E'\\cos\\theta}","反冲电子方向与入射光子方向夹角；由纵向/横向动量守恒得", [S("\\phi","电子反冲角","rad")]),
F("f_momentum",4,"p_e=\\sqrt{E'^2+E^2-2EE'\\cos\\theta}","反冲电子动量(keV/c)；与动能满足相对论关系", [S("p_e","电子动量","keV/c")])],
[RF("rf_shift","康普顿波长差只由散射角决定，180°时最大2λC"),RF("rf_energy","散射光子能量随散射角下降，反冲电子带余能")],[{"class":"任课教师","name":"任课教师","role":"模型与验证"}],TT),
verify={"analytic":"compton-kinematics","tolerance":0.01,"checks":["shift","energy-conservation","recoil-angle","determinism"]})
M["bohr-hydrogen"]=dict(title="玻尔氢原子模型与光谱跃迁(巴尔末系与里德伯常数)",engine="matrix-linear",kp=["原子定态","频率条件","角动量量子化","氢原子能级","里德伯公式","巴尔末系"],
params=[P("n_low","低能级主量子数 $n_f$","1",1,8,2,1),P("n_max","最高跃迁主量子数","1",2,20,8,1)],
presets=[Pr("default","巴尔末系 n=2，到8",{"n_low":2,"n_max":8}),Pr("lyman","赖曼系 n=1",{"n_low":1,"n_max":8}),Pr("paschen","帕邢系 n=3",{"n_low":3,"n_max":10}),Pr("balmer-more","巴尔末到12",{"n_low":2,"n_max":12}),Pr("bracket","布拉开系 n=4",{"n_low":4,"n_max":12}),Pr("high","高激发到15",{"n_low":2,"n_max":15})],views=["levels","spectrum"],
link=L(["levels","spectrum"],{"n_low":["f_rydberg","f_energy"],"n_max":["f_rydberg","f_energy"]},["series_name","n_low","n_max","wavelength_nm","photon_energy_ev","ground_energy_ev","series_limit_nm"]),
info=I("由玻尔假设得定态能量 En=-R_H hc/n²、频率跃迁 hν=En-Em=R_H hc(1/n_f²-1/n_i²)。本实现采用氢原子Rydberg常数R_H=10967758.34m^-1，取约化质量修正；列出能级n=1..n_max以及n_low固定、n_i=n_low+1..n_max的谱线波长、光子能量、频率和线系极限。",
"巴尔末Hα线约656 nm对应哪两个能级跃迁？n_i→∞时同一线系波长极限怎样由Rydberg公式给出？如果改用R∞而不按氢核约化质量修正，波长会偏多少？",
"玻尔模型只适用于单电子类氢离子且忽略精细结构、超精细、兰姆位移、轨道椭圆与相对论Dirac修正；波长是真空值，未换算空气中折射率。R_H采用氢约化质量，与R∞略有差异；由于玻尔模型能级按1/n²，谱线为理想无限窄δ线，实际有自然展宽、多普勒与压力展宽。",
[F("f_energy",1,"E_n=-\\frac{R_Hhc}{n^2},\\qquad E_1\\simeq-13.598287\\,\\mathrm{eV}","玻尔氢原子定态能级；R_H为氢Rydberg常数(约化质量修正)", [S("n","主量子数","1"),S("R_H","氢里德伯常数","m^-1")]),
F("f_rydberg",2,"\\frac1\\lambda=R_H\\left(\\frac1{n_f^2}-\\frac1{n_i^2}\\right),\\qquad n_i>n_f","里德伯公式；氢原子巴尔末系n_f=2为可见光", [S("\\lambda","真空波长","m"),S("n_f","低能级","1"),S("n_i","高能级","1")]),
F("f_freq",3,"h\\nu=E_{n_i}-E_{n_f}=R_Hhc\\left(\\frac1{n_f^2}-\\frac1{n_i^2}\\right)","频率条件；c=λν，光子能量用MeV或eV换算", [S("\\nu","频率","Hz"),S("h","普朗克常数","J s")]),
F("f_limit",4,"\\lambda_\\infty=\\frac{n_f^2}{R_H}","线系极限(n_i→∞)；默认巴尔末系n_f=2对应约364.7nm", [S("\\lambda_\\infty","线系限波长","m")])],
[RF("rf_levels","玻尔氢原子能级：En=-13.6eV/n2负能级"),RF("rf_spectrum","巴尔末系发射谱线波长")],[{"class":"任课教师","name":"任课教师","role":"模型与验证"}],TT),
verify={"analytic":"bohr-rydberg-series","tolerance":0.01,"checks":["energy-levels","balmer-alpha","rydberg","series-limit"]})
M["debroglie-electron"]=dict(title="德布罗意波与电子衍射(戴维孙–革末实验)",engine="spectral",kp=["德布罗意关系","电子波长","布拉格衍射","戴维孙-革末实验","波粒二象性"],
params=[P("accelerating_voltage_v","加速电压 $U$","V",1,10000,54,1),P("crystal_spacing_nm","晶面间距 $d$","nm",.05,2,.215,.005),P("order_max","最高衍射级次","级",1,4,3,1),P("angle_span_deg","散射角显示范围","°",20,180,120,10),P("samples","角采样点数","点",100,2000,600,50)],
presets=[Pr("default","54 V，Ni d=0.215 nm",{"accelerating_voltage_v":54,"crystal_spacing_nm":.215,"order_max":3,"angle_span_deg":120,"samples":600}),Pr("davisson","原始54V级次只到2",{"order_max":2}),Pr("low-v","低电压20V",{"accelerating_voltage_v":20}),Pr("high-v","高电压200V",{"accelerating_voltage_v":200}),Pr("other-crystal","不同晶面间距0.15nm",{"crystal_spacing_nm":.15}),Pr("wide","显示到180°",{"angle_span_deg":180})],views=["pattern","voltage"],
link=L(["pattern","voltage"],{"accelerating_voltage_v":["f_wave","f_bragg"],"crystal_spacing_nm":["f_bragg"],"order_max":["f_bragg","f_orders"],"angle_span_deg":["f_bragg"],"samples":["f_orders"]},["wavelength_nm","electron_momentum_kg_m_s","bragg_theta_deg","scattering_angle_deg","bragg_orders"]),
info=I("将加速电子动能视为eU，用非相对论关系λ=h/sqrt(2m_eeU)≈1.226426 nm/sqrt(U/V)。按布拉格条件2d sinθ_n=nλ求允许级次θ_n，散射峰出现在2θ_n方向，用固定宽度3°的高斯峰叠加画出相对强度。输出λ、电子动量、首级布拉格角θ1、散射角2θ1、允许级次和随电压扫描的λ与2θ。",
"加速电压从54 V升到200 V时电子波长和第一衍射峰散射角怎样变？为什么说这些峰支持电子具有波动性？如果晶面间距取错，按峰角反推的λ会怎样偏离h/sqrt(2meU)？",
"采用非相对论动能和理想晶格镜面反射布拉格模型，峰形用高斯示意而非从第一性原理原子散射结构因子计算；真实戴维孙-革末使用镍多晶表面，峰强与角度、德拜-瓦尔效应、晶体结构有关。高电压下电子速度可能需相对论修正；模型只给首级/不同级次峰位，不替代实验拟合。",
[F("f_wave",1,"\\lambda=\\frac{h}{p}=\\frac{h}{\\sqrt{2m_eeU}}\\simeq\\frac{1.22642599\\,\\mathrm{nm}}{\\sqrt{U/\\mathrm V}}","非相对论电子德布罗意波长；hPlanck，m_e电子质量，e元电荷", [S("U","加速电压","V"),S("\\lambda","电子波长","nm")]),
F("f_bragg",2,"2d\\sin\\theta_n=n\\lambda,\\qquad \\phi_n=2\\theta_n","晶面布拉格条件；θ为布拉格角，实验散射角φ=2θ", [S("d","晶面间距","nm"),S("n","衍射级次","1"),S("\\theta_n","布拉格角","rad")]),
F("f_orders",3,"\\sin\\theta_n=\\frac{n\\lambda}{2d}\\le1","允许出现的级次需要满足此条件；超过时该峰不显示", [S("\\theta_n","第n级布拉格角","rad")]),
F("f_peaks",4,"I(\\phi)\\propto\\sum_n\\exp\\left[-\\frac{(\\phi-2\\theta_n)^2}{2\\sigma_\\phi^2}\\right]","有限峰宽的高斯示意；σφ=3°仅用于显示，峰位由布拉格方程严格决定", [S("I","相对衍射强度","1"),S("\\sigma_\\phi","峰宽参数","deg")])],
[RF("rf_pattern","54 V电子被镍晶体衍射：散射峰会聚在布拉格角附近"),RF("rf_voltage","加速电压升高时电子波长缩短、布拉格角减小")],[{"class":"任课教师","name":"任课教师","role":"模型与验证"}],TT),
verify={"analytic":"de-broglie-bragg","tolerance":0.01,"checks":["wavelength","bragg-angle","voltage-scaling","determinism"]})
M["uncertainty-slit"]=dict(title="不确定性原理与单缝衍射(位置—动量、能量—时间)",engine="spectral",kp=["波函数","概率密度","不确定性关系","高斯波包动量展宽","能量-时间不确定性"],
params=[P("sigma_x_nm","位置波包宽度 $\\sigma_x$","nm",.05,50,1,.05),P("lifetime_fs","能级寿命 $\\Delta t$","fs",.1,500,20,.5),P("samples","采样点数","点",101,2001,401,50)],
presets=[Pr("default","σx=1 nm，τ=20 fs",{"sigma_x_nm":1,"lifetime_fs":20,"samples":401}),Pr("narrow","更窄位置波包0.5 nm",{"sigma_x_nm":.5}),Pr("wide","更宽位置波包2 nm",{"sigma_x_nm":2}),Pr("short-life","更短寿命10 fs",{"lifetime_fs":10}),Pr("long-life","更长寿命100 fs",{"lifetime_fs":100}),Pr("fine","更密采样801",{"samples":801})],views=["position","momentum"],
link=L(["position","momentum"],{"sigma_x_nm":["f_product","f_gauss","f_momentum"],"lifetime_fs":["f_energy_time"],"samples":["f_gauss"]},["delta_x_nm","delta_p_kg_m_s","product_over_hbar","energy_width_ev","energy_time_product_over_hbar"]),
info=I("构造归一化最小不确定度高斯波包 ψ(x)=(2πσx²)^(-1/4) exp(-x²/(4σx²))，则 |ψ|²∝exp(-x²/(2σx²))、Δx=σx；Fourier变换的动量分布为σk=1/(2σx)的高斯，Δp=hbarσk=hbar/(2σx)，乘积ΔxΔp=hbar/2。能级寿命τ给出洛伦兹能宽ΔE=hbar/(2τ)，ΔEΔt=hbar/2。返回位置与动量概率密度数组、Δx、Δp、乘积和能量展宽。",
"为什么位置波包越窄，其动量分布越宽？本模型为什么得到ΔxΔp=hbar/2而不是大于等于某个任意大值？寿命越短能级为什么越宽？",
"本模块用高斯最小不确定度波包作教学代表，不是任意单缝截断平面波；严格单缝硬边顶帽波函数动量二阶矩发散，不能用有限常数Δp。高斯波包的 ΔxΔp=hbar/2 是理论下界，量子态可更宽；能量-时间关系ΔEΔt=hbar/2在寿命为指数衰变线宽定义时成立，二者的地位和解释不同于位置-动量基本对易关系。数组为采样概率密度示意，未做FFT数值收敛分析。",
[F("f_gauss",1,"\\psi(x)=\\left(\\frac{1}{2\\pi\\sigma_x^2}\\right)^{1/4}e^{-x^2/(4\\sigma_x^2)}","归一化最小不确定度高斯基态波函数", [S("\\sigma_x","位置概率标准差","nm")]),
F("f_product",2,"\\Delta x=\\sigma_x,\\qquad \\Delta p=\\frac{\\hbar}{2\\sigma_x},\\qquad \\Delta x\\Delta p=\\frac{\\hbar}{2}","位置与动量概率分布二阶矩乘积；高斯态达到海森堡下界", [S("\\hbar","约化普朗克常数","J s"),S("\\Delta p","动量不确定度","kg m/s")]),
F("f_momentum",3,"\\phi(k)=\\left(\\frac{2\\sigma_x^2}{\\pi}\\right)^{1/4}e^{-\\sigma_x^2k^2},\\qquad k=p/\\hbar","动量空间高斯分布；σk=1/(2σx)", [S("k","波数","m^-1"),S("\\phi(k)","动量空间波函数","m^1/2")]),
F("f_energy_time",4,"\\Delta E\\simeq\\frac{\\hbar}{2\\Delta t},\\qquad \\Delta E\\Delta t\\simeq\\frac{\\hbar}{2}","指数衰变寿命τ与洛伦兹线宽自然展宽的关系；ΔE为能宽", [S("\\Delta t","能级寿命","s"),S("\\Delta E","能量宽度","J")])],
[RF("rf_position","最小不确定度高斯波包：位置概率密度"),RF("rf_momentum","高斯波包的动量谱：位置越窄，动量展宽越宽")],[{"class":"任课教师","name":"任课教师","role":"模型与验证"}],TT),
verify={"analytic":"minimum-uncertainty-gaussian","tolerance":0.01,"checks":["heisenberg-product","width-tradeoff","energy-time","determinism"]})
M["infinite-well-tunneling"]=dict(title="薛定谔方程、无限深势阱与隧道效应",engine="spectral",kp=["定态薛定谔方程","一维无限深势阱","能级量子化","零点能","矩形势垒贯穿","隧道效应"],
params=[P("well_width_nm","势阱宽度 $L$","nm",.1,20,1,.1),P("quantum_number","量子数 $n$","1",1,15,1,1),P("barrier_height_ev","势垒高度 $V_0$","eV",.01,20,1,.1),P("barrier_width_nm","势垒宽度 $a$","nm",0,10,.5,.1),P("particle_energy_ev","入射能量 $E$","eV",.01,20,.5,.1)],
presets=[Pr("default","L=1 nm，n=1，E=0.5 eV",{"well_width_nm":1,"quantum_number":1,"barrier_height_ev":1,"barrier_width_nm":.5,"particle_energy_ev":.5}),Pr("n3","激发态n=3",{"quantum_number":3}),Pr("wide-well","更宽势阱2 nm",{"well_width_nm":2}),Pr("thin-barrier","更薄势垒0.2 nm",{"barrier_width_nm":.2}),Pr("high-barrier","更高势垒2 eV",{"barrier_height_ev":2}),Pr("above","入射能量1.5 eV高于势垒",{"particle_energy_ev":1.5})],views=["levels","transmission"],
link=L(["levels","transmission"],{"well_width_nm":["f_well"],"quantum_number":["f_well"],"barrier_height_ev":["f_tunnel"],"barrier_width_nm":["f_tunnel","f_kappa"],"particle_energy_ev":["f_tunnel","f_kappa"]},["ground_energy_ev","zero_point_energy_ev","selected_level_energy_ev","barrier_transmission","barrier_reflection","decay_constant_nm_inv"]),
info=I("无限深势阱中定态解 ψn(x)=sqrt(2/L)sin(nπx/L)，能量En=π²hbar²n²/(2mL²)，n=1对应非零零点能。另对宽a、高V0的矩形势垒用定态散射公式：E<V0时T=1/[1+V0²sinh²(κa)/(4E(V0-E))]、κ=sqrt((V0-E)/K)，E>V0用sin项，E=V0取极限；输出能级n=1..max(10,n)、T(E)扫描、反射R=1-T和κ。",
"势阱宽度加倍时基态能量为什么降到1/4？n=1与n=2能级差是基态能量几倍？势垒变厚或E<V0时为什么T迅速减小？E=V0时T为什么不等于1？",
"两部分模型独立：无限深势阱是理想无限高光滑边界一维定态；矩形势垒是单电子非相对论定态散射，不考虑自旋、多体、势垒内有效质量变化和有限势阱泄漏。T(E)公式来自理想单矩形势垒匹配边界；E=V0极限由连续极限给出但不是完全透射1。势阱能级只展示前10个，实际无限多个趋于连续。",
[F("f_well",1,"E_n=\\frac{n^2\\pi^2\\hbar^2}{2mL^2},\\qquad \\psi_n(x)=\\sqrt{\\frac2L}\\sin\\left(\\frac{n\\pi x}{L}\\right)","宽度L的无限深势阱能级与归一化定态波函数；n=1,2,...", [S("n","量子数","1"),S("L","势阱宽度","nm"),S("m","电子质量","kg")]),
F("f_kappa",2,"\\kappa=\\sqrt{\\frac{2m(V_0-E)}{\\hbar^2}}=\\sqrt{\\frac{V_0-E}{0.0380998\\,\\mathrm{eV\\,nm^2}}}","E<V0时势垒内衰减常数；E>=V0时未定义并返回0", [S("V_0","势垒高度","eV"),S("E","入射能量","eV")]),
F("f_tunnel",3,"T=\\left[1+\\frac{V_0^2\\sinh^2(\\kappa a)}{4E(V_0-E)}\\right]^{-1}\\quad(E<V_0)","矩形势垒隧穿透射系数；V0为高度，a为宽度", [S("a","势垒宽度","nm"),S("T","透射几率","1")]),
F("f_over",4,"T=\\left[1+\\frac{V_0^2\\sin^2(k_2a)}{4E(E-V_0)}\\right]^{-1},\\quad k_2=\\sqrt{\\frac{E-V_0}{K}},\\quad R=1-T","E>V0的势垒上散射与反射几率；本实现能量单位eV、长度nm", [S("k_2","势垒内波数","nm^-1"),S("R","反射几率","1")])],
[RF("rf_levels","一维无限深势阱：能级按n2量子化且零点能非零"),RF("rf_transmission","矩形势垒透射率随入射能量变化(共振与隧穿区)")],[{"class":"任课教师","name":"任课教师","role":"模型与验证"}],TT),
verify={"analytic":"infinite-well-and-rectangular-barrier","tolerance":0.01,"checks":["well-n2","barrier-suppression","reflection-sum","determinism"]})
M["spin-stern-gerlach"]=dict(title="电子自旋、施特恩–盖拉赫实验与四个量子数",engine="matrix-linear",kp=["电子自旋","施特恩-盖拉赫实验","空间量子化","四个量子数","泡利不相容原理","壳层结构"],
params=[P("analyzer_angle_deg","检偏方向与z轴夹角 $\\alpha$","°",0,180,45,1),P("gradient_t_per_m","磁场梯度 $\\partial B_z/\\partial z$","T/m",1,5000,100,5),P("flight_length_m","飞行距离 $L$","m",.01,20,1,.1),P("speed_m_s","原子束速度 $v$","m/s",1,100000,500,10),P("principal_n","主量子数 n","1",1,7,3,1),P("orbital_l","角量子数 l","1",0,6,2,1),P("magnetic_m","磁量子数 m_l","1",-6,6,0,1)],
presets=[Pr("default","α=45°，n=3,l=2,m=0",{"analyzer_angle_deg":45,"gradient_t_per_m":100,"flight_length_m":1,"speed_m_s":500,"principal_n":3,"orbital_l":2,"magnetic_m":0}),Pr("along","沿z轴检偏α=0°",{"analyzer_angle_deg":0}),Pr("transverse","90°检偏等概率",{"analyzer_angle_deg":90}),Pr("opposite","反平行180°",{"analyzer_angle_deg":180}),Pr("strong","更强梯度400 T/m",{"gradient_t_per_m":400}),Pr("p-shell","n=2,l=1,m=-1",{"principal_n":2,"orbital_l":1,"magnetic_m":-1}),Pr("slow","较慢原子束200 m/s",{"speed_m_s":200})],views=["probability","deflection"],
link=L(["probability","deflection"],{"analyzer_angle_deg":["f_prob"],"gradient_t_per_m":["f_deflect"],"flight_length_m":["f_deflect"],"speed_m_s":["f_deflect"],"principal_n":["f_capacity"],"orbital_l":["f_capacity"],"magnetic_m":["f_quantum"]},["probability_up","probability_down","deflection_up_mm","splitting_mm","shell_capacity","subshell_capacity","allowed_m"]),
info=I("自旋初态沿+z，自旋向上/向下通过与z轴夹角α的检偏方向的投影概率为P±=(1±cosα)/2，即cos²(α/2)与sin²(α/2)。银原子磁矩近似±μB，梯度∂Bz/∂z产生相反恒力±μB grad，飞行L、速度v时间t=L/v，偏移±(1/2)(μB grad/m_Ag)t²，分裂为两倍。量子数部分检查0<=l<n、|m_l|<=l，返回m_l=-l..l个数2l+1、亚壳容量2(2l+1)与主壳容量2n²。",
"α从0°到90°到180°时自旋向上/向下概率怎样变？磁场梯度或飞行距离加倍时上下束分裂怎样变化？当n=3,l=2,m_l=0时该电子的四个量子数分别是什么、亚壳最多容纳多少电子？",
"概率部分为理想自旋-1/2纯态投影，不含退相干、混合态密度矩阵或辐射修正；空间部分用半经典洛伦兹力/磁矩偏转，未积分完整自旋轨道耦合、磁场不均匀细节和银原子热速度分布。m_Ag近似固定银原子质量，μB为玻尔磁子，实际偏转需考虑炉温、碰撞与仪器展宽。壳层容量来自泡利不相容与量子数计数，是原子壳层教学规则；n=...多电子实际能级排列受屏蔽和洪特规则影响，不是简单2n²顺序填满。",
[F("f_prob",1,"P(S_z=\\pm\\hbar/2\\ \\text{along }\\hat n)=\\cos^2\\frac\\alpha2,\\ \\sin^2\\frac\\alpha2,\\quad P_++P_-=1","自旋向上初态沿与z轴成α方向测量的概率；α为检偏器方向角", [S("\\alpha","检偏方向角","rad")]),
F("f_deflect",2,"F_z=\\pm\\mu_B\\frac{\\partial B_z}{\\partial z},\\quad t=\\frac Lv,\\quad d=\\frac12\\frac{F_z}{m_{\\rm Ag}}t^2,\\quad \\Delta=2|d|","银原子两束空间分裂的半经典偏转；L飞行距离，v速度，Δ为上下束间距", [S("\\mu_B","玻尔磁子","J/T"),S("\\partial B_z/\\partial z","磁场梯度","T/m"),S("L","飞行距离","m"),S("v","原子速度","m/s")]),
F("f_quantum",3,"n=1,2,\\ldots;\\quad l=0,\\ldots,n-1;\\quad m_l=-l,\\ldots,l;\\quad m_s=\\pm\\frac12","四个单电子量子数的允许取值；n主、l角、m_l磁、m_s自旋磁量子数", [S("n","主量子数","1"),S("l","角量子数","1"),S("m_l","轨道磁量子数","1"),S("m_s","自旋磁量子数","1")]),
F("f_capacity",4,"N_{\\rm sub}=2(2l+1),\\qquad N_{\\rm shell}=\\sum_{l=0}^{n-1}2(2l+1)=2n^2","亚壳与主壳最大电子数；由泡利不相容原理每个空间轨道容纳自旋相反两电子", [S("N_{\\rm sub}","亚壳容量","1"),S("N_{\\rm shell}","主壳容量","1")])],
[RF("rf_probability","自旋向上态经与z轴成α的检偏器：P向上=cos²(α/2)"),RF("rf_deflection","斯特恩–盖拉赫分裂：磁场梯度加倍使上下两束分裂加倍")],[{"class":"任课教师","name":"任课教师","role":"模型与验证"}],TT),
verify={"analytic":"spin-half-projection-and-shell-counting","tolerance":0.01,"checks":["spin-probabilities","deflection-scaling","shell-capacity","determinism"]})
def main():
 with TOP.open(encoding="utf-8-sig",newline="") as fh:rows=list(csv.DictReader(fh))
 by={r["title"]:r for r in rows}
 for sid,sp in M.items():
  t=by[sp["title"]];assert int(t["chapter_id"])==7,(sid,t["chapter_id"])
  m={"schema_version":"0.1","id":sid,"model_id":sid,"title":sp["title"],"chapter_id":7,"chapter":t["chapter"],"track":t["track"],"level":"flagship" if t["level"]=="旗舰" else "standard","knowledge_points":sp["kp"],"engine":sp["engine"],"params":sp["params"],"presets":sp["presets"],"views":sp["views"],"linkage":sp["link"],"info":sp["info"],"verification":sp["verify"],"teaching":{"quiz":True},"reviewed":True}
  (OUT/f"{sid}.json").write_text(json.dumps(m,ensure_ascii=False,indent=2)+"\n",encoding="utf-8");print("wrote",sid)
if __name__=="__main__":main()
