//! Chapter 2 (M2.1): damped harmonic oscillator integrated with RK4.
//!
//! Model (mass normalized to 1 kg):
//!   x'' + 2 zeta omega0 x' + omega0^2 x = 0.

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct DampedParams {
    pub omega0: f64,
    pub zeta: f64,
    pub x0: f64,
    pub v0: f64,
    pub t_end: f64,
}

impl Default for DampedParams {
    fn default() -> Self {
        Self {
            omega0: std::f64::consts::TAU,
            zeta: 0.15,
            x0: 1.0,
            v0: 0.0,
            t_end: 8.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct DampedResult {
    pub t: Vec<f64>,
    pub x: Vec<f64>,
    pub v: Vec<f64>,
    pub energy: Vec<f64>,
    pub ediss: Vec<f64>,
    pub energy0: f64,
    pub energy_rel_max: f64,
    pub period_undamped: f64,
    pub period_damped: Option<f64>,
    pub exact_max_err: f64,
    pub dt: f64,
    pub t_end: f64,
    pub omega0: f64,
    pub zeta: f64,
}

impl DampedParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.omega0.is_finite() || !(0.2..=40.0).contains(&self.omega0) {
            return Err(SimError::InvalidParam("omega0 must be in [0.2, 40] rad/s"));
        }
        if !self.zeta.is_finite() || !(0.0..=5.0).contains(&self.zeta) {
            return Err(SimError::InvalidParam("zeta must be in [0, 5]"));
        }
        if !self.x0.is_finite() || self.x0.abs() > 2.0 {
            return Err(SimError::InvalidParam("x0 must be in [-2, 2] m"));
        }
        if !self.v0.is_finite() || self.v0.abs() > 4.0 {
            return Err(SimError::InvalidParam("v0 must be in [-4, 4] m/s"));
        }
        if !self.t_end.is_finite() || !(0.5..=60.0).contains(&self.t_end) {
            return Err(SimError::InvalidParam("t_end must be in [0.5, 60] s"));
        }
        Ok(())
    }
}

fn exact_displacement(p: &DampedParams, t: f64) -> f64 {
    let w0 = p.omega0;
    let z = p.zeta;
    if (z - 1.0).abs() < 1e-10 {
        return (p.x0 + (p.v0 + w0 * p.x0) * t) * (-w0 * t).exp();
    }
    if z < 1.0 {
        let wd = w0 * (1.0 - z * z).sqrt();
        let a = p.x0;
        let b = (p.v0 + z * w0 * p.x0) / wd;
        return (-z * w0 * t).exp() * (a * (wd * t).cos() + b * (wd * t).sin());
    }
    let root = w0 * (z * z - 1.0).sqrt();
    let r1 = -z * w0 + root;
    let r2 = -z * w0 - root;
    let c1 = (p.v0 - r2 * p.x0) / (r1 - r2);
    let c2 = (r1 * p.x0 - p.v0) / (r1 - r2);
    c1 * (r1 * t).exp() + c2 * (r2 * t).exp()
}

fn rk4_step(x: f64, v: f64, h: f64, p: &DampedParams) -> (f64, f64) {
    let c = 2.0 * p.zeta * p.omega0;
    let k = p.omega0 * p.omega0;
    let (dx1, dv1) = (v, -c * v - k * x);
    let (x2, v2) = (x + 0.5 * h * dx1, v + 0.5 * h * dv1);
    let (dx2, dv2) = (v2, -c * v2 - k * x2);
    let (x3, v3) = (x + 0.5 * h * dx2, v + 0.5 * h * dv2);
    let (dx3, dv3) = (v3, -c * v3 - k * x3);
    let (x4, v4) = (x + h * dx3, v + h * dv3);
    let (dx4, dv4) = (v4, -c * v4 - k * x4);
    (
        x + h * (dx1 + 2.0 * dx2 + 2.0 * dx3 + dx4) / 6.0,
        v + h * (dv1 + 2.0 * dv2 + 2.0 * dv3 + dv4) / 6.0,
    )
}

pub fn simulate_damped(params: DampedParams) -> Result<DampedResult, SimError> {
    params.validate()?;
    let cycles = params.t_end * params.omega0 / std::f64::consts::TAU;
    let steps = (cycles * 1600.0).ceil().max(400.0) as usize;
    let dt = params.t_end / steps as f64;
    let stride = (steps / 1200).max(1);
    let mut t_out = Vec::with_capacity(steps / stride + 2);
    let mut x_out = Vec::with_capacity(steps / stride + 2);
    let mut v_out = Vec::with_capacity(steps / stride + 2);
    let mut e_out = Vec::with_capacity(steps / stride + 2);
    let mut ed_out = Vec::with_capacity(steps / stride + 2);

    let mut t = 0.0;
    let mut x = params.x0;
    let mut v = params.v0;
    let mut ediss = 0.0;
    let energy0 = 0.5 * v * v + 0.5 * params.omega0 * params.omega0 * x * x;
    let mut inv_err = 0.0_f64;
    let mut exact_err = 0.0_f64;
    let w_diss = 2.0 * params.zeta * params.omega0;

    for i in 0..=steps {
        let e = 0.5 * v * v + 0.5 * params.omega0 * params.omega0 * x * x;
        if energy0 > 1e-300 {
            inv_err = inv_err.max((e + ediss - energy0).abs() / energy0);
            exact_err = exact_err.max((x - exact_displacement(&params, t)).abs());
        }
        if i % stride == 0 || i == steps {
            t_out.push(t);
            x_out.push(x);
            v_out.push(v);
            e_out.push(e);
            ed_out.push(ediss);
        }
        if i == steps {
            break;
        }
        let (_, v_mid) = rk4_step(x, v, 0.5 * dt, &params);
        let (xn, vn) = rk4_step(x, v, dt, &params);
        if !xn.is_finite() || !vn.is_finite() {
            return Err(SimError::NonFiniteState);
        }
        // Simpson quadrature for the physical dissipation rate 2 zeta omega0 v^2.
        ediss += w_diss * (v * v + 4.0 * v_mid * v_mid + vn * vn) * dt / 6.0;
        x = xn;
        v = vn;
        t = (i + 1) as f64 * dt;
    }

    let period_damped = if params.zeta < 1.0 {
        Some(std::f64::consts::TAU / (params.omega0 * (1.0 - params.zeta * params.zeta).sqrt()))
    } else {
        None
    };
    Ok(DampedResult {
        t: t_out,
        x: x_out,
        v: v_out,
        energy: e_out,
        ediss: ed_out,
        energy0,
        energy_rel_max: inv_err,
        period_undamped: std::f64::consts::TAU / params.omega0,
        period_damped,
        exact_max_err: exact_err,
        dt,
        t_end: params.t_end,
        omega0: params.omega0,
        zeta: params.zeta,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f64::consts::TAU;

    fn base() -> DampedParams {
        DampedParams {
            omega0: TAU,
            zeta: 0.15,
            x0: 1.0,
            v0: 0.0,
            t_end: 6.0,
        }
    }

    #[test]
    fn underdamped_matches_analytic_solution() {
        let r = simulate_damped(base()).unwrap();
        assert!(r.exact_max_err < 1e-8, "max analytic error {}", r.exact_max_err);
        assert!(r.energy_rel_max < 1e-10, "energy residual {}", r.energy_rel_max);
        let td = r.period_damped.unwrap();
        assert!(td > r.period_undamped);
        assert!((td / (r.period_undamped / (1.0 - 0.15_f64.powi(2)).sqrt()) - 1.0).abs() < 1e-12);
    }

    #[test]
    fn positive_damping_dissipates_mechanical_energy() {
        let r = simulate_damped(base()).unwrap();
        for w in r.energy.windows(2) {
            assert!(w[1] <= w[0] + 1e-13, "energy increased: {} -> {}", w[0], w[1]);
        }
        assert!(r.energy.last().unwrap() < &r.energy0);
        assert!(r.ediss.last().unwrap() > &0.0);
    }

    #[test]
    fn undamped_limit_conserves_energy() {
        let mut p = base();
        p.zeta = 0.0;
        p.t_end = 8.0;
        let r = simulate_damped(p).unwrap();
        assert!(r.energy_rel_max < 1e-9, "drift {}", r.energy_rel_max);
        assert!(r.period_damped.is_some());
        assert!(r.ediss.iter().all(|v| v.abs() < 1e-15));
    }

    #[test]
    fn critical_and_overdamped_have_no_oscillatory_period() {
        let mut p = base();
        p.zeta = 2.0;
        p.omega0 = 2.0;
        p.t_end = 5.0;
        let r = simulate_damped(p).unwrap();
        assert!(r.period_damped.is_none());
        assert!(r.exact_max_err < 1e-8, "max analytic error {}", r.exact_max_err);
        assert!(r.x.iter().all(|&x| x >= -1e-12));
        p.zeta = 1.0;
        let c = simulate_damped(p).unwrap();
        assert!(c.exact_max_err < 1e-8, "critical analytic error {}", c.exact_max_err);
        assert!(c.period_damped.is_none());
    }

    #[test]
    fn rejects_non_finite_and_out_of_range_parameters() {
        let mut p = base();
        p.zeta = -0.1;
        assert!(simulate_damped(p).is_err());
        let mut p = base();
        p.omega0 = f64::NAN;
        assert!(simulate_damped(p).is_err());
    }
}
