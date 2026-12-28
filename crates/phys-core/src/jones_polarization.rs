//! Chapter 6 (M3.3): Jones matrices for a wave plate and analyzer.
use crate::SimError;
type C=[f64;2];
fn cm(a:C,b:C)->C{[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]]}
fn ca(a:C,b:C)->C{[a[0]+b[0],a[1]+b[1]]}
fn cs(a:C,s:f64)->C{[a[0]*s,a[1]*s]}
fn ex(t:f64)->C{[t.cos(),t.sin()]}
fn abs2(a:C)->f64{a[0]*a[0]+a[1]*a[1]}
fn rot(v:[C;2],t:f64)->[C;2]{let c=t.cos();let s=t.sin();[ca(cs(v[0],c),cs(v[1],s)),ca(cs(v[0],-s),cs(v[1],c))]}
#[derive(Debug,Clone,Copy,PartialEq)]
pub struct JonesParams{pub input_angle_deg:f64,pub waveplate_retardance_deg:f64,pub fast_axis_deg:f64,pub analyzer_angle_deg:f64,pub input_amplitude:f64}
impl Default for JonesParams{fn default()->Self{Self{input_angle_deg:0.0,waveplate_retardance_deg:90.0,fast_axis_deg:45.0,analyzer_angle_deg:90.0,input_amplitude:1.0}}}
#[derive(Debug,Clone,PartialEq)]
pub struct JonesResult{pub input_angle_deg:f64,pub waveplate_retardance_deg:f64,pub fast_axis_deg:f64,pub analyzer_angle_deg:f64,pub input_amplitude:f64,pub ex_real:f64,pub ex_imag:f64,pub ey_real:f64,pub ey_imag:f64,pub intensity_after_analyzer:f64,pub total_output_intensity:f64,pub stokes_in:Vec<f64>,pub stokes_out:Vec<f64>,pub ellipse_orientation_deg:f64,pub ellipticity_deg:f64,pub degree_polarization:f64,pub malus_intensity:f64}
impl JonesParams{pub fn validate(&self)->Result<(),SimError>{for(n,v,lo,hi)in[("input_angle_deg",self.input_angle_deg,0.0,90.0),("waveplate_retardance_deg",self.waveplate_retardance_deg,0.0,360.0),("fast_axis_deg",self.fast_axis_deg,0.0,180.0),("analyzer_angle_deg",self.analyzer_angle_deg,0.0,180.0),("input_amplitude",self.input_amplitude,0.2,2.0)]{if !v.is_finite()||v<lo||v>hi{return Err(SimError::InvalidParam("Jones parameter out of range"));}}Ok(())}}
fn stokes(e:[C;2])->[f64;4]{let sx=abs2(e[0]);let sy=abs2(e[1]);let s2=2.0*(e[0][0]*e[1][0]+e[0][1]*e[1][1]);let s3=2.0*(e[0][1]*e[1][0]-e[0][0]*e[1][1]);[sx+sy,sx-sy,s2,s3]}
pub fn simulate_jones(p:JonesParams)->Result<JonesResult,SimError>{p.validate()?;let a0=p.input_angle_deg.to_radians();let amp=p.input_amplitude;let e_in=[[amp*a0.cos(),0.0],[amp*a0.sin(),0.0]];let fast=p.fast_axis_deg.to_radians();let li=rot(e_in,fast);let lo=[li[0],cm(li[1],ex(-p.waveplate_retardance_deg.to_radians()))];let eo=rot(lo,-fast);let an=p.analyzer_angle_deg.to_radians();let proj=ca(cs(eo[0],an.cos()),cs(eo[1],an.sin()));let si=stokes(e_in);let so=stokes(eo);let psi=0.5*so[2].atan2(so[1]).to_degrees();let chi=0.5*(so[3]/so[0]).clamp(-1.0,1.0).asin().to_degrees();
Ok(JonesResult{input_angle_deg:p.input_angle_deg,waveplate_retardance_deg:p.waveplate_retardance_deg,fast_axis_deg:p.fast_axis_deg,analyzer_angle_deg:p.analyzer_angle_deg,input_amplitude:amp,ex_real:eo[0][0],ex_imag:eo[0][1],ey_real:eo[1][0],ey_imag:eo[1][1],intensity_after_analyzer:abs2(proj),total_output_intensity:abs2(eo[0])+abs2(eo[1]),stokes_in:si.to_vec(),stokes_out:so.to_vec(),ellipse_orientation_deg:psi,ellipticity_deg:chi,degree_polarization:1.0,malus_intensity:amp.powi(2)*(p.analyzer_angle_deg-p.input_angle_deg).to_radians().cos().powi(2)})}
#[cfg(test)]mod tests{use super::*;
#[test]fn malus_law_when_waveplate_is_identity(){let p=JonesParams{waveplate_retardance_deg:0.0,fast_axis_deg:0.0,input_angle_deg:30.0,..JonesParams::default()};for a in [0.0,30.0,60.0,90.0,120.0]{let rr=simulate_jones(JonesParams{analyzer_angle_deg:a,..p}).unwrap();let expected=p.input_amplitude.powi(2)*(a.to_radians()-p.input_angle_deg.to_radians()).cos().powi(2);assert!((rr.intensity_after_analyzer-expected).abs()<1e-12);}}
#[test]fn quarter_wave_plate_produces_circular_polarization(){let r=simulate_jones(JonesParams{waveplate_retardance_deg:90.0,fast_axis_deg:0.0,input_angle_deg:45.0,..JonesParams::default()}).unwrap();assert!(r.stokes_out[3].abs()>0.99);assert!(r.stokes_out[1].abs()+r.stokes_out[2].abs()<1e-9);assert!((r.ellipticity_deg.abs()-45.0).abs()<1e-9);}
#[test]fn half_wave_flips_and_is_deterministic(){let p=JonesParams{input_angle_deg:20.0,waveplate_retardance_deg:180.0,fast_axis_deg:0.0,analyzer_angle_deg:0.0,..JonesParams::default()};let r=simulate_jones(p).unwrap();assert!(r.ey_imag.abs()<1e-9&&r.ex_real>0.0&&r.ey_real<0.0);assert_eq!(r.stokes_out,simulate_jones(p).unwrap().stokes_out);}
#[test]fn invalid_parameters(){let p=JonesParams::default();assert!(simulate_jones(JonesParams{input_angle_deg:100.0,..p}).is_err());assert!(simulate_jones(JonesParams{input_amplitude:0.0,..p}).is_err());}}
