//! Chapter 3 (M2.2): reversible Carnot cycle, irreversibility and refrigerator metrics.

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CarnotParams {
    pub t_hot_k: f64,
    pub t_cold_k: f64,
    pub volume_ratio: f64,
    pub gamma: f64,
    pub loss_fraction: f64,
    pub samples: f64,
}

impl Default for CarnotParams {
    fn default() -> Self {
        Self { t_hot_k: 600.0, t_cold_k: 300.0, volume_ratio: 2.0, gamma: 1.4, loss_fraction: 0.0, samples: 600.0 }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct CarnotResult {
    pub pv_v: Vec<f64>,
    pub pv_p: Vec<f64>,
    pub ts_s: Vec<f64>,
    pub ts_t: Vec<f64>,
    pub state_v: Vec<f64>,
    pub state_p: Vec<f64>,
    pub state_t: Vec<f64>,
    pub stroke_len: usize,
    pub samples: usize,
    pub t_hot_k: f64,
    pub t_cold_k: f64,
    pub volume_ratio: f64,
    pub gamma: f64,
    pub loss_fraction: f64,
    pub q_hot_j: f64,
    pub q_cold_j: f64,
    pub work_j: f64,
    pub work_input_refrigerator_j: f64,
    pub q_cold_refrigerator_j: f64,
    pub q_hot_refrigerator_j: f64,
    pub entropy_generation_refrigerator_j_k: f64,
    pub work_reversible_j: f64,
    pub work_numeric_reversible_j: f64,
    pub work_rel_error: f64,
    pub efficiency: f64,
    pub efficiency_carnot: f64,
    pub cop_cooling_rev: f64,
    pub cop_heating_rev: f64,
    pub cop_cooling: f64,
    pub cop_heating: f64,
    pub entropy_generation_j_k: f64,
}

impl CarnotParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.t_hot_k.is_finite() || !(320.0..=2000.0).contains(&self.t_hot_k) {
            return Err(SimError::InvalidParam("t_hot_k must be in [320, 2000]"));
        }
        if !self.t_cold_k.is_finite() || !(180.0..=1000.0).contains(&self.t_cold_k) || self.t_cold_k >= self.t_hot_k - 20.0 {
            return Err(SimError::InvalidParam("t_cold_k must be at least 20 K below t_hot_k"));
        }
        if !self.volume_ratio.is_finite() || !(1.2..=8.0).contains(&self.volume_ratio) {
            return Err(SimError::InvalidParam("volume_ratio must be in [1.2, 8]"));
        }
        if !self.gamma.is_finite() || !(1.2..=1.67).contains(&self.gamma) {
            return Err(SimError::InvalidParam("gamma must be in [1.2, 1.67]"));
        }
        if !self.loss_fraction.is_finite() || !(0.0..=0.8).contains(&self.loss_fraction) {
            return Err(SimError::InvalidParam("loss_fraction must be in [0, 0.8]"));
        }
        if !self.samples.is_finite() || !(100.0..=2000.0).contains(&self.samples)
            || ((self.samples.round() as i64) % 2 != 0)
        {
            return Err(SimError::InvalidParam("samples must be an even integer in [100, 2000]"));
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

pub fn simulate_carnot(params: CarnotParams) -> Result<CarnotResult, SimError> {
    params.validate()?;
    let s = params.samples.round() as usize;
    let th = params.t_hot_k;
    let tc = params.t_cold_k;
    let r = params.volume_ratio;
    let g = params.gamma;
    let v1 = 1.0_f64;
    let v2 = v1 * r;
    let v3 = v2 * (th / tc).powf(1.0 / (g - 1.0));
    let v4 = v3 / r;
    let state_t = vec![th, th, tc, tc];
    let state_v = vec![v1, v2, v3, v4];
    let state_p: Vec<f64> = (0..4).map(|i| R * state_t[i] / state_v[i] / 1000.0).collect();
    let stroke_len = s + 1;
    let cap = 4 * stroke_len;
    let mut pv_v = Vec::with_capacity(cap);
    let mut pv_p = Vec::with_capacity(cap);
    let mut ts_s = Vec::with_capacity(cap);
    let mut ts_t = Vec::with_capacity(cap);
    let mut works = [0.0_f64; 4];

    // Stroke 1: isothermal expansion at T_h, s goes 0 -> R ln r.
    let s_high = R * r.ln();
    let mut vb = Vec::with_capacity(stroke_len);
    let mut pb = Vec::with_capacity(stroke_len);
    for i in 0..=s {
        let f = i as f64 / s as f64;
        let v = v1 * (v2 / v1).powf(f);
        let p_pa = R * th / v;
        pv_v.push(v);
        pv_p.push(p_pa / 1000.0);
        ts_s.push(R * (v / v1).ln());
        ts_t.push(th);
        vb.push(v);
        pb.push(p_pa);
    }
    works[0] = simpson_exp_work(&vb, &pb);
    // Stroke 2: adiabatic expansion, entropy stays at s_high.
    vb.clear();
    pb.clear();
    for i in 0..=s {
        let f = i as f64 / s as f64;
        let v = v2 * (v3 / v2).powf(f);
        let t = th * (v2 / v).powf(g - 1.0);
        let p_pa = R * t / v;
        pv_v.push(v);
        pv_p.push(p_pa / 1000.0);
        ts_s.push(s_high);
        ts_t.push(t);
        vb.push(v);
        pb.push(p_pa);
    }
    works[1] = simpson_exp_work(&vb, &pb);
    // Stroke 3: isothermal compression at T_c, entropy returns from s_high to 0.
    vb.clear();
    pb.clear();
    for i in 0..=s {
        let f = i as f64 / s as f64;
        let v = v3 * (v4 / v3).powf(f);
        let p_pa = R * tc / v;
        pv_v.push(v);
        pv_p.push(p_pa / 1000.0);
        ts_s.push(s_high + R * (v / v3).ln());
        ts_t.push(tc);
        vb.push(v);
        pb.push(p_pa);
    }
    works[2] = simpson_exp_work(&vb, &pb);
    // Stroke 4: adiabatic compression back to state 1.
    vb.clear();
    pb.clear();
    for i in 0..=s {
        let f = i as f64 / s as f64;
        let v = v4 * (v1 / v4).powf(f);
        let t = tc * (v4 / v).powf(g - 1.0);
        let p_pa = R * t / v;
        pv_v.push(v);
        pv_p.push(p_pa / 1000.0);
        ts_s.push(0.0);
        ts_t.push(t);
        vb.push(v);
        pb.push(p_pa);
    }
    works[3] = simpson_exp_work(&vb, &pb);
    let work_numeric_reversible_j: f64 = works.iter().sum();
    let q_hot_j = R * th * r.ln();
    let q_cold_rev = R * tc * r.ln();
    let work_reversible_j = q_hot_j - q_cold_rev;
    let eta_c = 1.0 - tc / th;
    let work_j = work_reversible_j * (1.0 - params.loss_fraction);
    let q_cold_j = q_hot_j - work_j;
    let entropy_generation_j_k = q_cold_j / tc - q_hot_j / th;
    // Refrigerator branch: fix the cooling load at the reversible Q_c and pay
    // more work as irreversibility grows. This entropy balance is distinct
    // from the heat-engine branch above, which rejects extra heat instead.
    let work_input_refrigerator_j = work_reversible_j / (1.0 - params.loss_fraction).max(1e-12);
    let q_cold_refrigerator_j = q_cold_rev;
    let q_hot_refrigerator_j = q_cold_refrigerator_j + work_input_refrigerator_j;
    let entropy_generation_refrigerator_j_k = q_hot_refrigerator_j / th - q_cold_refrigerator_j / tc;
    let cop_cooling = q_cold_refrigerator_j / work_input_refrigerator_j;
    let cop_heating = q_hot_refrigerator_j / work_input_refrigerator_j;
    let delta = th - tc;
    Ok(CarnotResult {
        pv_v,
        pv_p,
        ts_s,
        ts_t,
        state_v,
        state_p,
        state_t,
        stroke_len,
        samples: s,
        t_hot_k: th,
        t_cold_k: tc,
        volume_ratio: r,
        gamma: g,
        loss_fraction: params.loss_fraction,
        q_hot_j,
        q_cold_j,
        work_j,
        work_input_refrigerator_j,
        q_cold_refrigerator_j,
        q_hot_refrigerator_j,
        entropy_generation_refrigerator_j_k,
        work_reversible_j,
        work_numeric_reversible_j,
        work_rel_error: (work_numeric_reversible_j - work_reversible_j).abs() / work_reversible_j.abs(),
        efficiency: work_j / q_hot_j,
        efficiency_carnot: eta_c,
        cop_cooling_rev: tc / delta,
        cop_heating_rev: th / delta,
        cop_cooling,
        cop_heating,
        entropy_generation_j_k,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reversible_default_satisfies_carnot_and_first_second_laws() {
        let r = simulate_carnot(CarnotParams::default()).unwrap();
        assert!((r.efficiency - 0.5).abs() < 1e-10);
        assert!((r.work_j - 1728.6).abs() < 2.0, "work {}", r.work_j);
        assert!((r.cop_cooling_rev - 1.0).abs() < 1e-10);
        assert!((r.cop_heating_rev - 2.0).abs() < 1e-10);
        assert!(r.entropy_generation_j_k.abs() < 1e-10, "Sgen {}", r.entropy_generation_j_k);
        assert!((r.q_hot_j - r.q_cold_j - r.work_j).abs() < 1e-8);
        assert!(r.work_rel_error < 1e-5, "numeric work error {}", r.work_rel_error);
        assert_eq!(r.pv_v.len(), 4 * r.stroke_len);
    }

    #[test]
    fn irreversibility_reduces_work_and_generates_entropy() {
        let mut p = CarnotParams::default();
        p.loss_fraction = 0.3;
        let r = simulate_carnot(p).unwrap();
        assert!((r.work_j / r.work_reversible_j - 0.7).abs() < 1e-10);
        assert!((r.efficiency - 0.35).abs() < 1e-10);
        assert!(r.entropy_generation_j_k > 1.0);
        assert!((r.entropy_generation_j_k - (r.q_cold_j / r.t_cold_k - r.q_hot_j / r.t_hot_k)).abs() < 1e-9);
        assert!((r.cop_cooling / r.cop_cooling_rev - 0.7).abs() < 1e-10);
        assert!((r.work_input_refrigerator_j - r.work_reversible_j / 0.7).abs() < 1e-9);
        assert!((r.cop_cooling - r.q_cold_refrigerator_j / r.work_input_refrigerator_j).abs() < 1e-12);
        assert!((r.cop_heating - r.q_hot_refrigerator_j / r.work_input_refrigerator_j).abs() < 1e-12);
        assert!(r.entropy_generation_refrigerator_j_k > 0.0);
        assert!((r.entropy_generation_refrigerator_j_k - (r.q_hot_refrigerator_j / r.t_hot_k - r.q_cold_refrigerator_j / r.t_cold_k)).abs() < 1e-9);
        // The engine branch and refrigerator branch must not be mixed.
        assert!((r.q_cold_j / r.work_j - 1.857142857).abs() < 1e-6);
        assert!((r.cop_cooling - 0.7).abs() < 1e-10);
        // Second-law bound: an irreversible heat engine is less efficient than Carnot.
        assert!(r.efficiency < r.efficiency_carnot);
    }

    #[test]
    fn state_cycle_is_closed_and_adiabatic_paths_obey_poisson() {
        let p = CarnotParams::default();
        let r = simulate_carnot(p).unwrap();
        let gas_err = (0..4).map(|i| (r.state_p[i] * 1000.0 * r.state_v[i] - 8.314462618 * r.state_t[i]).abs()).fold(0.0_f64, f64::max);
        assert!(gas_err < 1e-5, "gas law max error {gas_err}");
        assert!((r.state_v[3] * r.state_p[3].powf(1.0 / p.gamma) - r.state_v[0] * r.state_p[0].powf(1.0 / p.gamma)).abs() < 1e-6);
        assert!((r.state_v[2] * r.state_p[2].powf(1.0 / p.gamma) - r.state_v[1] * r.state_p[1].powf(1.0 / p.gamma)).abs() < 1e-6);
        assert!((r.state_v[1] / r.state_v[0] - p.volume_ratio).abs() < 1e-12);
        assert!((r.state_v[2] / r.state_v[3] - p.volume_ratio).abs() < 1e-12);
        assert!(r.ts_t.len() == r.ts_s.len() && r.ts_s[0].abs() < 1e-12);
    }

    #[test]
    fn colder_sink_raises_efficiency_and_rejects_reversed_temperatures() {
        let mut p = CarnotParams::default();
        p.t_cold_k = 250.0;
        let r = simulate_carnot(p).unwrap();
        assert!(r.efficiency > 0.58 && r.cop_cooling_rev > 0.7);
        let mut bad = CarnotParams::default();
        bad.t_cold_k = 590.0;
        assert!(simulate_carnot(bad).is_err());
        let mut bad = CarnotParams::default();
        bad.samples = 101.0;
        assert!(simulate_carnot(bad).is_err());
    }
}
