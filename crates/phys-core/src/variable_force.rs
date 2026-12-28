//! 1-D motion under a position-dependent force: work, instantaneous power and the
//! work-energy theorem (chapter 1).
//!
//! F(x) = F0 - k x,  m dv/dt = F(x),  W(t) = integral F dx,  P(t) = F v.
//! Internal SI units.

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct VariableForceParams {
    pub mass: f64,
    pub f0: f64,
    pub k: f64,
    pub v0: f64,
    pub t_end: f64,
}

impl Default for VariableForceParams {
    fn default() -> Self {
        Self {
            mass: 1.0,
            f0: 2.0,
            k: 1.0,
            v0: 0.0,
            t_end: 4.0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct VariableForceResult {
    pub t: Vec<f64>,
    pub x: Vec<f64>,
    pub v: Vec<f64>,
    pub force: Vec<f64>,
    pub power: Vec<f64>,
    pub work: Vec<f64>,
    pub ke: Vec<f64>,
    pub work_end: f64,
    pub ke_end: f64,
    pub work_residual: f64,
    pub p_max: f64,
    pub p_min: f64,
    pub x_max: f64,
    pub v_max: f64,
    pub dt: f64,
}

fn validate(p: VariableForceParams) -> Result<(), String> {
    if ![p.mass, p.f0, p.k, p.v0, p.t_end].iter().all(|v| v.is_finite()) {
        return Err("参数必须为有限数".into());
    }
    if !(0.05..=10.0).contains(&p.mass) {
        return Err("质量超出范围 0.05-10 kg".into());
    }
    if !(-20.0..=20.0).contains(&p.f0) {
        return Err("恒力分量超出范围 -20 到 20 N".into());
    }
    if !(-10.0..=20.0).contains(&p.k) {
        return Err("刚度系数超出范围 -10 到 20 N/m".into());
    }
    if !(-10.0..=10.0).contains(&p.v0) {
        return Err("初速度超出范围 -10 到 10 m/s".into());
    }
    if !(0.2..=10.0).contains(&p.t_end) {
        return Err("模拟时长超出范围 0.2-10 s".into());
    }
    Ok(())
}

fn force(p: VariableForceParams, x: f64) -> f64 {
    p.f0 - p.k * x
}

fn rk4(p: VariableForceParams, x: f64, v: f64, dt: f64) -> (f64, f64) {
    let a = |xx: f64| force(p, xx) / p.mass;
    let k1x = v;
    let k1v = a(x);
    let x2 = x + 0.5 * dt * k1x;
    let v2 = v + 0.5 * dt * k1v;
    let k2x = v2;
    let k2v = a(x2);
    let x3 = x + 0.5 * dt * k2x;
    let v3 = v + 0.5 * dt * k2v;
    let k3x = v3;
    let k3v = a(x3);
    let x4 = x + dt * k3x;
    let v4 = v + dt * k3v;
    let k4x = v4;
    let k4v = a(x4);
    (
        x + dt * (k1x + 2.0 * k2x + 2.0 * k3x + k4x) / 6.0,
        v + dt * (k1v + 2.0 * k2v + 2.0 * k3v + k4v) / 6.0,
    )
}

pub fn simulate_variable_force(p: VariableForceParams) -> Result<VariableForceResult, String> {
    validate(p)?;
    let dt = 1.0 / 2000.0;
    let every = 10usize;
    let steps = (p.t_end / dt).ceil() as usize;

    let mut x = 0.0;
    let mut v = p.v0;
    let mut work = 0.0;
    let mut t = 0.0;
    let ke0 = 0.5 * p.mass * v * v;
    let mut p_max = f64::NEG_INFINITY;
    let mut p_min = f64::INFINITY;
    let mut x_max = 0.0_f64;
    let mut v_max: f64 = 0.0;

    let mut ts = Vec::with_capacity(steps / every + 2);
    let mut xs = Vec::with_capacity(steps / every + 2);
    let mut vs = Vec::with_capacity(steps / every + 2);
    let mut fs = Vec::with_capacity(steps / every + 2);
    let mut ps = Vec::with_capacity(steps / every + 2);
    let mut ws = Vec::with_capacity(steps / every + 2);
    let mut kes = Vec::with_capacity(steps / every + 2);

    let push = |ts: &mut Vec<f64>, xs: &mut Vec<f64>, vs: &mut Vec<f64>,
                fs: &mut Vec<f64>, ps: &mut Vec<f64>, ws: &mut Vec<f64>,
                kes: &mut Vec<f64>, t: f64, x: f64, v: f64, work: f64, mass: f64, f: f64| {
        ts.push(t);
        xs.push(x);
        vs.push(v);
        fs.push(f);
        ps.push(f * v);
        ws.push(work);
        kes.push(0.5 * mass * v * v);
    };

    let f_start = force(p, x);
    push(&mut ts, &mut xs, &mut vs, &mut fs, &mut ps, &mut ws, &mut kes, 0.0, x, v, 0.0, p.mass, f_start);

    for i in 0..steps {
        let (nx, nv) = rk4(p, x, v, dt);
        // Work increment = integral F dx along the step: midpoint rule in x.
        let xm = 0.5 * (x + nx);
        let f_mid = force(p, xm);
        let dw = f_mid * (nx - x);
        work += dw;
        x = nx;
        v = nv;
        t += dt;
        x_max = x_max.max(x);
        v_max = v_max.max(v.abs());
        let f = force(p, x);
        p_max = p_max.max(f * v);
        p_min = p_min.min(f * v);
        if (i + 1) % every == 0 || i + 1 == steps {
            push(&mut ts, &mut xs, &mut vs, &mut fs, &mut ps, &mut ws, &mut kes, t, x, v, work, p.mass, f);
        }
        if !x.is_finite() || !v.is_finite() {
            return Err("数值发散：请检查参数".into());
        }
    }
    let ke_end = 0.5 * p.mass * v * v;
    let residual = (work - (ke_end - ke0)).abs();
    Ok(VariableForceResult {
        dt: dt * every as f64,
        t: ts,
        x: xs,
        v: vs,
        force: fs,
        power: ps,
        work: ws,
        ke: kes,
        work_end: work,
        ke_end,
        work_residual: residual,
        p_max,
        p_min,
        x_max,
        v_max,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn constant_force_matches_analytic() {
        let p = VariableForceParams {
            mass: 2.0,
            f0: 4.0,
            k: 0.0,
            v0: 0.0,
            t_end: 2.0,
        };
        let r = simulate_variable_force(p).unwrap();
        let n = r.t.len() - 1;
        let a = p.f0 / p.mass;
        let x_exact = 0.5 * a * p.t_end * p.t_end;
        let v_exact = a * p.t_end;
        assert!((r.x[n] - x_exact).abs() < 1e-5, "{} vs {}", r.x[n], x_exact);
        assert!((r.v[n] - v_exact).abs() < 1e-5);
        assert!((r.work_end - p.f0 * x_exact).abs() < 1e-5);
        assert!((r.ke_end - r.work_end).abs() < 1e-5);
    }

    #[test]
    fn spring_like_force_conserves_mechanical_energy() {
        let p = VariableForceParams {
            mass: 1.0,
            f0: 0.0,
            k: 8.0,
            v0: 3.0,
            t_end: 3.0,
        };
        let r = simulate_variable_force(p).unwrap();
        for i in 0..r.t.len() {
            let e = r.ke[i] + 0.5 * p.k * r.x[i] * r.x[i];
            assert!((e - 4.5).abs() < 2e-3, "energy drift at i={i}: {e}");
        }
        assert!(r.work_residual < 2e-3, "residual {}", r.work_residual);
        assert!(r.p_max > 0.0 && r.p_min < 0.0);
    }

    #[test]
    fn rejects_invalid() {
        let mut p = VariableForceParams::default();
        p.mass = 0.0;
        assert!(simulate_variable_force(p).is_err());
        p.mass = 1.0;
        p.t_end = 100.0;
        assert!(simulate_variable_force(p).is_err());
    }
}
