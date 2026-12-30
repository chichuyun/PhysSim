//! Chapter 3 (M2.2): event-driven hard-disk molecular dynamics of a 2-D ideal gas.

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct HardSphereParams {
    pub temperature_k: f64,
    pub packing_fraction: f64,
    pub particles: f64,
    pub collisions: f64,
}

impl Default for HardSphereParams {
    fn default() -> Self {
        Self { temperature_k: 300.0, packing_fraction: 0.04, particles: 36.0, collisions: 1200.0 }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct HardSphereResult {
    pub temperature_k: f64,
    pub packing_fraction: f64,
    pub particles: usize,
    pub collisions: usize,
    pub box_length_m: f64,
    pub disk_diameter_m: f64,
    pub mass_kg: f64,
    pub temp_measured_k: f64,
    pub temp_rel_error: f64,
    pub pressure_measured_pa: f64,
    pub pressure_ideal_pa: f64,
    pub pressure_ratio: f64,
    pub elapsed_s: f64,
    pub frame_times: Vec<f64>,
    pub frames: Vec<f32>,
    pub frame_temperature_k: Vec<f64>,
    pub speed_bins_m_s: Vec<f64>,
    pub speed_hist_pdf: Vec<f64>,
    pub speed_theory_pdf: Vec<f64>,
    pub mean_speed_mc_m_s: f64,
    pub mean_speed_theory_m_s: f64,
}

impl HardSphereParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.temperature_k.is_finite() || !(100.0..=1000.0).contains(&self.temperature_k) {
            return Err(SimError::InvalidParam("temperature_k must be in [100, 1000]"));
        }
        if !self.packing_fraction.is_finite() || !(0.01..=0.20).contains(&self.packing_fraction) {
            return Err(SimError::InvalidParam("packing_fraction must be in [0.01, 0.20]"));
        }
        if !self.particles.is_finite() || !(9.0..=500.0).contains(&self.particles)
            || (self.particles - self.particles.round()).abs() > 1e-9
        {
            return Err(SimError::InvalidParam("particles must be an integer in [9, 500]"));
        }
        if !self.collisions.is_finite() || !(100.0..=5000.0).contains(&self.collisions)
            || (self.collisions - self.collisions.round()).abs() > 1e-9
        {
            return Err(SimError::InvalidParam("collisions must be an integer in [100, 5000]"));
        }
        Ok(())
    }
}

const KB: f64 = 1.380649e-23;
const MASS: f64 = 4.65e-26;
const BOX_L: f64 = 1e-6;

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

#[derive(Clone, Copy)]
enum Event {
    None,
    Pair(usize, usize),
    WallX(usize),
    WallY(usize),
}

pub fn simulate_hard_sphere(params: HardSphereParams) -> Result<HardSphereResult, SimError> {
    params.validate()?;
    let n = params.particles.round() as usize;
    let events = params.collisions.round() as usize;
    let l = BOX_L;
    let r = (params.packing_fraction * l * l / (std::f64::consts::PI * n as f64)).sqrt();
    let cols = (n as f64).sqrt().ceil() as usize;
    let rows = (n + cols - 1) / cols;
    let sx = l / cols as f64;
    let sy = l / rows as f64;
    let mut state = 0x6a09e667f3bcc909_u64 ^ params.temperature_k.to_bits().rotate_left(7) ^ params.packing_fraction.to_bits().rotate_left(21) ^ (n as u64).rotate_left(37) ^ (events as u64).rotate_left(13);
    let mut pos = vec![[0.0_f64; 2]; n];
    let mut vel = vec![[0.0_f64; 2]; n];
    let jitter = (0.5 * sx.min(sy) - r).max(0.0) * 0.55;
    for i in 0..n {
        let col = i % cols;
        let row = i / cols;
        pos[i][0] = (col as f64 + 0.5) * sx + (2.0 * rand_unit(&mut state) - 1.0) * jitter;
        pos[i][1] = (row as f64 + 0.5) * sy + (2.0 * rand_unit(&mut state) - 1.0) * jitter;
    }
    let mut mv = [0.0_f64; 2];
    for v in &mut vel {
        v[0] = gaussian(&mut state);
        v[1] = gaussian(&mut state);
        mv[0] += v[0];
        mv[1] += v[1];
    }
    for v in &mut vel {
        v[0] -= mv[0] / n as f64;
        v[1] -= mv[1] / n as f64;
    }
    let ke0: f64 = vel.iter().map(|v| 0.5 * MASS * (v[0] * v[0] + v[1] * v[1])).sum();
    let target_ke = n as f64 * KB * params.temperature_k;
    let scale = (target_ke / ke0).sqrt();
    for v in &mut vel {
        v[0] *= scale;
        v[1] *= scale;
    }
    let temp_from_ke = |vel: &[[f64; 2]]| -> f64 {
        let ke: f64 = vel.iter().map(|v| 0.5 * MASS * (v[0] * v[0] + v[1] * v[1])).sum();
        ke / (n as f64 * KB)
    };
    let frame_every = (events / 60).max(1);
    let mut frame_times = Vec::with_capacity(events / frame_every + 2);
    let mut frames = Vec::with_capacity((events / frame_every + 2) * n * 2);
    let mut frame_temperature_k = Vec::new();
    let mut push_frame = |time: f64, pos: &[[f64; 2]], vel: &[[f64; 2]], frames: &mut Vec<f32>, ft: &mut Vec<f64>, fk: &mut Vec<f64>| {
        ft.push(time);
        fk.push(temp_from_ke(vel));
        for p in pos {
            frames.push((p[0] / l) as f32);
            frames.push((p[1] / l) as f32);
        }
    };
    push_frame(0.0, &pos, &vel, &mut frames, &mut frame_times, &mut frame_temperature_k);
    let mut speed_samples: Vec<f64> = vel.iter().map(|v| v[0].hypot(v[1])).collect();
    let mut time = 0.0_f64;
    let mut wall_impulse = 0.0_f64;
    let diameter = 2.0 * r;
    let d2 = diameter * diameter;
    for ev in 1..=events {
        let mut best_t = f64::INFINITY;
        let mut event = Event::None;
        for i in 0..n {
            let v = vel[i];
            let p = pos[i];
            if v[0] < -1e-12 {
                let t = (p[0] - r) / (-v[0]);
                if t > 1e-16 && t < best_t { best_t = t; event = Event::WallX(i); }
            } else if v[0] > 1e-12 {
                let t = (l - r - p[0]) / v[0];
                if t > 1e-16 && t < best_t { best_t = t; event = Event::WallX(i); }
            }
            if v[1] < -1e-12 {
                let t = (p[1] - r) / (-v[1]);
                if t > 1e-16 && t < best_t { best_t = t; event = Event::WallY(i); }
            } else if v[1] > 1e-12 {
                let t = (l - r - p[1]) / v[1];
                if t > 1e-16 && t < best_t { best_t = t; event = Event::WallY(i); }
            }
        }
        for i in 0..n {
            for j in i + 1..n {
                let rx = pos[j][0] - pos[i][0];
                let ry = pos[j][1] - pos[i][1];
                let vx = vel[i][0] - vel[j][0];
                let vy = vel[i][1] - vel[j][1];
                let b = rx * vx + ry * vy;
                if b <= 0.0 { continue; }
                let vv = vx * vx + vy * vy;
                if vv < 1e-30 { continue; }
                let disc = b * b - vv * (rx * rx + ry * ry - d2);
                if disc <= 0.0 { continue; }
                let t = (b - disc.sqrt()) / vv;
                if t > 1e-16 && t < best_t { best_t = t; event = Event::Pair(i, j); }
            }
        }
        if !best_t.is_finite() { break; }
        time += best_t;
        for i in 0..n {
            pos[i][0] += vel[i][0] * best_t;
            pos[i][1] += vel[i][1] * best_t;
        }
        match event {
            Event::Pair(i, j) => {
                let dx = pos[j][0] - pos[i][0];
                let dy = pos[j][1] - pos[i][1];
                let angle = dy.atan2(dx);
                let (mut vi, mut vj) = (vel[i], vel[j]);
                collide_pair(&mut vi, &mut vj, angle);
                vel[i] = vi;
                vel[j] = vj;
            }
            Event::WallX(i) => {
                wall_impulse += 2.0 * MASS * vel[i][0].abs();
                vel[i][0] = -vel[i][0];
                pos[i][0] = pos[i][0].clamp(r, l - r);
            }
            Event::WallY(i) => {
                wall_impulse += 2.0 * MASS * vel[i][1].abs();
                vel[i][1] = -vel[i][1];
                pos[i][1] = pos[i][1].clamp(r, l - r);
            }
            Event::None => break,
        }
        if ev % frame_every == 0 || ev == events {
            push_frame(time, &pos, &vel, &mut frames, &mut frame_times, &mut frame_temperature_k);
            speed_samples.extend(vel.iter().map(|v| v[0].hypot(v[1])));
        }
    }
    let t_mean: f64 = frame_temperature_k.iter().sum::<f64>() / frame_temperature_k.len() as f64;
    let p_ideal = n as f64 * KB * params.temperature_k / (l * l);
    let p_meas = wall_impulse / (time * 4.0 * l);
    let sigma = (KB * params.temperature_k / MASS).sqrt();
    let vmax = 4.5 * sigma;
    const NB: usize = 40;
    let dv = vmax / NB as f64;
    let mut counts = vec![0_usize; NB];
    for &s in &speed_samples {
        let bi = ((s / dv).floor() as usize).min(NB - 1);
        counts[bi] += 1;
    }
    let mut speed_bins_m_s = Vec::with_capacity(NB);
    let mut speed_hist_pdf = Vec::with_capacity(NB);
    let mut speed_theory_pdf = Vec::with_capacity(NB);
    let norm = MASS / (KB * params.temperature_k);
    for j in 0..NB {
        let v = (j as f64 + 0.5) * dv;
        speed_bins_m_s.push(v);
        speed_hist_pdf.push(counts[j] as f64 / (speed_samples.len() as f64 * dv));
        speed_theory_pdf.push(norm * v * (-0.5 * norm * v * v).exp());
    }
    let mean_speed_mc = speed_samples.iter().sum::<f64>() / speed_samples.len() as f64;
    let mean_speed_theory = (std::f64::consts::PI * KB * params.temperature_k / (2.0 * MASS)).sqrt();
    Ok(HardSphereResult {
        temperature_k: params.temperature_k,
        packing_fraction: params.packing_fraction,
        particles: n,
        collisions: events,
        box_length_m: l,
        disk_diameter_m: diameter,
        mass_kg: MASS,
        temp_measured_k: t_mean,
        temp_rel_error: (t_mean - params.temperature_k).abs() / params.temperature_k,
        pressure_measured_pa: p_meas,
        pressure_ideal_pa: p_ideal,
        pressure_ratio: p_meas / p_ideal,
        elapsed_s: time,
        frame_times,
        frames,
        frame_temperature_k,
        speed_bins_m_s,
        speed_hist_pdf,
        speed_theory_pdf,
        mean_speed_mc_m_s: mean_speed_mc,
        mean_speed_theory_m_s: mean_speed_theory,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn elastic_pair_collision_conserves_momentum_and_kinetic_energy() {
        let (mut vi, mut vj) = ([123.0, -45.0], [-67.0, 91.0]);
        let pi = [vi[0] + vj[0], vi[1] + vj[1]];
        let ki = 0.5 * (vi[0] * vi[0] + vi[1] * vi[1] + vj[0] * vj[0] + vj[1] * vj[1]);
        collide_pair(&mut vi, &mut vj, 0.7);
        let p_after = [vi[0] + vj[0], vi[1] + vj[1]];
        let k_after = 0.5 * (vi[0] * vi[0] + vi[1] * vi[1] + vj[0] * vj[0] + vj[1] * vj[1]);
        assert!((p_after[0] - pi[0]).abs() < 1e-10 && (p_after[1] - pi[1]).abs() < 1e-10);
        assert!((k_after - ki).abs() < 1e-10);
    }
    #[test]
    fn default_gas_conserves_temperature_and_has_near_ideal_pressure() {
        let r = simulate_hard_sphere(HardSphereParams::default()).unwrap();
        assert!(r.temp_rel_error < 1e-8, "T measured {} err {}", r.temp_measured_k, r.temp_rel_error);
        assert!(r.pressure_ratio > 0.8 && r.pressure_ratio < 1.25, "p ratio {}", r.pressure_ratio);
        assert_eq!(r.frames.len(), r.frame_times.len() * r.particles * 2);
        assert_eq!(r.frame_temperature_k.len(), r.frame_times.len());
        let (a, b) = (*r.frame_temperature_k.first().unwrap(), *r.frame_temperature_k.last().unwrap());
        assert!((a - r.temperature_k).abs() / r.temperature_k < 1e-8 && (b - r.temperature_k).abs() / r.temperature_k < 1e-8);
        assert!((r.mean_speed_mc_m_s / r.mean_speed_theory_m_s - 1.0).abs() < 0.08);
    }
    #[test]
    fn speed_distribution_is_normalized_and_packing_increases_pressure() {
        let a = simulate_hard_sphere(HardSphereParams::default()).unwrap();
        let b = simulate_hard_sphere(HardSphereParams { packing_fraction: 0.20, particles: 36.0, collisions: 1600.0, ..HardSphereParams::default() }).unwrap();
        let dv = a.speed_bins_m_s[1] - a.speed_bins_m_s[0];
        let integral: f64 = a.speed_hist_pdf.iter().sum::<f64>() * dv;
        assert!((integral - 1.0).abs() < 1e-6, "speed hist integral {integral}");
        assert!(b.pressure_ratio > a.pressure_ratio, "packing should increase virial pressure: {} vs {}", b.pressure_ratio, a.pressure_ratio);
        assert!(b.temp_rel_error < 1e-8);
    }
    #[test]
    fn deterministic_and_rejects_bad_parameters() {
        let a = simulate_hard_sphere(HardSphereParams { particles: 16.0, collisions: 300.0, ..HardSphereParams::default() }).unwrap();
        let b = simulate_hard_sphere(HardSphereParams { particles: 16.0, collisions: 300.0, ..HardSphereParams::default() }).unwrap();
        assert_eq!(a.frames, b.frames);
        let mut p = HardSphereParams::default();
        p.packing_fraction = 0.5;
        assert!(simulate_hard_sphere(p).is_err());
        let mut p = HardSphereParams::default();
        p.particles = 10.5;
        assert!(simulate_hard_sphere(p).is_err());
    }
}
