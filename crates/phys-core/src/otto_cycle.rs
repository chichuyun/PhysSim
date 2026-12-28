//! Chapter 3 (M2.2): ideal-gas Otto cycle with numerical p-dV work.

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct OttoParams {
    pub p1_kpa: f64,
    pub t1_k: f64,
    pub t3_k: f64,
    pub compression_ratio: f64,
    pub gamma: f64,
    pub samples: f64,
}

impl Default for OttoParams {
    fn default() -> Self {
        Self { p1_kpa: 100.0, t1_k: 300.0, t3_k: 1800.0, compression_ratio: 10.0, gamma: 1.4, samples: 600.0 }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct OttoResult {
    pub state_v: Vec<f64>,
    pub state_p: Vec<f64>,
    pub state_t: Vec<f64>,
    pub pv_v: Vec<f64>,
    pub pv_p: Vec<f64>,
    pub ts_s: Vec<f64>,
    pub ts_t: Vec<f64>,
    pub stroke_len: usize,
    pub samples: usize,
    pub work_compression: f64,
    pub work_expansion: f64,
    pub net_work_numeric: f64,
    pub net_work_analytic: f64,
    pub work_rel_error: f64,
    pub q_in: f64,
    pub q_out: f64,
    pub efficiency_numeric: f64,
    pub efficiency_analytic: f64,
    pub entropy_cycle_sum: f64,
    pub cv_molar: f64,
    pub p1_kpa: f64,
    pub t1_k: f64,
    pub t3_k: f64,
    pub compression_ratio: f64,
    pub gamma: f64,
}

impl OttoParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.p1_kpa.is_finite() || !(50.0..=200.0).contains(&self.p1_kpa) {
            return Err(SimError::InvalidParam("p1_kpa must be in [50, 200]"));
        }
        if !self.t1_k.is_finite() || !(250.0..=450.0).contains(&self.t1_k) {
            return Err(SimError::InvalidParam("t1_k must be in [250, 450]"));
        }
        if !self.t3_k.is_finite() || !(800.0..=3000.0).contains(&self.t3_k) {
            return Err(SimError::InvalidParam("t3_k must be in [800, 3000]"));
        }
        if !self.compression_ratio.is_finite() || !(4.0..=16.0).contains(&self.compression_ratio) {
            return Err(SimError::InvalidParam("compression_ratio must be in [4, 16]"));
        }
        if !self.gamma.is_finite() || !(1.2..=1.67).contains(&self.gamma) {
            return Err(SimError::InvalidParam("gamma must be in [1.2, 1.67]"));
        }
        if !self.samples.is_finite() || !(100.0..=2000.0).contains(&self.samples)
            || ((self.samples.round() as i64) % 2 != 0)
        {
            return Err(SimError::InvalidParam("samples must be an even integer in [100, 2000]"));
        }
        let t2 = self.t1_k * self.compression_ratio.powf(self.gamma - 1.0);
        if self.t3_k <= t2 {
            return Err(SimError::InvalidParam("t3_k must exceed the isentropic compression temperature t2"));
        }
        Ok(())
    }
}

const R: f64 = 8.314462618;

fn simpson_exp_work(v: &[f64], p_pa: &[f64]) -> f64 {
    let s = v.len() - 1;
    let kb = (v[s] / v[0]).ln();
    if kb.abs() < 1e-15 {
        return 0.0;
    }
    let h = 1.0 / s as f64;
    let mut sum = 0.0;
    for (i, (vi, pi)) in v.iter().zip(p_pa.iter()).enumerate() {
        let w = if i == 0 || i == s { 1.0 } else if i % 2 == 1 { 4.0 } else { 2.0 };
        sum += w * pi * kb * vi;
    }
    h * sum / 3.0
}

pub fn simulate_otto(params: OttoParams) -> Result<OttoResult, SimError> {
    params.validate()?;
    let s = params.samples.round() as usize;
    let g = params.gamma;
    let cv = R / (g - 1.0);
    let p1 = params.p1_kpa * 1000.0;
    let v1 = R * params.t1_k / p1;
    let ratio = params.compression_ratio;
    let v2 = v1 / ratio;
    let t2 = params.t1_k * ratio.powf(g - 1.0);
    let p2 = p1 * ratio.powf(g);
    let t3 = params.t3_k;
    let p3 = p2 * t3 / t2;
    let t4 = t3 / ratio.powf(g - 1.0);
    let p4 = p3 / ratio.powf(g);
    let state_v = vec![v1, v2, v2, v1];
    let state_p = vec![p1 / 1000.0, p2 / 1000.0, p3 / 1000.0, p4 / 1000.0];
    let state_t = vec![params.t1_k, t2, t3, t4];
    let stroke_len = s + 1;
    let cap = 4 * stroke_len;
    let mut pv_v = Vec::with_capacity(cap);
    let mut pv_p = Vec::with_capacity(cap);
    let mut ts_s = Vec::with_capacity(cap);
    let mut ts_t = Vec::with_capacity(cap);

    // 1 -> 2: isentropic compression.
    let mut v12 = Vec::with_capacity(stroke_len);
    let mut p12_pa = Vec::with_capacity(stroke_len);
    for i in 0..=s {
        let f = i as f64 / s as f64;
        let v = v1 * (v2 / v1).powf(f);
        let p = p1 * (v1 / v).powf(g);
        v12.push(v);
        p12_pa.push(p);
        pv_v.push(v);
        pv_p.push(p / 1000.0);
        ts_s.push(0.0);
        ts_t.push(params.t1_k + (t2 - params.t1_k) * f);
    }
    // 2 -> 3: isochoric heat addition.
    let s3 = cv * (t3 / t2).ln();
    for i in 0..=s {
        let f = i as f64 / s as f64;
        let t = t2 + (t3 - t2) * f;
        let p = R * t / v2;
        pv_v.push(v2);
        pv_p.push(p / 1000.0);
        ts_s.push(cv * (t / t2).ln());
        ts_t.push(t);
    }
    // 3 -> 4: isentropic expansion.
    let mut v34 = Vec::with_capacity(stroke_len);
    let mut p34_pa = Vec::with_capacity(stroke_len);
    for i in 0..=s {
        let f = i as f64 / s as f64;
        let v = v2 * (v1 / v2).powf(f);
        let p = p3 * (v2 / v).powf(g);
        v34.push(v);
        p34_pa.push(p);
        pv_v.push(v);
        pv_p.push(p / 1000.0);
        ts_s.push(s3);
        ts_t.push(t3 + (t4 - t3) * f);
    }
    // 4 -> 1: isochoric heat rejection.
    for i in 0..=s {
        let f = i as f64 / s as f64;
        let t = t4 + (params.t1_k - t4) * f;
        let p = R * t / v1;
        pv_v.push(v1);
        pv_p.push(p / 1000.0);
        ts_s.push(s3 + cv * (t / t4).ln());
        ts_t.push(t);
    }

    let work_compression = simpson_exp_work(&v12, &p12_pa);
    let work_expansion = simpson_exp_work(&v34, &p34_pa);
    let net_work_numeric = work_compression + work_expansion;
    let net_work_analytic = cv * ((params.t1_k - t2) + (t3 - t4));
    let q_in = cv * (t3 - t2);
    let q_out = cv * (t4 - params.t1_k);
    let efficiency_numeric = net_work_numeric / q_in;
    let efficiency_analytic = 1.0 - 1.0 / ratio.powf(g - 1.0);
    let entropy_cycle_sum = s3 + cv * (params.t1_k / t4).ln();
    Ok(OttoResult {
        state_v,
        state_p,
        state_t,
        pv_v,
        pv_p,
        ts_s,
        ts_t,
        stroke_len,
        samples: s,
        work_compression,
        work_expansion,
        net_work_numeric,
        net_work_analytic,
        work_rel_error: (net_work_numeric - net_work_analytic).abs() / net_work_analytic.abs().max(1e-30),
        q_in,
        q_out,
        efficiency_numeric,
        efficiency_analytic,
        entropy_cycle_sum,
        cv_molar: cv,
        p1_kpa: params.p1_kpa,
        t1_k: params.t1_k,
        t3_k: t3,
        compression_ratio: ratio,
        gamma: g,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_cycle_matches_the_air_standard_values() {
        let r = simulate_otto(OttoParams::default()).unwrap();
        assert!((r.net_work_analytic - 13091.977).abs() < 2.0, "W {}", r.net_work_analytic);
        assert!((r.efficiency_analytic - 0.601893).abs() < 1e-5, "eta {}", r.efficiency_analytic);
        assert!((r.efficiency_numeric - r.efficiency_analytic).abs() < 1e-5);
        assert!((r.t2() - 753.57).abs() < 0.1, "T2 {}", r.t2());
        assert!(r.work_rel_error < 1e-4, "work integration error {}", r.work_rel_error);
        assert!(r.entropy_cycle_sum.abs() < 1e-10);
    }

    #[test]
    fn simpson_error_decreases_with_numerical_samples() {
        let mut errs = Vec::new();
        for n in [100.0, 200.0, 400.0, 800.0] {
            let r = simulate_otto(OttoParams { samples: n, ..OttoParams::default() }).unwrap();
            errs.push(r.work_rel_error);
        }
        for w in errs.windows(2) {
            assert!(w[1] < w[0], "error did not decrease: {errs:?}");
        }
        assert!(*errs.last().unwrap() < 1e-6, "finest error {errs:?}");
    }

    #[test]
    fn states_satisfy_gas_law_and_adiabatic_relations() {
        let p = OttoParams::default();
        let r = simulate_otto(p).unwrap();
        let gas_err = (0..4).map(|i| (r.state_p[i] * 1000.0 * r.state_v[i] - 8.314462618 * r.state_t[i]).abs()).fold(0.0_f64, f64::max);
        assert!(gas_err < 1e-5, "gas law max error {gas_err}");
        let g = p.gamma;
        assert!((r.state_p[1] * r.state_v[1].powf(g) - r.state_p[0] * r.state_v[0].powf(g)).abs() < 1e-6);
        assert!((r.state_p[3] * r.state_v[3].powf(g) - r.state_p[2] * r.state_v[2].powf(g)).abs() < 1e-6);
        assert!((r.state_v[0] - r.state_v[3]).abs() < 1e-12);
        assert!((r.state_v[1] - r.state_v[2]).abs() < 1e-12);
        assert_eq!((r.pv_v.len(), r.ts_s.len()), (4 * r.stroke_len, 4 * r.stroke_len));
    }

    #[test]
    fn efficiency_improves_with_compression_ratio_and_rejects_bad_input() {
        let a = simulate_otto(OttoParams { compression_ratio: 6.0, samples: 200.0, ..OttoParams::default() }).unwrap();
        let b = simulate_otto(OttoParams { compression_ratio: 10.0, samples: 200.0, ..OttoParams::default() }).unwrap();
        assert!(b.efficiency_analytic > a.efficiency_analytic);
        let mut bad = OttoParams::default();
        bad.t3_k = 800.0;
        bad.compression_ratio = 12.0;
        assert!(simulate_otto(bad).is_err());
        let mut bad = OttoParams::default();
        bad.samples = 101.0;
        assert!(simulate_otto(bad).is_err());
    }
}

impl OttoResult {
    pub fn t2(&self) -> f64 { self.state_t[1] }
}
