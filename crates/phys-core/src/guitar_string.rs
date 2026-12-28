//! Chapter 2 (M2.1): plucked guitar string by explicit finite differences.
//!
//! Fixed-fixed ideal string, triangular initial displacement at L*pluck, zero
//! initial velocity, second-order leapfrog in time and space. Numerical
//! dispersion slows high harmonics; the fundamental is measured from the
//! simulated midpoint signal and compared with the exact discrete relation.

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct GuitarParams {
    pub tension: f64,
    pub mu: f64,
    pub length: f64,
    pub pluck: f64,
    pub courant: f64,
    pub n_cells: f64,
}

impl Default for GuitarParams {
    fn default() -> Self {
        Self {
            tension: 81.8,
            mu: 0.004,
            length: 0.65,
            pluck: 0.2,
            courant: 0.55,
            n_cells: 16.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct GuitarResult {
    pub frame_times: Vec<f64>,
    pub frames: Vec<f32>,
    pub initial_profile: Vec<f64>,
    pub probe_t: Vec<f64>,
    pub probe_u: Vec<f64>,
    pub energy_t: Vec<f64>,
    pub energy: Vec<f64>,
    pub f_target: f64,
    pub f_fund_num: f64,
    pub f_est: f64,
    pub pitch_theory_cents: f64,
    pub pitch_error_cents: f64,
    pub energy_rel_max: f64,
    pub courant: f64,
    pub c: f64,
    pub dt: f64,
    pub t_end: f64,
    pub n_cells: usize,
    pub disp_n: Vec<f64>,
    pub disp_cents: Vec<f64>,
    pub spectrum_freq: Vec<f64>,
    pub spectrum_mag: Vec<f64>,
}

impl GuitarParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.tension.is_finite() || !(10.0..=200.0).contains(&self.tension) {
            return Err(SimError::InvalidParam("tension must be in [10, 200] N"));
        }
        if !self.mu.is_finite() || !(0.0005..=0.02).contains(&self.mu) {
            return Err(SimError::InvalidParam("mu must be in [0.0005, 0.02] kg/m"));
        }
        if !self.length.is_finite() || !(0.3..=1.0).contains(&self.length) {
            return Err(SimError::InvalidParam("length must be in [0.3, 1.0] m"));
        }
        if !self.pluck.is_finite() || !(0.05..=0.95).contains(&self.pluck) {
            return Err(SimError::InvalidParam("pluck must be in [0.05, 0.95]"));
        }
        if !self.courant.is_finite() || !(0.1..=1.0).contains(&self.courant) {
            return Err(SimError::InvalidParam("courant must be in [0.1, 1]"));
        }
        if !self.n_cells.is_finite()
            || !(8.0..=256.0).contains(&self.n_cells)
            || (self.n_cells - self.n_cells.round()).abs() > 1e-9
        {
            return Err(SimError::InvalidParam("n_cells must be an integer in [8, 256]"));
        }
        Ok(())
    }
}

fn dispersion_ratio(n_cells: usize, courant: f64) -> f64 {
    let x = std::f64::consts::PI / (2.0 * n_cells as f64);
    let r = courant;
    (r * x.sin()).asin() / (r * x)
}

fn staggered_energy(prev: &[f64], cur: &[f64], mu: f64, tension: f64, h: f64, dt: f64) -> f64 {
    let n = prev.len() - 1;
    let mut kinetic = 0.0;
    let mut potential = 0.0;
    for i in 0..=n {
        let v = (cur[i] - prev[i]) / dt;
        kinetic += v * v;
    }
    for i in 0..n {
        let dc = cur[i + 1] - cur[i];
        let dp = prev[i + 1] - prev[i];
        potential += dc * dp;
    }
    0.5 * mu * h * kinetic + 0.5 * tension * potential / h
}

fn next_pow2(n: usize) -> usize {
    n.next_power_of_two()
}

pub fn simulate_guitar(params: GuitarParams) -> Result<GuitarResult, SimError> {
    params.validate()?;
    const PERIODS: f64 = 24.0;
    const AMPLITUDE: f64 = 0.005;
    let n = params.n_cells.round() as usize;
    let h = params.length / n as f64;
    let c = (params.tension / params.mu).sqrt();
    let f_target = c / (2.0 * params.length);
    let dt = params.courant * h / c;
    let fs = 1.0 / dt;
    let r2 = params.courant * params.courant;
    let steps_per_period = 2.0 * n as f64 / params.courant;
    let total_steps = (PERIODS * steps_per_period).round() as usize;
    let frame_stride = (total_steps / 240).max(1);

    let p = ((params.pluck * n as f64).round() as usize).clamp(1, n - 1);
    let mut initial = vec![0.0; n + 1];
    for i in 1..n {
        initial[i] = if i <= p {
            AMPLITUDE * i as f64 / p as f64
        } else {
            AMPLITUDE * (n - i) as f64 / (n - p) as f64
        };
    }
    // Start one half-step behind t=0 so the leapfrog start has zero initial velocity.
    let mut prev = vec![0.0; n + 1];
    for i in 1..n {
        let lap = initial[i - 1] - 2.0 * initial[i] + initial[i + 1];
        prev[i] = initial[i] - 0.5 * r2 * lap;
    }
    let mut cur = initial.clone();
    let mut next = vec![0.0; n + 1];

    let mut frame_times = vec![0.0_f64];
    let mut frames = Vec::with_capacity((total_steps / frame_stride + 2) * (n + 1));
    frames.extend(cur.iter().map(|&v| v as f32));
    let mut energy_t = Vec::new();
    let mut energy = Vec::new();
    let mut probe_full = Vec::with_capacity(total_steps + 1);
    probe_full.push(cur[n / 2]);
    let mut e0 = 0.0_f64;
    let mut drift = 0.0_f64;

    for step in 1..=total_steps {
        for i in 1..n {
            next[i] = 2.0 * cur[i] - prev[i] + r2 * (cur[i - 1] - 2.0 * cur[i] + cur[i + 1]);
        }
        next[0] = 0.0;
        next[n] = 0.0;
        prev.copy_from_slice(&cur);
        cur.copy_from_slice(&next);
        probe_full.push(cur[n / 2]);
        let e = staggered_energy(&prev, &cur, params.mu, params.tension, h, dt);
        if step == 1 {
            e0 = e.max(1e-300);
        }
        drift = drift.max((e - e0).abs() / e0);
        if step % frame_stride == 0 || step == total_steps {
            frame_times.push(step as f64 * dt);
            frames.extend(cur.iter().map(|&v| v as f32));
            energy_t.push((step as f64 - 0.5) * dt);
            energy.push(e);
        }
    }

    // Measure the fundamental from a windowed spectrum of the simulated midpoint
    // signal after four warm-up periods.
    let start = (4.0 * steps_per_period).round() as usize;
    let start = start.min(total_steps.saturating_sub(8));
    let tail = &probe_full[start..];
    let ns = tail.len();
    let nfft = next_pow2(ns * 8);
    let mut re = vec![0.0; nfft];
    let mut im = vec![0.0; nfft];
    let mut wsum = 0.0;
    for i in 0..ns {
        let w = 0.5 - 0.5 * (std::f64::consts::TAU * i as f64 / (ns - 1) as f64).cos();
        re[i] = tail[i] * w;
        wsum += w;
    }
    crate::beats::fft(&mut re, &mut im);
    let df = fs / nfft as f64;
    let mags = (0..=nfft / 2).map(|i| re[i].hypot(im[i]) * 2.0 / wsum).collect::<Vec<_>>();
    let lo = ((f_target * 0.94 / df).floor() as usize).max(1);
    let hi = ((f_target * 1.06 / df).ceil() as usize).min(mags.len() - 2);
    let mut peak = lo;
    for i in lo..=hi {
        if mags[i] > mags[peak] {
            peak = i;
        }
    }
    let y0 = mags[peak - 1];
    let y1 = mags[peak];
    let y2 = mags[peak + 1];
    let den = y0 - 2.0 * y1 + y2;
    let delta = if den.abs() > 1e-30 { (0.5 * (y0 - y2) / den).clamp(-0.5, 0.5) } else { 0.0 };
    let f_est = (peak as f64 + delta) * df;
    let peak_mag = mags[lo..=hi].iter().copied().fold(0.0_f64, f64::max).max(1e-300);
    let spec_stride = ((hi - lo + 1) / 1800).max(1);
    let mut spectrum_freq = Vec::new();
    let mut spectrum_mag = Vec::new();
    let mut i = lo;
    while i <= hi {
        spectrum_freq.push(i as f64 * df);
        spectrum_mag.push(mags[i] / peak_mag);
        i += spec_stride;
    }

    let f_fund_num = f_target * dispersion_ratio(n, params.courant);
    let pitch_theory_cents = 1200.0 * (f_fund_num / f_target).log2();
    let pitch_error_cents = 1200.0 * (f_est / f_target).log2();
    let mut disp_n = Vec::new();
    let mut disp_cents = Vec::new();
    for cells in 8..=256 {
        disp_n.push(cells as f64);
        disp_cents.push(1200.0 * dispersion_ratio(cells, params.courant).log2());
    }

    let probe_stride = (probe_full.len() / 1000).max(1);
    let mut probe_t = Vec::new();
    let mut probe_u = Vec::new();
    let mut i = 0;
    while i < probe_full.len() {
        probe_t.push(i as f64 * dt);
        probe_u.push(probe_full[i]);
        i += probe_stride;
    }

    Ok(GuitarResult {
        frame_times,
        frames,
        initial_profile: initial,
        probe_t,
        probe_u,
        energy_t,
        energy,
        f_target,
        f_fund_num,
        f_est,
        pitch_theory_cents,
        pitch_error_cents,
        energy_rel_max: drift,
        courant: params.courant,
        c,
        dt,
        t_end: total_steps as f64 * dt,
        n_cells: n,
        disp_n,
        disp_cents,
        spectrum_freq,
        spectrum_mag,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fine_grid_has_negligible_dispersion_and_conserves_energy() {
        let mut p = GuitarParams::default();
        p.n_cells = 128.0;
        p.courant = 0.9;
        let r = simulate_guitar(p).unwrap();
        let c = (p.tension / p.mu).sqrt();
        assert!((r.c - c).abs() < 1e-12);
        assert!((r.f_target - c / (2.0 * p.length)).abs() < 1e-10);
        assert!(r.pitch_theory_cents.abs() < 0.1, "theory cents {}", r.pitch_theory_cents);
        assert!(r.energy_rel_max < 1e-8, "energy drift {}", r.energy_rel_max);
        assert_eq!(r.n_cells + 1, r.initial_profile.len());
        assert_eq!(r.frame_times.len() * (r.n_cells + 1), r.frames.len());
        assert!(r.initial_profile.iter().copied().fold(0.0, f64::max) > 0.004);
        assert!((r.pitch_error_cents - r.pitch_theory_cents).abs() < 0.4, "measured {} vs theory {}", r.pitch_error_cents, r.pitch_theory_cents);
    }

    #[test]
    fn coarse_grid_flattens_fundamental_and_measured_shift_matches_theory() {
        let mut p = GuitarParams::default();
        p.n_cells = 8.0;
        p.courant = 0.5;
        let r = simulate_guitar(p).unwrap();
        assert!(r.pitch_theory_cents < -5.0, "theory cents {}", r.pitch_theory_cents);
        assert!(r.f_est < r.f_target);
        assert!((r.pitch_error_cents - r.pitch_theory_cents).abs() < 0.5, "measured {} vs theory {}", r.pitch_error_cents, r.pitch_theory_cents);
        assert!(r.energy_rel_max < 1e-8, "energy drift {}", r.energy_rel_max);
    }

    #[test]
    fn pitch_error_decreases_monotonically_with_grid_refinement() {
        let mut prev = f64::INFINITY;
        for n in [8.0, 16.0, 32.0, 64.0, 128.0] {
            let mut p = GuitarParams::default();
            p.n_cells = n;
            p.courant = 0.7;
            let r = simulate_guitar(p).unwrap();
            let e = r.pitch_theory_cents.abs();
            assert!(e < prev, "n={n}: {e} not below {prev}");
            prev = e;
        }
    }

    #[test]
    fn cusp_stays_inside_endpoints_and_initial_velocity_is_zero() {
        let mut p = GuitarParams::default();
        p.n_cells = 24.0;
        let r = simulate_guitar(p).unwrap();
        assert!(r.probe_t.len() > 100);
        assert!(r.frames.iter().all(|v| v.abs() <= 0.0051));
        let n = r.n_cells + 1;
        assert_eq!(r.frames[0], 0.0);
        assert_eq!(r.frames[n - 1], 0.0);
        let peak_i = (0..n).max_by(|a, b| r.initial_profile[*a].partial_cmp(&r.initial_profile[*b]).unwrap()).unwrap();
        assert!((peak_i as f64 - p.pluck * p.n_cells as f64).abs() <= 1.0);
        assert!(r.disp_n.len() == r.disp_cents.len() && r.disp_n.len() >= 200);
    }

    #[test]
    fn rejects_unstable_courant_and_fractional_cells() {
        let mut p = GuitarParams::default();
        p.courant = 1.05;
        assert!(simulate_guitar(p).is_err());
        let mut p = GuitarParams::default();
        p.n_cells = 12.5;
        assert!(simulate_guitar(p).is_err());
    }
}
