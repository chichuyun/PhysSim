//! PhysSim M0.2 core: 2-D projectile with quadratic air drag.
//!
//! Model (SI units throughout):
//!   dx/dt = vx,  dy/dt = vy
//!   dvx/dt = -k |v| vx
//!   dvy/dt = -g - k |v| vy
//! where k = (rho Cd A / 2m) has unit m^-1.
//!
//! The implementation is intentionally dependency-free so the same code can be
//! compiled natively for Tauri and to wasm32 for HTML courseware.

use std::fmt;

pub mod bounce;
pub mod beats;
pub mod black_hole_lensing;
pub mod blackbody;
pub mod bohr_hydrogen;
pub mod brownian;
pub mod capacitor_field;
pub mod carnot_cycle;
pub mod charged_droplet;
pub mod coupled_pendulum;
pub mod compton_scattering;
pub mod cyclotron_motion;
pub mod damped;
pub mod de_broglie_diffraction;
pub mod double_pendulum;
pub mod dipole_field;
pub mod driven_pendulum;
pub mod dsmc;
pub mod diffraction;
pub mod eddy_current;
pub mod equipartition;
pub mod frame_braking;
pub mod fdtd_interface;
pub mod fresnel_zone;
pub mod gas_diffusion;
pub mod gravity_assist;
pub mod guitar_string;
pub mod hard_sphere;
pub mod image_charge;
pub mod inertial;
pub mod infinite_well_tunneling;
pub mod jones_polarization;
pub mod kepler;
pub mod large_pendulum;
pub mod lissajous;
pub mod lorentz_transform;
pub mod magnetic_field_coil;
pub mod magnetic_mirror;
pub mod mean_free_path;
pub mod multi_slit;
pub mod mixed_boundary_mc;
pub mod newton_rings;
pub mod open_quantum;
pub mod otto_cycle;
pub mod particle_system;
pub mod phase_shift;
pub mod photoelectric;
pub mod rocket;
pub mod relativistic_dynamics;
pub mod grating;
pub mod rotation;
pub mod soliton;
pub mod sech2_tunneling;
pub mod spin_stern_gerlach;
pub mod thin_film;
pub mod thermal_protection;
pub mod tunneling;
pub mod uncertainty_single_slit;
pub mod variable_force;
pub mod wave_fdtd;
pub mod white_light;

pub const DEFAULT_G: f64 = 9.80665;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Params {
    /// Initial height above ground, m.
    pub h0: f64,
    /// Initial horizontal velocity, m/s.
    pub vx0: f64,
    /// Initial vertical velocity (positive upward), m/s.
    pub vy0: f64,
    /// Quadratic drag parameter k = beta / m, 1/m.
    pub k: f64,
    /// Gravitational acceleration, m/s^2.
    pub g: f64,
}

impl Default for Params {
    fn default() -> Self {
        Self {
            h0: 800.0,
            vx0: 25.0,
            vy0: 0.0,
            k: 0.004,
            g: DEFAULT_G,
        }
    }
}

impl Params {
    pub fn validate(&self) -> Result<(), SimError> {
        if !self.h0.is_finite() || self.h0 <= 0.0 || self.h0 > 50_000.0 {
            return Err(SimError::InvalidParam("h0 must be in (0, 50000] m"));
        }
        if !self.vx0.is_finite() || !(-200.0..=500.0).contains(&self.vx0) {
            return Err(SimError::InvalidParam("vx0 must be in [-200, 500] m/s"));
        }
        if !self.vy0.is_finite() || !(-300.0..=300.0).contains(&self.vy0) {
            return Err(SimError::InvalidParam("vy0 must be in [-300, 300] m/s"));
        }
        if !self.k.is_finite() || !(0.0..=0.2).contains(&self.k) {
            return Err(SimError::InvalidParam("k must be in [0, 0.2] 1/m"));
        }
        if !self.g.is_finite() || !(0.5..=30.0).contains(&self.g) {
            return Err(SimError::InvalidParam("g must be in [0.5, 30] m/s^2"));
        }
        Ok(())
    }

    /// Vacuum analytical landing time for a point mass above horizontal ground.
    pub fn vacuum_flight_time(&self) -> f64 {
        (self.vy0 + (self.vy0 * self.vy0 + 2.0 * self.g * self.h0).sqrt()) / self.g
    }

    /// Vacuum analytical horizontal range.
    pub fn vacuum_range(&self) -> f64 {
        self.vx0 * self.vacuum_flight_time()
    }

    /// Terminal speed for vertical fall with quadratic drag, m/s.
    pub fn terminal_speed(&self) -> Option<f64> {
        if self.k > 0.0 {
            Some((self.g / self.k).sqrt())
        } else {
            None
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct State {
    pub t: f64,
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
}

impl State {
    pub fn speed(&self) -> f64 {
        self.vx.hypot(self.vy)
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Frame {
    pub t: f64,
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
    pub speed: f64,
}

impl From<State> for Frame {
    fn from(s: State) -> Self {
        Self {
            t: s.t,
            x: s.x,
            y: s.y,
            vx: s.vx,
            vy: s.vy,
            speed: s.speed(),
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct SimResult {
    pub params: Params,
    pub dt: f64,
    pub frames: Vec<Frame>,
    pub impact_time: f64,
    pub impact_x: f64,
    pub impact_speed: f64,
    pub landing_angle_deg: f64,
    pub max_speed: f64,
    pub terminal_speed: Option<f64>,
    pub vacuum_flight_time: f64,
    pub vacuum_range: f64,
    /// Analytic vacuum reference trajectory (x, y) for the ghost overlay.
    pub vacuum_path: Vec<[f64; 2]>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum SimError {
    InvalidParam(&'static str),
    NoImpactWithinTime(f64),
    NonFiniteState,
}

impl fmt::Display for SimError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            SimError::InvalidParam(msg) => write!(f, "invalid parameter: {msg}"),
            SimError::NoImpactWithinTime(t) => {
                write!(f, "no ground impact within {t:.1} s; reduce k or h0")
            }
            SimError::NonFiniteState => write!(f, "non-finite state encountered during integration"),
        }
    }
}

impl std::error::Error for SimError {}

#[inline]
fn deriv(state: &State, k: f64, g: f64) -> (f64, f64, f64, f64) {
    let speed = state.vx.hypot(state.vy);
    (
        state.vx,
        state.vy,
        -k * speed * state.vx,
        -g - k * speed * state.vy,
    )
}

fn rk4_step(state: &State, dt: f64, k: f64, g: f64) -> State {
    if dt == 0.0 {
        return *state;
    }
    let (dx1, dy1, dvx1, dvy1) = deriv(state, k, g);
    let s2 = State {
        t: state.t + 0.5 * dt,
        x: state.x + 0.5 * dt * dx1,
        y: state.y + 0.5 * dt * dy1,
        vx: state.vx + 0.5 * dt * dvx1,
        vy: state.vy + 0.5 * dt * dvy1,
    };
    let (dx2, dy2, dvx2, dvy2) = deriv(&s2, k, g);
    let s3 = State {
        t: state.t + 0.5 * dt,
        x: state.x + 0.5 * dt * dx2,
        y: state.y + 0.5 * dt * dy2,
        vx: state.vx + 0.5 * dt * dvx2,
        vy: state.vy + 0.5 * dt * dvy2,
    };
    let (dx3, dy3, dvx3, dvy3) = deriv(&s3, k, g);
    let s4 = State {
        t: state.t + dt,
        x: state.x + dt * dx3,
        y: state.y + dt * dy3,
        vx: state.vx + dt * dvx3,
        vy: state.vy + dt * dvy3,
    };
    let (dx4, dy4, dvx4, dvy4) = deriv(&s4, k, g);
    State {
        t: state.t + dt,
        x: state.x + dt * (dx1 + 2.0 * dx2 + 2.0 * dx3 + dx4) / 6.0,
        y: state.y + dt * (dy1 + 2.0 * dy2 + 2.0 * dy3 + dy4) / 6.0,
        vx: state.vx + dt * (dvx1 + 2.0 * dvx2 + 2.0 * dvx3 + dvx4) / 6.0,
        vy: state.vy + dt * (dvy1 + 2.0 * dvy2 + 2.0 * dvy3 + dvy4) / 6.0,
    }
}

fn is_finite(s: &State) -> bool {
    s.t.is_finite()
        && s.x.is_finite()
        && s.y.is_finite()
        && s.vx.is_finite()
        && s.vy.is_finite()
}

/// Integrate until ground impact y = 0 (first crossing), using RK4 fixed steps
/// and bisection inside the final step so the impact sample lies on y = 0.
pub fn simulate(params: Params, dt: f64) -> Result<SimResult, SimError> {
    params.validate()?;
    if !dt.is_finite() || !(1.0 / 12000.0..=0.05).contains(&dt) {
        return Err(SimError::InvalidParam("dt must be in [0.0005, 0.05] s"));
    }
    let max_time = 300.0;
    let max_steps = (max_time / dt).ceil() as usize + 2;
    let mut state = State {
        t: 0.0,
        x: 0.0,
        y: params.h0,
        vx: params.vx0,
        vy: params.vy0,
    };
    let mut frames = Vec::with_capacity((params.h0 / 20.0).max(16.0) as usize);
    frames.push(Frame::from(state));
    let mut max_speed = state.speed();
    let mut impact: Option<State> = None;

    for _ in 0..max_steps {
        let next = rk4_step(&state, dt, params.k, params.g);
        if !is_finite(&next) {
            return Err(SimError::NonFiniteState);
        }
        max_speed = max_speed.max(next.speed());
        if next.y <= 0.0 {
            // Bisection on tau in [0, dt] using RK4 from `state`; 60 iterations
            // resolve the event far below f64 round-off for this timescale.
            let mut lo = 0.0;
            let mut hi = dt;
            for _ in 0..60 {
                let mid = 0.5 * (lo + hi);
                let sm = rk4_step(&state, mid, params.k, params.g);
                if sm.y > 0.0 {
                    lo = mid;
                } else {
                    hi = mid;
                }
            }
            let tau = 0.5 * (lo + hi);
            let mut hit = rk4_step(&state, tau, params.k, params.g);
            hit.y = 0.0; // clear the residual of order 1e-14 m
            hit.t = state.t + tau;
            impact = Some(hit);
            break;
        }
        frames.push(Frame::from(next));
        state = next;
        if state.t >= max_time {
            break;
        }
    }

    let hit = impact.ok_or(SimError::NoImpactWithinTime(max_time))?;
    frames.push(Frame::from(hit));
    let landing_angle_deg = (-hit.vy).atan2(hit.vx.abs()).to_degrees();
    let vacuum_flight_time = params.vacuum_flight_time();
    let vacuum_range = params.vacuum_range();
    let vacuum_path = (0..=120)
        .map(|i| {
            let t = vacuum_flight_time * i as f64 / 120.0;
            [
                params.vx0 * t,
                params.h0 + params.vy0 * t - 0.5 * params.g * t * t,
            ]
        })
        .collect();

    Ok(SimResult {
        params,
        dt,
        frames,
        impact_time: hit.t,
        impact_x: hit.x,
        impact_speed: hit.speed(),
        landing_angle_deg,
        max_speed,
        terminal_speed: params.terminal_speed(),
        vacuum_flight_time,
        vacuum_range,
        vacuum_path,
    })
}

/// Energy per unit mass, J/kg. With drag k > 0 this must be non-increasing.
pub fn specific_energy(state: &State, g: f64) -> f64 {
    0.5 * (state.vx * state.vx + state.vy * state.vy) + g * state.y
}

#[cfg(test)]
mod tests {
    use super::*;

    fn err(actual: f64, expected: f64) -> f64 {
        (actual - expected).abs() / expected.abs().max(1e-12)
    }

    #[test]
    fn vacuum_matches_analytic() {
        let p = Params { h0: 800.0, vx0: 25.0, vy0: 0.0, k: 0.0, g: DEFAULT_G };
        let r = simulate(p, 1.0 / 240.0).unwrap();
        assert!(err(r.impact_time, p.vacuum_flight_time()) < 1e-8);
        assert!(err(r.impact_x, p.vacuum_range()) < 1e-8);
        assert!(r.frames.last().unwrap().y.abs() < 1e-10);
    }

    #[test]
    fn vacuum_general_vy0_matches_analytic() {
        let p = Params { h0: 300.0, vx0: 18.0, vy0: 12.0, k: 0.0, g: 9.81 };
        let r = simulate(p, 1.0 / 500.0).unwrap();
        assert!(err(r.impact_time, p.vacuum_flight_time()) < 1e-8);
        assert!(err(r.impact_x, p.vacuum_range()) < 1e-8);
    }

    #[test]
    fn fourth_order_convergence_with_drag() {
        // With drag the ODE is not polynomial-exact, so the range error shows
        // the asymptotic RK4 order before floating-point round-off dominates.
        let p = Params { h0: 800.0, vx0: 25.0, vy0: 0.0, k: 0.012, g: DEFAULT_G };
        let reference = simulate(p, 1.0 / 7680.0).unwrap().impact_x;
        let dts = [1.0 / 30.0, 1.0 / 60.0, 1.0 / 120.0];
        let mut e_prev: Option<f64> = None;
        let mut rates = Vec::new();
        for dt in dts {
            let r = simulate(p, dt).unwrap();
            let e = (r.impact_x - reference).abs();
            if let Some(pe) = e_prev {
                rates.push((pe / e).log2());
            }
            e_prev = Some(e);
        }
        assert_eq!(rates.len(), 2);
        for rate in rates {
            assert!(rate > 3.8, "expected ~4th order, got {rate}");
        }
    }

    #[test]
    fn drag_reduces_range_and_dissipates_energy() {
        let vacuum = Params { h0: 800.0, vx0: 25.0, vy0: 0.0, k: 0.0, g: DEFAULT_G };
        let drag = Params { k: 0.004, ..vacuum };
        let rv = simulate(vacuum, 1.0 / 240.0).unwrap();
        let rd = simulate(drag, 1.0 / 240.0).unwrap();
        assert!(rd.impact_x < rv.impact_x);
        assert!(rd.impact_time > rv.impact_time);
        let e0 = specific_energy(
            &State { t: 0.0, x: 0.0, y: drag.h0, vx: drag.vx0, vy: drag.vy0 },
            drag.g,
        );
        let mut prev = e0;
        for f in &rd.frames {
            let e = specific_energy(
                &State { t: f.t, x: f.x, y: f.y, vx: f.vx, vy: f.vy },
                drag.g,
            );
            assert!(e <= prev + 1e-9, "energy increased: {prev} -> {e} at t={}", f.t);
            prev = e;
        }
    }

    #[test]
    fn impact_is_exactly_on_ground_and_inside_last_cell() {
        let p = Params::default();
        let r = simulate(p, 1.0 / 240.0).unwrap();
        assert_eq!(r.frames.last().unwrap().y, 0.0);
        let n = r.frames.len();
        assert!(r.frames[n - 2].y > 0.0);
        assert!((r.frames[n - 2].t - r.frames[n - 1].t).abs() <= 1.0 / 240.0 + 1e-12);
        assert!(r.impact_speed > 0.0 && r.landing_angle_deg > 0.0);
        assert!(r.vacuum_path.len() == 121);
    }

    #[test]
    fn vertical_drag_approaches_terminal_speed() {
        let p = Params { h0: 1.0, vx0: 0.0, vy0: 0.0, k: 0.01, g: 9.80665 };
        let vt = p.terminal_speed().unwrap();
        let mut s = State { t: 0.0, x: 0.0, y: 100_000.0, vx: 0.0, vy: 0.0 };
        let dt = 0.01;
        for _ in 0..6000 {
            s = rk4_step(&s, dt, p.k, p.g);
        }
        assert!(err(-s.vy, vt) < 1e-6, "vy={}, vt={}", s.vy, vt);
    }

    #[test]
    fn rejects_invalid_input() {
        let p = Params { h0: -1.0, ..Params::default() };
        assert!(matches!(simulate(p, 1.0 / 240.0), Err(SimError::InvalidParam(_))));
        let p = Params { k: f64::NAN, ..Params::default() };
        assert!(simulate(p, 1.0 / 240.0).is_err());
        let p = Params::default();
        assert!(simulate(p, 0.0).is_err());
    }

    #[test]
    fn slow_landing_reports_no_impact_within_time() {
        // A valid parameter combination can take longer than the 300 s guard;
        // this is reported explicitly rather than returning truncated output.
        let p = Params { h0: 40000.0, vx0: 0.0, vy0: 0.0, k: 0.0, g: 0.5 };
        assert!(matches!(simulate(p, 1.0 / 60.0), Err(SimError::NoImpactWithinTime(_))));
    }
}
