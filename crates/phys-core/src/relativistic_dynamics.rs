//! P.1 (Chapter 7): relativistic momentum/energy integration under a uniform accelerating field.
use crate::SimError;
const C: f64 = 299_792_458.0;
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RelDynamicsParams { pub rest_energy_mev: f64, pub potential_kv: f64, pub initial_kinetic_mev: f64, pub length_m: f64, pub steps: f64 }
impl Default for RelDynamicsParams { fn default() -> Self { Self { rest_energy_mev: 0.511, potential_kv: 200.0, initial_kinetic_mev: 0.0, length_m: 0.2, steps: 600.0 } } }
#[derive(Debug, Clone, PartialEq)]
pub struct RelDynamicsResult { pub rest_energy_mev: f64, pub potential_kv: f64, pub initial_kinetic_mev: f64, pub length_m: f64, pub steps: usize, pub electric_field_mev_m: f64, pub final_kinetic_mev: f64, pub energy_gain_mev: f64, pub final_momentum_mev_c: f64, pub gamma_initial: f64, pub gamma_final: f64, pub beta_initial: f64, pub beta_final: f64, pub analytic_final_kinetic_mev: f64, pub energy_balance_rel_error: f64, pub exceeded_c_before: bool, pub time_m_c: Vec<f64>, pub x_m: Vec<f64>, pub kinetic_mev: Vec<f64>, pub momentum_mev_c: Vec<f64>, pub beta: Vec<f64> }
impl RelDynamicsParams { pub fn validate(&self) -> Result<(), SimError> { for (v, lo, hi) in [(self.rest_energy_mev, 0.01, 2000.0), (self.potential_kv, 0.0, 1_000_000.0), (self.initial_kinetic_mev, 0.0, 1_000_000.0), (self.length_m, 0.001, 1000.0), (self.steps, 50.0, 5000.0)] { if !v.is_finite() || v < lo || v > hi { return Err(SimError::InvalidParam("relativistic dynamics parameter out of range")); } } if (self.steps - self.steps.round()).abs() > 1e-9 { return Err(SimError::InvalidParam("steps must be an integer")); } Ok(()) } }
pub fn simulate_rel_dynamics(p: RelDynamicsParams) -> Result<RelDynamicsResult, SimError> {
    p.validate()?; let m = p.rest_energy_mev; let gain_total = p.potential_kv * 0.001; let f = gain_total / p.length_m; let k0 = p.initial_kinetic_mev; let e0 = k0 + m; let p0 = (k0 * (k0 + 2.0 * m)).max(0.0).sqrt(); let kf = k0 + gain_total; let ef = kf + m; let pf = (kf * (kf + 2.0 * m)).sqrt(); let bf = pf / ef;
    let steps = p.steps.round() as usize; let tmax = 2.0 * p.length_m / bf.max(1e-9); let dt = tmax / steps as f64; let mut time = Vec::with_capacity(steps + 1); let mut xs = Vec::with_capacity(steps + 1); let mut ks = Vec::with_capacity(steps + 1); let mut ps = Vec::with_capacity(steps + 1); let mut bs = Vec::with_capacity(steps + 1);
    let (mut x, mut pp) = (0.0_f64, p0); let deriv = |pp: f64| -> (f64, f64) { (f, pp / (pp * pp + m * m).sqrt()) }; let mut t = 0.0; let mut k = k0;
    time.push(t); xs.push(x); ks.push(k); ps.push(pp); bs.push(pp / (pp * pp + m * m).sqrt());
    for _ in 0..steps {
        let a = deriv(pp); let b = deriv(pp + 0.5 * dt * f); let c = deriv(pp + 0.5 * dt * f); let d = deriv(pp + dt * f);
        x += dt / 6.0 * (a.1 + 2.0 * b.1 + 2.0 * c.1 + d.1); pp += dt * f; t += dt; k = (pp * pp + m * m).sqrt() - m;
        time.push(t); xs.push(x); ks.push(k); ps.push(pp); bs.push(pp / (pp * pp + m * m).sqrt()); if x >= p.length_m { break; }
    }
    let k_end = *ks.last().unwrap(); let bal = ((k_end - k0) - f * *xs.last().unwrap()).abs() / gain_total.max(1e-12);
    Ok(RelDynamicsResult { rest_energy_mev: m, potential_kv: p.potential_kv, initial_kinetic_mev: k0, length_m: p.length_m, steps: time.len() - 1, electric_field_mev_m: f, final_kinetic_mev: k_end, energy_gain_mev: k_end - k0, final_momentum_mev_c: pp, gamma_initial: e0 / m, gamma_final: ef / m, beta_initial: p0 / e0, beta_final: bf, analytic_final_kinetic_mev: kf, energy_balance_rel_error: bal, exceeded_c_before: bs.iter().any(|b| *b >= 1.0), time_m_c: time, x_m: xs, kinetic_mev: ks, momentum_mev_c: ps, beta: bs })
}
#[cfg(test)] mod tests { use super::*;
 #[test] fn electron_gains_exactly_qv_in_analytic_work() { let r = simulate_rel_dynamics(RelDynamicsParams::default()).unwrap(); assert!((r.final_kinetic_mev - 0.2).abs() < 1e-3, "Kf {}", r.final_kinetic_mev); assert!((r.energy_gain_mev + r.initial_kinetic_mev - r.final_kinetic_mev).abs() < 1e-9); assert!((r.final_kinetic_mev - r.analytic_final_kinetic_mev).abs() < 0.02); assert!(r.energy_balance_rel_error < 1e-5); }
 #[test] fn beta_remains_below_one_and_increases() { let r = simulate_rel_dynamics(RelDynamicsParams::default()).unwrap(); assert!(!r.exceeded_c_before); assert!(r.beta.iter().all(|b| *b >= 0.0 && *b < 1.0)); assert!(r.beta.last().unwrap() > r.beta.first().unwrap()); assert!(r.gamma_final > r.gamma_initial); assert!(r.final_momentum_mev_c > 0.0); }
 #[test] fn heavier_particle_reaches_lower_speed_for_same_voltage_and_determinism() { let p = RelDynamicsParams::default(); let e = simulate_rel_dynamics(p).unwrap(); let proton = simulate_rel_dynamics(RelDynamicsParams { rest_energy_mev: 938.272, ..p }).unwrap(); assert!(proton.beta_final < e.beta_final); assert!(proton.beta_final < 0.04); assert_eq!(e.kinetic_mev, simulate_rel_dynamics(p).unwrap().kinetic_mev); }
 #[test] fn invalid_parameters() { let p = RelDynamicsParams::default(); assert!(simulate_rel_dynamics(RelDynamicsParams { rest_energy_mev: 0.0, ..p }).is_err()); assert!(simulate_rel_dynamics(RelDynamicsParams { steps: 10.5, ..p }).is_err()); } }
