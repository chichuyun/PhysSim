//! Chapter 4 (M3.1): field-line tracing and Gauss-law flux checks for a point dipole.

use crate::SimError;

const KE: f64 = 8.987_551_792_3e9;
const EPS0: f64 = 8.854_187_812_8e-12;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct DipoleParams {
    pub charge_nc: f64,
    pub separation_mm: f64,
    pub n_lines: f64,
    pub line_steps: f64,
    pub gauss_samples: f64,
}

impl Default for DipoleParams {
    fn default() -> Self {
        Self { charge_nc: 5.0, separation_mm: 4.0, n_lines: 24.0, line_steps: 600.0, gauss_samples: 4096.0 }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct DipoleResult {
    pub charge_nc: f64,
    pub separation_mm: f64,
    pub n_lines: usize,
    pub line_steps: usize,
    pub gauss_samples: usize,
    pub line_x_mm: Vec<f32>,
    pub line_y_mm: Vec<f32>,
    pub line_offsets: Vec<u32>,
    pub scan_radii_mm: Vec<f64>,
    pub flux_plus_centered_vm: Vec<f64>,
    pub flux_origin_centered_vm: Vec<f64>,
    pub expected_plus_centered_vm: Vec<f64>,
    pub expected_origin_centered_vm: Vec<f64>,
    pub single_plus_flux_vm: f64,
    pub single_origin_flux_vm: f64,
    pub expected_single_plus_vm: f64,
}

impl DipoleParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.charge_nc.is_finite() || !(0.5..=20.0).contains(&self.charge_nc) {
            return Err(SimError::InvalidParam("charge_nc must be in [0.5, 20] nC"));
        }
        if !self.separation_mm.is_finite() || !(1.0..=20.0).contains(&self.separation_mm) {
            return Err(SimError::InvalidParam("separation_mm must be in [1, 20] mm"));
        }
        for (name, v, lo, hi) in [("n_lines", self.n_lines, 8.0, 48.0), ("line_steps", self.line_steps, 200.0, 1500.0), ("gauss_samples", self.gauss_samples, 500.0, 8000.0)] {
            if !v.is_finite() || v < lo || v > hi || (v - v.round()).abs() > 1e-9 {
                return Err(SimError::InvalidParam(match name {
                    "n_lines" => "n_lines must be an integer in [8, 48]",
                    "line_steps" => "line_steps must be an integer in [200, 1500]",
                    _ => "gauss_samples must be an integer in [500, 8000]",
                }));
            }
        }
        Ok(())
    }
}

fn field_e(x: f64, y: f64, q: f64, sep: f64) -> [f64; 2] {
    let mut e = [0.0_f64; 2];
    for (cy, qs) in [(0.5 * sep, q), (-0.5 * sep, -q)] {
        let dx = x;
        let dy = y - cy;
        let inv3 = KE * qs / (dx * dx + dy * dy).powf(1.5).max(1e-30);
        e[0] += inv3 * dx;
        e[1] += inv3 * dy;
    }
    e
}

fn field_e3(x: f64, y: f64, z: f64, q: f64, sep: f64) -> [f64; 3] {
    let mut e = [0.0_f64; 3];
    for (cy, qs) in [(0.5 * sep, q), (-0.5 * sep, -q)] {
        let dy = y - cy;
        let inv3 = KE * qs / (x * x + dy * dy + z * z).powf(1.5).max(1e-30);
        e[0] += inv3 * x;
        e[1] += inv3 * dy;
        e[2] += inv3 * z;
    }
    e
}

fn gauss_legendre(n: usize) -> (Vec<f64>, Vec<f64>) {
    let mut nodes = vec![0.0_f64; n];
    let mut weights = vec![0.0_f64; n];
    for i in 0..n {
        let mut x = (std::f64::consts::PI * (i as f64 + 0.75) / (n as f64 + 0.5)).cos();
        let mut pp = 0.0_f64;
        for _ in 0..50 {
            let mut p1 = 1.0_f64;
            let mut p2 = 0.0_f64;
            for j in 0..n {
                let p3 = p2;
                p2 = p1;
                p1 = ((2.0 * j as f64 + 1.0) * x * p2 - j as f64 * p3) / (j as f64 + 1.0);
            }
            pp = n as f64 * (x * p1 - p2) / (x * x - 1.0);
            let dx = p1 / pp;
            x -= dx;
            if dx.abs() < 1e-15 { break; }
        }
        nodes[i] = x;
        weights[i] = 2.0 / ((1.0 - x * x) * pp * pp);
    }
    (nodes, weights)
}

fn sphere_points(n: usize) -> Vec<([f64; 3], f64)> {
    // Gauss-Legendre in cos(theta) and a uniform midpoint rule in phi. This
    // resolves the near-singular flux integrand when a sphere comes close to
    // the other charge much better than a same-size equal-area midpoint grid.
    let mut nz = (n as f64).sqrt().round() as usize;
    if nz % 2 == 1 { nz += 1; }
    nz = nz.clamp(16, 96);
    let mut nphi = (n as f64 / nz as f64).round() as usize;
    if nphi % 2 == 1 { nphi += 1; }
    nphi = nphi.clamp(16, 192);
    let (nodes, w_z) = gauss_legendre(nz);
    let mut pts = Vec::with_capacity(nz * nphi);
    for iz in 0..nz {
        let z = nodes[iz];
        let rho = (1.0 - z * z).max(0.0).sqrt();
        for ip in 0..nphi {
            let phi = std::f64::consts::TAU * (ip as f64 + 0.5) / nphi as f64;
            pts.push(([rho * phi.cos(), rho * phi.sin(), z], w_z[iz] / nphi as f64));
        }
    }
    pts
}

fn flux_vm(cx: f64, cy: f64, radius: f64, q: f64, sep: f64, dirs: &[([f64; 3], f64)]) -> f64 {
    let mut s = 0.0_f64;
    for (dir, weight) in dirs {
        let x = cx + radius * dir[0];
        let y = cy + radius * dir[1];
        let z = radius * dir[2];
        let e = field_e3(x, y, z, q, sep);
        s += weight * (e[0] * dir[0] + e[1] * dir[1] + e[2] * dir[2]);
    }
    s * 2.0 * std::f64::consts::PI * radius * radius
}

pub fn simulate_dipole_field(params: DipoleParams) -> Result<DipoleResult, SimError> {
    params.validate()?;
    let q = params.charge_nc * 1e-9;
    let sep = params.separation_mm * 1e-3;
    let n_lines = params.n_lines.round() as usize;
    let max_steps = params.line_steps.round() as usize;
    let n_gauss = params.gauss_samples.round() as usize;
    let domain = 4.0 * sep;
    let eps = sep * 0.06;
    let h = domain / max_steps as f64 * 0.35;
    let mut line_x_mm = Vec::new();
    let mut line_y_mm = Vec::new();
    let mut line_offsets = vec![0_u32];
    for k in 0..n_lines {
        let angle = std::f64::consts::TAU * (k as f64 + 0.5) / n_lines as f64;
        let mut x = eps * angle.cos();
        let mut y = 0.5 * sep + eps * angle.sin();
        line_x_mm.push((x * 1e3) as f32);
        line_y_mm.push((y * 1e3) as f32);
        for _ in 0..max_steps {
            let e1 = field_e(x, y, q, sep);
            let m1 = (e1[0] * e1[0] + e1[1] * e1[1]).sqrt();
            if m1 < 1e-30 { break; }
            let k1 = [e1[0] / m1, e1[1] / m1];
            let e2 = field_e(x + 0.5 * h * k1[0], y + 0.5 * h * k1[1], q, sep);
            let m2 = (e2[0] * e2[0] + e2[1] * e2[1]).sqrt();
            if m2 < 1e-30 { break; }
            let k2 = [e2[0] / m2, e2[1] / m2];
            let e3 = field_e(x + 0.5 * h * k2[0], y + 0.5 * h * k2[1], q, sep);
            let m3 = (e3[0] * e3[0] + e3[1] * e3[1]).sqrt();
            if m3 < 1e-30 { break; }
            let k3 = [e3[0] / m3, e3[1] / m3];
            let e4 = field_e(x + h * k3[0], y + h * k3[1], q, sep);
            let m4 = (e4[0] * e4[0] + e4[1] * e4[1]).sqrt();
            if m4 < 1e-30 { break; }
            let k4 = [e4[0] / m4, e4[1] / m4];
            x += h / 6.0 * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0]);
            y += h / 6.0 * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1]);
            let near_negative = (x * x + (y + 0.5 * sep).powi(2)).sqrt() < eps * 1.2;
            if near_negative || x.abs() > domain * 0.55 || y.abs() > domain * 0.55 {
                break;
            }
            line_x_mm.push((x * 1e3) as f32);
            line_y_mm.push((y * 1e3) as f32);
        }
        line_offsets.push(line_x_mm.len() as u32);
    }
    let dirs = sphere_points(n_gauss);
    let mut scan_radii_mm = Vec::new();
    let mut flux_plus = Vec::new();
    let mut flux_origin = Vec::new();
    let mut exp_plus = Vec::new();
    let mut exp_origin = Vec::new();
    let exp_q = q / EPS0;
    for i in 0..12 {
        scan_radii_mm.push(params.separation_mm * (0.18 + 0.05 * i as f64));
    }
    for i in 0..18 {
        scan_radii_mm.push(params.separation_mm * (1.45 + 0.091 * i as f64));
    }
    for &rmm in &scan_radii_mm {
        let r = rmm * 1e-3;
        flux_plus.push(flux_vm(0.0, 0.5 * sep, r, q, sep, &dirs));
        flux_origin.push(flux_vm(0.0, 0.0, r, q, sep, &dirs));
        let contains_both = r > sep;
        exp_plus.push(if contains_both { 0.0 } else { exp_q });
        exp_origin.push(0.0);
    }
    let single_plus = flux_vm(0.0, 0.5 * sep, 0.4 * sep, q, sep, &dirs);
    let single_origin = flux_vm(0.0, 0.0, 0.6 * sep, q, sep, &dirs);
    Ok(DipoleResult {
        charge_nc: params.charge_nc,
        separation_mm: params.separation_mm,
        n_lines,
        line_steps: max_steps,
        gauss_samples: dirs.len(),
        line_x_mm,
        line_y_mm,
        line_offsets,
        scan_radii_mm,
        flux_plus_centered_vm: flux_plus,
        flux_origin_centered_vm: flux_origin,
        expected_plus_centered_vm: exp_plus,
        expected_origin_centered_vm: exp_origin,
        single_plus_flux_vm: single_plus,
        single_origin_flux_vm: single_origin,
        expected_single_plus_vm: exp_q,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn field_lines_are_finite_and_many_terminate_on_negative_charge() {
        let p = DipoleParams::default();
        let r = simulate_dipole_field(p).unwrap();
        assert_eq!(r.line_offsets.len(), r.n_lines + 1);
        assert_eq!(*r.line_offsets.last().unwrap() as usize, r.line_x_mm.len());
        let mut hit_negative = 0;
        for k in 0..r.n_lines {
            let a = r.line_offsets[k] as usize;
            let b = r.line_offsets[k + 1] as usize;
            assert!(b > a + 2);
            assert!(r.line_x_mm[a..b].iter().all(|v| v.is_finite()));
            let last = [r.line_x_mm[b - 1] as f64 / 1e3, r.line_y_mm[b - 1] as f64 / 1e3];
            if (last[0] * last[0] + (last[1] + 0.5 * 0.004).powi(2)).sqrt() < 0.0004 {
                hit_negative += 1;
            }
        }
        assert!(hit_negative >= 8, "only {hit_negative} lines terminated on negative charge");
    }
    #[test]
    fn gaussian_sphere_including_both_charges_has_zero_net_flux_and_single_charge_has_q_over_eps0() {
        let r = simulate_dipole_field(DipoleParams::default()).unwrap();
        let q_over_eps = r.expected_single_plus_vm;
        assert!(q_over_eps > 500.0);
        assert!((r.single_plus_flux_vm / q_over_eps - 1.0).abs() < 1e-9);
        assert!(r.single_origin_flux_vm.abs() < 1e-9 * q_over_eps, "origin flux {}", r.single_origin_flux_vm);
        assert!(r.flux_origin_centered_vm.iter().all(|v| v.abs() < 1e-8 * q_over_eps));
        let first_flags: Vec<bool> = r.scan_radii_mm.iter().map(|rad| *rad < r.separation_mm).collect();
        assert!(first_flags.iter().any(|v| *v));
        for (i, &is_inside) in first_flags.iter().enumerate() {
            if is_inside {
                assert!((r.flux_plus_centered_vm[i] / q_over_eps - 1.0).abs() < 1e-8);
                assert!((r.expected_plus_centered_vm[i] - q_over_eps).abs() < 1e-9);
            }
        }
    }
    #[test]
    fn opposite_charge_makes_even_a_large_sphere_zero_net_flux() {
        let r = simulate_dipole_field(DipoleParams::default()).unwrap();
        for i in 0..r.scan_radii_mm.len() {
            if r.scan_radii_mm[i] > 1.01 * r.separation_mm {
                assert!(r.expected_plus_centered_vm[i].abs() < 1e-12);
                assert!(r.flux_plus_centered_vm[i].abs() < 0.02 * r.expected_single_plus_vm, "flux i={i} {}", r.flux_plus_centered_vm[i]);
            }
        }
    }
    #[test]
    fn deterministic_and_rejects_invalid_parameters() {
        let p = DipoleParams::default();
        assert_eq!(simulate_dipole_field(p).unwrap().line_x_mm, simulate_dipole_field(p).unwrap().line_x_mm);
        let mut bad = p;
        bad.gauss_samples = 100.0;
        assert!(simulate_dipole_field(bad).is_err());
        let mut bad = p;
        bad.separation_mm = 0.0;
        assert!(simulate_dipole_field(bad).is_err());
    }
}
