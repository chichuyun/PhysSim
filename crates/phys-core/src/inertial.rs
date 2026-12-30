//! Newton's first law and inertial frames: a pendulum in an accelerating cart
//! and a free puck seen from a uniformly rotating turntable (chapter 1).
//!
//! Cart: pivot accelerates at a; bob angle from downward vertical (positive
//! towards +x) obeys  theta'' = -(g sin(theta) + a cos(theta))/L - c theta'.
//! Equilibrium deflection: tan(theta_eq) = -a/g.
//! Turntable: free particle at (r0, 0) with inertial velocity (0, v0). In the
//! frame rotating with angular velocity omega:
//!   x' =  x cos(wt) + y sin(wt),  y' = -x sin(wt) + y cos(wt).

use crate::DEFAULT_G;

pub const PEND_LEN: f64 = 0.4;
pub const PUCK_R0: f64 = 0.4;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct InertialParams {
    pub a_cart: f64,
    pub omega: f64,
    pub v0: f64,
}

impl Default for InertialParams {
    fn default() -> Self {
        Self {
            a_cart: 3.0,
            omega: 1.5,
            v0: 1.2,
        }
    }
}

#[derive(Debug, Clone)]
pub struct InertialResult {
    pub t: Vec<f64>,
    pub cart_x: Vec<f64>,
    pub cart_theta: Vec<f64>,
    pub theta_eq: f64,
    pub turntable_ax: Vec<f64>,
    pub turntable_ay: Vec<f64>,
    pub rot_x: Vec<f64>,
    pub rot_y: Vec<f64>,
    pub t_end: f64,
    pub pend_len: f64,
    pub puck_r0: f64,
    pub omega: f64,
    pub a_cart: f64,
    pub v0: f64,
    pub coriolis_drift_deg: f64,
}

fn validate(p: &InertialParams) -> Result<(), String> {
    if ![p.a_cart, p.omega, p.v0].iter().all(|v| v.is_finite()) {
        return Err("参数必须为有限数".into());
    }
    if !(0.0..=20.0).contains(&p.a_cart) {
        return Err("车厢加速度超出范围 0-20 m/s^2".into());
    }
    if !(0.0..=10.0).contains(&p.omega) {
        return Err("转盘角速度超出范围 0-10 rad/s".into());
    }
    if !(-10.0..=10.0).contains(&p.v0) {
        return Err("圆盘初速度超出范围 -10 到 10 m/s".into());
    }
    Ok(())
}

pub fn simulate_inertial(p: InertialParams) -> Result<InertialResult, String> {
    validate(&p)?;
    let t_end: f64 = 10.0;
    let dt = 1.0 / 1000.0;
    let every = 5usize; // 200 Hz
    let steps = (t_end / dt).round() as usize;

    // ---- cart + pendulum ----
    let c_damp = 2.0;
    let mut th = 0.0_f64;
    let mut om = 0.0_f64;
    let mut t = 0.0;
    let mut ts = Vec::with_capacity(steps / every + 2);
    let mut cart_x = Vec::with_capacity(steps / every + 2);
    let mut cart_th = Vec::with_capacity(steps / every + 2);
    ts.push(0.0);
    cart_x.push(0.0);
    cart_th.push(0.0);
    let accel = |tt: f64, thh: f64, omm: f64| -> f64 {
        let a = if tt < t_end { p.a_cart } else { 0.0 };
        -(DEFAULT_G * thh.sin() + a * thh.cos()) / PEND_LEN - c_damp * omm
    };
    for i in 1..=steps {
        let k1t = om;
        let k1o = accel(t, th, om);
        let k2t = om + 0.5 * dt * k1o;
        let k2o = accel(t + 0.5 * dt, th + 0.5 * dt * k1t, om + 0.5 * dt * k1o);
        let k3t = om + 0.5 * dt * k2o;
        let k3o = accel(t + 0.5 * dt, th + 0.5 * dt * k2t, om + 0.5 * dt * k2o);
        let k4t = om + dt * k3o;
        let k4o = accel(t + dt, th + dt * k3t, om + dt * k3o);
        th += dt * (k1t + 2.0 * k2t + 2.0 * k3t + k4t) / 6.0;
        om += dt * (k1o + 2.0 * k2o + 2.0 * k3o + k4o) / 6.0;
        t = i as f64 * dt;
        if i % every == 0 {
            ts.push(t);
            cart_x.push(0.5 * p.a_cart * t * t);
            cart_th.push(th);
        }
    }
    let theta_eq = -(p.a_cart / DEFAULT_G).atan();

    // ---- turntable ----
    // Match the cart horizon (t_end = 10 s) so the timeline, animation and
    // readouts all refer to the same instant in both modes.
    let tt_steps = (t_end * 200.0).round() as usize;
    let tt_dt = t_end / tt_steps as f64;
    let mut ax = Vec::with_capacity(tt_steps + 1);
    let mut ay = Vec::with_capacity(tt_steps + 1);
    let mut rx = Vec::with_capacity(tt_steps + 1);
    let mut ry = Vec::with_capacity(tt_steps + 1);
    let mut drift = 0.0_f64;
    for i in 0..=tt_steps {
        let tt = i as f64 * tt_dt;
        let x = PUCK_R0;
        let y = p.v0 * tt;
        let (s, c) = (p.omega * tt).sin_cos();
        let xr = x * c + y * s;
        let yr = -x * s + y * c;
        ax.push(x);
        ay.push(y);
        rx.push(xr);
        ry.push(yr);
        drift = drift.max(((xr * xr + yr * yr).sqrt() - (x * x + y * y).sqrt()).abs());
    }
    let coriolis_drift_deg = (drift / PUCK_R0).asin().to_degrees();

    Ok(InertialResult {
        t: ts,
        cart_x,
        cart_theta: cart_th,
        theta_eq,
        turntable_ax: ax,
        turntable_ay: ay,
        rot_x: rx,
        rot_y: ry,
        t_end,
        pend_len: PEND_LEN,
        puck_r0: PUCK_R0,
        omega: p.omega,
        a_cart: p.a_cart,
        v0: p.v0,
        coriolis_drift_deg,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pendulum_settles_at_inertial_force_angle() {
        let p = InertialParams::default();
        let r = simulate_inertial(p).unwrap();
        let n = r.cart_theta.len();
        let tail = &r.cart_theta[n - 20..];
        let mean = tail.iter().sum::<f64>() / tail.len() as f64;
        let expect = -(p.a_cart / DEFAULT_G).atan();
        assert!((mean - expect).abs() < 2e-2, "mean={mean} expect={expect}");
        assert!((r.theta_eq - expect).abs() < 1e-12);
        // The cart displacement follows 1/2 a t^2.
        let last = r.t.len() - 1;
        assert!((r.cart_x[last] - 0.5 * p.a_cart * r.t_end * r.t_end).abs() < 1e-9);
    }

    #[test]
    fn turntable_rotation_preserves_radius_and_initial_tangential_velocity() {
        let p = InertialParams { omega: 2.0, v0: 1.0, ..InertialParams::default() };
        let r = simulate_inertial(p).unwrap();
        for i in 0..r.rot_x.len() {
            let ri = (r.rot_x[i] * r.rot_x[i] + r.rot_y[i] * r.rot_y[i]).sqrt();
            let ra = (r.turntable_ax[i] * r.turntable_ax[i] + r.turntable_ay[i] * r.turntable_ay[i]).sqrt();
            assert!((ri - ra).abs() < 1e-12);
            assert!((r.turntable_ax[i] - PUCK_R0).abs() < 1e-12);
        }
        // Initial velocity in the rotating frame: v' = v - omega x r
        // = (0, v0) - omega r0 (unit tangential at (r0,0) is +y) -> (0, v0 - omega r0).
        let dt = r.t_end / (r.rot_x.len() - 1) as f64;
        let vx = (r.rot_x[1] - r.rot_x[0]) / dt;
        let vy = (r.rot_y[1] - r.rot_y[0]) / dt;
        assert!(vx.abs() < 1e-2, "vx'={vx}");
        assert!((vy - (p.v0 - p.omega * PUCK_R0)).abs() < 3e-2, "vy'={vy}");
        assert!(r.coriolis_drift_deg < 1e-6);
    }

    #[test]
    fn rejects_bad() {
        let mut p = InertialParams::default();
        p.omega = -1.0;
        assert!(simulate_inertial(p).is_err());
    }
}
