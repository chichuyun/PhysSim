//! Four-step phase-shifting interferometry: synthetic fringe frames -> wrapped
//! phase -> unwrapped phase.
//!
//! Synthetic surface phase (rad):
//!   phi(x,y) = 2 pi [ a (x^2 + y^2) + b exp(-((x-xc)^2+(y-yc)^2)/(2 s^2)) ]
//! Four frames: I_k = 1 + 0.8 cos(phi + k pi/2) + noise, k = 0..3.
//! Retrieval: phi_w = atan2(I3 - I1, I0 - I2) (mod 2 pi), then row/column unwrap.
//! Grid: 96 x 96 over [-1,1]^2.

pub const GRID_N: usize = 96;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct PhaseShiftParams {
    pub defocus_waves: f64,
    pub bump_waves: f64,
    pub bump_width: f64,
    pub noise: f64,
}

impl Default for PhaseShiftParams {
    fn default() -> Self {
        Self {
            defocus_waves: 1.5,
            bump_waves: 0.8,
            bump_width: 0.20,
            noise: 0.03,
        }
    }
}

#[derive(Debug, Clone)]
pub struct PhaseShiftResult {
    pub n: usize,
    pub fringe_frames: Vec<f32>,
    pub wrapped: Vec<f32>,
    pub unwrapped: Vec<f32>,
    pub truth_aligned: Vec<f32>,
    pub profile_truth: Vec<f32>,
    pub profile_retrieved: Vec<f32>,
    pub error_rms: f64,
    pub error_max: f64,
    pub scan_noise: Vec<f32>,
    pub scan_rmse: Vec<f32>,
}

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
    fn normal(&mut self) -> f64 {
        let u1 = self.uniform().max(1e-300);
        let u2 = self.uniform();
        (-2.0 * u1.ln()).sqrt() * (std::f64::consts::TAU * u2).cos()
    }
}

fn validate(p: &PhaseShiftParams) -> Result<(), String> {
    let vals = [p.defocus_waves, p.bump_waves, p.bump_width, p.noise];
    if !vals.iter().all(|v| v.is_finite()) {
        return Err("参数必须为有限数".into());
    }
    if !(0.0..=3.0).contains(&p.defocus_waves) {
        return Err("离焦系数超出范围 0-3 wave".into());
    }
    if !(0.0..=2.0).contains(&p.bump_waves) {
        return Err("局部形变超出范围 0-2 wave".into());
    }
    if !(0.08..=0.45).contains(&p.bump_width) {
        return Err("形变宽度超出范围 0.08-0.45".into());
    }
    if !(0.0..=0.2).contains(&p.noise) {
        return Err("噪声水平超出范围 0-0.2".into());
    }
    Ok(())
}

pub fn truth_phase(n: usize, defocus: f64, bump: f64, width: f64) -> Vec<f64> {
    let mut out = Vec::with_capacity(n * n);
    let xc = 0.18_f64;
    let yc = -0.12_f64;
    for iy in 0..n {
        let y = -1.0 + 2.0 * iy as f64 / (n - 1) as f64;
        for ix in 0..n {
            let x = -1.0 + 2.0 * ix as f64 / (n - 1) as f64;
            let r2 = x * x + y * y;
            let u = (x - xc) / width;
            let v = (y - yc) / width;
            let bump_term = bump * (-0.5 * (u * u + v * v)).exp();
            let phi = std::f64::consts::TAU * (defocus * r2 + bump_term);
            out.push(phi);
        }
    }
    out
}

fn wrap_pi(d: f64) -> f64 {
    let t = std::f64::consts::TAU;
    d - t * (d / t).round()
}

fn retrieve_from_frames(frames: &[Vec<f64>], n: usize) -> (Vec<f64>, Vec<f64>) {
    let mut wrapped = vec![0.0; n * n];
    for k in 0..n * n {
        let a = frames[3][k] - frames[1][k];
        let b = frames[0][k] - frames[2][k];
        wrapped[k] = a.atan2(b);
    }
    // Row unwrap.
    let mut unwrapped = vec![0.0; n * n];
    for iy in 0..n {
        let row = iy * n;
        unwrapped[row] = wrapped[row];
        for ix in 1..n {
            let d = wrap_pi(wrapped[row + ix] - wrapped[row + ix - 1]);
            unwrapped[row + ix] = unwrapped[row + ix - 1] + d;
        }
    }
    // Column unwrap on the already row-unwrapped result.
    for ix in 0..n {
        for iy in 1..n {
            let cur = iy * n + ix;
            let prev = (iy - 1) * n + ix;
            let d = wrap_pi(unwrapped[cur] - unwrapped[prev]);
            unwrapped[cur] = unwrapped[prev] + d;
        }
    }
    (wrapped, unwrapped)
}

fn run_case(truth: &[f64], n: usize, noise: f64, seed: u64) -> Option<(Vec<f64>, Vec<f64>, Vec<Vec<f64>>, f64, f64)> {
    if noise == 0.0 {
        let mut frames = vec![vec![0.0; n * n]; 4];
        for k in 0..4 {
            let shift = k as f64 * std::f64::consts::FRAC_PI_2;
            for idx in 0..n * n {
                frames[k][idx] = 1.0 + 0.8 * (truth[idx] + shift).cos();
            }
        }
        let (w, u) = retrieve_from_frames(&frames, n);
        let mean_diff = u.iter().zip(truth.iter()).map(|(a, b)| a - b).sum::<f64>() / (n * n) as f64;
        let mut sum = 0.0;
        let mut mx = 0.0;
        for idx in 0..n * n {
            let e = (u[idx] - mean_diff - truth[idx]).abs();
            sum += e * e;
            if e > mx {
                mx = e;
            }
        }
        return Some((w, u, frames, (sum / (n * n) as f64).sqrt(), mx));
    }
    let mut rng = SplitMix64::new(seed);
    let mut frames = vec![vec![0.0; n * n]; 4];
    for k in 0..4 {
        let shift = k as f64 * std::f64::consts::FRAC_PI_2;
        for idx in 0..n * n {
            frames[k][idx] = 1.0 + 0.8 * (truth[idx] + shift).cos() + 0.8 * noise * rng.normal();
        }
    }
    let (w, u) = retrieve_from_frames(&frames, n);
    // Remove the arbitrary 2 pi piston using the mean difference (teaching metric);
    // this does not use the truth to reconstruct the phase itself.
    let mean_diff = u.iter().zip(truth.iter()).map(|(a, b)| a - b).sum::<f64>() / (n * n) as f64;
    let mut sum = 0.0;
    let mut mx = 0.0;
    for idx in 0..n * n {
        let e = (u[idx] - mean_diff - truth[idx]).abs();
        sum += e * e;
        if e > mx {
            mx = e;
        }
    }
    Some((w, u, frames, (sum / (n * n) as f64).sqrt(), mx))
}

pub fn simulate_phase_shift(p: PhaseShiftParams) -> Result<PhaseShiftResult, String> {
    validate(&p)?;
    let n = GRID_N;
    let truth = truth_phase(n, p.defocus_waves, p.bump_waves, p.bump_width);
    let seed = 0x5048_4153_4530_3031_u64;
    let (wrapped, unwrapped, frames, error_rms, error_max) =
        run_case(&truth, n, p.noise, seed).ok_or("相位恢复失败")?;

    let mean_diff = unwrapped
        .iter()
        .zip(truth.iter())
        .map(|(a, b)| a - b)
        .sum::<f64>()
        / (n * n) as f64;
    let truth_aligned: Vec<f64> = truth.iter().map(|t| t + mean_diff).collect();

    // Center row profile y = 0 (middle row).
    let mid = n / 2;
    let profile_truth: Vec<f32> = (0..n)
        .map(|ix| truth_aligned[mid * n + ix] as f32)
        .collect();
    let profile_retrieved: Vec<f32> = (0..n)
        .map(|ix| unwrapped[mid * n + ix] as f32)
        .collect();

    let fringe_frames: Vec<f32> = frames.iter().flatten().map(|&v| v as f32).collect();
    let wrapped32: Vec<f32> = wrapped.iter().map(|&v| v as f32).collect();
    let unwrapped32: Vec<f32> = unwrapped.iter().map(|&v| v as f32).collect();
    let truth32: Vec<f32> = truth_aligned.iter().map(|&v| v as f32).collect();

    let scan_levels = [0.0, 0.02, 0.04, 0.06, 0.08, 0.10, 0.12, 0.15];
    let mut scan_noise = Vec::with_capacity(scan_levels.len());
    let mut scan_rmse = Vec::with_capacity(scan_levels.len());
    for &lv in &scan_levels {
        let (_, _, _, rmse, _) = run_case(&truth, n, lv, seed).ok_or("噪声扫描失败")?;
        scan_noise.push(lv as f32);
        scan_rmse.push(rmse as f32);
    }

    Ok(PhaseShiftResult {
        n,
        fringe_frames,
        wrapped: wrapped32,
        unwrapped: unwrapped32,
        truth_aligned: truth32,
        profile_truth,
        profile_retrieved,
        error_rms,
        error_max,
        scan_noise,
        scan_rmse,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn noiseless_phase_is_recovered_below_1e_3_rad() {
        let p = PhaseShiftParams {
            noise: 0.0,
            ..Default::default()
        };
        let r = simulate_phase_shift(p).unwrap();
        assert!(r.error_rms < 1e-3, "rms={}", r.error_rms);
        assert!(r.error_max < 1e-2, "max={}", r.error_max);
    }

    #[test]
    fn noise_increases_phase_error() {
        let low = simulate_phase_shift(PhaseShiftParams { noise: 0.02, ..Default::default() }).unwrap();
        let high = simulate_phase_shift(PhaseShiftParams { noise: 0.12, ..Default::default() }).unwrap();
        assert!(low.error_rms < 0.05, "low rms={}", low.error_rms);
        assert!(high.error_rms > low.error_rms);
        assert!(high.error_rms < 0.5, "high rms={}", high.error_rms);
    }

    #[test]
    fn deterministic_and_wrapped_in_pi_range() {
        let p = PhaseShiftParams::default();
        let a = simulate_phase_shift(p).unwrap();
        let b = simulate_phase_shift(p).unwrap();
        assert_eq!(a.unwrapped, b.unwrapped);
        assert!(a.wrapped.iter().all(|&v| v >= -std::f32::consts::PI - 1e-5 && v <= std::f32::consts::PI + 1e-5));
        assert_eq!(a.unwrapped.len(), GRID_N * GRID_N);
        assert_eq!(a.fringe_frames.len(), 4 * GRID_N * GRID_N);
    }

    #[test]
    fn rejects_bad_parameters() {
        assert!(simulate_phase_shift(PhaseShiftParams { noise: -0.1, ..Default::default() }).is_err());
        assert!(simulate_phase_shift(PhaseShiftParams { bump_width: 0.01, ..Default::default() }).is_err());
        assert!(simulate_phase_shift(PhaseShiftParams { defocus_waves: f64::NAN, ..Default::default() }).is_err());
    }
}
