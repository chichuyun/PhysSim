//! Chapter 2 (M2.1, flagship): two spring-coupled pendulums.
//!
//! The Lagrangian in angles theta1, theta2 gives
//!   theta1'' = -(g/l) sin(theta1) - (k/m)(sin(theta1)-sin(theta2)) cos(theta1) - 2 gamma theta1'
//! and the symmetric equation for theta2. The spring is unstrained at the
//! vertical equilibrium and acts horizontally between the bobs.

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CoupledParams {
    pub m: f64,
    pub l: f64,
    pub k: f64,
    pub theta1_deg: f64,
    pub theta2_deg: f64,
    pub damping: f64,
    pub t_end: f64,
}

impl Default for CoupledParams {
    fn default() -> Self {
        Self {
            m: 1.0,
            l: 1.0,
            k: 2.0,
            theta1_deg: 20.0,
            theta2_deg: 0.0,
            damping: 0.0,
            t_end: 12.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct CoupledResult {
    pub t: Vec<f64>,
    pub theta1: Vec<f64>,
    pub theta2: Vec<f64>,
    pub omega1: Vec<f64>,
    pub omega2: Vec<f64>,
    pub e1: Vec<f64>,
    pub e2: Vec<f64>,
    pub e_spring: Vec<f64>,
    pub e_total: Vec<f64>,
    pub e_diss: Vec<f64>,
    pub omega_sym: f64,
    pub omega_anti: f64,
    pub beat_period: f64,
    pub e0: f64,
    pub energy_rel_max: f64,
    pub max_e2_fraction: f64,
    pub theta1_0: f64,
    pub theta2_0: f64,
    pub m: f64,
    pub l: f64,
    pub k: f64,
    pub damping: f64,
    pub t_end: f64,
    pub dt: f64,
}

impl CoupledParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.m.is_finite() || !(0.2..=5.0).contains(&self.m) {
            return Err(SimError::InvalidParam("m must be in [0.2, 5] kg"));
        }
        if !self.l.is_finite() || !(0.2..=2.0).contains(&self.l) {
            return Err(SimError::InvalidParam("l must be in [0.2, 2] m"));
        }
        if !self.k.is_finite() || !(0.05..=20.0).contains(&self.k) {
            return Err(SimError::InvalidParam("k must be in [0.05, 20] N/m"));
        }
        if !self.theta1_deg.is_finite() || self.theta1_deg.abs() > 30.0 {
            return Err(SimError::InvalidParam("theta1_deg must be in [-30, 30] for horizontal-projection coupling"));
        }
        if !self.theta2_deg.is_finite() || self.theta2_deg.abs() > 30.0 {
            return Err(SimError::InvalidParam("theta2_deg must be in [-30, 30] for horizontal-projection coupling"));
        }
        if !self.damping.is_finite() || !(0.0..=0.5).contains(&self.damping) {
            return Err(SimError::InvalidParam("damping must be in [0, 0.5] s^-1"));
        }
        if !self.t_end.is_finite() || !(2.0..=40.0).contains(&self.t_end) {
            return Err(SimError::InvalidParam("t_end must be in [2, 40] s"));
        }
        Ok(())
    }
}

fn deriv(y: &[f64; 4], p: &CoupledParams, g: f64) -> [f64; 4] {
    let (th1, w1, th2, w2) = (y[0], y[1], y[2], y[3]);
    let (s1, c1, s2, c2) = (th1.sin(), th1.cos(), th2.sin(), th2.cos());
    let w02 = g / p.l;
    let kap = p.k / p.m;
    let d = s1 - s2;
    [
        w1,
        -w02 * s1 - kap * d * c1 - 2.0 * p.damping * w1,
        w2,
        -w02 * s2 + kap * d * c2 - 2.0 * p.damping * w2,
    ]
}

fn rk4_step(y: &[f64; 4], h: f64, p: &CoupledParams, g: f64) -> [f64; 4] {
    let k1 = deriv(y, p, g);
    let mut tmp = [0.0; 4];
    for j in 0..4 {
        tmp[j] = y[j] + 0.5 * h * k1[j];
    }
    let k2 = deriv(&tmp, p, g);
    for j in 0..4 {
        tmp[j] = y[j] + 0.5 * h * k2[j];
    }
    let k3 = deriv(&tmp, p, g);
    for j in 0..4 {
        tmp[j] = y[j] + h * k3[j];
    }
    let k4 = deriv(&tmp, p, g);
    let mut out = [0.0; 4];
    for j in 0..4 {
        out[j] = y[j] + h * (k1[j] + 2.0 * k2[j] + 2.0 * k3[j] + k4[j]) / 6.0;
    }
    out
}

fn energies(y: &[f64; 4], p: &CoupledParams, g: f64) -> (f64, f64, f64) {
    let (th1, w1, th2, w2) = (y[0], y[1], y[2], y[3]);
    let kinetic = 0.5 * p.m * p.l * p.l;
    let gravity = p.m * g * p.l;
    let e1 = kinetic * w1 * w1 + gravity * (1.0 - th1.cos());
    let e2 = kinetic * w2 * w2 + gravity * (1.0 - th2.cos());
    let es = 0.5 * p.k * p.l * p.l * (th1.sin() - th2.sin()).powi(2);
    (e1, e2, es)
}

pub fn simulate_coupled(params: CoupledParams) -> Result<CoupledResult, SimError> {
    params.validate()?;
    let g = crate::DEFAULT_G;
    let w0 = (g / params.l).sqrt();
    let omega_sym = w0;
    let omega_anti = (w0 * w0 + 2.0 * params.k / params.m).sqrt();
    let beat_period = std::f64::consts::TAU / (omega_anti - omega_sym);
    let cycles = params.t_end * w0 / std::f64::consts::TAU;
    let steps = (cycles * 2000.0).ceil().max(400.0) as usize;
    let dt = params.t_end / steps as f64;
    let stride = (steps / 1500).max(1);
    let cap = steps / stride + 2;
    let mut t = Vec::with_capacity(cap);
    let mut theta1 = Vec::with_capacity(cap);
    let mut theta2 = Vec::with_capacity(cap);
    let mut omega1 = Vec::with_capacity(cap);
    let mut omega2 = Vec::with_capacity(cap);
    let mut e1v = Vec::with_capacity(cap);
    let mut e2v = Vec::with_capacity(cap);
    let mut esv = Vec::with_capacity(cap);
    let mut etv = Vec::with_capacity(cap);
    let mut edv = Vec::with_capacity(cap);

    let mut y = [
        params.theta1_deg.to_radians(),
        0.0,
        params.theta2_deg.to_radians(),
        0.0,
    ];
    let (e1, e2, es) = energies(&y, &params, g);
    let e0 = e1 + e2 + es;
    let mut ediss = 0.0;
    let mut drift = 0.0_f64;
    let mut max_e2_fraction = 0.0_f64;
    let power_coeff = 2.0 * params.damping * params.m * params.l * params.l;
    for i in 0..=steps {
        let (e1, e2, es) = energies(&y, &params, g);
        let et = e1 + e2 + es;
        if e0 > 1e-300 {
            drift = drift.max((et + ediss - e0).abs() / e0);
            max_e2_fraction = max_e2_fraction.max(e2 / e0);
        }
        if i % stride == 0 || i == steps {
            t.push(i as f64 * dt);
            theta1.push(y[0]);
            theta2.push(y[2]);
            omega1.push(y[1]);
            omega2.push(y[3]);
            e1v.push(e1);
            e2v.push(e2);
            esv.push(es);
            etv.push(et);
            edv.push(ediss);
        }
        if i == steps {
            break;
        }
        let ymid = rk4_step(&y, 0.5 * dt, &params, g);
        let yn = rk4_step(&y, dt, &params, g);
        if yn.iter().any(|v| !v.is_finite()) {
            return Err(SimError::NonFiniteState);
        }
        ediss += dt * power_coeff
            * (y[1] * y[1] + y[3] * y[3]
                + 4.0 * (ymid[1] * ymid[1] + ymid[3] * ymid[3])
                + yn[1] * yn[1] + yn[3] * yn[3])
            / 6.0;
        y = yn;
    }

    Ok(CoupledResult {
        t,
        theta1,
        theta2,
        omega1,
        omega2,
        e1: e1v,
        e2: e2v,
        e_spring: esv,
        e_total: etv,
        e_diss: edv,
        omega_sym,
        omega_anti,
        beat_period,
        e0,
        energy_rel_max: drift,
        max_e2_fraction,
        theta1_0: params.theta1_deg.to_radians(),
        theta2_0: params.theta2_deg.to_radians(),
        m: params.m,
        l: params.l,
        k: params.k,
        damping: params.damping,
        t_end: params.t_end,
        dt,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f64::consts::{PI, TAU};

    #[test]
    fn default_parameters_exchange_energy_and_conserve_total_energy() {
        let r = simulate_coupled(CoupledParams::default()).unwrap();
        assert!(r.energy_rel_max < 1e-8, "energy residual {}", r.energy_rel_max);
        assert!(r.beat_period > 10.0 && r.beat_period < 11.5, "beat {}", r.beat_period);
        assert!(r.max_e2_fraction > 0.75, "max fraction {}", r.max_e2_fraction);
        assert!(r.t.len() > 1000 && r.theta1.len() == r.theta2.len());
        for i in 0..r.t.len() {
            let sum = r.e1[i] + r.e2[i] + r.e_spring[i];
            assert!((sum - r.e_total[i]).abs() / r.e0 < 1e-10);
        }
    }

    #[test]
    fn linear_normal_frequencies_match_the_weak_coupling_limit() {
        let p = CoupledParams::default();
        let r = simulate_coupled(p).unwrap();
        let w0 = (crate::DEFAULT_G / p.l).sqrt();
        let wa = (w0 * w0 + 2.0 * p.k / p.m).sqrt();
        assert!((r.omega_sym - w0).abs() < 1e-12);
        assert!((r.omega_anti - wa).abs() < 1e-12);
        assert!((r.beat_period - TAU / (wa - w0)).abs() < 1e-10);
        assert!(r.omega_anti > r.omega_sym);
    }

    #[test]
    fn stronger_coupling_shortens_the_energy_exchange_period() {
        let mut weak = CoupledParams::default();
        weak.k = 1.0;
        weak.t_end = 15.0;
        let mut strong = weak;
        strong.k = 4.0;
        let a = simulate_coupled(weak).unwrap();
        let b = simulate_coupled(strong).unwrap();
        assert!(b.beat_period < a.beat_period);
        assert!(a.energy_rel_max < 1e-8 && b.energy_rel_max < 1e-8);
        assert!(a.max_e2_fraction > 0.5 && b.max_e2_fraction > 0.5);
    }

    #[test]
    fn symmetric_in_phase_release_keeps_angles_equal() {
        let mut p = CoupledParams::default();
        p.theta1_deg = 15.0;
        p.theta2_deg = 15.0;
        p.k = 3.0;
        p.t_end = 6.0;
        let r = simulate_coupled(p).unwrap();
        let max_diff = r.theta1.iter().zip(r.theta2.iter()).map(|(a, b)| (a - b).abs()).fold(0.0_f64, f64::max);
        assert!(max_diff < 1e-10, "symmetry broken by {max_diff}");
        // Initial kinetic response of both pendulums is identical.
        assert!(r.omega1.iter().zip(r.omega2.iter()).map(|(a, b)| (a - b).abs()).fold(0.0_f64, f64::max) < 1e-10);
    }

    #[test]
    fn damping_removes_mechanical_energy_and_satisfies_balance() {
        let mut p = CoupledParams::default();
        p.damping = 0.05;
        p.t_end = 16.0;
        let r = simulate_coupled(p).unwrap();
        assert!(r.e_total.last().unwrap() < &r.e0);
        assert!(r.e_diss.last().unwrap() > &0.0);
        assert!(r.energy_rel_max < 1e-8, "balanced-energy residual {}", r.energy_rel_max);
        assert!(r.max_e2_fraction < 0.75, "damping still exchanged {}", r.max_e2_fraction);
    }

    #[test]
    fn sign_conventions_and_validation_are_guardrails() {
        let mut p = CoupledParams::default();
        p.theta1_deg = 0.0;
        p.theta2_deg = 0.0;
        let r = simulate_coupled(p).unwrap();
        assert!(r.energy_rel_max < 1e-12);
        assert_eq!(r.theta1[0], 0.0);
        let mut p = CoupledParams::default();
        p.k = -1.0;
        assert!(simulate_coupled(p).is_err());
        let _ = (PI, TAU);
    }

    #[test]
    fn rejects_angles_beyond_the_horizontal_projection_envelope() {
        let mut p = CoupledParams::default();
        p.theta1_deg = 50.0;
        assert!(simulate_coupled(p).is_err(), "floating spring mismatch is too large beyond 30 degrees");
        let mut p = CoupledParams::default();
        p.theta2_deg = -35.0;
        assert!(simulate_coupled(p).is_err());
    }
}
