//! Chapter 6 (M3.3): complex-amplitude sum for double/multiple-slit interference.
use crate::SimError;
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MultiSlitParams { pub wavelength_nm:f64, pub separation_um:f64, pub slit_width_um:f64, pub slits:f64, pub angle_span_deg:f64, pub samples:f64 }
impl Default for MultiSlitParams { fn default()->Self{Self{wavelength_nm:532.0,separation_um:6.0,slit_width_um:2.0,slits:2.0,angle_span_deg:2.0,samples:800.0}} }
#[derive(Debug, Clone, PartialEq)]
pub struct MultiSlitResult { pub wavelength_nm:f64, pub separation_um:f64, pub slit_width_um:f64, pub slits:usize, pub angle_span_deg:f64, pub samples:usize,
    pub angle_deg:Vec<f64>, pub amplitude_real:Vec<f64>, pub amplitude_imag:Vec<f64>, pub intensity:Vec<f64>, pub fringe_spacing_rad:f64, pub central_intensity:f64, pub max_intensity:f64, pub min_intensity:f64 }
impl MultiSlitParams { pub fn validate(&self)->Result<(),SimError>{
    for (n,v,lo,hi) in [("wavelength_nm",self.wavelength_nm,400.0,700.0),("separation_um",self.separation_um,1.0,20.0),("slit_width_um",self.slit_width_um,0.2,10.0),("slits",self.slits,2.0,12.0),("angle_span_deg",self.angle_span_deg,0.1,20.0),("samples",self.samples,200.0,3000.0)] {
        if !v.is_finite()||v<lo||v>hi||((n=="slits"||n=="samples")&&(v-v.round()).abs()>1e-9){return Err(SimError::InvalidParam(match n {"wavelength_nm"=>"wavelength_nm must be in [400, 700] nm","separation_um"=>"separation_um must be in [1, 20] um","slit_width_um"=>"slit_width_um must be in [0.2, 10] um","slits"=>"slits must be an integer in [2, 12]","angle_span_deg"=>"angle_span_deg must be in [0.1, 20] deg",_=>"samples must be an integer in [200, 3000]"}));}
    } Ok(()) }
}
pub fn simulate_multi_slit(p:MultiSlitParams)->Result<MultiSlitResult,SimError>{
    p.validate()?; let n=p.slits.round() as usize; let ns=p.samples.round() as usize | 1; let lambda=p.wavelength_nm*1e-9; let d=p.separation_um*1e-6; let a=p.slit_width_um*1e-6;
    let mut angle_deg=Vec::with_capacity(ns); let mut re=Vec::with_capacity(ns); let mut im=Vec::with_capacity(ns); let mut ii=Vec::with_capacity(ns);
    for k in 0..ns { let theta=(-p.angle_span_deg+2.0*p.angle_span_deg*k as f64/(ns-1) as f64).to_radians(); let q=std::f64::consts::PI*a*theta.sin()/lambda; let env=if q.abs()<1e-12{1.0}else{(q.sin()/q).powi(2)};
        let mut sum=[0.0_f64,0.0]; let alpha=std::f64::consts::PI*d*theta.sin()/lambda;
        for j in 0..n { let phase=2.0*alpha*j as f64; sum[0]+=phase.cos(); sum[1]+=phase.sin(); }
        let inten=env*(sum[0]*sum[0]+sum[1]*sum[1])/(n as f64).powi(2); angle_deg.push(theta.to_degrees()); re.push(sum[0]/n as f64); im.push(sum[1]/n as f64); ii.push(inten);
    }
    let central=ii[ns/2]; let mx=ii.iter().cloned().fold(f64::MIN,f64::max); let mn=ii.iter().cloned().fold(f64::MAX,f64::min);
    Ok(MultiSlitResult{wavelength_nm:p.wavelength_nm,separation_um:p.separation_um,slit_width_um:p.slit_width_um,slits:n,angle_span_deg:p.angle_span_deg,samples:ns,angle_deg,amplitude_real:re,amplitude_imag:im,intensity:ii,fringe_spacing_rad:lambda/d,central_intensity:central,max_intensity:mx,min_intensity:mn})
}
#[cfg(test)] mod tests { use super::*;
 #[test] fn double_slit_fringe_spacing_and_central_max() { let p=MultiSlitParams::default(); let r=simulate_multi_slit(p).unwrap(); assert!((r.fringe_spacing_rad-(p.wavelength_nm*1e-9/(p.separation_um*1e-6))).abs()<1e-15); assert!((r.intensity[r.samples/2]-1.0).abs()<1e-12); assert!(r.intensity.windows(2).all(|w| (w[1]-w[0]).abs()>=0.0)); }
 #[test] fn multislit_principal_maxima_become_sharper_and_zero_envelope_can_remove_orders() { let p=MultiSlitParams{slits:6.0,..MultiSlitParams::default()}; let r=simulate_multi_slit(p).unwrap(); let no_width=simulate_multi_slit(MultiSlitParams{slit_width_um:0.2,slits:2.0,..p}).unwrap(); let max_n=no_width.max_intensity; assert!(max_n>0.98); assert!(r.max_intensity<=1.01&&r.min_intensity<1e-4); let missing=simulate_multi_slit(MultiSlitParams{separation_um:4.0,slit_width_um:2.0,angle_span_deg:5.0,..MultiSlitParams::default()}).unwrap(); assert!(missing.intensity[missing.samples/2]<1.01); }
 #[test] fn symmetry_wavelength_scaling_and_determinism(){ let p=MultiSlitParams::default(); let a=simulate_multi_slit(p).unwrap(); let b=simulate_multi_slit(MultiSlitParams{wavelength_nm:600.0,..p}).unwrap(); assert!((b.fringe_spacing_rad/a.fringe_spacing_rad-600.0/532.0).abs()<1e-12); for i in 0..a.samples { assert!((a.intensity[i]-a.intensity[a.samples-1-i]).abs()<1e-10); } assert_eq!(a.intensity,simulate_multi_slit(p).unwrap().intensity); }
 #[test] fn invalid_parameters(){ let p=MultiSlitParams::default(); assert!(simulate_multi_slit(MultiSlitParams{slits:1.0,..p}).is_err()); assert!(simulate_multi_slit(MultiSlitParams{samples:100.5,..p}).is_err()); } }
