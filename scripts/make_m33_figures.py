# -*- coding: utf-8 -*-
from pathlib import Path
import csv, json
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import rcParams, font_manager
BASE=Path(__file__).resolve().parent.parent; DATA=BASE/"项目文档/data/m33"; OUT=BASE/"ui/public/figures"
cjk=BASE/"temp/fonts-src/SourceHanSerifCN-Regular.otf"
if cjk.exists(): font_manager.fontManager.addfont(str(cjk))
rcParams["font.family"]=["Source Han Serif CN","SimSun","Microsoft YaHei"];rcParams["axes.unicode_minus"]=False;rcParams["font.size"] = 11;rcParams["mathtext.fontset"]="custom";rcParams["mathtext.rm"]="Bookman Old Style";rcParams["mathtext.it"]="Bookman Old Style:italic";rcParams["mathtext.bf"]="Bookman Old Style:bold";rcParams["mathtext.cal"]="georgia:italic";rcParams["axes.labelsize"] = 14;rcParams["axes.titlesize"] = 12;rcParams["legend.fontsize"] = 10;rcParams["axes.linewidth"]=1.5;rcParams["xtick.direction"]="in";rcParams["ytick.direction"]="in";rcParams["xtick.top"]=True;rcParams["ytick.right"]=True;rcParams["savefig.dpi"]=190;rcParams["svg.fonttype"]="path";rcParams["svg.hashsalt"]="physsim-m33";rcParams["savefig.bbox"]="standard";rcParams["savefig.pad_inches"]=0.06
B,O,G,R,P,GRAY,GRID="#1f77b4","#ff7f0e","#2ca02c","#d62728","#9467bd","#7f7f7f","#dfe6ee"
def rows(n):
 with (DATA/n).open(encoding="utf-8",newline="") as f:return list(csv.DictReader(f))
def style(ax):ax.grid(color=GRID,lw=.7);ax.set_axisbelow(True)
def save(fig,mid,fid):
 d=OUT/mid;d.mkdir(parents=True,exist_ok=True);fig.tight_layout(); fig.savefig(d/f"{fid}.png",facecolor="white");fig.tight_layout(); fig.savefig(d/f"{fid}.svg",facecolor="white",format="svg");plt.close(fig);print("wrote",mid,fid)
def plt1(mid,fid,title,xl,yl,series,legend=False,logx=False):
 fig,ax=plt.subplots(figsize=(6.2,3.1))
 for x,y,col,lab,dash in series:
  if logx: ax.semilogx(x,y,color=col,lw=1.7,label=lab,**({"ls":"--"} if dash else {}))
  else: ax.plot(x,y,color=col,lw=1.7,label=lab,**({"ls":"--"} if dash else {}))
 ax.set_xlabel(xl);ax.set_ylabel(yl);ax.set_title(title,fontsize=12)
 if legend:ax.legend(frameon=False,fontsize=10)
 style(ax);save(fig,mid,fid)
def multi():
 a=rows("multi_pattern.csv");t=np.array([float(r["theta_deg"]) for r in a]);I=np.array([float(r["intensity"]) for r in a]);re=np.array([float(r["real"]) for r in a]);im=np.array([float(r["imag"]) for r in a])
 plt1("multi-slit-interference","rf_pattern","双缝干涉强度：中央主极大与等间距条纹",r"$\theta$ / deg",r"$I/I_0$",[(t,I,B,"强度",False)])
 fig,ax=plt.subplots(figsize=(6.2,3.8));ax.plot(re,im,color=B,lw=1.0,alpha=.8);ax.set_aspect("equal");ax.set_xlabel("归一化复振幅实部");ax.set_ylabel("虚部");ax.set_title("双缝复振幅在复平面上的轨迹");style(ax);save(fig,"multi-slit-interference","rf_complex")
def jones():
 a=rows("jones_malus.csv");x=np.array([float(r["analyzer_deg"]) for r in a]);y=np.array([float(r["intensity"]) for r in a])
 plt1("jones-polarization","rf_malus","波片 + 检偏器透射光强随检偏角变化",r"$\alpha$ / deg",r"$I/I_0$",[(x,y,B,"透射强度",False)])
 v=json.load(open(BASE/"项目文档/data/m33_verification.json",encoding="utf-8"))["jones"];s1,s2,s3=v["stokes_out"][1:];psi=np.deg2rad(v["orientation_deg"]);chi=np.deg2rad(v["ellipticity_deg"])
 fig,ax=plt.subplots(figsize=(6.2,4.0));th=np.linspace(0,2*np.pi,200);a0=np.cos(chi);b0=np.sin(chi);ex=a0*np.cos(th);ey=b0*np.sin(th);xx=ex*np.cos(psi)-ey*np.sin(psi);yy=ex*np.sin(psi)+ey*np.cos(psi);ax.plot(xx,yy,color=P,lw=2);ax.set_aspect("equal");ax.axhline(0,color=GRAY,lw=.7);ax.axvline(0,color=GRAY,lw=.7);ax.set_xlim(-1.3,1.3);ax.set_ylim(-1.3,1.3);ax.set_xlabel(r"$E_x$");ax.set_ylabel(r"$E_y$");ax.set_title("输出偏振椭圆 (Stokes S1,S2,S3)");style(ax);save(fig,"jones-polarization","rf_ellipse")
def diffraction():
 a=rows("diffraction_pattern.csv");t=np.array([float(r["theta_deg"]) for r in a]);s=np.array([float(r["slit_intensity"]) for r in a]);ay=np.array([float(r["airy_intensity"]) for r in a])
 plt1("diffraction-aperture","rf_slit","单缝衍射因子：第一极小与沿角度的 sinc² 包络",r"$\theta$ / deg",r"$I/I_0$",[(t,s,B,"单缝",False)])
 plt1("diffraction-aperture","rf_airy","圆孔 Airy 斑：主极大、第一极小与旁瓣",r"$\theta$ / deg",r"$I/I_0$",[(t,ay,O,"圆孔 Airy",False)])
def fresnel():
 a=rows("fresnel_scan.csv");z=np.array([float(r["z_m"]) for r in a]);I=np.array([float(r["intensity_ratio"]) for r in a])
 plt1("fresnel-zone-aperture","rf_scan","圆形孔径轴上强度随距离振荡：半波带整数明暗交替",r"$z$ / m",r"$I/I_0$",[(z,I,B,"轴上强度",False)])
 p=rows("fresnel_phasor.csv");cr=np.array([float(r["cum_re"]) for r in p]);ci=np.array([float(r["cum_im"]) for r in p]);k=np.arange(len(cr))
 fig,ax=plt.subplots(figsize=(6.2,3.6));ax.plot(cr,ci,"o-",color=P,ms=3,lw=1);ax.scatter([1],[0],color=B,zorder=4,label="无衍射自由光 E=1");ax.set_xlabel("复振幅实部");ax.set_ylabel("虚部");ax.set_title("半波带相量：相邻带反相、量级相同");ax.legend(frameon=False,fontsize=10);style(ax);save(fig,"fresnel-zone-aperture","rf_phasor")
def white():
 a=rows("white_reflectance.csv");w=np.array([float(r["wavelength_nm"]) for r in a]);rr=np.array([float(r["reflectance"]) for r in a])
 plt1("white-light-grating","rf_film","白光薄膜干涉反射谱：相长与相消随波长周期分布",r"$\lambda$ / nm","反射强度",[(w,rr,B,"薄膜反射",False)])
 g=rows("white_grating.csv");ww=np.array([float(r["wavelength_nm"]) for r in g]);th=np.array([float(r["theta_deg"]) for r in g]);orders=np.array([int(r["order"]) for r in g])
 fig,ax=plt.subplots(figsize=(6.2,3.1));
 for m in sorted(set(orders)):
  q=orders==m;ax.scatter(ww[q],th[q],s=3,label=f"m={m}")
 ax.set_xlabel(r"$\lambda$ / nm");ax.set_ylabel(r"$\theta$ / deg");ax.set_title("光栅色散：波长越长衍射角越大，不同级次分布");ax.legend(frameon=False,fontsize=10);style(ax);save(fig,"white-light-grating","rf_grating")
def thin():
 a=rows("thinfilm_main.csv");w=np.array([float(r["wavelength_nm"]) for r in a]);rr=np.array([float(r["reflectance"]) for r in a]);tt=np.array([float(r["transmittance"]) for r in a])
 plt1("thin-film-characteristic-matrix","rf_spectrum","高/低折射率交替膜堆的反射与透射谱",r"$\lambda$ / nm","R, T",[(w,rr,B,"反射率 R",False),(w,tt,O,"透射率 T",False)],True)
 ar=rows("thinfilm_ar.csv");arR=np.array([float(r["reflectance"]) for r in ar])
 plt1("thin-film-characteristic-matrix","rf_ar","四分之一波低折射率增透膜与高反膜反射率对照",r"$\lambda$ / nm","反射率 R",[(w,arR,G,"增透膜(单层低折射率)",False),(w,rr,B,"高反膜堆",False)],True)
def newton():
 a=rows("newton_radial.csv");r=np.array([float(x["radius_mm"]) for x in a]);I=np.array([float(x["intensity"]) for x in a])
 plt1("newton-rings","rf_radial","牛顿环等厚干涉：中心暗、向外条纹逐渐变密",r"$r$ / mm","反射强度",[(r,I,B,"反射强度",False)])
 d=rows("newton_dark.csv");m=np.array([float(x["order"]) for x in d]);r2=np.array([float(x["radius2_mm2"]) for x in d])
 plt1("newton-rings","rf_dark","暗环半径平方对环次数的线性关系：斜率 λR",r"$m$",r"$r_m^2$ / mm$^2$",[(m,r2,P,"暗环数据",False)])
def grating():
 a=rows("grating_pattern.csv");t=np.array([float(x["theta_deg"]) for x in a]);I=np.array([float(x["intensity"]) for x in a])
 plt1("grating-diffraction","rf_pattern","1000 缝光栅衍射图样：窄主极大与单缝包络",r"$\theta$ / deg","相对强度",[(t,I,B,"强度",False)])
 o=rows("grating_orders.csv");mm=np.array([float(x["order"]) for x in o]);ang=np.array([float(x["theta_deg"]) for x in o]);missing=np.array([x["missing"]=="true" for x in o]);Rkw=np.array([float(x["resolving_power"]) for x in o])/1000
 fig,ax=plt.subplots(figsize=(6.2,3.1));ax.scatter(ang[~missing],mm[~missing],color=B,s=35,label="可见主极大");ax.scatter(ang[missing],mm[missing],color=R,marker="x",s=60,label="缺级");ax.set_xlabel(r"$\theta$ / deg");ax.set_ylabel("级次 m");ax.set_title("光栅方程、缺级与分辨本领 R=mN");ax.legend(frameon=False);style(ax);save(fig,"grating-diffraction","rf_orders")
def fdtd():
 a=rows("fdtd_snapshots.csv");g={}
 for x in a:g.setdefault(int(x["snapshot"]),([],[]))[0].append(float(x["x_cell"]));g[int(x["snapshot"])][1].append(float(x["field"]))
 fig,ax=plt.subplots(figsize=(6.2,3.1));
 for j,(x,y) in g.items():ax.plot(x,np.array(y)+j*0.8,lw=1.1,label=f"snap {j}")
 ax.axvline(200,color=GRAY,ls="--",lw=1);ax.set_xlabel("FDTD 网格 x");ax.set_ylabel("电场 Ez + 偏移");ax.set_title("一维 FDTD 脉冲传播：在介质界面部分反射、部分透射");ax.legend(frameon=False,fontsize=10);style(ax);save(fig,"fdtd-interface","rf_snapshots")
 t=rows("fdtd_timeseries.csv");k=np.array([float(x["step"]) for x in t]);lt=np.array([float(x["left_total"]) for x in t]);lr=np.array([float(x["left_reference"]) for x in t]);rt=np.array([float(x["right_total"]) for x in t]);rr=np.array([float(x["right_reference"]) for x in t])
 plt1("fdtd-interface","rf_timeseries","左侧反射脉冲与右侧透射脉冲的时间序列", "step", "电场 Ez",[(k,lt-lr,B,"左侧总场-参考",False),(k,rt,O,"右侧总场",False),(k,rr,G,"右侧参考",True)],True)
if __name__=="__main__":multi();jones();diffraction();fresnel();white();thin();newton();grating();fdtd()
