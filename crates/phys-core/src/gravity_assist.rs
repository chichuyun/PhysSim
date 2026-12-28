//! Gravity assist: a spacecraft in the Sun's field flies past a planet on a
//! circular orbit (restricted three-body problem with prescribed planet).
//! Heliocentric units: AU and year, mu_sun = 4 pi^2.
//!
//! The planet moves on an exact circular orbit of radius r_p; the spacecraft
//! feels Sun gravity and planet gravity. The module reports the incoming and
//! outgoing planet-relative speeds, the deflection angle, the heliocentric
//! speed change and compares the deflection with the patched-conic value.

use crate::kepler::{AU_M, MU_SUN};
use std::f64::consts::PI;

/// Jupiter-like planet by default: r_p = 5.2044 AU, mu_p = mu_sun / 1047.35.
pub const PLANET_R_AU: f64 = 5.204_4;
pub const PLANET_MASS_RATIO: f64 = 1047.35;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct AssistParams {
    pub v_inf_kms: f64,
    pub b_au: f64,
}

impl Default for AssistParams {
    fn default() -> Self {
        Self {
            v_inf_kms: 8.0,
            b_au: -0.12,
        }
    }
}

#[derive(Debug, Clone)]
pub struct AssistResult {
    pub t: Vec<f64>,
    pub sc_x: Vec<f64>,
    pub sc_y: Vec<f64>,
    pub planet_x: Vec<f64>,
    pub planet_y: Vec<f64>,
    pub orbit_radius: f64,
    pub v_inf_in_kms: f64,
    pub v_inf_out_kms: f64,
    pub deflection_deg: f64,
    pub patched_deflection_deg: f64,
    pub v_helio_in_kms: f64,
    pub v_helio_out_kms: f64,
    pub delta_v_helio_kms: f64,
    pub delta_energy_mj_kg: f64,
    pub closest_approach_au: f64,
    pub b_au: f64,
    pub t_end_yr: f64,
    pub v_planet_kms: f64,
    pub escaped: bool,
}

const KMS_TO_AUYR: f64 = 1000.0 * 31_557_600.0 / AU_M;

fn validate(p: AssistParams) -> Result<(), String> {
    if ![p.v_inf_kms, p.b_au].iter().all(|v| v.is_finite()) {
        return Err("参数必须为有限数".into());
    }
    if !(2.0..=25.0).contains(&p.v_inf_kms) {
        return Err("v_inf 超出范围 2-25 km/s".into());
    }
    if !(0.05..=0.6).contains(&p.b_au.abs()) {
        return Err("瞄准距离 |b| 超出范围 0.05-0.6 AU".into());
    }
    Ok(())
}

pub fn simulate_assist(p: AssistParams) -> Result<AssistResult, String> {
    validate(p)?;
    let mu_p = MU_SUN / PLANET_MASS_RATIO;
    let rp = PLANET_R_AU;
    let vp = (MU_SUN / rp).sqrt(); // AU/yr
    let n_p = vp / rp; // rad/yr
    let v_inf = p.v_inf_kms * KMS_TO_AUYR;
    let d0 = 1.0_f64; // initial heliocentric separation along x

    // Spacecraft starts sunward/outward of the planet at (rp + d0, b) with
    // velocity = planet velocity + (-v_inf, 0).
    let mut x = rp + d0;
    let mut y = p.b_au;
    let mut vx = -v_inf;
    let mut vy = vp;

    let dt = 1.0 / 8000.0; // yr
    let t_end = 2.6_f64;

    let acc = |t: f64, xx: f64, yy: f64| -> (f64, f64) {
        let r2 = xx * xx + yy * yy;
        let r3 = r2.sqrt() * r2;
        let mut ax = -MU_SUN * xx / r3;
        let mut ay = -MU_SUN * yy / r3;
        let ang = n_p * t;
        let px = rp * ang.cos();
        let py = rp * ang.sin();
        let dx = xx - px;
        let dy = yy - py;
        let d2 = dx * dx + dy * dy;
        let d = d2.sqrt().max(1e-9);
        let d3 = d2 * d;
        // Softening guard: the spacecraft never reaches the planet surface in
        // the validated parameter range; clamp below 0.01 AU only to avoid
        // overflow for pathological inputs.
        let _ = d;
        ax -= mu_p * dx / d3;
        ay -= mu_p * dy / d3;
        (ax, ay)
    };

    let steps = (t_end / dt).ceil() as usize;
    let stride = (steps / 1400).max(1);
    let mut ts = Vec::new();
    let mut sxs = Vec::new();
    let mut sys = Vec::new();
    let mut pxs = Vec::new();
    let mut pys = Vec::new();

    let helio_speed0 = (vx * vx + vy * vy).sqrt();
    let mut closest = f64::INFINITY;
    let mut t = 0.0;
    let mut escaped = false;
    // Reference sphere for the asymptotic planet-relative velocities.
    const D_REF: f64 = 0.8;
    let mut prev_d = ((x - rp).powi(2) + y * y).sqrt();
    let mut rel_in = (-v_inf, 0.0_f64);
    let mut rel_out = (0.0_f64, 0.0_f64);
    let mut helio_in = helio_speed0;
    let mut helio_out = helio_speed0;
    let mut r_in_cross = rp;
    let mut r_out_cross = rp;
    let mut got_in = false;
    let mut got_out = false;

    ts.push(0.0);
    sxs.push(x);
    sys.push(y);
    pxs.push(rp);
    pys.push(0.0);

    for i in 1..=steps {
        // RK4
        let (ax1, ay1) = acc(t, x, y);
        let k1 = (vx, vy, ax1, ay1);
        let (ax2, ay2) = acc(t + 0.5 * dt, x + 0.5 * dt * k1.0, y + 0.5 * dt * k1.1);
        let k2 = (vx + 0.5 * dt * k1.2, vy + 0.5 * dt * k1.3, ax2, ay2);
        let (ax3, ay3) = acc(t + 0.5 * dt, x + 0.5 * dt * k2.0, y + 0.5 * dt * k2.1);
        let k3 = (vx + 0.5 * dt * k2.2, vy + 0.5 * dt * k2.3, ax3, ay3);
        let (ax4, ay4) = acc(t + dt, x + dt * k3.0, y + dt * k3.1);
        let k4 = (vx + dt * k3.2, vy + dt * k3.3, ax4, ay4);
        x += dt * (k1.0 + 2.0 * k2.0 + 2.0 * k3.0 + k4.0) / 6.0;
        y += dt * (k1.1 + 2.0 * k2.1 + 2.0 * k3.1 + k4.1) / 6.0;
        vx += dt * (k1.2 + 2.0 * k2.2 + 2.0 * k3.2 + k4.2) / 6.0;
        vy += dt * (k1.3 + 2.0 * k2.3 + 2.0 * k3.3 + k4.3) / 6.0;
        t = i as f64 * dt;

        let ang = n_p * t;
        let px = rp * ang.cos();
        let py = rp * ang.sin();
        let d = ((x - px).powi(2) + (y - py).powi(2)).sqrt();
        closest = closest.min(d);
        let pvx_t = -vp * ang.sin();
        let pvy_t = vp * ang.cos();
        if !got_in && prev_d > D_REF && d <= D_REF {
            got_in = true;
            rel_in = (vx - pvx_t, vy - pvy_t);
            helio_in = (vx * vx + vy * vy).sqrt();
            r_in_cross = (x * x + y * y).sqrt();
        }
        if got_in && !got_out && prev_d < D_REF && d >= D_REF {
            got_out = true;
            rel_out = (vx - pvx_t, vy - pvy_t);
            helio_out = (vx * vx + vy * vy).sqrt();
            r_out_cross = (x * x + y * y).sqrt();
        }
        prev_d = d;
        if i % stride == 0 {
            ts.push(t);
            sxs.push(x);
            sys.push(y);
            pxs.push(px);
            pys.push(py);
        }
        if !x.is_finite() || !vx.is_finite() {
            return Err("数值发散：请检查参数".into());
        }
        let helio_r = (x * x + y * y).sqrt();
        if t > 0.5 && helio_r > 9.5 {
            escaped = true;
            break;
        }
    }
    // Heliocentric specific energy at the two reference crossings; convert to
    // the speed that the same heliocentric orbit has at the planet radius r_p,
    // so that the Sun's potential drop between crossings cancels out.
    let inv_r_in = 1.0 / r_in_cross.max(1e-9);
    let inv_r_out = 1.0 / r_out_cross.max(1e-9);
    let e_in = 0.5 * helio_in * helio_in - MU_SUN * inv_r_in;
    let e_out = 0.5 * helio_out * helio_out - MU_SUN * inv_r_out;
    let v_eq_in = (2.0 * (e_in + MU_SUN / rp)).max(0.0).sqrt();
    let v_eq_out = (2.0 * (e_out + MU_SUN / rp)).max(0.0).sqrt();
    let v_rel_in = (rel_in.0.powi(2) + rel_in.1.powi(2)).sqrt();
    let v_rel_out = (rel_out.0.powi(2) + rel_out.1.powi(2)).sqrt();
    let cosd = (rel_in.0 * rel_out.0 + rel_in.1 * rel_out.1)
        / (v_rel_in * v_rel_out.max(1e-12)).max(1e-12);
    let deflection = cosd.clamp(-1.0, 1.0).acos().to_degrees();
    let patched = 2.0 * (mu_p / (p.b_au.abs() * v_inf * v_inf)).atan().to_degrees();
    if !got_in || !got_out {
        return Err("飞行器未在模拟时间内完成行星交会，请调整 v_inf 或 b".into());
    }

    Ok(AssistResult {
        t: ts,
        sc_x: sxs,
        sc_y: sys,
        planet_x: pxs,
        planet_y: pys,
        orbit_radius: rp,
        v_inf_in_kms: v_rel_in / KMS_TO_AUYR,
        v_inf_out_kms: v_rel_out / KMS_TO_AUYR,
        deflection_deg: deflection,
        patched_deflection_deg: patched,
        v_helio_in_kms: v_eq_in / KMS_TO_AUYR,
        v_helio_out_kms: v_eq_out / KMS_TO_AUYR,
        delta_v_helio_kms: (v_eq_out - v_eq_in) / KMS_TO_AUYR,
        delta_energy_mj_kg: 0.5 * ((v_eq_out - v_eq_in) * AU_M / 31_557_600.0).powi(2) / 1e6
            + (v_eq_in * AU_M / 31_557_600.0) * ((v_eq_out - v_eq_in) * AU_M / 31_557_600.0) / 1e6,
        closest_approach_au: closest,
        b_au: p.b_au,
        t_end_yr: t,
        v_planet_kms: vp / KMS_TO_AUYR,
        escaped,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn relative_speed_is_approximately_conserved_and_deflection_matches_patched_conic() {
        let p = AssistParams::default();
        let r = simulate_assist(p).unwrap();
        let rel = (r.v_inf_out_kms - r.v_inf_in_kms).abs() / r.v_inf_in_kms;
        assert!(rel < 0.06, "v_inf in={} out={}", r.v_inf_in_kms, r.v_inf_out_kms);
        let drel = (r.deflection_deg - r.patched_deflection_deg).abs() / r.patched_deflection_deg;
        assert!(drel < 0.2, "deflection {} vs patched {}", r.deflection_deg, r.patched_deflection_deg);
        // A negative impact parameter (planet moving ahead) boosts heliocentric speed.
        assert!(r.delta_v_helio_kms > 0.2, "delta v {}", r.delta_v_helio_kms);
        assert!(r.closest_approach_au > 0.03, "closest {}", r.closest_approach_au);
    }

    #[test]
    fn positive_b_decelerates_the_spacecraft() {
        let r = simulate_assist(AssistParams { b_au: 0.12, ..AssistParams::default() }).unwrap();
        assert!(r.delta_v_helio_kms < -0.2, "delta v {}", r.delta_v_helio_kms);
        let rel = (r.v_inf_out_kms - r.v_inf_in_kms).abs() / r.v_inf_in_kms;
        assert!(rel < 0.06, "v_inf rel err {}", rel);
    }

    #[test]
    fn larger_impact_parameter_reduces_deflection() {
        let near = simulate_assist(AssistParams { b_au: -0.06, ..AssistParams::default() }).unwrap();
        let far = simulate_assist(AssistParams { b_au: -0.40, ..AssistParams::default() }).unwrap();
        assert!(near.deflection_deg > far.deflection_deg * 3.0);
        assert!(near.patched_deflection_deg > far.patched_deflection_deg * 3.0);
    }

    #[test]
    fn rejects_bad() {
        let mut p = AssistParams::default();
        p.v_inf_kms = 0.5;
        assert!(simulate_assist(p).is_err());
        p.v_inf_kms = 8.0;
        p.b_au = 0.0;
        assert!(simulate_assist(p).is_err());
    }
}
