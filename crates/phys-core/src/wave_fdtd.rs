//! Chapter 2 (M2.1, flagship): one-dimensional wave equation by leapfrog FDTD.
//!
//!   u_tt = c^2 u_xx,  x in [0, L), periodic
//!   u_i^{n+1} = 2u_i^n - u_i^{n-1} + r^2 (u_{i-1}^n - 2u_i^n + u_{i+1}^n)
//! with r = c dt / dx.  A cosine mode is launched either as a right-going
//! wave (traveling=1), a standing wave (traveling=0), or a linear mixture.

use crate::SimError;

pub const WAVE_LENGTH_M: f64 = 2.0;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct WaveFdtdParams {
    pub amplitude: f64,
    pub c: f64,
    pub mode: f64,
    pub traveling: f64,
    pub cfl: f64,
    pub rho: f64,
    pub t_end: f64,
}

impl Default for WaveFdtdParams {
    fn default() -> Self {
        Self {
            amplitude: 0.5,
            c: 1.0,
            mode: 1.0,
            traveling: 1.0,
            cfl: 0.8,
            rho: 1.0,
            t_end: 8.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct WaveFdtdResult {
    pub n: usize,
    pub length: f64,
    pub frequency: f64,
    pub period: f64,
    pub c: f64,
    pub mode: f64,
    pub cfl: f64,
    pub rho: f64,
    pub t_end: f64,
    pub dt: f64,
    pub frame_times: Vec<f64>,
    pub frames: Vec<f32>,
    pub probe_t: Vec<f64>,
    pub probe_u: Vec<f64>,
    pub energy_t: Vec<f64>,
    pub energy_density: Vec<f64>,
    pub traveling_theory_density: f64,
    pub expected_density: f64,
    pub density_ratio: f64,
    pub energy_rel_drift: f64,
    pub max_abs_u: f64,
}

impl WaveFdtdParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.amplitude.is_finite() || !(0.02..=1.0).contains(&self.amplitude) {
            return Err(SimError::InvalidParam("amplitude must be in [0.02, 1] m"));
        }
        if !self.c.is_finite() || !(0.2..=2.0).contains(&self.c) {
            return Err(SimError::InvalidParam("c must be in [0.2, 2] m/s"));
        }
        if !self.mode.is_finite() || !(1.0..=4.0).contains(&self.mode) || (self.mode - self.mode.round()).abs() > 1e-9 {
            return Err(SimError::InvalidParam("mode must be an integer in [1, 4]"));
        }
        if !self.traveling.is_finite() || !(0.0..=1.0).contains(&self.traveling) {
            return Err(SimError::InvalidParam("traveling must be in [0, 1]"));
        }
        if !self.cfl.is_finite() || !(0.05..=1.0).contains(&self.cfl) {
            return Err(SimError::InvalidParam("cfl must be in [0.05, 1]"));
        }
        if !self.rho.is_finite() || !(0.1..=5.0).contains(&self.rho) {
            return Err(SimError::InvalidParam("rho must be in [0.1, 5] kg/m"));
        }
        if !self.t_end.is_finite() || !(1.0..=12.0).contains(&self.t_end) {
            return Err(SimError::InvalidParam("t_end must be in [1, 12] s"));
        }
        Ok(())
    }
}

fn staggered_energy(u_prev: &[f64], u_cur: &[f64], rho: f64, c: f64, dx: f64, dt: f64) -> f64 {
    let n = u_prev.len();
    let mut kinetic = 0.0;
    let mut potential = 0.0;
    for i in 0..n {
        let v = (u_cur[i] - u_prev[i]) / dt;
        kinetic += v * v;
        let j = (i + 1) % n;
        potential += (u_cur[j] - u_cur[i]) * (u_prev[j] - u_prev[i]);
    }
    0.5 * rho * dx * kinetic + 0.5 * rho * c * c / dx * potential
}

pub fn simulate_wave_fdtd(params: WaveFdtdParams) -> Result<WaveFdtdResult, SimError> {
    params.validate()?;
    const N: usize = 192;
    let length = WAVE_LENGTH_M;
    let dx = length / N as f64;
    let m = params.mode.round();
    let k = std::f64::consts::TAU * m / length;
    let omega = params.c * k;
    let frequency = m * params.c / length;
    let dt = params.cfl * dx / params.c;
    let r = params.cfl;
    let r2 = r * r;
    let steps = (params.t_end / dt).ceil() as usize;
    let stride = (steps / 220).max(1);
    let n_frames = steps / stride + 2;

    let mut u_prev = vec![0.0; N];
    let mut u_cur = vec![0.0; N];
    let mut u_next = vec![0.0; N];
    let mut v0 = vec![0.0; N];
    // Fifth-order Taylor start for the cosine mode. This is algebraically
    // identical to the standard second-order start plus higher time terms and
    // avoids an O(dt^3) amplitude bias near the Courant boundary.
    let wt = omega * dt;
    let cwt = 1.0 - 0.5 * wt * wt + wt.powi(4) / 24.0;
    let swt_over_wt = 1.0 - wt * wt / 6.0 + wt.powi(4) / 120.0;
    for i in 0..N {
        let x = i as f64 * dx;
        let base = params.amplitude * (k * x).cos();
        v0[i] = params.traveling * omega * params.amplitude * (k * x).sin();
        // u_prev is the time-reversed Taylor start u(-dt); u_cur is u(0).
        // The leapfrog iteration with index `step` therefore produces u(step*dt).
        u_prev[i] = base * cwt - dt * v0[i] * swt_over_wt;
        u_cur[i] = base;
    }

    let mut frame_times = Vec::with_capacity(n_frames);
    let mut frames = Vec::with_capacity(n_frames * N);
    let mut probe_t = Vec::with_capacity(n_frames);
    let mut probe_u = Vec::with_capacity(n_frames);
    let mut energy_t = Vec::with_capacity(n_frames);
    let mut energy_density = Vec::with_capacity(n_frames);
    let mut max_abs_u = 0.0_f64;

    // Stored frames describe u(x,t) at t = 0, stride*dt, ...; energy is measured
    // between two consecutive integer-time states, centred at (step-0.5)*dt.
    for i in 0..N {
        let u0 = params.amplitude * (k * i as f64 * dx).cos();
        frames.push(u0 as f32);
        max_abs_u = max_abs_u.max(u0.abs());
    }
    frame_times.push(0.0);
    probe_t.push(0.0);
    probe_u.push(params.amplitude * (k * (N / 2) as f64 * dx).cos());

    let mut e0 = 0.0_f64;
    let mut drift = 0.0_f64;
    let mut energy_sum = 0.0_f64;
    let mut energy_count = 0_usize;

    for step in 1..=steps {
        for i in 0..N {
            let l = (i + N - 1) % N;
            let rr = (i + 1) % N;
            u_next[i] = 2.0 * u_cur[i] - u_prev[i] + r2 * (u_cur[l] - 2.0 * u_cur[i] + u_cur[rr]);
        }
        u_prev.copy_from_slice(&u_cur);
        u_cur.copy_from_slice(&u_next);
        let e = staggered_energy(&u_prev, &u_cur, params.rho, params.c, dx, dt);
        if step == 1 {
            e0 = e.max(1e-300);
        }
        drift = drift.max((e - e0).abs() / e0);
        energy_sum += e / length;
        energy_count += 1;

        if step % stride == 0 || step == steps {
            let t = step as f64 * dt;
            frame_times.push(t);
            probe_t.push(t);
            probe_u.push(u_cur[N / 2]);
            energy_t.push((step as f64 - 0.5) * dt);
            energy_density.push(e / length);
            for &u in &u_cur {
                frames.push(u as f32);
                max_abs_u = max_abs_u.max(u.abs());
            }
        }
    }

    let measured = if energy_count > 0 { energy_sum / energy_count as f64 } else { 0.0 };
    let traveling_theory_density = 0.5 * params.rho * omega * omega * params.amplitude * params.amplitude;
    let expected_density = traveling_theory_density * 0.5 * (1.0 + params.traveling * params.traveling);
    let density_ratio = if expected_density > 0.0 { measured / expected_density } else { 1.0 };

    Ok(WaveFdtdResult {
        n: N,
        length,
        frequency,
        period: 1.0 / frequency,
        c: params.c,
        mode: m,
        cfl: params.cfl,
        rho: params.rho,
        t_end: steps as f64 * dt,
        dt,
        frame_times,
        frames,
        probe_t,
        probe_u,
        energy_t,
        energy_density,
        traveling_theory_density,
        expected_density,
        density_ratio,
        energy_rel_drift: drift,
        max_abs_u,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn base() -> WaveFdtdParams {
        WaveFdtdParams::default()
    }

    #[test]
    fn traveling_wave_energy_density_matches_plane_wave_theory() {
        let r = simulate_wave_fdtd(base()).unwrap();
        assert!((r.frequency - 0.5).abs() < 1e-14);
        assert!((r.period - 2.0).abs() < 1e-14);
        assert!(r.frames.len() == r.n * r.frame_times.len());
        assert!(r.energy_rel_drift < 1e-8, "energy drift {}", r.energy_rel_drift);
        let theory = 0.5 * 1.0 * (std::f64::consts::TAU * 0.5).powi(2) * 0.5_f64.powi(2);
        assert!((r.traveling_theory_density - theory).abs() < 1e-14);
        assert!((r.density_ratio - 1.0).abs() < 0.02, "density ratio {}", r.density_ratio);
        assert!(r.max_abs_u > 0.45 && r.max_abs_u < 0.6);
    }

    #[test]
    fn standing_wave_has_half_the_traveling_energy_density() {
        let mut p = base();
        p.traveling = 0.0;
        let r = simulate_wave_fdtd(p).unwrap();
        assert!(r.energy_rel_drift < 1e-8, "energy drift {}", r.energy_rel_drift);
        assert!((r.traveling_theory_density / 2.0 - r.expected_density).abs() < 1e-14);
        assert!((r.density_ratio - 1.0).abs() < 0.02, "density ratio {}", r.density_ratio);
    }

    #[test]
    fn mixed_wave_density_follows_one_plus_traveling_squared() {
        let mut p = base();
        p.traveling = 0.5;
        let r = simulate_wave_fdtd(p).unwrap();
        let expected = r.traveling_theory_density * 0.5 * (1.0 + 0.25);
        assert!((r.expected_density - expected).abs() < 1e-13);
        assert!((r.density_ratio - 1.0).abs() < 0.02, "density ratio {}", r.density_ratio);
    }

    #[test]
    fn courant_one_and_higher_mode_run_without_growth() {
        let mut p = base();
        p.cfl = 1.0;
        p.mode = 4.0;
        p.c = 0.7;
        p.t_end = 4.0;
        let r = simulate_wave_fdtd(p).unwrap();
        assert!(r.energy_rel_drift < 1e-8, "energy drift {}", r.energy_rel_drift);
        assert!(r.max_abs_u <= p.amplitude + 1e-4, "amplitude {}", r.max_abs_u);
        let total = r.energy_density.len();
        assert!(total > 8);
        assert!(r.energy_density.iter().all(|e| e.is_finite() && *e > 0.0));
    }

    #[test]
    fn rejects_cfl_above_one_and_fractional_mode() {
        let mut p = base();
        p.cfl = 1.01;
        assert!(simulate_wave_fdtd(p).is_err());
        let mut p = base();
        p.mode = 1.5;
        assert!(simulate_wave_fdtd(p).is_err());
    }

    #[test]
    fn recorded_times_match_the_analytic_mode_and_staggered_energy() {
        let p = base();
        let r = simulate_wave_fdtd(p).unwrap();
        let k = std::f64::consts::TAU * p.mode / r.length;
        let omega = p.c * k;
        let n = r.n;
        let last = r.frame_times.len() - 1;
        assert!((r.frame_times[last] - r.t_end).abs() < 1e-12);
        for &fi in &[1_usize, r.frame_times.len() / 2, last] {
            let t = r.frame_times[fi];
            for &xi in &[0_usize, 17, n / 2, n - 1] {
                let x = xi as f64 * r.length / n as f64;
                let expected = p.amplitude
                    * ((k * x).cos() * (omega * t).cos()
                        + p.traveling * (k * x).sin() * (omega * t).sin());
                let got = r.frames[fi * n + xi] as f64;
                assert!((got - expected).abs() < 0.003, "frame time {t}: got {got} expected {expected}");
            }
            let xprobe = (n / 2) as f64 * r.length / n as f64;
            let expected_probe = p.amplitude
                * ((k * xprobe).cos() * (omega * t).cos()
                    + p.traveling * (k * xprobe).sin() * (omega * t).sin());
            assert!((r.probe_u[fi] - expected_probe).abs() < 0.003);
        }
        // The first energy sample belongs to the first recorded step, not t=0.
        assert_eq!(r.energy_t.len(), r.frame_times.len() - 1);
        for k in 0..r.energy_t.len() {
            let expected_t = r.frame_times[k + 1] - 0.5 * r.dt;
            assert!((r.energy_t[k] - expected_t).abs() < 1e-12, "energy time {}", r.energy_t[k]);
        }
    }
}
