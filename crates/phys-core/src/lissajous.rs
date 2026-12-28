//! Chapter 2 (M2.1): Lissajous figures and frequency-ratio recognition.
//!
//! Two orthogonal harmonic signals are observed in additive deterministic noise.
//! A windowed DFT scan locates the two fundamental frequencies; a bounded
//! rational approximation reports the simplest small-integer ratio.

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct LissajousParams {
    pub fx: f64,
    pub fy: f64,
    pub phase_deg: f64,
    pub amp_ratio: f64,
    pub noise: f64,
    pub duration: f64,
}

impl Default for LissajousParams {
    fn default() -> Self {
        Self {
            fx: 1.5,
            fy: 2.25,
            phase_deg: 30.0,
            amp_ratio: 0.8,
            noise: 0.02,
            duration: 4.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct LissajousResult {
    pub t: Vec<f64>,
    pub x: Vec<f64>,
    pub y: Vec<f64>,
    pub fx_est: f64,
    pub fy_est: f64,
    pub fx_error: f64,
    pub fy_error: f64,
    pub ratio_x: u32,
    pub ratio_y: u32,
    pub ratio_mismatch: f64,
    pub snr_x_db: f64,
    pub snr_y_db: f64,
    pub spec_freq: Vec<f64>,
    pub spec_x: Vec<f64>,
    pub spec_y: Vec<f64>,
    pub phase_deg: f64,
    pub amp_ratio: f64,
    pub noise: f64,
    pub duration: f64,
}

impl LissajousParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.fx.is_finite() || !(1.0..=5.0).contains(&self.fx) {
            return Err(SimError::InvalidParam("fx must be in [1, 5] Hz"));
        }
        if !self.fy.is_finite() || !(1.0..=5.0).contains(&self.fy) {
            return Err(SimError::InvalidParam("fy must be in [1, 5] Hz"));
        }
        if !self.phase_deg.is_finite() || !(0.0..=360.0).contains(&self.phase_deg) {
            return Err(SimError::InvalidParam("phase_deg must be in [0, 360]"));
        }
        if !self.amp_ratio.is_finite() || !(0.1..=2.0).contains(&self.amp_ratio) {
            return Err(SimError::InvalidParam("amp_ratio must be in [0.1, 2]"));
        }
        if !self.noise.is_finite() || !(0.0..=0.5).contains(&self.noise) {
            return Err(SimError::InvalidParam("noise must be in [0, 0.5]"));
        }
        if !self.duration.is_finite() || !(3.0..=10.0).contains(&self.duration) {
            return Err(SimError::InvalidParam("duration must be in [3, 10] s"));
        }
        // At least three cycles of each component are required. Below that an
        // untruncated Hann-DFT peak cannot be separated from the scan boundary
        // or distinguish neighbouring rational candidates reliably.
        if self.fx * self.duration < 3.0 - 1e-12 || self.fy * self.duration < 3.0 - 1e-12 {
            return Err(SimError::InvalidParam("each frequency must complete at least 3 cycles in the observation window"));
        }
        Ok(())
    }
}

fn gcd(mut a: u32, mut b: u32) -> u32 {
    while b != 0 {
        let r = a % b;
        a = b;
        b = r;
    }
    a
}

pub fn simplest_ratio(ratio: f64, max_denominator: u32) -> (u32, u32) {
    if !ratio.is_finite() || ratio <= 0.0 || max_denominator == 0 {
        return (1, 1);
    }
    let mut best = (1_u32, 1_u32);
    let mut best_err = f64::INFINITY;
    for p in 1..=max_denominator {
        for q in 1..=max_denominator {
            if gcd(p, q) != 1 {
                continue;
            }
            let err = (p as f64 / q as f64 - ratio).abs();
            let better = err < best_err - 1e-12
                || ((err - best_err).abs() <= 1e-12 && p + q < best.0 + best.1);
            if better {
                best_err = err;
                best = (p, q);
            }
        }
    }
    best
}

fn xorshift(state: &mut u64) -> f64 {
    let mut x = *state;
    x ^= x << 13;
    x ^= x >> 7;
    x ^= x << 17;
    *state = x;
    (x >> 11) as f64 / ((1_u64 << 53) as f64)
}

fn dft_magnitude(signal: &[f64], weights: &[f64], fs: f64, freq: f64) -> f64 {
    let dtheta = std::f64::consts::TAU * freq / fs;
    let (cd, sd) = (dtheta.cos(), dtheta.sin());
    let (mut c, mut s) = (1.0, 0.0);
    let (mut re, mut im) = (0.0, 0.0);
    for i in 0..signal.len() {
        let w = weights[i] * signal[i];
        re += w * c;
        im -= w * s;
        let nc = c * cd - s * sd;
        s = s * cd + c * sd;
        c = nc;
    }
    re.hypot(im)
}

fn scan_peak(
    signal: &[f64],
    weights: &[f64],
    fs: f64,
    f_lo: f64,
    f_hi: f64,
    df: f64,
) -> (f64, Vec<f64>, Vec<f64>) {
    let count = ((f_hi - f_lo) / df).floor() as usize + 1;
    let mut freq = Vec::with_capacity(count);
    let mut mag = Vec::with_capacity(count);
    let mut peak_i = 0_usize;
    let mut peak = -1.0_f64;
    for i in 0..count {
        let f = f_lo + i as f64 * df;
        let m = dft_magnitude(signal, weights, fs, f);
        if m > peak {
            peak = m;
            peak_i = i;
        }
        freq.push(f);
        mag.push(m);
    }
    let delta = if peak_i > 0 && peak_i + 1 < mag.len() {
        let y0 = mag[peak_i - 1];
        let y1 = mag[peak_i];
        let y2 = mag[peak_i + 1];
        let den = y0 - 2.0 * y1 + y2;
        if den.abs() > 1e-30 {
            (0.5 * (y0 - y2) / den).clamp(-0.5, 0.5)
        } else {
            0.0
        }
    } else {
        0.0
    };
    (freq[peak_i] + delta * df, freq, mag)
}

fn decimate_spectrum(freq: &[f64], a: &[f64], b: &[f64], target: usize) -> (Vec<f64>, Vec<f64>, Vec<f64>) {
    let stride = (freq.len() / target).max(1);
    let mut f = Vec::new();
    let mut x = Vec::new();
    let mut y = Vec::new();
    let mut i = 0;
    while i < freq.len() {
        f.push(freq[i]);
        x.push(a[i]);
        y.push(b[i]);
        i += stride;
    }
    if let Some(last) = freq.len().checked_sub(1) {
        if *f.last().unwrap_or(&-1.0) != freq[last] {
            f.push(freq[last]);
            x.push(a[last]);
            y.push(b[last]);
        }
    }
    (f, x, y)
}

fn rms(v: &[f64]) -> f64 {
    if v.is_empty() {
        return 0.0;
    }
    (v.iter().map(|x| x * x).sum::<f64>() / v.len() as f64).sqrt()
}

pub fn simulate_lissajous(params: LissajousParams) -> Result<LissajousResult, SimError> {
    params.validate()?;
    const N: usize = 2048;
    let dt = params.duration / N as f64;
    let fs = 1.0 / dt;
    let phi = params.phase_deg.to_radians();
    let mut clean_x = vec![0.0; N];
    let mut clean_y = vec![0.0; N];
    let mut noise_x = vec![0.0; N];
    let mut noise_y = vec![0.0; N];
    let mut state = 0x9e3779b97f4a7c15_u64 ^ params.fx.to_bits().rotate_left(7) ^ params.fy.to_bits().rotate_left(19);
    for i in 0..N {
        let t = i as f64 * dt;
        clean_x[i] = (std::f64::consts::TAU * params.fx * t + phi).sin();
        clean_y[i] = params.amp_ratio * (std::f64::consts::TAU * params.fy * t).sin();
        noise_x[i] = params.noise * (2.0 * xorshift(&mut state) - 1.0);
        noise_y[i] = params.noise * (2.0 * xorshift(&mut state) - 1.0);
    }
    let x = (0..N).map(|i| clean_x[i] + noise_x[i]).collect::<Vec<_>>();
    let y = (0..N).map(|i| clean_y[i] + noise_y[i]).collect::<Vec<_>>();
    let weights = (0..N)
        .map(|i| 0.5 - 0.5 * (std::f64::consts::TAU * i as f64 / (N - 1) as f64).cos())
        .collect::<Vec<_>>();
    let f_hi = (params.fx.max(params.fy) * 2.5 + 1.0).min(0.9 * fs / 2.0);
    let df = 0.005;
    let f_lo = 0.05;
    let (fx_est, fx_freq, fx_mag) = scan_peak(&x, &weights, fs, f_lo, f_hi, df);
    let (fy_est, _fy_freq, fy_mag) = scan_peak(&y, &weights, fs, f_lo, f_hi, df);
    let scale = fx_mag
        .iter()
        .chain(fy_mag.iter())
        .copied()
        .fold(0.0_f64, f64::max)
        .max(1e-30);
    let nx = fx_mag.iter().map(|v| v / scale).collect::<Vec<_>>();
    let ny = fy_mag.iter().map(|v| v / scale).collect::<Vec<_>>();
    let (spec_freq, spec_x, spec_y) = decimate_spectrum(&fx_freq, &nx, &ny, 520);

    let (ratio_x, ratio_y) = simplest_ratio(fx_est / fy_est, 8);
    let ratio_mismatch = ((fx_est / fy_est) - ratio_x as f64 / ratio_y as f64).abs()
        / (ratio_x as f64 / ratio_y as f64);
    let nrx = rms(&noise_x);
    let nry = rms(&noise_y);
    let snr_x_db = if nrx < 1e-15 { 120.0 } else { 20.0 * (rms(&clean_x) / nrx).log10() };
    let snr_y_db = if nry < 1e-15 { 120.0 } else { 20.0 * (rms(&clean_y) / nry).log10() };

    // Return enough samples for a smooth animated trail without serialising all 2048 points.
    let stride = 2;
    let mut t_out = Vec::new();
    let mut x_out = Vec::new();
    let mut y_out = Vec::new();
    let mut i = 0;
    while i < N {
        t_out.push(i as f64 * dt);
        x_out.push(x[i]);
        y_out.push(y[i]);
        i += stride;
    }
    Ok(LissajousResult {
        t: t_out,
        x: x_out,
        y: y_out,
        fx_est,
        fy_est,
        fx_error: (fx_est - params.fx).abs(),
        fy_error: (fy_est - params.fy).abs(),
        ratio_x,
        ratio_y,
        ratio_mismatch,
        snr_x_db,
        snr_y_db,
        spec_freq,
        spec_x,
        spec_y,
        phase_deg: params.phase_deg,
        amp_ratio: params.amp_ratio,
        noise: params.noise,
        duration: params.duration,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_clean_two_to_three_figure() {
        let p = LissajousParams {
            fx: 1.5,
            fy: 2.25,
            phase_deg: 30.0,
            amp_ratio: 0.8,
            noise: 0.0,
            duration: 4.0,
        };
        let r = simulate_lissajous(p).unwrap();
        assert!(r.fx_error < 0.01, "fx_est {} target {}", r.fx_est, p.fx);
        assert!(r.fy_error < 0.01, "fy_est {} target {}", r.fy_est, p.fy);
        assert_eq!((r.ratio_x, r.ratio_y), (2, 3));
        assert!(r.ratio_mismatch < 0.01, "mismatch {}", r.ratio_mismatch);
        assert!(r.snr_x_db > 55.0 && r.snr_y_db > 55.0);
        assert!(r.x.len() > 500 && r.x.len() == r.y.len());
    }

    #[test]
    fn noise_lowers_signal_to_noise_ratio_and_stays_deterministic() {
        let mut p = LissajousParams::default();
        p.noise = 0.0;
        let clean = simulate_lissajous(p).unwrap();
        p.noise = 0.2;
        let a = simulate_lissajous(p).unwrap();
        let b = simulate_lissajous(p).unwrap();
        assert!(a.snr_x_db < clean.snr_x_db - 10.0);
        assert_eq!(a.x, b.x);
        assert_eq!((a.ratio_x, a.ratio_y), (2, 3));
    }

    #[test]
    fn equal_frequency_zero_phase_is_a_diagonal_line() {
        let p = LissajousParams {
            fx: 1.5,
            fy: 1.5,
            phase_deg: 0.0,
            amp_ratio: 1.0,
            noise: 0.0,
            duration: 3.0,
        };
        let r = simulate_lissajous(p).unwrap();
        assert_eq!((r.ratio_x, r.ratio_y), (1, 1));
        let max_delta = r.x.iter().zip(r.y.iter()).map(|(x, y)| (x - y).abs()).fold(0.0, f64::max);
        assert!(max_delta < 1e-6, "diagonal deviation {max_delta}");
    }

    #[test]
    fn rational_recognition_prefers_coprime_small_integers() {
        assert_eq!(simplest_ratio(1.5, 8), (3, 2));
        assert_eq!(simplest_ratio(2.0 / 3.0, 8), (2, 3));
        assert_eq!(simplest_ratio(1.0, 8), (1, 1));
        let (p, q) = simplest_ratio(2.01 / 3.0, 8);
        assert_eq!((p, q), (2, 3));
    }

    #[test]
    fn rejects_invalid_parameters() {
        let mut p = LissajousParams::default();
        p.fx = 0.0;
        assert!(simulate_lissajous(p).is_err());
        let mut p = LissajousParams::default();
        p.noise = f64::INFINITY;
        assert!(simulate_lissajous(p).is_err());
    }

    #[test]
    fn short_low_frequency_records_are_rejected_not_misidentified() {
        // Regression: a sub-cycle 0.3/0.5 Hz record used to lock both peaks to
        // the old 0.2 Hz scan edge and confidently report a false 1:1 ratio.
        let bad = LissajousParams {
            fx: 0.3,
            fy: 0.5,
            phase_deg: 30.0,
            amp_ratio: 0.8,
            noise: 0.02,
            duration: 1.0,
        };
        assert!(simulate_lissajous(bad).is_err(), "sub-cycle observation must not produce an identified ratio");
        let mut short = LissajousParams::default();
        short.fx = 1.0;
        short.fy = 1.25;
        short.duration = 2.5;
        assert!(simulate_lissajous(short).is_err(), "fewer than three cycles is outside the identification envelope");
    }

    #[test]
    fn lowest_admitted_frequency_with_three_cycles_is_identified() {
        let p = LissajousParams {
            fx: 1.0,
            fy: 1.25,
            phase_deg: 30.0,
            amp_ratio: 0.8,
            noise: 0.02,
            duration: 3.0,
        };
        let r = simulate_lissajous(p).unwrap();
        assert!(r.fx_error < 0.03, "fx_est {} error {}", r.fx_est, r.fx_error);
        assert!(r.fy_error < 0.03, "fy_est {} error {}", r.fy_est, r.fy_error);
        assert_eq!((r.ratio_x, r.ratio_y), (4, 5));
        assert!(r.ratio_mismatch < 0.015, "mismatch {}", r.ratio_mismatch);
    }
}
