//! Nonlinear Schrodinger equation solved by the symmetric split-step Fourier method.
//!
//! Fiber convention (anomalous dispersion beta2 < 0):
//!   i dA/dz = (|beta2|/2) d^2A/dT^2 - gamma |A|^2 A
//! Input: A(0,T) = N sqrt(|beta2|/(gamma T0^2)) sech(T/T0), N = soliton order.
//! Units: T0 in ps, T in ps, z in km, beta2 in ps^2/km, gamma in 1/(W km),
//! A in sqrt(W). L_D = T0^2/|beta2| (km).

const N: usize = 1024;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SolitonParams {
    pub order: f64,
    pub t0_ps: f64,
    pub beta2_ps2_km: f64,
    pub gamma_per_w_km: f64,
    pub z_ld: f64,
}

impl Default for SolitonParams {
    fn default() -> Self {
        Self {
            order: 1.0,
            t0_ps: 1.0,
            beta2_ps2_km: 20.0,
            gamma_per_w_km: 1.3,
            z_ld: 3.0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct SolitonResult {
    pub l_d_km: f64,
    pub z_end_km: f64,
    pub p_soliton_w: f64,
    pub peak_init_w: f64,
    pub peak_final_w: f64,
    pub energy_init: f64,
    pub energy_final: f64,
    pub energy_rel_err: f64,
    pub map_z_ld: Vec<f32>,
    pub map_t_ps: Vec<f32>,
    pub map_power: Vec<f32>,
    pub profile_t_ps: Vec<f32>,
    pub profile_init: Vec<f32>,
    pub profile_final: Vec<f32>,
    pub peak_z_ld: Vec<f32>,
    pub peak_power: Vec<f32>,
}

#[derive(Debug, Clone, Copy, Default)]
struct Plex {
    re: f64,
    im: f64,
}

impl Plex {
    fn new(re: f64, im: f64) -> Self {
        Self { re, im }
    }
    fn add(self, o: Plex) -> Plex {
        Plex::new(self.re + o.re, self.im + o.im)
    }
    fn sub(self, o: Plex) -> Plex {
        Plex::new(self.re - o.re, self.im - o.im)
    }
    fn mul(self, o: Plex) -> Plex {
        Plex::new(self.re * o.re - self.im * o.im, self.re * o.im + self.im * o.re)
    }
    fn scale(self, s: f64) -> Plex {
        Plex::new(self.re * s, self.im * s)
    }
    fn norm2(self) -> f64 {
        self.re * self.re + self.im * self.im
    }
    fn cis(phase: f64) -> Plex {
        Plex::new(phase.cos(), phase.sin())
    }
}

fn fft(a: &mut [Plex], inverse: bool) {
    let n = a.len();
    debug_assert!(n.is_power_of_two());
    let mut j = 0usize;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j ^= bit;
        if i < j {
            a.swap(i, j);
        }
    }
    let mut len = 2usize;
    while len <= n {
        let ang = 2.0 * std::f64::consts::PI / len as f64 * if inverse { 1.0 } else { -1.0 };
        let wlen = Plex::cis(ang);
        let mut i = 0;
        while i < n {
            let mut w = Plex::new(1.0, 0.0);
            for j in 0..len / 2 {
                let u = a[i + j];
                let v = a[i + j + len / 2].mul(w);
                a[i + j] = u.add(v);
                a[i + j + len / 2] = u.sub(v);
                w = w.mul(wlen);
            }
            i += len;
        }
        len <<= 1;
    }
    if inverse {
        let inv = 1.0 / n as f64;
        for v in a.iter_mut() {
            *v = v.scale(inv);
        }
    }
}

fn validate(p: &SolitonParams) -> Result<(), String> {
    let vals = [p.order, p.t0_ps, p.beta2_ps2_km, p.gamma_per_w_km, p.z_ld];
    if !vals.iter().all(|v| v.is_finite()) {
        return Err("参数必须为有限数".into());
    }
    if !(0.2..=3.0).contains(&p.order) {
        return Err("孤子阶数超出范围 0.2-3.0".into());
    }
    if !(0.3..=5.0).contains(&p.t0_ps) {
        return Err("脉宽 T0 超出范围 0.3-5.0 ps".into());
    }
    if !(5.0..=100.0).contains(&p.beta2_ps2_km) {
        return Err("色散 |beta2| 超出范围 5-100 ps^2/km".into());
    }
    if !(0.2..=10.0).contains(&p.gamma_per_w_km) {
        return Err("非线性系数 gamma 超出范围 0.2-10 1/(W km)".into());
    }
    if !(0.2..=8.0).contains(&p.z_ld) {
        return Err("传输距离超出范围 0.2-8.0 L_D".into());
    }
    Ok(())
}

pub fn simulate_soliton(p: SolitonParams) -> Result<SolitonResult, String> {
    validate(&p)?;
    let l_d = p.t0_ps * p.t0_ps / p.beta2_ps2_km;
    let z_end = p.z_ld * l_d;
    let p_soliton = p.beta2_ps2_km / (p.gamma_per_w_km * p.t0_ps * p.t0_ps);
    let amp0 = p.order * p_soliton.sqrt();
    let span = 32.0 * p.t0_ps;
    let dt = span / N as f64;

    let mut field: Vec<Plex> = (0..N)
        .map(|j| {
            let t = (j as f64 - (N / 2) as f64) * dt;
            let amp = amp0 / (t / p.t0_ps).cosh();
            Plex::new(amp, 0.0)
        })
        .collect();

    // Initial diagnostic values.
    let energy = |psi: &[Plex]| -> f64 { psi.iter().map(|v| v.norm2()).sum::<f64>() * dt };
    let energy_init = energy(&field);
    let peak_init = field.iter().map(|v| v.norm2()).fold(0.0_f64, f64::max);

    // Angular frequency grid for the FFT ordering.
    let omega: Vec<f64> = (0..N)
        .map(|k| {
            let kk = if k <= N / 2 { k as isize } else { k as isize - N as isize };
            2.0 * std::f64::consts::PI * kk as f64 / span
        })
        .collect();

    let steps = ((p.z_ld * 200.0).round() as usize).clamp(40, 1600);
    let h_ld = p.z_ld / steps as f64; // step in L_D units
    let h_km = z_end / steps as f64;
    let nonlin_coef = p.gamma_per_w_km * h_km * 0.5;
    let lin_coef = p.beta2_ps2_km * h_km * 0.5;

    // Map row snapshot indices (81 rows) and T sampling window +-8 T0, 257 points.
    let rows = 81usize;
    let cols = 257usize;
    let col_start = N / 2 - 256;
    let col_step = 2usize;
    let mut map_z_ld = Vec::with_capacity(rows);
    let mut map_power = Vec::with_capacity(rows * cols);
    let mut peak_z_ld = Vec::with_capacity(rows);
    let mut peak_power = Vec::with_capacity(rows);

    let fill_row = |field: &[Plex], z: f64, map_power: &mut Vec<f32>, map_z: &mut Vec<f32>, peaks_z: &mut Vec<f32>, peaks: &mut Vec<f32>| {
        map_z.push(z as f32);
        let mut pk = 0.0_f64;
        for &v in field {
            pk = pk.max(v.norm2());
        }
        peaks_z.push(z as f32);
        peaks.push(pk as f32);
        for c in 0..cols {
            let idx = col_start + c * col_step;
            map_power.push(field[idx].norm2() as f32);
        }
    };

    fill_row(&field, 0.0, &mut map_power, &mut map_z_ld, &mut peak_z_ld, &mut peak_power);
    let mut next_row = 1usize;

    for step in 1..=steps {
        // Half nonlinear step.
        for v in field.iter_mut() {
            let phase = -nonlin_coef * v.norm2();
            *v = v.mul(Plex::cis(phase));
        }
        // Full linear step in frequency domain.
        fft(&mut field, false);
        for (v, w) in field.iter_mut().zip(omega.iter()) {
            let phase = lin_coef * w * w;
            *v = v.mul(Plex::cis(phase));
        }
        fft(&mut field, true);
        // Second half nonlinear step.
        for v in field.iter_mut() {
            let phase = -nonlin_coef * v.norm2();
            *v = v.mul(Plex::cis(phase));
        }
        let z_here = step as f64 * h_ld;
        if next_row < rows && (step * (rows - 1) / steps) >= next_row {
            fill_row(&field, z_here, &mut map_power, &mut map_z_ld, &mut peak_z_ld, &mut peak_power);
            next_row += 1;
        }
    }

    let energy_final = energy(&field);
    let peak_final = field.iter().map(|v| v.norm2()).fold(0.0_f64, f64::max);

    let map_t_ps: Vec<f32> = (0..cols)
        .map(|c| (((col_start + c * col_step) as f64 - (N / 2) as f64) * dt) as f32)
        .collect();
    let profile_t_ps = map_t_ps.clone();
    let profile_init: Vec<f32> = (0..cols)
        .map(|c| {
            let t = map_t_ps[c] as f64;
            let amp = amp0 / (t / p.t0_ps).cosh();
            (amp * amp) as f32
        })
        .collect();
    let profile_final: Vec<f32> = (0..cols)
        .map(|c| field[col_start + c * col_step].norm2() as f32)
        .collect();

    Ok(SolitonResult {
        l_d_km: l_d,
        z_end_km: z_end,
        p_soliton_w: p_soliton,
        peak_init_w: peak_init,
        peak_final_w: peak_final,
        energy_init,
        energy_final,
        energy_rel_err: (energy_final - energy_init).abs() / energy_init.max(1e-300),
        map_z_ld,
        map_t_ps,
        map_power,
        profile_t_ps,
        profile_init,
        profile_final,
        peak_z_ld,
        peak_power,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fft_roundtrip_and_parseval() {
        let mut a: Vec<Plex> = (0..N).map(|j| Plex::new((j as f64 * 0.1).sin(), 0.0)).collect();
        let original = a.clone();
        let e0: f64 = a.iter().map(|v| v.norm2()).sum();
        fft(&mut a, false);
        let e1: f64 = a.iter().map(|v| v.norm2()).sum::<f64>() / N as f64;
        assert!((e0 - e1).abs() / e0 < 1e-10);
        fft(&mut a, true);
        for (x, y) in a.iter().zip(original.iter()) {
            assert!((x.re - y.re).abs() < 1e-10 && (x.im - y.im).abs() < 1e-10);
        }
    }

    #[test]
    fn fundamental_soliton_keeps_shape_and_energy() {
        let p = SolitonParams {
            z_ld: 4.0,
            ..Default::default()
        };
        let r = simulate_soliton(p).unwrap();
        assert!(r.energy_rel_err < 1e-9, "energy rel err = {}", r.energy_rel_err);
        let peak_rel = (r.peak_final_w - r.peak_init_w).abs() / r.peak_init_w;
        assert!(peak_rel < 0.01, "peak rel change = {peak_rel}");
        // Symmetric fundamental soliton profile stays within a few percent pointwise.
        let mut max_rel = 0.0_f64;
        for (a, b) in r.profile_init.iter().zip(r.profile_final.iter()) {
            if *a > 0.05 {
                max_rel = max_rel.max(((*b - *a) as f64).abs() / *a as f64);
            }
        }
        assert!(max_rel < 0.03, "max pointwise rel diff = {max_rel}");
    }

    #[test]
    fn second_order_soliton_breathes_and_recurs() {
        let z_rec = std::f64::consts::FRAC_PI_2;
        let p = SolitonParams {
            order: 2.0,
            z_ld: z_rec,
            ..Default::default()
        };
        let r = simulate_soliton(p).unwrap();
        assert_eq!(r.peak_z_ld.len(), 81);
        // Peak power must vary along z and return close to its initial value at z0 = pi/2 L_D.
        let max_pk = r.peak_power.iter().cloned().fold(0.0_f32, f32::max) as f64;
        assert!(max_pk > 1.5 * r.peak_init_w, "max peak {max_pk}, init {}", r.peak_init_w);
        let rec_rel = (r.peak_final_w - r.peak_init_w).abs() / r.peak_init_w;
        assert!(rec_rel < 0.03, "recurrence rel diff = {rec_rel}");
        assert!(r.energy_rel_err < 1e-9);
    }

    #[test]
    fn smaller_order_diffracts_and_larger_compresses() {
        let low = simulate_soliton(SolitonParams { order: 0.5, ..Default::default() }).unwrap();
        let high = simulate_soliton(SolitonParams { order: 2.0, ..Default::default() }).unwrap();
        assert!(low.peak_final_w < low.peak_init_w);
        assert!(high.peak_power.iter().cloned().fold(0.0_f32, f32::max) > high.peak_init_w as f32);
    }

    #[test]
    fn rejects_bad_parameters() {
        assert!(simulate_soliton(SolitonParams { order: 0.0, ..Default::default() }).is_err());
        assert!(simulate_soliton(SolitonParams { t0_ps: f64::NAN, ..Default::default() }).is_err());
        assert!(simulate_soliton(SolitonParams { z_ld: 20.0, ..Default::default() }).is_err());
    }
}
