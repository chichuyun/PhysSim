# -*- coding: utf-8 -*-
from pathlib import Path
import csv
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import rcParams,font_manager
BASE=Path(__file__).resolve().parent.parent;D=BASE/"项目文档/data/p1";OUT=BASE/"ui/public/figures"
cjk=BASE/"temp/fonts-src/SourceHanSerifCN-Regular.otf"
if cjk.exists():font_manager.fontManager.addfont(str(cjk))
rcParams["font.family"]=["Source Han Serif CN","SimSun","Microsoft YaHei"];rcParams["axes.unicode_minus"]=False;rcParams["font.size"] = 11;rcParams["mathtext.fontset"]="custom";rcParams["mathtext.rm"]="Bookman Old Style";rcParams["mathtext.it"]="Bookman Old Style:italic";rcParams["mathtext.bf"]="Bookman Old Style:bold";rcParams["mathtext.cal"]="georgia:italic";rcParams["axes.labelsize"] = 14;rcParams["axes.titlesize"] = 12;rcParams["legend.fontsize"] = 10;rcParams["axes.linewidth"]=1.5;rcParams["xtick.direction"]="in";rcParams["ytick.direction"]="in";rcParams["xtick.top"]=True;rcParams["ytick.right"]=True;rcParams["savefig.dpi"]=190;rcParams["svg.fonttype"]="path";rcParams["svg.hashsalt"]="physsim-p1";rcParams["savefig.bbox"]="standard";rcParams["savefig.pad_inches"]=0.06
B,O,G,R,P,GRAY,GRID="#1f77b4","#ff7f0e","#2ca02c","#d62728","#9467bd","#7f7f7f","#dfe6ee"
def rows(n):
 with (D/n).open(encoding="utf-8",newline="") as f:return list(csv.DictReader(f))
def style(ax):ax.grid(color=GRID,lw=.7);ax.set_axisbelow(True)
def save(fig,mid,fid):
 d=OUT/mid;d.mkdir(parents=True,exist_ok=True);fig.tight_layout(); fig.savefig(d/f"{fid}.png",facecolor="white");fig.tight_layout(); fig.savefig(d/f"{fid}.svg",facecolor="white",format="svg");plt.close(fig);print("wrote",mid,fid)
def plot(mid,fid,title,xl,yl,ss,legend=False,xlog=False,ylog=False):
 fig,ax=plt.subplots(figsize=(6.2,3.1))
 for x,y,c,lab,ls in ss:
  kw={"ls":"--"} if ls else {}
  if xlog:ax.semilogx(x,y,color=c,lw=1.7,label=lab,**kw)
  elif ylog:ax.semilogy(x,y,color=c,lw=1.7,label=lab,**kw)
  else:ax.plot(x,y,color=c,lw=1.7,label=lab,**kw)
 ax.set_xlabel(xl);ax.set_ylabel(yl);ax.set_title(title,fontsize=12)
 if legend:ax.legend(frameon=False,fontsize=10)
 if ylog:ax.set_yscale("log")
 if xlog:ax.set_xscale("log")
 style(ax);save(fig,mid,fid)
def col(a,k):return np.array([float(r[k]) for r in a])
def sech2():
 a=rows("sech2_wave.csv");x=col(a,"x_nm");pi=col(a,"probability_initial");pf=col(a,"probability_final");v=col(a,"potential_ev")
 fig,ax=plt.subplots(figsize=(6.2,3.1));ax.plot(x,pi,color=B,lw=1.4,label="初始概率密度");ax.plot(x,pf,color=O,lw=1.4,label="80 fs 后概率密度");ax.set_xlabel("x / nm");ax.set_ylabel(r"$|\psi|^2$ / nm$^{-1}$");ax.set_title("sech² 势垒中电子波包的反射与透射分裂");ax.legend(frameon=False,fontsize=10);style(ax);save(fig,"sech2-wavepacket-tunneling","rf_wave")
 b=rows("sech2_barrier_scan.csv");plot("sech2-wavepacket-tunneling","rf_scan","势垒升高时隧穿透射率迅速下降",r"$V_0$ / eV","几率 T, R",[(col(b,"barrier_ev"),col(b,"transmission"),B,"透射 T",False),(col(b,"barrier_ev"),col(b,"reflection"),R,"反射 R",True)],True,False,True)
def lensing():
 a=rows("lensing_trace.csv");x=col(a,"x_M");y=col(a,"y_M")
 fig,ax=plt.subplots(figsize=(6.2,4.4));ax.plot(x,y,color=G,lw=1.5);ax.scatter([0],[0],color="black",s=15);ax.set_aspect("equal");ax.set_xlabel("x / M");ax.set_ylabel("y / M");ax.set_title("史瓦西黑洞周围光线偏折轨迹(b=10M)");style(ax);save(fig,"schwarzschild-lensing","rf_ray")
 b=rows("lensing_scan.csv");bs=col(b,"b_M");dd=col(b,"deflection_deg");mask=np.array([r["captured"]=="false" for r in b]);dd2=np.where(mask,dd,np.nan)
 fig,ax=plt.subplots(figsize=(6.2,3.1));ax.plot(bs,dd2,color=G,lw=1.7);ax.axvline(5.1961524,color=R,ls="--",label="临界 b=3√3 M");ax.set_xlabel("碰撞参数 b / M");ax.set_ylabel(r"偏折角 $\alpha$ / deg");ax.set_title("引力透镜偏折角随碰撞参数变化：临界值附近急剧增大");ax.legend(frameon=False,fontsize=10);style(ax);save(fig,"schwarzschild-lensing","rf_deflection")
def openq():
 a=rows("open_coherence.csv");t=col(a,"time_us");c=col(a,"coherence");pu=col(a,"purity");fig,ax=plt.subplots(figsize=(6.2,3.1));ax.plot(t,c,color=B,lw=1.7,label="相干项 e^{-t/T2}");ax.plot(t,pu,color=O,lw=1.7,label="纯度高阶项");ax.set_xlabel("t / μs");ax.set_ylabel("归一化量");ax.set_title("开放量子系统：T2=50 μs 时相干性指数衰减");ax.legend(frameon=False,fontsize=10);style(ax);save(fig,"open-quantum-decoherence","rf_coherence")
 a=rows("open_threshold.csv");p=col(a,"p");fig,ax=plt.subplots(figsize=(6.2,3.1));ax.plot(p,col(a,"logical_d3"),color=B,label="d=3 重复码");ax.plot(p,col(a,"logical_d5"),color=O,label="d=5 重复码");ax.plot(p,col(a,"logical_d9"),color=G,label="d=9 重复码");ax.plot(p,p,color=GRAY,ls="--",lw=1,label="物理错误率 p");ax.set_xscale("log");ax.set_yscale("log");ax.set_xlabel("单次物理错误率 p");ax.set_ylabel("每轮逻辑错误率");ax.set_title("重复码多数表决：低于交叉阈值时更大码距抑制逻辑错误");ax.legend(frameon=False,fontsize=10);style(ax);save(fig,"open-quantum-decoherence","rf_threshold")
def lorentz():
 a=rows("lorentz_scan.csv");be=col(a,"beta");plot("lorentz-transforms","rf_gamma","洛伦兹因子随 β 增大而发散",r"$\beta=v/c$",r"$\gamma=1/\sqrt{1-\beta^2}$",[(be,col(a,"gamma"),B,"γ",False)])
 plot("lorentz-transforms","rf_contraction","尺缩效应：高速时静止长度被洛伦兹收缩",r"$\beta=v/c$","收缩后长度 / m",[(be,col(a,"contracted_length_m"),P,"L=L0/γ",False)])
def relativistic():
 a=rows("rel_trajectory.csv");plot("relativistic-accelerator","rf_trajectory","电子被200 kV加速：相对论动能随位置线性增加","x / m","动能 / MeV",[(col(a,"x_m"),col(a,"kinetic_mev"),B,"K(x)",False)])
 v=rows("rel_voltage_scan.csv");plot("relativistic-accelerator","rf_beta","加速电压升高时末速度趋于光速但不超过 c","加速电压 / kV",r"$\beta_f$",[(col(v,"potential_kv"),col(v,"beta_final"),O,"末速度 β",False)])
def blackbody():
 a=rows("blackbody_spectrum.csv");w=col(a,"wavelength_nm");fig,ax=plt.subplots(figsize=(6.2,3.1));ax.plot(w,col(a,"planck"),color=G,lw=1.8,label="普朗克公式");ax.plot(w,col(a,"rayleigh_jeans"),color=O,lw=1.4,ls="--",label="Rayleigh-Jeans 紫外灾难");ax.set_xlabel(r"$\lambda$ / nm");ax.set_ylabel("单色辐出度 / (W m$^{-2}$ nm$^{-1}$)");ax.set_title("5800 K 黑体辐射谱：普朗克公式消除紫外发散");ax.legend(frameon=False,fontsize=10);style(ax);save(fig,"blackbody-planck","rf_spectrum")
 a=rows("blackbody_temperatures.csv");fig,ax=plt.subplots(figsize=(6.2,3.1));
 for T,c in [(3000.0,B),(5800.0,O),(9000.0,R)]:
  q=[r for r in a if abs(float(r["temperature_k"])-T)<.1];ax.plot([float(r["wavelength_nm"]) for r in q],[float(r["spectral_exitance"]) for r in q],color=c,lw=1.7,label=rf"$T={T:.0f}\,\mathrm{{K}}$")
 ax.set_xlim(100,3000);ax.set_xlabel(r"$\lambda$ / nm");ax.set_ylabel("单色辐出度");ax.set_title("温度升高：峰值向短波移动且总辐出度迅速增大");ax.legend(frameon=False,fontsize=10);style(ax);save(fig,"blackbody-planck","rf_temperatures")
def photoelectric():
 a=rows("photoelectric_iv.csv");plot("photoelectric-effect","rf_iv","光电效应饱和光电流与遏止电压：理想化 I–V 曲线","电压 / V","光电流 / nA",[(col(a,"voltage_v"),col(a,"current_na"),B,"光电流",False)])
 a=rows("photoelectric_wavelength.csv");plot("photoelectric-effect","rf_cutoff","光子能量与逸出功：短波发射电子、长波低于红限无发射","波长 / nm","最大初动能 / eV",[(col(a,"wavelength_nm"),col(a,"max_kinetic_ev"),O,"最大初动能",False)],False,False,False)
def compton():
 a=rows("compton_scan.csv");plot("compton-scattering","rf_shift","康普顿波长差只由散射角决定，180°时最大 2λC","散射角 / deg",r"$\Delta\lambda$ / pm",[(col(a,"angle_deg"),col(a,"shift_pm"),P,"Δλ",False)])
 plot("compton-scattering","rf_energy","散射光子能量随散射角下降，反冲电子带余能","散射角 / deg","能量 / keV",[(col(a,"angle_deg"),col(a,"scattered_energy_kev"),B,"散射光子 E′",False)],False)
def bohr():
 a=rows("bohr_levels.csv");n=col(a,"n");e=col(a,"energy_ev");fig,ax=plt.subplots(figsize=(6.2,3.1));ax.plot(n,e,"o-",color=B,lw=1.5);ax.axhline(0,color=GRAY,lw=1);ax.set_xlabel("主量子数 n");ax.set_ylabel(r"$E_n$ / eV");ax.set_title("玻尔氢原子能级：$E_n=-13.6\\,\\mathrm{eV}/n^2$ 负能级");style(ax);save(fig,"bohr-hydrogen","rf_levels")
 a=rows("bohr_spectrum.csv");x=col(a,"wavelength_nm");y=np.ones(len(x));fig,ax=plt.subplots(figsize=(6.2,2.5));ax.vlines(x,0,1,color=O,lw=2);ax.set_yticks([]);ax.set_xlabel("波长 / nm");ax.set_title("巴尔末系发射谱线波长");style(ax);save(fig,"bohr-hydrogen","rf_spectrum")
def debroglie():
 a=rows("debroglie_pattern.csv");plot("debroglie-electron","rf_pattern","54 V 电子被镍晶体衍射：散射峰会聚在布拉格角附近","散射角 φ / deg","相对强度",[(col(a,"scattering_angle_deg"),col(a,"intensity"),G,"有限宽峰示意",False)])
 a=rows("debroglie_voltage_scan.csv");plot("debroglie-electron","rf_voltage","加速电压升高时电子波长缩短、布拉格角减小","加速电压 / V","波长 nm / 散射角 °",[(col(a,"voltage_v"),col(a,"wavelength_nm"),B,r"$\lambda$ / nm",False),(col(a,"voltage_v"),col(a,"scattering_angle_deg"),O,r"$2\theta$ / deg",False)],True)
def uncertainty():
 a=rows("uncertainty_x.csv");plot("uncertainty-slit","rf_position","最小不确定度高斯波包：位置概率密度","x / nm",r"$|\psi(x)|^2$ / nm$^{-1}$",[(col(a,"x_nm"),col(a,"probability"),B,"位置概率",False)])
 a=rows("uncertainty_k.csv");plot("uncertainty-slit","rf_momentum","高斯波包的动量谱：位置越窄，动量展宽越宽",r"$k$ / nm$^{-1}$",r"$|\phi(k)|^2$",[(col(a,"k_nm_inv"),col(a,"probability"),P,"动量概率",False)])
def well():
 a=rows("well_levels.csv");fig,ax=plt.subplots(figsize=(6.2,3.1));ax.plot(col(a,"n"),col(a,"energy_ev"),"o-",color=B,lw=1.5);ax.set_xlabel("量子数 n");ax.set_ylabel(r"$E_n$ / eV");ax.set_title("一维无限深势阱：能级按 n² 量子化且零点能非零");style(ax);save(fig,"infinite-well-tunneling","rf_levels")
 a=rows("well_transmission.csv");plot("infinite-well-tunneling","rf_transmission","矩形势垒透射率随入射能量变化(共振与隧穿区)","入射能量 / eV","透射率 T",[(col(a,"energy_ev"),col(a,"transmission"),O,"T(E)",False)])
def spin():
 a=rows("spin_probability.csv");plot("spin-stern-gerlach","rf_probability","自旋向上态经与 z 轴成 α 的检偏器：P向上=cos²(α/2)","检偏角 α / deg","自旋投影概率",[(col(a,"analyzer_angle_deg"),col(a,"p_up"),B,"P向上",False),(col(a,"analyzer_angle_deg"),col(a,"p_down"),O,"P向下",False)],True)
 a=rows("spin_deflection.csv");plot("spin-stern-gerlach","rf_deflection","斯特恩–盖拉赫分裂：磁场梯度加倍使上下两束分裂加倍","磁场梯度 / (T/m)","两束分裂 / mm",[(col(a,"gradient_t_m"),col(a,"splitting_mm"),P,"分裂间距",False)])
if __name__=="__main__":sech2();lensing();openq();lorentz();relativistic();blackbody();photoelectric();compton();bohr();debroglie();uncertainty();well();spin()
