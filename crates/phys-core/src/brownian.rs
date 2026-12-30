//! 2-D Brownian motion Monte Carlo for the chapter-0 diffusion module.
//!
//! Each particle follows a discrete random walk with Gaussian increments:
//!   x_{n+1} = x_n + N(0, 2 D dt),   y_{n+1} = y_n + N(0, 2 D dt)
//! so that <r^2(t)> = 4 D t in two dimensions. D is taken from the
//! Stokes-Einstein relation D = k_B T / (6 pi eta r).
//!
//! Units: internal SI (m, s, Pa s). The caller converts lengths to micrometres
//! for display only.

pub const K_B: f64 = 1.380_649e-23;
const STEPS: usize = 160;
const TRACE_PARTICLES: usize = 16;
const TRACE_EVERY: usize = 2;
const MSD_EVERY: usize = 4;
const HIST_BINS: usize = 41;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct BrownianParams {
    pub temp_k: f64,
    pub radius_um: f64,
    pub eta_mpa_s: f64,
    pub particles: u32,
    pub time_s: f64,
    pub seed: u32,
}

impl Default for BrownianParams {
    fn default() -> Self {
        Self {
            temp_k: 300.0,
            radius_um: 0.5,
            eta_mpa_s: 0.89,
            particles: 600,
            time_s: 4.0,
            seed: 2026,
        }
    }
}

#[derive(Debug, Clone)]
pub struct BrownianResult {
    pub d_theory: f64,
    pub d_fit: f64,
    pub r2: f64,
    pub dt: f64,
    pub radius_m: f64,
    pub eta_pa_s: f64,
    pub msd_times: Vec<f64>,
    pub msd_m2: Vec<f64>,
    pub trace_um: Vec<f32>,
    pub trace_particles: usize,
    pub trace_points: usize,
    pub msd_sample_times: Vec<f64>,
    pub hist_centers_um: Vec<f32>,
    pub hist_pdf_per_um: Vec<f32>,
    pub gauss_pdf_per_um: Vec<f32>,
    pub sigma_axis_um: f64,
    pub scan_radius_um: Vec<f32>,
    pub scan_d_um2_s: Vec<f32>,
}

fn validate(p: &BrownianParams) -> Result<(), String> {
    let finite = [p.temp_k, p.radius_um, p.eta_mpa_s, p.time_s]
        .iter()
        .all(|v| v.is_finite());
    if !finite {
        return Err("参数必须为有限数".into());
    }
    if !(200.0..=400.0).contains(&p.temp_k) {
        return Err("温度超出参数范围 200-400 K".into());
    }
    if !(0.05..=10.0).contains(&p.radius_um) {
        return Err("粒子半径超出参数范围 0.05-10 um".into());
    }
    if !(0.1..=10.0).contains(&p.eta_mpa_s) {
        return Err("黏度超出参数范围 0.1-10 mPa s".into());
    }
    if !(10..=100_000).contains(&p.particles) {
        return Err("粒子数超出参数范围 10-100000".into());
    }
    if !(0.1..=60.0).contains(&p.time_s) {
        return Err("时长超出参数范围 0.1-60 s".into());
    }
    if !(1..=9999).contains(&p.seed) {
        return Err("随机数种子超出参数范围 1-9999".into());
    }
    Ok(())
}

/// SplitMix64: small deterministic PRNG so repeated runs are bit-reproducible.
struct SplitMix64(u64);

impl SplitMix64 {
    fn new(seed: u64) -> Self {
        Self(seed)
    }
    fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
    fn uniform(&mut self) -> f64 {
        ((self.next_u64() >> 11) as f64 + 0.5) * (1.0 / (1u64 << 53) as f64)
    }
    /// Standard normal via Box-Muller; guarded against log(0).
    fn normal(&mut self) -> f64 {
        let u1 = self.uniform().max(1e-300);
        let u2 = self.uniform();
        (-2.0 * u1.ln()).sqrt() * (std::f64::consts::TAU * u2).cos()
    }
}

pub fn stokes_einstein_d(temp_k: f64, radius_um: f64, eta_mpa_s: f64) -> f64 {
    let r = radius_um * 1e-6;
    let eta = eta_mpa_s * 1e-3;
    K_B * temp_k / (6.0 * std::f64::consts::PI * eta * r)
}

pub fn simulate_brownian(p: BrownianParams) -> Result<BrownianResult, String> {
    validate(&p)?;
    let d_theory = stokes_einstein_d(p.temp_k, p.radius_um, p.eta_mpa_s);
    let dt = p.time_s / STEPS as f64;
    let sigma_step = (2.0 * d_theory * dt).sqrt();
    let n = p.particles as usize;

    let msd_indices: Vec<usize> = (0..=STEPS).step_by(MSD_EVERY).collect();
    let msd_times: Vec<f64> = msd_indices.iter().map(|&k| k as f64 * dt).collect();
    let mut msd_m2 = vec![0.0_f64; msd_indices.len()];
    let mut trace_um = vec![0.0_f32; TRACE_PARTICLES * (STEPS / TRACE_EVERY + 1) * 2];
    let trace_points = STEPS / TRACE_EVERY + 1;
    let mut final_x = vec![0.0_f64; n];

    let mut rng = SplitMix64::new(p.seed as u64);
    for i in 0..n {
        let mut x = 0.0_f64;
        let mut y = 0.0_f64;
        if i < TRACE_PARTICLES {
            let base = i * trace_points * 2;
            trace_um[base] = 0.0;
            trace_um[base + 1] = 0.0;
        }
        let mut next_msd = 1usize; // index 0 is t=0 with MSD=0
        for step in 1..=STEPS {
            x += sigma_step * rng.normal();
            y += sigma_step * rng.normal();
            if i < TRACE_PARTICLES && step % TRACE_EVERY == 0 {
                let k = step / TRACE_EVERY;
                let base = (i * trace_points + k) * 2;
                trace_um[base] = (x * 1e6) as f32;
                trace_um[base + 1] = (y * 1e6) as f32;
            }
            if next_msd < msd_indices.len() && step == msd_indices[next_msd] {
                msd_m2[next_msd] += x * x + y * y;
                next_msd += 1;
            }
        }
        final_x[i] = x;
    }
    for v in &mut msd_m2 {
        *v /= n as f64;
    }

    // Through-origin fit: MSD(t) = 4 D t.
    let mut num = 0.0_f64;
    let mut den = 0.0_f64;
    for (t, m) in msd_times.iter().zip(msd_m2.iter()) {
        num += t * m;
        den += t * t;
    }
    let d_fit = if den > 0.0 { num / den / 4.0 } else { 0.0 };

    // R^2 of MSD against the fitted line.
    let mean_m = msd_m2.iter().sum::<f64>() / msd_m2.len() as f64;
    let ss_tot: f64 = msd_m2.iter().map(|m| (m - mean_m).powi(2)).sum();
    let ss_res: f64 = msd_times
        .iter()
        .zip(msd_m2.iter())
        .map(|(t, m)| (m - 4.0 * d_fit * t).powi(2))
        .sum();
    let r2 = if ss_tot > 0.0 {
        1.0 - ss_res / ss_tot
    } else {
        1.0
    };

    // Histogram of final x displacement, expressed as probability density per um.
    let sigma_axis = (2.0 * d_theory * p.time_s).sqrt();
    let span_sigma = 3.5;
    let bin_w = 2.0 * span_sigma * sigma_axis * 1e6 / HIST_BINS as f64;
    let mut counts = vec![0u32; HIST_BINS];
    for &x in &final_x {
        let xu = x * 1e6;
        let idx = ((xu / bin_w) + HIST_BINS as f64 / 2.0).floor() as isize;
        if idx >= 0 && (idx as usize) < HIST_BINS {
            counts[idx as usize] += 1;
        }
    }
    let mut hist_centers_um = vec![0.0_f32; HIST_BINS];
    let mut hist_pdf = vec![0.0_f32; HIST_BINS];
    let mut gauss_pdf = vec![0.0_f32; HIST_BINS];
    let sig_um = sigma_axis * 1e6;
    for i in 0..HIST_BINS {
        let c = (-(HIST_BINS as f64) / 2.0 + i as f64 + 0.5) * bin_w;
        hist_centers_um[i] = c as f32;
        hist_pdf[i] = (counts[i] as f64 / (n as f64 * bin_w)) as f32;
        let g = (-(c * c) / (2.0 * sig_um * sig_um)).exp() / (sig_um * (std::f64::consts::TAU).sqrt());
        gauss_pdf[i] = g as f32;
    }

    // D(radius) scan at the current temperature and viscosity for the linked chart.
    let scan_n = 48;
    let mut scan_radius_um = Vec::with_capacity(scan_n);
    let mut scan_d_um2_s = Vec::with_capacity(scan_n);
    for i in 0..scan_n {
        let r = 0.1 + (2.0 - 0.1) * i as f64 / (scan_n - 1) as f64;
        scan_radius_um.push(r as f32);
        scan_d_um2_s.push((stokes_einstein_d(p.temp_k, r, p.eta_mpa_s) * 1e12) as f32);
    }

    Ok(BrownianResult {
        d_theory,
        d_fit,
        r2,
        dt,
        radius_m: p.radius_um * 1e-6,
        eta_pa_s: p.eta_mpa_s * 1e-3,
        msd_times: msd_times.clone(),
        msd_m2,
        trace_um,
        trace_particles: TRACE_PARTICLES,
        trace_points,
        msd_sample_times: msd_times.clone(),
        hist_centers_um,
        hist_pdf_per_um: hist_pdf,
        gauss_pdf_per_um: gauss_pdf,
        sigma_axis_um: sig_um,
        scan_radius_um,
        scan_d_um2_s,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn einstein_relation_scaling() {
        let d1 = stokes_einstein_d(300.0, 0.5, 0.89);
        let d2 = stokes_einstein_d(600.0, 0.5, 0.89);
        let d3 = stokes_einstein_d(300.0, 1.0, 0.89);
        assert!(d1 > 0.0);
        assert!((d2 / d1 - 2.0).abs() < 1e-12);
        assert!((d3 / d1 - 0.5).abs() < 1e-12);
    }

    #[test]
    fn msd_slope_matches_theory() {
        let p = BrownianParams {
            particles: 4000,
            time_s: 4.0,
            ..Default::default()
        };
        let r = simulate_brownian(p).unwrap();
        let rel = (r.d_fit - r.d_theory).abs() / r.d_theory;
        assert!(rel < 0.08, "D_fit rel error = {rel}");
        assert!(r.r2 > 0.999, "r2 = {}", r.r2);
        assert_eq!(r.msd_m2[0], 0.0);
    }

    #[test]
    fn deterministic_for_same_params() {
        let p = BrownianParams::default();
        let a = simulate_brownian(p).unwrap();
        let b = simulate_brownian(p).unwrap();
        assert_eq!(a.d_fit.to_bits(), b.d_fit.to_bits());
        assert_eq!(a.trace_um, b.trace_um);
    }

    #[test]
    fn rejects_bad_parameters() {
        assert!(simulate_brownian(BrownianParams { particles: 0, ..Default::default() }).is_err());
        assert!(simulate_brownian(BrownianParams { temp_k: f64::NAN, ..Default::default() }).is_err());
        assert!(simulate_brownian(BrownianParams { radius_um: -1.0, ..Default::default() }).is_err());
    }
}
