//! Planar double pendulum: equations of motion, energy conservation and the
//! largest Lyapunov exponent by renormalised separation of nearby trajectories
//! (chapter 1, flagship and standard topics share this model).

pub const DEFAULT_G: f64 = 9.80665;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct DoublePendulumParams {
    pub m1: f64,
    pub m2: f64,
    pub l1: f64,
    pub l2: f64,
    pub theta1_deg: f64,
    pub theta2_deg: f64,
    pub t_end: f64,
}

impl Default for DoublePendulumParams {
    fn default() -> Self {
        Self {
            m1: 1.0,
            m2: 1.0,
            l1: 1.0,
            l2: 1.0,
            theta1_deg: 120.0,
            theta2_deg: -10.0,
            t_end: 12.0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct DoublePendulumResult {
    pub t: Vec<f64>,
    pub theta1: Vec<f64>,
    pub theta2: Vec<f64>,
    pub omega1: Vec<f64>,
    pub omega2: Vec<f64>,
    pub lambda: f64,
    pub lambda_t: Vec<f64>,
    pub lambda_series: Vec<f64>,
    pub divergence_log10: Vec<f64>,
    pub divergence_t: Vec<f64>,
    pub energy0: f64,
    pub energy_rel_max: f64,
    pub energy_rel_end: f64,
    pub dt: f64,
    pub t_end: f64,
    pub l1: f64,
    pub l2: f64,
}

fn validate(p: &DoublePendulumParams) -> Result<(), String> {
    if ![p.m1, p.m2, p.l1, p.l2, p.theta1_deg, p.theta2_deg, p.t_end]
        .iter()
        .all(|v| v.is_finite())
    {
        return Err("参数必须为有限数".into());
    }
    if !(0.05..=10.0).contains(&p.m1) || !(0.05..=10.0).contains(&p.m2) {
        return Err("质量超出范围 0.05-10 kg".into());
    }
    if !(0.1..=3.0).contains(&p.l1) || !(0.1..=3.0).contains(&p.l2) {
        return Err("摆长超出范围 0.1-3 m".into());
    }
    if !(-179.0..=179.0).contains(&p.theta1_deg) || !(-179.0..=179.0).contains(&p.theta2_deg) {
        return Err("初始角超出范围 -179 到 179 度".into());
    }
    if !(1.0..=30.0).contains(&p.t_end) {
        return Err("模拟时长超出范围 1-30 s".into());
    }
    Ok(())
}

type St = [f64; 4]; // th1, th2, w1, w2

fn deriv(p: &DoublePendulumParams, s: &St) -> St {
    let (th1, th2, w1, w2) = (s[0], s[1], s[2], s[3]);
    let d = th1 - th2;
    let den = 2.0 * p.m1 + p.m2 - p.m2 * (2.0 * d).cos();
    let a1 = (-DEFAULT_G * (2.0 * p.m1 + p.m2) * th1.sin()
        - p.m2 * DEFAULT_G * (th1 - 2.0 * th2).sin()
        - 2.0 * d.sin() * p.m2 * (w2 * w2 * p.l2 + w1 * w1 * p.l1 * d.cos()))
        / (p.l1 * den);
    let a2 = (2.0 * d.sin()
        * (w1 * w1 * p.l1 * (p.m1 + p.m2)
            + DEFAULT_G * (p.m1 + p.m2) * th1.cos()
            + w2 * w2 * p.l2 * p.m2 * d.cos()))
        / (p.l2 * den);
    [w1, w2, a1, a2]
}

fn rk4(p: &DoublePendulumParams, s: &St, dt: f64) -> St {
    let k1 = deriv(p, s);
    let mut s2 = *s;
    let mut s3 = *s;
    let mut s4 = *s;
    for j in 0..4 {
        s2[j] = s[j] + 0.5 * dt * k1[j];
    }
    let k2 = deriv(p, &s2);
    for j in 0..4 {
        s3[j] = s[j] + 0.5 * dt * k2[j];
    }
    let k3 = deriv(p, &s3);
    for j in 0..4 {
        s4[j] = s[j] + dt * k3[j];
    }
    let k4 = deriv(p, &s4);
    let mut out = *s;
    for j in 0..4 {
        out[j] = s[j] + dt * (k1[j] + 2.0 * k2[j] + 2.0 * k3[j] + k4[j]) / 6.0;
    }
    out
}

fn energy(p: &DoublePendulumParams, s: &St) -> f64 {
    let (th1, th2, w1, w2) = (s[0], s[1], s[2], s[3]);
    let t = 0.5 * (p.m1 + p.m2) * p.l1 * p.l1 * w1 * w1
        + 0.5 * p.m2 * p.l2 * p.l2 * w2 * w2
        + p.m2 * p.l1 * p.l2 * w1 * w2 * (th1 - th2).cos();
    let v = -(p.m1 + p.m2) * DEFAULT_G * p.l1 * th1.cos() - p.m2 * DEFAULT_G * p.l2 * th2.cos();
    t + v
}

fn dist(a: &St, b: &St) -> f64 {
    let d0 = a[0] - b[0];
    let d1 = a[1] - b[1];
    let d2 = a[2] - b[2];
    let d3 = a[3] - b[3];
    (d0 * d0 + d1 * d1 + d2 * d2 + d3 * d3).sqrt()
}

pub fn simulate_double_pendulum(p: DoublePendulumParams) -> Result<DoublePendulumResult, String> {
    validate(&p)?;
    let dt = 1.0 / 2000.0;
    let sample_every = 10usize; // 200 Hz frames
    let t_end = p.t_end;
    let steps = (t_end / dt).ceil() as usize;

    let mut s: St = [
        p.theta1_deg.to_radians(),
        p.theta2_deg.to_radians(),
        0.0,
        0.0,
    ];
    let mut sp = s;
    sp[0] += 1e-8; // initial perturbation for the Lyapunov estimate

    let e0 = energy(&p, &s);
    let mut e_rel_max = 0.0_f64;
    let renorm_every = (0.25 / dt).round() as usize;
    let mut sum_log = 0.0_f64;
    let mut lambda_t = Vec::new();
    let mut lambda_series = Vec::new();
    let mut div_t = Vec::new();
    let mut div_log10 = Vec::new();
    let d_renorm = 1e-8;

    let mut t = 0.0;
    let mut ts = Vec::with_capacity(steps / sample_every + 2);
    let mut th1v = Vec::with_capacity(steps / sample_every + 2);
    let mut th2v = Vec::with_capacity(steps / sample_every + 2);
    let mut w1v = Vec::with_capacity(steps / sample_every + 2);
    let mut w2v = Vec::with_capacity(steps / sample_every + 2);
    ts.push(0.0);
    th1v.push(s[0]);
    th2v.push(s[1]);
    w1v.push(s[2]);
    w2v.push(s[3]);

    for i in 1..=steps {
        s = rk4(&p, &s, dt);
        sp = rk4(&p, &sp, dt);
        t = i as f64 * dt;
        let e = energy(&p, &s);
        let rel = (e - e0).abs() / e0.abs().max(1e-9);
        if rel.is_finite() {
            e_rel_max = e_rel_max.max(rel);
        }
        if i % sample_every == 0 {
            ts.push(t);
            th1v.push(s[0]);
            th2v.push(s[1]);
            w1v.push(s[2]);
            w2v.push(s[3]);
        }
        if i % renorm_every == 0 {
            let d = dist(&s, &sp);
            if d.is_finite() && d > 0.0 {
                sum_log += (d / d_renorm).ln();
                let lam = sum_log / t;
                lambda_t.push(t);
                lambda_series.push(lam);
                if i % (renorm_every * 4) == 0 {
                    div_t.push(t);
                    // log10 of the continued separation scale, accumulated across
                    // renormalisation intervals so the curve grows as exp(lambda t).
                    div_log10.push(d_renorm.log10() + sum_log / std::f64::consts::LN_10);
                }
            }
            // rescale the separation back to d_renorm along the same direction
            let d2 = dist(&s, &sp).max(1e-300);
            for j in 0..4 {
                sp[j] = s[j] + (sp[j] - s[j]) * (d_renorm / d2);
            }
        }
        if !s.iter().all(|v| v.is_finite()) {
            return Err("数值发散：请检查参数".into());
        }
    }

    let e_end = energy(&p, &s);
    let lambda = if t_end > 0.0 { sum_log / t_end } else { 0.0 };
    Ok(DoublePendulumResult {
        t: ts,
        theta1: th1v,
        theta2: th2v,
        omega1: w1v,
        omega2: w2v,
        lambda,
        lambda_t,
        lambda_series,
        divergence_log10: div_log10,
        divergence_t: div_t,
        energy0: e0,
        energy_rel_max: e_rel_max,
        energy_rel_end: (e_end - e0).abs() / e0.abs().max(1e-9),
        dt,
        t_end,
        l1: p.l1,
        l2: p.l2,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn energy_is_conserved_within_rk4_tolerance() {
        let p = DoublePendulumParams::default();
        let r = simulate_double_pendulum(p).unwrap();
        assert!(r.energy_rel_max < 1e-7, "relative energy drift {}", r.energy_rel_max);
        assert!(r.energy_rel_end < 1e-7);
    }

    #[test]
    fn chaotic_initial_condition_has_positive_lambda() {
        let p = DoublePendulumParams::default();
        let r = simulate_double_pendulum(p).unwrap();
        assert!(r.lambda > 0.3, "lambda={}", r.lambda);
        assert!(r.lambda.is_finite());
        assert!(r.theta1.len() > 500);
    }

    #[test]
    fn divergence_series_tracks_real_separation_growth() {
        let r = simulate_double_pendulum(DoublePendulumParams::default()).unwrap();
        assert!(r.divergence_log10.len() > 2);
        let first = *r.divergence_log10.first().unwrap();
        let last = *r.divergence_log10.last().unwrap();
        assert!(last > first + 0.5, "divergence did not grow: first={first}, last={last}");
        assert!(r.divergence_log10.iter().any(|v| (*v + 8.0).abs() > 0.1));
    }

    #[test]
    fn small_oscillation_is_regular() {
        let p = DoublePendulumParams {
            theta1_deg: 4.0,
            theta2_deg: 4.0,
            t_end: 12.0,
            ..DoublePendulumParams::default()
        };
        let r = simulate_double_pendulum(p).unwrap();
        assert!(r.lambda < 0.35, "regular lambda={}", r.lambda);
        // Small oscillations stay small: |theta| < 15 degrees.
        let mx = r.theta1.iter().chain(r.theta2.iter()).fold(0.0_f64, |m, v| m.max(v.abs()));
        assert!(mx < 15.0_f64.to_radians(), "max angle deg {}", mx.to_degrees());
    }

    #[test]
    fn rejects_bad_params() {
        let mut p = DoublePendulumParams::default();
        p.l1 = 0.0;
        assert!(simulate_double_pendulum(p).is_err());
        p.l1 = 1.0;
        p.t_end = 100.0;
        assert!(simulate_double_pendulum(p).is_err());
    }
}
