//! Chapter 3 (M2.2): simplified 2-D DSMC flow past a circular obstacle.

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct DsmcParams {
    pub kn: f64,
    pub mach: f64,
    pub particles: f64,
    pub temp_inf_k: f64,
    pub steps: f64,
}

impl Default for DsmcParams {
    fn default() -> Self {
        Self { kn: 0.3, mach: 0.6, particles: 600.0, temp_inf_k: 300.0, steps: 160.0 }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct DsmcResult {
    pub kn: f64,
    pub mach: f64,
    pub particles: usize,
    pub steps: usize,
    pub temp_inf_k: f64,
    pub dt_s: f64,
    pub lambda_m: f64,
    pub vbar_m_s: f64,
    pub sound_speed_m_s: f64,
    pub inflow_speed_m_s: f64,
    pub collision_rate_s: f64,
    pub realized_collision_rate_s: f64,
    pub collisions: usize,
    pub domain_lx_m: f64,
    pub domain_ly_m: f64,
    pub obstacle_center_x_m: f64,
    pub obstacle_radius_m: f64,
    pub frame_times_s: Vec<f64>,
    pub frames_pos: Vec<f32>,
    pub frames_speed: Vec<f32>,
    /// Bulk thermal temperature evaluated at every stored animation frame (starting at t=0).
    pub frame_temp_k: Vec<f64>,
    pub sample_times_s: Vec<f64>,
    pub sample_temp_k: Vec<f64>,
    pub speed_bins_m_s: Vec<f64>,
    pub speed_hist_pdf: Vec<f64>,
    pub temp_measured_k: f64,
    pub temp_rel_error: f64,
    pub mean_vx_m_s: f64,
    pub mean_vy_m_s: f64,
}

impl DsmcParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.kn.is_finite() || !(0.05..=5.0).contains(&self.kn) {
            return Err(SimError::InvalidParam("kn must be in [0.05, 5]"));
        }
        if !self.mach.is_finite() || !(0.1..=2.0).contains(&self.mach) {
            return Err(SimError::InvalidParam("mach must be in [0.1, 2]"));
        }
        if !self.particles.is_finite() || !(200.0..=1200.0).contains(&self.particles)
            || (self.particles - self.particles.round()).abs() > 1e-9
        {
            return Err(SimError::InvalidParam("particles must be an integer in [200, 1200]"));
        }
        if !self.temp_inf_k.is_finite() || !(100.0..=1000.0).contains(&self.temp_inf_k) {
            return Err(SimError::InvalidParam("temp_inf_k must be in [100, 1000]"));
        }
        if !self.steps.is_finite() || !(80.0..=300.0).contains(&self.steps)
            || (self.steps - self.steps.round()).abs() > 1e-9
        {
            return Err(SimError::InvalidParam("steps must be an integer in [80, 300]"));
        }
        Ok(())
    }
}

const KB: f64 = 1.380649e-23;
const MASS: f64 = 6.63e-26;
const DOMAIN_LX: f64 = 1.2;
const DOMAIN_LY: f64 = 0.6;
const OBSTACLE_X: f64 = 0.35;
const OBSTACLE_R: f64 = 0.1;
const D_REF: f64 = 0.2;
const DT: f64 = 2.5e-5;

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

fn gaussian(state: &mut u64) -> f64 {
    let u1 = rand_unit(state);
    let u2 = rand_unit(state);
    (-2.0 * u1.ln()).sqrt() * (std::f64::consts::TAU * u2).cos()
}

fn collide_pair(vi: &mut [f64; 2], vj: &mut [f64; 2], angle: f64) {
    let nx = angle.cos();
    let ny = angle.sin();
    let dvn = (vi[0] - vj[0]) * nx + (vi[1] - vj[1]) * ny;
    vi[0] -= dvn * nx;
    vi[1] -= dvn * ny;
    vj[0] += dvn * nx;
    vj[1] += dvn * ny;
}

fn sample_inflow(state: &mut u64, inflow: f64, sigma: f64) -> [f64; 2] {
    [inflow + sigma * gaussian(state), sigma * gaussian(state)]
}

fn thermal_temperature(vx: &[f64], vy: &[f64]) -> (f64, f64, f64) {
    let n = vx.len() as f64;
    let mux = vx.iter().sum::<f64>() / n;
    let muy = vy.iter().sum::<f64>() / n;
    let c2: f64 = vx.iter().zip(vy.iter()).map(|(a, b)| (a - mux).powi(2) + (b - muy).powi(2)).sum();
    let t = MASS * c2 / (2.0 * n * KB);
    (t, mux, muy)
}

pub fn simulate_dsmc(params: DsmcParams) -> Result<DsmcResult, SimError> {
    params.validate()?;
    let n = params.particles.round() as usize;
    let steps = params.steps.round() as usize;
    let sigma = (KB * params.temp_inf_k / MASS).sqrt();
    let vbar = (8.0 * KB * params.temp_inf_k / (std::f64::consts::PI * MASS)).sqrt();
    let gamma = 5.0 / 3.0;
    let c_sound = (gamma * KB * params.temp_inf_k / MASS).sqrt();
    let inflow = params.mach * c_sound;
    let lambda = params.kn * D_REF;
    let nu = vbar / lambda;
    let mut state = 0xbb67ae8584caa73b_u64 ^ params.kn.to_bits().rotate_left(5) ^ params.mach.to_bits().rotate_left(17) ^ params.temp_inf_k.to_bits().rotate_left(29) ^ (n as u64).rotate_left(41) ^ (steps as u64).rotate_left(53);
    let half = DOMAIN_LY * 0.5;
    let mut px = vec![0.0_f64; n];
    let mut py = vec![0.0_f64; n];
    let mut vx = vec![0.0_f64; n];
    let mut vy = vec![0.0_f64; n];
    for i in 0..n {
        loop {
            let x = rand_unit(&mut state) * DOMAIN_LX;
            let y = (2.0 * rand_unit(&mut state) - 1.0) * half;
            if (x - OBSTACLE_X).powi(2) + y * y > (OBSTACLE_R * 1.03).powi(2) {
                px[i] = x;
                py[i] = y;
                break;
            }
        }
        let v = sample_inflow(&mut state, inflow, sigma);
        vx[i] = v[0];
        vy[i] = v[1];
    }
    let frame_every = (steps / 48).max(1);
    let mut frame_times_s = Vec::new();
    let mut frames_pos = Vec::new();
    let mut frames_speed = Vec::new();
    let mut frame_temp_k = Vec::new();
    let mut push_frame = |time: f64, px: &[f64], py: &[f64], vx: &[f64], vy: &[f64], pos: &mut Vec<f32>, speed: &mut Vec<f32>, ft: &mut Vec<f64>| {
        ft.push(time);
        for i in 0..n {
            pos.push(px[i] as f32);
            pos.push(py[i] as f32);
            speed.push(vx[i].hypot(vy[i]) as f32);
        }
    };
    push_frame(0.0, &px, &py, &vx, &vy, &mut frames_pos, &mut frames_speed, &mut frame_times_s);
    frame_temp_k.push(thermal_temperature(&vx, &vy).0);
    let mut perm: Vec<usize> = (0..n).collect();
    let mut collision_count = 0_usize;
    let mut sample_times_s = Vec::new();
    let mut sample_temp_k = Vec::new();
    let mut speed_samples = Vec::<f64>::new();
    let warm = steps / 3;
    let mut last_vx = 0.0_f64;
    let mut last_vy = 0.0_f64;
    for step in 1..=steps {
        for i in 0..n {
            px[i] += vx[i] * DT;
            py[i] += vy[i] * DT;
            if py[i] < -half {
                py[i] = -half - (py[i] + half);
                vy[i] = -vy[i];
            } else if py[i] > half {
                py[i] = half - (py[i] - half);
                vy[i] = -vy[i];
            }
            if px[i] < 0.0 || px[i] > DOMAIN_LX {
                px[i] = 0.0;
                py[i] = (2.0 * rand_unit(&mut state) - 1.0) * half;
                let v = sample_inflow(&mut state, inflow, sigma);
                vx[i] = v[0];
                vy[i] = v[1];
                continue;
            }
            let dx = px[i] - OBSTACLE_X;
            let dy = py[i];
            let r2 = dx * dx + dy * dy;
            if r2 < OBSTACLE_R * OBSTACLE_R {
                let r = r2.sqrt().max(1e-12);
                let nx = dx / r;
                let ny = dy / r;
                px[i] = OBSTACLE_X + nx * OBSTACLE_R;
                py[i] = ny * OBSTACLE_R;
                let vn = sigma * (-2.0 * rand_unit(&mut state).ln()).sqrt();
                let vt = sigma * gaussian(&mut state);
                vx[i] = nx * vn - ny * vt;
                vy[i] = ny * vn + nx * vt;
            }
        }
        // BGK-like stochastic sample: randomly pair particles and exchange the
        // relative normal velocity. This is the collision step of the teaching
        // DSMC model; momentum and kinetic energy are exactly conserved.
        let pairs = (n as f64 * nu * DT * 0.5).round() as usize;
        let mut remaining = pairs;
        while remaining > 0 {
            let take = remaining.min(n / 2);
            for i in 0..n { perm[i] = i; }
            for i in (1..n).rev() {
                let j = (rand_unit(&mut state) * (i + 1) as f64).floor() as usize;
                perm.swap(i, j.min(i));
            }
            for p in 0..take {
                let i = perm[2 * p];
                let j = perm[2 * p + 1];
                let angle = std::f64::consts::TAU * rand_unit(&mut state);
                let (mut vi, mut vj) = ([vx[i], vy[i]], [vx[j], vy[j]]);
                collide_pair(&mut vi, &mut vj, angle);
                vx[i] = vi[0];
                vy[i] = vi[1];
                vx[j] = vj[0];
                vy[j] = vj[1];
            }
            remaining -= take;
        }
        collision_count += pairs;
        if step % frame_every == 0 || step == steps {
            push_frame(step as f64 * DT, &px, &py, &vx, &vy, &mut frames_pos, &mut frames_speed, &mut frame_times_s);
            frame_temp_k.push(thermal_temperature(&vx, &vy).0);
        }
        if step >= warm && (step % frame_every == 0 || step == steps) {
            let (temp, mux, muy) = thermal_temperature(&vx, &vy);
            sample_times_s.push(step as f64 * DT);
            sample_temp_k.push(temp);
            last_vx = mux;
            last_vy = muy;
            speed_samples.extend(vx.iter().zip(vy.iter()).map(|(a, b)| a.hypot(*b)));
        }
    }
    let temp_measured = sample_temp_k.iter().sum::<f64>() / sample_temp_k.len().max(1) as f64;
    let vmax = 4.5 * (sigma + inflow);
    const NB: usize = 40;
    let dv = vmax / NB as f64;
    let mut counts = vec![0_usize; NB];
    for &s in &speed_samples {
        let bi = ((s / dv).floor() as usize).min(NB - 1);
        counts[bi] += 1;
    }
    let mut speed_bins_m_s = Vec::with_capacity(NB);
    let mut speed_hist_pdf = Vec::with_capacity(NB);
    for j in 0..NB {
        speed_bins_m_s.push((j as f64 + 0.5) * dv);
        speed_hist_pdf.push(counts[j] as f64 / (speed_samples.len().max(1) as f64 * dv));
    }
    Ok(DsmcResult {
        kn: params.kn,
        mach: params.mach,
        particles: n,
        steps,
        temp_inf_k: params.temp_inf_k,
        dt_s: DT,
        lambda_m: lambda,
        vbar_m_s: vbar,
        sound_speed_m_s: c_sound,
        inflow_speed_m_s: inflow,
        collision_rate_s: nu,
        realized_collision_rate_s: 2.0 * collision_count as f64 / (n as f64 * steps as f64 * DT),
        collisions: collision_count,
        domain_lx_m: DOMAIN_LX,
        domain_ly_m: DOMAIN_LY,
        obstacle_center_x_m: OBSTACLE_X,
        obstacle_radius_m: OBSTACLE_R,
        frame_times_s,
        frames_pos,
        frames_speed,
        frame_temp_k,
        sample_times_s,
        sample_temp_k,
        speed_bins_m_s,
        speed_hist_pdf,
        temp_measured_k: temp_measured,
        temp_rel_error: (temp_measured - params.temp_inf_k).abs() / params.temp_inf_k,
        mean_vx_m_s: last_vx,
        mean_vy_m_s: last_vy,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn bgk_like_pair_collision_conserves_energy_and_momentum() {
        let (mut vi, mut vj) = ([180.0, -60.0], [-25.0, 130.0]);
        let p0 = [vi[0] + vj[0], vi[1] + vj[1]];
        let k0 = 0.5 * (vi[0] * vi[0] + vi[1] * vi[1] + vj[0] * vj[0] + vj[1] * vj[1]);
        collide_pair(&mut vi, &mut vj, 1.1);
        let p1 = [vi[0] + vj[0], vi[1] + vj[1]];
        let k1 = 0.5 * (vi[0] * vi[0] + vi[1] * vi[1] + vj[0] * vj[0] + vj[1] * vj[1]);
        assert!((p1[0] - p0[0]).abs() < 1e-9 && (p1[1] - p0[1]).abs() < 1e-9);
        assert!((k1 - k0).abs() < 1e-8);
    }
    #[test]
    fn default_flow_is_deterministic_finite_and_collisional() {
        let a = simulate_dsmc(DsmcParams::default()).unwrap();
        let b = simulate_dsmc(DsmcParams::default()).unwrap();
        assert_eq!(a.collisions, b.collisions);
        assert_eq!(a.frames_pos, b.frames_pos);
        assert!(a.collisions > 1000, "collisions {}", a.collisions);
        assert!(a.temp_rel_error < 0.12, "T={} err={}", a.temp_measured_k, a.temp_rel_error);
        assert!(a.mean_vx_m_s > 0.0 && a.mean_vx_m_s < a.inflow_speed_m_s);
        assert_eq!(a.frames_pos.len(), a.frame_times_s.len() * a.particles * 2);
        assert_eq!(a.frames_speed.len(), a.frame_times_s.len() * a.particles);
        assert!(a.frames_speed.iter().all(|v| v.is_finite()));
        assert!(a.speed_hist_pdf.iter().all(|v| *v >= 0.0));
    }
    #[test]
    fn denser_gas_has_more_collisions_and_higher_drag_slows_more_flow() {
        let dense = simulate_dsmc(DsmcParams { kn: 0.1, ..DsmcParams::default() }).unwrap();
        let sparse = simulate_dsmc(DsmcParams { kn: 2.0, ..DsmcParams::default() }).unwrap();
        assert!(dense.collisions > sparse.collisions * 3);
        assert!(dense.mean_vx_m_s < sparse.mean_vx_m_s, "dense {} sparse {}", dense.mean_vx_m_s, sparse.mean_vx_m_s);
    }
    #[test]
    fn rejects_invalid_inputs() {
        let mut p = DsmcParams::default();
        p.kn = 0.0;
        assert!(simulate_dsmc(p).is_err());
        let mut p = DsmcParams::default();
        p.particles = 10.0;
        assert!(simulate_dsmc(p).is_err());
    }

    #[test]
    fn collision_substeps_match_the_requested_rate_at_the_hot_dense_corner() {
        let p = DsmcParams { kn: 0.05, temp_inf_k: 1000.0, particles: 200.0, steps: 100.0, ..DsmcParams::default() };
        let r = simulate_dsmc(p).unwrap();
        // At this corner the requested rate needs more than one pairing round
        // per step; the old single-round cap under-reported collisions by 45%.
        assert!(r.collisions > 10000, "collisions {}", r.collisions);
        let rel = (r.realized_collision_rate_s - r.collision_rate_s).abs() / r.collision_rate_s;
        assert!(rel < 0.005, "requested {} realized {} rel {}", r.collision_rate_s, r.realized_collision_rate_s, rel);
    }
}
