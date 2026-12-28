//! Chapter 3 (M2.2): collision frequency and mean free path (analytic + Monte Carlo).

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MeanFreePathParams {
    pub diameter_nm: f64,
    pub pressure_kpa: f64,
    pub temp_k: f64,
    pub molar_mass_g: f64,
    pub samples: f64,
}

impl Default for MeanFreePathParams {
    fn default() -> Self {
        Self { diameter_nm: 0.37, pressure_kpa: 101.325, temp_k: 300.0, molar_mass_g: 28.97, samples: 8000.0 }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct MeanFreePathResult {
    pub diameter_nm: f64,
    pub pressure_kpa: f64,
    pub temp_k: f64,
    pub molar_mass_g: f64,
    pub samples: usize,
    pub number_density_m3: f64,
    pub sigma_m2: f64,
    pub vbar_m_s: f64,
    pub gbar_m_s: f64,
    pub collision_frequency_s: f64,
    pub mean_free_path_m: f64,
    pub mean_free_time_s: f64,
    pub gbar_mc_m_s: f64,
    pub g_rel_error: f64,
    pub lambda_mc_m: f64,
    pub lambda_rel_error: f64,
    pub bins_m_s: Vec<f64>,
    pub rel_pdf_mc: Vec<f64>,
    pub rel_pdf_theory: Vec<f64>,
    pub scan_p_kpa: Vec<f64>,
    pub scan_lambda_m: Vec<f64>,
}

impl MeanFreePathParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.diameter_nm.is_finite() || !(0.1..=2.0).contains(&self.diameter_nm) {
            return Err(SimError::InvalidParam("diameter_nm must be in [0.1, 2]"));
        }
        if !self.pressure_kpa.is_finite() || !(1.0..=500.0).contains(&self.pressure_kpa) {
            return Err(SimError::InvalidParam("pressure_kpa must be in [1, 500]"));
        }
        if !self.temp_k.is_finite() || !(100.0..=1500.0).contains(&self.temp_k) {
            return Err(SimError::InvalidParam("temp_k must be in [100, 1500]"));
        }
        if !self.molar_mass_g.is_finite() || !(1.0..=200.0).contains(&self.molar_mass_g) {
            return Err(SimError::InvalidParam("molar_mass_g must be in [1, 200]"));
        }
        if !self.samples.is_finite() || !(500.0..=50000.0).contains(&self.samples)
            || (self.samples - self.samples.round()).abs() > 1e-9
        {
            return Err(SimError::InvalidParam("samples must be an integer in [500, 50000]"));
        }
        Ok(())
    }
}

const R: f64 = 8.314462618;
const KB: f64 = 1.380649e-23;
const NA: f64 = 6.02214076e23;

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

pub fn simulate_mean_free_path(params: MeanFreePathParams) -> Result<MeanFreePathResult, SimError> {
    params.validate()?;
    let p = params.pressure_kpa * 1000.0;
    let m = params.molar_mass_g * 1e-3 / NA;
    let sigma = std::f64::consts::PI * (params.diameter_nm * 1e-9).powi(2);
    let n = p / (KB * params.temp_k);
    let vbar = (8.0 * R * params.temp_k / (std::f64::consts::PI * params.molar_mass_g * 1e-3)).sqrt();
    let gbar = 2.0_f64.sqrt() * vbar;
    let z = sigma * gbar * n;
    let lambda = vbar / z;
    let ns = params.samples.round() as usize;
    let mut state = 0x243f6a8885a308d3_u64 ^ params.temp_k.to_bits().rotate_left(13) ^ params.diameter_nm.to_bits().rotate_left(29) ^ params.pressure_kpa.to_bits().rotate_left(47) ^ params.molar_mass_g.to_bits().rotate_left(7);
    let sigma_rel = (2.0 * KB * params.temp_k / m).sqrt();
    let mut gs = Vec::with_capacity(ns);
    let mut sum = 0.0;
    for _ in 0..ns {
        let gx = gaussian(&mut state);
        let gy = gaussian(&mut state);
        let gz = gaussian(&mut state);
        let g = sigma_rel * (gx * gx + gy * gy + gz * gz).sqrt();
        gs.push(g);
        sum += g;
    }
    let gmc = sum / ns as f64;
    let z_mc = sigma * gmc * n;
    let lambda_mc = vbar / z_mc;
    let nb = 40_usize;
    let xmax = 5.0 * sigma_rel;
    let dx = xmax / nb as f64;
    let mut counts = vec![0_usize; nb];
    for &g in &gs {
        let bi = ((g / dx).floor() as usize).min(nb - 1);
        counts[bi] += 1;
    }
    let mut bins = Vec::with_capacity(nb);
    let mut rel_pdf_mc = Vec::with_capacity(nb);
    let mut rel_pdf_theory = Vec::with_capacity(nb);
    let norm = 4.0 * std::f64::consts::PI / (2.0 * std::f64::consts::PI * sigma_rel * sigma_rel).powf(1.5);
    for j in 0..nb {
        let x = (j as f64 + 0.5) * dx;
        bins.push(x);
        rel_pdf_mc.push(counts[j] as f64 / (ns as f64 * dx));
        rel_pdf_theory.push(norm * x * x * (-x * x / (2.0 * sigma_rel * sigma_rel)).exp());
    }
    let scan_p_kpa: Vec<f64> = (0..=24).map(|i| 1.0 + 199.0 * i as f64 / 24.0).collect();
    let scan_lambda_m = scan_p_kpa.iter().map(|pk| KB * params.temp_k / (2.0_f64.sqrt() * sigma * pk * 1000.0)).collect();
    Ok(MeanFreePathResult {
        diameter_nm: params.diameter_nm,
        pressure_kpa: params.pressure_kpa,
        temp_k: params.temp_k,
        molar_mass_g: params.molar_mass_g,
        samples: ns,
        number_density_m3: n,
        sigma_m2: sigma,
        vbar_m_s: vbar,
        gbar_m_s: gbar,
        collision_frequency_s: z,
        mean_free_path_m: lambda,
        mean_free_time_s: 1.0 / z,
        gbar_mc_m_s: gmc,
        g_rel_error: (gmc - gbar).abs() / gbar,
        lambda_mc_m: lambda_mc,
        lambda_rel_error: (lambda_mc - lambda).abs() / lambda,
        bins_m_s: bins,
        rel_pdf_mc,
        rel_pdf_theory,
        scan_p_kpa,
        scan_lambda_m,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn air_at_room_temperature_has_expected_scales() {
        let r = simulate_mean_free_path(MeanFreePathParams::default()).unwrap();
        assert!(r.mean_free_path_m > 55e-9 && r.mean_free_path_m < 80e-9, "lambda {}", r.mean_free_path_m);
        assert!(r.vbar_m_s > 450.0 && r.vbar_m_s < 490.0, "vbar {}", r.vbar_m_s);
        assert!(r.gbar_m_s / r.vbar_m_s - 2.0_f64.sqrt() < 1e-12);
        assert!((r.vbar_m_s / r.collision_frequency_s - r.mean_free_path_m).abs() < 1e-20);
        assert!(r.g_rel_error < 0.02, "g MC error {}", r.g_rel_error);
        assert!(r.lambda_rel_error < 0.02, "lambda MC error {}", r.lambda_rel_error);
    }

    #[test]
    fn pressure_and_diameter_scaling_are_exact_in_theory() {
        let p = MeanFreePathParams::default();
        let a = simulate_mean_free_path(p).unwrap();
        let b = simulate_mean_free_path(MeanFreePathParams { pressure_kpa: p.pressure_kpa * 2.0, ..p }).unwrap();
        assert!((b.mean_free_path_m - a.mean_free_path_m / 2.0).abs() < 1e-15);
        assert!((b.number_density_m3 - a.number_density_m3 * 2.0).abs() < 1e12);
        let c = simulate_mean_free_path(MeanFreePathParams { diameter_nm: p.diameter_nm * 2.0, ..p }).unwrap();
        assert!((c.mean_free_path_m - a.mean_free_path_m / 4.0).abs() < 1e-15);
    }

    #[test]
    fn relative_speed_histograms_are_normalized_and_reproducible() {
        let a = simulate_mean_free_path(MeanFreePathParams::default()).unwrap();
        let b = simulate_mean_free_path(MeanFreePathParams::default()).unwrap();
        assert_eq!(a.rel_pdf_mc, b.rel_pdf_mc);
        let dx = a.bins_m_s[1] - a.bins_m_s[0];
        let im: f64 = a.rel_pdf_mc.iter().sum::<f64>() * dx;
        let it: f64 = a.rel_pdf_theory.iter().sum::<f64>() * dx;
        assert!((im - 1.0).abs() < 1e-6, "MC integral {im}");
        assert!((it - 1.0).abs() < 2e-3, "theory integral {it}");
        assert_eq!(a.scan_p_kpa.len(), a.scan_lambda_m.len());
        assert!(a.scan_lambda_m[0] > a.scan_lambda_m[a.scan_lambda_m.len() - 1]);
    }

    #[test]
    fn rejects_impossible_inputs() {
        let mut p = MeanFreePathParams::default();
        p.diameter_nm = 0.0;
        assert!(simulate_mean_free_path(p).is_err());
        let mut p = MeanFreePathParams::default();
        p.samples = 10.0;
        assert!(simulate_mean_free_path(p).is_err());
    }
}
