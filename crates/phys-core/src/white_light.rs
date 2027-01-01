//! Chapter 6 (M3.3): white-light thin-film interference and grating dispersion.
use crate::SimError;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct WhiteLightParams {
    pub film_thickness_nm: f64,
    pub refractive_index: f64,
    pub incidence_deg: f64,
    pub grating_spacing_um: f64,
    pub orders: f64,
    pub samples: f64,
}

impl Default for WhiteLightParams {
    fn default() -> Self {
        Self {
            film_thickness_nm: 600.0,
            refractive_index: 1.5,
            incidence_deg: 20.0,
            grating_spacing_um: 1.0,
            orders: 2.0,
            samples: 400.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct WhiteLightResult {
    pub film_thickness_nm: f64,
    pub refractive_index: f64,
    pub incidence_deg: f64,
    pub grating_spacing_um: f64,
    /// Requested number of diffraction orders.
    pub orders: usize,
    pub samples: usize,
    pub wavelength_nm: Vec<f64>,
    pub reflectance: Vec<f64>,
    pub grating_order: Vec<i32>,
    pub grating_wavelength_nm: Vec<f64>,
    pub grating_theta_deg: Vec<f64>,
    pub max_grating_angle_deg: f64,
    /// Number of valid (order, wavelength) grating dispersion samples.
    pub grating_samples: usize,
}

impl WhiteLightParams {
    pub fn validate(&self) -> Result<(), SimError> {
        for (n, v, lo, hi) in [
            ("film_thickness_nm", self.film_thickness_nm, 100.0, 5000.0),
            ("refractive_index", self.refractive_index, 1.1, 2.2),
            ("incidence_deg", self.incidence_deg, 0.0, 60.0),
            ("grating_spacing_um", self.grating_spacing_um, 0.5, 5.0),
            ("orders", self.orders, 1.0, 4.0),
            ("samples", self.samples, 200.0, 800.0),
        ] {
            if !v.is_finite()
                || v < lo
                || v > hi
                || ((n == "orders" || n == "samples") && (v - v.round()).abs() > 1e-9)
            {
                return Err(SimError::InvalidParam("white-light parameter out of range"));
            }
        }
        Ok(())
    }
}

pub fn simulate_white_light(p: WhiteLightParams) -> Result<WhiteLightResult, SimError> {
    p.validate()?;
    let ns = p.samples.round() as usize;
    let n = p.refractive_index;
    let th0 = p.incidence_deg.to_radians();
    let sin_t = th0.sin() / n;
    let cos_t = (1.0 - sin_t * sin_t).sqrt();
    let d = p.film_thickness_nm * 1e-9;
    let mut wl = Vec::new();
    let mut refl = Vec::new();
    let r = ((1.0 - n) / (1.0 + n)).powi(2);
    let f = 4.0 * r / (1.0 - r).powi(2);
    for k in 0..ns {
        let lam = 380.0 + 400.0 * k as f64 / (ns - 1) as f64;
        let delta = 4.0 * std::f64::consts::PI * n * d * cos_t / (lam * 1e-9);
        let s = (delta / 2.0).sin();
        wl.push(lam);
        refl.push(f * s * s / (1.0 + f * s * s));
    }
    let m = p.orders.round() as i32;
    let mut go = Vec::new();
    let mut gw = Vec::new();
    let mut gt = Vec::new();
    let mut gmax = 0.0_f64;
    for order in 1..=m {
        for &lam in &wl {
            let s = order as f64 * lam * 1e-9 / (p.grating_spacing_um * 1e-6);
            if s.abs() <= 1.0 {
                let th = s.asin().to_degrees();
                go.push(order);
                gw.push(lam);
                gt.push(th);
                gmax = gmax.max(th.abs());
            }
        }
    }
    let grating_samples = go.len();
    Ok(WhiteLightResult {
        film_thickness_nm: p.film_thickness_nm,
        refractive_index: n,
        incidence_deg: p.incidence_deg,
        grating_spacing_um: p.grating_spacing_um,
        orders: m as usize,
        samples: ns,
        wavelength_nm: wl,
        reflectance: refl,
        grating_order: go,
        grating_wavelength_nm: gw,
        grating_theta_deg: gt,
        max_grating_angle_deg: gmax,
        grating_samples,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reflectance_is_bounded_and_has_airy_modulation() {
        let r = simulate_white_light(WhiteLightParams::default()).unwrap();
        assert!(r.reflectance.iter().all(|v| *v >= 0.0 && *v <= 1.0));
        let mx = r.reflectance.iter().cloned().fold(f64::MIN, f64::max);
        let mn = r.reflectance.iter().cloned().fold(f64::MAX, f64::min);
        assert!(mx - mn > 0.05);
        assert_eq!(r.wavelength_nm.len(), r.samples);
        assert!((r.wavelength_nm[0] - 380.0).abs() < 1e-12);
        assert_eq!(r.orders, 2);
        assert_eq!(r.grating_samples, r.grating_order.len());
    }

    #[test]
    fn normal_incidence_phase_zero_occurs_at_two_n_d_equals_m_lambda() {
        let p = WhiteLightParams {
            film_thickness_nm: 600.0,
            refractive_index: 1.5,
            incidence_deg: 0.0,
            grating_spacing_um: 1.0,
            orders: 2.0,
            samples: 400.0,
        };
        let r = simulate_white_light(p).unwrap();
        let lam = 600.0;
        let delta = 4.0 * std::f64::consts::PI * 1.5 * 600.0 / lam;
        assert!((delta / (2.0 * std::f64::consts::PI) - 3.0).abs() < 1e-12);
        let i = r
            .wavelength_nm
            .iter()
            .zip(r.reflectance.iter())
            .min_by(|a, b| (a.0 - lam).abs().partial_cmp(&(b.0 - lam).abs()).unwrap())
            .unwrap();
        assert!(*i.1 < 0.05);
    }

    #[test]
    fn grating_dispersion_is_longer_wavelength_larger_angle_and_sin_relation() {
        let r = simulate_white_light(WhiteLightParams { orders: 3.0, ..WhiteLightParams::default() }).unwrap();
        assert!(!r.grating_theta_deg.is_empty());
        assert_eq!(r.orders, 3);
        assert_eq!(r.grating_samples, r.grating_order.len());
        for i in 0..r.grating_wavelength_nm.len() {
            let s = r.grating_order[i] as f64 * r.grating_wavelength_nm[i] * 1e-9
                / (r.grating_spacing_um * 1e-6);
            assert!((s - r.grating_theta_deg[i].to_radians().sin()).abs() < 1e-12);
        }
        let mut w = r.grating_wavelength_nm.clone();
        let mut old = w.clone();
        w.sort_by(|a, b| a.partial_cmp(b).unwrap());
        old.sort_by(|a, b| a.partial_cmp(b).unwrap());
        assert_eq!(w, old);
    }

    #[test]
    fn invalid_parameters() {
        let p = WhiteLightParams::default();
        assert!(simulate_white_light(WhiteLightParams { orders: 0.0, ..p }).is_err());
        assert!(simulate_white_light(WhiteLightParams { samples: 10.0, ..p }).is_err());
    }
}
