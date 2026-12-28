//! Chapter 4 (M3.1): charged droplet deflection in a uniform parallel-plate field.

use crate::SimError;

const RHO_WATER: f64 = 1000.0;
const G: f64 = 9.80665;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct DropletParams {
    pub voltage_v: f64,
    pub gap_mm: f64,
    pub plate_length_mm: f64,
    pub drift_mm: f64,
    pub speed_m_s: f64,
    pub radius_um: f64,
    pub charge_fc: f64,
}

impl Default for DropletParams {
    fn default() -> Self {
        Self { voltage_v: 50.0, gap_mm: 20.0, plate_length_mm: 80.0, drift_mm: 60.0, speed_m_s: 2.0, radius_um: 8.0, charge_fc: 10.0 }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct DropletResult {
    pub voltage_v: f64,
    pub gap_mm: f64,
    pub plate_length_mm: f64,
    pub drift_mm: f64,
    pub speed_m_s: f64,
    pub radius_um: f64,
    pub charge_fc: f64,
    pub mass_kg: f64,
    pub field_v_m: f64,
    pub electric_force_n: f64,
    pub gravity_n: f64,
    pub accel_m_s2: f64,
    pub neutralizing_voltage_v: f64,
    pub time_s: Vec<f64>,
    pub x_mm: Vec<f64>,
    pub y_mm: Vec<f64>,
    pub hits_plate: bool,
    pub hit_side: i8,
    pub hit_x_mm: Option<f64>,
    pub exit_time_s: f64,
    pub exit_y_mm: f64,
    pub exit_vy_m_s: f64,
    pub screen_y_mm: Option<f64>,
    pub total_time_s: f64,
}

impl DropletParams {
    pub fn validate(&self) -> Result<(), SimError> {
        let checks = [
            ("voltage_v", self.voltage_v, 10.0, 500.0),
            ("gap_mm", self.gap_mm, 10.0, 30.0),
            ("plate_length_mm", self.plate_length_mm, 40.0, 200.0),
            ("drift_mm", self.drift_mm, 0.0, 200.0),
            ("speed_m_s", self.speed_m_s, 0.5, 5.0),
            ("radius_um", self.radius_um, 2.0, 30.0),
            ("charge_fc", self.charge_fc, 1.0, 50.0),
        ];
        for (name, v, lo, hi) in checks {
            if !v.is_finite() || v < lo || v > hi {
                return Err(SimError::InvalidParam(match name {
                    "voltage_v" => "voltage_v must be in [10, 500] V",
                    "gap_mm" => "gap_mm must be in [10, 30] mm",
                    "plate_length_mm" => "plate_length_mm must be in [40, 200] mm",
                    "drift_mm" => "drift_mm must be in [0, 200] mm",
                    "speed_m_s" => "speed_m_s must be in [0.5, 5] m/s",
                    "radius_um" => "radius_um must be in [2, 30] um",
                    _ => "charge_fc must be in [1, 50] fC",
                }));
            }
        }
        Ok(())
    }
}

pub fn simulate_charged_droplet(params: DropletParams) -> Result<DropletResult, SimError> {
    params.validate()?;
    let gap = params.gap_mm * 1e-3;
    let length = params.plate_length_mm * 1e-3;
    let drift = params.drift_mm * 1e-3;
    let radius = params.radius_um * 1e-6;
    let mass = RHO_WATER * 4.0 / 3.0 * std::f64::consts::PI * radius.powi(3);
    let charge = params.charge_fc * 1e-15;
    let field = params.voltage_v / gap;
    let electric_force = charge * field;
    let gravity = mass * G;
    let accel = (electric_force - gravity) / mass;
    let exit_time = length / params.speed_m_s;
    let half_gap = gap / 2.0;
    let hit_time = if accel.abs() < 1e-15 { f64::INFINITY } else { (2.0 * half_gap / accel.abs()).sqrt() };
    let hit_x = params.speed_m_s * hit_time;
    let hits_plate = hit_x <= length;
    let (total_time, inside_end) = if hits_plate {
        (hit_time, hit_time)
    } else {
        (exit_time + drift / params.speed_m_s, exit_time)
    };
    let n = 161_usize;
    let mut time_s = Vec::with_capacity(n);
    let mut x_mm = Vec::with_capacity(n);
    let mut y_mm = Vec::with_capacity(n);
    for i in 0..n {
        let t = total_time * i as f64 / (n - 1) as f64;
        let x = if t <= inside_end { params.speed_m_s * t } else { length + params.speed_m_s * (t - inside_end) };
        let y = if t <= inside_end {
            0.5 * accel * t * t
        } else {
            let ye = 0.5 * accel * exit_time * exit_time;
            let vye = accel * exit_time;
            ye + vye * (t - exit_time)
        };
        time_s.push(t);
        x_mm.push(x * 1e3);
        y_mm.push(y * 1e3);
    }
    let exit_y = 0.5 * accel * exit_time * exit_time;
    let exit_vy = accel * exit_time;
    let screen_y = if hits_plate { None } else { Some(exit_y + exit_vy * (drift / params.speed_m_s)) };
    Ok(DropletResult {
        voltage_v: params.voltage_v,
        gap_mm: params.gap_mm,
        plate_length_mm: params.plate_length_mm,
        drift_mm: params.drift_mm,
        speed_m_s: params.speed_m_s,
        radius_um: params.radius_um,
        charge_fc: params.charge_fc,
        mass_kg: mass,
        field_v_m: field,
        electric_force_n: electric_force,
        gravity_n: gravity,
        accel_m_s2: accel,
        neutralizing_voltage_v: gravity * gap / charge,
        time_s,
        x_mm,
        y_mm,
        hits_plate,
        hit_side: if hits_plate { if accel > 0.0 { 1 } else { -1 } } else { 0 },
        hit_x_mm: if hits_plate { Some(hit_x * 1e3) } else { None },
        exit_time_s: if hits_plate { f64::NAN } else { exit_time },
        exit_y_mm: if hits_plate { f64::NAN } else { exit_y * 1e3 },
        exit_vy_m_s: if hits_plate { f64::NAN } else { exit_vy },
        screen_y_mm: screen_y.map(|y| y * 1e3),
        total_time_s: total_time,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn default_droplet_exits_and_is_deflected_upward() {
        let p = DropletParams::default();
        let r = simulate_charged_droplet(p).unwrap();
        assert!(!r.hits_plate);
        assert!(r.accel_m_s2 > 0.0);
        let expected = r.electric_force_n - r.gravity_n;
        assert!((r.accel_m_s2 * r.mass_kg - expected).abs() < 1e-18);
        assert!(r.exit_y_mm > 1.0 && r.exit_y_mm < 2.5, "exit y {}", r.exit_y_mm);
        let screen = r.screen_y_mm.unwrap();
        assert!(screen > r.exit_y_mm && screen < 6.0, "screen {screen}");
        assert_eq!(r.time_s.len(), 161);
        assert!((r.x_mm.last().unwrap() - (p.plate_length_mm + p.drift_mm)).abs() < 1e-8);
        assert!((r.y_mm.last().unwrap() - screen).abs() < 1e-8);
    }
    #[test]
    fn low_voltage_droplet_hits_the_bottom_plate() {
        let r = simulate_charged_droplet(DropletParams { voltage_v: 10.0, speed_m_s: 1.0, plate_length_mm: 100.0, ..DropletParams::default() }).unwrap();
        assert!(r.hits_plate);
        assert_eq!(r.hit_side, -1);
        assert!(r.screen_y_mm.is_none());
        let hx = r.hit_x_mm.unwrap();
        assert!(hx > 0.0 && hx < DropletParams::default().plate_length_mm);
        assert_eq!(r.x_mm.last().unwrap(), &hx);
        assert!((r.y_mm.last().unwrap() + DropletParams::default().gap_mm / 2.0).abs() < 1e-7);
    }
    #[test]
    fn stronger_field_or_charge_increases_deflection_until_a_plate_is_hit() {
        let p = DropletParams::default();
        let a = simulate_charged_droplet(p).unwrap();
        let b = simulate_charged_droplet(DropletParams { voltage_v: 60.0, ..p }).unwrap();
        let c = simulate_charged_droplet(DropletParams { charge_fc: 11.0, ..p }).unwrap();
        assert!(b.screen_y_mm.unwrap_or(1e9) > a.screen_y_mm.unwrap());
        assert!(c.screen_y_mm.unwrap() > a.screen_y_mm.unwrap());
        let d = simulate_charged_droplet(DropletParams { voltage_v: 400.0, ..p }).unwrap();
        assert!(d.hits_plate && d.hit_side == 1);
        let q = 10e-15_f64;
        let expected = d.gravity_n * (d.gap_mm * 1e-3) / q;
        assert!((d.neutralizing_voltage_v / expected - 1.0).abs() < 1e-12);
        assert!(d.neutralizing_voltage_v > 40.0 && d.neutralizing_voltage_v < 45.0);
    }
    #[test]
    fn deterministic_and_rejects_invalid_parameters() {
        let p = DropletParams::default();
        assert_eq!(simulate_charged_droplet(p).unwrap().y_mm, simulate_charged_droplet(p).unwrap().y_mm);
        let mut bad = p;
        bad.radius_um = 0.0;
        assert!(simulate_charged_droplet(bad).is_err());
        let mut bad = p;
        bad.speed_m_s = 0.0;
        assert!(simulate_charged_droplet(bad).is_err());
    }
}
