//! P.1 (Chapter 7): Planck blackbody spectrum, Wien peak and Stefan-Boltzmann exitance.
use crate::SimError;
const H: f64 = 6.626_070_15e-34; const C: f64 = 299_792_458.0; const K: f64 = 1.380_649e-23; const SIGMA: f64 = 5.670_374_419e-8; const WIEN: f64 = 2.897_771_955e-3;
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct BlackbodyParams { pub temperature_k: f64, pub wavelength_max_nm: f64, pub samples: f64 }
impl Default for BlackbodyParams { fn default() -> Self { Self { temperature_k: 5800.0, wavelength_max_nm: 2000.0, samples: 800.0 } } }
#[derive(Debug, Clone, PartialEq)]
pub struct BlackbodyResult { pub temperature_k: f64, pub wavelength_max_nm: f64, pub samples: usize, pub wavelength_nm: Vec<f64>, pub spectral_exitance_w_m2_per_nm: Vec<f64>, pub peak_wavelength_nm: f64, pub peak_wavelength_numeric_nm: f64, pub peak_exitance_w_m2_per_nm: f64, pub total_exitance_w_m2: f64, pub integrated_exitance_w_m2: f64, pub stefan_relative_error: f64, pub rayleigh_jeans_w_m2_per_nm: Vec<f64> }
impl BlackbodyParams { pub fn validate(&self) -> Result<(), SimError> { for (v, lo, hi) in [(self.temperature_k, 100.0, 20000.0), (self.wavelength_max_nm, 500.0, 10000.0), (self.samples, 100.0, 1_000_000.0)] { if !v.is_finite() || v < lo || v > hi { return Err(SimError::InvalidParam("blackbody parameter out of range")); } } if (self.samples - self.samples.round()).abs() > 1e-9 { return Err(SimError::InvalidParam("samples must be an integer")); } Ok(()) } }
fn mev(wavelength_nm: f64, t: f64) -> f64 { let l = wavelength_nm * 1e-9; let x = H * C / (l * K * t); let e = 2.0 * std::f64::consts::PI * H * C * C / l.powi(5) / (x.exp() - 1.0); e * 1e-9 }
/// Fraction of blackbody exitance at wavelengths longer than `lmax`, i.e.
/// (15/pi^4) integral_0^x_cut t^3/(exp(t)-1) dt with x_cut = hc/(lmax kB T).
fn long_wave_tail_fraction(x_cut: f64) -> f64 {
    if !x_cut.is_finite() || x_cut <= 0.0 { return 0.0; }
    if x_cut > 80.0 { return 1.0; }
    let n = 4096usize;
    let h = x_cut / n as f64;
    let f = |x: f64| -> f64 {
        if x <= 0.0 { return 0.0; }
        let denom = x.exp() - 1.0;
        if denom <= 0.0 || !denom.is_finite() { 0.0 } else { x * x * x / denom }
    };
    let mut s = f(0.0) + f(x_cut);
    for i in 1..n {
        let w = if i % 2 == 1 { 4.0 } else { 2.0 };
        s += w * f(i as f64 * h);
    }
    let integral = s * h / 3.0;
    (integral * 15.0 / std::f64::consts::PI.powi(4)).clamp(0.0, 1.0)
}
pub fn simulate_blackbody(p: BlackbodyParams) -> Result<BlackbodyResult, SimError> {
    p.validate()?; let ns = p.samples.round() as usize; let lmax = p.wavelength_max_nm; let lmin = 10.0_f64.min(lmax / 100.0); let mut wl = Vec::with_capacity(ns); let mut sp = Vec::with_capacity(ns); let mut rj = Vec::with_capacity(ns); let mut maxv = 0.0; let mut maxl = 0.0;
    for j in 0..ns { let l = lmin + (lmax - lmin) * j as f64 / (ns - 1) as f64; let v = mev(l, p.temperature_k); wl.push(l); sp.push(v); rj.push(2.0 * std::f64::consts::PI * C * K * p.temperature_k / (l * 1e-9).powi(4) * 1e-9); if v > maxv { maxv = v; maxl = l; } }
    let mut integral = 0.0; for j in 0..ns - 1 { integral += 0.5 * (sp[j] + sp[j + 1]) * (wl[j + 1] - wl[j]); }
    let total = SIGMA * p.temperature_k.powi(4);
    let x_cut = H * C / (lmax * 1e-9 * K * p.temperature_k);
    integral += total * long_wave_tail_fraction(x_cut);
    let peak = WIEN / p.temperature_k * 1e9; let peakv = mev(peak, p.temperature_k);
    Ok(BlackbodyResult { temperature_k: p.temperature_k, wavelength_max_nm: lmax, samples: ns, wavelength_nm: wl, spectral_exitance_w_m2_per_nm: sp, peak_wavelength_nm: peak, peak_wavelength_numeric_nm: maxl, peak_exitance_w_m2_per_nm: peakv, total_exitance_w_m2: total, integrated_exitance_w_m2: integral, stefan_relative_error: (integral - total).abs() / total, rayleigh_jeans_w_m2_per_nm: rj })
}
#[cfg(test)] mod tests { use super::*;
 #[test] fn accepts_one_million_wavelength_samples_and_rejects_more() { let r = simulate_blackbody(BlackbodyParams { samples: 1_000_000.0, ..Default::default() }).unwrap(); assert_eq!(r.samples, 1_000_000); assert_eq!(r.wavelength_nm.len(), 1_000_000); assert!((r.wavelength_nm.last().unwrap() - r.wavelength_max_nm).abs() < 1e-9); assert!(simulate_blackbody(BlackbodyParams { samples: 1_000_001.0, ..Default::default() }).is_err()); }
 #[test] fn rayleigh_jeans_includes_pi_and_approaches_planck_at_long_wavelengths() { let r = simulate_blackbody(BlackbodyParams { wavelength_max_nm: 10000.0, samples: 1000.0, ..Default::default() }).unwrap(); let ratio = r.rayleigh_jeans_w_m2_per_nm.last().unwrap() / r.spectral_exitance_w_m2_per_nm.last().unwrap(); assert!(ratio > 0.9 && ratio < 1.4, "long-wave RJ/Planck ratio was {ratio}"); }
 #[test] fn wien_peak_matches_numeric_and_decreases_with_temperature() { let r = simulate_blackbody(BlackbodyParams::default()).unwrap(); assert!((r.peak_wavelength_nm - WIEN / 5800.0 * 1e9).abs() < 1e-6); assert!((r.peak_wavelength_numeric_nm / r.peak_wavelength_nm - 1.0).abs() < 0.01); let hot = simulate_blackbody(BlackbodyParams { temperature_k: 10000.0, ..Default::default() }).unwrap(); assert!(hot.peak_wavelength_nm < r.peak_wavelength_nm); }
 #[test] fn stefan_boltzmann_total_matches_numeric_integral() { let r = simulate_blackbody(BlackbodyParams { wavelength_max_nm: 5000.0, samples: 2500.0, ..Default::default() }).unwrap(); assert!((r.total_exitance_w_m2 / (SIGMA * 5800.0_f64.powi(4)) - 1.0).abs() < 1e-12); assert!(r.stefan_relative_error < 0.01, "stefan error {}", r.stefan_relative_error); assert!(r.spectral_exitance_w_m2_per_nm.iter().all(|v| *v > 0.0)); }
 #[test] fn default_range_with_long_wave_tail_closes_stefan_boltzmann() { let r = simulate_blackbody(BlackbodyParams::default()).unwrap(); assert!(r.stefan_relative_error < 0.01, "default stefan error {}", r.stefan_relative_error); let tail = long_wave_tail_fraction(1.0); assert!(tail > 0.0 && tail < 0.5); assert!(long_wave_tail_fraction(0.2) < tail); }
 #[test] fn higher_temperature_has_larger_exitance_and_rayleigh_jeans_diverges_in_uv() { let a = simulate_blackbody(BlackbodyParams::default()).unwrap(); let b = simulate_blackbody(BlackbodyParams { temperature_k: 9000.0, ..Default::default() }).unwrap(); assert!(b.total_exitance_w_m2 > a.total_exitance_w_m2); assert!(b.peak_exitance_w_m2_per_nm > a.peak_exitance_w_m2_per_nm); let short = a.wavelength_nm.iter().position(|x| *x > 200.0).unwrap(); assert!(a.rayleigh_jeans_w_m2_per_nm[short] > a.spectral_exitance_w_m2_per_nm[short]); assert_eq!(a.wavelength_nm.len(), a.samples); }
 #[test] fn invalid_parameters() { let p = BlackbodyParams::default(); assert!(simulate_blackbody(BlackbodyParams { temperature_k: 0.0, ..p }).is_err()); assert!(simulate_blackbody(BlackbodyParams { samples: 10.0, ..p }).is_err()); } }
