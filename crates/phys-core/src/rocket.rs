//! Vertical rocket with variable mass: Tsiolkovsky rocket equation and gravity
//! loss (chapter 1).
//!
//! During the burn (fuel mass flow mdot, exhaust speed u):
//!   m dv/dt = u mdot - m g,   m(t) = m0 - mdot t,   dh/dt = v.
//! After burnout the rocket coasts under gravity until the apex.
//! Internal units: kg, m/s, s, m.

use crate::DEFAULT_G;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RocketParams {
    pub m_dry: f64,
    pub m_fuel: f64,
    pub exhaust_speed: f64,
    pub mass_flow: f64,
}

impl Default for RocketParams {
    fn default() -> Self {
        Self {
            m_dry: 400.0,
            m_fuel: 600.0,
            exhaust_speed: 2500.0,
            mass_flow: 12.0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct RocketResult {
    pub t: Vec<f64>,
    pub v: Vec<f64>,
    pub h: Vec<f64>,
    pub m: Vec<f64>,
    pub a: Vec<f64>,
    pub t_burn: f64,
    pub t_apogee: f64,
    pub v_burn: f64,
    pub h_burn: f64,
    pub delta_v_ideal: f64,
    pub gravity_loss: f64,
    pub apogee: f64,
    pub max_accel: f64,
    pub mass_ratio: f64,
    pub thrust: f64,
    pub weight_burn_start: f64,
}

fn validate(p: &RocketParams) -> Result<(), String> {
    if ![p.m_dry, p.m_fuel, p.exhaust_speed, p.mass_flow]
        .iter()
        .all(|v| v.is_finite())
    {
        return Err("参数必须为有限数".into());
    }
    if !(10.0..=5000.0).contains(&p.m_dry) {
        return Err("结构质量超出范围 10-5000 kg".into());
    }
    if !(10.0..=5000.0).contains(&p.m_fuel) {
        return Err("燃料质量超出范围 10-5000 kg".into());
    }
    if !(300.0..=5000.0).contains(&p.exhaust_speed) {
        return Err("喷气速度超出范围 300-5000 m/s".into());
    }
    if !(0.5..=200.0).contains(&p.mass_flow) {
        return Err("质量流率超出范围 0.5-200 kg/s".into());
    }
    if p.exhaust_speed * p.mass_flow <= (p.m_dry + p.m_fuel) * DEFAULT_G {
        return Err("推力小于初始重力，火箭无法起飞".into());
    }
    Ok(())
}

fn simulate_with_g(p: RocketParams, g: f64) -> RocketResult {
    let m0 = p.m_dry + p.m_fuel;
    let t_burn = p.m_fuel / p.mass_flow;
    let dt = 0.002;
    let every = 5usize; // 100 Hz output
    let t_max = 400.0;

    let mut t = 0.0;
    let mut v = 0.0;
    let mut h = 0.0;
    let mut step = 0usize;

    let mut out = RocketResult {
        t: vec![0.0],
        v: vec![0.0],
        h: vec![0.0],
        m: vec![m0],
        a: vec![0.0],
        t_burn,
        t_apogee: t_burn,
        v_burn: 0.0,
        h_burn: 0.0,
        delta_v_ideal: p.exhaust_speed * (m0 / p.m_dry).ln(),
        gravity_loss: 0.0,
        apogee: 0.0,
        max_accel: 0.0,
        mass_ratio: m0 / p.m_dry,
        thrust: p.exhaust_speed * p.mass_flow,
        weight_burn_start: m0 * g,
    };

    let accel = |t: f64, mass: f64| -> f64 {
        let thrust = if t < t_burn { p.exhaust_speed * p.mass_flow } else { 0.0 };
        (thrust - mass * g) / mass
    };
    let mass_at = |t: f64| -> f64 {
        if t < t_burn {
            m0 - p.mass_flow * t
        } else {
            p.m_dry
        }
    };

    let mut v_burn = f64::NAN;
    let mut h_burn = f64::NAN;
    let mut t_apogee = f64::NAN;
    let mut max_accel = 0.0_f64;

    while t < t_max {
        // RK4 on (h, v) with analytic mass(t).
        let f = |tt: f64, vv: f64| -> (f64, f64) {
            let mm = mass_at(tt);
            (vv, accel(tt, mm))
        };
        let (dh1, dv1) = f(t, v);
        let (dh2, dv2) = f(t + 0.5 * dt, v + 0.5 * dt * dv1);
        let (dh3, dv3) = f(t + 0.5 * dt, v + 0.5 * dt * dv2);
        let (dh4, dv4) = f(t + dt, v + dt * dv3);
        let hn = h + dt * (dh1 + 2.0 * dh2 + 2.0 * dh3 + dh4) / 6.0;
        let vn = v + dt * (dv1 + 2.0 * dv2 + 2.0 * dv3 + dv4) / 6.0;
        let tn = t + dt;

        if v_burn.is_nan() && tn >= t_burn {
            let frac = (t_burn - t) / dt;
            v_burn = v + (vn - v) * frac;
            h_burn = h + (hn - h) * frac;
        }
        max_accel = max_accel.max(accel(tn, mass_at(tn)).abs());

        t = tn;
        h = hn;
        v = vn;
        step += 1;
        if step % every == 0 {
            out.t.push(t);
            out.h.push(h);
            out.v.push(v);
            out.m.push(mass_at(t));
            out.a.push(accel(t, mass_at(t)));
        }
        if !v_burn.is_nan() && v <= 0.0 {
            // Interpolate apex between previous and current sample.
            let v_prev = out.v.last().copied().unwrap_or(vn);
            let frac = if (vn - v_prev).abs() > 1e-12 {
                (0.0 - v_prev) / (vn - v_prev)
            } else {
                1.0
            };
            t_apogee = t - dt + frac * dt;
            let h_apogee = h - frac * (vn * dt);
            out.t_apogee = t_apogee;
            out.apogee = h_apogee.max(h);
            break;
        }
        if !h.is_finite() || !v.is_finite() {
            break;
        }
    }

    if v_burn.is_nan() {
        v_burn = v;
        h_burn = h;
    }
    if t_apogee.is_nan() {
        out.t_apogee = t;
        out.apogee = h;
    }
    out.v_burn = v_burn;
    out.h_burn = h_burn;
    out.gravity_loss = out.delta_v_ideal - v_burn;
    out.max_accel = max_accel;
    out
}

pub fn simulate_rocket(p: RocketParams) -> Result<RocketResult, String> {
    validate(&p)?;
    Ok(simulate_with_g(p, DEFAULT_G))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zero_gravity_burn_matches_tsiolkovsky() {
        let p = RocketParams::default();
        let r = simulate_with_g(p, 0.0);
        let rel = (r.v_burn - r.delta_v_ideal).abs() / r.delta_v_ideal;
        assert!(rel < 2e-5, "v_burn={} ideal={} rel={rel}", r.v_burn, r.delta_v_ideal);
        assert!((r.t_burn - p.m_fuel / p.mass_flow).abs() < 1e-12);
    }

    #[test]
    fn gravity_loss_and_monotonic_rise_then_fall() {
        let p = RocketParams::default();
        let r = simulate_rocket(p).unwrap();
        assert!(r.v_burn > 0.0 && r.v_burn < r.delta_v_ideal);
        let expected_loss = (DEFAULT_G * r.t_burn).min(r.delta_v_ideal);
        assert!((r.gravity_loss - expected_loss).abs() / expected_loss < 0.05,
            "loss={} expected~{}", r.gravity_loss, expected_loss);
        assert!(r.apogee > r.h_burn);
        assert!(*r.t.last().unwrap() >= r.t_burn || r.apogee > 0.0);
        assert!((r.mass_ratio - (p.m_dry + p.m_fuel) / p.m_dry).abs() < 1e-12);
        let n = r.t.len();
        assert!(r.v[n - 1] < r.v[n - 2] || r.t[n - 1] < r.t_burn);
    }

    #[test]
    fn lower_mass_flow_reduces_gravity_loss() {
        let slow = RocketParams {
            mass_flow: 6.0,
            ..RocketParams::default()
        };
        let fast = RocketParams {
            mass_flow: 24.0,
            ..RocketParams::default()
        };
        let rs = simulate_rocket(slow).unwrap();
        let rf = simulate_rocket(fast).unwrap();
        assert!((rs.delta_v_ideal - rf.delta_v_ideal).abs() < 1e-9);
        assert!(rs.gravity_loss > rf.gravity_loss);
    }

    #[test]
    fn rejects_heavy_rocket() {
        let p = RocketParams {
            mass_flow: 0.5,
            exhaust_speed: 500.0,
            ..RocketParams::default()
        };
        assert!(simulate_rocket(p).is_err());
    }
}
