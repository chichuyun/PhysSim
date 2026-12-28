//! Chapter 3 (M2.2): energy equipartition and ideal-gas heat capacities.

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct EquipartitionParams {
    pub temp_k: f64,
    pub dof: f64,
    pub molecules: f64,
    pub moles: f64,
}

impl Default for EquipartitionParams {
    fn default() -> Self {
        Self { temp_k: 300.0, dof: 5.0, molecules: 4000.0, moles: 1.0 }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct EquipartitionResult {
    pub temp_k: f64,
    pub dof: usize,
    pub molecules: usize,
    pub moles: f64,
    pub mean_energy_kt_theory: f64,
    pub mean_energy_kt_mc: f64,
    pub mean_rel_error: f64,
    pub variance_kt_theory: f64,
    pub variance_kt_mc: f64,
    pub energy_bins_kt: Vec<f64>,
    pub pdf_mc: Vec<f64>,
    pub pdf_theory: Vec<f64>,
    pub running_n: Vec<f64>,
    pub running_mean_kt: Vec<f64>,
    pub cv_molar: f64,
    pub cp_molar: f64,
    pub gamma: f64,
    pub cv_mc_molar: f64,
    pub u_molar_j: f64,
    pub u_total_j: f64,
}

impl EquipartitionParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.temp_k.is_finite() || !(100.0..=2000.0).contains(&self.temp_k) {
            return Err(SimError::InvalidParam("temp_k must be in [100, 2000]"));
        }
        if !self.dof.is_finite() || !(3.0..=10.0).contains(&self.dof) || (self.dof - self.dof.round()).abs() > 1e-9 {
            return Err(SimError::InvalidParam("dof must be an integer in [3, 10]"));
        }
        if !self.molecules.is_finite() || !(500.0..=20000.0).contains(&self.molecules)
            || (self.molecules - self.molecules.round()).abs() > 1e-9
        {
            return Err(SimError::InvalidParam("molecules must be an integer in [500, 20000]"));
        }
        if !self.moles.is_finite() || !(0.1..=5.0).contains(&self.moles) {
            return Err(SimError::InvalidParam("moles must be in [0.1, 5]"));
        }
        Ok(())
    }
}

const R: f64 = 8.314462618;

fn next_u64(state: &mut u64) -> u64 {
    let mut x = *state;
    x ^= x << 13;
    x ^= x >> 7;
    x ^= x << 17;
    *state = x;
    x
}

fn rand_unit(state: &mut u64) -> f64 {
    ((next_u64(state) >> 11) as f64 + 0.5) / ((1_u64 << 53) as f64)
}

fn gaussian(state: &mut u64) -> f64 {
    let u1 = rand_unit(state);
    let u2 = rand_unit(state);
    (-2.0 * u1.ln()).sqrt() * (std::f64::consts::TAU * u2).cos()
}

fn gamma_for_dof(dof: usize) -> f64 {
    let fact = |n: usize| -> f64 { (1..=n).fold(1.0, |a, v| a * v as f64) };
    if dof % 2 == 0 {
        fact(dof / 2 - 1)
    } else {
        let m = (dof - 1) / 2;
        fact(2 * m) / (4_f64.powi(m as i32) * fact(m)) * std::f64::consts::PI.sqrt()
    }
}

pub fn simulate_equipartition(params: EquipartitionParams) -> Result<EquipartitionResult, SimError> {
    params.validate()?;
    let dof = params.dof.round() as usize;
    let n = params.molecules.round() as usize;
    let mut state = 0x9e3779b97f4a7c15_u64 ^ (dof as u64).rotate_left(17) ^ (n as u64).rotate_left(37) ^ params.temp_k.to_bits();
    let mut energies = Vec::with_capacity(n);
    let mut sum = 0.0;
    let mut sum2 = 0.0;
    let mut running_n = Vec::new();
    let mut running_mean_kt = Vec::new();
    let stride = (n / 200).max(1);
    for i in 0..n {
        let mut chi = 0.0;
        for _ in 0..dof {
            let z = gaussian(&mut state);
            chi += z * z;
        }
        let e = 0.5 * chi;
        energies.push(e);
        sum += e;
        sum2 += e * e;
        if (i + 1) % stride == 0 || i == n - 1 {
            running_n.push((i + 1) as f64);
            running_mean_kt.push(sum / (i + 1) as f64);
        }
    }
    let mean = sum / n as f64;
    let variance = (sum2 / n as f64 - mean * mean).max(0.0);
    let nb = 60_usize;
    let xmax = dof as f64 + 6.5 * (2.0 * dof as f64).sqrt();
    let dx = xmax / nb as f64;
    let mut counts = vec![0_usize; nb];
    for &e in &energies {
        let bi = ((e / dx).floor() as usize).min(nb - 1);
        counts[bi] += 1;
    }
    let gamma = gamma_for_dof(dof);
    let mut energy_bins_kt = Vec::with_capacity(nb);
    let mut pdf_mc = Vec::with_capacity(nb);
    let mut pdf_theory = Vec::with_capacity(nb);
    for j in 0..nb {
        let x = (j as f64 + 0.5) * dx;
        energy_bins_kt.push(x);
        pdf_mc.push(counts[j] as f64 / (n as f64 * dx));
        let nu = dof as f64;
        pdf_theory.push(x.powf(nu / 2.0 - 1.0) * (-x).exp() / gamma);
    }
    let mean_theory = 0.5 * dof as f64;
    let cv = 0.5 * dof as f64 * R;
    let cp = cv + R;
    Ok(EquipartitionResult {
        temp_k: params.temp_k,
        dof,
        molecules: n,
        moles: params.moles,
        mean_energy_kt_theory: mean_theory,
        mean_energy_kt_mc: mean,
        mean_rel_error: (mean - mean_theory).abs() / mean_theory,
        variance_kt_theory: 0.5 * dof as f64,
        variance_kt_mc: variance,
        energy_bins_kt,
        pdf_mc,
        pdf_theory,
        running_n,
        running_mean_kt,
        cv_molar: cv,
        cp_molar: cp,
        gamma: cp / cv,
        cv_mc_molar: R * mean,
        u_molar_j: mean_theory * R * params.temp_k,
        u_total_j: mean_theory * R * params.temp_k * params.moles,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classical_heat_capacities_follow_the_quadratic_dof_count() {
        let r = simulate_equipartition(EquipartitionParams::default()).unwrap();
        assert!((r.cv_molar - 2.5 * 8.314462618).abs() < 1e-12);
        assert!((r.cp_molar - r.cv_molar - 8.314462618).abs() < 1e-12);
        assert!((r.gamma - 1.4).abs() < 1e-12);
        assert!((r.u_molar_j - 2.5 * 8.314462618 * 300.0).abs() < 1e-9);
        assert!((r.u_total_j - r.u_molar_j * r.moles).abs() < 1e-9);
    }

    #[test]
    fn monte_carlo_mean_is_close_to_equipartition_and_deterministic() {
        let a = simulate_equipartition(EquipartitionParams::default()).unwrap();
        let b = simulate_equipartition(EquipartitionParams::default()).unwrap();
        assert_eq!(a.mean_energy_kt_mc, b.mean_energy_kt_mc);
        assert!(a.mean_rel_error < 0.04, "mean rel error {}", a.mean_rel_error);
        assert!((a.mean_energy_kt_mc - 2.5).abs() < 0.1);
        assert!((a.variance_kt_mc - a.variance_kt_theory).abs() < 0.8, "variance {}", a.variance_kt_mc);
        assert!((a.cv_mc_molar / a.cv_molar - 1.0).abs() < 0.04);
        assert_eq!(a.pdf_mc.len(), a.energy_bins_kt.len());
    }

    #[test]
    fn energy_distribution_pdf_is_normalized_and_nonnegative() {
        let r = simulate_equipartition(EquipartitionParams::default()).unwrap();
        let dx = r.energy_bins_kt[1] - r.energy_bins_kt[0];
        let integral: f64 = r.pdf_theory.iter().sum::<f64>() * dx;
        assert!((integral - 1.0).abs() < 2e-3, "theory integral {integral}");
        let mc: f64 = r.pdf_mc.iter().sum::<f64>() * dx;
        assert!((mc - 1.0).abs() < 1e-6, "MC integral {mc}");
        assert!(r.pdf_theory.iter().all(|v| *v >= 0.0));
        assert!(r.running_mean_kt.last().unwrap() == &r.mean_energy_kt_mc);
    }

    #[test]
    fn more_active_dof_increases_capacity_and_lowers_gamma() {
        let mono = simulate_equipartition(EquipartitionParams { dof: 3.0, molecules: 1000.0, ..EquipartitionParams::default() }).unwrap();
        let di = simulate_equipartition(EquipartitionParams { dof: 5.0, molecules: 1000.0, ..EquipartitionParams::default() }).unwrap();
        assert!(di.cv_molar > mono.cv_molar);
        assert!(di.gamma < mono.gamma);
        assert!((mono.gamma - 5.0 / 3.0).abs() < 1e-12);
        let mut bad = EquipartitionParams::default();
        bad.dof = 4.5;
        assert!(simulate_equipartition(bad).is_err());
    }
}
