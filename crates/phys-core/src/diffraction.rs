//! Chapter 6 (M3.3): Fraunhofer single-slit and circular-aperture intensity.
use crate::SimError;
#[derive(Debug,Clone,Copy,PartialEq)]
pub struct DiffractionParams{pub wavelength_nm:f64,pub slit_width_um:f64,pub aperture_radius_um:f64,pub angle_span_deg:f64,pub samples:f64}
impl Default for DiffractionParams{fn default()->Self{Self{wavelength_nm:532.0,slit_width_um:10.0,aperture_radius_um:10.0,angle_span_deg:10.0,samples:800.0}}}
#[derive(Debug,Clone,PartialEq)]
pub struct DiffractionResult{pub wavelength_nm:f64,pub slit_width_um:f64,pub aperture_radius_um:f64,pub angle_span_deg:f64,pub samples:usize,pub theta_deg:Vec<f64>,pub slit_intensity:Vec<f64>,pub airy_intensity:Vec<f64>,pub slit_first_zero_deg:f64,pub airy_first_zero_deg:f64,pub airy_center_fwhm_deg:f64}
impl DiffractionParams{pub fn validate(&self)->Result<(),SimError>{for(n,v,lo,hi)in[("wavelength_nm",self.wavelength_nm,400.0,700.0),("slit_width_um",self.slit_width_um,1.0,50.0),("aperture_radius_um",self.aperture_radius_um,1.0,50.0),("angle_span_deg",self.angle_span_deg,1.0,30.0),("samples",self.samples,200.0,3000.0)]{if !v.is_finite()||v<lo||v>hi||((n=="samples")&&(v-v.round()).abs()>1e-9){return Err(SimError::InvalidParam("diffraction parameter out of range"));}}Ok(())}}
fn j1(x:f64)->f64{if x.abs()<1e-12{return 0.5*x;}let mut term=x*0.5;let mut sum=term;for k in 1..60{term*=-(x*x*0.25)/((k as f64)*(k as f64+1.0));sum+=term;if term.abs()<1e-16*sum.abs().max(1e-30){break;}}sum}
pub fn simulate_diffraction(p:DiffractionParams)->Result<DiffractionResult,SimError>{p.validate()?;let ns=p.samples.round() as usize | 1;let l=p.wavelength_nm*1e-9;let a=p.slit_width_um*1e-6;let radius=p.aperture_radius_um*1e-6;let mut theta_deg=Vec::with_capacity(ns);let mut slit=Vec::with_capacity(ns);let mut airy=Vec::with_capacity(ns);
    for j in 0..ns{let th=(-p.angle_span_deg+2.0*p.angle_span_deg*j as f64/(ns-1) as f64).to_radians();let s=th.sin();theta_deg.push(th.to_degrees());
        let u=std::f64::consts::PI*a*s/l;let slit_i=if u.abs()<1e-12{1.0}else{(u.sin()/u).powi(2)};
        let x=2.0*std::f64::consts::PI*radius*s/l;let airy_i=if x.abs()<1e-12{1.0}else{(2.0*j1(x)/x).powi(2)};slit.push(slit_i);airy.push(airy_i);
    }
    let slit_zero=(l/a).min(1.0).asin().to_degrees();let a0=1.22*l/(2.0*radius);let airy_zero=a0.min(1.0).asin().to_degrees();
    let target=0.5*airy[ns/2];let mut fwhm=0.0;for j in ns/2..ns-1{if airy[j]>=target&&airy[j+1]<target{let f=(airy[j]-target)/(airy[j]-airy[j+1]).max(1e-30);let th=theta_deg[j]+(theta_deg[j+1]-theta_deg[j])*f;fwhm=2.0*th;break;}}
    Ok(DiffractionResult{wavelength_nm:p.wavelength_nm,slit_width_um:p.slit_width_um,aperture_radius_um:p.aperture_radius_um,angle_span_deg:p.angle_span_deg,samples:ns,theta_deg,slit_intensity:slit,airy_intensity:airy,slit_first_zero_deg:slit_zero,airy_first_zero_deg:airy_zero,airy_center_fwhm_deg:fwhm})
}
#[cfg(test)]mod tests{use super::*;
#[test]fn single_slit_first_zero_and_central_peak(){let p=DiffractionParams::default();let r=simulate_diffraction(p).unwrap();let expected=(p.wavelength_nm*1e-9/(p.slit_width_um*1e-6)).asin().to_degrees();assert!((r.slit_first_zero_deg-expected).abs()<1e-9);assert!((r.slit_intensity[r.samples/2]-1.0).abs()<1e-12);assert!(r.slit_intensity.iter().all(|v|*v>=0.0&&*v<=1.0000001));}
#[test]fn airy_first_zero_close_to_bessel_root_and_central_max(){let r=simulate_diffraction(DiffractionParams{angle_span_deg:20.0,aperture_radius_um:5.0,..DiffractionParams::default()}).unwrap();let x0=2.0*std::f64::consts::PI*5e-6*(r.airy_first_zero_deg.to_radians().sin())/(532e-9);assert!((x0-3.8317).abs()<0.03,"x0 {x0}");assert!((r.airy_intensity[r.samples/2]-1.0).abs()<1e-12);assert!(r.airy_center_fwhm_deg>0.0);}
#[test]fn wavelength_and_aperture_scale_angles_inversely(){let p=DiffractionParams::default();let a=simulate_diffraction(p).unwrap();let b=simulate_diffraction(DiffractionParams{wavelength_nm:600.0,..p}).unwrap();assert!((b.airy_first_zero_deg.to_radians().sin()/a.airy_first_zero_deg.to_radians().sin()-600.0/532.0).abs()<1e-9);let c=simulate_diffraction(DiffractionParams{aperture_radius_um:20.0,..p}).unwrap();assert!(c.airy_first_zero_deg<a.airy_first_zero_deg);}
#[test]fn invalid_parameters(){let p=DiffractionParams::default();assert!(simulate_diffraction(DiffractionParams{samples:10.0,..p}).is_err());assert!(simulate_diffraction(DiffractionParams{wavelength_nm:100.0,..p}).is_err());}}
