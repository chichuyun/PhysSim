# -*- coding: utf-8 -*-
"""Build the nine Chapter-6 M3.3 manifests."""
from __future__ import annotations
import csv,json
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent;TOP=ROOT/"项目文档/data/simulation_topics.csv";OUT=ROOT/"content/simulations"
IMPL=["phys-core 0.1.0","Tauri 2.13.1","Svelte 5.45","Canvas 2D"]
ST="原文自报 AI 工具(任课教师按原论文核对登记)";TT="任课教师题库题，无学生自报 AI 工具(任课教师自研)"
CC=[{"class":"任课教师","name":"任课教师","role":"模型与验证"}]
def P(k,l,u,mi,ma,d,s):return{"key":k,"label":l,"unit":u,"min":mi,"max":ma,"default":d,"step":s}
def Pr(i,l,p,d=None):
 x={"id":i,"label":l,"params":p}
 if d:x["description"]=d
 return x
def S(s,m,u=None):
 x={"symbol":s,"meaning":m}
 if u:x["unit"]=u
 return x
def F(i,n,l,c,ss):return{"id":i,"no":n,"latex":l,"condition":c,"symbols":ss}
def RF(i,c,s=None):return{"id":i,"caption":c,"kind":"software_recompute","source":"软件复算：phys-core 0.1.0，默认参数，详见 data/m33_verification.json"}
def L(cv,pf,ro):return{"cursor_views":cv,"param_formulas":pf,"param_readouts":ro,"ghost":True}
def I(su,pr,pi,fo,fi,cr,tool=ST):return{"summary":su,"predict":pr,"pitfall":pi,"formulas":fo,"result_figures":fi,"credits":cr,"tools":{"student_reported":[tool],"implementation":IMPL}}
M={}
M["multi-slit-interference"]=dict(title="双缝与多缝干涉的复振幅求和",engine="spectral",kp=["相干叠加","光程差与相位差","双缝条纹间距","多缝干涉与单缝包络"],
params=[P("wavelength_nm","波长 $\\lambda$","nm",400,700,532,10),P("separation_um","缝间距 $d$","μm",1,20,6,.5),P("slit_width_um","单缝宽度 $a$","μm",.2,10,2,.2),P("slits","狭缝数 $N$","条",2,12,2,1),P("angle_span_deg","观察半角","°",.1,5,2,.1),P("samples","角采样点数","点",200,3000,800,100)],
presets=[Pr("double","双缝 d=6 μm，a=2 μm",{"wavelength_nm":532,"separation_um":6,"slit_width_um":2,"slits":2,"angle_span_deg":2,"samples":800}),Pr("three","三缝",{"slits":3}),Pr("six","六缝",{"slits":6}),Pr("red","红光 630 nm",{"wavelength_nm":630}),Pr("wide","更大缝距",{"separation_um":10})],views=["pattern","complex"],
link=L(["pattern","complex"],{"wavelength_nm":["f_phase","f_envelope"],"separation_um":["f_phase"],"slit_width_um":["f_envelope"],"slits":["f_sum"]},["fringe_spacing_rad","central_intensity","max_intensity","min_intensity"]),
info=I("把每个狭缝当作等振幅同频点源，按远场光程差 δ=d sinθ 得到相位 2πδ/λ；N 个复振幅矢量求和并与单缝宽度 a 的 sinc² 包络相乘。返回归一化强度与复振幅实部/虚部，展示相干矢量叠加如何形成主极大、次极大与缺级。",
"缝间距增大时条纹间距怎样变？把双缝改为六缝，主极大宽度和次极大数量怎样变？缝宽增大到接近缝间距时哪些级次消失？",
"强度公式是标量相干叠加，假设单色、远场 Fraunhofer、狭缝等宽且完全相干，不考虑偏振、缝间耦合或有限缝厚。多缝主极大峰值归一后仍为1，但宽度按1/N变窄；单缝包络乘上后会压低或去掉部分级次。采样点数若为偶数中心角可能不正好是0，内核会将角点数取奇数以包含中心。",
[F("f_phase",1,"\\delta=d\\sin\\theta,\\qquad \\phi=2\\pi d\\sin\\theta/\\lambda","远场相邻狭缝光程差与相位差；d为缝中心间距",[S("\\lambda","波长","m"),S("d","缝间距","m")]),
F("f_envelope",2,"I_{\\rm env}=\\left(\\frac{\\sin(\\pi a\\sin\\theta/\\lambda)}{\\pi a\\sin\\theta/\\lambda}\\right)^2","有限缝宽的单缝衍射因子；a为缝宽",[S("a","单缝宽度","m")]),
F("f_sum",3,"A(\\theta)=\\sum_{j=0}^{N-1}e^{i2\\pi jd\\sin\\theta/\\lambda},\\qquad I=|A|^2I_{\\rm env}/N^2","N个等幅相干点源复振幅和；返回A的实部、虚部及归一化强度",[S("N","狭缝数","1"),S("I","归一化强度","1")])],
[RF("rf_pattern","双缝干涉强度：中央主极大与等间距条纹"),RF("rf_complex","双缝复振幅在复平面上的轨迹")],[{"class":"西安航空学院","name":"西安航空学院学生","role":"模型与结果图"}]),
verify={"analytic":"fraunhofer-N-slit","tolerance":0.01,"checks":["fringe-spacing","central-max","envelope","determinism"]})
M["jones-polarization"]=dict(title="偏振光与波片的琼斯矩阵模拟",engine="matrix-linear",kp=["琼斯矢量","线偏振与圆偏振","波片相位延迟","马吕斯定律与 Stokes 参量"],
params=[P("input_angle_deg","入射线偏振角 $\\theta$","°",0,90,0,.5),P("waveplate_retardance_deg","波片相位延迟 $\\delta$","°",0,360,90,1),P("fast_axis_deg","波片快轴角","°",0,180,45,1),P("analyzer_angle_deg","检偏器透光轴角","°",0,180,90,1),P("input_amplitude","入射线偏振振幅","1",.2,2,1,.1)],
presets=[Pr("default","默认波片延迟90°",{"input_angle_deg":0,"waveplate_retardance_deg":90,"fast_axis_deg":45,"analyzer_angle_deg":90,"input_amplitude":1}),Pr("qwp","四分之一波片",{"waveplate_retardance_deg":90,"input_angle_deg":45,"fast_axis_deg":0,"analyzer_angle_deg":0}),Pr("hwp","半波片",{"waveplate_retardance_deg":180,"input_angle_deg":20,"fast_axis_deg":0,"analyzer_angle_deg":0}),Pr("malus","波片等效零延迟",{"waveplate_retardance_deg":0,"fast_axis_deg":0,"input_angle_deg":30,"analyzer_angle_deg":60}),Pr("elliptic","一般椭圆偏振",{"waveplate_retardance_deg":60,"input_angle_deg":30,"fast_axis_deg":20,"analyzer_angle_deg":40})],views=["ellipse","malus"],
link=L(["ellipse","malus"],{"input_angle_deg":["f_input"],"waveplate_retardance_deg":["f_plate"],"fast_axis_deg":["f_plate"],"analyzer_angle_deg":["f_analyzer"],"input_amplitude":["f_input"]},["intensity_after_analyzer","total_output_intensity","ellipticity_deg","stokes_out"]),
info=I("用二维复Jones矢量描述偏振。入射线偏振经快轴旋转、波片相位延迟 exp(-iδ) 和反向旋转，再投影到检偏器透光轴得到透射强度。同时由复分量计算 Stokes 参量 S0–S3、偏振椭圆取向角与椭率角，展示马吕斯定律、线偏振→圆/椭圆偏振变换和波片作用。",
"波片延迟为90°、快轴45°、入射角0°时输出是什么偏振？改成180°半波片后，出射线偏振方向怎样镜像？波片为零延迟时检偏器强度为何服从马吕斯定律？",
"Jones 矩阵只描述完全相干、完全偏振的单色平面波，不含退偏、空间相干性或 Mueller/Stokes 非偏振光；波片为无吸收理想相位延迟器，不考虑色散与多次反射。快轴旋转约定会影响圆偏振 Stokes S3 的符号但总强度与物理椭圆率不变；Stokes 参量是归一化强度约定。",
[F("f_input",1,"\\mathbf E_{\\rm in}=A\\begin{pmatrix}\\cos\\theta\\\\\\sin\\theta\\end{pmatrix}","入射线偏振琼斯矢量；A为振幅", [S("A","输入振幅","1"),S("\\theta","入射线偏振角","rad")]),
F("f_plate",2,"\\mathbf J(\\delta,\\alpha)=R(-\\alpha)\\begin{pmatrix}1&0\\\\0&e^{-i\\delta}\\end{pmatrix}R(\\alpha)","理想波片；α为快轴角，δ为相位延迟", [S("\\delta","相位延迟","rad"),S("\\alpha","快轴角","rad")]),
F("f_analyzer",3,"I_{\\rm out}=|\\hat e(\\beta)^\\dagger\\mathbf J\\,\\mathbf E_{\\rm in}|^2","检偏器透光轴角度β上的投影像；马吕斯定律是δ=0的特例", [S("\\beta","检偏器角","rad"),S("I_{\\rm out}","检偏后光强","W/m²")]),
F("f_stokes",4,"S_0=|E_x|^2+|E_y|^2,\\ S_1=|E_x|^2-|E_y|^2,\\ S_2=2\\Re(E_x^*E_y),\\ S_3=2\\Im(E_yE_x^*)","Stokes 参量；S3=±S0 对应圆偏振，S3=0 对应线偏振", [S("S_i","Stokes分量","1")])],
[RF("rf_malus","检偏器透射光强随角度变化"),RF("rf_ellipse","输出偏振椭圆由 Stokes 参量绘制")],[{"class":"西安航空学院","name":"西安航空学院学生","role":"模型与结果图"}]),
verify={"analytic":"jones-matrix-and-malus","tolerance":0.01,"checks":["malus","circular","halfwave","determinism"]})
M["diffraction-aperture"]=dict(title="单缝与圆孔衍射的角谱法模拟",engine="spectral",kp=["单缝衍射","圆孔 Airy 衍射","衍射反比律","Bessel 函数与第一极小"],
params=[P("wavelength_nm","波长 $\\lambda$","nm",400,700,532,10),P("slit_width_um","单缝宽度 $a$","μm",1,50,10,1),P("aperture_radius_um","圆孔半径 $R$","μm",1,50,10,1),P("angle_span_deg","观察半角","°",1,30,10,1),P("samples","角采样点数","点",200,3000,800,100)],
presets=[Pr("default","默认 a=10 μm，R=10 μm",{"wavelength_nm":532,"slit_width_um":10,"aperture_radius_um":10,"angle_span_deg":10,"samples":800}),Pr("narrow-slit","更窄单缝 5 μm",{"slit_width_um":5}),Pr("small-hole","更小圆孔 5 μm",{"aperture_radius_um":5}),Pr("red","红光 630 nm",{"wavelength_nm":630}),Pr("wide-angle","观察±20°",{"angle_span_deg":20})],views=["slit","airy"],
link=L(["slit","airy"],{"wavelength_nm":["f_slit","f_airy"],"slit_width_um":["f_slit"],"aperture_radius_um":["f_airy"]},["slit_first_zero_deg","airy_first_zero_deg","airy_center_fwhm_deg","samples"]),
info=I("用远场角谱(Fourier 变换)关系计算单缝与圆孔的衍射强度：单缝为 sinc²(πa sinθ/λ)，圆孔为 [2J1(x)/x]²，x=2πR sinθ/λ。数值用柱对称 Bessel J1 级数求和、等角采样和半高全宽搜索。对照第一极小角、Airy 斑半径与中央峰宽，验证波长或孔径增大/减小使衍射角反比缩放。",
"缝宽加倍时单缝第一极小角怎样变？圆孔半径减半时 Airy 中央斑半径怎样变？把波长从532 nm换到600 nm，角谱的衍射角如何变化？",
"这里所谓角谱法是远场 Fraunhofer 关系，不是近场角谱传播；圆孔公式假设理想圆孔、远场、标量标量波，J1级数在角度很大时也需更多项。单缝第一极小 sinθ=λ/a 和圆孔第一极小 x=3.8317 是理想公式；当前角度范围大时空间采样可能漏掉中心，内核会将角采样点数取奇数以包含0°。",
[F("f_slit",1,"I_{\\rm slit}=I_0\\left(\\frac{\\sin(\\pi a\\sin\\theta/\\lambda)}{\\pi a\\sin\\theta/\\lambda}\\right)^2", "远场单缝；a为缝宽，θ相对于光轴", [S("a","单缝宽度","m"),S("\\theta","衍射角","rad")]),
F("f_airy",2,"I_{\\rm Airy}=I_0\\left(\\frac{2J_1(x)}{x}\\right)^2,\\qquad x=\\frac{2\\pi R\\sin\\theta}{\\lambda}","远场圆孔 Airy 斑；R为圆孔半径，J1为第一类一阶 Bessel 函数", [S("R","圆孔半径","m"),S("J_1","一阶 Bessel 函数","1")]),
F("f_zero",3,"a\\sin\\theta_{1,\\rm slit}=\\lambda,\\qquad D\\sin\\theta_{1,\\rm Airy}=1.22\\lambda","第一极小/第一暗环条件；D=2R为圆孔直径", [S("D","圆孔直径","m")])],
[RF("rf_slit","单缝衍射角谱：中央极大和沿角度 sinc² 分布"),RF("rf_airy","圆孔 Airy 斑衍射强度：中央峰与旁瓣")],[{"class":"西安航空学院","name":"西安航空学院学生","role":"模型与结果图"}]),
verify={"analytic":"fraunhofer-slit-and-airy","tolerance":0.01,"checks":["first-zero","central-max","wavelength-scaling","determinism"]})
M["fresnel-zone-aperture"]=dict(title="菲涅尔圆孔衍射的半波带数值模拟",engine="spectral",kp=["菲涅尔半波带","菲涅尔数","轴上衍射强度","相量叠加"],
params=[P("wavelength_nm","波长 $\\lambda$","nm",400,700,632.8,1),P("aperture_radius_mm","圆孔半径 $R$","mm",.05,5,1,.05),P("distance_m","观察距离 $z$","m",.1,10,1,.1),P("scan_points","距离扫描点数","点",101,501,201,10)],
presets=[Pr("default","默认 R=1 mm，z=1 m",{"wavelength_nm":632.8,"aperture_radius_mm":1,"distance_m":1,"scan_points":201}),Pr("bright1","N=1 轴上亮",{"wavelength_nm":400,"aperture_radius_mm":1,"distance_m":2.5}),Pr("dark2","N=2 轴上暗",{"wavelength_nm":400,"aperture_radius_mm":1,"distance_m":1.25}),Pr("bright3","N=3 轴上亮",{"wavelength_nm":400,"aperture_radius_mm":1,"distance_m":.833333}),Pr("large-hole","更大圆孔 2 mm",{"aperture_radius_mm":2})],views=["scan","phasor"],
link=L(["scan","phasor"],{"wavelength_nm":["f_number"],"aperture_radius_mm":["f_number"],"distance_m":["f_number"]},["fresnel_number","on_axis_intensity_ratio","zone_count_floor","peak_intensity"]),
info=I("圆孔轴上观察点把波前分成半径 ρ_k=√(kλz) 的半波带，相邻带光程差 λ/2、相位相反。返回菲涅尔数 N=R²/(λz)、N个带相量及累积复振幅，并扫描轴上强度 I/I_free=4sin²(πN/2)。整数N亮、偶数N暗，体现菲涅尔衍射的有限传播距离效应。",
"圆孔半径加倍时菲涅尔数怎样变？半波带整带数为1与2时轴上点分别亮还是暗？观察距离增大时轴上强度怎样振荡？",
"轴上强度公式忽略倾斜因子和带内振幅衰减，假设理想圆孔与近轴标量衍射；半波带等振幅交替的模型只是近似。N不一定是整数时强度连续变化而不是固定明暗；相量图中的等长交替矢量是理想化带贡献，用于解释解析式4sin²(πN/2)，与真实带幅略减不完全相同。",
[F("f_number",1,"N=\\frac{R^2}{\\lambda z}=\\frac{\\rho_N^2}{\\lambda z}","菲涅尔数等于孔径中半波带数；R为圆孔半径，z为观察距离", [S("R","圆孔半径","m"),S("z","观察距离","m"),S("N","半波带数","1")]),
F("f_zones",2,"\\rho_k=\\sqrt{k\\lambda z},\\qquad \\Delta\\phi=\\pi","第k个半波带外半径及相邻带相位差", [S("\\rho_k","第k带半径","m")]),
F("f_intensity",3,"\\frac{I_{\\rm ap}}{I_{\\rm free}}=\\left|1-e^{i\\pi N}\\right|^2=4\\sin^2\\left(\\frac{\\pi N}{2}\\right)","轴上衍射强度相对于无遮挡自由光；奇数N为4、偶数N为0", [S("I_{\\rm ap}","轴上衍射强度","W/m²"),S("I_{\\rm free}","自由光强度","W/m²")])],
[RF("rf_scan","轴上强度随观察距离振荡：菲涅尔数从6到0.2"),RF("rf_phasor","半波带相量的交替累加：偶数带抵消")],[{"class":"西安航空学院","name":"西安航空学院学生","role":"模型与结果图"}]),
verify={"analytic":"fresnel-half-period-zones","tolerance":0.01,"checks":["integer-zones","bright-dark","fresnel-scaling","determinism"]})
M["white-light-grating"]=dict(title="白光干涉与光栅光谱的多波长模拟",engine="spectral",kp=["等厚薄膜干涉","白光彩色条纹","光栅方程","波长与级次色散"],
params=[P("film_thickness_nm","膜厚 $d$","nm",100,5000,600,10),P("refractive_index","膜折射率 $n$","1",1.1,2.2,1.5,.05),P("incidence_deg","入射角 $\\theta_0$","°",0,60,20,1),P("grating_spacing_um","光栅常数 $d_g$","μm",.5,5,1,.1),P("orders","最高衍射级次","级",1,4,2,1),P("samples","可见光谱采样点数","点",200,800,400,20)],
presets=[Pr("default","默认 600 nm 膜、1 μm光栅",{"film_thickness_nm":600,"refractive_index":1.5,"incidence_deg":20,"grating_spacing_um":1,"orders":2,"samples":400}),Pr("thicker","更厚膜 1200 nm",{"film_thickness_nm":1200}),Pr("normal","垂直入射",{"incidence_deg":0}),Pr("dense-grating","更密光栅 2 μm",{"grating_spacing_um":2}),Pr("higher-order","观察三级",{"orders":3})],views=["film","grating"],
link=L(["film","grating"],{"film_thickness_nm":["f_film"],"refractive_index":["f_film"],"incidence_deg":["f_film"],"grating_spacing_um":["f_grating"],"orders":["f_grating"],"samples":["f_film"]},["max_grating_angle_deg","orders","samples"]),
info=I("对 380–780 nm 可见光谱逐波长计算薄膜反射近似的 Airy 型强度：相位 δ=4πnd cosθ_t/λ，θ_t由Snell定律得到；同一束多波长光经光栅 d_g(sinθ_m-sinθ_0)=mλ 展开，返回每个可见级次的角色散点。",
"膜厚加倍时反射谱的峰谷怎样移动？入射角增大时有效光程差怎样变化？光栅常数增大时同级同波长的衍射角增大还是减小？",
"薄膜采用单层对称Airy强度近似，不是多层矩阵，也不模拟真实颜色感知；白光条纹是各波长强度的叠加，不能把几何峰位当成颜色唯一决定因素。光栅公式只列视场内且满足|sinθ|≤1的级次；级次越高越靠近掠射，短波与长波角分布可重叠。",
[F("f_film",1,"\\delta=\\frac{4\\pi nd\\cos\\theta_t}{\\lambda},\\qquad \\theta_t=\\arcsin(\\sin\\theta_0/n)","薄膜上下界面反射相位差；θ0为入射角，θt为膜内折射角", [S("d","膜厚","m"),S("n","膜折射率","1"),S("\\theta_0","入射角","rad")]),
F("f_airy",2,"R=\\frac{F\\sin^2(\\delta/2)}{1+F\\sin^2(\\delta/2)},\\qquad F=\\frac{4R_s}{(1-R_s)^2}","对称薄膜近似；Rs=((1-n)/(1+n))²，归一化反射强度", [S("R","薄膜反射率","1"),S("F","精细度系数","1")]),
F("f_grating",3,"d_g(\\sin\\theta_m-\\sin\\theta_0)=m\\lambda","光栅方程；m为整数级次，θ0取入射角(本图默认取入射角作为参考)", [S("d_g","光栅常数","m"),S("m","衍射级次","1"),S("\\theta_m","m级衍射角","rad")])],
[RF("rf_film","白光薄膜反射谱：可见光内多条相长/相消带"),RF("rf_grating","光栅色散：不同级次的波长—衍射角关系")],[{"class":"西安航空学院","name":"西安航空学院学生","role":"模型与结果图"}]),
verify={"analytic":"airy-film-and-grating","tolerance":0.02,"checks":["bounded-reflectance","grating-relation","wavelength-range","determinism"]})
M["thin-film-characteristic-matrix"]=dict(title="薄膜等倾干涉与增透/增反膜",engine="matrix-linear",kp=["薄膜干涉","特征矩阵","增透膜与增反膜","多层介质膜"],
params=[P("wavelength_nm","工作波长 $\\lambda$","nm",400,800,550,5),P("n_substrate","基底折射率 $n_s$","1",1.01,2.5,1.52,.01),P("n_high","高折射率 $n_H$","1",1.2,4,2.3,.05),P("n_low","低折射率 $n_L$","1",1.05,2.2,1.38,.02),P("high_thickness_nm","高折射率层厚度 $d_H$","nm",0,500,59.78,1),P("low_thickness_nm","低折射率层厚度 $d_L$","nm",0,500,99.64,1),P("pairs","(HL)周期数","对",1,6,1,1),P("incidence_deg","入射角 $\\theta_0$","°",0,60,0,1)],
presets=[Pr("default","默认单对高低膜堆",{"wavelength_nm":550,"n_substrate":1.52,"n_high":2.3,"n_low":1.38,"high_thickness_nm":59.78,"low_thickness_nm":99.64,"pairs":1,"incidence_deg":0}),Pr("ar","增透膜：高折射率层厚度0",{"high_thickness_nm":0,"low_thickness_nm":99.64}),Pr("two-pairs","两对HL",{"pairs":2}),Pr("three-pairs","三对HL",{"pairs":3}),Pr("angle","45°斜入射",{"incidence_deg":45}),Pr("blue","缩短工作波长450 nm",{"wavelength_nm":450})],views=["spectrum","ar"],
link=L(["spectrum","ar"],{"wavelength_nm":["f_matrix"],"n_substrate":["f_matrix"],"n_high":["f_matrix"],"n_low":["f_matrix"],"high_thickness_nm":["f_matrix"],"low_thickness_nm":["f_matrix"],"pairs":["f_matrix"],"incidence_deg":["f_matrix"]},["reflectance","transmittance","absorptance","pairs"]),
info=I("用多层膜特征矩阵 M=∏ cosδ_j, (i sinδ_j)/η_j; iη_j sinδ_j, cosδ_j 处理交替低/高折射率quarter-wave层(可设单层厚度0)，η=n cosθ(TE)，δ=2πn d cosθ/λ。由输入导纳求反射率R、透射率T及R+T能量闭合，扫描400–800 nm光谱，比较增透膜与高反膜。",
"单层低折射率quarter-wave膜为何能降低反射？增加高低折射率交替周期数时反射率如何变？入射角从0°增到45°时反射谱峰谷怎样移动？",
"特征矩阵只处理无吸收、无磁、各向同性、平行平面膜层和相干单色光；实际增透/高反膜有色散、散射、吸收、厚度误差和界面粗糙。这里默认低折射率层先接空气，高折射率层靠近基底，相当于(低/高)周期；设置高折射率层厚度为0即为单层低折射率增透膜。理想无吸收下只要求R+T≈1，损耗吸收不由本模型预测。",
[F("f_layer",1,"M_j=\\begin{pmatrix}\\cos\\delta_j&i\\sin\\delta_j/\\eta_j\\\\ i\\eta_j\\sin\\delta_j&\\cos\\delta_j\\end{pmatrix},\\quad \\delta_j=\\frac{2\\pi n_jd_j\\cos\\theta_j}{\\lambda}","单层特征矩阵；TE与TM使用不同导纳η，本实现为TE η=n cosθ", [S("n_j","第j层折射率","1"),S("d_j","第j层厚度","m"),S("\\eta_j","光学导纳","S")]),
F("f_matrix",2,"\\begin{pmatrix}B\\\\ C\\end{pmatrix}=M_1M_2\\cdots M_N\\begin{pmatrix}1\\\\\\eta_s\\end{pmatrix},\\qquad Y=\\frac{C}{B}","膜堆与基底的特征矩阵合成；ηs为基底导纳", [S("B,C","特征矩阵分量","1"),S("Y","输入光学导纳","S")]),
F("f_rt",3,"R=\\left|\\frac{\\eta_0-Y}{\\eta_0+Y}\\right|^2,\\qquad T=\\frac{4\\eta_0\\eta_s}{|\\eta_0B+C|^2}","无吸收层的反射率和透射率；η0=cosθ0", [S("R","反射率","1"),S("T","透射率","1")])],
[RF("rf_spectrum","高低折射率交替膜堆的反射/透射光谱"),RF("rf_ar","单层低折射率增透膜与高反膜堆的反射谱对照")],[{"class":"任课教师","name":"任课教师","role":"模型与验证"}],TT),
verify={"analytic":"characteristic-matrix-thin-film","tolerance":0.01,"checks":["energy-conservation","ar-design","more-pairs","determinism"]})
M["newton-rings"]=dict(title="牛顿环与等厚干涉测曲率半径",engine="spectral",kp=["等厚干涉","牛顿环","暗环与明环半径","曲率半径测量"],
params=[P("wavelength_nm","波长 $\\lambda$","nm",400,700,589.3,1),P("curvature_radius_mm","透镜曲率半径 $R$","mm",200,5000,1000,50),P("max_order","最高暗环级次 m","级",5,40,15,1),P("aperture_radius_mm","观察孔径半径","mm",1,20,10,1),P("samples","径向采样点数","点",200,1500,600,50)],
presets=[Pr("default","钠黄光589.3 nm，R=1 m",{"wavelength_nm":589.3,"curvature_radius_mm":1000,"max_order":15,"aperture_radius_mm":10,"samples":600}),Pr("longer-r","更大曲率半径2 m",{"curvature_radius_mm":2000}),Pr("green","绿光546 nm",{"wavelength_nm":546}),Pr("more-rings","更多环20",{"max_order":20}),Pr("larger","更大观察孔径15 mm",{"aperture_radius_mm":15})],views=["radial","dark"],
link=L(["radial","dark"],{"wavelength_nm":["f_r"],"curvature_radius_mm":["f_r"],"max_order":["f_r"]},["dark_radius_mm","fitted_curvature_radius_mm","curvature_rel_error","dark_order"]),
info=I("空气薄膜厚度 e(r)≈r²/(2R)，反射等厚干涉强度 I=sin²(πr²/(λR))，中心为暗斑。数值输出暗环半径 r_m=√(mλR)、明环位置 r_(m+1/2)=√((m+1/2)λR)，并在孔径内扫描径向强度；由r_m²对m的线性拟合斜率反演曲率半径R_fit并与输入R比较。",
"曲率半径加倍时同一级暗环半径怎样变？波长从589 nm换到546 nm时环半径怎样变？为什么利用r_m²对m作图求斜率可以测曲率半径？",
"牛顿环公式假设理想球面透镜、空气折射率1、垂直入射、轻轻接触无灰尘且中心光程差为λ/2的暗斑；若中心压力变形或灰尘会偏移暗环级次。厚透镜近似e≈r²/2R只适用于小孔径r<<R；图中反射强度以理想sin²给出，实际光强还受振幅、相干长度和探测器响应影响。",
[F("f_r",1,"e(r)\\simeq\\frac{r^2}{2R},\\qquad \\delta=2e+\\frac{\\lambda}{2}","空气膜厚度近似与反射附加半波损失；R为透镜曲率半径", [S("r","到接触点径向距离","m"),S("R","曲率半径","m")]),
F("f_rings",2,"r_{m,\\rm dark}=\\sqrt{m\\lambda R},\\qquad r_{m,\\rm bright}=\\sqrt{\\left(m+\\tfrac12\\right)\\lambda R}","垂直入射、空气膜 m=0,1,2,...；中心为暗斑", [S("m","暗环级次","1"),S("\\lambda","波长","m")]),
F("f_fit",3,"r_m^2=m\\lambda R,\\qquad R_{\\rm fit}=\\frac{\\mathrm{slope}(r_m^2\\ \\mathrm{vs}\\ m)}{\\lambda}","用暗环半径平方线性拟合反演曲率半径；m=0点不用于斜率", [S("R_{\\rm fit}","反演曲率半径","m")])],
[RF("rf_radial","牛顿环反射强度径向分布：中心暗、向外环变密"),RF("rf_dark","暗环半径平方对m线性拟合：拟合斜率λR，反演R=1000 mm")],[{"class":"任课教师","name":"任课教师","role":"模型与验证"}],TT),
verify={"analytic":"newton-rings-sqrt-m","tolerance":0.01,"checks":["dark-radius","bright-position","fit-R","determinism"]})
M["grating-diffraction"]=dict(title="光栅衍射强度、缺级与分辨本领",engine="spectral",kp=["光栅方程","主极大与次极大","缺级","色分辨本领"],
params=[P("wavelength_nm","波长 $\\lambda$","nm",400,700,632.8,1),P("period_um","光栅常数 $d$","μm",1,20,4,.5),P("slit_width_um","单缝宽 $a$","μm",.2,10,2,.5),P("n_slits","缝数 $N$","条",50,10000,1000,50),P("order_max","考虑的最高级次","级",1,5,3,1),P("angle_span_deg","观察角范围","°",5,80,30,1),P("samples","角采样点数","点",400,30000,12000,1000)],
presets=[Pr("default","d=4 μm，a=2 μm，N=1000",{"wavelength_nm":632.8,"period_um":4,"slit_width_um":2,"n_slits":1000,"order_max":3,"angle_span_deg":30,"samples":12000}),Pr("more-slits","N=3000",{"n_slits":3000}),Pr("narrow","更窄缝 a=0.5 μm",{"slit_width_um":.5}),Pr("red","波长400 nm",{"wavelength_nm":400}),Pr("wide","观察±60°",{"angle_span_deg":60}),Pr("coarser","更粗光栅8 μm",{"period_um":8})],views=["pattern","orders"],
link=L(["pattern","orders"],{"wavelength_nm":["f_grating"],"period_um":["f_grating"],"slit_width_um":["f_envelope"],"n_slits":["f_intensity","f_resolving"],"order_max":["f_resolving"],"angle_span_deg":["f_grating"]},["principal_orders","missing_orders","resolving_power","max_intensity"]),
info=I("沿角度的光栅强度由单缝衍射因子与N缝多光束干涉因子相乘：I=(sinβ/β)²[sin(Nα)/sinα]²/N²，α=πd sinθ/λ，β=πa sinθ/λ。软件同时列出主极大角、缺级级次与mN分辨本领；主极大周期由光栅方程d sinθ=mλ给出，d/a为整数时相应级次缺级。",
"光栅常数加倍时同级衍射角怎样变？缝数从1000增到3000时主极大宽度和分辨本领怎样变？当d/a=2时哪些级次消失？",
"光强公式是理想单色、远场、等宽无限长狭缝标量衍射；实际光栅还有闪耀角、相位台阶、有限深度、偏振与吸收。主极大数学上是极窄的sinc峰，需足够密集角采样才能捕捉峰值；本内核默认采样12000点，并额外给出精确主极大角用于检查。分辨本领R=mN是理想无吸收、两波长相干判据；缺级条件是d/a为整数时对应m为该整数倍数。",
[F("f_intensity",1,"I=I_0\\left(\\frac{\\sin\\beta}{\\beta}\\right)^2\\left(\\frac{\\sin N\\alpha}{\\sin\\alpha}\\right)^2\\frac1{N^2},","β=πa sinθ/λ为单缝因子；α=πd sinθ/λ为多缝因子", [S("N","缝数","1"),S("a","单缝宽度","m"),S("d","光栅常数","m")]),
F("f_envelope",2,"I_{\\rm single}=\\left(\\frac{\\sin(\\pi a\\sin\\theta/\\lambda)}{\\pi a\\sin\\theta/\\lambda}\\right)^2","单缝包络；包络零点使部分主极大缺级", [S("\\theta","衍射角","rad")]),
F("f_grating",3,"d\\sin\\theta_m=m\\lambda,\\qquad m=\\frac{d}{a}k\\ \\text{时缺级}","主极大方程；d/a为整数时m=d/a,2d/a,...缺级", [S("m","衍射级次","1")]),
F("f_resolving",4,"R=\\frac{\\lambda}{\\Delta\\lambda}=mN","光栅色分辨本领；m为衍射级次，N为总缝数", [S("R","分辨本领","1")])],
[RF("rf_pattern","1000缝光栅角分布：窄主极大受单缝包络调制"),RF("rf_orders","主极大角、缺级级次与分辨本领 mN 汇总")],[{"class":"任课教师","name":"任课教师","role":"模型与验证"}],TT),
verify={"analytic":"N-slit-grating-envelope-missing-orders","tolerance":0.02,"checks":["grating-equation","missing-order","resolving-power","determinism"]})
M["fdtd-interface"]=dict(title="基于一维FDTD的电磁波在介质分界面反射与透射的数值模拟",engine="grid-field",kp=["一维Yee网格FDTD","介质界面","反射系数与透射系数","Courant稳定条件"],
params=[P("eps_r","介质相对介电常数 $\\varepsilon_r$","1",1,9,4,.1),P("n_cells","网格单元数 $N_x$","个",100,800,400,20),P("steps","时间步数","步",400,2000,800,50),P("pulse_width_cells","入射高斯脉冲宽度","格",8,40,14,1)],
presets=[Pr("default","默认 εr=4",{"eps_r":4,"n_cells":400,"steps":800,"pulse_width_cells":14}),Pr("vacuum","真空 εr=1",{"eps_r":1}),Pr("glass","玻璃近似 εr=2.25",{"eps_r":2.25}),Pr("ceramic","高介电 εr=9",{"eps_r":9}),Pr("finer","更细网格 800",{"n_cells":800,"steps":1200}),Pr("narrow-pulse","更窄脉冲",{"pulse_width_cells":8})],views=["snapshots","timeseries"],
link=L(["snapshots","timeseries"],{"eps_r":["f_fresnel","f_update"],"n_cells":["f_yee"],"steps":["f_update"],"pulse_width_cells":["f_yee"]},["r_numeric","r_fresnel","t_numeric","t_fresnel","r_abs_error","t_abs_error"]),
info=I("一维Yee FDTD：Ez在整数网格节点，Hy在半格；时间步与dx满足Courant数S=0.5。左边真空、右半εr介质，初始Ez为高斯脉冲，用Mur一阶吸收边界截断。分别运行真空参考与介质界面，左侧总场减参考场提取反射脉冲，右侧峰值比提取透射场，比较Fresnel系数 r=(1-n)/(1+n)、t=2/(1+n)。",
"εr从1增到4时从真空到介质的反射系数符号和大小怎样变？折射率增大时透射场振幅为何比入射小？网格加密后反射/透射误差应怎样变化？",
"初值高斯脉冲同时向左右传播，右半反射后回到左探针；总场减真空参考才能提取反射。FDTD是时域有限差分、Courant S=0.5在真空中稳定，但在εr介质中波速较慢；网格色散、Mur一阶边界和有限脉冲带宽使数值Fresnel系数有约0.1%误差，不是解析解。介电常数在节点上阶跃，界面数值位置在N/2附近，未模拟磁损耗/色散/多层结构。",
[F("f_yee",1,"H_y^{n+1/2}(i)=H_y^{n-1/2}(i)+\\frac{S}{\\mu_r(i)}(E_z^n(i+1)-E_z^n(i))","一维Yee磁场更新；本模型μr=1，S=c dt/dx=0.5", [S("S","Courant数","1"),S("E_z","电场分量","V/m")]),
F("f_update",2,"E_z^{n+1}(i)=E_z^n(i)+\\frac{S}{\\varepsilon_r(i)}(H_y^{n+1/2}(i)-H_y^{n+1/2}(i-1))","电场更新；介质界面通过节点εr分布；两侧Mur一阶吸收边界", [S("\\varepsilon_r","相对介电常数","1")]),
F("f_fresnel",3,"r=\\frac{1-n}{1+n},\\qquad t=\\frac{2}{1+n},\\qquad n=\\sqrt{\\varepsilon_r}","垂直入射无限介质界面的Fresnel振幅系数；透射电场振幅不是能量透射率", [S("r","反射系数","1"),S("t","透射系数","1")]),
F("f_energy",4,"\\mathcal E=\\sum_i\\frac12\\varepsilon_r(i)E_i^2+\\sum_i\\frac12H_i^2","无损FDTD的能量；反射测量用总场减参考场，介质吸收为零", [S("\\mathcal E","数值电磁能量","任意单位")])],
[RF("rf_snapshots","一维FDTD脉冲在介质界面处反射与透射的快照"),RF("rf_timeseries","左侧反射差场与右侧透射场的时间序列")],[{"class":"任课教师","name":"任课教师","role":"模型与验证"}],TT),
verify={"analytic":"1d-fdtd-fresnel-interface","tolerance":0.05,"checks":["vacuum-limit","fresnel-reflection","fresnel-transmission","determinism"]})
def main():
 with TOP.open(encoding="utf-8-sig",newline="") as fh:rows=list(csv.DictReader(fh))
 by={r["title"]:r for r in rows}
 for sid,sp in M.items():
  t=by[sp["title"]];assert int(t["chapter_id"])==6
  m={"schema_version":"0.1","id":sid,"model_id":sid,"title":sp["title"],"chapter_id":6,"chapter":t["chapter"],"track":t["track"],"level":"flagship" if t["level"]=="旗舰" else "standard","knowledge_points":sp["kp"],"engine":sp["engine"],"params":sp["params"],"presets":sp["presets"],"views":sp["views"],"linkage":sp["link"],"info":sp["info"],"verification":sp["verify"],"teaching":{"quiz":True},"reviewed":True}
  (OUT/f"{sid}.json").write_text(json.dumps(m,ensure_ascii=False,indent=2)+"\n",encoding="utf-8");print("wrote",sid)
if __name__=="__main__":main()
