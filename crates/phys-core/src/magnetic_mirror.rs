//! Chapter 5 (M3.2): proton motion in a paraxial magnetic-mirror field.

use crate::SimError;
const E_CHARGE: f64 = 1.602_176_634e-19;
const M_PROTON: f64 = 1.672_621_925_95e-27;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MirrorParams {
    pub b0_t: f64,
    pub mirror_ratio: f64,
    pub length_mm: f64,
    pub pitch_angle_deg: f64,
    pub speed_1e5_m_s: f64,
    pub duration_us: f64,
    pub steps_per_gyro: f64,
}
impl Default for MirrorParams {
    fn default() -> Self {
        Self { b0_t: 0.05, mirror_ratio: 4.0, length_mm: 100.0, pitch_angle_deg: 60.0, speed_1e5_m_s: 0.2, duration_us: 30.0, steps_per_gyro: 100.0 }
    }
}
#[derive(Debug, Clone, PartialEq)]
pub struct MirrorResult {
    pub b0_t: f64, pub mirror_ratio: f64, pub length_mm: f64, pub pitch_angle_deg: f64,
    pub speed_m_s: f64, pub duration_us: f64, pub steps_per_gyro: usize, pub steps: usize,
    pub loss_cone_angle_deg: f64, pub trapped: bool,
    pub mirror_z_analytic_mm: f64, pub mirror_z_mm: f64, pub mirror_field_actual_t: f64,
    pub mu_initial_j_t: f64, pub mu_drift_rel: f64, pub energy_drift_rel: f64,
    pub gyro_radius_center_mm: f64,
    pub time_us: Vec<f64>, pub x_mm: Vec<f64>, pub y_mm: Vec<f64>, pub z_mm: Vec<f64>,
}
impl MirrorParams {
    pub fn validate(&self) -> Result<(), SimError> {
        for (name, v, lo, hi) in [
            ("b0_t", self.b0_t, 0.01, 0.5), ("mirror_ratio", self.mirror_ratio, 2.0, 8.0),
            ("length_mm", self.length_mm, 50.0, 200.0), ("pitch_angle_deg", self.pitch_angle_deg, 10.0, 85.0),
            ("speed_1e5_m_s", self.speed_1e5_m_s, 0.05, 1.0), ("duration_us", self.duration_us, 5.0, 100.0),
        ] {
            if !v.is_finite() || v < lo || v > hi {
                return Err(SimError::InvalidParam(match name {
                    "b0_t" => "b0_t must be in [0.01, 0.5] T",
                    "mirror_ratio" => "mirror_ratio must be in [2, 8]",
                    "length_mm" => "length_mm must be in [50, 200] mm",
                    "pitch_angle_deg" => "pitch_angle_deg must be in [10, 85] deg",
                    "speed_1e5_m_s" => "speed_1e5_m_s must be in [0.05, 1] (units 10^5 m/s)",
                    _ => "duration_us must be in [5, 100] us",
                }));
            }
        }
        if !self.steps_per_gyro.is_finite() || !(40.0..=200.0).contains(&self.steps_per_gyro) || (self.steps_per_gyro - self.steps_per_gyro.round()).abs() > 1e-9 {
            return Err(SimError::InvalidParam("steps_per_gyro must be an integer in [40, 200]"));
        }
        Ok(())
    }
}
fn b_field(x: f64, y: f64, z: f64, b0: f64, ratio: f64, length: f64) -> [f64; 3] {
    let g = (ratio - 1.0) / (length * length);
    [ -b0 * g * x * z, -b0 * g * y * z, b0 * (1.0 + g * z * z) ]
}
fn deriv(s: &[f64; 6], b0: f64, ratio: f64, length: f64) -> [f64; 6] {
    let b = b_field(s[0], s[1], s[2], b0, ratio, length);
    let k = E_CHARGE / M_PROTON;
    [s[3], s[4], s[5], k * (s[4] * b[2] - s[5] * b[1]), k * (s[5] * b[0] - s[3] * b[2]), k * (s[3] * b[1] - s[4] * b[0])]
}
fn mu_of(s: &[f64; 6], b0: f64, ratio: f64, length: f64) -> f64 {
    let b = b_field(s[0], s[1], s[2], b0, ratio, length);
    let bm = (b[0] * b[0] + b[1] * b[1] + b[2] * b[2]).sqrt();
    let v2 = s[3] * s[3] + s[4] * s[4] + s[5] * s[5];
    let vdotb = s[3] * b[0] + s[4] * b[1] + s[5] * b[2];
    let vpar2 = (vdotb / bm).powi(2);
    0.5 * M_PROTON * (v2 - vpar2) / bm
}
pub fn simulate_magnetic_mirror(params: MirrorParams) -> Result<MirrorResult, SimError> {
    params.validate()?;
    let length = params.length_mm * 1e-3;
    let speed = params.speed_1e5_m_s * 1e5;
    let theta = params.pitch_angle_deg.to_radians();
    let vpar = speed * theta.cos();
    let vperp = speed * theta.sin();
    let omega0 = E_CHARGE * params.b0_t / M_PROTON;
    let period0 = std::f64::consts::TAU / omega0;
    let spt = params.steps_per_gyro.round() as usize;
    let dt = period0 / spt as f64;
    let steps = (params.duration_us * 1e-6 / dt).ceil() as usize;
    let mut s = [0.0_f64, 0.0, 0.0, vperp, 0.0, vpar];
    let sin2 = theta.sin().powi(2);
    let trapped = sin2 > 1.0 / params.mirror_ratio;
    let expected_ratio = 1.0 / sin2;
    let mirror_z_analytic = if trapped { length * ((expected_ratio - 1.0) / (params.mirror_ratio - 1.0)).sqrt() } else { f64::NAN };
    let mut time_us = Vec::with_capacity(steps + 1);
    let mut x_mm = Vec::with_capacity(steps + 1);
    let mut y_mm = Vec::with_capacity(steps + 1);
    let mut z_mm = Vec::with_capacity(steps + 1);
    let push = |s: &[f64; 6], t: f64, ts: &mut Vec<f64>, xs: &mut Vec<f64>, ys: &mut Vec<f64>, zs: &mut Vec<f64>| {
        ts.push(t * 1e6); xs.push(s[0] * 1e3); ys.push(s[1] * 1e3); zs.push(s[2] * 1e3);
    };
    push(&s, 0.0, &mut time_us, &mut x_mm, &mut y_mm, &mut z_mm);
    let mut max_abs_z = 0.0_f64;
    let mut max_b = 0.0_f64;
    let mu0 = mu_of(&s, params.b0_t, params.mirror_ratio, length);
    let mut mu_drift = 0.0_f64;
    let mut energy_drift = 0.0_f64;
    let e0 = 0.5 * M_PROTON * speed * speed;
    for k in 0..steps {
        let k1 = deriv(&s, params.b0_t, params.mirror_ratio, length);
        let mut s2 = s;
        for i in 0..6 { s2[i] = s[i] + 0.5 * dt * k1[i]; }
        let k2 = deriv(&s2, params.b0_t, params.mirror_ratio, length);
        let mut s3 = s;
        for i in 0..6 { s3[i] = s[i] + 0.5 * dt * k2[i]; }
        let k3 = deriv(&s3, params.b0_t, params.mirror_ratio, length);
        let mut s4 = s;
        for i in 0..6 { s4[i] = s[i] + dt * k3[i]; }
        let k4 = deriv(&s4, params.b0_t, params.mirror_ratio, length);
        for i in 0..6 { s[i] += dt / 6.0 * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]); }
        max_abs_z = max_abs_z.max(s[2].abs());
        let b = b_field(s[0], s[1], s[2], params.b0_t, params.mirror_ratio, length);
        let bm = (b[0] * b[0] + b[1] * b[1] + b[2] * b[2]).sqrt();
        max_b = max_b.max(bm);
        mu_drift = mu_drift.max((mu_of(&s, params.b0_t, params.mirror_ratio, length) - mu0).abs() / mu0.abs());
        let e = 0.5 * M_PROTON * (s[3] * s[3] + s[4] * s[4] + s[5] * s[5]);
        energy_drift = energy_drift.max((e - e0).abs() / e0);
        push(&s, (k + 1) as f64 * dt, &mut time_us, &mut x_mm, &mut y_mm, &mut z_mm);
    }
    Ok(MirrorResult {
        b0_t: params.b0_t, mirror_ratio: params.mirror_ratio, length_mm: params.length_mm,
        pitch_angle_deg: params.pitch_angle_deg, speed_m_s: speed, duration_us: params.duration_us,
        steps_per_gyro: spt, steps, loss_cone_angle_deg: (1.0 / params.mirror_ratio).sqrt().asin().to_degrees(),
        trapped, mirror_z_analytic_mm: mirror_z_analytic * 1e3, mirror_z_mm: max_abs_z * 1e3,
        mirror_field_actual_t: max_b, mu_initial_j_t: mu0, mu_drift_rel: mu_drift, energy_drift_rel: energy_drift,
        gyro_radius_center_mm: M_PROTON * vperp / (E_CHARGE * params.b0_t) * 1e3,
        time_us, x_mm, y_mm, z_mm,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn loss_cone_and_mirror_point_match_magnetic_mirror_theory() {
        let p = MirrorParams::default();
        let r = simulate_magnetic_mirror(p).unwrap();
        assert!((r.loss_cone_angle_deg - 30.0).abs() < 1e-9);
        assert!(r.trapped);
        let expected_z = p.length_mm * ((1.0 / p.pitch_angle_deg.to_radians().sin().powi(2) - 1.0) / (p.mirror_ratio - 1.0)).sqrt();
        assert!((r.mirror_z_mm / expected_z - 1.0).abs() < 0.03, "mirror z {} expected {}", r.mirror_z_mm, expected_z);
        assert!((r.mirror_z_mm / r.mirror_z_analytic_mm - 1.0).abs() < 0.03);
        assert!(r.mu_drift_rel < 0.08, "mu drift {}", r.mu_drift_rel);
        assert!(r.energy_drift_rel < 1e-5, "energy drift {}", r.energy_drift_rel);
        assert!(r.z_mm.iter().any(|z| *z < -4.0), "should bounce to other side");
        assert!(r.time_us.windows(2).all(|w| w[1] > w[0]));
    }
    #[test]
    fn small_pitch_angle_is_in_loss_cone_and_passes_through() {
        let r = simulate_magnetic_mirror(MirrorParams { pitch_angle_deg: 10.0, duration_us: 5.0, ..MirrorParams::default() }).unwrap();
        assert!(!r.trapped);
        assert!(r.mirror_z_mm > r.mirror_z_analytic_mm || r.mirror_z_analytic_mm.is_nan());
        assert!(r.mirror_field_actual_t > 2.0 * r.b0_t);
        assert!(r.energy_drift_rel < 1e-3);
    }
    #[test]
    fn larger_mirror_ratio_narrows_the_loss_cone_and_reduces_mirror_velocity_requirement() {
        let p = MirrorParams::default();
        let a = simulate_magnetic_mirror(p).unwrap();
        let b = simulate_magnetic_mirror(MirrorParams { mirror_ratio: 8.0, ..p }).unwrap();
        assert!(b.loss_cone_angle_deg < a.loss_cone_angle_deg);
        let low = simulate_magnetic_mirror(MirrorParams { pitch_angle_deg: 40.0, mirror_ratio: 2.0, duration_us: 20.0, ..p }).unwrap();
        let same = simulate_magnetic_mirror(MirrorParams { pitch_angle_deg: 40.0, mirror_ratio: 8.0, duration_us: 20.0, ..p }).unwrap();
        assert!(!low.trapped && same.trapped);
    }
    #[test]
    fn deterministic_and_rejects_bad_parameters() {
        let p = MirrorParams::default();
        assert_eq!(simulate_magnetic_mirror(p).unwrap().z_mm, simulate_magnetic_mirror(p).unwrap().z_mm);
        let mut bad = p; bad.mirror_ratio = 1.0;
        assert!(simulate_magnetic_mirror(bad).is_err());
        let mut bad = p; bad.steps_per_gyro = 10.5;
        assert!(simulate_magnetic_mirror(bad).is_err());
    }
}
