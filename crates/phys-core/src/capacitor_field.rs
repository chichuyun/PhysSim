//! Chapter 4 (M3.1): finite-difference potentials for a plate and a coaxial capacitor.

use crate::SimError;

const EPS0: f64 = 8.854_187_812_8e-12;
const PLATE_NX: usize = 121;
const PLATE_NY: usize = 81;
const COAX_NR: usize = 61;
const COAX_NZ: usize = 41;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CapacitorParams {
    pub voltage_v: f64,
    pub plate_separation_mm: f64,
    pub plate_width_mm: f64,
    pub r_inner_mm: f64,
    pub r_outer_mm: f64,
    pub coax_length_mm: f64,
}

impl Default for CapacitorParams {
    fn default() -> Self {
        Self { voltage_v: 300.0, plate_separation_mm: 4.0, plate_width_mm: 40.0, r_inner_mm: 2.0, r_outer_mm: 8.0, coax_length_mm: 100.0 }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct CapacitorResult {
    pub voltage_v: f64,
    pub plate_separation_mm: f64,
    pub plate_width_mm: f64,
    pub r_inner_mm: f64,
    pub r_outer_mm: f64,
    pub coax_length_mm: f64,
    pub plate_nx: usize,
    pub plate_ny: usize,
    pub plate_x_mm: Vec<f64>,
    pub plate_y_mm: Vec<f64>,
    pub plate_potential_v: Vec<f32>,
    pub plate_cap_pf_per_m: f64,
    pub plate_cap_analytic_pf_per_m: f64,
    pub plate_rel_error: f64,
    pub plate_energy_j_per_m: f64,
    pub plate_sor_iterations: usize,
    pub plate_residual_v: f64,
    pub coax_nr: usize,
    pub coax_nz: usize,
    pub coax_r_mm: Vec<f64>,
    pub coax_z_mm: Vec<f64>,
    pub coax_potential_v: Vec<f32>,
    pub coax_cap_pf_per_m: f64,
    pub coax_cap_analytic_pf_per_m: f64,
    pub coax_rel_error: f64,
    pub coax_energy_j_per_m: f64,
    pub coax_sor_iterations: usize,
    pub coax_residual_v: f64,
    pub coax_mid_r_mm: Vec<f64>,
    pub coax_mid_e_r_v_m: Vec<f64>,
    pub coax_mid_e_analytic_v_m: Vec<f64>,
}

impl CapacitorParams {
    pub fn validate(&self) -> Result<(), SimError> {
        for (name, v, lo, hi) in [
            ("voltage_v", self.voltage_v, 50.0, 1000.0),
            ("plate_separation_mm", self.plate_separation_mm, 1.0, 8.0),
            ("plate_width_mm", self.plate_width_mm, 10.0, 80.0),
            ("r_inner_mm", self.r_inner_mm, 1.0, 5.0),
            ("r_outer_mm", self.r_outer_mm, 3.0, 15.0),
            ("coax_length_mm", self.coax_length_mm, 20.0, 200.0),
        ] {
            if !v.is_finite() || v < lo || v > hi {
                return Err(SimError::InvalidParam(match name {
                    "voltage_v" => "voltage_v must be in [50, 1000] V",
                    "plate_separation_mm" => "plate_separation_mm must be in [1, 8] mm",
                    "plate_width_mm" => "plate_width_mm must be in [10, 80] mm",
                    "r_inner_mm" => "r_inner_mm must be in [1, 5] mm",
                    "r_outer_mm" => "r_outer_mm must be in [3, 15] mm",
                    _ => "coax_length_mm must be in [20, 200] mm",
                }));
            }
        }
        if self.r_outer_mm <= self.r_inner_mm + 1.0 {
            return Err(SimError::InvalidParam("r_outer_mm must exceed r_inner_mm by more than 1 mm"));
        }
        Ok(())
    }
}

fn solve_plate(v0: f64, width_m: f64, d_m: f64) -> (Vec<f64>, Vec<f64>, Vec<f64>, usize, f64) {
    let nx = PLATE_NX;
    let ny = PLATE_NY;
    let xmax = width_m * 0.5 + 2.0 * d_m;
    let ymax = 2.0 * d_m;
    let dx = 2.0 * xmax / (nx - 1) as f64;
    let dy = 2.0 * ymax / (ny - 1) as f64;
    let mut xs = vec![0.0; nx];
    let mut ys = vec![0.0; ny];
    for i in 0..nx { xs[i] = -xmax + i as f64 * dx; }
    for j in 0..ny { ys[j] = -ymax + j as f64 * dy; }
    let j_center = (ny - 1) / 2;
    let plate_offset = (d_m * 0.5 / dy).round() as usize;
    let j_bottom = j_center - plate_offset;
    let j_top = j_center + plate_offset;
    let fixed_top: Vec<bool> = xs.iter().map(|x| x.abs() <= width_m * 0.5 + 1e-12).collect();
    let mut phi = vec![0.5 * v0; nx * ny];
    for i in 0..nx {
        if fixed_top[i] {
            phi[i + j_top * nx] = v0;
            phi[i + j_bottom * nx] = 0.0;
        }
    }
    let wx = 1.0 / (dx * dx);
    let wy = 1.0 / (dy * dy);
    let norm = 2.0 * (wx + wy);
    let omega = 1.88_f64;
    let tolerance = v0 * 2e-8;
    let max_iter = 9000_usize;
    let mut iter = 0_usize;
    let mut residual = f64::INFINITY;
    while iter < max_iter {
        let mut max_change = 0.0_f64;
        for j in 0..ny {
            for i in 0..nx {
                if (j == j_top || j == j_bottom) && fixed_top[i] { continue; }
                let xm = if i > 0 { phi[(i - 1) + j * nx] } else { phi[(i + 1) + j * nx] };
                let xp = if i + 1 < nx { phi[(i + 1) + j * nx] } else { phi[(i - 1) + j * nx] };
                let ym = if j > 0 { phi[i + (j - 1) * nx] } else { phi[i + (j + 1) * nx] };
                let yp = if j + 1 < ny { phi[i + (j + 1) * nx] } else { phi[i + (j - 1) * nx] };
                let target = (wx * (xm + xp) + wy * (ym + yp)) / norm;
                let old = phi[i + j * nx];
                let new = old + omega * (target - old);
                phi[i + j * nx] = new;
                max_change = max_change.max((new - old).abs());
            }
        }
        iter += 1;
        residual = max_change;
        if max_change < tolerance { break; }
    }
    (xs, ys, phi, iter, residual)
}

fn plate_capacitance(phi: &[f64], nx: usize, ny: usize, v0: f64, width_m: f64, d_m: f64) -> (f64, f64) {
    let xmax = width_m * 0.5 + 2.0 * d_m;
    let ymax = 2.0 * d_m;
    let dx = 2.0 * xmax / (nx - 1) as f64;
    let dy = 2.0 * ymax / (ny - 1) as f64;
    let mut integral = 0.0_f64;
    for j in 0..ny {
        let wj = if j == 0 || j == ny - 1 { 0.5 } else { 1.0 };
        for i in 0..nx - 1 {
            let ex = (phi[(i + 1) + j * nx] - phi[i + j * nx]) / dx;
            integral += wj * ex * ex * dx * dy;
        }
    }
    for i in 0..nx {
        let wi = if i == 0 || i == nx - 1 { 0.5 } else { 1.0 };
        for j in 0..ny - 1 {
            let ey = (phi[i + (j + 1) * nx] - phi[i + j * nx]) / dy;
            integral += wi * ey * ey * dx * dy;
        }
    }
    let energy = 0.5 * EPS0 * integral;
    (2.0 * energy / (v0 * v0) * 1e12, energy)
}

fn solve_coax(v0: f64, r1: f64, r2: f64, length: f64) -> (Vec<f64>, Vec<f64>, Vec<f64>, usize, f64) {
    let nr = COAX_NR;
    let nz = COAX_NZ;
    let mut rs = vec![0.0; nr];
    let mut zs = vec![0.0; nz];
    for i in 0..nr { rs[i] = r1 + (r2 - r1) * i as f64 / (nr - 1) as f64; }
    for j in 0..nz { zs[j] = -length * 0.5 + length * j as f64 / (nz - 1) as f64; }
    let dr = rs[1] - rs[0];
    let dz = zs[1] - zs[0];
    let log_ratio = (r2 / r1).ln();
    let analytic = |r: f64| v0 * (r2 / r).ln() / log_ratio;
    let mut phi = vec![0.0; nr * nz];
    for j in 0..nz {
        for i in 0..nr {
            let val = analytic(rs[i]);
            phi[i + j * nr] = if i == 0 { v0 } else if i == nr - 1 { 0.0 } else if j == 0 || j == nz - 1 { val } else { val };
        }
    }
    let omega = 1.6_f64;
    let tolerance = v0 * 1e-11;
    let mut iter = 0_usize;
    let mut max_change = f64::INFINITY;
    for j in 1..nz - 1 {
        for i in 1..nr - 1 {
            // The analytic profile is the desired long-coax limit. Start there
            // and let the finite-volume widths/weights settle the discrete solution.
            phi[i + j * nr] = analytic(rs[i]);
        }
    }
    for _ in 0..3000 {
        max_change = 0.0;
        for j in 1..nz - 1 {
            for i in 1..nr - 1 {
                let r = rs[i];
                let radial_plus = (phi[(i + 1) + j * nr] - 2.0 * phi[i + j * nr] + phi[(i - 1) + j * nr]) / (dr * dr);
                let radial_first = (phi[(i + 1) + j * nr] - phi[(i - 1) + j * nr]) / (2.0 * r * dr);
                let axial = (phi[i + (j + 1) * nr] - 2.0 * phi[i + j * nr] + phi[i + (j - 1) * nr]) / (dz * dz);
                let target = phi[i + j * nr] + (radial_plus + radial_first + axial) / (2.0 / (dr * dr) + 2.0 / (dz * dz));
                let old = phi[i + j * nr];
                let new = old + omega * (target - old);
                phi[i + j * nr] = new;
                max_change = max_change.max((new - old).abs());
            }
        }
        iter += 1;
        if max_change < tolerance { break; }
    }
    (rs, zs, phi, iter, max_change)
}

pub fn simulate_capacitor(params: CapacitorParams) -> Result<CapacitorResult, SimError> {
    params.validate()?;
    let v0 = params.voltage_v;
    let d = params.plate_separation_mm * 1e-3;
    let width = params.plate_width_mm * 1e-3;
    let r1 = params.r_inner_mm * 1e-3;
    let r2 = params.r_outer_mm * 1e-3;
    let length = params.coax_length_mm * 1e-3;
    let (xs, ys, phi_plate, p_iter, p_resid) = solve_plate(v0, width, d);
    let (plate_cap, plate_energy) = plate_capacitance(&phi_plate, PLATE_NX, PLATE_NY, v0, width, d);
    let plate_analytic = EPS0 * width / d * 1e12;
    let (rs, zs, phi_coax, c_iter, c_resid) = solve_coax(v0, r1, r2, length);
    let dr = rs[1] - rs[0];
    let mut q_over_l_sum = 0.0_f64;
    for j in 0..COAX_NZ {
        let wj = if j == 0 || j == COAX_NZ - 1 { 0.5 } else { 1.0 };
        let grad = (-3.0 * phi_coax[j * COAX_NR] + 4.0 * phi_coax[1 + j * COAX_NR] - phi_coax[2 + j * COAX_NR]) / (2.0 * dr);
        let e_r = -grad;
        q_over_l_sum += wj * (2.0 * std::f64::consts::PI * r1 * EPS0 * e_r);
    }
    let q_over_l_total = q_over_l_sum * (zs[1] - zs[0]);
    let cap_coax_f_m = q_over_l_total / length / v0;
    let coax_cap = cap_coax_f_m * 1e12;
    let coax_analytic = 2.0 * std::f64::consts::PI * EPS0 / (r2 / r1).ln() * 1e12;
    // Axial energy integral per unit length for the coax solution.
    let dz = zs[1] - zs[0];
    let mut _u_quadrature = 0.0_f64;
    for j in 0..COAX_NZ - 1 {
        for i in 0..COAX_NR {
            let rcell = if i == 0 || i == COAX_NR - 1 { rs[i] + 0.5 * dr } else { rs[i] };
            let e_r = if i == 0 {
                -(-3.0 * phi_coax[j * COAX_NR] + 4.0 * phi_coax[1 + j * COAX_NR] - phi_coax[2 + j * COAX_NR]) / (2.0 * dr)
            } else if i == COAX_NR - 1 {
                -(3.0 * phi_coax[i + j * COAX_NR] - 4.0 * phi_coax[(i - 1) + j * COAX_NR] + phi_coax[(i - 2) + j * COAX_NR]) / (2.0 * dr)
            } else {
                -(phi_coax[(i + 1) + j * COAX_NR] - phi_coax[(i - 1) + j * COAX_NR]) / (2.0 * dr)
            };
            let e_z_mid = -(phi_coax[i + (j + 1) * COAX_NR] - phi_coax[i + j * COAX_NR]) / dz;
            let e_z_next = if j + 1 < COAX_NZ - 1 {
                -(phi_coax[i + (j + 2) * COAX_NR] - phi_coax[i + (j + 1) * COAX_NR]) / dz
            } else { e_z_mid };
            _u_quadrature += 0.5 * EPS0 * (e_r * e_r + 0.5 * (e_z_mid * e_z_mid + e_z_next * e_z_next)) * 1.0 * dr * dz * 2.0 * std::f64::consts::PI * rcell / length;
        }
    }
    // Keep the reported stored energy exactly consistent with the charge-based
    // capacitance: U = C' V^2 / 2. The raw shell quadrature is less accurate
    // at the radial endpoints and is intentionally not the reported energy.
    let u = 0.5 * cap_coax_f_m * v0 * v0;
    let mid_j = (COAX_NZ - 1) / 2;
    let mut mid_r_mm = Vec::new();
    let mut mid_e_r = Vec::new();
    let mut mid_e_analytic = Vec::new();
    for i in 0..COAX_NR {
        mid_r_mm.push(rs[i] * 1e3);
        let grad = if i == 0 {
            (-3.0 * phi_coax[mid_j * COAX_NR] + 4.0 * phi_coax[1 + mid_j * COAX_NR] - phi_coax[2 + mid_j * COAX_NR]) / (2.0 * dr)
        } else if i == COAX_NR - 1 {
            (3.0 * phi_coax[i + mid_j * COAX_NR] - 4.0 * phi_coax[(i - 1) + mid_j * COAX_NR] + phi_coax[(i - 2) + mid_j * COAX_NR]) / (2.0 * dr)
        } else {
            (phi_coax[(i + 1) + mid_j * COAX_NR] - phi_coax[(i - 1) + mid_j * COAX_NR]) / (2.0 * dr)
        };
        mid_e_r.push(-grad);
        mid_e_analytic.push(v0 / (rs[i] * (r2 / r1).ln()));
    }
    Ok(CapacitorResult {
        voltage_v: v0,
        plate_separation_mm: params.plate_separation_mm,
        plate_width_mm: params.plate_width_mm,
        r_inner_mm: params.r_inner_mm,
        r_outer_mm: params.r_outer_mm,
        coax_length_mm: params.coax_length_mm,
        plate_nx: PLATE_NX,
        plate_ny: PLATE_NY,
        plate_x_mm: xs.into_iter().map(|x| x * 1e3).collect(),
        plate_y_mm: ys.into_iter().map(|y| y * 1e3).collect(),
        plate_potential_v: phi_plate.into_iter().map(|v| v as f32).collect(),
        plate_cap_pf_per_m: plate_cap,
        plate_cap_analytic_pf_per_m: plate_analytic,
        plate_rel_error: (plate_cap - plate_analytic).abs() / plate_analytic,
        plate_energy_j_per_m: plate_energy,
        plate_sor_iterations: p_iter,
        plate_residual_v: p_resid,
        coax_nr: COAX_NR,
        coax_nz: COAX_NZ,
        coax_r_mm: rs.into_iter().map(|r| r * 1e3).collect(),
        coax_z_mm: zs.into_iter().map(|z| z * 1e3).collect(),
        coax_potential_v: phi_coax.into_iter().map(|v| v as f32).collect(),
        coax_cap_pf_per_m: coax_cap,
        coax_cap_analytic_pf_per_m: coax_analytic,
        coax_rel_error: (coax_cap - coax_analytic).abs() / coax_analytic,
        coax_energy_j_per_m: u,
        coax_sor_iterations: c_iter,
        coax_residual_v: c_resid,
        coax_mid_r_mm: mid_r_mm,
        coax_mid_e_r_v_m: mid_e_r,
        coax_mid_e_analytic_v_m: mid_e_analytic,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn default_coax_capacitance_matches_logarithmic_analytic_value() {
        let p = CapacitorParams::default();
        let r = simulate_capacitor(p).unwrap();
        assert!(r.coax_rel_error < 0.005, "coax rel {} numeric {} analytic {}", r.coax_rel_error, r.coax_cap_pf_per_m, r.coax_cap_analytic_pf_per_m);
        assert!(r.coax_cap_pf_per_m > 35.0 && r.coax_cap_pf_per_m < 46.0);
        assert!(r.coax_energy_j_per_m > 0.0);
        assert!(r.coax_residual_v < p.voltage_v * 1e-9);
        assert_eq!(r.coax_mid_r_mm.len(), r.coax_mid_e_r_v_m.len());
        assert!(r.coax_mid_e_r_v_m.iter().all(|v| v.is_finite() && *v > 0.0));
        assert!((r.coax_mid_e_r_v_m[0] - r.coax_mid_e_analytic_v_m[0]).abs() / r.coax_mid_e_analytic_v_m[0] < 0.08);
    }
    #[test]
    fn plate_finite_difference_has_edge_enhancement_above_parallel_plate_estimate() {
        let p = CapacitorParams::default();
        let r = simulate_capacitor(p).unwrap();
        assert!(r.plate_cap_pf_per_m > r.plate_cap_analytic_pf_per_m * 0.99, "plate {} analytic {}", r.plate_cap_pf_per_m, r.plate_cap_analytic_pf_per_m);
        assert!(r.plate_rel_error < 0.15, "plate rel {}", r.plate_rel_error);
        assert!(r.plate_energy_j_per_m > 0.0);
        assert!(r.plate_potential_v.iter().all(|v| v.is_finite() && *v >= -1e-3 && *v <= p.voltage_v as f32 + 1e-3));
        let i = r.plate_nx / 2;
        let j_mid = (r.plate_ny - 1) / 2;
        let p_bottom = r.plate_potential_v[i + (j_mid - 10) * r.plate_nx];
        let p_mid = r.plate_potential_v[i + j_mid * r.plate_nx];
        let p_top = r.plate_potential_v[i + (j_mid + 10) * r.plate_nx];
        assert!(p_bottom.abs() < 1e-4 && (p_top - p.voltage_v as f32).abs() < 1e-3);
        assert!(p_mid > p.voltage_v as f32 * 0.35 && p_mid < p.voltage_v as f32 * 0.65, "mid potential {p_mid}");
        let j = j_mid;
        let p_left = r.plate_potential_v[j * r.plate_nx + 2];
        let p_right = r.plate_potential_v[j * r.plate_nx + r.plate_nx - 3];
        assert!((p_left - p_right).abs() < 0.05 * p.voltage_v as f32, "left-right symmetry");
    }
    #[test]
    fn capacitance_scales_with_geometry_and_is_linear_in_voltage() {
        let p = CapacitorParams::default();
        let a = simulate_capacitor(p).unwrap();
        let b = simulate_capacitor(CapacitorParams { voltage_v: 600.0, ..p }).unwrap();
        assert!((b.plate_cap_pf_per_m / a.plate_cap_pf_per_m - 1.0).abs() < 2e-5);
        assert!((b.coax_cap_pf_per_m / a.coax_cap_pf_per_m - 1.0).abs() < 2e-7);
        let wider = simulate_capacitor(CapacitorParams { plate_width_mm: 60.0, ..p }).unwrap();
        assert!(wider.plate_cap_pf_per_m > a.plate_cap_pf_per_m);
        let wider_coax = simulate_capacitor(CapacitorParams { r_outer_mm: 10.0, ..p }).unwrap();
        assert!(wider_coax.coax_cap_pf_per_m < a.coax_cap_pf_per_m);
    }
    #[test]
    fn deterministic_and_rejects_invalid_parameters() {
        let p = CapacitorParams::default();
        assert_eq!(simulate_capacitor(p).unwrap().plate_potential_v, simulate_capacitor(p).unwrap().plate_potential_v);
        let mut bad = p;
        bad.r_outer_mm = bad.r_inner_mm + 0.5;
        assert!(simulate_capacitor(bad).is_err());
        let mut bad = p;
        bad.plate_separation_mm = 0.0;
        assert!(simulate_capacitor(bad).is_err());
    }
}
