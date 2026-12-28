//! Chapter 5 (M3.2): RL-coupled conductor frame braking while crossing a field region.

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct FrameParams {
    pub field_t: f64,
    pub side_mm: f64,
    pub mass_kg: f64,
    pub resistance_ohm: f64,
    pub inductance_h: f64,
    pub field_length_mm: f64,
    pub speed_m_s: f64,
    pub initial_offset_mm: f64,
    pub duration_s: f64,
    pub steps: f64,
}
impl Default for FrameParams {
    fn default() -> Self {
        Self { field_t: 0.5, side_mm: 100.0, mass_kg: 0.02, resistance_ohm: 0.01, inductance_h: 1e-4,
               field_length_mm: 300.0, speed_m_s: 3.0, initial_offset_mm: -50.0, duration_s: 0.5, steps: 3000.0 }
    }
}
#[derive(Debug, Clone, PartialEq)]
pub struct FrameResult {
    pub field_t: f64, pub side_mm: f64, pub mass_kg: f64, pub resistance_ohm: f64, pub inductance_h: f64,
    pub field_length_mm: f64, pub speed_m_s: f64, pub initial_offset_mm: f64, pub duration_s: f64, pub steps: usize,
    pub time_s: Vec<f64>, pub x_mm: Vec<f64>, pub velocity_m_s: Vec<f64>, pub current_a: Vec<f64>,
    pub force_n: Vec<f64>, pub flux_wb: Vec<f64>,
    pub exited_field: bool, pub stopped: bool, pub final_x_mm: f64, pub final_v_m_s: f64,
    pub max_force_n: f64, pub peak_current_a: f64,
    pub kinetic_initial_j: f64, pub kinetic_final_j: f64, pub magnetic_final_j: f64,
    pub dissipated_j: f64, pub energy_balance_rel_error: f64,
}
impl FrameParams {
    pub fn validate(&self) -> Result<(), SimError> {
        for (name, v, lo, hi) in [
            ("field_t", self.field_t, 0.05, 2.0), ("side_mm", self.side_mm, 20.0, 200.0),
            ("mass_kg", self.mass_kg, 0.005, 0.1), ("resistance_ohm", self.resistance_ohm, 0.002, 1.0),
            ("inductance_h", self.inductance_h, 0.00001, 0.01), ("field_length_mm", self.field_length_mm, 100.0, 800.0),
            ("speed_m_s", self.speed_m_s, 0.5, 10.0), ("initial_offset_mm", self.initial_offset_mm, -300.0, 0.0),
            ("duration_s", self.duration_s, 0.1, 3.0),
        ] {
            if !v.is_finite() || v < lo || v > hi {
                return Err(SimError::InvalidParam(match name {
                    "field_t" => "field_t must be in [0.05, 2] T",
                    "side_mm" => "side_mm must be in [20, 200] mm",
                    "mass_kg" => "mass_kg must be in [0.005, 0.1] kg",
                    "resistance_ohm" => "resistance_ohm must be in [0.002, 1] ohm",
                    "inductance_h" => "inductance_h must be in [0.00001, 0.01] H",
                    "field_length_mm" => "field_length_mm must be in [100, 800] mm",
                    "speed_m_s" => "speed_m_s must be in [0.5, 10] m/s",
                    "initial_offset_mm" => "initial_offset_mm must be in [-300, 0] mm",
                    _ => "duration_s must be in [0.1, 3] s",
                }));
            }
        }
        if !self.steps.is_finite() || !(500.0..=8000.0).contains(&self.steps) || (self.steps - self.steps.round()).abs() > 1e-9 {
            return Err(SimError::InvalidParam("steps must be an integer in [500, 8000]"));
        }
        Ok(())
    }
}
fn overlap(x: f64, side: f64, d: f64) -> f64 {
    let left = x.max(0.0);
    let right = (x + side).min(d);
    (right - left).max(0.0)
}
fn slope(x: f64, side: f64, d: f64) -> f64 {
    let e = 1e-7 * side.max(d);
    (overlap(x + e, side, d) - overlap(x - e, side, d)) / (2.0 * e)
}
fn deriv(s: &[f64; 3], b: f64, side: f64, d: f64, mass: f64, r: f64, l: f64) -> [f64; 3] {
    let sgn = slope(s[0], side, d);
    let emf = -b * side * s[1] * sgn;
    [s[1], (s[2] * b * side * sgn) / mass, (emf - r * s[2]) / l]
}
pub fn simulate_frame(params: FrameParams) -> Result<FrameResult, SimError> {
    params.validate()?;
    let l = params.side_mm * 1e-3;
    let d = params.field_length_mm * 1e-3;
    let steps = params.steps.round() as usize;
    let dt = params.duration_s / steps as f64;
    let mut s = [params.initial_offset_mm * 1e-3, params.speed_m_s, 0.0];
    let mut time_s = Vec::with_capacity(steps + 1);
    let mut x_mm = Vec::with_capacity(steps + 1);
    let mut velocity = Vec::with_capacity(steps + 1);
    let mut current = Vec::with_capacity(steps + 1);
    let mut force = Vec::with_capacity(steps + 1);
    let mut flux = Vec::with_capacity(steps + 1);
    let mut dissipated = 0.0_f64;
    let push = |s: &[f64; 3], t: f64, ts: &mut Vec<f64>, xs: &mut Vec<f64>, vs: &mut Vec<f64>, is: &mut Vec<f64>, fs: &mut Vec<f64>, ph: &mut Vec<f64>| {
        let f = s[2] * params.field_t * l * slope(s[0], l, d);
        ts.push(t); xs.push(s[0] * 1e3); vs.push(s[1]); is.push(s[2]); fs.push(f); ph.push(params.field_t * l * overlap(s[0], l, d));
    };
    push(&s, 0.0, &mut time_s, &mut x_mm, &mut velocity, &mut current, &mut force, &mut flux);
    let k0 = 0.5 * params.mass_kg * s[1] * s[1];
    let mut exited = false;
    let mut stopped = false;
    let mut max_force = 0.0_f64;
    let mut peak_i = 0.0_f64;
    for k in 0..steps {
        let k1 = deriv(&s, params.field_t, l, d, params.mass_kg, params.resistance_ohm, params.inductance_h);
        let mut s2 = s; for i in 0..3 { s2[i] = s[i] + 0.5 * dt * k1[i]; }
        let k2 = deriv(&s2, params.field_t, l, d, params.mass_kg, params.resistance_ohm, params.inductance_h);
        let mut s3 = s; for i in 0..3 { s3[i] = s[i] + 0.5 * dt * k2[i]; }
        let k3 = deriv(&s3, params.field_t, l, d, params.mass_kg, params.resistance_ohm, params.inductance_h);
        let mut s4 = s; for i in 0..3 { s4[i] = s[i] + dt * k3[i]; }
        let k4 = deriv(&s4, params.field_t, l, d, params.mass_kg, params.resistance_ohm, params.inductance_h);
        let old_i = s[2];
        for i in 0..3 { s[i] += dt / 6.0 * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]); }
        dissipated += params.resistance_ohm * (old_i * old_i + s[2] * s[2]) * 0.5 * dt;
        let f = s[2] * params.field_t * l * slope(s[0], l, d);
        max_force = max_force.max(f.abs()); peak_i = peak_i.max(s[2].abs());
        push(&s, (k + 1) as f64 * dt, &mut time_s, &mut x_mm, &mut velocity, &mut current, &mut force, &mut flux);
        if s[0] > d + l { exited = true; break; }
        if s[1] <= 0.0 && s[0] > 0.0 { stopped = true; break; }
    }
    let final_t = *time_s.last().unwrap();
    let _ = final_t;
    let kf = 0.5 * params.mass_kg * s[1] * s[1];
    let mf = 0.5 * params.inductance_h * s[2] * s[2];
    let lost = (k0 - kf - mf - dissipated).abs() / k0;
    Ok(FrameResult {
        field_t: params.field_t, side_mm: params.side_mm, mass_kg: params.mass_kg, resistance_ohm: params.resistance_ohm,
        inductance_h: params.inductance_h, field_length_mm: params.field_length_mm, speed_m_s: params.speed_m_s,
        initial_offset_mm: params.initial_offset_mm, duration_s: *time_s.last().unwrap(), steps: time_s.len() - 1,
        time_s, x_mm, velocity_m_s: velocity, current_a: current, force_n: force, flux_wb: flux,
        exited_field: exited, stopped, final_x_mm: s[0] * 1e3, final_v_m_s: s[1], max_force_n: max_force, peak_current_a: peak_i,
        kinetic_initial_j: k0, kinetic_final_j: kf, magnetic_final_j: mf, dissipated_j: dissipated,
        energy_balance_rel_error: lost,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn default_frame_loses_kinetic_energy_and_energy_is_accounted() {
        let r = simulate_frame(FrameParams::default()).unwrap();
        assert!(r.final_v_m_s < r.speed_m_s, "final v {} initial {}", r.final_v_m_s, r.speed_m_s);
        assert!(r.max_force_n > 0.0 && r.peak_current_a > 1.0);
        assert!(r.kinetic_final_j < r.kinetic_initial_j);
        assert!(r.dissipated_j > 0.0);
        let balance = (r.kinetic_initial_j - r.kinetic_final_j - r.magnetic_final_j - r.dissipated_j).abs() / r.kinetic_initial_j;
        assert!(balance < 5e-4, "energy balance {}", balance);
        assert!(r.energy_balance_rel_error < 5e-4);
        assert!(r.velocity_m_s.iter().all(|v| v.is_finite()));
    }
    #[test]
    fn stronger_field_or_lower_resistance_produces_more_braking() {
        let p = FrameParams::default();
        let a = simulate_frame(p).unwrap();
        let b = simulate_frame(FrameParams { field_t: 1.0, ..p }).unwrap();
        let c = simulate_frame(FrameParams { resistance_ohm: 0.003, ..p }).unwrap();
        assert!(b.final_v_m_s < a.final_v_m_s || b.stopped);
        assert!(c.final_v_m_s < a.final_v_m_s || c.stopped);
        assert!(b.peak_current_a > a.peak_current_a);
    }
    #[test]
    fn frame_current_sign_and_flux_behavior_are_consistent() {
        let r = simulate_frame(FrameParams::default()).unwrap();
        assert!(r.current_a.iter().any(|i| *i < -0.1));
        assert!(r.force_n.iter().any(|f| *f < 0.0));
        let i_peak = r.current_a.iter().enumerate().min_by(|a, b| a.1.partial_cmp(b.1).unwrap()).unwrap().0;
        assert!(r.flux_wb[i_peak] > 0.0 && r.flux_wb[i_peak] < r.field_t * 0.1 * 0.1 + 1e-6);
        assert!(r.exited_field || r.stopped);
    }
    #[test]
    fn deterministic_and_rejects_bad_parameters() {
        let p = FrameParams::default();
        assert_eq!(simulate_frame(p).unwrap().x_mm, simulate_frame(p).unwrap().x_mm);
        let mut bad = p; bad.steps = 1000.5;
        assert!(simulate_frame(bad).is_err());
        let mut bad = p; bad.initial_offset_mm = 20.0;
        assert!(simulate_frame(bad).is_err());
    }
}
