//! P.1 (Chapter 7): Special-relativity time dilation and length contraction.
use crate::SimError;
const C: f64 = 299_792_458.0;
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct LorentzParams { pub beta: f64, pub proper_lifetime_us: f64, pub lab_distance_m: f64, pub rest_length_m: f64, pub scan_points: f64 }
impl Default for LorentzParams { fn default() -> Self { Self { beta: 0.995, proper_lifetime_us: 2.2, lab_distance_m: 1000.0, rest_length_m: 100.0, scan_points: 101.0 } } }
#[derive(Debug, Clone, PartialEq)]
pub struct LorentzResult { pub beta: f64, pub gamma: f64, pub proper_lifetime_us: f64, pub dilated_lifetime_us: f64, pub mean_decay_length_m: f64, pub lab_distance_m: f64, pub survival_probability: f64, pub rest_length_m: f64, pub contracted_length_m: f64, pub scan_beta: Vec<f64>, pub scan_gamma: Vec<f64>, pub scan_contracted_length_m: Vec<f64> }
impl LorentzParams { pub fn validate(&self) -> Result<(), SimError> { for (v, lo, hi) in [(self.beta, 0.01, 0.99999), (self.proper_lifetime_us, 0.1, 10.0), (self.lab_distance_m, 1.0, 1_000_000.0), (self.rest_length_m, 0.1, 10000.0), (self.scan_points, 21.0, 501.0)] { if !v.is_finite() || v < lo || v > hi { return Err(SimError::InvalidParam("Lorentz parameter out of range")); } } if (self.scan_points - self.scan_points.round()).abs() > 1e-9 { return Err(SimError::InvalidParam("scan_points must be an integer")); } Ok(()) } }
pub fn simulate_lorentz(p: LorentzParams) -> Result<LorentzResult, SimError> {
    p.validate()?; let g = 1.0 / (1.0 - p.beta * p.beta).sqrt(); let tau_s = p.proper_lifetime_us * 1e-6; let dilated = g * p.proper_lifetime_us; let length = p.beta * C * dilated * 1e-6; let survival = (-p.lab_distance_m / length).exp(); let contracted = p.rest_length_m / g;
    let ns = p.scan_points.round() as usize; let mut sb = Vec::new(); let mut sg = Vec::new(); let mut sl = Vec::new();
    for k in 0..ns { let beta = 0.01 + (0.999 - 0.01) * k as f64 / (ns - 1) as f64; let gg = 1.0 / (1.0 - beta * beta).sqrt(); sb.push(beta); sg.push(gg); sl.push(p.rest_length_m / gg); }
    Ok(LorentzResult { beta: p.beta, gamma: g, proper_lifetime_us: p.proper_lifetime_us, dilated_lifetime_us: dilated, mean_decay_length_m: length, lab_distance_m: p.lab_distance_m, survival_probability: survival, rest_length_m: p.rest_length_m, contracted_length_m: contracted, scan_beta: sb, scan_gamma: sg, scan_contracted_length_m: sl })
}
#[cfg(test)] mod tests { use super::*;
 #[test] fn gamma_and_dilated_lifetime_match_standard_values() { let r = simulate_lorentz(LorentzParams::default()).unwrap(); assert!((r.gamma - 1.0 / (1.0 - 0.995_f64 * 0.995).sqrt()).abs() < 1e-12); assert!(r.gamma > 9.0 && r.gamma < 11.0); assert!((r.dilated_lifetime_us / r.proper_lifetime_us - r.gamma).abs() < 1e-12); assert!((r.contracted_length_m - r.rest_length_m / r.gamma).abs() < 1e-12); assert!(r.dilated_lifetime_us > r.proper_lifetime_us && r.contracted_length_m < r.rest_length_m); }
 #[test] fn muon_survival_increases_with_beta_and_decreases_with_distance() { let p = LorentzParams { lab_distance_m: 1000.0, ..Default::default() }; let a = simulate_lorentz(p).unwrap(); let b = simulate_lorentz(LorentzParams { beta: 0.9, ..p }).unwrap(); let c = simulate_lorentz(LorentzParams { lab_distance_m: 5000.0, ..p }).unwrap(); assert!(a.survival_probability > b.survival_probability); assert!(c.survival_probability < a.survival_probability); assert!(a.survival_probability > 0.0 && a.survival_probability < 1.0); }
 #[test] fn scan_monotonic_gamma_and_contraction() { let r = simulate_lorentz(LorentzParams::default()).unwrap(); assert!(r.scan_gamma.windows(2).all(|w| w[1] > w[0])); assert!(r.scan_contracted_length_m.windows(2).all(|w| w[1] < w[0])); assert!((r.scan_gamma[0] - 1.00005).abs() < 1e-3); }
 #[test] fn invalid_parameters() { let p = LorentzParams::default(); assert!(simulate_lorentz(LorentzParams { beta: 1.0, ..p }).is_err()); assert!(simulate_lorentz(LorentzParams { scan_points: 10.5, ..p }).is_err()); } }
