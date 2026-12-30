//! Chapter 4 (M3.1): Monte Carlo random-walk solution for a two-layer dielectric
//! between conducting plates with reflecting side boundaries.

use crate::SimError;

const EPS0: f64 = 8.854_187_812_8e-12;
const NX: usize = 41;
const NY: usize = 41;
const L: f64 = 0.020;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MixedBoundaryParams {
    pub voltage_v: f64,
    pub eps_lower: f64,
    pub eps_upper: f64,
    pub interface_fraction: f64,
    pub walkers: f64,
    pub max_steps: f64,
    pub seed: f64,
}

impl Default for MixedBoundaryParams {
    fn default() -> Self {
        Self { voltage_v: 400.0, eps_lower: 2.3, eps_upper: 4.2, interface_fraction: 0.5, walkers: 2000.0, max_steps: 4000.0, seed: 1.0 }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct MixedBoundaryResult {
    pub voltage_v: f64,
    pub eps_lower: f64,
    pub eps_upper: f64,
    pub interface_fraction: f64,
    pub interface_y_mm: f64,
    pub walkers: usize,
    pub max_steps: usize,
    pub probe_y_mm: Vec<f64>,
    pub probe_phi_mc_v: Vec<f64>,
    pub probe_phi_analytic_v: Vec<f64>,
    pub probe_phi_fd_v: Vec<f64>,
    pub probe_std_error_v: Vec<f64>,
    pub interface_phi_mc_v: f64,
    pub interface_phi_analytic_v: f64,
    pub interface_phi_fd_v: f64,
    pub rmse_mc_v: f64,
    pub max_abs_error_mc_v: f64,
    pub truncated_walkers: usize,
    pub grid_nx: usize,
    pub grid_ny: usize,
    pub grid_x_mm: Vec<f64>,
    pub grid_y_mm: Vec<f64>,
    pub phi_grid_v: Vec<f32>,
    pub fd_iterations: usize,
    pub fd_residual_v: f64,
    pub walk_x_mm: Vec<f32>,
    pub walk_y_mm: Vec<f32>,
    pub walk_offsets: Vec<u32>,
    pub capacitance_area_nf_m2: f64,
    pub e_lower_v_m: f64,
    pub e_upper_v_m: f64,
}

impl MixedBoundaryParams {
    pub fn validate(&self) -> Result<(), SimError> {
        for (name, v, lo, hi) in [
            ("voltage_v", self.voltage_v, 50.0, 1000.0),
            ("eps_lower", self.eps_lower, 1.0, 8.0),
            ("eps_upper", self.eps_upper, 1.0, 8.0),
            ("interface_fraction", self.interface_fraction, 0.15, 0.85),
        ] {
            if !v.is_finite() || v < lo || v > hi {
                return Err(SimError::InvalidParam(match name {
                    "voltage_v" => "voltage_v must be in [50, 1000] V",
                    "eps_lower" => "eps_lower must be in [1, 8]",
                    "eps_upper" => "eps_upper must be in [1, 8]",
                    _ => "interface_fraction must be in [0.15, 0.85]",
                }));
            }
        }
        if !self.walkers.is_finite() || !(500.0..=10000.0).contains(&self.walkers) || (self.walkers - self.walkers.round()).abs() > 1e-9 {
            return Err(SimError::InvalidParam("walkers must be an integer in [500, 10000]"));
        }
        if !self.max_steps.is_finite() || !(500.0..=10000.0).contains(&self.max_steps) || (self.max_steps - self.max_steps.round()).abs() > 1e-9 {
            return Err(SimError::InvalidParam("max_steps must be an integer in [500, 10000]"));
        }
        if !self.seed.is_finite() || !(1.0..=9999.0).contains(&self.seed) || (self.seed - self.seed.round()).abs() > 1e-9 {
            return Err(SimError::InvalidParam("seed must be an integer in [1, 9999]"));
        }
        Ok(())
    }
}

#[derive(Clone, Copy)]
struct Lattice {
    dx: f64,
    k_interface: usize,
    eps_lower: f64,
    eps_upper: f64,
    g_face: f64,
    voltage: f64,
}

impl Lattice {
    fn new(p: &MixedBoundaryParams) -> Self {
        let dx = L / (NX - 1) as f64;
        let k = (p.interface_fraction * (NY - 1) as f64).round().clamp(1.0, (NY - 2) as f64) as usize;
        let g_face = 2.0 * p.eps_lower * p.eps_upper / (p.eps_lower + p.eps_upper);
        Self { dx, k_interface: k, eps_lower: p.eps_lower, eps_upper: p.eps_upper, g_face, voltage: p.voltage_v }
    }
    // The conductance face sits midway between the last lower row (k-1)
    // and the first upper row (k), not on a node.
    fn interface_m(&self) -> f64 { (self.k_interface as f64 - 0.5) * self.dx }
    fn layer_eps(&self, j: usize) -> f64 { if j < self.k_interface { self.eps_lower } else { self.eps_upper } }
    fn weights(&self, i: usize, j: usize) -> [(isize, isize, f64); 4] {
        let eps = self.layer_eps(j);
        let horizontal = eps;
        let up = if j + 1 < NY {
            if j + 1 == self.k_interface { self.g_face } else { eps }
        } else { 0.0 };
        let down = if j > 0 {
            if j == self.k_interface { self.g_face } else { eps }
        } else { 0.0 };
        let left = if i > 0 { horizontal } else { 0.0 };
        let right = if i + 1 < NX { horizontal } else { 0.0 };
        [
            (i as isize - 1, j as isize, left),
            (i as isize + 1, j as isize, right),
            (i as isize, j as isize - 1, down),
            (i as isize, j as isize + 1, up),
        ]
    }
    fn analytic(&self, y: f64) -> f64 {
        let d = self.interface_m();
        let denom = d / self.eps_lower + (L - d) / self.eps_upper;
        if y <= d { self.voltage * (y / self.eps_lower) / denom } else { self.voltage * (d / self.eps_lower + (y - d) / self.eps_upper) / denom }
    }
}

fn next_u64(state: &mut u64) -> u64 {
    let mut x = *state;
    x ^= x << 13;
    x ^= x >> 7;
    x ^= x << 17;
    *state = x;
    x
}

fn unit(state: &mut u64) -> f64 {
    ((next_u64(state) >> 11) as f64 + 0.5) / ((1_u64 << 53) as f64)
}

fn solve_fd(lat: &Lattice) -> (Vec<f64>, usize, f64) {
    let mut phi = vec![0.0_f64; NX * NY];
    for j in 0..NY {
        let y = j as f64 * lat.dx;
        for i in 0..NX {
            phi[i + j * NX] = if j == 0 { 0.0 } else if j == NY - 1 { lat.voltage } else { lat.voltage * y / L };
        }
    }
    let mut iter = 0;
    let mut residual = f64::INFINITY;
    while iter < 3000 {
        let mut max_change = 0.0_f64;
        for j in 1..NY - 1 {
            for i in 0..NX {
                let ws = lat.weights(i, j);
                let mut sum = 0.0;
                let mut den = 0.0;
                for (ni, nj, w) in ws {
                    if w > 0.0 {
                        sum += w * phi[ni as usize + nj as usize * NX];
                        den += w;
                    }
                }
                let old = phi[i + j * NX];
                let target = sum / den;
                let new = old + 1.5 * (target - old);
                phi[i + j * NX] = new;
                max_change = max_change.max((new - old).abs());
            }
        }
        iter += 1;
        residual = max_change;
        if max_change < lat.voltage * 1e-10 { break; }
    }
    (phi, iter, residual)
}

fn solve_probe(lat: &Lattice, row: usize, walkers: usize, max_steps: usize, state: &mut u64, mut path: Option<&mut (Vec<f32>, Vec<f32>, Vec<u32>)>) -> (f64, f64, usize) {
    let mut sum = 0.0_f64;
    let mut sum2 = 0.0_f64;
    let mut truncated = 0_usize;
    for w in 0..walkers {
        let (mut i, mut j) = (NX / 2, row);
        let mut hit_v = 0.0_f64;
        let record = w < 6;
        let mut local_path: Vec<(f32, f32)> = Vec::new();
        for _ in 0..max_steps {
            if record { local_path.push(((i as f64 * lat.dx * 1e3) as f32, (j as f64 * lat.dx * 1e3) as f32)); }
            if j == 0 { hit_v = 0.0; break; }
            if j == NY - 1 { hit_v = lat.voltage; break; }
            let ws = lat.weights(i, j);
            let total: f64 = ws.iter().map(|(_, _, w)| *w).sum();
            let mut u = unit(state) * total;
            let mut direction = 0_usize;
            for (k, (_, _, w)) in ws.iter().enumerate() {
                if u <= *w { direction = k; break; }
                u -= *w;
            }
            if direction == 0 { i -= 1; } else if direction == 1 { i += 1; } else if direction == 2 { j -= 1; } else { j += 1; }
        }
        if hit_v == 0.0 && !(j == 0 || j == NY - 1) {
            hit_v = lat.voltage * j as f64 / (NY - 1) as f64;
            truncated += 1;
        }
        sum += hit_v;
        sum2 += hit_v * hit_v;
        if record {
            if let Some(p) = path.as_deref_mut() {
                let start = p.0.len();
                for (x, y) in local_path {
                    p.0.push(x);
                    p.1.push(y);
                }
                p.2.push((p.0.len().saturating_sub(start)) as u32);
            }
        }
    }
    let mean = sum / walkers as f64;
    let variance = ((sum2 - walkers as f64 * mean * mean) / (walkers.saturating_sub(1)) as f64).max(0.0);
    let stderr = (variance / walkers as f64).sqrt();
    (mean, stderr, truncated)
}

pub fn simulate_mixed_boundary(params: MixedBoundaryParams) -> Result<MixedBoundaryResult, SimError> {
    params.validate()?;
    let lat = Lattice::new(&params);
    let walkers = params.walkers.round() as usize;
    let max_steps = params.max_steps.round() as usize;
    let (phi_fd, fd_iter, fd_resid) = solve_fd(&lat);
    let mut rows = Vec::new();
    for q in 0..=8 {
        rows.push(q * (NY - 1) / 8);
    }
    rows.push(lat.k_interface);
    rows.push(lat.k_interface.saturating_sub(1));
    rows.push((lat.k_interface + 1).min(NY - 2));
    rows.sort_unstable();
    rows.dedup();
    let mut probe_y_mm = Vec::new();
    let mut probe_mc = Vec::new();
    let mut probe_an = Vec::new();
    let mut probe_fd = Vec::new();
    let mut probe_stderr = Vec::new();
    let mut state = 0xa0761d6478bd642f_u64 ^ params.voltage_v.to_bits().rotate_left(7) ^ params.eps_lower.to_bits().rotate_left(19) ^ params.eps_upper.to_bits().rotate_left(37) ^ (walkers as u64).rotate_left(11) ^ (max_steps as u64).rotate_left(29) ^ (params.seed.round() as u64).rotate_left(43);
    let mut walk_x_mm = Vec::new();
    let mut walk_y_mm = Vec::new();
    let mut walk_offsets = Vec::new();
    let mut truncated_total = 0_usize;
    for &row in &rows {
        let y_mm = row as f64 * lat.dx * 1e3;
        probe_y_mm.push(y_mm);
        probe_an.push(lat.analytic(row as f64 * lat.dx));
        probe_fd.push(phi_fd[NX / 2 + row * NX]);
        if row == 0 {
            probe_mc.push(0.0);
            probe_stderr.push(0.0);
        } else if row == NY - 1 {
            probe_mc.push(lat.voltage);
            probe_stderr.push(0.0);
        } else {
            let record_path = row == lat.k_interface;
            let (mean, stderr, truncated) = if record_path {
                let mut path = (Vec::new(), Vec::new(), Vec::new());
                let r = solve_probe(&lat, row, walkers, max_steps, &mut state, Some(&mut path));
                walk_x_mm = path.0;
                walk_y_mm = path.1;
                walk_offsets = path.2;
                r
            } else {
                solve_probe(&lat, row, walkers, max_steps, &mut state, None)
            };
            probe_mc.push(mean);
            probe_stderr.push(stderr);
            truncated_total += truncated;
        }
    }
    let low_row = rows.iter().position(|&r| r == lat.k_interface - 1).unwrap();
    let high_row = rows.iter().position(|&r| r == lat.k_interface).unwrap();
    let interior: Vec<usize> = rows.iter().enumerate().filter(|(_, r)| **r > 0 && **r < NY - 1).map(|(i, _)| i).collect();
    let diffs: Vec<f64> = interior.iter().map(|&i| probe_mc[i] - probe_an[i]).collect();
    let rmse = (diffs.iter().map(|v| v * v).sum::<f64>() / diffs.len() as f64).sqrt();
    let max_abs = diffs.iter().map(|v| v.abs()).fold(0.0_f64, f64::max);
    let d = lat.interface_m();
    let denom = d / params.eps_lower + (L - d) / params.eps_upper;
    let cap_area = EPS0 / denom * 1e9;
    let mut grid_x_mm = Vec::with_capacity(NX);
    let mut grid_y_mm = Vec::with_capacity(NY);
    for i in 0..NX { grid_x_mm.push(i as f64 * lat.dx * 1e3); }
    for j in 0..NY { grid_y_mm.push(j as f64 * lat.dx * 1e3); }
    // The physical interface is midway between rows k-1 and k. The finite
    // volume/conductance network is linear on each half edge, so the nodal
    // average is the value at that interface; analytic is evaluated directly.
    let interface_mc = 0.5 * (probe_mc[low_row] + probe_mc[high_row]);
    let interface_an = lat.analytic(d);
    let interface_fd = 0.5 * (probe_fd[low_row] + probe_fd[high_row]);
    Ok(MixedBoundaryResult {
        voltage_v: params.voltage_v,
        eps_lower: params.eps_lower,
        eps_upper: params.eps_upper,
        interface_fraction: params.interface_fraction,
        interface_y_mm: d * 1e3,
        walkers,
        max_steps,
        probe_y_mm,
        probe_phi_mc_v: probe_mc,
        probe_phi_analytic_v: probe_an,
        probe_phi_fd_v: probe_fd,
        probe_std_error_v: probe_stderr,
        interface_phi_mc_v: interface_mc,
        interface_phi_analytic_v: interface_an,
        interface_phi_fd_v: interface_fd,
        rmse_mc_v: rmse,
        max_abs_error_mc_v: max_abs,
        truncated_walkers: truncated_total,
        grid_nx: NX,
        grid_ny: NY,
        grid_x_mm,
        grid_y_mm,
        phi_grid_v: phi_fd.into_iter().map(|v| v as f32).collect(),
        fd_iterations: fd_iter,
        fd_residual_v: fd_resid,
        walk_x_mm,
        walk_y_mm,
        walk_offsets,
        capacitance_area_nf_m2: cap_area,
        e_lower_v_m: params.voltage_v / (params.eps_lower * denom),
        e_upper_v_m: params.voltage_v / (params.eps_upper * denom),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn default_mc_profile_agrees_with_the_layered_dielectric_analytic_solution() {
        let p = MixedBoundaryParams::default();
        let r = simulate_mixed_boundary(p).unwrap();
        assert_eq!(r.probe_y_mm.len(), r.probe_phi_mc_v.len());
        assert!(r.interface_phi_analytic_v > 250.0 && r.interface_phi_analytic_v < 265.0);
        assert!((r.interface_phi_mc_v - r.interface_phi_analytic_v).abs() < 0.025 * r.voltage_v, "interface MC {} analytic {}", r.interface_phi_mc_v, r.interface_phi_analytic_v);
        assert!(r.rmse_mc_v < 0.025 * r.voltage_v, "RMSE {}", r.rmse_mc_v);
        assert!(r.max_abs_error_mc_v < 0.07 * r.voltage_v, "max err {}", r.max_abs_error_mc_v);
        assert!(r.probe_std_error_v.iter().all(|v| *v >= 0.0));
        assert!(r.truncated_walkers < r.walkers * r.probe_y_mm.len() / 100);
        assert!((r.probe_phi_mc_v[0]).abs() < 1e-12);
        assert!((r.probe_phi_mc_v[r.probe_mc_len() - 1] - r.voltage_v).abs() < 1e-9);
        assert!(r.probe_phi_fd_v.iter().zip(r.probe_phi_analytic_v.iter()).map(|(a, b)| (a - b).abs()).fold(0.0_f64, f64::max) < 1e-5);
    }
    #[test]
    fn dielectric_contrast_changes_interface_potential_and_capacitance() {
        let p = MixedBoundaryParams::default();
        let a = simulate_mixed_boundary(p).unwrap();
        let b = simulate_mixed_boundary(MixedBoundaryParams { eps_lower: 4.2, eps_upper: 2.3, ..p }).unwrap();
        assert!(a.interface_phi_analytic_v > 200.0);
        assert!(b.interface_phi_analytic_v < a.interface_phi_analytic_v && b.interface_phi_analytic_v > 100.0);
        assert!((a.interface_phi_analytic_v - 253.855).abs() < 1.0);
        assert!((a.capacitance_area_nf_m2 - 1.326).abs() < 0.05, "cap {}", a.capacitance_area_nf_m2);
        let c = simulate_mixed_boundary(MixedBoundaryParams { eps_upper: 8.0, ..p }).unwrap();
        assert!(c.capacitance_area_nf_m2 > a.capacitance_area_nf_m2);
        assert!(a.e_lower_v_m > a.e_upper_v_m);
    }
    #[test]
    fn walk_paths_and_fd_grid_are_finite_and_deterministic() {
        let p = MixedBoundaryParams::default();
        let a = simulate_mixed_boundary(p).unwrap();
        let b = simulate_mixed_boundary(p).unwrap();
        assert_eq!(a.probe_phi_mc_v, b.probe_phi_mc_v);
        assert_eq!(a.walk_x_mm, b.walk_x_mm);
        assert_eq!(a.grid_nx, NX);
        assert_eq!(a.grid_ny, NY);
        assert_eq!(a.phi_grid_v.len(), NX * NY);
        assert!(a.phi_grid_v.iter().all(|v| v.is_finite() && *v >= -1e-3 && *v <= a.voltage_v as f32 + 1e-3));
        assert!(!a.walk_x_mm.is_empty());
        assert_eq!(a.walk_x_mm.len(), a.walk_y_mm.len());
        assert_eq!(a.walk_offsets.len(), 6);
        assert!(a.walk_offsets.iter().all(|v| *v > 0));
        assert!(a.fd_residual_v < 1e-6);
    }
    #[test]
    fn rejects_invalid_parameters() {
        let p = MixedBoundaryParams::default();
        let mut bad = p; bad.eps_lower = 0.5;
        assert!(simulate_mixed_boundary(bad).is_err());
        let mut bad = p; bad.walkers = 1000.5;
        assert!(simulate_mixed_boundary(bad).is_err());
        let mut bad = p; bad.interface_fraction = 0.95;
        assert!(simulate_mixed_boundary(bad).is_err());
    }
    trait ProbeLen { fn probe_mc_len(&self) -> usize; }
    impl ProbeLen for MixedBoundaryResult { fn probe_mc_len(&self) -> usize { self.probe_phi_mc_v.len() } }
}
