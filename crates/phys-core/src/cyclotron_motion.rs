//! Chapter 5 (M3.2): proton cyclotron and helical motion in a uniform magnetic field.

use crate::SimError;
const E_CHARGE: f64 = 1.602_176_634e-19;
const M_PROTON: f64 = 1.672_621_925_95e-27;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CyclotronParams {
    pub field_t: f64,
    pub v_perp_1e6: f64,
    pub v_parallel_1e6: f64,
    pub turns: f64,
    pub steps_per_turn: f64,
}
impl Default for CyclotronParams {
    fn default() -> Self {
        Self { field_t: 0.1, v_perp_1e6: 0.1, v_parallel_1e6: 0.03, turns: 5.0, steps_per_turn: 400.0 }
    }
}
#[derive(Debug, Clone, PartialEq)]
pub struct CyclotronResult {
    pub field_t: f64, pub v_perp_m_s: f64, pub v_parallel_m_s: f64, pub turns: usize, pub steps_per_turn: usize,
    pub mass_kg: f64, pub charge_c: f64,
    pub omega_rad_s: f64, pub period_s: f64, pub period_ns: f64, pub radius_mm: f64, pub pitch_mm: f64,
    pub energy_ev: f64, pub energy_drift_rel: f64,
    pub time_ns: Vec<f64>, pub x_mm: Vec<f64>, pub y_mm: Vec<f64>, pub z_mm: Vec<f64>,
    pub scan_v_perp_m_s: Vec<f64>, pub scan_radius_mm: Vec<f64>, pub scan_period_ns: Vec<f64>,
}
impl CyclotronParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.field_t.is_finite() || !(0.01..=1.0).contains(&self.field_t) {
            return Err(SimError::InvalidParam("field_t must be in [0.01, 1] T"));
        }
        if !self.v_perp_1e6.is_finite() || !(0.05..=1.0).contains(&self.v_perp_1e6) {
            return Err(SimError::InvalidParam("v_perp_1e6 must be in [0.05, 1] (units 10^6 m/s)"));
        }
        if !self.v_parallel_1e6.is_finite() || !(-0.5..=0.5).contains(&self.v_parallel_1e6) {
            return Err(SimError::InvalidParam("v_parallel_1e6 must be in [-0.5, 0.5] (units 10^6 m/s)"));
        }
        for (name, v, lo, hi) in [("turns", self.turns, 1.0, 10.0), ("steps_per_turn", self.steps_per_turn, 100.0, 1000.0)] {
            if !v.is_finite() || v < lo || v > hi || (v - v.round()).abs() > 1e-9 {
                return Err(SimError::InvalidParam(match name {
                    "turns" => "turns must be an integer in [1, 10]",
                    _ => "steps_per_turn must be an integer in [100, 1000]",
                }));
            }
        }
        Ok(())
    }
}

fn deriv(s: &[f64; 6], omega: f64) -> [f64; 6] {
    [s[3], s[4], s[5], omega * s[4], -omega * s[3], 0.0]
}

pub fn simulate_cyclotron(params: CyclotronParams) -> Result<CyclotronResult, SimError> {
    params.validate()?;
    let vperp = params.v_perp_1e6 * 1e6;
    let vpar = params.v_parallel_1e6 * 1e6;
    let omega = E_CHARGE * params.field_t / M_PROTON;
    let period = std::f64::consts::TAU / omega;
    let turns = params.turns.round() as usize;
    let spt = params.steps_per_turn.round() as usize;
    let steps = turns * spt;
    let dt = period / spt as f64;
    let mut state = [0.0_f64, 0.0, 0.0, vperp, 0.0, vpar];
    let mut time_ns = Vec::with_capacity(steps + 1);
    let mut x_mm = Vec::with_capacity(steps + 1);
    let mut y_mm = Vec::with_capacity(steps + 1);
    let mut z_mm = Vec::with_capacity(steps + 1);
    let push = |state: &[f64; 6], t: f64, ts: &mut Vec<f64>, xs: &mut Vec<f64>, ys: &mut Vec<f64>, zs: &mut Vec<f64>| {
        ts.push(t * 1e9);
        xs.push(state[0] * 1e3);
        ys.push(state[1] * 1e3);
        zs.push(state[2] * 1e3);
    };
    push(&state, 0.0, &mut time_ns, &mut x_mm, &mut y_mm, &mut z_mm);
    let mut energy_drift = 0.0_f64;
    let energy = |s: &[f64; 6]| 0.5 * M_PROTON * (s[3] * s[3] + s[4] * s[4] + s[5] * s[5]);
    let energy0 = energy(&state);
    for k in 0..steps {
        let k1 = deriv(&state, omega);
        let mut s2 = state;
        for i in 0..6 { s2[i] = state[i] + 0.5 * dt * k1[i]; }
        let k2 = deriv(&s2, omega);
        let mut s3 = state;
        for i in 0..6 { s3[i] = state[i] + 0.5 * dt * k2[i]; }
        let k3 = deriv(&s3, omega);
        let mut s4 = state;
        for i in 0..6 { s4[i] = state[i] + dt * k3[i]; }
        let k4 = deriv(&s4, omega);
        for i in 0..6 { state[i] += dt / 6.0 * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]); }
        energy_drift = energy_drift.max((energy(&state) - energy0).abs() / energy0);
        push(&state, (k + 1) as f64 * dt, &mut time_ns, &mut x_mm, &mut y_mm, &mut z_mm);
    }
    let radius = M_PROTON * vperp / (E_CHARGE * params.field_t);
    let pitch = vpar * period;
    let mut scan_v_perp_m_s = Vec::new();
    let mut scan_radius_mm = Vec::new();
    let mut scan_period_ns = Vec::new();
    for k in 0..9 {
        let v = params.v_perp_1e6 * 1e6 * (0.2 + 0.2 * k as f64);
        scan_v_perp_m_s.push(v);
        scan_radius_mm.push(M_PROTON * v / (E_CHARGE * params.field_t) * 1e3);
        scan_period_ns.push(period * 1e9);
    }
    Ok(CyclotronResult {
        field_t: params.field_t, v_perp_m_s: vperp, v_parallel_m_s: vpar, turns, steps_per_turn: spt,
        mass_kg: M_PROTON, charge_c: E_CHARGE, omega_rad_s: omega, period_s: period, period_ns: period * 1e9,
        radius_mm: radius * 1e3, pitch_mm: pitch * 1e3, energy_ev: energy0 / E_CHARGE,
        energy_drift_rel: energy_drift, time_ns, x_mm, y_mm, z_mm,
        scan_v_perp_m_s, scan_radius_mm, scan_period_ns,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn default_proton_has_expected_larmor_radius_period_and_pitch() {
        let p = CyclotronParams::default();
        let r = simulate_cyclotron(p).unwrap();
        let omega = E_CHARGE * p.field_t / M_PROTON;
        let t = std::f64::consts::TAU / omega;
        assert!((r.omega_rad_s / omega - 1.0).abs() < 1e-14);
        assert!((r.radius_mm - (M_PROTON * p.v_perp_1e6 * 1e6 / (E_CHARGE * p.field_t) * 1e3)).abs() < 1e-9);
        assert!(r.radius_mm > 9.0 && r.radius_mm < 11.0, "radius {}", r.radius_mm);
        assert!((r.pitch_mm - p.v_parallel_1e6 * 1e6 * t * 1e3).abs() < 1e-7);
        assert!(r.energy_drift_rel < 2e-9, "energy drift {}", r.energy_drift_rel);
        let n = r.x_mm.len();
        assert!(r.x_mm[n - 1].abs() < 1e-6 && r.y_mm[n - 1].abs() < 1e-6);
        assert!((r.z_mm[n - 1] - r.turns as f64 * r.pitch_mm).abs() < 1e-5);
        assert!(r.energy_ev > 50.0 && r.energy_ev < 80.0);
    }
    #[test]
    fn trajectories_are_finite_and_radius_scan_is_linear_with_constant_period() {
        let p = CyclotronParams { turns: 1.0, steps_per_turn: 200.0, ..CyclotronParams::default() };
        let r = simulate_cyclotron(p).unwrap();
        assert!(r.x_mm.iter().zip(r.y_mm.iter()).all(|(x, y)| x.is_finite() && y.is_finite()));
        let ratio = r.scan_radius_mm[8] / r.scan_radius_mm[0];
        assert!((ratio - 9.0).abs() < 1e-10);
        let mean = r.scan_period_ns.iter().sum::<f64>() / r.scan_period_ns.len() as f64;
        assert!(r.scan_period_ns.iter().all(|v| (v / mean - 1.0).abs() < 1e-12));
    }
    #[test]
    fn zero_parallel_speed_is_circle_and_negative_pitch_reverses() {
        let p = CyclotronParams { turns: 2.0, v_parallel_1e6: 0.0, ..CyclotronParams::default() };
        let r = simulate_cyclotron(p).unwrap();
        assert!(r.z_mm.iter().all(|z| z.abs() < 1e-10));
        assert_eq!(r.pitch_mm, 0.0);
        let neg = simulate_cyclotron(CyclotronParams { v_parallel_1e6: -0.03, ..CyclotronParams::default() }).unwrap();
        assert!(neg.pitch_mm < 0.0 && neg.z_mm.last().unwrap() < &0.0);
    }
    #[test]
    fn deterministic_and_rejects_bad_parameters() {
        let p = CyclotronParams::default();
        assert_eq!(simulate_cyclotron(p).unwrap().x_mm, simulate_cyclotron(p).unwrap().x_mm);
        let mut bad = p; bad.field_t = 0.0;
        assert!(simulate_cyclotron(bad).is_err());
        let mut bad = p; bad.turns = 2.5;
        assert!(simulate_cyclotron(bad).is_err());
    }
}
