//! P.1 (Chapter 7): split-step Fourier evolution of an electron wavepacket through a sech^2 barrier.
use crate::SimError;
const HBAR: f64 = 0.658_211_956_9; // eV fs
const KIN: f64 = 0.038_099_821_2; // hbar^2/(2 m_e), eV nm^2
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Sech2Params { pub energy_ev: f64, pub barrier_ev: f64, pub barrier_width_nm: f64, pub packet_width_nm: f64, pub x_span_nm: f64, pub duration_fs: f64 }
impl Default for Sech2Params { fn default() -> Self { Self { energy_ev: 0.5, barrier_ev: 1.0, barrier_width_nm: 1.0, packet_width_nm: 8.0, x_span_nm: 160.0, duration_fs: 80.0 } } }
#[derive(Debug, Clone, PartialEq)]
pub struct Sech2Result { pub energy_ev: f64, pub barrier_ev: f64, pub barrier_width_nm: f64, pub packet_width_nm: f64, pub x_span_nm: f64, pub duration_fs: f64, pub dt_fs: f64, pub steps: usize, pub grid_points: usize,
    pub x_nm: Vec<f64>, pub potential_ev: Vec<f64>, pub probability_initial: Vec<f64>, pub probability_final: Vec<f64>, pub k_nm_inv: Vec<f64>, pub momentum_initial: Vec<f64>, pub momentum_final: Vec<f64>,
    pub transmission: f64, pub reflection: f64, pub norm_final: f64, pub norm_error: f64, pub mean_x_final_nm: f64, pub spreading_initial_nm: f64, pub spreading_final_nm: f64 }
impl Sech2Params { pub fn validate(&self) -> Result<(), SimError> {
    for (v, lo, hi) in [(self.energy_ev, 0.05, 2.0), (self.barrier_ev, 0.1, 3.0), (self.barrier_width_nm, 0.4, 5.0), (self.packet_width_nm, 2.0, 20.0), (self.x_span_nm, 60.0, 300.0), (self.duration_fs, 20.0, 200.0)] {
        if !v.is_finite() || v < lo || v > hi { return Err(SimError::InvalidParam("sech2 wavepacket parameter out of range")); }
    } if self.packet_width_nm > self.x_span_nm / 5.0 { return Err(SimError::InvalidParam("packet_width_nm must be at most x_span_nm/5")); } Ok(()) } }
fn fft(re: &mut [f64], im: &mut [f64], inverse: bool) {
    let n = re.len(); let mut j = 0usize;
    for i in 1..n { let mut bit = n >> 1; while j & bit != 0 { j ^= bit; bit >>= 1; } j ^= bit; if i < j { re.swap(i, j); im.swap(i, j); } }
    let mut len = 2usize;
    while len <= n { let ang = 2.0 * std::f64::consts::PI / len as f64 * if inverse { 1.0 } else { -1.0 }; let wr = ang.cos(); let wi = ang.sin();
        for start in (0..n).step_by(len) { let (mut cr, mut ci) = (1.0, 0.0); for k in 0..len / 2 { let a = start + k; let b = a + len / 2; let xr = re[b] * cr - im[b] * ci; let xi = re[b] * ci + im[b] * cr; let ur = re[a]; let ui = im[a]; re[a] = ur + xr; im[a] = ui + xi; re[b] = ur - xr; im[b] = ui - xi; let nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
        len <<= 1; }
    if inverse { for v in re.iter_mut() { *v /= n as f64; } for v in im.iter_mut() { *v /= n as f64; } }
}
pub fn simulate_sech2(p: Sech2Params) -> Result<Sech2Result, SimError> {
    p.validate()?; let n = 512usize; let l = p.x_span_nm; let dx = l / n as f64; let x0 = -0.2 * l; let k0 = (p.energy_ev / KIN).sqrt(); let sigma = p.packet_width_nm;
    let mut x_nm = Vec::with_capacity(n); let mut potential = Vec::with_capacity(n); let mut re0 = vec![0.0; n]; let mut im0 = vec![0.0; n];
    for j in 0..n { let x = -l / 2.0 + j as f64 * dx; x_nm.push(x); let s = (x / p.barrier_width_nm).cosh(); potential.push(p.barrier_ev / (s * s)); let g = (-0.5 * ((x - x0) / sigma).powi(2)).exp(); let phase = k0 * x; re0[j] = g * phase.cos(); im0[j] = g * phase.sin(); }
    let mut norm0 = 0.0; for j in 0..n { norm0 += (re0[j] * re0[j] + im0[j] * im0[j]) * dx; } let inv = 1.0 / norm0.sqrt(); for j in 0..n { re0[j] *= inv; im0[j] *= inv; }
    let prob0: Vec<f64> = (0..n).map(|j| re0[j] * re0[j] + im0[j] * im0[j]).collect(); let mut re_k0 = re0.clone(); let mut im_k0 = im0.clone(); fft(&mut re_k0, &mut im_k0, false);
    let mut pk0 = vec![0.0; n]; for j in 0..n { pk0[j] = (re_k0[j] * re_k0[j] + im_k0[j] * im_k0[j]) * l * l / (2.0 * std::f64::consts::PI * (n * n) as f64); }
    let dt = 0.05_f64; let steps = (p.duration_fs / dt).round() as usize; let mut re = re0.clone(); let mut im = im0.clone();
    let mut k_nm_inv = Vec::with_capacity(n);
    for j in 0..n { let m = if j < n / 2 { j as i32 } else { j as i32 - n as i32 }; k_nm_inv.push(2.0 * std::f64::consts::PI * m as f64 / l); }
    for _ in 0..steps {
        for j in 0..n { let ph = -potential[j] * dt / (2.0 * HBAR); let (s, c) = ph.sin_cos(); let nr = re[j] * c - im[j] * s; let ni = re[j] * s + im[j] * c; re[j] = nr; im[j] = ni; }
        fft(&mut re, &mut im, false);
        for j in 0..n { let ph = -KIN * k_nm_inv[j] * k_nm_inv[j] * dt / HBAR; let (s, c) = ph.sin_cos(); let nr = re[j] * c - im[j] * s; let ni = re[j] * s + im[j] * c; re[j] = nr; im[j] = ni; }
        fft(&mut re, &mut im, true);
        for j in 0..n { let ph = -potential[j] * dt / (2.0 * HBAR); let (s, c) = ph.sin_cos(); let nr = re[j] * c - im[j] * s; let ni = re[j] * s + im[j] * c; re[j] = nr; im[j] = ni; }
    }
    let mut pf = Vec::with_capacity(n); let mut norm = 0.0; let mut mean = 0.0; let mut trans = 0.0; let mut refl = 0.0; let mut var = 0.0;
    for j in 0..n { let q = re[j] * re[j] + im[j] * im[j]; pf.push(q); let w = q * dx; norm += w; mean += w * x_nm[j]; if x_nm[j] > 0.0 { trans += w; } else { refl += w; } }
    let mut re_k = re.clone(); let mut im_k = im.clone(); fft(&mut re_k, &mut im_k, false); let mut pkf = vec![0.0; n];
    for j in 0..n { pkf[j] = (re_k[j] * re_k[j] + im_k[j] * im_k[j]) * l * l / (2.0 * std::f64::consts::PI * (n * n) as f64); }
    for j in 0..n { var += (re[j] * re[j] + im[j] * im[j]) * dx * (x_nm[j] - mean).powi(2); }
    let mut m0 = 0.0; let mut m2 = 0.0; for j in 0..n { let w = prob0[j] * dx; m0 += w * x_nm[j]; m2 += w * x_nm[j] * x_nm[j]; }
    let mean0 = m0; let spread0 = (m2 - m0 * m0).max(0.0).sqrt();
    Ok(Sech2Result { energy_ev: p.energy_ev, barrier_ev: p.barrier_ev, barrier_width_nm: p.barrier_width_nm, packet_width_nm: p.packet_width_nm, x_span_nm: p.x_span_nm, duration_fs: p.duration_fs, dt_fs: dt, steps, grid_points: n, x_nm, potential_ev: potential, probability_initial: prob0, probability_final: pf, k_nm_inv, momentum_initial: pk0, momentum_final: pkf, transmission: trans, reflection: refl, norm_final: norm, norm_error: (norm - 1.0).abs(), mean_x_final_nm: mean, spreading_initial_nm: spread0, spreading_final_nm: var.sqrt() })
}
#[cfg(test)] mod tests { use super::*;
 #[test] fn norm_and_probability_split_are_conserved() { let r = simulate_sech2(Sech2Params::default()).unwrap(); assert!(r.norm_error < 1e-9, "norm {}", r.norm_error); assert!((r.transmission + r.reflection - 1.0).abs() < 1e-9); assert!(r.transmission > 0.0 && r.reflection > 0.0, "T {} R {}", r.transmission, r.reflection); }
 #[test] fn tunneling_probability_decreases_with_barrier_height_and_width() { let p = Sech2Params::default(); let a = simulate_sech2(p).unwrap(); let b = simulate_sech2(Sech2Params { barrier_ev: 2.0, ..p }).unwrap(); let c = simulate_sech2(Sech2Params { barrier_width_nm: 2.0, ..p }).unwrap(); assert!(b.transmission < a.transmission); assert!(c.transmission < a.transmission); assert!(a.transmission > 0.0); }
 #[test] fn above_barrier_packet_mostly_transmits_and_is_deterministic() { let p = Sech2Params { energy_ev: 1.9, barrier_ev: 0.1, duration_fs: 100.0, ..Sech2Params::default() }; let r = simulate_sech2(p).unwrap(); assert!(r.transmission > 0.5, "T {}", r.transmission); assert_eq!(r.probability_final, simulate_sech2(p).unwrap().probability_final); }
 #[test] fn invalid_parameters() { let p = Sech2Params::default(); assert!(simulate_sech2(Sech2Params { energy_ev: 0.0, ..p }).is_err()); assert!(simulate_sech2(Sech2Params { packet_width_nm: 100.0, ..p }).is_err()); } }
