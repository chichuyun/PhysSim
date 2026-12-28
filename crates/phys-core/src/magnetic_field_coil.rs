//! Chapter 5 (M3.2): Biot-Savart fields of a current loop and a finite solenoid.

use crate::SimError;

const MU0: f64 = 1.256_637_062_12e-6;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CoilParams {
    pub current_a: f64,
    pub loop_radius_mm: f64,
    pub solenoid_length_mm: f64,
    pub turns: f64,
    pub axis_samples: f64,
    pub grid_n: f64,
}
impl Default for CoilParams {
    fn default() -> Self {
        Self { current_a: 10.0, loop_radius_mm: 30.0, solenoid_length_mm: 100.0, turns: 20.0, axis_samples: 201.0, grid_n: 41.0 }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct CoilResult {
    pub current_a: f64,
    pub loop_radius_mm: f64,
    pub solenoid_length_mm: f64,
    pub turns: usize,
    pub axis_samples: usize,
    pub grid_n: usize,
    pub loop_center_bz_t: f64,
    pub loop_center_analytic_t: f64,
    pub loop_center_quadrature_rel_error: f64,
    pub loop_axis_z_mm: Vec<f64>,
    pub loop_axis_bz_t: Vec<f64>,
    pub loop_axis_analytic_t: Vec<f64>,
    pub solenoid_center_bz_t: f64,
    pub solenoid_ideal_bz_t: f64,
    pub solenoid_axis_z_mm: Vec<f64>,
    pub solenoid_axis_bz_t: Vec<f64>,
    pub grid_x_mm: Vec<f64>,
    pub grid_z_mm: Vec<f64>,
    pub loop_bmag_t: Vec<f32>,
    pub solenoid_bmag_t: Vec<f32>,
    pub solenoid_bz_t: Vec<f32>,
}
impl CoilParams {
    pub fn validate(&self) -> Result<(), SimError> {
        for (name, v, lo, hi) in [
            ("current_a", self.current_a, 1.0, 100.0),
            ("loop_radius_mm", self.loop_radius_mm, 5.0, 100.0),
            ("solenoid_length_mm", self.solenoid_length_mm, 20.0, 300.0),
            ("turns", self.turns, 5.0, 100.0),
            ("axis_samples", self.axis_samples, 101.0, 501.0),
            ("grid_n", self.grid_n, 21.0, 61.0),
        ] {
            if !v.is_finite() || v < lo || v > hi || ((name == "turns" || name == "axis_samples" || name == "grid_n") && (v - v.round()).abs() > 1e-9) {
                return Err(SimError::InvalidParam(match name {
                    "current_a" => "current_a must be in [1, 100] A",
                    "loop_radius_mm" => "loop_radius_mm must be in [5, 100] mm",
                    "solenoid_length_mm" => "solenoid_length_mm must be in [20, 300] mm",
                    "turns" => "turns must be an integer in [5, 100]",
                    "axis_samples" => "axis_samples must be an integer in [101, 501]",
                    _ => "grid_n must be an integer in [21, 61]",
                }));
            }
        }
        Ok(())
    }
}

fn loop_field(rho: f64, z: f64, radius: f64, current: f64, nphi: usize) -> (f64, f64, f64) {
    let mut bx = 0.0_f64;
    let mut bz = 0.0_f64;
    let mut br = 0.0_f64;
    let dz = z;
    for k in 0..nphi {
        let phi = std::f64::consts::TAU * (k as f64 + 0.5) / nphi as f64;
        let c = phi.cos();
        let s = phi.sin();
        let d2 = rho * rho + radius * radius - 2.0 * rho * radius * c + dz * dz;
        let inv3 = 1.0 / d2.powf(1.5).max(1e-30);
        // The observation point is (rho, 0, z). Bx and By are assembled in
        // Cartesian for the general (x=rho,y=0) point. By symmetry By=0 after
        // summation, so Bmag^2 <|Bx|^2+|Bz|^2.
        bx += radius * c * dz * inv3;
        br += radius * s * dz * inv3;
        bz += radius * (radius - rho * c) * inv3;
    }
    let dphi = std::f64::consts::TAU / nphi as f64;
    let fac = MU0 * current / (4.0 * std::f64::consts::PI) * dphi;
    (bx * fac, br * fac, bz * fac)
}

fn loop_axis_bz(z: f64, radius: f64, current: f64) -> f64 {
    MU0 * current * radius * radius / (2.0 * (radius * radius + z * z).powf(1.5))
}

pub fn simulate_coil(params: CoilParams) -> Result<CoilResult, SimError> {
    params.validate()?;
    let i0 = params.current_a;
    let r = params.loop_radius_mm * 1e-3;
    let len = params.solenoid_length_mm * 1e-3;
    let turns = params.turns.round() as usize;
    let n_axis = params.axis_samples.round() as usize;
    let n = params.grid_n.round() as usize;
    let center = loop_field(0.0, 0.0, r, i0, 64);
    let center_an = loop_axis_bz(0.0, r, i0);
    let axis_half = if len * 0.5 + 2.0 * r > 2.5 * r { len * 0.5 + 2.0 * r } else { 2.5 * r };
    let mut loop_axis_z_mm = Vec::with_capacity(n_axis);
    let mut loop_axis_bz_t = Vec::with_capacity(n_axis);
    let mut loop_axis_analytic_t = Vec::with_capacity(n_axis);
    for j in 0..n_axis {
        let z = -2.5 * r + 5.0 * r * j as f64 / (n_axis - 1) as f64;
        loop_axis_z_mm.push(z * 1e3);
        loop_axis_bz_t.push(loop_field(0.0, z, r, i0, 32).2);
        loop_axis_analytic_t.push(loop_axis_bz(z, r, i0));
    }
    let mut solenoid_axis_z_mm = Vec::with_capacity(n_axis);
    let mut solenoid_axis_bz_t = Vec::with_capacity(n_axis);
    for j in 0..n_axis {
        let z = -axis_half + 2.0 * axis_half * j as f64 / (n_axis - 1) as f64;
        solenoid_axis_z_mm.push(z * 1e3);
        let mut bz = 0.0;
        for k in 0..turns {
            let zk = -len / 2.0 + (k as f64 + 0.5) * len / turns as f64;
            bz += loop_axis_bz(z - zk, r, i0);
        }
        solenoid_axis_bz_t.push(bz);
    }
    let xmax = 2.5 * r;
    let mut grid_x_mm = Vec::with_capacity(n);
    let mut grid_z_mm = Vec::with_capacity(n);
    for i in 0..n { grid_x_mm.push((-xmax + 2.0 * xmax * i as f64 / (n - 1) as f64) * 1e3); }
    for j in 0..n { grid_z_mm.push((-axis_half + 2.0 * axis_half * j as f64 / (n - 1) as f64) * 1e3); }
    let mut loop_bmag_t = Vec::with_capacity(n * n);
    let mut solenoid_bmag_t = Vec::with_capacity(n * n);
    let mut solenoid_bz_t = Vec::with_capacity(n * n);
    for j in 0..n {
        let z = grid_z_mm[j] * 1e-3;
        for i in 0..n {
            let rho = grid_x_mm[i].abs() * 1e-3;
            let (bx, _by, bz) = loop_field(rho, z, r, i0, 48);
            loop_bmag_t.push((bx * bx + bz * bz).sqrt() as f32);
            let mut sx = 0.0;
            let mut sz = 0.0;
            for k in 0..turns {
                let zk = -len / 2.0 + (k as f64 + 0.5) * len / turns as f64;
                let (xb, _yb, zb) = loop_field(rho, z - zk, r, i0, 16);
                sx += xb; sz += zb;
            }
            solenoid_bmag_t.push((sx * sx + sz * sz).sqrt() as f32);
            solenoid_bz_t.push(sz as f32);
        }
    }
    let sol_center = solenoid_axis_bz_t[n_axis / 2];
    let sol_ideal = MU0 * turns as f64 * i0 / len;
    Ok(CoilResult {
        current_a: i0, loop_radius_mm: params.loop_radius_mm, solenoid_length_mm: params.solenoid_length_mm,
        turns, axis_samples: n_axis, grid_n: n,
        loop_center_bz_t: center.2, loop_center_analytic_t: center_an,
        loop_center_quadrature_rel_error: (center.2 - center_an).abs() / center_an.abs(),
        loop_axis_z_mm, loop_axis_bz_t, loop_axis_analytic_t,
        solenoid_center_bz_t: sol_center, solenoid_ideal_bz_t: sol_ideal,
        solenoid_axis_z_mm, solenoid_axis_bz_t,
        grid_x_mm, grid_z_mm, loop_bmag_t, solenoid_bmag_t, solenoid_bz_t,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn loop_center_and_axis_match_coulomb_dipole_limit_and_symmetry() {
        let r = simulate_coil(CoilParams::default()).unwrap();
        assert!(r.loop_center_quadrature_rel_error < 1e-8, "quadrature rel {}", r.loop_center_quadrature_rel_error);
        assert!((r.loop_center_bz_t - 2.094395e-4).abs() < 1e-8, "center {}", r.loop_center_bz_t);
        let n = r.axis_samples;
        for i in 0..n {
            assert!((r.loop_axis_bz_t[i] - r.loop_axis_bz_t[n - 1 - i]).abs() < 1e-12);
            assert!(r.loop_axis_bz_t[i] > 0.0);
            assert!((r.loop_axis_bz_t[i] / r.loop_axis_analytic_t[i] - 1.0).abs() < 0.04);
        }
        let zfar = 0.5_f64;
        let m = std::f64::consts::PI * r.loop_radius_mm.powi(2) * 1e-6 * r.current_a;
        let expected = MU0 * m / (2.0 * std::f64::consts::PI * zfar.powi(3));
        let got = loop_axis_bz(zfar, r.loop_radius_mm * 1e-3, r.current_a);
        assert!((got / expected - 1.0).abs() < 0.02, "far got {got} expected {expected}");
    }
    #[test]
    fn finite_solenoid_center_is_close_to_long_solenoid_limit_and_scales_with_turns() {
        let p = CoilParams::default();
        let r = simulate_coil(p).unwrap();
        assert!(r.solenoid_center_bz_t > 0.0);
        assert!(r.solenoid_center_bz_t < r.solenoid_ideal_bz_t);
        assert!(r.solenoid_center_bz_t / r.solenoid_ideal_bz_t > 0.6);
        let b = simulate_coil(CoilParams { turns: 40.0, ..p }).unwrap();
        assert!((b.solenoid_center_bz_t / r.solenoid_center_bz_t - 2.0).abs() < 2e-3);
        let l = simulate_coil(CoilParams { solenoid_length_mm: 200.0, ..p }).unwrap();
        assert!((l.solenoid_center_bz_t / l.solenoid_ideal_bz_t) > (r.solenoid_center_bz_t / r.solenoid_ideal_bz_t));
        assert!(r.solenoid_bmag_t.iter().all(|v| v.is_finite() && *v >= 0.0));
    }
    #[test]
    fn grid_fields_are_finite_and_deterministic() {
        let p = CoilParams { grid_n: 21.0, ..CoilParams::default() };
        let a = simulate_coil(p).unwrap();
        let b = simulate_coil(p).unwrap();
        assert_eq!(a.loop_bmag_t, b.loop_bmag_t);
        assert_eq!(a.solenoid_bmag_t, b.solenoid_bmag_t);
        assert_eq!(a.loop_bmag_t.len(), 21 * 21);
        assert_eq!(a.solenoid_bz_t.len(), 21 * 21);
        assert!(a.solenoid_bmag_t.iter().all(|v| v.is_finite() && *v >= 0.0));
    }
    #[test]
    fn rejects_invalid_parameters() {
        let mut p = CoilParams::default(); p.current_a = 0.0;
        assert!(simulate_coil(p).is_err());
        let mut p = CoilParams::default(); p.turns = 10.5;
        assert!(simulate_coil(p).is_err());
        let mut p = CoilParams::default(); p.grid_n = 100.0;
        assert!(simulate_coil(p).is_err());
    }
}
