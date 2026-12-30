//! Two-body particle system on a line: spring interaction, optional external
//! force, centre of mass and the work-energy / König decomposition (chapter 1).
//!
//! x1, x2 are positions of masses m1, m2; spring natural length L0, stiffness k.
//! Internal force: F1 = +k s, F2 = -k s with s = (x2 - x1) - L0.
//! External force F_ext acts on m2. Internal potential V = 1/2 k s^2.

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ParticleSystemParams {
    pub m1: f64,
    pub m2: f64,
    pub k: f64,
    pub l0: f64,
    pub v1_0: f64,
    pub v2_0: f64,
    pub f_ext: f64,
    pub t_end: f64,
}

impl Default for ParticleSystemParams {
    fn default() -> Self {
        Self {
            m1: 2.0,
            m2: 1.8,
            k: 40.0,
            l0: 0.6,
            v1_0: 0.8,
            v2_0: -0.8,
            f_ext: 0.0,
            t_end: 3.0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct ParticleSystemResult {
    pub t: Vec<f64>,
    pub x1: Vec<f64>,
    pub x2: Vec<f64>,
    pub v1: Vec<f64>,
    pub v2: Vec<f64>,
    pub x_cm: Vec<f64>,
    pub v_cm: Vec<f64>,
    pub k_cm: Vec<f64>,
    pub k_rel: Vec<f64>,
    pub k_total: Vec<f64>,
    pub pe_spring: Vec<f64>,
    pub e_total: Vec<f64>,
    pub work_ext: Vec<f64>,
    pub stretch: Vec<f64>,
    pub k_verlet: f64,
    pub total_energy_change: f64,
    pub work_ext_end: f64,
    pub com_accel: f64,
    pub t_end: f64,
}

fn validate(p: &ParticleSystemParams) -> Result<(), String> {
    if ![p.m1, p.m2, p.k, p.l0, p.v1_0, p.v2_0, p.f_ext, p.t_end]
        .iter()
        .all(|v| v.is_finite())
    {
        return Err("参数必须为有限数".into());
    }
    if !(0.1..=20.0).contains(&p.m1) || !(0.1..=20.0).contains(&p.m2) {
        return Err("质量超出范围 0.1-20 kg".into());
    }
    if !(1.0..=500.0).contains(&p.k) {
        return Err("弹簧刚度超出范围 1-500 N/m".into());
    }
    if !(0.1..=3.0).contains(&p.l0) {
        return Err("自然长度超出范围 0.1-3 m".into());
    }
    if !(-5.0..=5.0).contains(&p.v1_0) || !(-5.0..=5.0).contains(&p.v2_0) {
        return Err("初速度超出范围 -5 到 5 m/s".into());
    }
    if !(-20.0..=20.0).contains(&p.f_ext) {
        return Err("外力超出范围 -20 到 20 N".into());
    }
    if !(0.3..=20.0).contains(&p.t_end) {
        return Err("模拟时长超出范围 0.3-20 s".into());
    }
    Ok(())
}

/// State: x1, x2, v1, v2.
type St = [f64; 4];

fn deriv(p: &ParticleSystemParams, s: &St) -> St {
    let stretch = (s[1] - s[0]) - p.l0;
    let fs = p.k * stretch;
    let a1 = fs / p.m1;
    let a2 = (-fs + p.f_ext) / p.m2;
    [s[2], s[3], a1, a2]
}

fn rk4(p: &ParticleSystemParams, s: &St, dt: f64) -> St {
    let k1 = deriv(p, s);
    let s2: St = [
        s[0] + 0.5 * dt * k1[0],
        s[1] + 0.5 * dt * k1[1],
        s[2] + 0.5 * dt * k1[2],
        s[3] + 0.5 * dt * k1[3],
    ];
    let k2 = deriv(p, &s2);
    let s3: St = [
        s[0] + 0.5 * dt * k2[0],
        s[1] + 0.5 * dt * k2[1],
        s[2] + 0.5 * dt * k2[2],
        s[3] + 0.5 * dt * k2[3],
    ];
    let k3 = deriv(p, &s3);
    let s4: St = [
        s[0] + dt * k3[0],
        s[1] + dt * k3[1],
        s[2] + dt * k3[2],
        s[3] + dt * k3[3],
    ];
    let k4 = deriv(p, &s4);
    let mut out = *s;
    for j in 0..4 {
        out[j] = s[j] + dt * (k1[j] + 2.0 * k2[j] + 2.0 * k3[j] + k4[j]) / 6.0;
    }
    out
}

pub fn simulate_particle_system(p: ParticleSystemParams) -> Result<ParticleSystemResult, String> {
    validate(&p)?;
    let dt = 1.0 / 2000.0;
    let every = 10usize;
    let steps = (p.t_end / dt).ceil() as usize;
    let total_m = p.m1 + p.m2;

    let mut s: St = [
        -p.l0 * p.m2 / total_m,
        p.l0 * p.m1 / total_m,
        p.v1_0,
        p.v2_0,
    ];
    let mut work_ext = 0.0;
    let mut max_verlet = 0.0_f64;
    let mut t = 0.0;

    let mut out = ParticleSystemResult {
        t: Vec::new(),
        x1: Vec::new(),
        x2: Vec::new(),
        v1: Vec::new(),
        v2: Vec::new(),
        x_cm: Vec::new(),
        v_cm: Vec::new(),
        k_cm: Vec::new(),
        k_rel: Vec::new(),
        k_total: Vec::new(),
        pe_spring: Vec::new(),
        e_total: Vec::new(),
        work_ext: Vec::new(),
        stretch: Vec::new(),
        k_verlet: 0.0,
        total_energy_change: 0.0,
        work_ext_end: 0.0,
        com_accel: p.f_ext / total_m,
        t_end: p.t_end,
    };

    let e0 = 0.5 * p.m1 * s[2] * s[2]
        + 0.5 * p.m2 * s[3] * s[3]
        + 0.5 * p.k * ((s[1] - s[0]) - p.l0).powi(2);

    let mut push = |out: &mut ParticleSystemResult, t: f64, s: &St, work_ext: f64, max_verlet: &mut f64| {
        let v_cm = (p.m1 * s[2] + p.m2 * s[3]) / total_m;
        let k_cm = 0.5 * total_m * v_cm * v_cm;
        let v_rel = s[3] - s[2];
        let mu = p.m1 * p.m2 / total_m;
        let k_rel = 0.5 * mu * v_rel * v_rel;
        let k_tot = 0.5 * p.m1 * s[2] * s[2] + 0.5 * p.m2 * s[3] * s[3];
        let stretch = (s[1] - s[0]) - p.l0;
        let pe = 0.5 * p.k * stretch * stretch;
        // König decomposition: K_total = K_cm + K_rel exactly.
        let dv = (k_cm + k_rel - k_tot).abs();
        if dv > *max_verlet {
            *max_verlet = dv;
        }
        out.t.push(t);
        out.x1.push(s[0]);
        out.x2.push(s[1]);
        out.v1.push(s[2]);
        out.v2.push(s[3]);
        out.x_cm.push((p.m1 * s[0] + p.m2 * s[1]) / total_m);
        out.v_cm.push(v_cm);
        out.k_cm.push(k_cm);
        out.k_rel.push(k_rel);
        out.k_total.push(k_tot);
        out.pe_spring.push(pe);
        out.e_total.push(k_tot + pe);
        out.work_ext.push(work_ext);
        out.stretch.push(stretch);
    };

    push(&mut out, 0.0, &s, 0.0, &mut max_verlet);

    for i in 0..steps {
        let ns = rk4(&p, &s, dt);
        // External work on m2: F_ext is constant, so the increment is F_ext * dx2.
        let dx2 = ns[1] - s[1];
        work_ext += p.f_ext * dx2;
        s = ns;
        t += dt;
        if (i + 1) % every == 0 || i + 1 == steps {
            push(&mut out, t, &s, work_ext, &mut max_verlet);
        }
        if !s.iter().all(|v| v.is_finite()) {
            return Err("数值发散：请检查参数".into());
        }
    }

    let e_end = 0.5 * p.m1 * s[2] * s[2] + 0.5 * p.m2 * s[3] * s[3] + 0.5 * p.k * ((s[1] - s[0]) - p.l0).powi(2);
    out.k_verlet = max_verlet;
    out.total_energy_change = e_end - e0;
    out.work_ext_end = work_ext;
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn free_system_conserves_momentum_energy_and_koenig() {
        let p = ParticleSystemParams::default();
        let r = simulate_particle_system(p).unwrap();
        let n = r.t.len() - 1;
        assert!(r.k_verlet < 1e-9, "Koenig residual {}", r.k_verlet);
        assert!(r.total_energy_change.abs() < 2e-3, "dE {}", r.total_energy_change);
        assert!(r.work_ext_end.abs() < 1e-12);
        let vcm0 = (p.m1 * p.v1_0 + p.m2 * p.v2_0) / (p.m1 + p.m2);
        assert!((r.v_cm[n] - vcm0).abs() < 1e-9);
        assert!((r.x_cm[n] - vcm0 * p.t_end).abs() < 1e-6);
        // Spring oscillates: stretch is non-trivial somewhere.
        let max_s = r.stretch.iter().fold(0.0_f64, |m, v| m.max(v.abs()));
        assert!(max_s > 0.05, "max stretch {max_s}");
    }

    #[test]
    fn external_work_matches_mechanical_energy_change() {
        let p = ParticleSystemParams {
            f_ext: 3.0,
            ..ParticleSystemParams::default()
        };
        let r = simulate_particle_system(p).unwrap();
        // Work-energy principle: W_ext = dK + dV (spring conservative).
        assert!((r.work_ext_end - r.total_energy_change).abs() < 1e-2,
            "Wext={} dE={}", r.work_ext_end, r.total_energy_change);
        // Centre of mass accelerates at F_ext / (m1 + m2).
        let n = r.t.len() - 1;
        let acc = (r.v_cm[n] - r.v_cm[0]) / p.t_end;
        assert!((acc - r.com_accel).abs() < 1e-3, "acc {acc} vs {}", r.com_accel);
    }

    #[test]
    fn rejects_bad() {
        let mut p = ParticleSystemParams::default();
        p.m1 = 0.0;
        assert!(simulate_particle_system(p).is_err());
    }
}
