//! Central-force orbits: Velocity Verlet for power-law central forces
//! F = -mu_p r^(-p) r_hat, and the 1PN Mercury perihelion advance via Binet's
//! orbit equation (chapter 1 topics 10, 14, 15).
//!
//! Units: AU and year, mu_sun = 4 pi^2 AU^3/yr^2, c = 299792458 m/s expressed
//! in AU/yr when needed.

use std::f64::consts::PI;

pub const MU_SUN: f64 = 4.0 * PI * PI; // AU^3 / yr^2
pub const AU_M: f64 = 1.495_978_707e11;
pub const C_AU_YR: f64 = 299_792_458.0 * 31_557_600.0 / AU_M;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct KeplerParams {
    pub a_au: f64,
    pub e: f64,
    pub power: f64,
    pub steps_per_orbit: u32,
    /// 0 = velocity Verlet, 1 = leapfrog, 2 = RK4, 3 = explicit Euler.
    pub integrator: u32,
}

impl Default for KeplerParams {
    fn default() -> Self {
        Self {
            a_au: 1.0,
            e: 0.50,
            power: 2.0,
            steps_per_orbit: 1000,
            integrator: 0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct KeplerResult {
    pub x: Vec<f64>,
    pub y: Vec<f64>,
    pub t: Vec<f64>,
    pub energy_rel: Vec<f64>,
    pub r: Vec<f64>,
    pub precession_deg_per_orbit: f64,
    pub precession_rad_per_orbit: f64,
    pub perihelion_theta: Vec<f64>,
    pub orbits: f64,
    pub steps_per_orbit: u32,
    pub dt_yr: f64,
    pub energy_rel_max: f64,
    pub r_min: f64,
    pub r_max: f64,
    pub v_p: f64,
    pub period_kepler: f64,
    pub perihelion_count: usize,
}

fn validate_kepler(p: &KeplerParams) -> Result<(), String> {
    if ![p.a_au, p.e, p.power].iter().all(|v| v.is_finite()) {
        return Err("参数必须为有限数".into());
    }
    if !(0.2..=10.0).contains(&p.a_au) {
        return Err("半长轴超出范围 0.2-10 AU".into());
    }
    if !(0.0..=0.85).contains(&p.e) {
        return Err("偏心率超出范围 0-0.85".into());
    }
    if !(1.0..=3.0).contains(&p.power) {
        return Err("力指数 p 超出范围 1.0-3.0".into());
    }
    if !(100..=20000).contains(&p.steps_per_orbit) {
        return Err("每轨道步数超出范围 100-20000".into());
    }
    if p.integrator > 3 {
        return Err("未知积分算法".into());
    }
    Ok(())
}

/// Potential per unit mass for a power-law force F = -mu_p r^-p.
fn potential(mu_p: f64, power: f64, r: f64) -> f64 {
    if (power - 1.0).abs() < 1e-9 {
        mu_p * r.ln()
    } else {
        -mu_p / (power - 1.0) / r.powf(power - 1.0)
    }
}

pub fn simulate_kepler(p: KeplerParams) -> Result<KeplerResult, String> {
    validate_kepler(&p)?;
    let mu_p = MU_SUN * p.a_au.powf(2.0 - p.power);
    let r_p = p.a_au * (1.0 - p.e);
    let v_p = ((1.0 + p.e) * mu_p / r_p.powf(p.power - 1.0)).sqrt();
    let period = 2.0 * PI * (p.a_au.powi(3) / MU_SUN).sqrt();
    let dt = period / p.steps_per_orbit as f64;
    let steps = (4.0 * period / dt).round() as usize;
    let stride = (steps / 1200).max(1);

    let mut x = r_p;
    let mut y = 0.0_f64;
    let mut vx = 0.0_f64;
    let mut vy = v_p;

    let acc = |xx: f64, yy: f64| -> (f64, f64) {
        let r2 = xx * xx + yy * yy;
        let r = r2.sqrt();
        let a = -mu_p / r.powf(p.power) / r; // -mu_p / r^(p+1) * (x,y)
        (a * xx, a * yy)
    };

    let e0 = 0.5 * (vx * vx + vy * vy) + potential(mu_p, p.power, r_p);
    let mut energy_rel_max = 0.0_f64;
    let mut xs = Vec::new();
    let mut ys = Vec::new();
    let mut ts = Vec::new();
    let mut es = Vec::new();
    let mut rs = Vec::new();
    let mut r_min = r_p;
    let mut r_max = r_p;

    let theta0 = y.atan2(x);
    let mut theta_unwrapped = theta0;
    let mut prev_raw = theta0;
    let mut prev_vr = (x * vx + y * vy) / r_p;
    let mut peri_theta: Vec<f64> = Vec::new();

    let mut push = |i: usize, x: f64, y: f64, vx: f64, vy: f64,
                    xs: &mut Vec<f64>, ys: &mut Vec<f64>, ts: &mut Vec<f64>,
                    es: &mut Vec<f64>, rs: &mut Vec<f64>| {
        let r = (x * x + y * y).sqrt();
        let e = 0.5 * (vx * vx + vy * vy) + potential(mu_p, p.power, r);
        xs.push(x);
        ys.push(y);
        ts.push(i as f64 * dt);
        es.push((e - e0).abs() / e0.abs());
        rs.push(r);
    };
    xs.push(x);
    ys.push(y);
    ts.push(0.0);
    es.push(0.0);
    rs.push(r_p);

    for i in 1..=steps {
        match p.integrator {
            2 => {
                // Classical fourth-order Runge-Kutta.
                let (ax1, ay1) = acc(x, y);
                let k1x = vx; let k1y = vy; let k1vx = ax1; let k1vy = ay1;
                let (ax2, ay2) = acc(x + 0.5 * dt * k1x, y + 0.5 * dt * k1y);
                let k2x = vx + 0.5 * dt * k1vx; let k2y = vy + 0.5 * dt * k1vy;
                let k2vx = ax2; let k2vy = ay2;
                let (ax3, ay3) = acc(x + 0.5 * dt * k2x, y + 0.5 * dt * k2y);
                let k3x = vx + 0.5 * dt * k2vx; let k3y = vy + 0.5 * dt * k2vy;
                let k3vx = ax3; let k3vy = ay3;
                let (ax4, ay4) = acc(x + dt * k3x, y + dt * k3y);
                let k4x = vx + dt * k3vx; let k4y = vy + dt * k3vy;
                let k4vx = ax4; let k4vy = ay4;
                x += dt * (k1x + 2.0 * k2x + 2.0 * k3x + k4x) / 6.0;
                y += dt * (k1y + 2.0 * k2y + 2.0 * k3y + k4y) / 6.0;
                vx += dt * (k1vx + 2.0 * k2vx + 2.0 * k3vx + k4vx) / 6.0;
                vy += dt * (k1vy + 2.0 * k2vy + 2.0 * k3vy + k4vy) / 6.0;
            }
            3 => {
                // Explicit Euler: intentionally unstable, shows visible energy drift.
                let (ax, ay) = acc(x, y);
                let nx = x + dt * vx;
                let ny = y + dt * vy;
                vx += dt * ax;
                vy += dt * ay;
                x = nx;
                y = ny;
            }
            _ => {
                // Velocity Verlet / leapfrog: half-kick, drift, force, half-kick.
                let (ax, ay) = acc(x, y);
                let vx_h = vx + 0.5 * dt * ax;
                let vy_h = vy + 0.5 * dt * ay;
                let nx = x + dt * vx_h;
                let ny = y + dt * vy_h;
                let (ax2, ay2) = acc(nx, ny);
                vx = vx_h + 0.5 * dt * ax2;
                vy = vy_h + 0.5 * dt * ay2;
                x = nx;
                y = ny;
            }
        }

        let r = (x * x + y * y).sqrt();
        r_min = r_min.min(r);
        r_max = r_max.max(r);
        let e = 0.5 * (vx * vx + vy * vy) + potential(mu_p, p.power, r);
        energy_rel_max = energy_rel_max.max((e - e0).abs() / e0.abs());

        // un-wrapped polar angle: accumulate the signed step in (-pi, pi]
        let raw = y.atan2(x);
        let mut dth = raw - prev_raw;
        if dth > PI {
            dth -= 2.0 * PI;
        } else if dth < -PI {
            dth += 2.0 * PI;
        }
        theta_unwrapped += dth;
        prev_raw = raw;

        let vr = (x * vx + y * vy) / r;
        if prev_vr < 0.0 && vr >= 0.0 {
            let frac = -prev_vr / (vr - prev_vr);
            let th_cross = theta_unwrapped - dth + frac * dth;
            peri_theta.push(th_cross);
        }
        prev_vr = vr;

        if i % stride == 0 {
            push(i, x, y, vx, vy, &mut xs, &mut ys, &mut ts, &mut es, &mut rs);
        }
        if !x.is_finite() || !y.is_finite() || !vx.is_finite() || !vy.is_finite() {
            return Err("数值发散：请检查参数".into());
        }
    }
    let mut precession = 0.0;
    if peri_theta.len() >= 2 {
        let mut sum = 0.0;
        for k in 1..peri_theta.len() {
            sum += peri_theta[k] - peri_theta[k - 1] - 2.0 * PI;
        }
        precession = sum / (peri_theta.len() - 1) as f64;
    }
    Ok(KeplerResult {
        x: xs,
        y: ys,
        t: ts,
        energy_rel: es,
        r: rs,
        precession_deg_per_orbit: precession.to_degrees(),
        precession_rad_per_orbit: precession,
        perihelion_theta: peri_theta.clone(),
        orbits: 4.0,
        steps_per_orbit: p.steps_per_orbit,
        dt_yr: dt,
        energy_rel_max,
        r_min,
        r_max,
        v_p,
        period_kepler: period,
        perihelion_count: peri_theta.len(),
    })
}

// ---------------------------------------------------------------------------
// Mercury 1PN perihelion advance (Binet equation in u = 1/r)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MercuryParams {
    pub a_au: f64,
    pub e: f64,
    pub gr_on: bool,
    pub gr_boost: f64,
    pub orbits: u32,
}

impl Default for MercuryParams {
    fn default() -> Self {
        Self {
            a_au: 0.387_098,
            e: 0.205_63,
            gr_on: true,
            gr_boost: 1.0,
            orbits: 12,
        }
    }
}

#[derive(Debug, Clone)]
pub struct MercuryResult {
    pub x: Vec<f64>,
    pub y: Vec<f64>,
    pub perihelion_theta: Vec<f64>,
    pub precession_arcsec_per_orbit: f64,
    pub precession_arcsec_per_century: f64,
    pub analytic_arcsec_per_century_gr1: f64,
    pub t_orbit_yr: f64,
    pub orbits_per_century: f64,
    pub orbit_count: usize,
    pub r_p_au: f64,
    pub r_a_au: f64,
    pub boost: f64,
    pub gr_on: bool,
}

fn validate_mercury(p: &MercuryParams) -> Result<(), String> {
    if ![p.a_au, p.e, p.gr_boost].iter().all(|v| v.is_finite()) {
        return Err("参数必须为有限数".into());
    }
    if !(0.2..=1.5).contains(&p.a_au) {
        return Err("半长轴超出范围 0.2-1.5 AU".into());
    }
    if !(0.0..=0.6).contains(&p.e) {
        return Err("偏心率超出范围 0-0.6".into());
    }
    if !(1.0..=1000000.0).contains(&p.gr_boost) {
        return Err("放大倍数超出范围 1-1000000".into());
    }
    if !(2..=60).contains(&p.orbits) {
        return Err("轨道数超出范围 2-60".into());
    }
    Ok(())
}

pub fn mercury_analytic_precession_arcsec_per_century(a_au: f64, e: f64) -> f64 {
    let r_p = (a_au * (1.0 - e)).max(1e-9);
    let mu = MU_SUN;
    // 6 pi mu / (a (1 - e^2) c^2) per orbit, with lengths in AU and c in AU/yr.
    let per_orbit = 6.0 * PI * mu / (a_au * (1.0 - e * e) * C_AU_YR * C_AU_YR);
    let t_orbit = 2.0 * PI * (a_au.powi(3) / mu).sqrt();
    let _ = r_p;
    per_orbit * (100.0 / t_orbit) * (180.0 / PI) * 3600.0
}

pub fn simulate_mercury(p: MercuryParams) -> Result<MercuryResult, String> {
    validate_mercury(&p)?;
    let mu = MU_SUN;
    let h = (mu * p.a_au * (1.0 - p.e * p.e)).sqrt();
    let u0 = 1.0 / (p.a_au * (1.0 - p.e));
    let k_gr = if p.gr_on { p.gr_boost } else { 0.0 };
    let base = mu / (h * h);
    let c2 = C_AU_YR * C_AU_YR;

    // Binet: u'' = -u + mu/h^2 + k * 3 mu u^2 / c^2
    let f = |u: f64| -> f64 { -u + base + k_gr * 3.0 * mu * u * u / c2 };

    let n_per_orbit = 32768usize;
    let dth = 2.0 * PI / n_per_orbit as f64;
    let total: usize = p.orbits as usize * n_per_orbit;
    let stride = (total / 2400).max(1);

    let mut u = u0;
    let mut du = 0.0_f64;
    let mut theta = 0.0_f64;
    let mut xs = Vec::with_capacity(2400);
    let mut ys = Vec::with_capacity(2400);
    xs.push(p.a_au * (1.0 - p.e));
    ys.push(0.0);

    let mut peri = vec![0.0_f64];
    for i in 1..=total {
        // RK4 on (u, u')
        let k1u = du;
        let k1d = f(u);
        let k2u = du + 0.5 * dth * k1d;
        let k2d = f(u + 0.5 * dth * k1u);
        let k3u = du + 0.5 * dth * k2d;
        let k3d = f(u + 0.5 * dth * k2u);
        let k4u = du + dth * k3d;
        let k4d = f(u + dth * k3u);
        let nu = u + dth * (k1u + 2.0 * k2u + 2.0 * k3u + k4u) / 6.0;
        let ndu = du + dth * (k1d + 2.0 * k2d + 2.0 * k3d + k4d) / 6.0;
        let ntheta = i as f64 * dth;
        // Perihelion: u' changes from + to - (u has a local maximum).
        if du > 0.0 && ndu <= 0.0 {
            let frac = du / (du - ndu);
            peri.push(theta + frac * dth);
        }
        u = nu;
        du = ndu;
        theta = ntheta;
        if i % stride == 0 {
            let r = 1.0 / u.max(1e-12);
            xs.push(r * theta.cos());
            ys.push(r * theta.sin());
        }
    }
    let mut shift_rad = 0.0_f64;
    if peri.len() >= 2 {
        let mut sum = 0.0;
        for k in 1..peri.len() {
            sum += peri[k] - peri[k - 1] - 2.0 * PI;
        }
        shift_rad = sum / (peri.len() - 1) as f64;
    }
    let t_orbit = 2.0 * PI * (p.a_au.powi(3) / mu).sqrt();
    let arcsec_per_orbit = shift_rad * (180.0 / PI) * 3600.0;
    let orbits_per_century = 100.0 / t_orbit;
    Ok(MercuryResult {
        x: xs,
        y: ys,
        perihelion_theta: peri,
        precession_arcsec_per_orbit: arcsec_per_orbit,
        precession_arcsec_per_century: arcsec_per_orbit * orbits_per_century,
        analytic_arcsec_per_century_gr1: mercury_analytic_precession_arcsec_per_century(p.a_au, p.e),
        t_orbit_yr: t_orbit,
        orbits_per_century,
        orbit_count: p.orbits as usize,
        r_p_au: p.a_au * (1.0 - p.e),
        r_a_au: p.a_au * (1.0 + p.e),
        boost: k_gr,
        gr_on: p.gr_on,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rel(a: f64, b: f64) -> f64 {
        (a - b).abs() / b.abs().max(1e-12)
    }

    #[test]
    fn kepler_verlet_conserves_energy_and_closes_orbit() {
        let p = KeplerParams {
            a_au: 1.0,
            e: 0.5,
            power: 2.0,
            steps_per_orbit: 1000,
            integrator: 0,
        };
        let r = simulate_kepler(p).unwrap();
        assert!(r.energy_rel_max < 2e-3, "drift {}", r.energy_rel_max);
        assert!(r.perihelion_count >= 3, "{}", r.perihelion_count);
        // Pure inverse-square: the orbit closes, numerical apsidal shift is small.
        assert!(r.precession_deg_per_orbit.abs() < 1.5, "{}", r.precession_deg_per_orbit);
        assert!((r.r_min - 0.5).abs() < 0.02, "rmin {}", r.r_min);
        assert!((r.r_max - 1.5).abs() < 0.05, "rmax {}", r.r_max);
    }

    #[test]
    fn verlet_energy_error_scales_as_step_squared() {
        let base = KeplerParams {
            a_au: 1.0,
            e: 0.6,
            power: 2.0,
            steps_per_orbit: 300,
            ..KeplerParams::default()
        };
        let e1 = simulate_kepler(base).unwrap().energy_rel_max;
        let e2 = simulate_kepler(KeplerParams { steps_per_orbit: 600, ..base }).unwrap().energy_rel_max;
        let ratio = e1 / e2;
        assert!(ratio > 2.8 && ratio < 5.2, "ratio {ratio} e1={e1} e2={e2}");
    }

    #[test]
    fn non_inverse_square_force_precesses_with_expected_sign() {
        let slow = simulate_kepler(KeplerParams {
            a_au: 1.0,
            e: 0.1,
            power: 2.5,
            steps_per_orbit: 1200,
            ..KeplerParams::default()
        })
        .unwrap();
        let fast = simulate_kepler(KeplerParams {
            a_au: 1.0,
            e: 0.1,
            power: 1.5,
            steps_per_orbit: 1200,
            ..KeplerParams::default()
        })
        .unwrap();
        assert!(slow.precession_deg_per_orbit > 5.0, "p=2.5 precession {}", slow.precession_deg_per_orbit);
        assert!(fast.precession_deg_per_orbit < -5.0, "p=1.5 precession {}", fast.precession_deg_per_orbit);
    }

    #[test]
    fn mercury_matches_43_arcsec_per_century() {
        let r = simulate_mercury(MercuryParams::default()).unwrap();
        let expect = 42.98;
        assert!((r.precession_arcsec_per_century - expect).abs() / expect < 0.03,
            "got {} expected {}", r.precession_arcsec_per_century, expect);
        assert!((r.analytic_arcsec_per_century_gr1 - expect).abs() / expect < 0.02);
        let newton = simulate_mercury(MercuryParams { gr_on: false, ..MercuryParams::default() }).unwrap();
        assert!(newton.precession_arcsec_per_century.abs() < 0.05,
            "Newtonian precession {}", newton.precession_arcsec_per_century);
    }

    #[test]
    fn mercury_boost_scales_precession() {
        let r1 = simulate_mercury(MercuryParams { orbits: 6, ..MercuryParams::default() }).unwrap();
        let r2 = simulate_mercury(MercuryParams { orbits: 6, gr_boost: 100.0, ..MercuryParams::default() }).unwrap();
        assert!(rel(r2.precession_arcsec_per_orbit, r1.precession_arcsec_per_orbit * 100.0) < 0.03,
            "boost scaling {} vs {}", r2.precession_arcsec_per_orbit, r1.precession_arcsec_per_orbit);
    }

    #[test]
    fn rejects_bad() {
        let mut p = KeplerParams::default();
        p.power = 0.5;
        assert!(simulate_kepler(p).is_err());
        let mut m = MercuryParams::default();
        m.orbits = 1;
        assert!(simulate_mercury(m).is_err());
    }
}
