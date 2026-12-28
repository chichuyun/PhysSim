//! Chapter 5 (M3.2): RL electromagnet excitation and 1-D eddy-current diffusion in a slab.

use crate::SimError;
const MU0: f64 = 1.256_637_062_12e-6;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct EddyParams {
    pub voltage_v: f64, pub turns: f64, pub resistance_ohm: f64, pub inductance_h: f64,
    pub gap_mm: f64, pub sigma_ms_m: f64, pub thickness_mm: f64, pub frequency_hz: f64,
}
impl Default for EddyParams {
    fn default() -> Self {
        Self { voltage_v: 8.0, turns: 200.0, resistance_ohm: 2.0, inductance_h: 0.05, gap_mm: 1.0, sigma_ms_m: 35.0, thickness_mm: 2.0, frequency_hz: 10000.0 }
    }
}
#[derive(Debug, Clone, PartialEq)]
pub struct EddyResult {
    pub voltage_v: f64, pub turns: usize, pub resistance_ohm: f64, pub inductance_h: f64, pub gap_mm: f64,
    pub sigma_s_m: f64, pub thickness_mm: f64, pub frequency_hz: f64,
    pub current_ss_a: f64, pub time_constant_s: f64, pub b_gap_ss_t: f64,
    pub rl_time_ms: Vec<f64>, pub current_a: Vec<f64>, pub field_t: Vec<f64>,
    pub rl_final_current_rel_error: f64,
    pub z_mm: Vec<f64>, pub field_amp_t: Vec<f64>, pub field_ratio: Vec<f64>,
    pub current_density_amp_a_m2: Vec<f64>, pub phase_lag_deg: Vec<f64>,
    pub skin_depth_mm: f64, pub center_field_t: f64, pub shielding_factor: f64,
    pub phase_lag_center_deg: f64, pub power_per_area_w_m2: f64,
}
impl EddyParams {
    pub fn validate(&self) -> Result<(), SimError> {
        for (name, v, lo, hi) in [
            ("voltage_v", self.voltage_v, 1.0, 50.0), ("turns", self.turns, 50.0, 500.0),
            ("resistance_ohm", self.resistance_ohm, 0.5, 20.0), ("inductance_h", self.inductance_h, 0.01, 1.0),
            ("gap_mm", self.gap_mm, 0.5, 10.0), ("sigma_ms_m", self.sigma_ms_m, 5.0, 60.0),
            ("thickness_mm", self.thickness_mm, 0.5, 10.0), ("frequency_hz", self.frequency_hz, 50.0, 20000.0),
        ] {
            if !v.is_finite() || v < lo || v > hi || (name == "turns" && (v - v.round()).abs() > 1e-9) {
                return Err(SimError::InvalidParam(match name {
                    "voltage_v" => "voltage_v must be in [1, 50] V",
                    "turns" => "turns must be an integer in [50, 500]",
                    "resistance_ohm" => "resistance_ohm must be in [0.5, 20] ohm",
                    "inductance_h" => "inductance_h must be in [0.01, 1] H",
                    "gap_mm" => "gap_mm must be in [0.5, 10] mm",
                    "sigma_ms_m" => "sigma_ms_m must be in [5, 60] MS/m",
                    "thickness_mm" => "thickness_mm must be in [0.5, 10] mm",
                    _ => "frequency_hz must be in [50, 20000] Hz",
                }));
            }
        }
        Ok(())
    }
}
fn cmul(a: [f64; 2], b: [f64; 2]) -> [f64; 2] { [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]] }
fn cdiv(a: [f64; 2], b: [f64; 2]) -> [f64; 2] {
    let d = b[0] * b[0] + b[1] * b[1];
    [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]
}
fn ccosh(z: [f64; 2]) -> [f64; 2] { [z[0].cosh() * z[1].cos(), z[0].sinh() * z[1].sin()] }
fn csinh(z: [f64; 2]) -> [f64; 2] { [z[0].sinh() * z[1].cos(), z[0].cosh() * z[1].sin()] }
fn cnorm(z: [f64; 2]) -> f64 { (z[0] * z[0] + z[1] * z[1]).sqrt() }

pub fn simulate_eddy(params: EddyParams) -> Result<EddyResult, SimError> {
    params.validate()?;
    let turns = params.turns.round() as usize;
    let r = params.resistance_ohm;
    let l = params.inductance_h;
    let tau = l / r;
    let i_ss = params.voltage_v / r;
    let b_ss = MU0 * turns as f64 * i_ss / (2.0 * params.gap_mm * 1e-3);
    let mut rl_time_ms = Vec::with_capacity(201);
    let mut current_a = Vec::with_capacity(201);
    let mut field_t = Vec::with_capacity(201);
    for k in 0..=200 {
        let t = 5.0 * tau * k as f64 / 200.0;
        let i = i_ss * (1.0 - (-t / tau).exp());
        rl_time_ms.push(t * 1e3); current_a.push(i); field_t.push(MU0 * turns as f64 * i / (2.0 * params.gap_mm * 1e-3));
    }
    let sigma = params.sigma_ms_m * 1e6;
    let omega = std::f64::consts::TAU * params.frequency_hz;
    let delta = (2.0 / (omega * MU0 * sigma)).sqrt();
    let kvis = [1.0 / delta, 1.0 / delta];
    let d = params.thickness_mm * 1e-3;
    let kd2 = cmul(kvis, [d / 2.0, 0.0]);
    let denom = ccosh(kd2);
    let bs = b_ss;
    let nz = 81_usize;
    let mut z_mm = Vec::with_capacity(nz);
    let mut field_amp_t = Vec::with_capacity(nz);
    let mut field_ratio = Vec::with_capacity(nz);
    let mut current_density = Vec::with_capacity(nz);
    let mut phase_lag = Vec::with_capacity(nz);
    let e_fac = cdiv([0.0, omega], kvis); // i*omega / k
    let mut power_integrand = Vec::with_capacity(nz);
    for j in 0..nz {
        let z = -d / 2.0 + d * j as f64 / (nz - 1) as f64;
        z_mm.push(z * 1e3);
        let kz = cmul(kvis, [z, 0.0]);
        let b = cmul([bs, 0.0], cdiv(ccosh(kz), denom));
        let ratio = cnorm(b) / bs;
        field_amp_t.push(cnorm(b)); field_ratio.push(ratio);
        let jc = cmul(cdiv(cmul(kvis, [bs, 0.0]), [MU0, 0.0]), cdiv(csinh(kz), denom));
        current_density.push(cnorm(jc));
        phase_lag.push((-b[1].atan2(b[0])).to_degrees());
        let e = cmul(cmul([bs, 0.0], e_fac), cdiv(csinh(kz), denom));
        power_integrand.push(0.5 * sigma * (e[0] * e[0] + e[1] * e[1]));
    }
    let mut power = 0.0_f64;
    let dz = d / (nz - 1) as f64;
    for j in 0..nz {
        let w = if j == 0 || j == nz - 1 { 0.5 } else { 1.0 };
        power += w * power_integrand[j] * dz;
    }
    let center = field_amp_t[nz / 2];
    let rl_final = (current_a[200] / i_ss - 1.0).abs();
    let phase_lag_center = phase_lag[nz / 2];
    Ok(EddyResult {
        voltage_v: params.voltage_v, turns, resistance_ohm: r, inductance_h: l, gap_mm: params.gap_mm,
        sigma_s_m: sigma, thickness_mm: params.thickness_mm, frequency_hz: params.frequency_hz,
        current_ss_a: i_ss, time_constant_s: tau, b_gap_ss_t: b_ss,
        rl_time_ms, current_a, field_t, rl_final_current_rel_error: rl_final,
        z_mm, field_amp_t, field_ratio, current_density_amp_a_m2: current_density, phase_lag_deg: phase_lag,
        skin_depth_mm: delta * 1e3, center_field_t: center, shielding_factor: center / bs,
        phase_lag_center_deg: phase_lag_center, power_per_area_w_m2: power,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn default_rl_transient_approaches_steady_state_with_expected_time_constant() {
        let p = EddyParams::default();
        let r = simulate_eddy(p).unwrap();
        assert!((r.time_constant_s - p.inductance_h / p.resistance_ohm).abs() < 1e-15);
        assert!((r.current_ss_a - p.voltage_v / p.resistance_ohm).abs() < 1e-15);
        assert!(r.rl_time_ms[0] == 0.0 && r.current_a[0] == 0.0);
        assert!(r.current_a.windows(2).all(|w| w[1] > w[0]));
        assert!(r.rl_final_current_rel_error < 0.01);
        assert!(r.field_t.iter().all(|b| *b >= 0.0 && b.is_finite()));
    }
    #[test]
    fn skin_depth_and_slab_shielding_match_analytic_complex_solution() {
        let p = EddyParams::default();
        let r = simulate_eddy(p).unwrap();
        let expected_delta = (2.0 / (std::f64::consts::TAU * p.frequency_hz * MU0 * p.sigma_ms_m * 1e6)).sqrt() * 1e3;
        assert!((r.skin_depth_mm / expected_delta - 1.0).abs() < 1e-12);
        assert!((r.field_ratio[0] - 1.0).abs() < 1e-12);
        assert!((r.field_ratio[r.field_ratio.len() - 1] - 1.0).abs() < 1e-12);
        assert!(r.shielding_factor < 0.9, "shielding {}", r.shielding_factor);
        assert!((r.field_amp_t.iter().zip(r.field_ratio.iter()).map(|(b, q)| b / r.b_gap_ss_t - q).fold(0.0_f64, f64::max)).abs() < 1e-10);
        assert!(r.current_density_amp_a_m2.iter().all(|j| *j >= 0.0 && j.is_finite()));
        assert!(r.power_per_area_w_m2 > 0.0);
        assert!(r.phase_lag_center_deg > 20.0, "phase {}", r.phase_lag_center_deg);
    }
    #[test]
    fn higher_frequency_or_thicker_slab_shields_the_center_more() {
        let p = EddyParams::default();
        let a = simulate_eddy(p).unwrap();
        let f = simulate_eddy(EddyParams { frequency_hz: 20000.0, ..p }).unwrap();
        let thick = simulate_eddy(EddyParams { thickness_mm: 4.0, ..p }).unwrap();
        assert!(f.shielding_factor < a.shielding_factor);
        assert!(thick.shielding_factor < a.shielding_factor);
        assert!(f.power_per_area_w_m2 > a.power_per_area_w_m2);
        let higher_sigma = simulate_eddy(EddyParams { sigma_ms_m: 50.0, ..p }).unwrap();
        assert!(higher_sigma.shielding_factor < a.shielding_factor);
        let higher_v = simulate_eddy(EddyParams { voltage_v: 16.0, ..p }).unwrap();
        assert!((higher_v.b_gap_ss_t / a.b_gap_ss_t - 2.0).abs() < 1e-12);
    }
    #[test]
    fn deterministic_and_rejects_invalid_parameters() {
        let p = EddyParams::default();
        assert_eq!(simulate_eddy(p).unwrap().field_ratio, simulate_eddy(p).unwrap().field_ratio);
        let mut bad = p; bad.frequency_hz = 10.0;
        assert!(simulate_eddy(bad).is_err());
        let mut bad = p; bad.turns = 200.5;
        assert!(simulate_eddy(bad).is_err());
        let mut bad = p; bad.sigma_ms_m = 0.0;
        assert!(simulate_eddy(bad).is_err());
    }
}
