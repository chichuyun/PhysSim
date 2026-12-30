//! Chapter 2 (M2.1): beats and harmonic timbre in time and frequency domains.
//!
//! Two close harmonic combs are synthesised at 8192 Hz. Each harmonic k has
//! amplitude a_k = k^(-rolloff), with an optional attenuation of even k.

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct BeatsParams {
    pub f1: f64,
    pub beat_hz: f64,
    pub harmonics: f64,
    pub rolloff: f64,
    pub even_gain: f64,
    pub duration: f64,
}

impl Default for BeatsParams {
    fn default() -> Self {
        Self {
            f1: 440.0,
            beat_hz: 4.0,
            harmonics: 1.0,
            rolloff: 1.0,
            even_gain: 1.0,
            duration: 1.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct BeatsResult {
    pub t: Vec<f64>,
    pub wave: Vec<f64>,
    pub envelope: Vec<f64>,
    pub spec_freq: Vec<f64>,
    pub spec_mag: Vec<f64>,
    pub beat_hz: f64,
    pub beat_period: f64,
    pub peak1_hz: f64,
    pub peak2_hz: f64,
    pub beat_measured_hz: f64,
    pub beat_error_hz: f64,
    pub rms: f64,
    pub peak_amplitude: f64,
    pub spectral_centroid_hz: f64,
    pub parseval_rel_error: f64,
    pub harmonics: usize,
    pub rolloff: f64,
    pub even_gain: f64,
    pub duration: f64,
    pub sample_rate: f64,
    pub nfft: usize,
    pub resolved: bool,
}

impl BeatsParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.f1.is_finite() || !(100.0..=440.0).contains(&self.f1) {
            return Err(SimError::InvalidParam("f1 must be in [100, 440] Hz"));
        }
        if !self.beat_hz.is_finite() || !(1.0..=12.0).contains(&self.beat_hz) {
            return Err(SimError::InvalidParam("beat_hz must be in [1, 12] Hz"));
        }
        if !self.harmonics.is_finite()
            || !(1.0..=8.0).contains(&self.harmonics)
            || (self.harmonics - self.harmonics.round()).abs() > 1e-9
        {
            return Err(SimError::InvalidParam("harmonics must be an integer in [1, 8]"));
        }
        if !self.rolloff.is_finite() || !(0.3..=2.5).contains(&self.rolloff) {
            return Err(SimError::InvalidParam("rolloff must be in [0.3, 2.5]"));
        }
        if !self.even_gain.is_finite() || !(0.0..=1.0).contains(&self.even_gain) {
            return Err(SimError::InvalidParam("even_gain must be in [0, 1]"));
        }
        if !self.duration.is_finite() || !(0.5..=10.0).contains(&self.duration) {
            return Err(SimError::InvalidParam("duration must be in [0.5, 10] s"));
        }
        Ok(())
    }
}

pub(crate) fn fft(re: &mut [f64], im: &mut [f64]) {
    let n = re.len();
    let mut j = 0_usize;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j ^= bit;
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }
    let mut len = 2_usize;
    while len <= n {
        let ang = -std::f64::consts::TAU / len as f64;
        let (wlen_r, wlen_i) = (ang.cos(), ang.sin());
        let mut i = 0;
        while i < n {
            let (mut wr, mut wi) = (1.0, 0.0);
            for k in 0..len / 2 {
                let u_r = re[i + k];
                let u_i = im[i + k];
                let v_r = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi;
                let v_i = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr;
                re[i + k] = u_r + v_r;
                im[i + k] = u_i + v_i;
                re[i + k + len / 2] = u_r - v_r;
                im[i + k + len / 2] = u_i - v_i;
                let nwr = wr * wlen_r - wi * wlen_i;
                wi = wr * wlen_i + wi * wlen_r;
                wr = nwr;
            }
            i += len;
        }
        len <<= 1;
    }
}

fn next_pow2(n: usize) -> usize {
    n.next_power_of_two()
}

fn magnitude_spectrum(signal: &[f64], nfft: usize, window: Option<&[f64]>) -> Vec<f64> {
    let mut re = vec![0.0; nfft];
    let mut im = vec![0.0; nfft];
    let mut window_sum = 1.0;
    if let Some(w) = window {
        window_sum = w.iter().sum::<f64>();
    }
    for i in 0..signal.len() {
        let w = window.map(|x| x[i]).unwrap_or(1.0);
        re[i] = signal[i] * w;
    }
    fft(&mut re, &mut im);
    let scale = 2.0 / window_sum.max(1e-30);
    (0..=nfft / 2).map(|i| re[i].hypot(im[i]) * scale).collect::<Vec<_>>()
}

fn peak_near(mags: &[f64], lo: usize, hi: usize) -> usize {
    let mut best = lo;
    for i in lo..=hi.min(mags.len() - 1) {
        if mags[i] > mags[best] {
            best = i;
        }
    }
    best
}

fn refine_peak(mags: &[f64], i: usize) -> f64 {
    if i == 0 || i + 1 >= mags.len() {
        return 0.0;
    }
    let y0 = mags[i - 1];
    let y1 = mags[i];
    let y2 = mags[i + 1];
    let den = y0 - 2.0 * y1 + y2;
    if den.abs() < 1e-30 {
        0.0
    } else {
        (0.5 * (y0 - y2) / den).clamp(-0.5, 0.5)
    }
}

pub fn simulate_beats(params: BeatsParams) -> Result<BeatsResult, SimError> {
    params.validate()?;
    const FS: f64 = 8192.0;
    let ns = (params.duration * FS).round() as usize;
    let nfft = next_pow2(ns * 4);
    let kmax = params.harmonics.round() as usize;
    let mut amps = vec![0.0; kmax + 1];
    let mut norm = 0.0;
    for k in 1..=kmax {
        let even = if k % 2 == 0 { params.even_gain } else { 1.0 };
        amps[k] = (k as f64).powf(-params.rolloff) * even;
        norm += amps[k];
    }
    norm = norm.max(1e-30);
    let f2 = params.f1 + params.beat_hz;
    let mut signal = vec![0.0; ns];
    for i in 0..ns {
        let t = i as f64 / FS;
        let mut v = 0.0;
        for k in 1..=kmax {
            let a = amps[k] / norm;
            v += a * ((std::f64::consts::TAU * k as f64 * params.f1 * t).sin()
                + (std::f64::consts::TAU * k as f64 * f2 * t).sin());
        }
        signal[i] = v;
    }
    let mut env_full = vec![0.0; ns];
    for i in 0..ns {
        let t = i as f64 / FS;
        let mut env = 0.0;
        for k in 1..=kmax {
            env += 2.0 * amps[k] / norm * (std::f64::consts::PI * k as f64 * params.beat_hz * t).cos().abs();
        }
        env_full[i] = env;
    }

    let window = (0..ns)
        .map(|i| 0.5 - 0.5 * (std::f64::consts::TAU * i as f64 / (ns - 1) as f64).cos())
        .collect::<Vec<_>>();
    let mags = magnitude_spectrum(&signal, nfft, Some(&window));
    let df = FS / nfft as f64;
    let max_hz = (params.f1 * kmax as f64 + 2.0 * params.beat_hz + 100.0).min(FS / 2.0);
    let last_bin = ((max_hz / df).ceil() as usize).min(mags.len() - 1);
    let spec_freq_full = (0..=last_bin).map(|i| i as f64 * df).collect::<Vec<_>>();
    let spec_mag_full = mags[..=last_bin].to_vec();

    // A Hann main lobe has width of order 1/T. Two fundamental lines closer
    // than ~2.5/T cannot be assigned separate peaks reliably. The simulation
    // knows both excitation frequencies, so when resolved it searches a local
    // band around each fundamental instead of taking the two global maxima
    // (which can be second harmonics of a bright low-pitched timbre).
    let resolved = params.beat_hz * params.duration >= 2.5;
    let local_peak = |center: f64, half: f64| -> f64 {
        let max_f = (mags.len() - 2) as f64 * df;
        let lo = ((center - half).max(0.0) / df).floor() as usize;
        let hi = (((center + half).min(max_f)) / df).ceil() as usize;
        let lo = lo.max(1).min(mags.len() - 2);
        let hi = hi.max(lo).min(mags.len() - 2);
        let i = peak_near(&mags, lo, hi);
        (i as f64 + refine_peak(&mags, i)) * df
    };
    let (peak1_hz, peak2_hz, beat_measured_hz) = if resolved {
        let half_band = (0.35 * params.beat_hz).max(0.35);
        let p1 = local_peak(params.f1, half_band);
        let p2 = local_peak(f2, half_band);
        (p1, p2, p2 - p1)
    } else {
        (params.f1, f2, 0.0)
    };
    let beat_error_hz = if resolved { beat_measured_hz - params.beat_hz } else { 0.0 };

    let rms = (signal.iter().map(|v| v * v).sum::<f64>() / ns as f64).sqrt();
    let peak_amplitude = signal.iter().map(|v| v.abs()).fold(0.0, f64::max);
    let denom = mags.iter().take(last_bin + 1).map(|m| m * m).sum::<f64>().max(1e-300);
    let spectral_centroid_hz = mags
        .iter()
        .take(last_bin + 1)
        .enumerate()
        .map(|(i, m)| i as f64 * df * m * m)
        .sum::<f64>()
        / denom;

    // Parseval check on the unwindowed signal (Hann window is used only for display).
    let mut re = vec![0.0; nfft];
    let mut im = vec![0.0; nfft];
    for i in 0..ns {
        re[i] = signal[i];
    }
    fft(&mut re, &mut im);
    let fft_energy = re.iter().zip(im.iter()).map(|(a, b)| a * a + b * b).sum::<f64>() / nfft as f64;
    let time_energy = signal.iter().map(|v| v * v).sum::<f64>();
    let parseval_rel_error = (fft_energy - time_energy).abs() / time_energy.max(1e-300);

    // Downsample only the display arrays; peak measurement used the full grid.
    let stride_t = (ns / 4096).max(1);
    let mut t_out = Vec::new();
    let mut wave = Vec::new();
    let mut envelope = Vec::new();
    let mut i = 0;
    while i < ns {
        t_out.push(i as f64 / FS);
        wave.push(signal[i]);
        envelope.push(env_full[i]);
        i += stride_t;
    }
    let stride_f = (spec_freq_full.len() / 2400).max(1);
    let mut spec_freq = Vec::new();
    let mut spec_mag = Vec::new();
    let mut i = 0;
    while i < spec_freq_full.len() {
        spec_freq.push(spec_freq_full[i]);
        spec_mag.push(spec_mag_full[i]);
        i += stride_f;
    }

    Ok(BeatsResult {
        t: t_out,
        wave,
        envelope,
        spec_freq,
        spec_mag,
        beat_hz: params.beat_hz,
        beat_period: 1.0 / params.beat_hz,
        peak1_hz,
        peak2_hz,
        beat_measured_hz,
        beat_error_hz,
        rms,
        peak_amplitude,
        spectral_centroid_hz,
        parseval_rel_error,
        harmonics: kmax,
        rolloff: params.rolloff,
        even_gain: params.even_gain,
        duration: params.duration,
        sample_rate: FS,
        nfft,
        resolved,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pure_two_tone_beat_resolves_both_spectral_peaks() {
        let r = simulate_beats(BeatsParams::default()).unwrap();
        assert!((r.beat_hz - 4.0).abs() < 1e-14);
        assert!((r.beat_period - 0.25).abs() < 1e-14);
        assert!(r.peak1_hz > 438.0 && r.peak1_hz < 441.0, "peak1 {}", r.peak1_hz);
        assert!(r.peak2_hz > 442.0 && r.peak2_hz < 446.0, "peak2 {}", r.peak2_hz);
        assert!(r.beat_error_hz.abs() < 0.08, "beat error {} Hz", r.beat_error_hz);
        assert!(r.parseval_rel_error < 1e-10, "Parseval {}", r.parseval_rel_error);
        assert!(r.wave.iter().all(|v| v.is_finite()) && r.rms > 0.5);
    }

    #[test]
    fn harmonic_comb_has_the_expected_fundamental_peaks() {
        let mut p = BeatsParams::default();
        p.harmonics = 5.0;
        p.rolloff = 0.8;
        let r = simulate_beats(p).unwrap();
        assert_eq!(r.harmonics, 5);
        assert!(r.peak2_hz - r.peak1_hz > 3.7 && r.peak2_hz - r.peak1_hz < 4.3);
        assert!(r.spectral_centroid_hz > 600.0, "centroid {}", r.spectral_centroid_hz);
        assert!(r.parseval_rel_error < 1e-10);
        // Harmonics above the fundamental carry real spectral weight.
        let high = r.spec_freq.iter().zip(r.spec_mag.iter()).filter(|(f, _)| **f > 1500.0).map(|(_, m)| *m).fold(0.0_f64, f64::max);
        assert!(high > 0.05, "high-harmonic amplitude {high}");
    }

    #[test]
    fn even_gain_zero_suppresses_even_harmonics() {
        let mut p = BeatsParams::default();
        p.harmonics = 4.0;
        p.even_gain = 1.0;
        let both = simulate_beats(p).unwrap();
        p.even_gain = 0.0;
        let odd = simulate_beats(p).unwrap();
        let at = |r: &BeatsResult, f: f64| {
            r.spec_freq.iter().zip(r.spec_mag.iter()).min_by(|a, b| (a.0 - f).abs().partial_cmp(&(b.0 - f).abs()).unwrap()).map(|(_, m)| *m).unwrap_or(0.0)
        };
        assert!(at(&both, 880.0) > 0.2, "even harmonic missing in full comb");
        assert!(at(&odd, 880.0) < 0.01, "even harmonic not suppressed: {}", at(&odd, 880.0));
        assert!(odd.spectral_centroid_hz < both.spectral_centroid_hz);
    }

    #[test]
    fn deterministic_and_validates_parameters() {
        let a = simulate_beats(BeatsParams::default()).unwrap();
        let b = simulate_beats(BeatsParams::default()).unwrap();
        assert_eq!(a.wave, b.wave);
        let mut p = BeatsParams::default();
        p.harmonics = 2.5;
        assert!(simulate_beats(p).is_err());
        let mut p = BeatsParams::default();
        p.duration = 0.1;
        assert!(simulate_beats(p).is_err());
    }

    #[test]
    fn unresolved_slow_beats_are_flagged_instead_of_fabricating_a_measurement() {
        let mut p = BeatsParams::default();
        p.beat_hz = 1.0;
        p.duration = 1.0;
        let r = simulate_beats(p).unwrap();
        assert!(!r.resolved, "1 Hz beat over one second is below the 2.5-cycle resolution envelope");
        p.beat_hz = 2.0;
        let r = simulate_beats(p).unwrap();
        assert!(!r.resolved, "2 Hz beat over one second is below the 2.5-cycle resolution envelope");
        p.duration = 2.0;
        let r = simulate_beats(p).unwrap();
        assert!(r.resolved, "2 Hz beat over two seconds has four cycles and must be resolved");
        assert!((r.beat_measured_hz - 2.0).abs() < 0.15, "measured {}", r.beat_measured_hz);
    }

    #[test]
    fn resolved_measurement_stays_on_fundamentals_even_with_bright_harmonics() {
        let mut p = BeatsParams::default();
        p.f1 = 100.0;
        p.beat_hz = 4.0;
        p.duration = 1.0;
        p.harmonics = 4.0;
        p.rolloff = 0.5;
        let r = simulate_beats(p).unwrap();
        assert!(r.resolved);
        assert!((r.peak1_hz - 100.0).abs() < 0.2, "peak1 {} should be near the fundamental", r.peak1_hz);
        assert!((r.peak2_hz - 104.0).abs() < 0.2, "peak2 {} should be near the fundamental", r.peak2_hz);
        assert!((r.beat_measured_hz - 4.0).abs() < 0.15, "beat {}", r.beat_measured_hz);
    }
}
