//! Chapter 2 (M2.1): finite-amplitude pendulum by classical RK4.
//!
//!   theta'' + (g/l) sin(theta) = 0
//! released from rest at theta0. The exact period is 4 sqrt(l/g) K(sin(theta0/2)).

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct LargePendulumParams {
    pub length: f64,
    pub theta0_deg: f64,
    pub t_end: f64,
}

impl Default for LargePendulumParams {
    fn default() -> Self {
        Self {
            length: 1.0,
            theta0_deg: 120.0,
            t_end: 25.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct LargePendulumResult {
    pub t: Vec<f64>,
    pub theta: Vec<f64>,
    pub omega: Vec<f64>,
    pub energy_norm: Vec<f64>,
    pub theta0: f64,
    pub length: f64,
    pub g: f64,
    pub period_small: f64,
    pub period_elliptic: f64,
    pub period_series: f64,
    pub period_num: f64,
    pub ratio_num: f64,
    pub ratio_elliptic: f64,
    pub energy0: f64,
    pub energy_rel_max: f64,
    pub theta_max: f64,
    pub dt: f64,
    pub t_end: f64,
}

impl LargePendulumParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.length.is_finite() || !(0.2..=2.0).contains(&self.length) {
            return Err(SimError::InvalidParam("length must be in [0.2, 2] m"));
        }
        if !self.theta0_deg.is_finite() || !(3.0..=179.0).contains(&self.theta0_deg) {
            return Err(SimError::InvalidParam("theta0_deg must be in [3, 179]"));
        }
        if !self.t_end.is_finite() || !(20.0..=60.0).contains(&self.t_end) {
            return Err(SimError::InvalidParam("t_end must be in [20, 60] s"));
        }
        Ok(())
    }
}

/// Complete elliptic integral K(k) by the arithmetic-geometric mean.
pub fn elliptic_k(k: f64) -> f64 {
    let mut a = 1.0;
    let mut b = (1.0 - k * k).max(0.0).sqrt();
    for _ in 0..80 {
        let an = 0.5 * (a + b);
        let bn = (a * b).sqrt();
        if (an - bn).abs() < 1e-16 {
            a = an;
            break;
        }
        a = an;
        b = bn;
    }
    std::f64::consts::FRAC_PI_2 / a
}

fn rk4_step(y: [f64; 2], h: f64, w02: f64) -> [f64; 2] {
    let d = |s: [f64; 2]| [s[1], -w02 * s[0].sin()];
    let k1 = d(y);
    let k2 = d([y[0] + 0.5 * h * k1[0], y[1] + 0.5 * h * k1[1]]);
    let k3 = d([y[0] + 0.5 * h * k2[0], y[1] + 0.5 * h * k2[1]]);
    let k4 = d([y[0] + h * k3[0], y[1] + h * k3[1]]);
    [
        y[0] + h * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0]) / 6.0,
        y[1] + h * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1]) / 6.0,
    ]
}

pub fn simulate_large_pendulum(params: LargePendulumParams) -> Result<LargePendulumResult, SimError> {
    params.validate()?;
    let g = crate::DEFAULT_G;
    let w0 = (g / params.length).sqrt();
    let period_small = std::f64::consts::TAU / w0;
    let theta0 = params.theta0_deg.to_radians();
    let k = (0.5 * theta0).sin();
    let period_elliptic = 4.0 * (params.length / g).sqrt() * elliptic_k(k);
    let period_series = period_small
        * (1.0 + theta0 * theta0 / 16.0 + 11.0 * theta0.powi(4) / 3072.0);
    let steps = ((params.t_end / period_small) * 2400.0).ceil().max(2000.0) as usize;
    let dt = params.t_end / steps as f64;
    let stride = (steps / 1600).max(1);
    let cap = steps / stride + 2;
    let mut t = Vec::with_capacity(cap);
    let mut theta = Vec::with_capacity(cap);
    let mut omega = Vec::with_capacity(cap);
    let mut energy_norm = Vec::with_capacity(cap);
    let energy0 = 1.0 - theta0.cos();
    let energy_at = |th: f64, w: f64| 0.5 * params.length / g * w * w + 1.0 - th.cos();
    let mut y = [theta0, 0.0];
    let mut drift = 0.0_f64;
    let mut theta_max = theta0.abs();
    let mut crossings: Vec<f64> = Vec::new();
    let mut prev_w = 0.0_f64;
    for i in 0..=steps {
        let e = energy_at(y[0], y[1]);
        if energy0 > 1e-300 {
            drift = drift.max((e - energy0).abs() / energy0);
        }
        theta_max = theta_max.max(y[0].abs());
        if i % stride == 0 || i == steps {
            t.push(i as f64 * dt);
            theta.push(y[0]);
            omega.push(y[1]);
            energy_norm.push(e);
        }
        if i == steps {
            break;
        }
        let yn = rk4_step([y[0], y[1]], dt, w0 * w0);
        if !yn[0].is_finite() || !yn[1].is_finite() {
            return Err(SimError::NonFiniteState);
        }
        if (prev_w > 0.0 && yn[1] <= 0.0) || (prev_w < 0.0 && yn[1] >= 0.0) {
            let frac = prev_w / (prev_w - yn[1]);
            crossings.push((i as f64 + frac) * dt);
        }
        prev_w = yn[1];
        y = yn;
    }
    let period_num = if crossings.len() >= 3 {
        // Consecutive turning points are half a period apart.
        2.0 * (crossings[crossings.len() - 1] - crossings[0]) / (crossings.len() - 1) as f64
    } else {
        period_elliptic
    };

    Ok(LargePendulumResult {
        t,
        theta,
        omega,
        energy_norm,
        theta0,
        length: params.length,
        g,
        period_small,
        period_elliptic,
        period_series,
        period_num,
        ratio_num: period_num / period_small,
        ratio_elliptic: period_elliptic / period_small,
        energy0,
        energy_rel_max: drift,
        theta_max,
        dt,
        t_end: params.t_end,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_120_degree_period_matches_the_elliptic_integral() {
        let r = simulate_large_pendulum(LargePendulumParams::default()).unwrap();
        let t0 = 2.0 * std::f64::consts::PI * (1.0_f64 / 9.80665).sqrt();
        assert!((r.period_small - t0).abs() < 1e-12);
        assert!((r.period_elliptic / t0 - 1.3728805).abs() < 1e-5, "elliptic ratio {}", r.period_elliptic / t0);
        let rel = (r.period_num - r.period_elliptic).abs() / r.period_elliptic;
        assert!(rel < 0.002, "period rel error {rel}");
        assert!(r.ratio_num > 1.3 && r.ratio_num < 1.45);
        assert!(r.energy_rel_max < 1e-8, "energy drift {}", r.energy_rel_max);
        assert!((r.theta_max - 120.0_f64.to_radians()).abs() < 1e-6);
    }

    #[test]
    fn small_amplitude_recovers_isochronous_limit() {
        let mut p = LargePendulumParams::default();
        p.theta0_deg = 3.0;
        let r = simulate_large_pendulum(p).unwrap();
        assert!((r.ratio_num - 1.0).abs() < 2e-4, "ratio {}", r.ratio_num);
        assert!((r.ratio_elliptic - 1.0).abs() < 2.5e-4);
        assert!(r.energy_rel_max < 1e-8);
    }

    #[test]
    fn large_amplitude_period_grows_strongly_and_stays_finite() {
        let mut p = LargePendulumParams::default();
        p.theta0_deg = 170.0;
        let r = simulate_large_pendulum(p).unwrap();
        assert!(r.period_elliptic.is_finite() && r.period_num.is_finite());
        assert!(r.ratio_num > 2.3, "ratio {}", r.ratio_num);
        let rel = (r.period_num - r.period_elliptic).abs() / r.period_elliptic;
        assert!(rel < 0.002, "period rel error {rel}");
        assert!(r.energy_rel_max < 1e-8, "energy drift {}", r.energy_rel_max);
    }

    #[test]
    fn shorter_pendulum_oscillates_faster_by_sqrt_length_scaling() {
        let mut short = LargePendulumParams::default();
        short.length = 0.25;
        short.theta0_deg = 30.0;
        let mut long = short;
        long.length = 1.0;
        let a = simulate_large_pendulum(short).unwrap();
        let b = simulate_large_pendulum(long).unwrap();
        assert!((a.period_num / b.period_num - 0.5).abs() < 0.002);
        assert!(a.t.len() <= 1700 && a.theta.len() == a.omega.len());
    }

    #[test]
    fn series_is_accurate_small_and_validates_guardrails() {
        let mut p = LargePendulumParams::default();
        p.theta0_deg = 30.0;
        let r = simulate_large_pendulum(p).unwrap();
        assert!((r.period_series - r.period_elliptic).abs() / r.period_elliptic < 0.001);
        let mut bad = p;
        bad.theta0_deg = 180.0;
        assert!(simulate_large_pendulum(bad).is_err());
        let mut bad = p;
        bad.length = 0.0;
        assert!(simulate_large_pendulum(bad).is_err());
    }
}
