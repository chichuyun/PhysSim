//! Periodically driven, damped pendulum:
//!   theta'' + gamma theta' + sin(theta) = F cos(omega_d t)
//! (unit natural frequency omega0 = 1). The module returns the transient
//! waveform, the Poincare section, a Lyapunov-exponent scan versus F, a
//! period-doubling bifurcation diagram and the power spectrum (chapter 1).

pub const BIF_F_MIN: f64 = 0.60;
pub const BIF_F_MAX: f64 = 1.50;
pub const BIF_F_COUNT: usize = 48;
pub const BIF_SAMPLES: usize = 48;
pub const LYAP_F_COUNT: usize = 36;
pub const SCAN_STEPS_PER_PERIOD: usize = 48;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct DrivenPendulumParams {
    pub f: f64,
    pub gamma: f64,
    pub wd: f64,
    pub theta0_deg: f64,
}

impl Default for DrivenPendulumParams {
    fn default() -> Self {
        Self {
            f: 1.10,
            gamma: 0.2,
            wd: 2.0 / 3.0,
            theta0_deg: 20.0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct DrivenPendulumResult {
    pub t: Vec<f64>,
    pub theta: Vec<f64>,
    pub t_end: f64,
    pub lambda: f64,
    pub poincare_theta: Vec<f64>,
    pub poincare_omega: Vec<f64>,
    pub poincare_periods: usize,
    pub bif_f: Vec<f64>,
    pub bif_theta: Vec<f64>,
    pub bif_samples: usize,
    pub lyap_f: Vec<f64>,
    pub lyap_lambda: Vec<f64>,
    pub spec_freq: Vec<f64>,
    pub spec_db: Vec<f64>,
    pub period: f64,
    pub max_theta: f64,
}

fn validate(p: &DrivenPendulumParams) -> Result<(), String> {
    if ![p.f, p.gamma, p.wd, p.theta0_deg].iter().all(|v| v.is_finite()) {
        return Err("参数必须为有限数".into());
    }
    if !(0.0..=2.5).contains(&p.f) {
        return Err("驱动力幅值超出范围 0-2.5".into());
    }
    if !(0.0..=1.2).contains(&p.gamma) {
        return Err("阻尼系数超出范围 0-1.2".into());
    }
    if !(0.25..=2.0).contains(&p.wd) {
        return Err("驱动频率比超出范围 0.25-2.0".into());
    }
    if !(-60.0..=60.0).contains(&p.theta0_deg) {
        return Err("初始角超出范围 -60 到 60 度".into());
    }
    Ok(())
}

fn accel(p: &DrivenPendulumParams, t: f64, th: f64, om: f64) -> f64 {
    -p.gamma * om - th.sin() + p.f * (p.wd * t).cos()
}

fn rk4(p: &DrivenPendulumParams, t: f64, th: f64, om: f64, dt: f64) -> (f64, f64) {
    let k1th = om;
    let k1om = accel(p, t, th, om);
    let k2th = om + 0.5 * dt * k1om;
    let k2om = accel(p, t + 0.5 * dt, th + 0.5 * dt * k1th, om + 0.5 * dt * k1om);
    let k3th = om + 0.5 * dt * k2om;
    let k3om = accel(p, t + 0.5 * dt, th + 0.5 * dt * k2th, om + 0.5 * dt * k2om);
    let k4th = om + dt * k3om;
    let k4om = accel(p, t + dt, th + dt * k3th, om + dt * k3om);
    (
        th + dt * (k1th + 2.0 * k2th + 2.0 * k3th + k4th) / 6.0,
        om + dt * (k1om + 2.0 * k2om + 2.0 * k3om + k4om) / 6.0,
    )
}

/// Largest Lyapunov exponent for one amplitude F with the shared (gamma, wd).
fn lyapunov_for(p: &DrivenPendulumParams, f: f64) -> f64 {
    let pp = DrivenPendulumParams { f, ..*p };
    let period = std::f64::consts::TAU / p.wd;
    let dt = period / SCAN_STEPS_PER_PERIOD as f64;
    let transient_periods = 60usize;
    let measure_periods = 80usize;
    let renorm_periods = 2usize;
    let (mut th, mut om) = (0.0, 0.0);
    let (mut th2, mut om2) = (1e-8, 0.0);
    let mut t = 0.0;
    let total_periods = transient_periods + measure_periods;
    let mut sum = 0.0;
    let mut t_measure = 0.0;
    for per in 0..total_periods {
        for _ in 0..SCAN_STEPS_PER_PERIOD {
            let (a, b) = rk4(&pp, t, th, om, dt);
            let (c, d) = rk4(&pp, t, th2, om2, dt);
            th = a;
            om = b;
            th2 = c;
            om2 = d;
            t += dt;
        }
        if (per + 1) % renorm_periods == 0 {
            let dth = th2 - th;
            let dom = om2 - om;
            let dist = (dth * dth + dom * dom).sqrt().max(1e-300);
            if per + 1 >= transient_periods + renorm_periods {
                sum += (dist / 1e-8).ln();
                t_measure += renorm_periods as f64 * period;
            }
            let scale = 1e-8 / dist;
            th2 = th + dth * scale;
            om2 = om + dom * scale;
        }
    }
    // Close the angles to their modulo-2pi representative for the distance.
    // (th and th2 stay in the same branch because renormalisation is frequent.)
    if t_measure > 0.0 {
        sum / t_measure
    } else {
        0.0
    }
}

pub fn simulate_driven_pendulum(p: DrivenPendulumParams) -> Result<DrivenPendulumResult, String> {
    validate(&p)?;
    let period = std::f64::consts::TAU / p.wd;
    let t_end: f64 = 30.0;

    // ---- waveform for animation ----
    let dt = 1.0 / 500.0;
    let every = 5usize; // 100 Hz frames
    let steps = (t_end / dt).ceil() as usize;
    let mut ts = Vec::with_capacity(steps / every + 2);
    let mut ths = Vec::with_capacity(steps / every + 2);
    let mut th = p.theta0_deg.to_radians();
    let mut om = 0.0;
    let mut t = 0.0;
    let mut max_theta = 0.0_f64;
    ts.push(0.0);
    ths.push(th);
    for i in 1..=steps {
        let (a, b) = rk4(&p, t, th, om, dt);
        th = a;
        om = b;
        t += dt;
        max_theta = max_theta.max(th.abs());
        if i % every == 0 {
            ts.push(t);
            ths.push(th);
        }
        if !th.is_finite() || !om.is_finite() {
            return Err("数值发散：请检查参数".into());
        }
    }

    // ---- Poincare section and lambda at the selected (F, gamma, wd) ----
    let transient = 60usize;
    let n_poincare = 90usize;
    let dt_p = period / SCAN_STEPS_PER_PERIOD as f64;
    let (mut thp, mut omp) = (0.0, 0.0);
    let (mut thq, mut omq) = (1e-8, 0.0);
    let mut tp = 0.0;
    let mut sum_log = 0.0;
    let mut poincare_theta = Vec::with_capacity(n_poincare);
    let mut poincare_omega = Vec::with_capacity(n_poincare);
    for per in 0..(transient + n_poincare) {
        for _ in 0..SCAN_STEPS_PER_PERIOD {
            let (a, b) = rk4(&p, tp, thp, omp, dt_p);
            let (c, d) = rk4(&p, tp, thq, omq, dt_p);
            thp = a;
            omp = b;
            thq = c;
            omq = d;
            tp += dt_p;
        }
        if per >= transient {
            // wrap theta to (-pi, pi] for the section
            let wrapped = (thp + std::f64::consts::PI).rem_euclid(std::f64::consts::TAU)
                - std::f64::consts::PI;
            poincare_theta.push(wrapped);
            poincare_omega.push(omp);
        }
        // renormalise throughout; accumulate only after the transient
        let dth = thq - thp;
        let dom = omq - omp;
        let dist = (dth * dth + dom * dom).sqrt().max(1e-300);
        if per >= transient {
            sum_log += (dist / 1e-8).ln();
        }
        let scale = 1e-8 / dist;
        thq = thp + dth * scale;
        omq = omp + dom * scale;
    }
    let lambda = sum_log / (n_poincare as f64 * period);

    // ---- Lyapunov scan versus F ----
    let mut lyap_f = Vec::with_capacity(LYAP_F_COUNT);
    let mut lyap_lambda = Vec::with_capacity(LYAP_F_COUNT);
    for i in 0..LYAP_F_COUNT {
        let f = BIF_F_MIN + (BIF_F_MAX - BIF_F_MIN) * i as f64 / (LYAP_F_COUNT - 1) as f64;
        lyap_f.push(f);
        lyap_lambda.push(lyapunov_for(&p, f));
    }

    // ---- period-doubling bifurcation diagram ----
    let mut bif_f = Vec::with_capacity(BIF_F_COUNT);
    let mut bif_theta = Vec::with_capacity(BIF_F_COUNT * BIF_SAMPLES);
    for i in 0..BIF_F_COUNT {
        let f = BIF_F_MIN + (BIF_F_MAX - BIF_F_MIN) * i as f64 / (BIF_F_COUNT - 1) as f64;
        bif_f.push(f);
        let pp = DrivenPendulumParams { f, ..p };
        let dt_b = period / SCAN_STEPS_PER_PERIOD as f64;
        let (mut a, mut b) = (0.0, 0.0);
        let mut tb = 0.0;
        let warm = 80usize;
        for _ in 0..warm {
            for _ in 0..SCAN_STEPS_PER_PERIOD {
                let (na, nb) = rk4(&pp, tb, a, b, dt_b);
                a = na;
                b = nb;
                tb += dt_b;
            }
        }
        for _ in 0..BIF_SAMPLES {
            for _ in 0..SCAN_STEPS_PER_PERIOD {
                let (na, nb) = rk4(&pp, tb, a, b, dt_b);
                a = na;
                b = nb;
                tb += dt_b;
            }
            let wrapped = (a + std::f64::consts::PI).rem_euclid(std::f64::consts::TAU)
                - std::f64::consts::PI;
            bif_theta.push(wrapped);
        }
    }

    // ---- power spectrum of the steady-state motion ----
    let n_spec = 1024usize;
    let dt_spec = 0.05;
    let spec_transient = 40.0;
    let dt_s = 1.0 / 500.0;
    let (mut ths_s, mut oms_s) = (0.0, 0.0);
    let mut ts_s = 0.0;
    let n_trans = (spec_transient / dt_s) as usize;
    for _ in 0..n_trans {
        let (a, b) = rk4(&p, ts_s, ths_s, oms_s, dt_s);
        ths_s = a;
        oms_s = b;
        ts_s += dt_s;
    }
    let stride = (dt_spec / dt_s).round() as usize;
    let mut samples = Vec::with_capacity(n_spec);
    for _ in 0..n_spec {
        for _ in 0..stride {
            let (a, b) = rk4(&p, ts_s, ths_s, oms_s, dt_s);
            ths_s = a;
            oms_s = b;
            ts_s += dt_s;
        }
        samples.push(ths_s);
    }
    // Remove mean and Hann window, then a naive DFT (N = 1024).
    let mean = samples.iter().sum::<f64>() / n_spec as f64;
    let mut spec_freq = Vec::with_capacity(n_spec / 2);
    let mut spec_db = Vec::with_capacity(n_spec / 2);
    let mut max_power = 0.0_f64;
    let mut powers = Vec::with_capacity(n_spec / 2);
    for k in 0..n_spec / 2 {
        let mut re = 0.0;
        let mut im = 0.0;
        for (n, &x) in samples.iter().enumerate() {
            let w = 0.5 - 0.5 * (std::f64::consts::TAU * n as f64 / (n_spec - 1) as f64).cos();
            let ang = std::f64::consts::TAU * k as f64 * n as f64 / n_spec as f64;
            let v = (x - mean) * w;
            re += v * ang.cos();
            im -= v * ang.sin();
        }
        let p = (re * re + im * im) / (n_spec as f64).powi(2);
        powers.push(p);
        max_power = max_power.max(p);
        spec_freq.push(k as f64 / (n_spec as f64 * dt_spec));
    }
    for &pw in &powers {
        let rel = (pw / max_power.max(1e-300)).max(1e-12);
        spec_db.push(10.0 * rel.log10());
    }

    Ok(DrivenPendulumResult {
        t: ts,
        theta: ths,
        t_end,
        lambda,
        poincare_theta,
        poincare_omega,
        poincare_periods: n_poincare,
        bif_f,
        bif_theta,
        bif_samples: BIF_SAMPLES,
        lyap_f,
        lyap_lambda,
        spec_freq,
        spec_db,
        period,
        max_theta,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chaotic_default_has_positive_lambda() {
        let p = DrivenPendulumParams::default();
        let r = simulate_driven_pendulum(p).unwrap();
        assert!(r.lambda > 0.05, "default lambda={}", r.lambda);
        assert!(r.max_theta > 1.0, "pendulum should rotate/flip, max={}", r.max_theta);
        assert_eq!(r.bif_f.len(), BIF_F_COUNT);
        assert_eq!(r.bif_theta.len(), BIF_F_COUNT * BIF_SAMPLES);
        assert_eq!(r.lyap_f.len(), LYAP_F_COUNT);
    }

    #[test]
    fn small_drive_is_periodic_with_small_lambda() {
        let p = DrivenPendulumParams {
            f: 0.5,
            gamma: 0.3,
            wd: 2.0 / 3.0,
            theta0_deg: 10.0,
        };
        let r = simulate_driven_pendulum(p).unwrap();
        assert!(r.lambda < 0.05, "small-drive lambda={}", r.lambda);
        // Steady-state response is a single loop: Poincare points cluster.
        let mean = r.poincare_theta.iter().sum::<f64>() / r.poincare_theta.len() as f64;
        let spread = r
            .poincare_theta
            .iter()
            .map(|v| (v - mean).abs())
            .fold(0.0_f64, f64::max);
        assert!(spread < 0.05, "Poincare spread {spread}");
    }

    #[test]
    fn lyapunov_scan_separates_regular_and_chaotic_regions() {
        let p = DrivenPendulumParams::default();
        let r = simulate_driven_pendulum(p).unwrap();
        let low = r.lyap_lambda[0];
        let high = r.lyap_lambda.iter().cloned().fold(f64::MIN, f64::max);
        assert!(low < 0.1, "low-F lambda={low}");
        assert!(high > 0.1, "max lambda={high}");
        assert!(r.spec_freq.len() == 512 && r.spec_db.iter().all(|v| v.is_finite()));
    }

    #[test]
    fn lyapunov_scan_uses_actual_renormalization_time() {
        let p = DrivenPendulumParams::default();
        let direct = lyapunov_for(&p, p.f);
        let r = simulate_driven_pendulum(p).unwrap();
        let ratio = direct / r.lambda;
        assert!(direct > 0.02 && direct.is_finite(), "direct={direct} main={}", r.lambda);
        assert!((ratio - 1.0).abs() < 0.4, "scan/direct ratio={ratio}, direct={direct}, main={}", r.lambda);
    }

    #[test]
    fn rejects_bad() {
        let mut p = DrivenPendulumParams::default();
        p.wd = 0.0;
        assert!(simulate_driven_pendulum(p).is_err());
    }
}
