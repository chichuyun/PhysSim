//! Chapter 6 (M3.3): 1-D Yee FDTD pulse reflection at a dielectric interface.
use crate::SimError;
#[derive(Debug,Clone,Copy,PartialEq)]
pub struct FdtdParams{pub eps_r:f64,pub n_cells:f64,pub steps:f64,pub pulse_width_cells:f64}
impl Default for FdtdParams{fn default()->Self{Self{eps_r:4.0,n_cells:400.0,steps:800.0,pulse_width_cells:14.0}}}
#[derive(Debug,Clone,PartialEq)]
pub struct FdtdResult{pub eps_r:f64,pub refractive_index:f64,pub n_cells:usize,pub steps:usize,pub pulse_width_cells:f64,pub courant:f64,pub interface_cell:usize,pub probe_left:usize,pub probe_right:usize,pub time_steps:Vec<f64>,pub left_total:Vec<f64>,pub left_reference:Vec<f64>,pub right_total:Vec<f64>,pub right_reference:Vec<f64>,pub snapshot_stride:usize,pub snapshot_steps:Vec<f64>,pub x_cells:Vec<f64>,pub snapshots:Vec<f32>,pub r_numeric:f64,pub t_numeric:f64,pub r_fresnel:f64,pub t_fresnel:f64,pub r_abs_error:f64,pub t_abs_error:f64}
impl FdtdParams{pub fn validate(&self)->Result<(),SimError>{for(n,v,lo,hi)in[("eps_r",self.eps_r,1.0,9.0),("n_cells",self.n_cells,100.0,800.0),("steps",self.steps,400.0,2000.0),("pulse_width_cells",self.pulse_width_cells,8.0,40.0)]{if !v.is_finite()||v<lo||v>hi||((n=="n_cells"||n=="steps")&&(v-v.round()).abs()>1e-9){return Err(SimError::InvalidParam("FDTD parameter out of range"));}}Ok(())}}
fn run_fdtd(n:usize,steps:usize,eps_r:f64,sigma:f64)->(Vec<f64>,Vec<f64>,Vec<f64>,Vec<f64>,Vec<Vec<f64>>){
    let s=0.5_f64;let x0=(n as f64*0.2).round() as usize;let eps:Vec<f64>=(0..n).map(|i|if i<n/2{1.0}else{eps_r}).collect();
    let mut e=vec![0.0_f64;n];let mut h=vec![0.0_f64;n-1];for i in 0..n{let dx=(i as f64-x0 as f64)/sigma;e[i]=(-0.5*dx*dx).exp();}
    let left=(n as f64*0.375).round() as usize;let right=(n as f64*0.625).round() as usize;
    let mut lt=vec![0.0;steps+1];let mut lr=vec![0.0;steps+1];let mut rt=vec![0.0;steps+1];let mut rr=vec![0.0;steps+1];let snap_frames=61;let mut snaps=Vec::new();let snap_stride=(steps/(snap_frames-1)).max(1);
    snaps.push(e.clone());lt[0]=e[left];lr[0]=e[left];rt[0]=e[right];rr[0]=e[right];
    let bc=(s-1.0)/(s+1.0);
    for step in 1..=steps{
        for i in 0..n-1{h[i]+=s*(e[i+1]-e[i]);}
        let e0_old=e[0];let e1_old=e[1];let en2_old=e[n-2];let en_old=e[n-1];
        for i in 1..n-1{e[i]+=s/eps[i]*(h[i]-h[i-1]);}
        e[0]=e1_old+bc*(e[1]-e0_old);
        e[n-1]=en2_old+bc*(e[n-2]-en_old);
        lt[step]=e[left];lr[step]=e[left];rt[step]=e[right];rr[step]=e[right];
        if step%snap_stride==0&&snaps.len()<snap_frames{snaps.push(e.clone());}
    }
    (lt,lr,rt,rr,snaps)
}
pub fn simulate_fdtd(p:FdtdParams)->Result<FdtdResult,SimError>{
    p.validate()?;let n=p.n_cells.round() as usize;let steps=p.steps.round() as usize;
    let (lt,_lr_total,rt,_rr_total,snaps_total)=run_fdtd(n,steps,p.eps_r,p.pulse_width_cells);
    let (ref_left,_lr_ref,ref_right,_rr_ref,_snaps_ref)=run_fdtd(n,steps,1.0,p.pulse_width_cells);
    let left=(n as f64*0.375).round() as usize;let right=(n as f64*0.625).round() as usize;
    let mut diff=vec![0.0;steps+1];let mut inc_peak=1e-30_f64;let mut ref_trans_peak=1e-30_f64;
    for k in 0..=steps{diff[k]=lt[k]-ref_left[k];inc_peak=inc_peak.max(ref_left[k].abs());ref_trans_peak=ref_trans_peak.max(ref_right[k].abs());}
    let mut r_signed=0.0;let mut r_abs=0.0;for &d in &diff{if d.abs()>r_abs{r_abs=d.abs();r_signed=d;}}
    let r_num=r_signed/inc_peak;let mut t_peak=1e-30;for &v in &rt{if v.abs()>t_peak{t_peak=v.abs();}}let t_num=t_peak/ref_trans_peak;
    let nref=p.eps_r.sqrt();let r_f=(1.0-nref)/(1.0+nref);let t_f=2.0/(1.0+nref);
    let snap_stride=(steps/60).max(1);let mut time_steps=Vec::new();let mut ltotal=Vec::new();let mut lref=Vec::new();let mut rtotal=Vec::new();let mut rref=Vec::new();
    for k in (0..=steps).step_by(2){time_steps.push(k as f64);ltotal.push(lt[k]);lref.push(ref_left[k]);rtotal.push(rt[k]);rref.push(ref_right[k]);}
    let x_cells:Vec<f64>=(0..n).map(|i|i as f64).collect();let mut snapshots=Vec::new();let mut snapshot_steps=Vec::new();
    for (j,frame) in snaps_total.iter().enumerate(){snapshot_steps.push((j*snap_stride) as f64);for &v in frame{snapshots.push(v as f32);}}
    Ok(FdtdResult{eps_r:p.eps_r,refractive_index:nref,n_cells:n,steps,pulse_width_cells:p.pulse_width_cells,courant:0.5,interface_cell:n/2,probe_left:left,probe_right:right,time_steps,left_total:ltotal,left_reference:lref,right_total:rtotal,right_reference:rref,snapshot_stride:snap_stride,snapshot_steps,x_cells,snapshots,r_numeric:r_num,t_numeric:t_num,r_fresnel:r_f,t_fresnel:t_f,r_abs_error:(r_num-r_f).abs(),t_abs_error:(t_num-t_f).abs()})
}
#[cfg(test)]mod tests{use super::*;
#[test]fn vacuum_interface_has_no_reflection_and_unit_transmission(){let r=simulate_fdtd(FdtdParams{eps_r:1.0,steps:600.0,n_cells:300.0,..FdtdParams::default()}).unwrap();assert!(r.r_abs_error<0.02,"r numeric {} fresnel {}",r.r_numeric,r.r_fresnel);assert!(r.t_abs_error<0.05,"t numeric {} fresnel {}",r.t_numeric,r.t_fresnel);}
#[test]fn dielectric_interface_matches_fresnel_reflection_and_transmission(){let r=simulate_fdtd(FdtdParams{eps_r:4.0,steps:800.0,..FdtdParams::default()}).unwrap();assert!(r.r_numeric<0.0,"r numeric {}",r.r_numeric);assert!(r.r_abs_error<0.08,"r numeric {} fresnel {} err {}",r.r_numeric,r.r_fresnel,r.r_abs_error);assert!(r.t_abs_error<0.08,"t numeric {} fresnel {} err {}",r.t_numeric,r.t_fresnel,r.t_abs_error);}
#[test]fn snapshots_and_timeseries_are_finite_and_deterministic(){let p=FdtdParams{n_cells:200.0,steps:400.0,..FdtdParams::default()};let a=simulate_fdtd(p).unwrap();let b=simulate_fdtd(p).unwrap();assert_eq!(a.snapshots,b.snapshots);assert_eq!(a.left_total,b.left_total);assert_eq!(a.snapshots.len(),61*200);assert!(a.snapshots.iter().all(|v|v.is_finite()));assert!(a.time_steps.len()>=a.steps/2);assert_eq!(a.snapshot_steps.len(),61);}
#[test]fn invalid_parameters(){let p=FdtdParams::default();assert!(simulate_fdtd(FdtdParams{eps_r:0.5,..p}).is_err());assert!(simulate_fdtd(FdtdParams{steps:100.5,..p}).is_err());}}
