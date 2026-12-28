//! Chapter 6 (M3.3): characteristic-matrix thin-film stacks.
use crate::SimError;
type C=[f64;2];
fn mul(a:C,b:C)->C{[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]]}
fn add(a:C,b:C)->C{[a[0]+b[0],a[1]+b[1]]}
fn scale(a:C,s:f64)->C{[a[0]*s,a[1]*s]}
fn div(a:C,b:C)->C{let d=b[0]*b[0]+b[1]*b[1];[(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d]}
#[derive(Debug,Clone,Copy,PartialEq)]
pub struct ThinFilmParams{pub wavelength_nm:f64,pub n_substrate:f64,pub n_high:f64,pub n_low:f64,pub high_thickness_nm:f64,pub low_thickness_nm:f64,pub pairs:f64,pub incidence_deg:f64}
impl Default for ThinFilmParams{fn default()->Self{Self{wavelength_nm:550.0,n_substrate:1.52,n_high:2.3,n_low:1.38,high_thickness_nm:59.78,low_thickness_nm:99.64,pairs:1.0,incidence_deg:0.0}}}
#[derive(Debug,Clone,PartialEq)]
pub struct ThinFilmResult{pub wavelength_nm:f64,pub n_substrate:f64,pub n_high:f64,pub n_low:f64,pub high_thickness_nm:f64,pub low_thickness_nm:f64,pub pairs:usize,pub incidence_deg:f64,pub reflectance:f64,pub transmittance:f64,pub absorptance:f64,pub scan_wavelength_nm:Vec<f64>,pub scan_reflectance:Vec<f64>,pub scan_transmittance:Vec<f64>}
impl ThinFilmParams{pub fn validate(&self)->Result<(),SimError>{for(n,v,lo,hi)in[("wavelength_nm",self.wavelength_nm,400.0,800.0),("n_substrate",self.n_substrate,1.01,2.5),("n_high",self.n_high,1.2,4.0),("n_low",self.n_low,1.05,2.2),("high_thickness_nm",self.high_thickness_nm,0.0,500.0),("low_thickness_nm",self.low_thickness_nm,0.0,500.0),("pairs",self.pairs,1.0,6.0),("incidence_deg",self.incidence_deg,0.0,60.0)]{if !v.is_finite()||v<lo||v>hi||((n=="pairs")&&(v-v.round()).abs()>1e-9){return Err(SimError::InvalidParam("thin-film parameter out of range"));}}Ok(())}}
fn stack_rt(p:ThinFilmParams,lambda:f64)->(f64,f64){let theta=p.incidence_deg.to_radians();let n0=1.0;let sin_t=theta.sin()/p.n_substrate;let cos_s=(1.0-sin_t*sin_t).sqrt();let eta0=n0*theta.cos();let etas=p.n_substrate*cos_s;
    let mut b=[1.0_f64,0.0];let mut c=[etas,0.0];
    for k in 0..p.pairs.round() as usize{for (nn,dd) in [(p.n_low,p.low_thickness_nm),(p.n_high,p.high_thickness_nm)]{let sin_l=theta.sin()/nn;let cos_l=(1.0-sin_l*sin_l).sqrt();let delta=2.0*std::f64::consts::PI*nn*dd*cos_l/lambda;let eta=nn*cos_l;let m00=[delta.cos(),0.0];let m01=[0.0,delta.sin()/eta];let m10=[0.0,eta*delta.sin()];let m11=m00;let nb=add(mul(m00,b),mul(m01,c));let nc=add(mul(m10,b),mul(m11,c));b=nb;c=nc;}}
    let num=add(scale(b,eta0),c);let den=add(scale(b,eta0),scale(c,-1.0));let r=div(den,num);let r2=r[0]*r[0]+r[1]*r[1];let den2=num[0]*num[0]+num[1]*num[1];let t=4.0*eta0*etas/den2;(r2,t)
}
pub fn simulate_thin_film(p:ThinFilmParams)->Result<ThinFilmResult,SimError>{p.validate()?;let pairs=p.pairs.round() as usize;let mut pp=p;pp.pairs=pairs as f64;let (r,t)=stack_rt(pp,p.wavelength_nm);let mut wl=Vec::new();let mut rs=Vec::new();let mut ts=Vec::new();for k in 0..201{let l=400.0+400.0*k as f64/200.0;let (rr,tt)=stack_rt(pp,l);wl.push(l);rs.push(rr);ts.push(tt);}Ok(ThinFilmResult{wavelength_nm:p.wavelength_nm,n_substrate:p.n_substrate,n_high:p.n_high,n_low:p.n_low,high_thickness_nm:p.high_thickness_nm,low_thickness_nm:p.low_thickness_nm,pairs,incidence_deg:p.incidence_deg,reflectance:r,transmittance:t,absorptance:(1.0-r-t).max(0.0),scan_wavelength_nm:wl,scan_reflectance:rs,scan_transmittance:ts})
}
#[cfg(test)]mod tests{use super::*;
#[test]fn lossless_stack_conserves_energy(){let r=simulate_thin_film(ThinFilmParams::default()).unwrap();assert!((r.reflectance+r.transmittance-1.0).abs()<1e-8,"R {} T {}",r.reflectance,r.transmittance);assert!(r.absorptance<1e-8);for i in 0..201{assert!((r.scan_reflectance[i]+r.scan_transmittance[i]-1.0).abs()<1e-7);}}
#[test]fn quarter_wave_low_layer_antireflection_and_more_pairs_raise_reflectance(){let ar=ThinFilmParams{high_thickness_nm:0.0,pairs:1.0,..ThinFilmParams::default()};let r=simulate_thin_film(ar).unwrap();assert!(r.reflectance<0.02,"AR R {}",r.reflectance);let h=simulate_thin_film(ThinFilmParams::default()).unwrap();let h3=simulate_thin_film(ThinFilmParams{pairs:3.0,..ThinFilmParams::default()}).unwrap();assert!(h.reflectance>0.05);assert!(h3.reflectance>h.reflectance);}
#[test]fn oblique_incidence_and_wavelength_change_spectrum(){let p=ThinFilmParams::default();let a=simulate_thin_film(p).unwrap();let b=simulate_thin_film(ThinFilmParams{incidence_deg:40.0,..p}).unwrap();assert!((a.reflectance-b.reflectance).abs()>1e-4);let mut mx=0.0_f64;let mut mn=1.0_f64;for &v in &a.scan_reflectance{mx=mx.max(v);mn=mn.min(v);}assert!(mx>mn);assert_eq!(a.scan_reflectance,simulate_thin_film(p).unwrap().scan_reflectance);}
#[test]fn invalid_parameters(){let p=ThinFilmParams::default();assert!(simulate_thin_film(ThinFilmParams{pairs:0.5,..p}).is_err());assert!(simulate_thin_film(ThinFilmParams{incidence_deg:80.0,..p}).is_err());}}
