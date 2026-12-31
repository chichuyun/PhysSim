import { runModel, type ModelKind, type ModelParamsMap } from "../../models";
import { axisLabels, grid, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
import { withReveal } from "../reveal";
import { pow10Tex } from "../sci";
const tt=(lo:number,hi:number,n:number)=>Array.from({length:n+1},(_,i)=>niceTick(lo+((hi-lo)*i)/n));
function bounds(a:number[]){let mn=Math.min(...a),mx=Math.max(...a);if(!Number.isFinite(mn)||!Number.isFinite(mx)||mn===mx){mn-=1;mx+=1;}const d=(mx-mn)*.08;return[mn-d,mx+d];}
type Series={x:number[];y:number[];color:string;label?:string};
function drawSeries(ctx:any,W:number,H:number,T:any,series:Series[],xl:string,yl:string,title:string){
 ctx.fillStyle=T.paper;ctx.fillRect(0,0,W,H);const b=plotBox(W,H,98,34,24,62);const allx=series.flatMap(s=>s.x.filter(Number.isFinite)),ally=series.flatMap(s=>s.y.filter(Number.isFinite));const[x0,x1]=bounds(allx);const[y0,y1]=bounds(ally);
 grid(ctx,b,T,4,4,tt(x0,x1,4),tt(y0,y1,4));axisLabels(ctx,W,H,T,xl,yl);ctx.fillStyle=T.body;ctx.font="14px 'PhysSim Song', 'PhysSim Kai', serif";ctx.fillText(title,16,18);
 for(const s of series){const pts:Array<[number,number]>=(s.x as number[]).map((v,i):[number,number]|null=>Number.isFinite(v)&&Number.isFinite(s.y[i])?[b.l+(v-x0)/(x1-x0)*b.w,b.t+(1-(s.y[i]-y0)/(y1-y0))*b.h]:null).filter((v):v is[number,number]=>v!==null);if(pts.length>1)polyline(ctx,pts,s.color,1.8);else if(pts.length===1){ctx.fillStyle=s.color;ctx.beginPath();ctx.arc(pts[0][0],pts[0][1],4,0,7);ctx.fill();}}
}
function makeAdapter<K extends ModelKind>(kind:K,keys:(keyof ModelParamsMap[K])[],modes:[string,string][],series:(r:any,mode:string,T:any)=>Series[],labels:[string,string],axes:[string,string,string,string],readouts:(r:any)=>any[]):ViewAdapter<any>{
 return withReveal({duration:3,defaultMode:modes[0][0],modes:modes.map(([id,label])=>({id,label})),run:(p:any)=>{const q:Record<string,any>={};for(const k of keys)q[k as string]=p[k as string];return runModel(kind,q as ModelParamsMap[K]);},draw(ctx,W,H,r,s,T){const ss=series(r,s.mode,T);drawSeries(ctx,W,H,T,ss,axes[0],axes[1],ss[0]?.label??labels[0]);},charts(r,_s,T){const out=[0,1].map(i=>({title:labels[i],series:series(r,modes[i][0],T).map(q=>({x:q.x,y:q.y,color:q.color,width:1.6,label:q.label??""})),opts:{xLabel:axes[2],yLabel:axes[3],legend:false}}));return out as [any,any];},readouts});
}
const ro=(label:string,value:string,unit="",accent=false)=>{const m=/^(-?[\d.]+)e([+-]?\d+)$/i.exec(value);return {label,value:m?`$${pow10Tex(Number(m[2]),m[1])}$`:value,unit,accent};};
export const sech2Adapter=makeAdapter("sech2",["energy_ev","barrier_ev","barrier_width_nm","packet_width_nm","x_span_nm","duration_fs"],[["wave","波包分裂"],["scan","透射/反射"]],
 (r,m,T)=>m==="wave"?[{x:r.x_nm,y:r.probability_initial,color:T.external,label:"初始"},{x:r.x_nm,y:r.probability_final,color:T.speed,label:"末态"}]:[{x:r.x_nm,y:r.probability_final,color:T.speed,label:"末态"}],
 ["波包概率密度","透射/反射份额"],["x\\,/\\,\\text{nm}","|\\psi|^2","x\\,/\\,\\text{nm}","|\\psi|^2"],
 r=>[ro("透射概率 T",r.transmission.toFixed(5),"",true),ro("反射概率 R",r.reflection.toFixed(5),"",),ro("范数误差",r.norm_error.toExponential(2)),ro("势垒峰值",r.barrier_ev.toFixed(2),"eV"),ro("演化时长",r.duration_fs.toFixed(0),"fs"),ro("网格点数",String(r.grid_points))]);
export const lensingAdapter=makeAdapter("lensing",["impact_b","max_phi_deg","steps"],[["ray","光线轨迹"],["deflection","偏折扫描"]],
 (r,m,T)=>m==="ray"?[{x:r.trace_x,y:r.trace_y,color:T.energy,label:"光线"},{x:[0],y:[0],color:T.body,label:"黑洞"}]:[{x:r.scan_b,y:r.scan_deflection_deg,color:T.energy,label:"偏折角"}],
 ["史瓦西光线轨迹","偏折角随碰撞参数"],["x\\,/\\,M","y\\,/\\,M","b\\,/\\,M","\\alpha°"],
 r=>[ro("碰撞参数 b",r.impact_b.toFixed(2),"M",true),ro("临界 b",r.critical_b.toFixed(4),"M"),ro("状态",r.captured?"捕获":r.escape?"逃逸":"积分未决"),ro("偏折角",r.deflection_deg==null?"-":r.deflection_deg.toFixed(3),"°"),ro("最大方位角",r.total_phi_deg.toFixed(1),"°"),ro("最小半径",r.min_r.toFixed(3),"M")]);
export const openqAdapter=makeAdapter("openq",["t2_us","cycle_us","code_distance","physical_error","rounds"],[["coherence","相干衰减"],["threshold","纠错阈值"]],
 (r,m,T)=>m==="coherence"?[{x:r.time_us,y:r.coherence,color:T.speed,label:"相干项"},{x:r.time_us,y:r.purity,color:T.external,label:"纯度"}]:[{x:r.scan_p,y:r.scan_logical_error_d3,color:T.speed,label:"$d=3$"},{x:r.scan_p,y:r.scan_logical_error_d5,color:T.external,label:"$d=5$"},{x:r.scan_p,y:r.scan_logical_error_d9,color:T.energy,label:"$d=9$"},{x:r.scan_p,y:r.scan_p,color:T.muted,label:"$p$"}],
 ["相干性指数衰减","重复码逻辑错误率扫描"],["t\\,/\\,\\mu s","coherence","p","p_L"],
 r=>[ro("相干时间 T2",r.t2_us.toFixed(1),"μs",true),ro("周期相干因子",r.coherence_at_cycle.toFixed(4)),ro("单轮逻辑错误",r.logical_error_per_round.toExponential(3)),ro("无纠错错误",r.logical_error_per_round_no_qec.toExponential(3)),ro("改善倍数",r.logical_improvement.toFixed(2)),ro("R轮失败概率",r.logical_failure_over_rounds.toExponential(3))]);
export const lorentzAdapter=makeAdapter("lorentz",["beta","proper_lifetime_us","lab_distance_m","rest_length_m","scan_points"],[["gamma","洛伦兹因子"],["contraction","长度收缩"]],
 (r,m,T)=>m==="gamma"?[{x:r.scan_beta,y:r.scan_gamma,color:T.speed}]:[{x:r.scan_beta,y:r.scan_contracted_length_m,color:T.energy}],
 ["γ随β变化","飞船长度收缩"],["\\beta","\\gamma","\\beta","L\\,/\\,\\text m"],
 r=>[ro("洛伦兹因子 γ",r.gamma.toFixed(5),"",true),ro("实验室寿命",r.dilated_lifetime_us.toFixed(4),"μs"),ro("平均衰变长度",r.mean_decay_length_m.toFixed(1),"m"),ro("给定距离存活率",(r.survival_probability*100).toFixed(3),"%"),ro("收缩后长度",r.contracted_length_m.toFixed(4),"m"),ro("β",r.beta.toFixed(5))]);
export const reldynAdapter=makeAdapter("reldyn",["rest_energy_mev","potential_kv","initial_kinetic_mev","length_m","steps"],[["trajectory","能量轨迹"],["beta","速度 β"]],
 (r,m,T)=>m==="trajectory"?[{x:r.x_m,y:r.kinetic_mev,color:T.speed}]:[{x:r.x_m,y:r.beta,color:T.energy}],
 ["动能 $K$ 随位置 $x$ 的变化","相对论速度 $\\beta$ 随位置 $x$ 的变化"],["x\\,/\\,\\text m","K\\,/\\,\\text{MeV}","x\\,/\\,\\text m","\\beta"],
 r=>[ro("末动能",r.final_kinetic_mev.toFixed(6),"MeV",true),ro("解析末动能",r.analytic_final_kinetic_mev.toFixed(6),"MeV"),ro("末速度 β",r.beta_final.toFixed(6)),ro("末γ",r.gamma_final.toFixed(5)),ro("末动量",r.final_momentum_mev_c.toFixed(5),"MeV/c"),ro("能量闭合相对误差",r.energy_balance_rel_error.toExponential(2))]);
export const blackbodyAdapter=makeAdapter("blackbody",["temperature_k","wavelength_max_nm","samples"],[["spectrum","普朗克谱"],["temperatures","经典对照"]],
 (r,m,T)=>m==="spectrum"?[{x:r.wavelength_nm,y:r.spectral_exitance_w_m2_per_nm,color:T.speed},{x:r.wavelength_nm,y:r.rayleigh_jeans_w_m2_per_nm,color:T.external}]:[{x:r.wavelength_nm,y:r.spectral_exitance_w_m2_per_nm,color:T.speed},{x:r.wavelength_nm,y:r.rayleigh_jeans_w_m2_per_nm,color:T.external}],
 ["黑体单色辐出度","Rayleigh-Jeans 对照"],["\\lambda\\,/\\,\\text{nm}","M_\\lambda","\\lambda\\,/\\,\\text{nm}","M_\\lambda"],
 r=>[ro("温度",r.temperature_k.toFixed(0),"K",true),ro("维恩峰值波长",r.peak_wavelength_nm.toFixed(2),"nm"),ro("采样峰波长",r.peak_wavelength_numeric_nm.toFixed(2),"nm"),ro("峰值辐出度",r.peak_exitance_w_m2_per_nm.toExponential(3),"W/(m² nm)"),ro("总辐出度 σT⁴",r.total_exitance_w_m2.toExponential(3),"W/m²"),ro("数值积分相对误差",(r.stefan_relative_error*100).toFixed(2),"%")]);
export const photoelectricAdapter=makeAdapter("photoelectric",["wavelength_nm","work_function_ev","voltage_v","intensity"],[["iv","I-V 曲线"],["cutoff","红限与能量"]],
 (r,m,T)=>m==="iv"?[{x:r.voltage_scan_v,y:r.current_scan_na,color:T.speed}]:[{x:[r.wavelength_nm,r.cutoff_wavelength_nm],y:[r.max_kinetic_ev,0],color:T.external}],
 ["理想化光电流-电压","入射光子能量与红限"],["U\\,/\\,\\text V","I\\,/\\,\\text{nA}","\\lambda\\,/\\,\\text{nm}","K_{\\max}\\,/\\,\\text{eV}"],
 r=>[ro("光子能量",r.photon_energy_ev.toFixed(4),"eV",true),ro("最大初动能",r.max_kinetic_ev.toFixed(4),"eV"),ro("遏止电压",r.stopping_potential_v.toFixed(4),"V"),ro("红限波长",r.cutoff_wavelength_nm.toFixed(2),"nm"),ro("饱和光电流",r.saturation_current_na.toFixed(2),"nA"),ro("当前光电流",r.current_na.toFixed(3),"nA")]);
const comptonBaseAdapter=makeAdapter("compton",["energy_kev","angle_deg"],[["shift","波长差"],["energy","能量分配"]],
 (r,m,T)=>m==="shift"?[{x:r.angle_scan_deg,y:r.shift_scan_pm,color:T.energy}]:[{x:r.angle_scan_deg,y:r.scattered_energy_scan_kev,color:T.speed},{x:r.angle_scan_deg,y:r.recoil_angle_scan_deg,color:T.external}],
 ["康普顿波长差","散射光子能量与反冲角"],["\\theta°","\\Delta\\lambda\\,/\\,\\text{pm}","\\theta°","E^\\prime,\\,\\phi"],
 r=>[ro("波长差 Δλ",r.lambda_shift_pm.toFixed(5),"pm",true),ro("散射光子能量",r.scattered_energy_kev.toFixed(4),"keV"),ro("电子反冲动能",r.electron_kinetic_kev.toFixed(4),"keV"),ro("电子反冲角",r.electron_recoil_angle_deg.toFixed(3),"°"),ro("散射波长",r.lambda_scattered_pm.toFixed(5),"pm"),ro("反冲动量",r.electron_momentum_kev_c.toFixed(4),"keV/c")]);
export const comptonAdapter={...comptonBaseAdapter,charts(r:any,_s:any,T:any){
 const theta:number[]=r.angle_scan_deg;
 const shift={title:"康普顿波长差 $\\Delta\\lambda$",hint:"仅由 $\\theta$ 决定，与 $E$ 无关",series:[{x:theta,y:r.shift_scan_pm,color:T.energy,width:2.0,label:"$\\Delta\\lambda$"}],opts:{xLabel:"\\theta°",yLabel:"\\Delta\\lambda\\,/\\,\\text{pm}",legend:false,markerX:r.angle_deg,markerY:r.lambda_shift_pm}};
 const energy={title:"散射光子能量 $E^\\prime$",series:[{x:theta,y:r.scattered_energy_scan_kev,color:T.speed,width:2.0,label:"$E^\\prime$"}],opts:{xLabel:"\\theta°",yLabel:"E^\\prime\\,/\\,\\text{keV}",legend:false,markerX:r.angle_deg,markerY:r.scattered_energy_kev}};
 const recoil={title:"电子反冲角 $\\varphi$",series:[{x:theta,y:r.recoil_angle_scan_deg,color:T.external,width:2.0,label:"$\\varphi$"}],opts:{xLabel:"\\theta°",yLabel:"\\phi°",legend:false,markerX:r.angle_deg,markerY:r.electron_recoil_angle_deg}};
 return [shift,energy,recoil] as any;
}};
export const bohrAdapter=makeAdapter("bohr",["n_low","n_max"],[["levels","能级图"],["spectrum","发射谱线"]],
 (r,m,T)=>m==="levels"?[{x:r.level_n,y:r.level_energy_ev,color:T.speed}]:[{x:r.wavelength_nm,y:r.wavelength_nm.map(()=>1),color:T.external}],
 ["玻尔氢原子能级","线系谱线位置"],["n","E_n\\,/\\,\\text{eV}","\\lambda\\,/\\,\\text{nm}","relative intensity"],
 r=>[ro("线系",r.series_name,"",true),ro("能级数",String(r.level_n.length)),ro("第一条谱线",r.wavelength_nm[0].toFixed(3),"nm"),ro("线系极限",r.series_limit_nm.toFixed(3),"nm"),ro("R_H",r.rydberg_constant_m_inv.toFixed(1),"m^(-1)"),ro("基态能量",r.ground_energy_ev.toFixed(4),"eV")]);
export const debroglieAdapter=makeAdapter("debroglie",["accelerating_voltage_v","crystal_spacing_nm","order_max","angle_span_deg","samples"],[["pattern","衍射峰"],["voltage","散射角与波长"]],
 (r,m,T)=>[{x:r.scattering_angle_scan_deg,y:r.intensity_scan,color:T.speed}],
 ["电子衍射峰示意","动量波与晶格"],["\\phi°","relative intensity","\\phi°","relative intensity"],
 r=>[ro("德布罗意波长",r.wavelength_nm.toFixed(6),"nm",true),ro("布拉格角 θ_1",r.bragg_theta_deg.toFixed(3),"°"),ro("散射角 2θ_1",r.scattering_angle_deg.toFixed(3),"°"),ro("电子动量",r.electron_momentum_kg_m_s.toExponential(3),"kg m/s"),ro("动能",r.kinetic_energy_ev.toFixed(2),"eV"),ro("允许级次",r.bragg_orders.join(", "))]);
export const uncertaintyAdapter=makeAdapter("uncertainty",["sigma_x_nm","lifetime_fs","samples"],[["position","位置分布"],["momentum","动量分布"]],
 (r,m,T)=>m==="position"?[{x:r.x_nm,y:r.probability_x,color:T.speed}]:[{x:r.k_nm_inv,y:r.probability_k,color:T.energy}],
 ["位置概率密度 ψ(x)","动量概率密度 φ(k)"],["x\\,/\\,\\text{nm}","|\\psi|^2","k\\,/\\,\\text{nm}^{-1}","|\\phi(k)|^2"],
 r=>[ro("位置宽度 Δx",r.delta_x_nm.toFixed(3),"nm",true),ro("动量宽度 Δp",r.delta_p_kg_m_s.toExponential(3),"kg m/s"),ro("ΔxΔp / hbar",r.product_over_hbar.toFixed(6)),ro("能宽 ΔE",r.energy_width_ev.toFixed(5),"eV"),ro("ΔEΔt / hbar",r.energy_time_product_over_hbar.toFixed(6)),ro("寿命 Δt",r.lifetime_fs.toFixed(1),"fs")]);
export const wellAdapter=makeAdapter("well",["well_width_nm","quantum_number","barrier_height_ev","barrier_width_nm","particle_energy_ev"],[["levels","势阱能级"],["transmission","势垒透射"]],
 (r,m,T)=>m==="levels"?[{x:r.level_n,y:r.level_energy_ev,color:T.speed}]:[{x:r.energy_scan_ev,y:r.transmission_scan,color:T.external}],
 ["无限深势阱能级","矩形势垒透射谱"],["n","E_n\\,/\\,\\text{eV}","E\\,/\\,\\text{eV}","T"],
 r=>[ro("基态能量",r.ground_energy_ev.toFixed(4),"eV",true),ro("所选态能量",r.selected_level_energy_ev.toFixed(4),"eV"),ro("零点能",r.zero_point_energy_ev.toFixed(4),"eV"),ro("势垒透射率",r.barrier_transmission.toFixed(4)),ro("反射率",r.barrier_reflection.toFixed(4)),ro("势垒衰减常数",r.decay_constant_nm_inv.toFixed(3),"nm^(-1)")]);
export const spinAdapter=makeAdapter("spin",["analyzer_angle_deg","gradient_t_per_m","flight_length_m","speed_m_s","principal_n","orbital_l","magnetic_m"],[["probability","自旋概率"],["deflection","空间分裂"]],
 (r,m,T)=>{if(m==="probability"){const a=Array.from({length:181},(_,i)=>i);return [{x:a,y:a.map(v=>(1+Math.cos(v*Math.PI/180))/2),color:T.speed},{x:a,y:a.map(v=>(1-Math.cos(v*Math.PI/180))/2),color:T.external}];}return [{x:[0,r.gradient_t_per_m],y:[0,r.splitting_mm],color:T.energy}];},
 ["自旋投影概率 cos²(α/2), sin²(α/2)","斯特恩-盖拉赫分裂"],["\\alpha°","probability","\\partial B_z/\\partial z\\,/\\,T/m","\\Delta\\,/\\,\\text{mm}"],
 r=>[ro("P 自旋向上",r.probability_up.toFixed(4),"",true),ro("P 自旋向下",r.probability_down.toFixed(4)),ro("上束偏移",r.deflection_up_mm.toFixed(4),"mm"),ro("两束分裂",r.splitting_mm.toFixed(4),"mm"),ro("主壳容量 2n²",String(r.shell_capacity)),ro("亚壳容量 2(2l+1)",String(r.subshell_capacity))]);
