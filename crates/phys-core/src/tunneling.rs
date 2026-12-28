//! 1-D rectangular barrier: transfer-matrix transmission and Crank-Nicolson wavepacket.
//!
//! Units: energy in eV, length in nm, electron mass m_e.
//!   A = hbar^2/(2 m_e) = 0.0380998212 eV nm^2
//! Time is measured in tau = t / hbar_unit where 1 tau = hbar/eV = 0.6582 fs.
//!
//! Static transmission T(E) uses a 2x2 transfer matrix across the barrier.
//! The time evolution solves i dpsi/dtau = [-A d^2/dx^2 + V(x)] psi by
//! Crank-Nicolson with Dirichlet boundaries (unitary, second-order in dt).

use std::ops::{Add, Mul, Sub};

pub const A_EV_NM2: f64 = 0.038_099_821_2;
pub const HBAR_EV_FS: f64 = 0.658_211_956_9;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TunnelingParams {
    pub v0_ev: f64,
    pub width_nm: f64,
    pub energy_ev: f64,
    pub sigma_nm: f64,
}

impl Default for TunnelingParams {
    fn default() -> Self {
        Self {
            v0_ev: 0.8,
            width_nm: 0.8,
            energy_ev: 0.5,
            sigma_nm: 6.0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct TunnelingResult {
    pub t_at_e0: f64,
    pub t_weighted: f64,
    pub t_cn: f64,
    pub norm_error: f64,
    pub x_min: f64,
    pub x_max: f64,
    pub grid_n: usize,
    pub barrier_half_nm: f64,
    pub frame_times_fs: Vec<f32>,
    /// |psi(x,t)|^2 frames, each of length grid_n, in nm^-1.
    pub frames: Vec<f32>,
    pub p_left: Vec<f32>,
    pub p_barrier: Vec<f32>,
    pub p_right: Vec<f32>,
    pub te_energy_ev: Vec<f32>,
    pub te_log10: Vec<f32>,
}

#[derive(Debug, Clone, Copy, Default)]
struct C {
    re: f64,
    im: f64,
}

impl C {
    const ZERO: C = C { re: 0.0, im: 0.0 };
    fn new(re: f64, im: f64) -> C {
        C { re, im }
    }
    fn scale(self, s: f64) -> C {
        C::new(self.re * s, self.im * s)
    }
    fn norm2(self) -> f64 {
        self.re * self.re + self.im * self.im
    }
    fn abs(self) -> f64 {
        self.re.hypot(self.im)
    }
    fn sqrt_real(x: f64) -> C {
        if x >= 0.0 {
            C::new(x.sqrt(), 0.0)
        } else {
            C::new(0.0, (-x).sqrt())
        }
    }
    fn exp(self) -> C {
        let e = self.re.exp();
        C::new(e * self.im.cos(), e * self.im.sin())
    }
    fn cos(self) -> C {
        C::new(
            self.re.cos() * self.im.cosh(),
            -self.re.sin() * self.im.sinh(),
        )
    }
    fn sin(self) -> C {
        C::new(
            self.re.sin() * self.im.cosh(),
            self.re.cos() * self.im.sinh(),
        )
    }
    fn div(self, o: C) -> C {
        let d = o.norm2();
        C::new((self.re * o.re + self.im * o.im) / d, (self.im * o.re - self.re * o.im) / d)
    }
}

impl Add for C {
    type Output = C;
    fn add(self, o: C) -> C {
        C::new(self.re + o.re, self.im + o.im)
    }
}
impl Sub for C {
    type Output = C;
    fn sub(self, o: C) -> C {
        C::new(self.re - o.re, self.im - o.im)
    }
}
impl Mul for C {
    type Output = C;
    fn mul(self, o: C) -> C {
        C::new(self.re * o.re - self.im * o.im, self.re * o.im + self.im * o.re)
    }
}

/// Exact transmission coefficient of a rectangular barrier from a transfer matrix.
pub fn transmission_transfer(energy_ev: f64, v0_ev: f64, width_nm: f64) -> f64 {
    if energy_ev <= 0.0 {
        return 0.0;
    }
    if width_nm <= 0.0 || v0_ev == 0.0 {
        return 1.0;
    }
    let k0 = (energy_ev / A_EV_NM2).sqrt();
    let k2 = C::sqrt_real((energy_ev - v0_ev) / A_EV_NM2);
    let l = width_nm;
    let kl = k2.scale(l);
    let (m11, m12, m21);
    if k2.abs() < 1e-9 {
        m11 = C::new(1.0, 0.0);
        m12 = C::new(l, 0.0);
        m21 = C::ZERO;
    } else {
        let c = kl.cos();
        let s = kl.sin();
        m11 = c;
        m12 = s.div(k2);
        m21 = (k2 * s).scale(-1.0);
    }
    let ik0 = C::new(0.0, k0);
    let m22 = m11;
    // Boundary: (M21 - i k0 M11)(1+r) + (M22 - i k0 M12) i k0 (1-r) = 0
    let p = m21 - ik0 * m11;
    let q = (m22 - ik0 * m12) * ik0;
    let r = (p + q).scale(-1.0).div(p - q);
    let x = C::new(1.0, 0.0) + r;
    let y = ik0 * (C::new(1.0, 0.0) - r);
    let psi_l = m11 * x + m12 * y;
    // t = exp(-i k0 L) psi_l
    let phase = C::new(0.0, -k0 * l).exp();
    let t = phase * psi_l;
    t.norm2().clamp(0.0, 1.0)
}

/// Analytic rectangular-barrier transmission used as an independent check.
pub fn transmission_analytic(energy_ev: f64, v0_ev: f64, width_nm: f64) -> f64 {
    if energy_ev <= 0.0 {
        return 0.0;
    }
    if v0_ev <= 0.0 || width_nm <= 0.0 {
        return 1.0;
    }
    if (energy_ev - v0_ev).abs() < 1e-9 {
        let denom = 1.0 + v0_ev * width_nm * width_nm / (4.0 * A_EV_NM2);
        return 1.0 / denom;
    }
    if energy_ev < v0_ev {
        let kappa = ((v0_ev - energy_ev) / A_EV_NM2).sqrt();
        let sh = (kappa * width_nm).sinh();
        let denom = 1.0 + v0_ev * v0_ev * sh * sh / (4.0 * energy_ev * (v0_ev - energy_ev));
        1.0 / denom
    } else {
        let k2 = ((energy_ev - v0_ev) / A_EV_NM2).sqrt();
        let s = (k2 * width_nm).sin();
        let denom = 1.0 + v0_ev * v0_ev * s * s / (4.0 * energy_ev * (energy_ev - v0_ev));
        1.0 / denom
    }
}

fn validate(p: &TunnelingParams) -> Result<(), String> {
    let vals = [p.v0_ev, p.width_nm, p.energy_ev, p.sigma_nm];
    if !vals.iter().all(|v| v.is_finite()) {
        return Err("参数必须为有限数".into());
    }
    if !(0.1..=1.5).contains(&p.v0_ev) {
        return Err("势垒高度超出范围 0.1-1.5 eV".into());
    }
    if !(0.2..=2.0).contains(&p.width_nm) {
        return Err("势垒宽度超出范围 0.2-2.0 nm".into());
    }
    if !(0.15..=1.0).contains(&p.energy_ev) {
        return Err("入射能量超出范围 0.15-1.0 eV".into());
    }
    if !(3.0..=10.0).contains(&p.sigma_nm) {
        return Err("波包宽度超出范围 3-10 nm".into());
    }
    Ok(())
}

/// Weighted transmission over the initial Gaussian momentum distribution.
pub fn weighted_transmission(p: &TunnelingParams) -> f64 {
    let k0 = (p.energy_ev / A_EV_NM2).sqrt();
    let sigma = p.sigma_nm;
    let half_span = 6.0 / sigma;
    let lo = (k0 - half_span).max(0.0);
    let hi = k0 + half_span;
    let n = 1200usize;
    let dk = (hi - lo) / n as f64;
    let mut num = 0.0;
    for i in 0..=n {
        let k = lo + i as f64 * dk;
        let w = (-2.0 * sigma * sigma * (k - k0) * (k - k0)).exp();
        let t = transmission_transfer(A_EV_NM2 * k * k, p.v0_ev, p.width_nm);
        let coef = if i == 0 || i == n { 1.0 } else if i % 2 == 0 { 2.0 } else { 4.0 };
        num += coef * w * t;
    }
    num *= dk / 3.0;
    // Normalize by the full Gaussian integral over (-inf, inf).
    let denom = (std::f64::consts::PI / (2.0 * sigma * sigma)).sqrt();
    (num / denom).clamp(0.0, 1.0)
}

fn solve_tridiagonal(lower: C, diag: &[C], upper: C, rhs: &[C]) -> Vec<C> {
    let n = diag.len();
    let mut c_prime = vec![C::ZERO; n];
    let mut d_prime = vec![C::ZERO; n];
    c_prime[0] = upper.div(diag[0]);
    d_prime[0] = rhs[0].div(diag[0]);
    for i in 1..n {
        let denom = diag[i] - lower * c_prime[i - 1];
        c_prime[i] = if i + 1 < n { upper.div(denom) } else { C::ZERO };
        d_prime[i] = (rhs[i] - lower * d_prime[i - 1]).div(denom);
    }
    let mut x = vec![C::ZERO; n];
    x[n - 1] = d_prime[n - 1];
    for i in (0..n - 1).rev() {
        x[i] = d_prime[i] - c_prime[i] * x[i + 1];
    }
    x
}

pub fn simulate_tunneling(p: TunnelingParams) -> Result<TunnelingResult, String> {
    validate(&p)?;

    const N: usize = 1467;
    let x_min = -110.0_f64;
    let x_max = 110.0_f64;
    let dx = (x_max - x_min) / (N - 1) as f64;
    let x0 = -35.0_f64;
    let k0 = (p.energy_ev / A_EV_NM2).sqrt();
    let half = p.width_nm / 2.0;

    // Initial Gaussian wavepacket normalized on the grid.
    let mut psi = vec![C::ZERO; N];
    let mut norm = 0.0;
    for (i, v) in psi.iter_mut().enumerate() {
        let x = x_min + i as f64 * dx;
        let g = (-(x - x0) * (x - x0) / (4.0 * p.sigma_nm * p.sigma_nm)).exp();
        let re = g * (k0 * x).cos();
        let im = g * (k0 * x).sin();
        *v = C::new(re, im);
        norm += re * re + im * im;
    }
    let scale = 1.0 / (norm * dx).sqrt();
    for v in &mut psi {
        *v = v.scale(scale);
    }

    // Potential on the grid, averaged over each cell so that a barrier edge
    // between grid points keeps the correct integrated strength.
    let mut vgrid = vec![0.0_f64; N];
    for (i, v) in vgrid.iter_mut().enumerate() {
        let x = x_min + i as f64 * dx;
        let lo = (x - dx * 0.5).max(-half);
        let hi = (x + dx * 0.5).min(half);
        if hi > lo {
            *v = p.v0_ev * (hi - lo) / dx;
        }
    }

    // Crank-Nicolson coefficients. Use the discrete-lattice group velocity for the
    // planned travel distance so the packet is fully separated at the final frame.
    let vg = 2.0 * A_EV_NM2 * (k0 * dx).sin() / dx; // nm per tau
    let tau_end = (90.0 / vg).clamp(200.0, 900.0);
    let steps = ((tau_end / 0.08).ceil() as usize).clamp(2500, 12000);
    let dt = tau_end / steps as f64;
    let off = C::new(-A_EV_NM2 / (dx * dx), 0.0);
    let ihalf = C::new(0.0, dt * 0.5);
    let mut diag = vec![C::ZERO; N];
    for i in 0..N {
        let hdiag = 2.0 * A_EV_NM2 / (dx * dx) + vgrid[i];
        diag[i] = C::new(1.0, 0.0) + ihalf.scale(hdiag);
    }
    let lower = ihalf * off;
    let upper = lower;

    let snap_count = 56usize;
    let snap_every = (steps / (snap_count - 1)).max(1);
    let mut frame_times = Vec::with_capacity(snap_count);
    let mut frames = Vec::with_capacity(snap_count * N);
    let mut p_left = Vec::with_capacity(snap_count);
    let mut p_barrier = Vec::with_capacity(snap_count);
    let mut p_right = Vec::with_capacity(snap_count);

    let mut record = |step_idx: usize, psi: &[C]| {
        let mut pl = 0.0;
        let mut pb = 0.0;
        let mut pr = 0.0;
        let mut dens = Vec::with_capacity(N);
        for i in 0..N {
            let x = x_min + i as f64 * dx;
            let d = psi[i].norm2();
            dens.push(d as f32);
            if x < -half {
                pl += d * dx;
            } else if x > half {
                pr += d * dx;
            } else {
                pb += d * dx;
            }
        }
        frames.extend_from_slice(&dens);
        frame_times.push((step_idx as f64 * dt * HBAR_EV_FS) as f32);
        p_left.push(pl as f32);
        p_barrier.push(pb as f32);
        p_right.push(pr as f32);
    };

    record(0, &psi);
    let mut rhs = vec![C::ZERO; N];
    for step in 1..=steps {
        // RHS = (I - i dt/2 H) psi
        for i in 0..N {
            let neighbor = if i == 0 {
                C::ZERO
            } else if i == N - 1 {
                C::ZERO
            } else {
                psi[i - 1] + psi[i + 1]
            };
            let hdiag = 2.0 * A_EV_NM2 / (dx * dx) + vgrid[i];
            // H off-diagonal is -A/dx^2, so -i dt/2 * off = +i dt/2 * A/dx^2.
            let off_c = C::new(0.0, A_EV_NM2 / (dx * dx) * dt * 0.5);
            rhs[i] = psi[i] * C::new(1.0, -dt * 0.5 * hdiag) + off_c * neighbor;
        }
        let new_psi = solve_tridiagonal(lower, &diag, upper, &rhs);
        psi = new_psi;
        if step % snap_every == 0 || step == steps {
            record(step, &psi);
        }
    }

    let mut norm_final = 0.0;
    for v in &psi {
        norm_final += v.norm2() * dx;
    }
    let t_cn = *p_right.last().unwrap_or(&0.0) as f64;

    // T(E) curve across a fixed window that covers both below- and above-barrier regions.
    let e_max = 2.5_f64.max(p.v0_ev * 1.8);
    let curve_n = 180usize;
    let mut te_energy = Vec::with_capacity(curve_n);
    let mut te_log10 = Vec::with_capacity(curve_n);
    for i in 0..curve_n {
        let e = 0.01 * (e_max / 0.01).powf(i as f64 / (curve_n - 1) as f64);
        let t = transmission_transfer(e, p.v0_ev, p.width_nm).max(1e-300);
        te_energy.push(e as f32);
        te_log10.push(t.log10() as f32);
    }

    Ok(TunnelingResult {
        t_at_e0: transmission_transfer(p.energy_ev, p.v0_ev, p.width_nm),
        t_weighted: weighted_transmission(&p),
        t_cn,
        norm_error: (norm_final - 1.0).abs(),
        x_min,
        x_max,
        grid_n: N,
        barrier_half_nm: half,
        frame_times_fs: frame_times,
        frames,
        p_left,
        p_barrier,
        p_right,
        te_energy_ev: te_energy,
        te_log10,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn transfer_matches_analytic_below_and_above() {
        for &(e, v0, w) in &[
            (0.5, 0.8, 0.8),
            (0.2, 1.0, 1.2),
            (0.99, 1.0, 1.0),
            (1.0, 1.0, 1.0),
            (1.5, 1.0, 1.0),
            (0.5, 0.5, 0.8),
            (2.0, 0.3, 0.5),
        ] {
            let a = transmission_transfer(e, v0, w);
            let b = transmission_analytic(e, v0, w);
            assert!((a - b).abs() < 1e-10, "E={e} V0={v0} w={w}: {a} vs {b}");
        }
    }

    #[test]
    fn transmission_is_bounded_and_decays_with_width() {
        let t1 = transmission_analytic(0.5, 1.0, 0.5);
        let t2 = transmission_analytic(0.5, 1.0, 1.0);
        let t3 = transmission_analytic(0.5, 1.0, 1.5);
        assert!(t1 > t2 && t2 > t3 && t3 > 0.0);
        assert!(t1 <= 1.0 && t3 >= 0.0);
    }

    #[test]
    fn cn_conserves_norm_without_barrier() {
        let p = TunnelingParams {
            v0_ev: 0.1,
            width_nm: 0.2,
            energy_ev: 0.8,
            sigma_nm: 6.0,
        };
        let r = simulate_tunneling(p).unwrap();
        assert!(r.norm_error < 1e-9, "norm error = {}", r.norm_error);
    }

    #[test]
    fn cn_transmission_matches_weighted_analytic() {
        let p = TunnelingParams::default();
        let r = simulate_tunneling(p).unwrap();
        let diff = (r.t_cn - r.t_weighted).abs();
        assert!(
            diff < 0.02 || diff / r.t_weighted.max(1e-6) < 0.15,
            "t_cn={} t_weighted={} t_at_e0={}",
            r.t_cn,
            r.t_weighted,
            r.t_at_e0
        );
        assert!(r.norm_error < 1e-8, "norm error {}", r.norm_error);
        // Probability split stays normalized.
        let last = r.p_left.len() - 1;
        let sum = r.p_left[last] + r.p_barrier[last] + r.p_right[last];
        assert!((sum - 1.0).abs() < 1e-4, "sum={sum}");
    }

    #[test]
    fn rejects_bad_parameters() {
        assert!(simulate_tunneling(TunnelingParams { v0_ev: -1.0, ..Default::default() }).is_err());
        assert!(simulate_tunneling(TunnelingParams { sigma_nm: 0.1, ..Default::default() }).is_err());
        assert!(simulate_tunneling(TunnelingParams { energy_ev: f64::NAN, ..Default::default() }).is_err());
    }
}
