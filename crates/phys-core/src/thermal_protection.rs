//! Chapter 3 (M2.2): transient heat conduction through a three-layer thermal shield.

use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ThermalParams {
    pub t_hot_k: f64,
    pub h_hot: f64,
    pub k_ins: f64,
    pub ins_mm: f64,
    pub h_cold: f64,
    pub t_end: f64,
}

impl Default for ThermalParams {
    fn default() -> Self {
        Self { t_hot_k: 1200.0, h_hot: 200.0, k_ins: 0.02, ins_mm: 10.0, h_cold: 10.0, t_end: 800.0 }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct ThermalResult {
    pub frame_times: Vec<f64>,
    pub frames: Vec<f32>,
    pub x_mm: Vec<f64>,
    pub layer_bounds_mm: Vec<f64>,
    pub front_temp_k: Vec<f64>,
    pub back_temp_k: Vec<f64>,
    pub heat_flux_hot: Vec<f64>,
    pub steady_resistance_m2k_w: f64,
    pub steady_heat_flux_w_m2: f64,
    pub back_rise_time_s: Option<f64>,
    pub max_back_k: f64,
    pub dt: f64,
    pub n_cells: usize,
    pub t_end: f64,
}

impl ThermalParams {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.t_hot_k.is_finite() || !(400.0..=2000.0).contains(&self.t_hot_k) {
            return Err(SimError::InvalidParam("t_hot_k must be in [400, 2000] K"));
        }
        if !self.h_hot.is_finite() || !(20.0..=1000.0).contains(&self.h_hot) {
            return Err(SimError::InvalidParam("h_hot must be in [20, 1000] W/m^2K"));
        }
        if !self.k_ins.is_finite() || !(0.01..=0.15).contains(&self.k_ins) {
            return Err(SimError::InvalidParam("k_ins must be in [0.01, 0.15] W/mK"));
        }
        if !self.ins_mm.is_finite() || !(4.0..=20.0).contains(&self.ins_mm) {
            return Err(SimError::InvalidParam("ins_mm must be in [4, 20] mm"));
        }
        if !self.h_cold.is_finite() || !(2.0..=100.0).contains(&self.h_cold) {
            return Err(SimError::InvalidParam("h_cold must be in [2, 100] W/m^2K"));
        }
        if !self.t_end.is_finite() || !(60.0..=50000.0).contains(&self.t_end) {
            return Err(SimError::InvalidParam("t_end must be in [60, 50000] s"));
        }
        Ok(())
    }
}

fn solve_tridiag(lower: &[f64], diag: &[f64], upper: &[f64], rhs: &[f64]) -> Vec<f64> {
    let n = diag.len();
    let mut cp = vec![0.0; n];
    let mut dp = vec![0.0; n];
    cp[0] = upper[0] / diag[0];
    dp[0] = rhs[0] / diag[0];
    for i in 1..n {
        let den = diag[i] - lower[i] * cp[i - 1];
        cp[i] = if i + 1 < n { upper[i] / den } else { 0.0 };
        dp[i] = (rhs[i] - lower[i] * dp[i - 1]) / den;
    }
    let mut x = vec![0.0; n];
    x[n - 1] = dp[n - 1];
    for i in (0..n - 1).rev() {
        x[i] = dp[i] - cp[i] * x[i + 1];
    }
    x
}

pub fn simulate_thermal(params: ThermalParams) -> Result<ThermalResult, SimError> {
    params.validate()?;
    const NPC: usize = 28;
    const T_INF: f64 = 300.0;
    const DT_MAX: f64 = 0.25;
    let specs = [
        (0.005, 0.50, 1450.0 * 1200.0),
        (params.ins_mm / 1000.0, params.k_ins, 120.0 * 1000.0),
        (0.003, 170.0, 2800.0 * 880.0),
    ];
    let n = 3 * NPC;
    let mut dx = Vec::with_capacity(n);
    let mut k = Vec::with_capacity(n);
    let mut cap = Vec::with_capacity(n);
    let mut x_mm = Vec::with_capacity(n);
    let mut layer_bounds_mm = vec![0.0];
    let mut x0 = 0.0_f64;
    for &(thick, kval, rho_c) in &specs {
        let h = thick / NPC as f64;
        for j in 0..NPC {
            let cx = x0 + (j as f64 + 0.5) * h;
            x_mm.push(cx * 1000.0);
            dx.push(h);
            k.push(kval);
            cap.push(rho_c * h);
        }
        x0 += thick;
        layer_bounds_mm.push(x0 * 1000.0);
    }
    let mut gface = vec![0.0; n - 1];
    for i in 0..n - 1 {
        gface[i] = 1.0 / (dx[i] / (2.0 * k[i]) + dx[i + 1] / (2.0 * k[i + 1]));
    }
    let steps = (params.t_end / DT_MAX).ceil().max(1.0) as usize;
    let dt = params.t_end / steps as f64;
    let stride = (steps / 160).max(1);
    let mut frame_times = Vec::with_capacity(steps / stride + 2);
    let mut frames = Vec::with_capacity((steps / stride + 2) * n);
    let mut front_temp_k = Vec::new();
    let mut back_temp_k = Vec::new();
    let mut heat_flux_hot = Vec::new();
    let mut temp = vec![T_INF; n];
    let mut max_back = T_INF;
    let mut rise: Option<f64> = None;
    let mut t = 0.0_f64;

    let mut push_frame = |time: f64, temp: &[f64], frames: &mut Vec<f32>, ft: &mut Vec<f64>, fr: &mut Vec<f64>, bk: &mut Vec<f64>, flux: &mut Vec<f64>| {
        ft.push(time);
        fr.push(temp[0]);
        bk.push(temp[n - 1]);
        flux.push(params.h_hot * (params.t_hot_k - temp[0]));
        frames.extend(temp.iter().map(|&v| v as f32));
    };
    push_frame(t, &temp, &mut frames, &mut frame_times, &mut front_temp_k, &mut back_temp_k, &mut heat_flux_hot);
    for step in 1..=steps {
        let mut lower = vec![0.0; n];
        let mut diag = vec![0.0; n];
        let mut upper = vec![0.0; n];
        let mut rhs = vec![0.0; n];
        for i in 0..n {
            let gl = if i == 0 { params.h_hot } else { gface[i - 1] };
            let gr = if i == n - 1 { params.h_cold } else { gface[i] };
            let mut b = 0.0;
            if i == 0 { b += params.h_hot * params.t_hot_k; }
            if i == n - 1 { b += params.h_cold * T_INF; }
            let old_l = if i > 0 { temp[i - 1] } else { 0.0 };
            let old_r = if i + 1 < n { temp[i + 1] } else { 0.0 };
            lower[i] = if i > 0 { -0.5 * gface[i - 1] } else { 0.0 };
            upper[i] = if i + 1 < n { -0.5 * gface[i] } else { 0.0 };
            diag[i] = cap[i] / dt + 0.5 * (gl + gr);
            rhs[i] = (cap[i] / dt - 0.5 * (gl + gr)) * temp[i] + 0.5 * gl * old_l + 0.5 * gr * old_r + b;
        }
        let prev_back = temp[n - 1];
        temp = solve_tridiag(&lower, &diag, &upper, &rhs);
        let tn = step as f64 * dt;
        if rise.is_none() && prev_back < 373.15 && temp[n - 1] >= 373.15 {
            let frac = (373.15 - prev_back) / (temp[n - 1] - prev_back).max(1e-30);
            rise = Some(tn - dt + frac * dt);
        }
        max_back = max_back.max(temp[n - 1]);
        if step % stride == 0 || step == steps {
            t = tn;
            push_frame(t, &temp, &mut frames, &mut frame_times, &mut front_temp_k, &mut back_temp_k, &mut heat_flux_hot);
        }
    }
    let mut resistance = 1.0 / params.h_hot + 1.0 / params.h_cold;
    for &(thick, kval, _) in &specs {
        resistance += thick / kval;
    }
    let steady_q = (params.t_hot_k - T_INF) / resistance;
    Ok(ThermalResult {
        frame_times,
        frames,
        x_mm,
        layer_bounds_mm,
        front_temp_k,
        back_temp_k,
        heat_flux_hot,
        steady_resistance_m2k_w: resistance,
        steady_heat_flux_w_m2: steady_q,
        back_rise_time_s: rise,
        max_back_k: max_back,
        dt,
        n_cells: n,
        t_end: params.t_end,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn long_time_reaches_the_thermal_resistance_network_steady_state() {
        let p = ThermalParams { t_end: 20000.0, ..ThermalParams::default() };
        let r = simulate_thermal(p).unwrap();
        let q = (p.t_hot_k - 300.0) / r.steady_resistance_m2k_w;
        let front_expected = p.t_hot_k - q / p.h_hot;
        let back_expected = 300.0 + q / p.h_cold;
        let front = *r.front_temp_k.last().unwrap();
        let back = *r.back_temp_k.last().unwrap();
        assert!((r.steady_heat_flux_w_m2 - q).abs() / q < 1e-10);
        assert!((front - front_expected).abs() < 0.5, "front {front} expected {front_expected}");
        assert!((back - back_expected).abs() < 0.5, "back {back} expected {back_expected}");
    }
    #[test]
    fn default_heating_matches_the_protective_shield_behaviour() {
        let r = simulate_thermal(ThermalParams::default()).unwrap();
        let front = *r.front_temp_k.last().unwrap();
        let back = *r.back_temp_k.last().unwrap();
        assert!(front > 1150.0 && front < 1200.0, "front {front}");
        assert!(back > 340.0 && back < 410.0, "back {back}");
        let rise = r.back_rise_time_s.expect("back should cross 373.15 K");
        assert!(rise > 500.0 && rise < 800.0, "rise time {rise}");
        assert_eq!(r.frames.len(), r.frame_times.len() * r.n_cells);
        assert!(r.frames.iter().all(|v| (*v as f64) >= 299.0 && (*v as f64) <= 1200.1));
    }
    #[test]
    fn thicker_or_better_insulation_keeps_the_back_cooler() {
        let a = simulate_thermal(ThermalParams::default()).unwrap();
        let b = simulate_thermal(ThermalParams { ins_mm: 20.0, ..ThermalParams::default() }).unwrap();
        let c = simulate_thermal(ThermalParams { k_ins: 0.01, ..ThermalParams::default() }).unwrap();
        assert!(*b.back_temp_k.last().unwrap() < *a.back_temp_k.last().unwrap());
        assert!(*c.back_temp_k.last().unwrap() < *a.back_temp_k.last().unwrap());
    }
    #[test]
    fn deterministic_and_rejects_invalid_inputs() {
        let a = simulate_thermal(ThermalParams::default()).unwrap();
        let b = simulate_thermal(ThermalParams::default()).unwrap();
        assert_eq!(a.back_temp_k, b.back_temp_k);
        assert!((a.back_rise_time_s.unwrap() - b.back_rise_time_s.unwrap()).abs() < 1e-12);
        let mut bad = ThermalParams::default();
        bad.h_hot = 0.0;
        assert!(simulate_thermal(bad).is_err());
        let mut bad = ThermalParams::default();
        bad.t_end = 10.0;
        assert!(simulate_thermal(bad).is_err());
    }
}
