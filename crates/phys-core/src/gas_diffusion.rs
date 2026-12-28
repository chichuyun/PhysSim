//! Chapter 3 (M2.2): 3-D random-flight diffusion of nitrogen molecules.

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct GasDiffusionParams {
    pub temp_k: f64,
    pub pressure_kpa: f64,
    pub diameter_nm: f64,
    pub particles: f64,
    pub steps: f64,
}

impl Default for GasDiffusionParams {
    fn default() -> Self {
        Self { temp_k: 300.0, pressure_kpa: 101.325, diameter_nm: 0.364, particles: 800.0, steps: 800.0 }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct GasDiffusionResult {
    pub d_theory: f64,
    pub d_fit: f64,
    pub rel_error: f64,
    pub r2: f64,
    pub lambda_m: f64,
    pub vbar_m_s: f64,
    pub tau_s: f64,
    pub t_end_s: f64,
    pub msd_times_s: Vec<f64>,
    pub msd_m2: Vec<f64>,
    pub theory_msd_m2: Vec<f64>,
    pub hist_centers_um: Vec<f64>,
    pub hist_pdf_per_um: Vec<f64>,
    pub gauss_pdf_per_um: Vec<f64>,
    pub traj_x_um: Vec<f32>,
    pub traj_y_um: Vec<f32>,
    pub traj_particles: usize,
    pub traj_points: usize,
    pub particles: usize,
    pub steps: usize,
}

impl GasDiffusionParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.temp_k.is_finite() || !(200.0..=800.0).contains(&self.temp_k) {
            return Err(SimError::InvalidParam("temp_k must be in [200, 800]"));
        }
        if !self.pressure_kpa.is_finite() || !(1.0..=300.0).contains(&self.pressure_kpa) {
            return Err(SimError::InvalidParam("pressure_kpa must be in [1, 300]"));
        }
        if !self.diameter_nm.is_finite() || !(0.1..=1.0).contains(&self.diameter_nm) {
            return Err(SimError::InvalidParam("diameter_nm must be in [0.1, 1]"));
        }
        if !self.particles.is_finite() || !(100.0..=1500.0).contains(&self.particles)
            || (self.particles - self.particles.round()).abs() > 1e-9
        {
            return Err(SimError::InvalidParam("particles must be an integer in [100, 1500]"));
        }
        if !self.steps.is_finite() || !(100.0..=2000.0).contains(&self.steps)
            || (self.steps - self.steps.round()).abs() > 1e-9
        {
            return Err(SimError::InvalidParam("steps must be an integer in [100, 2000]"));
        }
        Ok(())
    }
}

const R: f64 = 8.314462618;
const KB: f64 = 1.380649e-23;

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

pub fn simulate_gas_diffusion(params: GasDiffusionParams) -> Result<GasDiffusionResult, SimError> {
    params.validate()?;
    let n = params.particles.round() as usize;
    let steps = params.steps.round() as usize;
    let m_molar = 0.028_f64;
    let p = params.pressure_kpa * 1000.0;
    let d = params.diameter_nm * 1e-9;
    let lambda = KB * params.temp_k / (2.0_f64.sqrt() * std::f64::consts::PI * d * d * p);
    let vbar = (8.0 * R * params.temp_k / (std::f64::consts::PI * m_molar)).sqrt();
    let tau = lambda / vbar;
    let d_theory = vbar * lambda / 3.0;
    let mut state = 0x13198a2e03707344_u64 ^ params.temp_k.to_bits().rotate_left(5) ^ params.pressure_kpa.to_bits().rotate_left(23) ^ params.diameter_nm.to_bits().rotate_left(41) ^ (n as u64).rotate_left(11) ^ (steps as u64).rotate_left(31);
    let mut x = vec![0.0_f64; n];
    let mut y = vec![0.0_f64; n];
    let mut z = vec![0.0_f64; n];
    const TP: usize = 24;
    const SAMPLES: usize = 81;
    let sample_steps: Vec<usize> = (0..SAMPLES).map(|j| steps * j / (SAMPLES - 1)).collect();
    let mut msd_times_s = Vec::with_capacity(SAMPLES);
    let mut msd_m2 = Vec::with_capacity(SAMPLES);
    let mut traj_x_um = vec![0.0_f32; TP * SAMPLES];
    let mut traj_y_um = vec![0.0_f32; TP * SAMPLES];
    msd_times_s.push(0.0);
    msd_m2.push(0.0);
    let mut next_sample = 1_usize;
    for step in 1..=steps {
        for i in 0..n {
            let s = -lambda * (1.0 - rand_unit(&mut state)).ln();
            let zdir = 2.0 * rand_unit(&mut state) - 1.0;
            let phi = std::f64::consts::TAU * rand_unit(&mut state);
            let rho = (1.0 - zdir * zdir).max(0.0).sqrt();
            x[i] += s * rho * phi.cos();
            y[i] += s * rho * phi.sin();
            z[i] += s * zdir;
        }
        if next_sample < SAMPLES && step == sample_steps[next_sample] {
            let msd = x.iter().zip(y.iter()).zip(z.iter()).map(|((a, b), c)| a * a + b * b + c * c).sum::<f64>() / n as f64;
            msd_m2.push(msd);
            msd_times_s.push(step as f64 * tau);
            for i in 0..TP {
                traj_x_um[i * SAMPLES + next_sample] = (x[i] * 1e6) as f32;
                traj_y_um[i * SAMPLES + next_sample] = (y[i] * 1e6) as f32;
            }
            next_sample += 1;
        }
    }
    let theory_msd_m2: Vec<f64> = msd_times_s.iter().map(|t| 6.0 * d_theory * t).collect();
    let ns = msd_times_s.len() as f64;
    let st: f64 = msd_times_s.iter().sum();
    let sy: f64 = msd_m2.iter().sum();
    let stt: f64 = msd_times_s.iter().map(|t| t * t).sum();
    let sty: f64 = msd_times_s.iter().zip(msd_m2.iter()).map(|(t, y)| t * y).sum();
    let slope = (ns * sty - st * sy) / (ns * stt - st * st).max(1e-300);
    let intercept = (sy - slope * st) / ns;
    let ss_tot: f64 = msd_m2.iter().map(|y| (y - sy / ns).powi(2)).sum();
    let ss_res: f64 = msd_times_s.iter().zip(msd_m2.iter()).map(|(t, y)| (y - (intercept + slope * t)).powi(2)).sum();
    let r2 = 1.0 - ss_res / ss_tot.max(1e-300);
    let d_fit = slope / 6.0;
    let sigma_x = lambda * (2.0 * steps as f64 / 3.0).sqrt() * 1e6;
    const NB: usize = 31;
    let xmax = 3.5 * sigma_x;
    let dx_um = 2.0 * xmax / NB as f64;
    let mut counts = vec![0_usize; NB];
    for &xi in &x {
        let xu = xi * 1e6;
        let bi = (((xu + xmax) / dx_um).floor() as isize).clamp(0, NB as isize - 1) as usize;
        counts[bi] += 1;
    }
    let mut hist_centers_um = Vec::with_capacity(NB);
    let mut hist_pdf_per_um = Vec::with_capacity(NB);
    let mut gauss_pdf_per_um = Vec::with_capacity(NB);
    for j in 0..NB {
        let c = -xmax + (j as f64 + 0.5) * dx_um;
        hist_centers_um.push(c);
        hist_pdf_per_um.push(counts[j] as f64 / (n as f64 * dx_um));
        gauss_pdf_per_um.push((-0.5 * (c / sigma_x).powi(2)).exp() / (sigma_x * std::f64::consts::TAU.sqrt()));
    }
    Ok(GasDiffusionResult {
        d_theory,
        d_fit,
        rel_error: (d_fit - d_theory).abs() / d_theory,
        r2,
        lambda_m: lambda,
        vbar_m_s: vbar,
        tau_s: tau,
        t_end_s: steps as f64 * tau,
        msd_times_s,
        msd_m2,
        theory_msd_m2,
        hist_centers_um,
        hist_pdf_per_um,
        gauss_pdf_per_um,
        traj_x_um,
        traj_y_um,
        traj_particles: TP,
        traj_points: SAMPLES,
        particles: n,
        steps,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn default_random_flights_recover_einstein_diffusion() {
        let r = simulate_gas_diffusion(GasDiffusionParams::default()).unwrap();
        assert!(r.d_fit > 0.0 && r.d_theory > 0.0);
        assert!(r.rel_error < 0.08, "D fit {} theory {} rel {}", r.d_fit, r.d_theory, r.rel_error);
        assert!(r.r2 > 0.995, "R2 {}", r.r2);
        assert!((r.lambda_m * 1e9 - 67.0).abs() < 10.0, "lambda_nm {}", r.lambda_m * 1e9);
        assert!((r.vbar_m_s - 475.0).abs() < 15.0, "vbar {}", r.vbar_m_s);
        assert!((r.t_end_s - r.steps as f64 * r.tau_s).abs() < 1e-22);
        assert_eq!(r.msd_times_s.len(), r.msd_m2.len());
        assert_eq!(r.theory_msd_m2.len(), r.msd_m2.len());
        assert_eq!(r.traj_x_um.len(), r.traj_particles * r.traj_points);
    }
    #[test]
    fn pressure_and_diameter_change_theory_as_expected() {
        let p = GasDiffusionParams::default();
        let a = simulate_gas_diffusion(p).unwrap();
        let b = simulate_gas_diffusion(GasDiffusionParams { pressure_kpa: p.pressure_kpa * 2.0, ..p }).unwrap();
        let c = simulate_gas_diffusion(GasDiffusionParams { diameter_nm: p.diameter_nm * 2.0, ..p }).unwrap();
        assert!((b.d_theory / a.d_theory - 0.5).abs() < 1e-12);
        assert!((c.d_theory / a.d_theory - 0.25).abs() < 1e-12);
        assert!((b.lambda_m / a.lambda_m - 0.5).abs() < 1e-12);
    }
    #[test]
    fn displacement_histogram_is_normalized_and_symmetric_and_seed_is_fixed() {
        let a = simulate_gas_diffusion(GasDiffusionParams::default()).unwrap();
        let b = simulate_gas_diffusion(GasDiffusionParams::default()).unwrap();
        assert_eq!(a.traj_x_um, b.traj_x_um);
        assert_eq!(a.msd_m2, b.msd_m2);
        let dx = a.hist_centers_um[1] - a.hist_centers_um[0];
        let im: f64 = a.hist_pdf_per_um.iter().sum::<f64>() * dx;
        let it: f64 = a.gauss_pdf_per_um.iter().sum::<f64>() * dx;
        assert!((im - 1.0).abs() < 1e-6, "hist integral {im}");
        assert!((it - 1.0).abs() < 1e-3, "gauss integral {it}");
        let mean: f64 = a.hist_centers_um.iter().zip(a.hist_pdf_per_um.iter()).map(|(x, p)| x * p * dx).sum();
        assert!(mean.abs() < 0.1, "hist mean {mean} um");
    }
    #[test]
    fn rejects_bad_parameters() {
        let mut p = GasDiffusionParams::default();
        p.temp_k = 50.0;
        assert!(simulate_gas_diffusion(p).is_err());
        let mut p = GasDiffusionParams::default();
        p.particles = 10.0;
        assert!(simulate_gas_diffusion(p).is_err());
    }
}
