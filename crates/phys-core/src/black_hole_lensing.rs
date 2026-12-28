//! P.1 (Chapter 7): null geodesics in the Schwarzschild metric, units M=G=c=1.
use crate::SimError;
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct LensingParams { pub impact_b: f64, pub max_phi_deg: f64, pub steps: f64 }
impl Default for LensingParams { fn default() -> Self { Self { impact_b: 10.0, max_phi_deg: 720.0, steps: 6000.0 } } }
#[derive(Debug, Clone, PartialEq)]
pub struct LensingResult { pub impact_b: f64, pub max_phi_deg: f64, pub steps: usize, pub critical_b: f64, pub captured: bool, pub escape: bool, pub deflection_deg: Option<f64>, pub total_phi_deg: f64, pub min_r: f64, pub windings: f64, pub trace_phi_deg: Vec<f64>, pub trace_r: Vec<f64>, pub trace_x: Vec<f64>, pub trace_y: Vec<f64>, pub scan_b: Vec<f64>, pub scan_deflection_deg: Vec<f64>, pub scan_captured: Vec<bool>, pub scan_min_r: Vec<f64> }
impl LensingParams { pub fn validate(&self) -> Result<(), SimError> { if !self.impact_b.is_finite() || self.impact_b < 2.0 || self.impact_b > 30.0 { return Err(SimError::InvalidParam("impact_b must be in [2, 30] M")); } if !self.max_phi_deg.is_finite() || self.max_phi_deg < 180.0 || self.max_phi_deg > 1440.0 { return Err(SimError::InvalidParam("max_phi_deg must be in [180, 1440] deg")); } if !self.steps.is_finite() || self.steps < 1000.0 || self.steps > 30000.0 || (self.steps - self.steps.round()).abs() > 1e-9 { return Err(SimError::InvalidParam("steps must be an integer in [1000, 30000]")); } Ok(()) } }
fn deriv(u: f64, w: f64) -> (f64, f64) { (w, -u + 3.0 * u * u) }
fn trace(b: f64, max_phi: f64, steps: usize, keep: bool) -> (Option<f64>, bool, bool, f64, Vec<f64>, Vec<f64>, Vec<f64>, Vec<f64>) {
    let r_start = 1000.0_f64; let mut u = 1.0 / r_start; let mut w = (1.0 / (b * b) - u * u + 2.0 * u * u * u).max(0.0).sqrt(); let dphi = max_phi / steps as f64;
    let mut phi = 0.0; let mut min_r = r_start; let mut captured = false; let mut escaped = false; let mut defl = None;
    let mut tp = Vec::new(); let mut tr = Vec::new(); let mut tx = Vec::new(); let mut ty = Vec::new();
    if keep { tp.push(0.0); tr.push(r_start); tx.push(r_start); ty.push(0.0); }
    let mut had_turn = false;
    for i in 0..steps {
        // RK4 for u'' = -u + 3 u^2
        let a = deriv(u, w); let u2 = u + 0.5 * dphi * a.0; let w2 = w + 0.5 * dphi * a.1; let b2 = deriv(u2, w2);
        let u3 = u + 0.5 * dphi * b2.0; let w3 = w + 0.5 * dphi * b2.1; let c = deriv(u3, w3);
        let u4 = u + dphi * c.0; let w4 = w + dphi * c.1; let d = deriv(u4, w4);
        u += dphi / 6.0 * (a.0 + 2.0 * b2.0 + 2.0 * c.0 + d.0); w += dphi / 6.0 * (a.1 + 2.0 * b2.1 + 2.0 * c.1 + d.1);
        phi += dphi; let r = 1.0 / u.max(1e-15); if r < min_r { min_r = r; }
        if keep && i % ((steps / 1200).max(1)) == 0 { tp.push(phi.to_degrees()); tr.push(r); tx.push(r * phi.cos()); ty.push(r * phi.sin()); }
        if w < 0.0 { had_turn = true; }
        if u >= 0.5 { captured = true; break; }
        if had_turn && u <= 1.0 / r_start { escaped = true; let baseline = std::f64::consts::PI - 2.0 * (b / r_start).asin(); defl = Some((phi - baseline).to_degrees()); break; }
    }
    (defl, captured, escaped, min_r, tp, tr, tx, ty)
}
pub fn simulate_lensing(p: LensingParams) -> Result<LensingResult, SimError> {
    p.validate()?; let steps = p.steps.round() as usize; let max_phi = p.max_phi_deg.to_radians(); let (defl, cap, esc, minr, tp, tr, tx, ty) = trace(p.impact_b, max_phi, steps, true);
    let mut scan_b = Vec::new(); let mut scan_d = Vec::new(); let mut scan_c = Vec::new(); let mut scan_r = Vec::new();
    for k in 0..91 { let b = 2.0 + (30.0 - 2.0) * k as f64 / 90.0; let (d, c, _e, mr, _, _, _, _) = trace(b, max_phi, (steps / 2).max(1000), false); scan_b.push(b); scan_d.push(d.unwrap_or(f64::NAN)); scan_c.push(c); scan_r.push(mr); }
    let total_phi = tp.last().copied().unwrap_or(0.0); Ok(LensingResult { impact_b: p.impact_b, max_phi_deg: p.max_phi_deg, steps, critical_b: 3.0 * 3.0_f64.sqrt(), captured: cap, escape: esc, deflection_deg: defl, total_phi_deg: total_phi, min_r: minr, windings: total_phi / 360.0, trace_phi_deg: tp, trace_r: tr, trace_x: tx, trace_y: ty, scan_b, scan_deflection_deg: scan_d, scan_captured: scan_c, scan_min_r: scan_r })
}
#[cfg(test)] mod tests { use super::*;
 #[test] fn weak_field_deflection_approaches_four_over_b() { let r = simulate_lensing(LensingParams { impact_b: 30.0, ..Default::default() }).unwrap(); let d = r.deflection_deg.unwrap(); let weak = (4.0 / 30.0_f64).to_degrees(); assert!(r.escape && !r.captured); assert!(d > weak && d < weak + 1.1, "d {} weak {}", d, weak); }
 #[test] fn critical_impact_parameter_splits_capture_and_escape() { let cap = simulate_lensing(LensingParams { impact_b: 5.19, ..Default::default() }).unwrap(); let esc = simulate_lensing(LensingParams { impact_b: 5.21, ..Default::default() }).unwrap(); assert!(cap.captured && !cap.escape); assert!(esc.escape && !esc.captured); assert!((esc.critical_b - 5.1961524).abs() < 1e-6); }
 #[test] fn strong_field_has_large_deflection_and_multiple_windings() { let r = simulate_lensing(LensingParams { impact_b: 5.21, max_phi_deg: 1080.0, steps: 10000.0 }).unwrap(); let d = r.deflection_deg.unwrap(); assert!(d > 90.0, "deflection {d}"); assert!(r.windings > 0.5); assert!(r.min_r > 2.0); assert_eq!(r.trace_x.len(), r.trace_y.len()); }
 #[test] fn deterministic_and_invalid_parameters() { let p = LensingParams { steps: 1000.0, impact_b: 20.0, ..Default::default() }; let a = simulate_lensing(p).unwrap(); assert_eq!(a.trace_r, simulate_lensing(p).unwrap().trace_r); let bad = LensingParams { impact_b: 1.0, ..p }; assert!(simulate_lensing(bad).is_err()); } }
