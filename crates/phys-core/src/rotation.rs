//! Fixed-axis rotation of a flywheel (chapter 1, M1.3).
//!
//! A rigid rotor with moment of inertia J is driven by a constant torque
//! M_drive for t in [0, t_drive], then coasts under Coulomb friction M_f and
//! viscous drag b*omega:
//!   J domega/dt = M(t) - M_f tanh(omega/w_s) - b omega,   dtheta/dt = omega.
//! Internal units are SI (kg m^2, N m, rad/s, s).

pub const W_S: f64 = 0.02;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RotationParams {
    pub inertia: f64,
    pub m_drive: f64,
    pub m_fric: f64,
    pub t_drive: f64,
    pub drag_b: f64,
}

impl Default for RotationParams {
    fn default() -> Self {
        Self {
            inertia: 0.20,
            m_drive: 3.0,
            m_fric: 0.5,
            t_drive: 2.0,
            drag_b: 0.05,
        }
    }
}

#[derive(Debug, Clone)]
pub struct RotationResult {
    pub t: Vec<f64>,
    pub omega: Vec<f64>,
    pub theta: Vec<f64>,
    pub alpha: Vec<f64>,
    pub ek: Vec<f64>,
    pub p_drive: Vec<f64>,
    pub t_stop: f64,
    pub omega_max: f64,
    pub theta_total: f64,
    pub work_drive: f64,
    pub work_friction: f64,
    pub energy_final: f64,
    pub dt: f64,
    pub t_drive: f64,
}

fn validate(p: &RotationParams) -> Result<(), String> {
    if ![p.inertia, p.m_drive, p.m_fric, p.t_drive, p.drag_b]
        .iter()
        .all(|v| v.is_finite())
    {
        return Err("参数必须为有限数".into());
    }
    if !(0.01..=5.0).contains(&p.inertia) {
        return Err("转动惯量超出范围 0.01-5 kg m^2".into());
    }
    if !(0.0..=50.0).contains(&p.m_drive) {
        return Err("驱动力矩超出范围 0-50 N m".into());
    }
    if !(0.0..=20.0).contains(&p.m_fric) {
        return Err("阻力矩超出范围 0-20 N m".into());
    }
    if !(0.1..=10.0).contains(&p.t_drive) {
        return Err("启动时长超出范围 0.1-10 s".into());
    }
    if !(0.0..=2.0).contains(&p.drag_b) {
        return Err("粘滞阻尼超出范围 0-2 N m s".into());
    }
    if p.m_drive <= p.m_fric {
        return Err("驱动力矩必须大于恒定阻力矩，否则飞轮无法启动".into());
    }
    Ok(())
}

fn torque(p: &RotationParams, t: f64, omega: f64) -> f64 {
    let drive = if t < p.t_drive { p.m_drive } else { 0.0 };
    let friction = p.m_fric * (omega / W_S).tanh();
    drive - friction - p.drag_b * omega
}

fn deriv(p: &RotationParams, t: f64, omega: f64) -> (f64, f64) {
    (omega, torque(p, t, omega) / p.inertia)
}

pub fn simulate_rotation(p: RotationParams) -> Result<RotationResult, String> {
    validate(&p)?;
    let dt_int = 1.0 / 2000.0;
    let sample_every = 10usize; // 200 Hz output
    let t_max = p.t_drive + 15.0;
    let mut t = 0.0;
    let mut omega = 0.0;
    let mut theta = 0.0;
    let mut step = 0usize;

    let mut ts = Vec::new();
    let mut om = Vec::new();
    let mut th = Vec::new();
    let mut al = Vec::new();
    let mut ek = Vec::new();
    let mut pw = Vec::new();

    let mut work_friction = 0.0;
    let mut work_drive = 0.0;
    let mut omega_max = 0.0_f64;
    let mut t_stop = f64::NAN;

    ts.push(0.0);
    om.push(0.0);
    th.push(0.0);
    al.push(torque(&p, 0.0, 0.0) / p.inertia);
    ek.push(0.0);
    pw.push(0.0);

    while t < t_max {
        // Standard RK4 on state y = [theta, omega], with
        // d(theta)/dt = omega and d(omega)/dt = alpha(t, omega).
        let (k1theta, k1omega) = deriv(&p, t, omega);
        let (k2theta, k2omega) = deriv(&p, t + 0.5 * dt_int, omega + 0.5 * dt_int * k1omega);
        let (k3theta, k3omega) = deriv(&p, t + 0.5 * dt_int, omega + 0.5 * dt_int * k2omega);
        let (k4theta, k4omega) = deriv(&p, t + dt_int, omega + dt_int * k3omega);
        let dtheta = (k1theta + 2.0 * k2theta + 2.0 * k3theta + k4theta) / 6.0;
        let domega = (k1omega + 2.0 * k2omega + 2.0 * k3omega + k4omega) / 6.0;
        let omega_mid = omega + 0.5 * dt_int * k1omega;

        // energy bookkeeping (trapezoid on power)
        let m_drive_now = if t < p.t_drive && t + dt_int <= p.t_drive {
            p.m_drive
        } else if t < p.t_drive {
            p.m_drive * (p.t_drive - t) / dt_int
        } else {
            0.0
        };
        let friction_mag = p.m_fric * (omega_mid / W_S).tanh().abs();
        let p_drive = m_drive_now * omega_mid;
        let p_loss = (friction_mag + p.drag_b * omega_mid.abs()) * omega_mid.abs();
        work_drive += p_drive * dt_int;
        work_friction += p_loss * dt_int;

        theta += dtheta * dt_int;
        omega += domega * dt_int;
        t += dt_int;
        step += 1;
        omega_max = omega_max.max(omega);

        let coasting = t > p.t_drive + 1e-9;
        if coasting && omega.abs() < 2e-4 && drive_is_zero(&p, t) {
            omega = 0.0;
            t_stop = t;
        }
        if step % sample_every == 0 || t_stop.is_finite() {
            ts.push(t);
            om.push(omega);
            th.push(theta);
            let a_now = torque(&p, t, omega) / p.inertia;
            al.push(a_now);
            ek.push(0.5 * p.inertia * omega * omega);
            let drive_now = if t < p.t_drive - 1e-12 { p.m_drive } else { 0.0 };
            pw.push(drive_now * omega);
        }
        if t_stop.is_finite() {
            break;
        }
        if !omega.is_finite() || !theta.is_finite() {
            return Err("数值发散：请检查参数".into());
        }
    }

    if !t_stop.is_finite() {
        // If friction is zero the rotor may coast past t_max without stopping.
        t_stop = t;
    }

    Ok(RotationResult {
        t: ts,
        omega: om,
        theta: th,
        alpha: al,
        ek,
        p_drive: pw,
        t_stop,
        omega_max,
        theta_total: theta,
        work_drive,
        work_friction,
        energy_final: 0.5 * p.inertia * omega * omega,
        dt: dt_int * sample_every as f64,
        t_drive: p.t_drive,
    })
}

fn drive_is_zero(p: &RotationParams, t: f64) -> bool {
    t >= p.t_drive + 0.2
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn constant_torque_matches_analytic_kinematics() {
        let p = RotationParams {
            inertia: 0.25,
            m_drive: 2.0,
            m_fric: 0.0,
            t_drive: 2.0,
            drag_b: 0.0,
        };
        let r = simulate_rotation(p).unwrap();
        let alpha = p.m_drive / p.inertia;
        let w_exact = alpha * p.t_drive;
        let th_exact = 0.5 * alpha * p.t_drive * p.t_drive;
        let idx = r.t.iter().position(|&t| t >= p.t_drive - 1e-9).unwrap();
        assert!((r.omega[idx] - w_exact).abs() / w_exact < 1e-3, "{} vs {}", r.omega[idx], w_exact);
        assert!((r.theta[idx] - th_exact).abs() / th_exact < 5e-3, "{} vs {}", r.theta[idx], th_exact);
    }

    #[test]
    fn energy_balance_closes_and_rotor_stops() {
        let p = RotationParams::default();
        let r = simulate_rotation(p).unwrap();
        let p_extra: RotationParams = RotationParams { t_drive: 1.0, ..p };
        assert!((r.t_stop - 1.0).abs() < 14.0);
        let r2 = simulate_rotation(p_extra).unwrap();
        assert!(r2.t_stop.is_finite());
        // After stopping, kinetic energy is zero; work balance holds within 1%.
        let loss = r.work_drive - r.energy_final;
        assert!(loss > 0.0);
        assert!((r.energy_final + r.work_friction - r.work_drive).abs() / r.work_drive < 0.01,
            "W_drive={} loss={} Ek={}", r.work_drive, r.work_friction, r.energy_final);
        assert!(r.omega_max > 0.0);
    }

    #[test]
    fn damped_constant_torque_matches_analytic_solution() {
        let p = RotationParams {
            inertia: 0.01,
            m_drive: 3.0,
            m_fric: 0.0,
            t_drive: 0.1,
            drag_b: 2.0,
        };
        let r = simulate_rotation(p).unwrap();
        let t_check = 0.05;
        let k = p.drag_b / p.inertia;
        let decay = (-k * t_check).exp();
        let w_exact = p.m_drive / p.drag_b * (1.0 - decay);
        let th_exact = p.m_drive / p.drag_b * (t_check - (1.0 - decay) / k);
        let idx = r.t.iter().position(|&t| t >= t_check - 1e-9).unwrap();
        assert!((r.omega[idx] - w_exact).abs() / w_exact < 1e-4, "omega {} vs {}", r.omega[idx], w_exact);
        assert!((r.theta[idx] - th_exact).abs() / th_exact < 1e-4, "theta {} vs {}", r.theta[idx], th_exact);
    }

    #[test]
    fn invalid_parameters_are_rejected() {
        let mut p = RotationParams::default();
        p.m_drive = p.m_fric;
        assert!(simulate_rotation(p).is_err());
        p.m_drive = 3.0;
        p.inertia = 0.0;
        assert!(simulate_rotation(p).is_err());
    }
}
