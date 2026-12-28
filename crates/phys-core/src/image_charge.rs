//! Chapter 4 (M3.1): method of images for a point charge above a grounded plane.

use crate::SimError;

const KE: f64 = 8.987_551_792_3e9;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ImageParams {
    pub charge_nc: f64,
    pub height_mm: f64,
    pub domain_mm: f64,
    pub n_lines: f64,
    pub line_steps: f64,
    pub surface_points: f64,
}

impl Default for ImageParams {
    fn default() -> Self {
        Self { charge_nc: 5.0, height_mm: 10.0, domain_mm: 60.0, n_lines: 24.0, line_steps: 1000.0, surface_points: 161.0 }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct ImageResult {
    pub charge_nc: f64,
    pub height_mm: f64,
    pub domain_mm: f64,
    pub n_lines: usize,
    pub line_steps: usize,
    pub surface_points: usize,
    pub line_x_mm: Vec<f32>,
    pub line_y_mm: Vec<f32>,
    pub line_offsets: Vec<u32>,
    pub surface_x_mm: Vec<f64>,
    pub surface_sigma_nc_m2: Vec<f64>,
    pub axis_y_mm: Vec<f64>,
    pub axis_potential_v: Vec<f64>,
    pub image_force_n: f64,
    pub induced_charge_disk_nc: f64,
    pub expected_total_image_charge_nc: f64,
    pub boundary_plane_max_abs_v: f64,
}

impl ImageParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.charge_nc.is_finite() || !(0.5..=20.0).contains(&self.charge_nc) {
            return Err(SimError::InvalidParam("charge_nc must be in [0.5, 20] nC"));
        }
        if !self.height_mm.is_finite() || !(1.0..=30.0).contains(&self.height_mm) {
            return Err(SimError::InvalidParam("height_mm must be in [1, 30] mm"));
        }
        if !self.domain_mm.is_finite() || !(20.0..=120.0).contains(&self.domain_mm) || self.domain_mm < 2.0 * self.height_mm {
            return Err(SimError::InvalidParam("domain_mm must be in [20, 120] mm and at least 2*height_mm"));
        }
        for (name, v, lo, hi) in [("n_lines", self.n_lines, 8.0, 48.0), ("line_steps", self.line_steps, 200.0, 1500.0), ("surface_points", self.surface_points, 101.0, 501.0)] {
            if !v.is_finite() || v < lo || v > hi || (v - v.round()).abs() > 1e-9 {
                return Err(SimError::InvalidParam(match name {
                    "n_lines" => "n_lines must be an integer in [8, 48]",
                    "line_steps" => "line_steps must be an integer in [200, 1500]",
                    _ => "surface_points must be an integer in [101, 501]",
                }));
            }
        }
        Ok(())
    }
}

fn potential_v(x: f64, y: f64, q: f64, d: f64) -> f64 {
    let r1 = (x * x + (y - d).powi(2)).sqrt().max(1e-12);
    let r2 = (x * x + (y + d).powi(2)).sqrt().max(1e-12);
    KE * q * (1.0 / r1 - 1.0 / r2)
}

fn field_e(x: f64, y: f64, q: f64, d: f64) -> [f64; 2] {
    let mut e = [0.0_f64; 2];
    for (cy, qs) in [(d, q), (-d, -q)] {
        let dx = x;
        let dy = y - cy;
        let r2 = dx * dx + dy * dy;
        let inv3 = KE * qs / r2.powf(1.5).max(1e-30);
        e[0] += inv3 * dx;
        e[1] += inv3 * dy;
    }
    e
}

pub fn simulate_image_charge(params: ImageParams) -> Result<ImageResult, SimError> {
    params.validate()?;
    let q = params.charge_nc * 1e-9;
    let d = params.height_mm * 1e-3;
    let domain = params.domain_mm * 1e-3;
    let n_lines = params.n_lines.round() as usize;
    let max_steps = params.line_steps.round() as usize;
    let n_surface = params.surface_points.round() as usize;
    let mut line_x_mm = Vec::new();
    let mut line_y_mm = Vec::new();
    let mut line_offsets = vec![0_u32];
    let h = domain / max_steps as f64 * 0.25;
    let eps = d * 0.04;
    for k in 0..n_lines {
        let angle = std::f64::consts::PI
            + std::f64::consts::PI / 6.0
            + (k as f64 + 0.5) * (std::f64::consts::PI * 2.0 / 3.0) / n_lines as f64;
        let mut x = eps * angle.cos();
        let mut y = d + eps * angle.sin();
        line_x_mm.push((x * 1e3) as f32);
        line_y_mm.push((y * 1e3) as f32);
        for _ in 0..max_steps {
            let e1 = field_e(x, y, q, d);
            let m1 = (e1[0] * e1[0] + e1[1] * e1[1]).sqrt();
            if m1 < 1e-30 { break; }
            let k1 = [e1[0] / m1, e1[1] / m1];
            let e2 = field_e(x + 0.5 * h * k1[0], y + 0.5 * h * k1[1], q, d);
            let m2 = (e2[0] * e2[0] + e2[1] * e2[1]).sqrt();
            if m2 < 1e-30 { break; }
            let k2 = [e2[0] / m2, e2[1] / m2];
            let e3 = field_e(x + 0.5 * h * k2[0], y + 0.5 * h * k2[1], q, d);
            let m3 = (e3[0] * e3[0] + e3[1] * e3[1]).sqrt();
            if m3 < 1e-30 { break; }
            let k3 = [e3[0] / m3, e3[1] / m3];
            let e4 = field_e(x + h * k3[0], y + h * k3[1], q, d);
            let m4 = (e4[0] * e4[0] + e4[1] * e4[1]).sqrt();
            if m4 < 1e-30 { break; }
            let k4 = [e4[0] / m4, e4[1] / m4];
            x += h / 6.0 * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0]);
            y += h / 6.0 * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1]);
            if y <= 0.0 {
                let frac = (line_y_mm.last().copied().unwrap_or(0.0) as f64 * 1e-3) / ((line_y_mm.last().copied().unwrap_or(0.0) as f64 * 1e-3) - y).max(1e-30);
                let prev_x = *line_x_mm.last().unwrap() as f64 * 1e-3;
                let x_hit = prev_x + (x - prev_x) * frac.clamp(0.0, 1.0);
                line_x_mm.push((x_hit * 1e3) as f32);
                line_y_mm.push(0.0);
                break;
            }
            if x.abs() > domain * 0.5 || y > domain {
                break;
            }
            line_x_mm.push((x * 1e3) as f32);
            line_y_mm.push((y * 1e3) as f32);
        }
        line_offsets.push(line_x_mm.len() as u32);
    }
    let mut surface_x_mm = Vec::with_capacity(n_surface);
    let mut surface_sigma_nc_m2 = Vec::with_capacity(n_surface);
    let mut boundary_plane_max_abs_v = 0.0_f64;
    for i in 0..n_surface {
        let x = -domain / 2.0 + domain * i as f64 / (n_surface - 1) as f64;
        let sigma = -q * d / (2.0 * std::f64::consts::PI * (x * x + d * d).powf(1.5));
        surface_x_mm.push(x * 1e3);
        surface_sigma_nc_m2.push(sigma * 1e9);
        boundary_plane_max_abs_v = boundary_plane_max_abs_v.max(potential_v(x, 0.0, q, d).abs());
    }
    let mut axis_y_mm = Vec::new();
    let mut axis_potential_v = Vec::new();
    for j in 0..=100 {
        let y = domain * 0.35 * j as f64 / 100.0;
        axis_y_mm.push(y * 1e3);
        axis_potential_v.push(potential_v(0.0, y, q, d));
    }
    let force = KE * q * q / (4.0 * d * d);
    let radius = domain / 2.0;
    let induced_disk = -params.charge_nc * (1.0 - d / (radius * radius + d * d).sqrt());
    Ok(ImageResult {
        charge_nc: params.charge_nc,
        height_mm: params.height_mm,
        domain_mm: params.domain_mm,
        n_lines,
        line_steps: max_steps,
        surface_points: n_surface,
        line_x_mm,
        line_y_mm,
        line_offsets,
        surface_x_mm,
        surface_sigma_nc_m2,
        axis_y_mm,
        axis_potential_v,
        image_force_n: force,
        induced_charge_disk_nc: induced_disk,
        expected_total_image_charge_nc: -params.charge_nc,
        boundary_plane_max_abs_v,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn field_lines_start_at_real_charge_and_end_on_grounded_plane() {
        let p = ImageParams::default();
        let r = simulate_image_charge(p).unwrap();
        assert_eq!(r.n_lines, 24);
        assert_eq!(r.line_offsets.len(), 25);
        assert_eq!(*r.line_offsets.first().unwrap(), 0);
        assert_eq!(*r.line_offsets.last().unwrap() as usize, r.line_x_mm.len());
        for k in 0..r.n_lines {
            let a = r.line_offsets[k] as usize;
            let b = r.line_offsets[k + 1] as usize;
            assert!(b > a + 1, "line {k} too short");
            assert!(r.line_y_mm[a] > 9.5 && r.line_y_mm[a] < 10.5);
            assert!(r.line_y_mm[b - 1].abs() < 1e-3, "line {k} end {}", r.line_y_mm[b - 1]);
            assert!(r.line_x_mm[a..b].iter().all(|v| v.is_finite()));
        }
    }
    #[test]
    fn image_potential_vanishes_on_plane_and_induced_charge_is_negative() {
        let r = simulate_image_charge(ImageParams::default()).unwrap();
        assert!(r.boundary_plane_max_abs_v < 1e-7, "boundary residual {}", r.boundary_plane_max_abs_v);
        assert!(r.surface_sigma_nc_m2.iter().all(|v| *v < 0.0));
        let peak = r.surface_sigma_nc_m2[r.surface_points / 2];
        let expected = -5e-9_f64 * 0.01 / (2.0 * std::f64::consts::PI * 0.01_f64.powi(3)) * 1e9;
        assert!((peak / expected - 1.0).abs() < 1e-10, "peak {peak} expected {expected}");
        assert!(r.induced_charge_disk_nc < 0.0 && r.induced_charge_disk_nc > -5.0);
        assert!(r.induced_charge_disk_nc < -3.0);
        assert_eq!(r.expected_total_image_charge_nc, -5.0);
    }
    #[test]
    fn image_force_matches_coulomb_mirror_formula_and_scales_with_height() {
        let p = ImageParams::default();
        let a = simulate_image_charge(p).unwrap();
        let q = 5e-9_f64;
        let d = 0.01_f64;
        let expected = KE * q * q / (4.0 * d * d);
        assert!((a.image_force_n / expected - 1.0).abs() < 1e-12);
        let b = simulate_image_charge(ImageParams { height_mm: 20.0, domain_mm: 100.0, ..p }).unwrap();
        assert!(b.image_force_n < a.image_force_n / 3.9);
        let c = simulate_image_charge(ImageParams { domain_mm: 120.0, line_steps: 1500.0, ..p }).unwrap();
        assert!(c.induced_charge_disk_nc < a.induced_charge_disk_nc);
    }
    #[test]
    fn deterministic_and_rejects_bad_inputs() {
        let p = ImageParams::default();
        assert_eq!(simulate_image_charge(p).unwrap().line_x_mm, simulate_image_charge(p).unwrap().line_x_mm);
        let mut bad = p;
        bad.domain_mm = 10.0;
        assert!(simulate_image_charge(bad).is_err());
        let mut bad = p;
        bad.n_lines = 12.5;
        assert!(simulate_image_charge(bad).is_err());
    }
}
