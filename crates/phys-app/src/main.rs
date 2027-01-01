#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs::OpenOptions;
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

static START: OnceLock<Instant> = OnceLock::new();
static LOG_PATH: OnceLock<Option<PathBuf>> = OnceLock::new();
static BENCHMARK: AtomicBool = AtomicBool::new(false);
static VISIBLE_LOGGED: AtomicBool = AtomicBool::new(false);
static INIT_SCRIPT: OnceLock<String> = OnceLock::new();

fn start_instant() -> Instant {
    *START.get_or_init(Instant::now)
}

fn wall_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
}

/// Append a machine-readable marker line: name, absolute wall ms, elapsed ms since main entry.
fn log_mark(name: &str, value: Option<f64>) {
    let Some(Some(path)) = LOG_PATH.get() else {
        return;
    };
    let elapsed_ms = start_instant().elapsed().as_secs_f64() * 1000.0;
    let val = value.map(|v| format!("\t{:.3}", v)).unwrap_or_default();
    let line = format!("{}\t{}\t{:.3}{}\n", name, wall_ms(), elapsed_ms, val);
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(path) {
        let _ = f.write_all(line.as_bytes());
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
struct SimRequest {
    h0: f64,
    vx0: f64,
    vy0: f64,
    k: f64,
}

#[derive(Debug, Serialize)]
struct FrameDto {
    t: f64,
    x: f64,
    y: f64,
    vx: f64,
    vy: f64,
    speed: f64,
}

#[derive(Debug, Serialize)]
struct SimResponse {
    dt: f64,
    frames: Vec<FrameDto>,
    impact_time: f64,
    impact_x: f64,
    impact_speed: f64,
    landing_angle_deg: f64,
    max_speed: f64,
    terminal_speed: Option<f64>,
    vacuum_flight_time: f64,
    vacuum_range: f64,
    vacuum_path: Vec<[f64; 2]>,
}

#[tauri::command]
fn run_simulation(req: SimRequest) -> Result<SimResponse, String> {
    let params = phys_core::Params {
        h0: req.h0,
        vx0: req.vx0,
        vy0: req.vy0,
        k: req.k,
        g: phys_core::DEFAULT_G,
    };
    let r = phys_core::simulate(params, 1.0 / 240.0).map_err(|e| e.to_string())?;
    Ok(SimResponse {
        dt: r.dt,
        frames: r
            .frames
            .into_iter()
            .map(|f| FrameDto {
                t: f.t,
                x: f.x,
                y: f.y,
                vx: f.vx,
                vy: f.vy,
                speed: f.speed,
            })
            .collect(),
        impact_time: r.impact_time,
        impact_x: r.impact_x,
        impact_speed: r.impact_speed,
        landing_angle_deg: r.landing_angle_deg,
        max_speed: r.max_speed,
        terminal_speed: r.terminal_speed,
        vacuum_flight_time: r.vacuum_flight_time,
        vacuum_range: r.vacuum_range,
        vacuum_path: r.vacuum_path,
    })
}


#[derive(Debug, Deserialize)]
struct BrownianReq {
    temp_k: f64,
    radius_um: f64,
    eta_mpa_s: f64,
    particles: u32,
    time_s: f64,
    seed: u32,
}

#[derive(Debug, Serialize)]
struct BrownianResp {
    d_theory: f64,
    d_fit: f64,
    r2: f64,
    dt: f64,
    msd_times: Vec<f64>,
    msd_m2: Vec<f64>,
    trace_um: Vec<f32>,
    trace_particles: usize,
    trace_points: usize,
    hist_centers_um: Vec<f32>,
    hist_pdf_per_um: Vec<f32>,
    gauss_pdf_per_um: Vec<f32>,
    sigma_axis_um: f64,
    scan_radius_um: Vec<f32>,
    scan_d_um2_s: Vec<f32>,
}

#[tauri::command]
fn run_brownian(req: BrownianReq) -> Result<BrownianResp, String> {
    let p = phys_core::brownian::BrownianParams {
        temp_k: req.temp_k,
        radius_um: req.radius_um,
        eta_mpa_s: req.eta_mpa_s,
        particles: req.particles,
        time_s: req.time_s,
        seed: req.seed,
    };
    let r = phys_core::brownian::simulate_brownian(p)?;
    Ok(BrownianResp {
        d_theory: r.d_theory,
        d_fit: r.d_fit,
        r2: r.r2,
        dt: r.dt,
        msd_times: r.msd_times,
        msd_m2: r.msd_m2,
        trace_um: r.trace_um,
        trace_particles: r.trace_particles,
        trace_points: r.trace_points,
        hist_centers_um: r.hist_centers_um,
        hist_pdf_per_um: r.hist_pdf_per_um,
        gauss_pdf_per_um: r.gauss_pdf_per_um,
        sigma_axis_um: r.sigma_axis_um,
        scan_radius_um: r.scan_radius_um,
        scan_d_um2_s: r.scan_d_um2_s,
    })
}

#[derive(Debug, Deserialize)]
struct TunnelingReq {
    v0_ev: f64,
    width_nm: f64,
    energy_ev: f64,
    sigma_nm: f64,
}

#[derive(Debug, Serialize)]
struct TunnelingResp {
    t_at_e0: f64,
    t_weighted: f64,
    t_cn: f64,
    norm_error: f64,
    x_min: f64,
    x_max: f64,
    grid_n: usize,
    barrier_half_nm: f64,
    frame_times_fs: Vec<f32>,
    frames: Vec<f32>,
    p_left: Vec<f32>,
    p_barrier: Vec<f32>,
    p_right: Vec<f32>,
    te_energy_ev: Vec<f32>,
    te_log10: Vec<f32>,
}

#[tauri::command]
fn run_tunneling(req: TunnelingReq) -> Result<TunnelingResp, String> {
    let p = phys_core::tunneling::TunnelingParams {
        v0_ev: req.v0_ev,
        width_nm: req.width_nm,
        energy_ev: req.energy_ev,
        sigma_nm: req.sigma_nm,
    };
    let r = phys_core::tunneling::simulate_tunneling(p)?;
    Ok(TunnelingResp {
        t_at_e0: r.t_at_e0,
        t_weighted: r.t_weighted,
        t_cn: r.t_cn,
        norm_error: r.norm_error,
        x_min: r.x_min,
        x_max: r.x_max,
        grid_n: r.grid_n,
        barrier_half_nm: r.barrier_half_nm,
        frame_times_fs: r.frame_times_fs,
        frames: r.frames,
        p_left: r.p_left,
        p_barrier: r.p_barrier,
        p_right: r.p_right,
        te_energy_ev: r.te_energy_ev,
        te_log10: r.te_log10,
    })
}

#[derive(Debug, Deserialize)]
struct PhaseShiftReq {
    defocus_waves: f64,
    bump_waves: f64,
    bump_width: f64,
    noise: f64,
}

#[derive(Debug, Serialize)]
struct PhaseShiftResp {
    n: usize,
    fringe_frames: Vec<f32>,
    wrapped: Vec<f32>,
    unwrapped: Vec<f32>,
    truth_aligned: Vec<f32>,
    profile_truth: Vec<f32>,
    profile_retrieved: Vec<f32>,
    error_rms: f64,
    error_max: f64,
    scan_noise: Vec<f32>,
    scan_rmse: Vec<f32>,
}

#[tauri::command]
fn run_phase_shift(req: PhaseShiftReq) -> Result<PhaseShiftResp, String> {
    let p = phys_core::phase_shift::PhaseShiftParams {
        defocus_waves: req.defocus_waves,
        bump_waves: req.bump_waves,
        bump_width: req.bump_width,
        noise: req.noise,
    };
    let r = phys_core::phase_shift::simulate_phase_shift(p)?;
    Ok(PhaseShiftResp {
        n: r.n,
        fringe_frames: r.fringe_frames,
        wrapped: r.wrapped,
        unwrapped: r.unwrapped,
        truth_aligned: r.truth_aligned,
        profile_truth: r.profile_truth,
        profile_retrieved: r.profile_retrieved,
        error_rms: r.error_rms,
        error_max: r.error_max,
        scan_noise: r.scan_noise,
        scan_rmse: r.scan_rmse,
    })
}

#[derive(Debug, Deserialize)]
struct SolitonReq {
    order: f64,
    t0_ps: f64,
    beta2_ps2_km: f64,
    gamma_per_w_km: f64,
    z_ld: f64,
}

#[derive(Debug, Serialize)]
struct SolitonResp {
    l_d_km: f64,
    z_end_km: f64,
    p_soliton_w: f64,
    peak_init_w: f64,
    peak_final_w: f64,
    energy_init: f64,
    energy_final: f64,
    energy_rel_err: f64,
    map_z_ld: Vec<f32>,
    map_t_ps: Vec<f32>,
    map_power: Vec<f32>,
    profile_t_ps: Vec<f32>,
    profile_init: Vec<f32>,
    profile_final: Vec<f32>,
    peak_z_ld: Vec<f32>,
    peak_power: Vec<f32>,
}

#[tauri::command]
fn run_soliton(req: SolitonReq) -> Result<SolitonResp, String> {
    let p = phys_core::soliton::SolitonParams {
        order: req.order,
        t0_ps: req.t0_ps,
        beta2_ps2_km: req.beta2_ps2_km,
        gamma_per_w_km: req.gamma_per_w_km,
        z_ld: req.z_ld,
    };
    let r = phys_core::soliton::simulate_soliton(p)?;
    Ok(SolitonResp {
        l_d_km: r.l_d_km,
        z_end_km: r.z_end_km,
        p_soliton_w: r.p_soliton_w,
        peak_init_w: r.peak_init_w,
        peak_final_w: r.peak_final_w,
        energy_init: r.energy_init,
        energy_final: r.energy_final,
        energy_rel_err: r.energy_rel_err,
        map_z_ld: r.map_z_ld,
        map_t_ps: r.map_t_ps,
        map_power: r.map_power,
        profile_t_ps: r.profile_t_ps,
        profile_init: r.profile_init,
        profile_final: r.profile_final,
        peak_z_ld: r.peak_z_ld,
        peak_power: r.peak_power,
    })
}

#[derive(Debug, Deserialize)]
struct LaunchReq {
    v0: f64,
    angle_deg: f64,
    k: f64,
}

#[tauri::command]
fn run_launch(req: LaunchReq) -> Result<SimResponse, String> {
    let ang = req.angle_deg.to_radians();
    let params = phys_core::Params {
        h0: 1e-6,
        vx0: req.v0 * ang.cos(),
        vy0: req.v0 * ang.sin(),
        k: req.k,
        g: phys_core::DEFAULT_G,
    };
    let r = phys_core::simulate(params, 1.0 / 240.0).map_err(|e| e.to_string())?;
    Ok(SimResponse {
        dt: r.dt,
        frames: r
            .frames
            .into_iter()
            .map(|f| FrameDto { t: f.t, x: f.x, y: f.y, vx: f.vx, vy: f.vy, speed: f.speed })
            .collect(),
        impact_time: r.impact_time,
        impact_x: r.impact_x,
        impact_speed: r.impact_speed,
        landing_angle_deg: r.landing_angle_deg,
        max_speed: r.max_speed,
        terminal_speed: r.terminal_speed,
        vacuum_flight_time: r.vacuum_flight_time,
        vacuum_range: r.vacuum_range,
        vacuum_path: r.vacuum_path,
    })
}

#[derive(Debug, Deserialize)]
struct RotationReq {
    inertia: f64,
    m_drive: f64,
    m_fric: f64,
    t_drive: f64,
    drag_b: f64,
}

#[derive(Debug, Serialize)]
struct RotationResp {
    t: Vec<f64>,
    omega: Vec<f64>,
    theta: Vec<f64>,
    alpha: Vec<f64>,
    ek: Vec<f64>,
    p_drive: Vec<f64>,
    t_stop: f64,
    omega_max: f64,
    theta_total: f64,
    work_drive: f64,
    work_friction: f64,
    energy_final: f64,
    dt: f64,
    t_drive: f64,
}

#[tauri::command]
fn run_rotation(req: RotationReq) -> Result<RotationResp, String> {
    let p = phys_core::rotation::RotationParams {
        inertia: req.inertia,
        m_drive: req.m_drive,
        m_fric: req.m_fric,
        t_drive: req.t_drive,
        drag_b: req.drag_b,
    };
    let r = phys_core::rotation::simulate_rotation(p)?;
    Ok(RotationResp {
        t: r.t,
        omega: r.omega,
        theta: r.theta,
        alpha: r.alpha,
        ek: r.ek,
        p_drive: r.p_drive,
        t_stop: r.t_stop,
        omega_max: r.omega_max,
        theta_total: r.theta_total,
        work_drive: r.work_drive,
        work_friction: r.work_friction,
        energy_final: r.energy_final,
        dt: r.dt,
        t_drive: r.t_drive,
    })
}

#[derive(Debug, Deserialize)]
struct BounceReq {
    h0: f64,
    vx0: f64,
    restitution: f64,
    k: f64,
    tangential_loss: f64,
}

#[derive(Debug, Serialize)]
struct BounceResp {
    t: Vec<f64>,
    x: Vec<f64>,
    y: Vec<f64>,
    vx: Vec<f64>,
    vy: Vec<f64>,
    bounce_t: Vec<f64>,
    bounce_x: Vec<f64>,
    bounce_vy_in: Vec<f64>,
    bounce_vy_out: Vec<f64>,
    bounce_heights: Vec<f64>,
    n_bounces: usize,
    flight_time: f64,
    range: f64,
    energy0: f64,
    energy_end: f64,
    dt: f64,
    k: f64,
}

#[tauri::command]
fn run_bounce(req: BounceReq) -> Result<BounceResp, String> {
    let p = phys_core::bounce::BounceParams {
        h0: req.h0,
        vx0: req.vx0,
        restitution: req.restitution,
        k: req.k,
        tangential_loss: req.tangential_loss,
    };
    let r = phys_core::bounce::simulate_bounce(p)?;
    Ok(BounceResp {
        t: r.t,
        x: r.x,
        y: r.y,
        vx: r.vx,
        vy: r.vy,
        bounce_t: r.bounce_t,
        bounce_x: r.bounce_x,
        bounce_vy_in: r.bounce_vy_in,
        bounce_vy_out: r.bounce_vy_out,
        bounce_heights: r.bounce_heights,
        n_bounces: r.n_bounces,
        flight_time: r.flight_time,
        range: r.range,
        energy0: r.energy0,
        energy_end: r.energy_end,
        dt: r.dt,
        k: r.k,
    })
}

#[derive(Debug, Deserialize)]
struct DoublePendulumReq {
    m1: f64,
    m2: f64,
    l1: f64,
    l2: f64,
    theta1_deg: f64,
    theta2_deg: f64,
    t_end: f64,
}

#[derive(Debug, Serialize)]
struct DoublePendulumResp {
    t: Vec<f64>,
    theta1: Vec<f64>,
    theta2: Vec<f64>,
    omega1: Vec<f64>,
    omega2: Vec<f64>,
    lambda: f64,
    lambda_t: Vec<f64>,
    lambda_series: Vec<f64>,
    divergence_log10: Vec<f64>,
    divergence_t: Vec<f64>,
    energy0: f64,
    energy_rel_max: f64,
    energy_rel_end: f64,
    dt: f64,
    t_end: f64,
    l1: f64,
    l2: f64,
}

#[tauri::command]
fn run_double_pendulum(req: DoublePendulumReq) -> Result<DoublePendulumResp, String> {
    let p = phys_core::double_pendulum::DoublePendulumParams {
        m1: req.m1,
        m2: req.m2,
        l1: req.l1,
        l2: req.l2,
        theta1_deg: req.theta1_deg,
        theta2_deg: req.theta2_deg,
        t_end: req.t_end,
    };
    let r = phys_core::double_pendulum::simulate_double_pendulum(p)?;
    Ok(DoublePendulumResp {
        t: r.t,
        theta1: r.theta1,
        theta2: r.theta2,
        omega1: r.omega1,
        omega2: r.omega2,
        lambda: r.lambda,
        lambda_t: r.lambda_t,
        lambda_series: r.lambda_series,
        divergence_log10: r.divergence_log10,
        divergence_t: r.divergence_t,
        energy0: r.energy0,
        energy_rel_max: r.energy_rel_max,
        energy_rel_end: r.energy_rel_end,
        dt: r.dt,
        t_end: r.t_end,
        l1: r.l1,
        l2: r.l2,
    })
}

#[derive(Debug, Deserialize)]
struct DrivenPendulumReq {
    f: f64,
    gamma: f64,
    wd: f64,
    theta0_deg: f64,
}

#[derive(Debug, Serialize)]
struct DrivenPendulumResp {
    t: Vec<f64>,
    theta: Vec<f64>,
    t_end: f64,
    lambda: f64,
    poincare_theta: Vec<f64>,
    poincare_omega: Vec<f64>,
    poincare_periods: usize,
    bif_f: Vec<f64>,
    bif_theta: Vec<f64>,
    bif_samples: usize,
    lyap_f: Vec<f64>,
    lyap_lambda: Vec<f64>,
    spec_freq: Vec<f64>,
    spec_db: Vec<f64>,
    period: f64,
    max_theta: f64,
}

#[tauri::command]
fn run_driven_pendulum(req: DrivenPendulumReq) -> Result<DrivenPendulumResp, String> {
    let p = phys_core::driven_pendulum::DrivenPendulumParams {
        f: req.f,
        gamma: req.gamma,
        wd: req.wd,
        theta0_deg: req.theta0_deg,
    };
    let r = phys_core::driven_pendulum::simulate_driven_pendulum(p)?;
    Ok(DrivenPendulumResp {
        t: r.t,
        theta: r.theta,
        t_end: r.t_end,
        lambda: r.lambda,
        poincare_theta: r.poincare_theta,
        poincare_omega: r.poincare_omega,
        poincare_periods: r.poincare_periods,
        bif_f: r.bif_f,
        bif_theta: r.bif_theta,
        bif_samples: r.bif_samples,
        lyap_f: r.lyap_f,
        lyap_lambda: r.lyap_lambda,
        spec_freq: r.spec_freq,
        spec_db: r.spec_db,
        period: r.period,
        max_theta: r.max_theta,
    })
}

#[derive(Debug, Deserialize)]
struct InertialReq {
    a_cart: f64,
    omega: f64,
    v0: f64,
}

#[derive(Debug, Serialize)]
struct InertialResp {
    t: Vec<f64>,
    cart_x: Vec<f64>,
    cart_theta: Vec<f64>,
    theta_eq: f64,
    turntable_ax: Vec<f64>,
    turntable_ay: Vec<f64>,
    rot_x: Vec<f64>,
    rot_y: Vec<f64>,
    t_end: f64,
    pend_len: f64,
    puck_r0: f64,
    omega: f64,
    a_cart: f64,
    v0: f64,
    coriolis_drift_deg: f64,
}

#[tauri::command]
fn run_inertial(req: InertialReq) -> Result<InertialResp, String> {
    let p = phys_core::inertial::InertialParams {
        a_cart: req.a_cart,
        omega: req.omega,
        v0: req.v0,
    };
    let r = phys_core::inertial::simulate_inertial(p)?;
    Ok(InertialResp {
        t: r.t,
        cart_x: r.cart_x,
        cart_theta: r.cart_theta,
        theta_eq: r.theta_eq,
        turntable_ax: r.turntable_ax,
        turntable_ay: r.turntable_ay,
        rot_x: r.rot_x,
        rot_y: r.rot_y,
        t_end: r.t_end,
        pend_len: r.pend_len,
        puck_r0: r.puck_r0,
        omega: r.omega,
        a_cart: r.a_cart,
        v0: r.v0,
        coriolis_drift_deg: r.coriolis_drift_deg,
    })
}

#[derive(Debug, Deserialize)]
struct VariableForceReq {
    mass: f64,
    f0: f64,
    k: f64,
    v0: f64,
    t_end: f64,
}

#[derive(Debug, Serialize)]
struct VariableForceResp {
    t: Vec<f64>,
    x: Vec<f64>,
    v: Vec<f64>,
    force: Vec<f64>,
    power: Vec<f64>,
    work: Vec<f64>,
    ke: Vec<f64>,
    work_end: f64,
    ke_end: f64,
    work_residual: f64,
    p_max: f64,
    p_min: f64,
    x_max: f64,
    v_max: f64,
    dt: f64,
}

#[tauri::command]
fn run_variable_force(req: VariableForceReq) -> Result<VariableForceResp, String> {
    let p = phys_core::variable_force::VariableForceParams {
        mass: req.mass,
        f0: req.f0,
        k: req.k,
        v0: req.v0,
        t_end: req.t_end,
    };
    let r = phys_core::variable_force::simulate_variable_force(p)?;
    Ok(VariableForceResp {
        t: r.t,
        x: r.x,
        v: r.v,
        force: r.force,
        power: r.power,
        work: r.work,
        ke: r.ke,
        work_end: r.work_end,
        ke_end: r.ke_end,
        work_residual: r.work_residual,
        p_max: r.p_max,
        p_min: r.p_min,
        x_max: r.x_max,
        v_max: r.v_max,
        dt: r.dt,
    })
}

#[derive(Debug, Deserialize)]
struct ParticleSystemReq {
    m1: f64,
    m2: f64,
    k: f64,
    l0: f64,
    v1_0: f64,
    v2_0: f64,
    f_ext: f64,
    t_end: f64,
}

#[derive(Debug, Serialize)]
struct ParticleSystemResp {
    t: Vec<f64>,
    x1: Vec<f64>,
    x2: Vec<f64>,
    v1: Vec<f64>,
    v2: Vec<f64>,
    x_cm: Vec<f64>,
    v_cm: Vec<f64>,
    k_cm: Vec<f64>,
    k_rel: Vec<f64>,
    k_total: Vec<f64>,
    pe_spring: Vec<f64>,
    e_total: Vec<f64>,
    work_ext: Vec<f64>,
    stretch: Vec<f64>,
    k_verlet: f64,
    total_energy_change: f64,
    work_ext_end: f64,
    com_accel: f64,
    t_end: f64,
}

#[tauri::command]
fn run_particle_system(req: ParticleSystemReq) -> Result<ParticleSystemResp, String> {
    let p = phys_core::particle_system::ParticleSystemParams {
        m1: req.m1,
        m2: req.m2,
        k: req.k,
        l0: req.l0,
        v1_0: req.v1_0,
        v2_0: req.v2_0,
        f_ext: req.f_ext,
        t_end: req.t_end,
    };
    let r = phys_core::particle_system::simulate_particle_system(p)?;
    Ok(ParticleSystemResp {
        t: r.t,
        x1: r.x1,
        x2: r.x2,
        v1: r.v1,
        v2: r.v2,
        x_cm: r.x_cm,
        v_cm: r.v_cm,
        k_cm: r.k_cm,
        k_rel: r.k_rel,
        k_total: r.k_total,
        pe_spring: r.pe_spring,
        e_total: r.e_total,
        work_ext: r.work_ext,
        stretch: r.stretch,
        k_verlet: r.k_verlet,
        total_energy_change: r.total_energy_change,
        work_ext_end: r.work_ext_end,
        com_accel: r.com_accel,
        t_end: r.t_end,
    })
}

#[derive(Debug, Deserialize)]
struct RocketReq {
    m_dry: f64,
    m_fuel: f64,
    exhaust_speed: f64,
    mass_flow: f64,
}

#[derive(Debug, Serialize)]
struct RocketResp {
    t: Vec<f64>,
    v: Vec<f64>,
    h: Vec<f64>,
    m: Vec<f64>,
    a: Vec<f64>,
    t_burn: f64,
    t_apogee: f64,
    v_burn: f64,
    h_burn: f64,
    delta_v_ideal: f64,
    gravity_loss: f64,
    apogee: f64,
    max_accel: f64,
    mass_ratio: f64,
    thrust: f64,
    weight_burn_start: f64,
}

#[tauri::command]
fn run_rocket(req: RocketReq) -> Result<RocketResp, String> {
    let p = phys_core::rocket::RocketParams {
        m_dry: req.m_dry,
        m_fuel: req.m_fuel,
        exhaust_speed: req.exhaust_speed,
        mass_flow: req.mass_flow,
    };
    let r = phys_core::rocket::simulate_rocket(p)?;
    Ok(RocketResp {
        t: r.t,
        v: r.v,
        h: r.h,
        m: r.m,
        a: r.a,
        t_burn: r.t_burn,
        t_apogee: r.t_apogee,
        v_burn: r.v_burn,
        h_burn: r.h_burn,
        delta_v_ideal: r.delta_v_ideal,
        gravity_loss: r.gravity_loss,
        apogee: r.apogee,
        max_accel: r.max_accel,
        mass_ratio: r.mass_ratio,
        thrust: r.thrust,
        weight_burn_start: r.weight_burn_start,
    })
}

#[derive(Debug, Deserialize)]
struct KeplerReq {
    a_au: f64,
    e: f64,
    power: f64,
    steps_per_orbit: u32,
    #[serde(default)]
    integrator: u32,
}

#[derive(Debug, Serialize)]
struct KeplerResp {
    x: Vec<f64>,
    y: Vec<f64>,
    t: Vec<f64>,
    energy_rel: Vec<f64>,
    r: Vec<f64>,
    precession_deg_per_orbit: f64,
    precession_rad_per_orbit: f64,
    perihelion_theta: Vec<f64>,
    orbits: f64,
    steps_per_orbit: u32,
    dt_yr: f64,
    energy_rel_max: f64,
    r_min: f64,
    r_max: f64,
    v_p: f64,
    period_kepler: f64,
    perihelion_count: usize,
}

#[tauri::command]
fn run_kepler(req: KeplerReq) -> Result<KeplerResp, String> {
    let p = phys_core::kepler::KeplerParams {
        a_au: req.a_au,
        e: req.e,
        power: req.power,
        steps_per_orbit: req.steps_per_orbit,
        integrator: req.integrator,
    };
    let r = phys_core::kepler::simulate_kepler(p)?;
    Ok(KeplerResp {
        x: r.x,
        y: r.y,
        t: r.t,
        energy_rel: r.energy_rel,
        r: r.r,
        precession_deg_per_orbit: r.precession_deg_per_orbit,
        precession_rad_per_orbit: r.precession_rad_per_orbit,
        perihelion_theta: r.perihelion_theta,
        orbits: r.orbits,
        steps_per_orbit: r.steps_per_orbit,
        dt_yr: r.dt_yr,
        energy_rel_max: r.energy_rel_max,
        r_min: r.r_min,
        r_max: r.r_max,
        v_p: r.v_p,
        period_kepler: r.period_kepler,
        perihelion_count: r.perihelion_count,
    })
}

#[derive(Debug, Deserialize)]
struct MercuryReq {
    a_au: f64,
    e: f64,
    gr_on: f64,
    gr_boost: f64,
    orbits: u32,
}

#[derive(Debug, Serialize)]
struct MercuryResp {
    x: Vec<f64>,
    y: Vec<f64>,
    perihelion_theta: Vec<f64>,
    precession_arcsec_per_orbit: f64,
    precession_arcsec_per_century: f64,
    analytic_arcsec_per_century_gr1: f64,
    t_orbit_yr: f64,
    orbits_per_century: f64,
    orbit_count: usize,
    r_p_au: f64,
    r_a_au: f64,
    boost: f64,
    gr_on: bool,
}

#[tauri::command]
fn run_mercury(req: MercuryReq) -> Result<MercuryResp, String> {
    let p = phys_core::kepler::MercuryParams {
        a_au: req.a_au,
        e: req.e,
        gr_on: req.gr_on > 0.5,
        gr_boost: req.gr_boost,
        orbits: req.orbits,
    };
    let r = phys_core::kepler::simulate_mercury(p)?;
    Ok(MercuryResp {
        x: r.x,
        y: r.y,
        perihelion_theta: r.perihelion_theta,
        precession_arcsec_per_orbit: r.precession_arcsec_per_orbit,
        precession_arcsec_per_century: r.precession_arcsec_per_century,
        analytic_arcsec_per_century_gr1: r.analytic_arcsec_per_century_gr1,
        t_orbit_yr: r.t_orbit_yr,
        orbits_per_century: r.orbits_per_century,
        orbit_count: r.orbit_count,
        r_p_au: r.r_p_au,
        r_a_au: r.r_a_au,
        boost: r.boost,
        gr_on: r.gr_on,
    })
}

#[derive(Debug, Deserialize)]
struct GravityAssistReq {
    v_inf_kms: f64,
    b_au: f64,
}

#[derive(Debug, Serialize)]
struct AssistResp {
    t: Vec<f64>,
    sc_x: Vec<f64>,
    sc_y: Vec<f64>,
    planet_x: Vec<f64>,
    planet_y: Vec<f64>,
    orbit_radius: f64,
    v_inf_in_kms: f64,
    v_inf_out_kms: f64,
    deflection_deg: f64,
    patched_deflection_deg: f64,
    v_helio_in_kms: f64,
    v_helio_out_kms: f64,
    delta_v_helio_kms: f64,
    delta_energy_mj_kg: f64,
    closest_approach_au: f64,
    b_au: f64,
    t_end_yr: f64,
    v_planet_kms: f64,
    escaped: bool,
}

#[tauri::command]
fn run_gravity_assist(req: GravityAssistReq) -> Result<AssistResp, String> {
    let p = phys_core::gravity_assist::AssistParams {
        v_inf_kms: req.v_inf_kms,
        b_au: req.b_au,
    };
    let r = phys_core::gravity_assist::simulate_assist(p)?;
    Ok(AssistResp {
        t: r.t,
        sc_x: r.sc_x,
        sc_y: r.sc_y,
        planet_x: r.planet_x,
        planet_y: r.planet_y,
        orbit_radius: r.orbit_radius,
        v_inf_in_kms: r.v_inf_in_kms,
        v_inf_out_kms: r.v_inf_out_kms,
        deflection_deg: r.deflection_deg,
        patched_deflection_deg: r.patched_deflection_deg,
        v_helio_in_kms: r.v_helio_in_kms,
        v_helio_out_kms: r.v_helio_out_kms,
        delta_v_helio_kms: r.delta_v_helio_kms,
        delta_energy_mj_kg: r.delta_energy_mj_kg,
        closest_approach_au: r.closest_approach_au,
        b_au: r.b_au,
        t_end_yr: r.t_end_yr,
        v_planet_kms: r.v_planet_kms,
        escaped: r.escaped,
    })
}

#[derive(Debug, Deserialize)]
struct DampedReq {
    omega0: f64,
    zeta: f64,
    x0: f64,
    v0: f64,
    t_end: f64,
}

#[derive(Debug, Serialize)]
struct DampedResp {
    t: Vec<f64>,
    x: Vec<f64>,
    v: Vec<f64>,
    energy: Vec<f64>,
    ediss: Vec<f64>,
    energy0: f64,
    energy_rel_max: f64,
    period_undamped: f64,
    period_damped: Option<f64>,
    exact_max_err: f64,
    dt: f64,
    t_end: f64,
    omega0: f64,
    zeta: f64,
}

#[tauri::command]
fn run_damped_oscillator(req: DampedReq) -> Result<DampedResp, String> {
    let r = phys_core::damped::simulate_damped(phys_core::damped::DampedParams {
        omega0: req.omega0,
        zeta: req.zeta,
        x0: req.x0,
        v0: req.v0,
        t_end: req.t_end,
    })
    .map_err(|e| e.to_string())?;
    Ok(DampedResp {
        t: r.t,
        x: r.x,
        v: r.v,
        energy: r.energy,
        ediss: r.ediss,
        energy0: r.energy0,
        energy_rel_max: r.energy_rel_max,
        period_undamped: r.period_undamped,
        period_damped: r.period_damped,
        exact_max_err: r.exact_max_err,
        dt: r.dt,
        t_end: r.t_end,
        omega0: r.omega0,
        zeta: r.zeta,
    })
}

#[derive(Debug, Deserialize)]
struct LissajousReq {
    fx: f64,
    fy: f64,
    phase_deg: f64,
    amp_ratio: f64,
    noise: f64,
    duration: f64,
}

#[derive(Debug, Serialize)]
struct LissajousResp {
    t: Vec<f64>,
    x: Vec<f64>,
    y: Vec<f64>,
    fx_est: f64,
    fy_est: f64,
    fx_error: f64,
    fy_error: f64,
    ratio_x: u32,
    ratio_y: u32,
    ratio_mismatch: f64,
    snr_x_db: f64,
    snr_y_db: f64,
    spec_freq: Vec<f64>,
    spec_x: Vec<f64>,
    spec_y: Vec<f64>,
    phase_deg: f64,
    amp_ratio: f64,
    noise: f64,
    duration: f64,
}

#[tauri::command]
fn run_lissajous(req: LissajousReq) -> Result<LissajousResp, String> {
    let r = phys_core::lissajous::simulate_lissajous(phys_core::lissajous::LissajousParams {
        fx: req.fx,
        fy: req.fy,
        phase_deg: req.phase_deg,
        amp_ratio: req.amp_ratio,
        noise: req.noise,
        duration: req.duration,
    })
    .map_err(|e| e.to_string())?;
    Ok(LissajousResp {
        t: r.t,
        x: r.x,
        y: r.y,
        fx_est: r.fx_est,
        fy_est: r.fy_est,
        fx_error: r.fx_error,
        fy_error: r.fy_error,
        ratio_x: r.ratio_x,
        ratio_y: r.ratio_y,
        ratio_mismatch: r.ratio_mismatch,
        snr_x_db: r.snr_x_db,
        snr_y_db: r.snr_y_db,
        spec_freq: r.spec_freq,
        spec_x: r.spec_x,
        spec_y: r.spec_y,
        phase_deg: r.phase_deg,
        amp_ratio: r.amp_ratio,
        noise: r.noise,
        duration: r.duration,
    })
}

#[derive(Debug, Deserialize)]
struct WaveFdtdReq {
    amplitude: f64,
    c: f64,
    mode: f64,
    traveling: f64,
    cfl: f64,
    rho: f64,
    t_end: f64,
}

#[derive(Debug, Serialize)]
struct WaveFdtdResp {
    n: usize,
    length: f64,
    frequency: f64,
    period: f64,
    c: f64,
    mode: f64,
    cfl: f64,
    rho: f64,
    t_end: f64,
    dt: f64,
    frame_times: Vec<f64>,
    frames: Vec<f32>,
    probe_t: Vec<f64>,
    probe_u: Vec<f64>,
    energy_t: Vec<f64>,
    energy_density: Vec<f64>,
    traveling_theory_density: f64,
    expected_density: f64,
    density_ratio: f64,
    energy_rel_drift: f64,
    max_abs_u: f64,
}

#[tauri::command]
fn run_wave_fdtd(req: WaveFdtdReq) -> Result<WaveFdtdResp, String> {
    let r = phys_core::wave_fdtd::simulate_wave_fdtd(phys_core::wave_fdtd::WaveFdtdParams {
        amplitude: req.amplitude,
        c: req.c,
        mode: req.mode,
        traveling: req.traveling,
        cfl: req.cfl,
        rho: req.rho,
        t_end: req.t_end,
    })
    .map_err(|e| e.to_string())?;
    Ok(WaveFdtdResp {
        n: r.n,
        length: r.length,
        frequency: r.frequency,
        period: r.period,
        c: r.c,
        mode: r.mode,
        cfl: r.cfl,
        rho: r.rho,
        t_end: r.t_end,
        dt: r.dt,
        frame_times: r.frame_times,
        frames: r.frames,
        probe_t: r.probe_t,
        probe_u: r.probe_u,
        energy_t: r.energy_t,
        energy_density: r.energy_density,
        traveling_theory_density: r.traveling_theory_density,
        expected_density: r.expected_density,
        density_ratio: r.density_ratio,
        energy_rel_drift: r.energy_rel_drift,
        max_abs_u: r.max_abs_u,
    })
}

#[derive(Debug, Deserialize)]
struct BeatsReq {
    f1: f64,
    beat_hz: f64,
    harmonics: f64,
    rolloff: f64,
    even_gain: f64,
    duration: f64,
}

#[derive(Debug, Serialize)]
struct BeatsResp {
    t: Vec<f64>,
    wave: Vec<f64>,
    envelope: Vec<f64>,
    spec_freq: Vec<f64>,
    spec_mag: Vec<f64>,
    beat_hz: f64,
    beat_period: f64,
    peak1_hz: f64,
    peak2_hz: f64,
    beat_measured_hz: f64,
    beat_error_hz: f64,
    rms: f64,
    peak_amplitude: f64,
    spectral_centroid_hz: f64,
    parseval_rel_error: f64,
    harmonics: usize,
    rolloff: f64,
    even_gain: f64,
    duration: f64,
    sample_rate: f64,
    nfft: usize,
    resolved: bool,
}

#[tauri::command]
fn run_beats(req: BeatsReq) -> Result<BeatsResp, String> {
    let r = phys_core::beats::simulate_beats(phys_core::beats::BeatsParams {
        f1: req.f1,
        beat_hz: req.beat_hz,
        harmonics: req.harmonics,
        rolloff: req.rolloff,
        even_gain: req.even_gain,
        duration: req.duration,
    })
    .map_err(|e| e.to_string())?;
    Ok(BeatsResp {
        t: r.t,
        wave: r.wave,
        envelope: r.envelope,
        spec_freq: r.spec_freq,
        spec_mag: r.spec_mag,
        beat_hz: r.beat_hz,
        beat_period: r.beat_period,
        peak1_hz: r.peak1_hz,
        peak2_hz: r.peak2_hz,
        beat_measured_hz: r.beat_measured_hz,
        beat_error_hz: r.beat_error_hz,
        rms: r.rms,
        peak_amplitude: r.peak_amplitude,
        spectral_centroid_hz: r.spectral_centroid_hz,
        parseval_rel_error: r.parseval_rel_error,
        harmonics: r.harmonics,
        rolloff: r.rolloff,
        even_gain: r.even_gain,
        duration: r.duration,
        sample_rate: r.sample_rate,
        nfft: r.nfft,
        resolved: r.resolved,
    })
}

#[derive(Debug, Deserialize)]
struct CoupledReq {
    m: f64,
    l: f64,
    k: f64,
    theta1_deg: f64,
    theta2_deg: f64,
    damping: f64,
    t_end: f64,
}

#[derive(Debug, Serialize)]
struct CoupledResp {
    t: Vec<f64>,
    theta1: Vec<f64>,
    theta2: Vec<f64>,
    omega1: Vec<f64>,
    omega2: Vec<f64>,
    e1: Vec<f64>,
    e2: Vec<f64>,
    e_spring: Vec<f64>,
    e_total: Vec<f64>,
    e_diss: Vec<f64>,
    omega_sym: f64,
    omega_anti: f64,
    beat_period: f64,
    e0: f64,
    energy_rel_max: f64,
    max_e2_fraction: f64,
    theta1_0: f64,
    theta2_0: f64,
    m: f64,
    l: f64,
    k: f64,
    damping: f64,
    t_end: f64,
    dt: f64,
}

#[tauri::command]
fn run_coupled_pendulums(req: CoupledReq) -> Result<CoupledResp, String> {
    let r = phys_core::coupled_pendulum::simulate_coupled(phys_core::coupled_pendulum::CoupledParams {
        m: req.m,
        l: req.l,
        k: req.k,
        theta1_deg: req.theta1_deg,
        theta2_deg: req.theta2_deg,
        damping: req.damping,
        t_end: req.t_end,
    })
    .map_err(|e| e.to_string())?;
    Ok(CoupledResp {
        t: r.t,
        theta1: r.theta1,
        theta2: r.theta2,
        omega1: r.omega1,
        omega2: r.omega2,
        e1: r.e1,
        e2: r.e2,
        e_spring: r.e_spring,
        e_total: r.e_total,
        e_diss: r.e_diss,
        omega_sym: r.omega_sym,
        omega_anti: r.omega_anti,
        beat_period: r.beat_period,
        e0: r.e0,
        energy_rel_max: r.energy_rel_max,
        max_e2_fraction: r.max_e2_fraction,
        theta1_0: r.theta1_0,
        theta2_0: r.theta2_0,
        m: r.m,
        l: r.l,
        k: r.k,
        damping: r.damping,
        t_end: r.t_end,
        dt: r.dt,
    })
}

#[derive(Debug, Deserialize)]
struct GuitarReq {
    tension: f64,
    mu: f64,
    length: f64,
    pluck: f64,
    courant: f64,
    n_cells: f64,
}

#[derive(Debug, Serialize)]
struct GuitarResp {
    frame_times: Vec<f64>,
    frames: Vec<f32>,
    initial_profile: Vec<f64>,
    probe_t: Vec<f64>,
    probe_u: Vec<f64>,
    energy_t: Vec<f64>,
    energy: Vec<f64>,
    f_target: f64,
    f_fund_num: f64,
    f_est: f64,
    pitch_theory_cents: f64,
    pitch_error_cents: f64,
    energy_rel_max: f64,
    courant: f64,
    c: f64,
    dt: f64,
    t_end: f64,
    n_cells: usize,
    disp_n: Vec<f64>,
    disp_cents: Vec<f64>,
    spectrum_freq: Vec<f64>,
    spectrum_mag: Vec<f64>,
}

#[tauri::command]
fn run_guitar_string(req: GuitarReq) -> Result<GuitarResp, String> {
    let r = phys_core::guitar_string::simulate_guitar(phys_core::guitar_string::GuitarParams {
        tension: req.tension,
        mu: req.mu,
        length: req.length,
        pluck: req.pluck,
        courant: req.courant,
        n_cells: req.n_cells,
    })
    .map_err(|e| e.to_string())?;
    Ok(GuitarResp {
        frame_times: r.frame_times,
        frames: r.frames,
        initial_profile: r.initial_profile,
        probe_t: r.probe_t,
        probe_u: r.probe_u,
        energy_t: r.energy_t,
        energy: r.energy,
        f_target: r.f_target,
        f_fund_num: r.f_fund_num,
        f_est: r.f_est,
        pitch_theory_cents: r.pitch_theory_cents,
        pitch_error_cents: r.pitch_error_cents,
        energy_rel_max: r.energy_rel_max,
        courant: r.courant,
        c: r.c,
        dt: r.dt,
        t_end: r.t_end,
        n_cells: r.n_cells,
        disp_n: r.disp_n,
        disp_cents: r.disp_cents,
        spectrum_freq: r.spectrum_freq,
        spectrum_mag: r.spectrum_mag,
    })
}

#[derive(Debug, Deserialize)]
struct LargePendulumReq {
    length: f64,
    theta0_deg: f64,
    t_end: f64,
}

#[derive(Debug, Serialize)]
struct LargePendulumResp {
    t: Vec<f64>,
    theta: Vec<f64>,
    omega: Vec<f64>,
    energy_norm: Vec<f64>,
    theta0: f64,
    length: f64,
    g: f64,
    period_small: f64,
    period_elliptic: f64,
    period_series: f64,
    period_num: f64,
    ratio_num: f64,
    ratio_elliptic: f64,
    energy0: f64,
    energy_rel_max: f64,
    theta_max: f64,
    dt: f64,
    t_end: f64,
}

#[tauri::command]
fn run_large_pendulum(req: LargePendulumReq) -> Result<LargePendulumResp, String> {
    let r = phys_core::large_pendulum::simulate_large_pendulum(phys_core::large_pendulum::LargePendulumParams {
        length: req.length,
        theta0_deg: req.theta0_deg,
        t_end: req.t_end,
    })
    .map_err(|e| e.to_string())?;
    Ok(LargePendulumResp {
        t: r.t,
        theta: r.theta,
        omega: r.omega,
        energy_norm: r.energy_norm,
        theta0: r.theta0,
        length: r.length,
        g: r.g,
        period_small: r.period_small,
        period_elliptic: r.period_elliptic,
        period_series: r.period_series,
        period_num: r.period_num,
        ratio_num: r.ratio_num,
        ratio_elliptic: r.ratio_elliptic,
        energy0: r.energy0,
        energy_rel_max: r.energy_rel_max,
        theta_max: r.theta_max,
        dt: r.dt,
        t_end: r.t_end,
    })
}

#[derive(Debug, Deserialize)]
struct ThermalReq {
    t_hot_k: f64, h_hot: f64, k_ins: f64, ins_mm: f64, h_cold: f64, t_end: f64,
}

#[derive(Debug, Serialize)]
struct ThermalResp {
    frame_times: Vec<f64>, frames: Vec<f32>, x_mm: Vec<f64>, layer_bounds_mm: Vec<f64>,
    front_temp_k: Vec<f64>, back_temp_k: Vec<f64>, heat_flux_hot: Vec<f64>,
    steady_resistance_m2k_w: f64, steady_heat_flux_w_m2: f64, back_rise_time_s: Option<f64>,
    max_back_k: f64, dt: f64, n_cells: usize, t_end: f64,
}

#[tauri::command]
fn run_thermal_protection(req: ThermalReq) -> Result<ThermalResp, String> {
    let r = phys_core::thermal_protection::simulate_thermal(phys_core::thermal_protection::ThermalParams {
        t_hot_k: req.t_hot_k, h_hot: req.h_hot, k_ins: req.k_ins, ins_mm: req.ins_mm, h_cold: req.h_cold, t_end: req.t_end,
    }).map_err(|e| e.to_string())?;
    Ok(ThermalResp {
        frame_times: r.frame_times, frames: r.frames, x_mm: r.x_mm, layer_bounds_mm: r.layer_bounds_mm,
        front_temp_k: r.front_temp_k, back_temp_k: r.back_temp_k, heat_flux_hot: r.heat_flux_hot,
        steady_resistance_m2k_w: r.steady_resistance_m2k_w, steady_heat_flux_w_m2: r.steady_heat_flux_w_m2,
        back_rise_time_s: r.back_rise_time_s, max_back_k: r.max_back_k, dt: r.dt, n_cells: r.n_cells, t_end: r.t_end,
    })
}

#[derive(Debug, Deserialize)]
struct GasDiffusionReq { temp_k: f64, pressure_kpa: f64, diameter_nm: f64, particles: f64, steps: f64 }

#[derive(Debug, Serialize)]
struct GasDiffusionResp {
    d_theory: f64, d_fit: f64, rel_error: f64, r2: f64, lambda_m: f64, vbar_m_s: f64, tau_s: f64, t_end_s: f64,
    msd_times_s: Vec<f64>, msd_m2: Vec<f64>, theory_msd_m2: Vec<f64>, hist_centers_um: Vec<f64>,
    hist_pdf_per_um: Vec<f64>, gauss_pdf_per_um: Vec<f64>, traj_x_um: Vec<f32>, traj_y_um: Vec<f32>,
    traj_particles: usize, traj_points: usize, particles: usize, steps: usize,
}

#[tauri::command]
fn run_gas_diffusion(req: GasDiffusionReq) -> Result<GasDiffusionResp, String> {
    let r = phys_core::gas_diffusion::simulate_gas_diffusion(phys_core::gas_diffusion::GasDiffusionParams {
        temp_k: req.temp_k, pressure_kpa: req.pressure_kpa, diameter_nm: req.diameter_nm, particles: req.particles, steps: req.steps,
    }).map_err(|e| e.to_string())?;
    Ok(GasDiffusionResp {
        d_theory: r.d_theory, d_fit: r.d_fit, rel_error: r.rel_error, r2: r.r2, lambda_m: r.lambda_m, vbar_m_s: r.vbar_m_s,
        tau_s: r.tau_s, t_end_s: r.t_end_s, msd_times_s: r.msd_times_s, msd_m2: r.msd_m2, theory_msd_m2: r.theory_msd_m2,
        hist_centers_um: r.hist_centers_um, hist_pdf_per_um: r.hist_pdf_per_um, gauss_pdf_per_um: r.gauss_pdf_per_um,
        traj_x_um: r.traj_x_um, traj_y_um: r.traj_y_um, traj_particles: r.traj_particles, traj_points: r.traj_points,
        particles: r.particles, steps: r.steps,
    })
}

#[derive(Debug, Deserialize)]
struct HardSphereReq { temperature_k: f64, packing_fraction: f64, particles: f64, collisions: f64 }

#[derive(Debug, Serialize)]
struct HardSphereResp {
    temperature_k: f64, packing_fraction: f64, particles: usize, collisions: usize, box_length_m: f64,
    disk_diameter_m: f64, mass_kg: f64, temp_measured_k: f64, temp_rel_error: f64, pressure_measured_pa: f64,
    pressure_ideal_pa: f64, pressure_ratio: f64, elapsed_s: f64, frame_times: Vec<f64>, frames: Vec<f32>,
    frame_temperature_k: Vec<f64>, speed_bins_m_s: Vec<f64>, speed_hist_pdf: Vec<f64>, speed_theory_pdf: Vec<f64>,
    mean_speed_mc_m_s: f64, mean_speed_theory_m_s: f64,
}

#[tauri::command]
fn run_hard_sphere(req: HardSphereReq) -> Result<HardSphereResp, String> {
    let r = phys_core::hard_sphere::simulate_hard_sphere(phys_core::hard_sphere::HardSphereParams {
        temperature_k: req.temperature_k, packing_fraction: req.packing_fraction, particles: req.particles, collisions: req.collisions,
    }).map_err(|e| e.to_string())?;
    Ok(HardSphereResp {
        temperature_k: r.temperature_k, packing_fraction: r.packing_fraction, particles: r.particles, collisions: r.collisions,
        box_length_m: r.box_length_m, disk_diameter_m: r.disk_diameter_m, mass_kg: r.mass_kg, temp_measured_k: r.temp_measured_k,
        temp_rel_error: r.temp_rel_error, pressure_measured_pa: r.pressure_measured_pa, pressure_ideal_pa: r.pressure_ideal_pa,
        pressure_ratio: r.pressure_ratio, elapsed_s: r.elapsed_s, frame_times: r.frame_times, frames: r.frames,
        frame_temperature_k: r.frame_temperature_k, speed_bins_m_s: r.speed_bins_m_s, speed_hist_pdf: r.speed_hist_pdf,
        speed_theory_pdf: r.speed_theory_pdf, mean_speed_mc_m_s: r.mean_speed_mc_m_s, mean_speed_theory_m_s: r.mean_speed_theory_m_s,
    })
}

#[derive(Debug, Deserialize)]
struct OttoReq { p1_kpa: f64, t1_k: f64, t3_k: f64, compression_ratio: f64, gamma: f64, samples: f64 }

#[derive(Debug, Serialize)]
struct OttoResp {
    state_v: Vec<f64>, state_p: Vec<f64>, state_t: Vec<f64>, pv_v: Vec<f64>, pv_p: Vec<f64>,
    ts_s: Vec<f64>, ts_t: Vec<f64>, stroke_len: usize, samples: usize,
    work_compression: f64, work_expansion: f64, net_work_numeric: f64, net_work_analytic: f64,
    work_rel_error: f64, q_in: f64, q_out: f64, efficiency_numeric: f64, efficiency_analytic: f64,
    entropy_cycle_sum: f64, cv_molar: f64, p1_kpa: f64, t1_k: f64, t3_k: f64, compression_ratio: f64, gamma: f64,
}

#[tauri::command]
fn run_otto_cycle(req: OttoReq) -> Result<OttoResp, String> {
    let r = phys_core::otto_cycle::simulate_otto(phys_core::otto_cycle::OttoParams {
        p1_kpa: req.p1_kpa, t1_k: req.t1_k, t3_k: req.t3_k, compression_ratio: req.compression_ratio, gamma: req.gamma, samples: req.samples,
    }).map_err(|e| e.to_string())?;
    Ok(OttoResp {
        state_v: r.state_v, state_p: r.state_p, state_t: r.state_t, pv_v: r.pv_v, pv_p: r.pv_p, ts_s: r.ts_s, ts_t: r.ts_t,
        stroke_len: r.stroke_len, samples: r.samples, work_compression: r.work_compression, work_expansion: r.work_expansion,
        net_work_numeric: r.net_work_numeric, net_work_analytic: r.net_work_analytic, work_rel_error: r.work_rel_error,
        q_in: r.q_in, q_out: r.q_out, efficiency_numeric: r.efficiency_numeric, efficiency_analytic: r.efficiency_analytic,
        entropy_cycle_sum: r.entropy_cycle_sum, cv_molar: r.cv_molar, p1_kpa: r.p1_kpa, t1_k: r.t1_k, t3_k: r.t3_k,
        compression_ratio: r.compression_ratio, gamma: r.gamma,
    })
}

#[derive(Debug, Deserialize)]
struct DsmcReq { kn: f64, mach: f64, particles: f64, temp_inf_k: f64, steps: f64 }

#[derive(Debug, Serialize)]
struct DsmcResp {
    kn: f64, mach: f64, particles: usize, steps: usize, temp_inf_k: f64, dt_s: f64, lambda_m: f64,
    vbar_m_s: f64, sound_speed_m_s: f64, inflow_speed_m_s: f64, collision_rate_s: f64,
    realized_collision_rate_s: f64, collisions: usize,
    domain_lx_m: f64, domain_ly_m: f64, obstacle_center_x_m: f64, obstacle_radius_m: f64,
    frame_times_s: Vec<f64>, frames_pos: Vec<f32>, frames_speed: Vec<f32>, frame_temp_k: Vec<f64>, sample_times_s: Vec<f64>,
    sample_temp_k: Vec<f64>, speed_bins_m_s: Vec<f64>, speed_hist_pdf: Vec<f64>, temp_measured_k: f64,
    temp_rel_error: f64, mean_vx_m_s: f64, mean_vy_m_s: f64,
}

#[tauri::command]
fn run_dsmc(req: DsmcReq) -> Result<DsmcResp, String> {
    let r = phys_core::dsmc::simulate_dsmc(phys_core::dsmc::DsmcParams {
        kn: req.kn, mach: req.mach, particles: req.particles, temp_inf_k: req.temp_inf_k, steps: req.steps,
    }).map_err(|e| e.to_string())?;
    Ok(DsmcResp {
        kn: r.kn, mach: r.mach, particles: r.particles, steps: r.steps, temp_inf_k: r.temp_inf_k, dt_s: r.dt_s,
        lambda_m: r.lambda_m, vbar_m_s: r.vbar_m_s, sound_speed_m_s: r.sound_speed_m_s, inflow_speed_m_s: r.inflow_speed_m_s,
        collision_rate_s: r.collision_rate_s, realized_collision_rate_s: r.realized_collision_rate_s, collisions: r.collisions,
        domain_lx_m: r.domain_lx_m, domain_ly_m: r.domain_ly_m,
        obstacle_center_x_m: r.obstacle_center_x_m, obstacle_radius_m: r.obstacle_radius_m, frame_times_s: r.frame_times_s,
        frames_pos: r.frames_pos, frames_speed: r.frames_speed, frame_temp_k: r.frame_temp_k, sample_times_s: r.sample_times_s,
        sample_temp_k: r.sample_temp_k, speed_bins_m_s: r.speed_bins_m_s, speed_hist_pdf: r.speed_hist_pdf,
        temp_measured_k: r.temp_measured_k, temp_rel_error: r.temp_rel_error, mean_vx_m_s: r.mean_vx_m_s, mean_vy_m_s: r.mean_vy_m_s,
    })
}

#[derive(Debug, Deserialize)]
struct CarnotReq { t_hot_k: f64, t_cold_k: f64, volume_ratio: f64, gamma: f64, loss_fraction: f64, samples: f64 }

#[derive(Debug, Serialize)]
struct CarnotResp {
    pv_v: Vec<f64>, pv_p: Vec<f64>, ts_s: Vec<f64>, ts_t: Vec<f64>, state_v: Vec<f64>, state_p: Vec<f64>,
    state_t: Vec<f64>, stroke_len: usize, samples: usize, t_hot_k: f64, t_cold_k: f64, volume_ratio: f64,
    gamma: f64, loss_fraction: f64, q_hot_j: f64, q_cold_j: f64, work_j: f64,
    work_input_refrigerator_j: f64, q_cold_refrigerator_j: f64, q_hot_refrigerator_j: f64,
    entropy_generation_refrigerator_j_k: f64, work_reversible_j: f64,
    work_numeric_reversible_j: f64, work_rel_error: f64, efficiency: f64, efficiency_carnot: f64,
    cop_cooling_rev: f64, cop_heating_rev: f64, cop_cooling: f64, cop_heating: f64, entropy_generation_j_k: f64,
}

#[tauri::command]
fn run_carnot_cycle(req: CarnotReq) -> Result<CarnotResp, String> {
    let r = phys_core::carnot_cycle::simulate_carnot(phys_core::carnot_cycle::CarnotParams {
        t_hot_k: req.t_hot_k, t_cold_k: req.t_cold_k, volume_ratio: req.volume_ratio, gamma: req.gamma,
        loss_fraction: req.loss_fraction, samples: req.samples,
    }).map_err(|e| e.to_string())?;
    Ok(CarnotResp {
        pv_v: r.pv_v, pv_p: r.pv_p, ts_s: r.ts_s, ts_t: r.ts_t, state_v: r.state_v, state_p: r.state_p, state_t: r.state_t,
        stroke_len: r.stroke_len, samples: r.samples, t_hot_k: r.t_hot_k, t_cold_k: r.t_cold_k, volume_ratio: r.volume_ratio,
        gamma: r.gamma, loss_fraction: r.loss_fraction, q_hot_j: r.q_hot_j, q_cold_j: r.q_cold_j, work_j: r.work_j,
        work_input_refrigerator_j: r.work_input_refrigerator_j, q_cold_refrigerator_j: r.q_cold_refrigerator_j,
        q_hot_refrigerator_j: r.q_hot_refrigerator_j, entropy_generation_refrigerator_j_k: r.entropy_generation_refrigerator_j_k,
        work_reversible_j: r.work_reversible_j, work_numeric_reversible_j: r.work_numeric_reversible_j,
        work_rel_error: r.work_rel_error, efficiency: r.efficiency, efficiency_carnot: r.efficiency_carnot,
        cop_cooling_rev: r.cop_cooling_rev, cop_heating_rev: r.cop_heating_rev, cop_cooling: r.cop_cooling,
        cop_heating: r.cop_heating, entropy_generation_j_k: r.entropy_generation_j_k,
    })
}

#[derive(Debug, Deserialize)]
struct EquipartitionReq { temp_k: f64, dof: f64, molecules: f64, moles: f64 }

#[derive(Debug, Serialize)]
struct EquipartitionResp {
    temp_k: f64, dof: usize, molecules: usize, moles: f64, mean_energy_kt_theory: f64, mean_energy_kt_mc: f64,
    mean_rel_error: f64, variance_kt_theory: f64, variance_kt_mc: f64, energy_bins_kt: Vec<f64>, pdf_mc: Vec<f64>,
    pdf_theory: Vec<f64>, running_n: Vec<f64>, running_mean_kt: Vec<f64>, cv_molar: f64, cp_molar: f64,
    gamma: f64, cv_mc_molar: f64, u_molar_j: f64, u_total_j: f64,
}

#[tauri::command]
fn run_equipartition(req: EquipartitionReq) -> Result<EquipartitionResp, String> {
    let r = phys_core::equipartition::simulate_equipartition(phys_core::equipartition::EquipartitionParams {
        temp_k: req.temp_k, dof: req.dof, molecules: req.molecules, moles: req.moles,
    }).map_err(|e| e.to_string())?;
    Ok(EquipartitionResp {
        temp_k: r.temp_k, dof: r.dof, molecules: r.molecules, moles: r.moles, mean_energy_kt_theory: r.mean_energy_kt_theory,
        mean_energy_kt_mc: r.mean_energy_kt_mc, mean_rel_error: r.mean_rel_error, variance_kt_theory: r.variance_kt_theory,
        variance_kt_mc: r.variance_kt_mc, energy_bins_kt: r.energy_bins_kt, pdf_mc: r.pdf_mc, pdf_theory: r.pdf_theory,
        running_n: r.running_n, running_mean_kt: r.running_mean_kt, cv_molar: r.cv_molar, cp_molar: r.cp_molar,
        gamma: r.gamma, cv_mc_molar: r.cv_mc_molar, u_molar_j: r.u_molar_j, u_total_j: r.u_total_j,
    })
}

#[derive(Debug, Deserialize)]
struct MeanFreePathReq { diameter_nm: f64, pressure_kpa: f64, temp_k: f64, molar_mass_g: f64, samples: f64 }

#[derive(Debug, Serialize)]
struct MeanFreePathResp {
    diameter_nm: f64, pressure_kpa: f64, temp_k: f64, molar_mass_g: f64, samples: usize,
    number_density_m3: f64, sigma_m2: f64, vbar_m_s: f64, gbar_m_s: f64, collision_frequency_s: f64,
    mean_free_path_m: f64, mean_free_time_s: f64, gbar_mc_m_s: f64, g_rel_error: f64, lambda_mc_m: f64,
    lambda_rel_error: f64, bins_m_s: Vec<f64>, rel_pdf_mc: Vec<f64>, rel_pdf_theory: Vec<f64>,
    scan_p_kpa: Vec<f64>, scan_lambda_m: Vec<f64>,
}

#[tauri::command]
fn run_mean_free_path(req: MeanFreePathReq) -> Result<MeanFreePathResp, String> {
    let r = phys_core::mean_free_path::simulate_mean_free_path(phys_core::mean_free_path::MeanFreePathParams {
        diameter_nm: req.diameter_nm, pressure_kpa: req.pressure_kpa, temp_k: req.temp_k, molar_mass_g: req.molar_mass_g, samples: req.samples,
    }).map_err(|e| e.to_string())?;
    Ok(MeanFreePathResp {
        diameter_nm: r.diameter_nm, pressure_kpa: r.pressure_kpa, temp_k: r.temp_k, molar_mass_g: r.molar_mass_g,
        samples: r.samples, number_density_m3: r.number_density_m3, sigma_m2: r.sigma_m2, vbar_m_s: r.vbar_m_s,
        gbar_m_s: r.gbar_m_s, collision_frequency_s: r.collision_frequency_s, mean_free_path_m: r.mean_free_path_m,
        mean_free_time_s: r.mean_free_time_s, gbar_mc_m_s: r.gbar_mc_m_s, g_rel_error: r.g_rel_error,
        lambda_mc_m: r.lambda_mc_m, lambda_rel_error: r.lambda_rel_error, bins_m_s: r.bins_m_s, rel_pdf_mc: r.rel_pdf_mc,
        rel_pdf_theory: r.rel_pdf_theory, scan_p_kpa: r.scan_p_kpa, scan_lambda_m: r.scan_lambda_m,
    })
}

#[derive(Debug, Deserialize)]
struct CapacitorReq { voltage_v: f64, plate_separation_mm: f64, plate_width_mm: f64, r_inner_mm: f64, r_outer_mm: f64, coax_length_mm: f64 }
#[derive(Debug, Serialize)]
struct CapacitorResp {
    voltage_v: f64, plate_separation_mm: f64, plate_width_mm: f64, r_inner_mm: f64, r_outer_mm: f64, coax_length_mm: f64,
    plate_nx: usize, plate_ny: usize, plate_x_mm: Vec<f64>, plate_y_mm: Vec<f64>, plate_potential_v: Vec<f32>,
    plate_cap_pf_per_m: f64, plate_cap_analytic_pf_per_m: f64, plate_rel_error: f64, plate_energy_j_per_m: f64,
    plate_sor_iterations: usize, plate_residual_v: f64,
    coax_nr: usize, coax_nz: usize, coax_r_mm: Vec<f64>, coax_z_mm: Vec<f64>, coax_potential_v: Vec<f32>,
    coax_cap_pf_per_m: f64, coax_cap_analytic_pf_per_m: f64, coax_rel_error: f64, coax_energy_j_per_m: f64,
    coax_sor_iterations: usize, coax_residual_v: f64, coax_mid_r_mm: Vec<f64>, coax_mid_e_r_v_m: Vec<f64>, coax_mid_e_analytic_v_m: Vec<f64>,
}
#[tauri::command]
fn run_capacitor_field(req: CapacitorReq) -> Result<CapacitorResp, String> {
    let r = phys_core::capacitor_field::simulate_capacitor(phys_core::capacitor_field::CapacitorParams {
        voltage_v: req.voltage_v, plate_separation_mm: req.plate_separation_mm, plate_width_mm: req.plate_width_mm,
        r_inner_mm: req.r_inner_mm, r_outer_mm: req.r_outer_mm, coax_length_mm: req.coax_length_mm,
    }).map_err(|e| e.to_string())?;
    Ok(CapacitorResp {
        voltage_v: r.voltage_v, plate_separation_mm: r.plate_separation_mm, plate_width_mm: r.plate_width_mm,
        r_inner_mm: r.r_inner_mm, r_outer_mm: r.r_outer_mm, coax_length_mm: r.coax_length_mm,
        plate_nx: r.plate_nx, plate_ny: r.plate_ny, plate_x_mm: r.plate_x_mm, plate_y_mm: r.plate_y_mm, plate_potential_v: r.plate_potential_v,
        plate_cap_pf_per_m: r.plate_cap_pf_per_m, plate_cap_analytic_pf_per_m: r.plate_cap_analytic_pf_per_m,
        plate_rel_error: r.plate_rel_error, plate_energy_j_per_m: r.plate_energy_j_per_m,
        plate_sor_iterations: r.plate_sor_iterations, plate_residual_v: r.plate_residual_v,
        coax_nr: r.coax_nr, coax_nz: r.coax_nz, coax_r_mm: r.coax_r_mm, coax_z_mm: r.coax_z_mm, coax_potential_v: r.coax_potential_v,
        coax_cap_pf_per_m: r.coax_cap_pf_per_m, coax_cap_analytic_pf_per_m: r.coax_cap_analytic_pf_per_m,
        coax_rel_error: r.coax_rel_error, coax_energy_j_per_m: r.coax_energy_j_per_m,
        coax_sor_iterations: r.coax_sor_iterations, coax_residual_v: r.coax_residual_v,
        coax_mid_r_mm: r.coax_mid_r_mm, coax_mid_e_r_v_m: r.coax_mid_e_r_v_m, coax_mid_e_analytic_v_m: r.coax_mid_e_analytic_v_m,
    })
}

#[derive(Debug, Deserialize)]
struct DipoleReq { charge_nc: f64, separation_mm: f64, n_lines: f64, line_steps: f64, gauss_samples: f64 }
#[derive(Debug, Serialize)]
struct DipoleResp {
    charge_nc: f64, separation_mm: f64, n_lines: usize, line_steps: usize, gauss_samples: usize,
    line_x_mm: Vec<f32>, line_y_mm: Vec<f32>, line_offsets: Vec<u32>, scan_radii_mm: Vec<f64>,
    flux_plus_centered_vm: Vec<f64>, flux_origin_centered_vm: Vec<f64>, expected_plus_centered_vm: Vec<f64>,
    expected_origin_centered_vm: Vec<f64>, single_plus_flux_vm: f64, single_origin_flux_vm: f64, expected_single_plus_vm: f64,
}
#[tauri::command]
fn run_dipole_field(req: DipoleReq) -> Result<DipoleResp, String> {
    let r = phys_core::dipole_field::simulate_dipole_field(phys_core::dipole_field::DipoleParams {
        charge_nc: req.charge_nc, separation_mm: req.separation_mm, n_lines: req.n_lines, line_steps: req.line_steps, gauss_samples: req.gauss_samples,
    }).map_err(|e| e.to_string())?;
    Ok(DipoleResp {
        charge_nc: r.charge_nc, separation_mm: r.separation_mm, n_lines: r.n_lines, line_steps: r.line_steps, gauss_samples: r.gauss_samples,
        line_x_mm: r.line_x_mm, line_y_mm: r.line_y_mm, line_offsets: r.line_offsets, scan_radii_mm: r.scan_radii_mm,
        flux_plus_centered_vm: r.flux_plus_centered_vm, flux_origin_centered_vm: r.flux_origin_centered_vm,
        expected_plus_centered_vm: r.expected_plus_centered_vm, expected_origin_centered_vm: r.expected_origin_centered_vm,
        single_plus_flux_vm: r.single_plus_flux_vm, single_origin_flux_vm: r.single_origin_flux_vm, expected_single_plus_vm: r.expected_single_plus_vm,
    })
}

#[derive(Debug, Deserialize)]
struct DropletReq { voltage_v: f64, gap_mm: f64, plate_length_mm: f64, drift_mm: f64, speed_m_s: f64, radius_um: f64, charge_fc: f64 }
#[derive(Debug, Serialize)]
struct DropletResp {
    voltage_v: f64, gap_mm: f64, plate_length_mm: f64, drift_mm: f64, speed_m_s: f64, radius_um: f64, charge_fc: f64,
    mass_kg: f64, field_v_m: f64, electric_force_n: f64, gravity_n: f64, accel_m_s2: f64, neutralizing_voltage_v: f64,
    time_s: Vec<f64>, x_mm: Vec<f64>, y_mm: Vec<f64>, hits_plate: bool, hit_side: i8, hit_x_mm: Option<f64>,
    exit_time_s: f64, exit_y_mm: f64, exit_vy_m_s: f64, screen_y_mm: Option<f64>, total_time_s: f64,
}
#[tauri::command]
fn run_charged_droplet(req: DropletReq) -> Result<DropletResp, String> {
    let r = phys_core::charged_droplet::simulate_charged_droplet(phys_core::charged_droplet::DropletParams {
        voltage_v: req.voltage_v, gap_mm: req.gap_mm, plate_length_mm: req.plate_length_mm, drift_mm: req.drift_mm,
        speed_m_s: req.speed_m_s, radius_um: req.radius_um, charge_fc: req.charge_fc,
    }).map_err(|e| e.to_string())?;
    Ok(DropletResp {
        voltage_v: r.voltage_v, gap_mm: r.gap_mm, plate_length_mm: r.plate_length_mm, drift_mm: r.drift_mm, speed_m_s: r.speed_m_s,
        radius_um: r.radius_um, charge_fc: r.charge_fc, mass_kg: r.mass_kg, field_v_m: r.field_v_m, electric_force_n: r.electric_force_n,
        gravity_n: r.gravity_n, accel_m_s2: r.accel_m_s2, neutralizing_voltage_v: r.neutralizing_voltage_v,
        time_s: r.time_s, x_mm: r.x_mm, y_mm: r.y_mm, hits_plate: r.hits_plate, hit_side: r.hit_side, hit_x_mm: r.hit_x_mm,
        exit_time_s: r.exit_time_s, exit_y_mm: r.exit_y_mm, exit_vy_m_s: r.exit_vy_m_s, screen_y_mm: r.screen_y_mm, total_time_s: r.total_time_s,
    })
}

#[derive(Debug, Deserialize)]
struct ImageReq { charge_nc: f64, height_mm: f64, domain_mm: f64, n_lines: f64, line_steps: f64, surface_points: f64 }
#[derive(Debug, Serialize)]
struct ImageResp {
    charge_nc: f64, height_mm: f64, domain_mm: f64, n_lines: usize, line_steps: usize, surface_points: usize,
    line_x_mm: Vec<f32>, line_y_mm: Vec<f32>, line_offsets: Vec<u32>, surface_x_mm: Vec<f64>, surface_sigma_nc_m2: Vec<f64>,
    axis_y_mm: Vec<f64>, axis_potential_v: Vec<f64>, image_force_n: f64, induced_charge_disk_nc: f64,
    expected_total_image_charge_nc: f64, boundary_plane_max_abs_v: f64,
}
#[tauri::command]
fn run_image_charge(req: ImageReq) -> Result<ImageResp, String> {
    let r = phys_core::image_charge::simulate_image_charge(phys_core::image_charge::ImageParams {
        charge_nc: req.charge_nc, height_mm: req.height_mm, domain_mm: req.domain_mm, n_lines: req.n_lines,
        line_steps: req.line_steps, surface_points: req.surface_points,
    }).map_err(|e| e.to_string())?;
    Ok(ImageResp {
        charge_nc: r.charge_nc, height_mm: r.height_mm, domain_mm: r.domain_mm, n_lines: r.n_lines, line_steps: r.line_steps,
        surface_points: r.surface_points, line_x_mm: r.line_x_mm, line_y_mm: r.line_y_mm, line_offsets: r.line_offsets,
        surface_x_mm: r.surface_x_mm, surface_sigma_nc_m2: r.surface_sigma_nc_m2, axis_y_mm: r.axis_y_mm, axis_potential_v: r.axis_potential_v,
        image_force_n: r.image_force_n, induced_charge_disk_nc: r.induced_charge_disk_nc,
        expected_total_image_charge_nc: r.expected_total_image_charge_nc, boundary_plane_max_abs_v: r.boundary_plane_max_abs_v,
    })
}

#[derive(Debug, Deserialize)]
struct MixedReq { voltage_v: f64, eps_lower: f64, eps_upper: f64, interface_fraction: f64, walkers: f64, max_steps: f64, seed: f64 }
#[derive(Debug, Serialize)]
struct MixedResp {
    voltage_v: f64, eps_lower: f64, eps_upper: f64, interface_fraction: f64, interface_y_mm: f64, walkers: usize, max_steps: usize,
    probe_y_mm: Vec<f64>, probe_phi_mc_v: Vec<f64>, probe_phi_analytic_v: Vec<f64>, probe_phi_fd_v: Vec<f64>,
    probe_std_error_v: Vec<f64>, interface_phi_mc_v: f64, interface_phi_analytic_v: f64, interface_phi_fd_v: f64,
    rmse_mc_v: f64, max_abs_error_mc_v: f64, truncated_walkers: usize, grid_nx: usize, grid_ny: usize,
    grid_x_mm: Vec<f64>, grid_y_mm: Vec<f64>, phi_grid_v: Vec<f32>, fd_iterations: usize, fd_residual_v: f64,
    walk_x_mm: Vec<f32>, walk_y_mm: Vec<f32>, walk_offsets: Vec<u32>, capacitance_area_nf_m2: f64, e_lower_v_m: f64, e_upper_v_m: f64,
}
#[tauri::command]
fn run_mixed_boundary(req: MixedReq) -> Result<MixedResp, String> {
    let r = phys_core::mixed_boundary_mc::simulate_mixed_boundary(phys_core::mixed_boundary_mc::MixedBoundaryParams {
        voltage_v: req.voltage_v, eps_lower: req.eps_lower, eps_upper: req.eps_upper, interface_fraction: req.interface_fraction,
        walkers: req.walkers, max_steps: req.max_steps, seed: req.seed,
    }).map_err(|e| e.to_string())?;
    Ok(MixedResp {
        voltage_v: r.voltage_v, eps_lower: r.eps_lower, eps_upper: r.eps_upper, interface_fraction: r.interface_fraction,
        interface_y_mm: r.interface_y_mm, walkers: r.walkers, max_steps: r.max_steps, probe_y_mm: r.probe_y_mm,
        probe_phi_mc_v: r.probe_phi_mc_v, probe_phi_analytic_v: r.probe_phi_analytic_v, probe_phi_fd_v: r.probe_phi_fd_v,
        probe_std_error_v: r.probe_std_error_v, interface_phi_mc_v: r.interface_phi_mc_v, interface_phi_analytic_v: r.interface_phi_analytic_v,
        interface_phi_fd_v: r.interface_phi_fd_v, rmse_mc_v: r.rmse_mc_v, max_abs_error_mc_v: r.max_abs_error_mc_v,
        truncated_walkers: r.truncated_walkers, grid_nx: r.grid_nx, grid_ny: r.grid_ny, grid_x_mm: r.grid_x_mm, grid_y_mm: r.grid_y_mm,
        phi_grid_v: r.phi_grid_v, fd_iterations: r.fd_iterations, fd_residual_v: r.fd_residual_v, walk_x_mm: r.walk_x_mm,
        walk_y_mm: r.walk_y_mm, walk_offsets: r.walk_offsets, capacitance_area_nf_m2: r.capacitance_area_nf_m2,
        e_lower_v_m: r.e_lower_v_m, e_upper_v_m: r.e_upper_v_m,
    })
}

#[derive(Debug, Deserialize)]
struct CoilReq { current_a: f64, loop_radius_mm: f64, solenoid_length_mm: f64, turns: f64, axis_samples: f64, grid_n: f64 }
#[derive(Debug, Serialize)]
struct CoilResp {
    current_a: f64, loop_radius_mm: f64, solenoid_length_mm: f64, turns: usize, axis_samples: usize, grid_n: usize,
    loop_center_bz_t: f64, loop_center_analytic_t: f64, loop_center_quadrature_rel_error: f64,
    loop_axis_z_mm: Vec<f64>, loop_axis_bz_t: Vec<f64>, loop_axis_analytic_t: Vec<f64>, solenoid_center_bz_t: f64,
    solenoid_ideal_bz_t: f64, solenoid_axis_z_mm: Vec<f64>, solenoid_axis_bz_t: Vec<f64>, grid_x_mm: Vec<f64>, grid_z_mm: Vec<f64>,
    loop_bmag_t: Vec<f32>, solenoid_bmag_t: Vec<f32>, solenoid_bz_t: Vec<f32>,
}
#[tauri::command]
fn run_magnetic_coil(req: CoilReq) -> Result<CoilResp, String> {
    let r = phys_core::magnetic_field_coil::simulate_coil(phys_core::magnetic_field_coil::CoilParams {
        current_a: req.current_a, loop_radius_mm: req.loop_radius_mm, solenoid_length_mm: req.solenoid_length_mm,
        turns: req.turns, axis_samples: req.axis_samples, grid_n: req.grid_n,
    }).map_err(|e| e.to_string())?;
    Ok(CoilResp {
        current_a: r.current_a, loop_radius_mm: r.loop_radius_mm, solenoid_length_mm: r.solenoid_length_mm, turns: r.turns,
        axis_samples: r.axis_samples, grid_n: r.grid_n, loop_center_bz_t: r.loop_center_bz_t, loop_center_analytic_t: r.loop_center_analytic_t,
        loop_center_quadrature_rel_error: r.loop_center_quadrature_rel_error, loop_axis_z_mm: r.loop_axis_z_mm, loop_axis_bz_t: r.loop_axis_bz_t,
        loop_axis_analytic_t: r.loop_axis_analytic_t, solenoid_center_bz_t: r.solenoid_center_bz_t, solenoid_ideal_bz_t: r.solenoid_ideal_bz_t,
        solenoid_axis_z_mm: r.solenoid_axis_z_mm, solenoid_axis_bz_t: r.solenoid_axis_bz_t, grid_x_mm: r.grid_x_mm, grid_z_mm: r.grid_z_mm,
        loop_bmag_t: r.loop_bmag_t, solenoid_bmag_t: r.solenoid_bmag_t, solenoid_bz_t: r.solenoid_bz_t,
    })
}
#[derive(Debug, Deserialize)]
struct CyclotronReq { field_t: f64, v_perp_1e6: f64, v_parallel_1e6: f64, turns: f64, steps_per_turn: f64 }
#[derive(Debug, Serialize)]
struct CyclotronResp {
    field_t: f64, v_perp_m_s: f64, v_parallel_m_s: f64, turns: usize, steps_per_turn: usize, mass_kg: f64, charge_c: f64,
    omega_rad_s: f64, period_s: f64, period_ns: f64, radius_mm: f64, pitch_mm: f64, energy_ev: f64, energy_drift_rel: f64,
    time_ns: Vec<f64>, x_mm: Vec<f64>, y_mm: Vec<f64>, z_mm: Vec<f64>, scan_v_perp_m_s: Vec<f64>, scan_radius_mm: Vec<f64>, scan_period_ns: Vec<f64>,
}
#[tauri::command]
fn run_cyclotron(req: CyclotronReq) -> Result<CyclotronResp, String> {
    let r = phys_core::cyclotron_motion::simulate_cyclotron(phys_core::cyclotron_motion::CyclotronParams {
        field_t: req.field_t, v_perp_1e6: req.v_perp_1e6, v_parallel_1e6: req.v_parallel_1e6, turns: req.turns, steps_per_turn: req.steps_per_turn,
    }).map_err(|e| e.to_string())?;
    Ok(CyclotronResp {
        field_t: r.field_t, v_perp_m_s: r.v_perp_m_s, v_parallel_m_s: r.v_parallel_m_s, turns: r.turns, steps_per_turn: r.steps_per_turn,
        mass_kg: r.mass_kg, charge_c: r.charge_c, omega_rad_s: r.omega_rad_s, period_s: r.period_s, period_ns: r.period_ns, radius_mm: r.radius_mm,
        pitch_mm: r.pitch_mm, energy_ev: r.energy_ev, energy_drift_rel: r.energy_drift_rel, time_ns: r.time_ns, x_mm: r.x_mm, y_mm: r.y_mm, z_mm: r.z_mm,
        scan_v_perp_m_s: r.scan_v_perp_m_s, scan_radius_mm: r.scan_radius_mm, scan_period_ns: r.scan_period_ns,
    })
}
#[derive(Debug, Deserialize)]
struct MirrorReq { b0_t: f64, mirror_ratio: f64, length_mm: f64, pitch_angle_deg: f64, speed_1e5_m_s: f64, duration_us: f64, steps_per_gyro: f64 }
#[derive(Debug, Serialize)]
struct MirrorResp {
    b0_t: f64, mirror_ratio: f64, length_mm: f64, pitch_angle_deg: f64, speed_m_s: f64, duration_us: f64, steps_per_gyro: usize, steps: usize,
    loss_cone_angle_deg: f64, trapped: bool, mirror_z_analytic_mm: f64, mirror_z_mm: f64, mirror_field_actual_t: f64, mu_initial_j_t: f64,
    mu_drift_rel: f64, energy_drift_rel: f64, gyro_radius_center_mm: f64, time_us: Vec<f64>, x_mm: Vec<f64>, y_mm: Vec<f64>, z_mm: Vec<f64>,
}
#[tauri::command]
fn run_magnetic_mirror(req: MirrorReq) -> Result<MirrorResp, String> {
    let r = phys_core::magnetic_mirror::simulate_magnetic_mirror(phys_core::magnetic_mirror::MirrorParams {
        b0_t: req.b0_t, mirror_ratio: req.mirror_ratio, length_mm: req.length_mm, pitch_angle_deg: req.pitch_angle_deg,
        speed_1e5_m_s: req.speed_1e5_m_s, duration_us: req.duration_us, steps_per_gyro: req.steps_per_gyro,
    }).map_err(|e| e.to_string())?;
    Ok(MirrorResp {
        b0_t: r.b0_t, mirror_ratio: r.mirror_ratio, length_mm: r.length_mm, pitch_angle_deg: r.pitch_angle_deg, speed_m_s: r.speed_m_s,
        duration_us: r.duration_us, steps_per_gyro: r.steps_per_gyro, steps: r.steps, loss_cone_angle_deg: r.loss_cone_angle_deg, trapped: r.trapped,
        mirror_z_analytic_mm: r.mirror_z_analytic_mm, mirror_z_mm: r.mirror_z_mm, mirror_field_actual_t: r.mirror_field_actual_t, mu_initial_j_t: r.mu_initial_j_t,
        mu_drift_rel: r.mu_drift_rel, energy_drift_rel: r.energy_drift_rel, gyro_radius_center_mm: r.gyro_radius_center_mm, time_us: r.time_us, x_mm: r.x_mm,
        y_mm: r.y_mm, z_mm: r.z_mm,
    })
}
#[derive(Debug, Deserialize)]
struct FrameReq { field_t: f64, side_mm: f64, mass_kg: f64, resistance_ohm: f64, inductance_h: f64, field_length_mm: f64, speed_m_s: f64, initial_offset_mm: f64 }
#[derive(Debug, Serialize)]
struct FrameResp {
    field_t: f64, side_mm: f64, mass_kg: f64, resistance_ohm: f64, inductance_h: f64, field_length_mm: f64, speed_m_s: f64,
    initial_offset_mm: f64, duration_s: f64, steps: usize, time_s: Vec<f64>, x_mm: Vec<f64>, velocity_m_s: Vec<f64>, current_a: Vec<f64>,
    force_n: Vec<f64>, flux_wb: Vec<f64>, exited_field: bool, stopped: bool, final_x_mm: f64, final_v_m_s: f64, max_force_n: f64,
    peak_current_a: f64, kinetic_initial_j: f64, kinetic_final_j: f64, magnetic_final_j: f64, dissipated_j: f64, energy_balance_rel_error: f64,
}
#[tauri::command]
fn run_frame_braking(req: FrameReq) -> Result<FrameResp, String> {
    let r = phys_core::frame_braking::simulate_frame(phys_core::frame_braking::FrameParams {
        field_t: req.field_t, side_mm: req.side_mm, mass_kg: req.mass_kg, resistance_ohm: req.resistance_ohm, inductance_h: req.inductance_h,
        field_length_mm: req.field_length_mm, speed_m_s: req.speed_m_s, initial_offset_mm: req.initial_offset_mm, duration_s: 0.5, steps: 3000.0,
    }).map_err(|e| e.to_string())?;
    Ok(FrameResp {
        field_t: r.field_t, side_mm: r.side_mm, mass_kg: r.mass_kg, resistance_ohm: r.resistance_ohm, inductance_h: r.inductance_h,
        field_length_mm: r.field_length_mm, speed_m_s: r.speed_m_s, initial_offset_mm: r.initial_offset_mm, duration_s: r.duration_s, steps: r.steps,
        time_s: r.time_s, x_mm: r.x_mm, velocity_m_s: r.velocity_m_s, current_a: r.current_a, force_n: r.force_n, flux_wb: r.flux_wb,
        exited_field: r.exited_field, stopped: r.stopped, final_x_mm: r.final_x_mm, final_v_m_s: r.final_v_m_s, max_force_n: r.max_force_n,
        peak_current_a: r.peak_current_a, kinetic_initial_j: r.kinetic_initial_j, kinetic_final_j: r.kinetic_final_j, magnetic_final_j: r.magnetic_final_j,
        dissipated_j: r.dissipated_j, energy_balance_rel_error: r.energy_balance_rel_error,
    })
}
#[derive(Debug, Deserialize)]
struct EddyReq { voltage_v: f64, turns: f64, resistance_ohm: f64, inductance_h: f64, gap_mm: f64, sigma_ms_m: f64, thickness_mm: f64, frequency_hz: f64 }
#[derive(Debug, Serialize)]
struct EddyResp {
    voltage_v: f64, turns: usize, resistance_ohm: f64, inductance_h: f64, gap_mm: f64, sigma_s_m: f64, thickness_mm: f64, frequency_hz: f64,
    current_ss_a: f64, time_constant_s: f64, b_gap_ss_t: f64, rl_time_ms: Vec<f64>, current_a: Vec<f64>, field_t: Vec<f64>,
    rl_final_current_rel_error: f64, z_mm: Vec<f64>, field_amp_t: Vec<f64>, field_ratio: Vec<f64>, current_density_amp_a_m2: Vec<f64>,
    phase_lag_deg: Vec<f64>, skin_depth_mm: f64, center_field_t: f64, shielding_factor: f64, phase_lag_center_deg: f64, power_per_area_w_m2: f64,
}
#[tauri::command]
fn run_eddy_current(req: EddyReq) -> Result<EddyResp, String> {
    let r = phys_core::eddy_current::simulate_eddy(phys_core::eddy_current::EddyParams {
        voltage_v: req.voltage_v, turns: req.turns, resistance_ohm: req.resistance_ohm, inductance_h: req.inductance_h, gap_mm: req.gap_mm,
        sigma_ms_m: req.sigma_ms_m, thickness_mm: req.thickness_mm, frequency_hz: req.frequency_hz,
    }).map_err(|e| e.to_string())?;
    Ok(EddyResp {
        voltage_v: r.voltage_v, turns: r.turns, resistance_ohm: r.resistance_ohm, inductance_h: r.inductance_h, gap_mm: r.gap_mm, sigma_s_m: r.sigma_s_m,
        thickness_mm: r.thickness_mm, frequency_hz: r.frequency_hz, current_ss_a: r.current_ss_a, time_constant_s: r.time_constant_s, b_gap_ss_t: r.b_gap_ss_t,
        rl_time_ms: r.rl_time_ms, current_a: r.current_a, field_t: r.field_t, rl_final_current_rel_error: r.rl_final_current_rel_error, z_mm: r.z_mm,
        field_amp_t: r.field_amp_t, field_ratio: r.field_ratio, current_density_amp_a_m2: r.current_density_amp_a_m2, phase_lag_deg: r.phase_lag_deg,
        skin_depth_mm: r.skin_depth_mm, center_field_t: r.center_field_t, shielding_factor: r.shielding_factor, phase_lag_center_deg: r.phase_lag_center_deg,
        power_per_area_w_m2: r.power_per_area_w_m2,
    })
}

#[derive(Debug, Deserialize)]
struct MultiSlitReq{wavelength_nm:f64,separation_um:f64,slit_width_um:f64,slits:f64,angle_span_deg:f64,samples:f64}
#[tauri::command] fn run_multi_slit(req:MultiSlitReq)->Result<serde_json::Value,String>{let r=phys_core::multi_slit::simulate_multi_slit(phys_core::multi_slit::MultiSlitParams{wavelength_nm:req.wavelength_nm,separation_um:req.separation_um,slit_width_um:req.slit_width_um,slits:req.slits,angle_span_deg:req.angle_span_deg,samples:req.samples}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"wavelength_nm":r.wavelength_nm,"separation_um":r.separation_um,"slit_width_um":r.slit_width_um,"slits":r.slits,"angle_span_deg":r.angle_span_deg,"samples":r.samples,"angle_deg":r.angle_deg,"amplitude_real":r.amplitude_real,"amplitude_imag":r.amplitude_imag,"intensity":r.intensity,"fringe_spacing_rad":r.fringe_spacing_rad,"central_intensity":r.central_intensity,"max_intensity":r.max_intensity,"min_intensity":r.min_intensity}))}
#[derive(Debug,Deserialize)]struct JonesReq{input_angle_deg:f64,waveplate_retardance_deg:f64,fast_axis_deg:f64,analyzer_angle_deg:f64,input_amplitude:f64}
#[tauri::command] fn run_jones(req:JonesReq)->Result<serde_json::Value,String>{let r=phys_core::jones_polarization::simulate_jones(phys_core::jones_polarization::JonesParams{input_angle_deg:req.input_angle_deg,waveplate_retardance_deg:req.waveplate_retardance_deg,fast_axis_deg:req.fast_axis_deg,analyzer_angle_deg:req.analyzer_angle_deg,input_amplitude:req.input_amplitude}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"input_angle_deg":r.input_angle_deg,"waveplate_retardance_deg":r.waveplate_retardance_deg,"fast_axis_deg":r.fast_axis_deg,"analyzer_angle_deg":r.analyzer_angle_deg,"input_amplitude":r.input_amplitude,"ex_real":r.ex_real,"ex_imag":r.ex_imag,"ey_real":r.ey_real,"ey_imag":r.ey_imag,"intensity_after_analyzer":r.intensity_after_analyzer,"total_output_intensity":r.total_output_intensity,"stokes_in":r.stokes_in,"stokes_out":r.stokes_out,"ellipse_orientation_deg":r.ellipse_orientation_deg,"ellipticity_deg":r.ellipticity_deg,"degree_polarization":r.degree_polarization,"malus_intensity":r.malus_intensity}))}
#[derive(Debug,Deserialize)]struct DiffractionReq{wavelength_nm:f64,slit_width_um:f64,aperture_radius_um:f64,polygon_sides:f64,polygon_edge_um:f64,angle_span_deg:f64,samples:f64}
#[tauri::command] fn run_diffraction(req:DiffractionReq)->Result<serde_json::Value,String>{let r=phys_core::diffraction::simulate_diffraction(phys_core::diffraction::DiffractionParams{wavelength_nm:req.wavelength_nm,slit_width_um:req.slit_width_um,aperture_radius_um:req.aperture_radius_um,polygon_sides:req.polygon_sides,polygon_edge_um:req.polygon_edge_um,angle_span_deg:req.angle_span_deg,samples:req.samples}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"wavelength_nm":r.wavelength_nm,"slit_width_um":r.slit_width_um,"aperture_radius_um":r.aperture_radius_um,"polygon_sides":r.polygon_sides,"polygon_edge_um":r.polygon_edge_um,"angle_span_deg":r.angle_span_deg,"samples":r.samples,"theta_deg":r.theta_deg,"slit_intensity":r.slit_intensity,"airy_intensity":r.airy_intensity,"polygon_intensity":r.polygon_intensity,"slit_first_zero_deg":r.slit_first_zero_deg,"airy_first_zero_deg":r.airy_first_zero_deg,"airy_center_fwhm_deg":r.airy_center_fwhm_deg,"polygon_first_zero_deg":r.polygon_first_zero_deg}))}
#[derive(Debug,Deserialize)]struct FresnelReq{wavelength_nm:f64,aperture_radius_mm:f64,distance_m:f64,scan_points:f64}
#[tauri::command] fn run_fresnel(req:FresnelReq)->Result<serde_json::Value,String>{let r=phys_core::fresnel_zone::simulate_fresnel(phys_core::fresnel_zone::FresnelParams{wavelength_nm:req.wavelength_nm,aperture_radius_mm:req.aperture_radius_mm,distance_m:req.distance_m,scan_points:req.scan_points}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"wavelength_nm":r.wavelength_nm,"aperture_radius_mm":r.aperture_radius_mm,"distance_m":r.distance_m,"scan_points":r.scan_points,"fresnel_number":r.fresnel_number,"zone_count_floor":r.zone_count_floor,"on_axis_intensity_ratio":r.on_axis_intensity_ratio,"zone_vector_real":r.zone_vector_real,"zone_vector_imag":r.zone_vector_imag,"cumulative_real":r.cumulative_real,"cumulative_imag":r.cumulative_imag,"z_scan_m":r.z_scan_m,"fresnel_scan":r.fresnel_scan,"intensity_scan":r.intensity_scan,"peak_intensity":r.peak_intensity,"min_intensity":r.min_intensity}))}
#[derive(Debug,Deserialize)]struct WhiteLightReq{film_thickness_nm:f64,refractive_index:f64,incidence_deg:f64,grating_spacing_um:f64,orders:f64,samples:f64}
#[tauri::command] fn run_white_light(req:WhiteLightReq)->Result<serde_json::Value,String>{let r=phys_core::white_light::simulate_white_light(phys_core::white_light::WhiteLightParams{film_thickness_nm:req.film_thickness_nm,refractive_index:req.refractive_index,incidence_deg:req.incidence_deg,grating_spacing_um:req.grating_spacing_um,orders:req.orders,samples:req.samples}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"film_thickness_nm":r.film_thickness_nm,"refractive_index":r.refractive_index,"incidence_deg":r.incidence_deg,"grating_spacing_um":r.grating_spacing_um,"orders":r.orders,"samples":r.samples,"wavelength_nm":r.wavelength_nm,"reflectance":r.reflectance,"grating_order":r.grating_order,"grating_wavelength_nm":r.grating_wavelength_nm,"grating_theta_deg":r.grating_theta_deg,"max_grating_angle_deg":r.max_grating_angle_deg,"grating_samples":r.grating_samples}))}
#[derive(Debug,Deserialize)]struct ThinFilmReq{wavelength_nm:f64,n_substrate:f64,n_high:f64,n_low:f64,high_thickness_nm:f64,low_thickness_nm:f64,pairs:f64,incidence_deg:f64}
#[tauri::command] fn run_thin_film(req:ThinFilmReq)->Result<serde_json::Value,String>{let r=phys_core::thin_film::simulate_thin_film(phys_core::thin_film::ThinFilmParams{wavelength_nm:req.wavelength_nm,n_substrate:req.n_substrate,n_high:req.n_high,n_low:req.n_low,high_thickness_nm:req.high_thickness_nm,low_thickness_nm:req.low_thickness_nm,pairs:req.pairs,incidence_deg:req.incidence_deg}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"wavelength_nm":r.wavelength_nm,"n_substrate":r.n_substrate,"n_high":r.n_high,"n_low":r.n_low,"high_thickness_nm":r.high_thickness_nm,"low_thickness_nm":r.low_thickness_nm,"pairs":r.pairs,"incidence_deg":r.incidence_deg,"reflectance":r.reflectance,"transmittance":r.transmittance,"absorptance":r.absorptance,"scan_wavelength_nm":r.scan_wavelength_nm,"scan_reflectance":r.scan_reflectance,"scan_transmittance":r.scan_transmittance}))}
#[derive(Debug,Deserialize)]struct NewtonReq{wavelength_nm:f64,curvature_radius_mm:f64,max_order:f64,aperture_radius_mm:f64,samples:f64}
#[tauri::command] fn run_newton_rings(req:NewtonReq)->Result<serde_json::Value,String>{let r=phys_core::newton_rings::simulate_newton_rings(phys_core::newton_rings::NewtonParams{wavelength_nm:req.wavelength_nm,curvature_radius_mm:req.curvature_radius_mm,max_order:req.max_order,aperture_radius_mm:req.aperture_radius_mm,samples:req.samples}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"wavelength_nm":r.wavelength_nm,"curvature_radius_mm":r.curvature_radius_mm,"max_order":r.max_order,"aperture_radius_mm":r.aperture_radius_mm,"samples":r.samples,"dark_order":r.dark_order,"dark_radius_mm":r.dark_radius_mm,"bright_order":r.bright_order,"bright_radius_mm":r.bright_radius_mm,"radius_scan_mm":r.radius_scan_mm,"reflected_intensity":r.reflected_intensity,"dark_slope_mm2_per_order":r.dark_slope_mm2_per_order,"fitted_curvature_radius_mm":r.fitted_curvature_radius_mm,"curvature_rel_error":r.curvature_rel_error}))}
#[derive(Debug,Deserialize)]struct GratingReq{wavelength_nm:f64,period_um:f64,slit_width_um:f64,n_slits:f64,order_max:f64,angle_span_deg:f64,samples:f64}
#[tauri::command] fn run_grating(req:GratingReq)->Result<serde_json::Value,String>{let r=phys_core::grating::simulate_grating(phys_core::grating::GratingParams{wavelength_nm:req.wavelength_nm,period_um:req.period_um,slit_width_um:req.slit_width_um,n_slits:req.n_slits,order_max:req.order_max,angle_span_deg:req.angle_span_deg,samples:req.samples}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"wavelength_nm":r.wavelength_nm,"period_um":r.period_um,"slit_width_um":r.slit_width_um,"n_slits":r.n_slits,"order_max":r.order_max,"angle_span_deg":r.angle_span_deg,"samples":r.samples,"theta_deg":r.theta_deg,"intensity":r.intensity,"principal_orders":r.principal_orders,"principal_theta_deg":r.principal_theta_deg,"missing_orders":r.missing_orders,"resolving_power":r.resolving_power,"max_intensity":r.max_intensity}))}
#[derive(Debug,Deserialize)]struct FdtdReq{eps_r:f64,n_cells:f64,steps:f64,pulse_width_cells:f64}
#[tauri::command] fn run_fdtd(req:FdtdReq)->Result<serde_json::Value,String>{let r=phys_core::fdtd_interface::simulate_fdtd(phys_core::fdtd_interface::FdtdParams{eps_r:req.eps_r,n_cells:req.n_cells,steps:req.steps,pulse_width_cells:req.pulse_width_cells}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"eps_r":r.eps_r,"refractive_index":r.refractive_index,"n_cells":r.n_cells,"steps":r.steps,"pulse_width_cells":r.pulse_width_cells,"courant":r.courant,"interface_cell":r.interface_cell,"probe_left":r.probe_left,"probe_right":r.probe_right,"time_steps":r.time_steps,"left_total":r.left_total,"left_reference":r.left_reference,"right_total":r.right_total,"right_reference":r.right_reference,"snapshot_stride":r.snapshot_stride,"snapshot_steps":r.snapshot_steps,"x_cells":r.x_cells,"snapshots":r.snapshots,"r_numeric":r.r_numeric,"t_numeric":r.t_numeric,"r_fresnel":r.r_fresnel,"t_fresnel":r.t_fresnel,"r_abs_error":r.r_abs_error,"t_abs_error":r.t_abs_error}))}

#[derive(Debug,Deserialize)] struct Sech2Req { energy_ev:f64,barrier_ev:f64,barrier_width_nm:f64,packet_width_nm:f64,x_span_nm:f64,duration_fs:f64 }
#[tauri::command] fn run_sech2_tunneling(req:Sech2Req)->Result<serde_json::Value,String>{let r=phys_core::sech2_tunneling::simulate_sech2(phys_core::sech2_tunneling::Sech2Params{energy_ev:req.energy_ev,barrier_ev:req.barrier_ev,barrier_width_nm:req.barrier_width_nm,packet_width_nm:req.packet_width_nm,x_span_nm:req.x_span_nm,duration_fs:req.duration_fs}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"energy_ev":r.energy_ev,"barrier_ev":r.barrier_ev,"barrier_width_nm":r.barrier_width_nm,"duration_fs":r.duration_fs,"steps":r.steps,"grid_points":r.grid_points,"x_nm":r.x_nm,"potential_ev":r.potential_ev,"probability_initial":r.probability_initial,"probability_final":r.probability_final,"transmission":r.transmission,"reflection":r.reflection,"norm_error":r.norm_error,"mean_x_final_nm":r.mean_x_final_nm}))}
#[derive(Debug,Deserialize)] struct LensingReq { impact_b:f64,max_phi_deg:f64,steps:f64 }
#[tauri::command] fn run_lensing(req:LensingReq)->Result<serde_json::Value,String>{let r=phys_core::black_hole_lensing::simulate_lensing(phys_core::black_hole_lensing::LensingParams{impact_b:req.impact_b,max_phi_deg:req.max_phi_deg,steps:req.steps}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"impact_b":r.impact_b,"critical_b":r.critical_b,"captured":r.captured,"escape":r.escape,"deflection_deg":r.deflection_deg,"total_phi_deg":r.total_phi_deg,"min_r":r.min_r,"windings":r.windings,"trace_phi_deg":r.trace_phi_deg,"trace_x":r.trace_x,"trace_y":r.trace_y,"scan_b":r.scan_b,"scan_deflection_deg":r.scan_deflection_deg,"scan_captured":r.scan_captured}))}
#[derive(Debug,Deserialize)] struct OpenQReq { t2_us:f64,cycle_us:f64,code_distance:f64,physical_error:f64,rounds:f64 }
#[tauri::command] fn run_open_quantum(req:OpenQReq)->Result<serde_json::Value,String>{let r=phys_core::open_quantum::simulate_open_quantum(phys_core::open_quantum::OpenQuantumParams{t2_us:req.t2_us,cycle_us:req.cycle_us,code_distance:req.code_distance,physical_error:req.physical_error,rounds:req.rounds}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"t2_us":r.t2_us,"cycle_us":r.cycle_us,"code_distance":r.code_distance,"physical_error":r.physical_error,"rounds":r.rounds,"coherence_decay_rate_us_inv":r.coherence_decay_rate_us_inv,"coherence_at_cycle":r.coherence_at_cycle,"logical_error_per_round":r.logical_error_per_round,"logical_error_per_round_no_qec":r.logical_error_per_round_no_qec,"logical_improvement":r.logical_improvement,"logical_failure_over_rounds":r.logical_failure_over_rounds,"time_us":r.time_us,"coherence":r.coherence,"purity":r.purity,"scan_p":r.scan_p,"scan_logical_error_d3":r.scan_logical_error_d3,"scan_logical_error_d5":r.scan_logical_error_d5,"scan_logical_error_d9":r.scan_logical_error_d9,"threshold_d3":r.threshold_d3,"threshold_d5":r.threshold_d5}))}
#[derive(Debug,Deserialize)] struct LorentzReq { beta:f64,proper_lifetime_us:f64,lab_distance_m:f64,rest_length_m:f64,scan_points:f64 }
#[tauri::command] fn run_lorentz(req:LorentzReq)->Result<serde_json::Value,String>{let r=phys_core::lorentz_transform::simulate_lorentz(phys_core::lorentz_transform::LorentzParams{beta:req.beta,proper_lifetime_us:req.proper_lifetime_us,lab_distance_m:req.lab_distance_m,rest_length_m:req.rest_length_m,scan_points:req.scan_points}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"beta":r.beta,"gamma":r.gamma,"dilated_lifetime_us":r.dilated_lifetime_us,"mean_decay_length_m":r.mean_decay_length_m,"lab_distance_m":r.lab_distance_m,"survival_probability":r.survival_probability,"contracted_length_m":r.contracted_length_m,"scan_beta":r.scan_beta,"scan_gamma":r.scan_gamma,"scan_contracted_length_m":r.scan_contracted_length_m}))}
#[derive(Debug,Deserialize)] struct RelDynReq { rest_energy_mev:f64,potential_kv:f64,initial_kinetic_mev:f64,length_m:f64,steps:f64 }
#[tauri::command] fn run_rel_dynamics(req:RelDynReq)->Result<serde_json::Value,String>{let r=phys_core::relativistic_dynamics::simulate_rel_dynamics(phys_core::relativistic_dynamics::RelDynamicsParams{rest_energy_mev:req.rest_energy_mev,potential_kv:req.potential_kv,initial_kinetic_mev:req.initial_kinetic_mev,length_m:req.length_m,steps:req.steps}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"rest_energy_mev":r.rest_energy_mev,"potential_kv":r.potential_kv,"initial_kinetic_mev":r.initial_kinetic_mev,"length_m":r.length_m,"steps":r.steps,"final_kinetic_mev":r.final_kinetic_mev,"energy_gain_mev":r.energy_gain_mev,"final_momentum_mev_c":r.final_momentum_mev_c,"gamma_initial":r.gamma_initial,"gamma_final":r.gamma_final,"beta_initial":r.beta_initial,"beta_final":r.beta_final,"analytic_final_kinetic_mev":r.analytic_final_kinetic_mev,"energy_balance_rel_error":r.energy_balance_rel_error,"exceeded_c_before":r.exceeded_c_before,"time_m_c":r.time_m_c,"x_m":r.x_m,"kinetic_mev":r.kinetic_mev,"momentum_mev_c":r.momentum_mev_c,"beta":r.beta}))}
#[derive(Debug,Deserialize)] struct BlackbodyReq { temperature_k:f64,wavelength_max_nm:f64,samples:f64 }
#[tauri::command] fn run_blackbody(req:BlackbodyReq)->Result<serde_json::Value,String>{let r=phys_core::blackbody::simulate_blackbody(phys_core::blackbody::BlackbodyParams{temperature_k:req.temperature_k,wavelength_max_nm:req.wavelength_max_nm,samples:req.samples}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"temperature_k":r.temperature_k,"wavelength_max_nm":r.wavelength_max_nm,"samples":r.samples,"wavelength_nm":r.wavelength_nm,"spectral_exitance_w_m2_per_nm":r.spectral_exitance_w_m2_per_nm,"peak_wavelength_nm":r.peak_wavelength_nm,"peak_wavelength_numeric_nm":r.peak_wavelength_numeric_nm,"peak_exitance_w_m2_per_nm":r.peak_exitance_w_m2_per_nm,"total_exitance_w_m2":r.total_exitance_w_m2,"integrated_exitance_w_m2":r.integrated_exitance_w_m2,"stefan_relative_error":r.stefan_relative_error,"rayleigh_jeans_w_m2_per_nm":r.rayleigh_jeans_w_m2_per_nm}))}
#[derive(Debug,Deserialize)] struct PhotoelectricReq { wavelength_nm:f64,work_function_ev:f64,voltage_v:f64,intensity:f64 }
#[tauri::command] fn run_photoelectric(req:PhotoelectricReq)->Result<serde_json::Value,String>{let r=phys_core::photoelectric::simulate_photoelectric(phys_core::photoelectric::PhotoelectricParams{wavelength_nm:req.wavelength_nm,work_function_ev:req.work_function_ev,voltage_v:req.voltage_v,intensity:req.intensity}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"wavelength_nm":r.wavelength_nm,"work_function_ev":r.work_function_ev,"voltage_v":r.voltage_v,"intensity":r.intensity,"photon_energy_ev":r.photon_energy_ev,"max_kinetic_ev":r.max_kinetic_ev,"stopping_potential_v":r.stopping_potential_v,"cutoff_wavelength_nm":r.cutoff_wavelength_nm,"cutoff_frequency_thz":r.cutoff_frequency_thz,"emits":r.emits,"saturation_current_na":r.saturation_current_na,"current_na":r.current_na,"voltage_scan_v":r.voltage_scan_v,"current_scan_na":r.current_scan_na}))}
#[derive(Debug,Deserialize)] struct ComptonReq { energy_kev:f64,angle_deg:f64 }
#[tauri::command] fn run_compton(req:ComptonReq)->Result<serde_json::Value,String>{let r=phys_core::compton_scattering::simulate_compton(phys_core::compton_scattering::ComptonParams{energy_kev:req.energy_kev,angle_deg:req.angle_deg}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"energy_kev":r.energy_kev,"angle_deg":r.angle_deg,"lambda_initial_pm":r.lambda_initial_pm,"lambda_scattered_pm":r.lambda_scattered_pm,"lambda_shift_pm":r.lambda_shift_pm,"scattered_energy_kev":r.scattered_energy_kev,"electron_kinetic_kev":r.electron_kinetic_kev,"electron_recoil_angle_deg":r.electron_recoil_angle_deg,"electron_momentum_kev_c":r.electron_momentum_kev_c,"max_shift_pm":r.max_shift_pm,"angle_scan_deg":r.angle_scan_deg,"scattered_energy_scan_kev":r.scattered_energy_scan_kev,"shift_scan_pm":r.shift_scan_pm,"recoil_angle_scan_deg":r.recoil_angle_scan_deg}))}
#[derive(Debug,Deserialize)] struct BohrReq { n_low:f64,n_max:f64 }
#[tauri::command] fn run_bohr(req:BohrReq)->Result<serde_json::Value,String>{let r=phys_core::bohr_hydrogen::simulate_bohr(phys_core::bohr_hydrogen::BohrParams{n_low:req.n_low,n_max:req.n_max}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"n_low":r.n_low,"n_max":r.n_max,"rydberg_constant_m_inv":r.rydberg_constant_m_inv,"rydberg_frequency_hz":r.rydberg_frequency_hz,"ground_energy_ev":r.ground_energy_ev,"series_name":r.series_name,"level_n":r.level_n,"level_energy_ev":r.level_energy_ev,"transition_from":r.transition_from,"transition_to":r.transition_to,"wavelength_nm":r.wavelength_nm,"photon_energy_ev":r.photon_energy_ev,"frequency_thz":r.frequency_thz,"series_limit_nm":r.series_limit_nm}))}
#[derive(Debug,Deserialize)] struct DeBroglieReq { accelerating_voltage_v:f64,crystal_spacing_nm:f64,order_max:f64,angle_span_deg:f64,samples:f64 }
#[tauri::command] fn run_debroglie(req:DeBroglieReq)->Result<serde_json::Value,String>{let r=phys_core::de_broglie_diffraction::simulate_de_broglie(phys_core::de_broglie_diffraction::DeBroglieParams{accelerating_voltage_v:req.accelerating_voltage_v,crystal_spacing_nm:req.crystal_spacing_nm,order_max:req.order_max,angle_span_deg:req.angle_span_deg,samples:req.samples}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"accelerating_voltage_v":r.accelerating_voltage_v,"crystal_spacing_nm":r.crystal_spacing_nm,"order_max":r.order_max,"angle_span_deg":r.angle_span_deg,"samples":r.samples,"wavelength_nm":r.wavelength_nm,"electron_momentum_kg_m_s":r.electron_momentum_kg_m_s,"kinetic_energy_ev":r.kinetic_energy_ev,"bragg_theta_deg":r.bragg_theta_deg,"scattering_angle_deg":r.scattering_angle_deg,"peak_sigma_deg":r.peak_sigma_deg,"scattering_angle_scan_deg":r.scattering_angle_scan_deg,"intensity_scan":r.intensity_scan,"bragg_orders":r.bragg_orders,"bragg_theta_scan_deg":r.bragg_theta_scan_deg,"scattering_angle_orders_deg":r.scattering_angle_orders_deg}))}
#[derive(Debug,Deserialize)] struct UncertaintyReq { sigma_x_nm:f64,lifetime_fs:f64,samples:f64 }
#[tauri::command] fn run_uncertainty(req:UncertaintyReq)->Result<serde_json::Value,String>{let r=phys_core::uncertainty_single_slit::simulate_uncertainty(phys_core::uncertainty_single_slit::UncertaintyParams{sigma_x_nm:req.sigma_x_nm,lifetime_fs:req.lifetime_fs,samples:req.samples}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"sigma_x_nm":r.sigma_x_nm,"lifetime_fs":r.lifetime_fs,"samples":r.samples,"x_nm":r.x_nm,"probability_x":r.probability_x,"k_nm_inv":r.k_nm_inv,"probability_k":r.probability_k,"delta_x_nm":r.delta_x_nm,"delta_p_kg_m_s":r.delta_p_kg_m_s,"product_j_s":r.product_j_s,"product_over_hbar":r.product_over_hbar,"energy_width_ev":r.energy_width_ev,"energy_time_product_over_hbar":r.energy_time_product_over_hbar}))}
#[derive(Debug,Deserialize)] struct WellReq { well_width_nm:f64,quantum_number:f64,barrier_height_ev:f64,barrier_width_nm:f64,particle_energy_ev:f64 }
#[tauri::command] fn run_well_tunneling(req:WellReq)->Result<serde_json::Value,String>{let r=phys_core::infinite_well_tunneling::simulate_well_tunneling(phys_core::infinite_well_tunneling::WellTunnelParams{well_width_nm:req.well_width_nm,quantum_number:req.quantum_number,barrier_height_ev:req.barrier_height_ev,barrier_width_nm:req.barrier_width_nm,particle_energy_ev:req.particle_energy_ev}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"well_width_nm":r.well_width_nm,"quantum_number":r.quantum_number,"barrier_height_ev":r.barrier_height_ev,"barrier_width_nm":r.barrier_width_nm,"particle_energy_ev":r.particle_energy_ev,"level_n":r.level_n,"level_energy_ev":r.level_energy_ev,"ground_energy_ev":r.ground_energy_ev,"zero_point_energy_ev":r.zero_point_energy_ev,"selected_level_energy_ev":r.selected_level_energy_ev,"barrier_transmission":r.barrier_transmission,"barrier_reflection":r.barrier_reflection,"decay_constant_nm_inv":r.decay_constant_nm_inv,"energy_scan_ev":r.energy_scan_ev,"transmission_scan":r.transmission_scan}))}
#[derive(Debug,Deserialize)] struct SpinReq { analyzer_angle_deg:f64,gradient_t_per_m:f64,flight_length_m:f64,speed_m_s:f64,principal_n:f64,orbital_l:f64,magnetic_m:f64 }
#[tauri::command] fn run_spin(req:SpinReq)->Result<serde_json::Value,String>{let r=phys_core::spin_stern_gerlach::simulate_spin(phys_core::spin_stern_gerlach::SpinParams{analyzer_angle_deg:req.analyzer_angle_deg,gradient_t_per_m:req.gradient_t_per_m,flight_length_m:req.flight_length_m,speed_m_s:req.speed_m_s,principal_n:req.principal_n,orbital_l:req.orbital_l,magnetic_m:req.magnetic_m}).map_err(|e|e.to_string())?;Ok(serde_json::json!({"analyzer_angle_deg":r.analyzer_angle_deg,"gradient_t_per_m":r.gradient_t_per_m,"flight_length_m":r.flight_length_m,"speed_m_s":r.speed_m_s,"principal_n":r.principal_n,"orbital_l":r.orbital_l,"magnetic_m":r.magnetic_m,"spin_s":r.spin_s,"probability_up":r.probability_up,"probability_down":r.probability_down,"deflection_up_mm":r.deflection_up_mm,"deflection_down_mm":r.deflection_down_mm,"splitting_mm":r.splitting_mm,"acceleration_m_s2":r.acceleration_m_s2,"flight_time_s":r.flight_time_s,"subshell_capacity":r.subshell_capacity,"shell_capacity":r.shell_capacity,"allowed_m":r.allowed_m,"spin_deg_freedom":r.spin_deg_freedom}))}

#[tauri::command]
fn report_ready(first_frame_ms: f64) {
    log_mark("FIRST_INTERACTIVE", Some(first_frame_ms));
}

#[tauri::command]
fn report_stats(app: AppHandle, frames: u32, elapsed_ms: f64) {
    if elapsed_ms > 0.0 {
        log_mark("FPS", Some(frames as f64 * 1000.0 / elapsed_ms));
    }
    if BENCHMARK.load(Ordering::Relaxed) {
        log_mark("BENCH_DONE", None);
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(150));
            app.exit(0);
        });
    }
}

/// Apply the fullscreen UI scale through WebView2's native zoom instead of a
/// CSS transform/zoom on the DOM. The native path re-lays-out and re-rasterizes
/// fonts, KaTeX and canvas surfaces at the target device pixel ratio.
#[tauri::command]
fn set_ui_zoom(window: tauri::WebviewWindow, scale: f64) -> Result<(), String> {
    if !scale.is_finite() || !(1.0..=4.0).contains(&scale) {
        return Err("ui zoom out of range".into());
    }
    window.set_zoom(scale).map_err(|e| e.to_string())
}

fn main() {
    START.get_or_init(Instant::now);
    let args: Vec<String> = std::env::args().collect();
    let mut bench = false;
    let mut log_path: Option<PathBuf> = None;
    let mut route: Option<String> = None;
    let mut i = 0;
    while i < args.len() {
        if args[i] == "--benchmark" {
            bench = true;
        } else if args[i] == "--log" && i + 1 < args.len() {
            log_path = Some(PathBuf::from(&args[i + 1]));
            i += 1;
        } else if args[i] == "--route" && i + 1 < args.len() {
            route = Some(args[i + 1].clone());
            i += 1;
        }
        i += 1;
    }
    let mut script = String::new();
    if bench {
        script.push_str("window.__PHYSSIM_BENCH__ = true;");
    }
    if let Some(r) = route {
        // QA hook: open a specific hash route on launch, e.g. --route "#/topic/fiber-soliton".
        if r.chars().all(|c| c.is_ascii_alphanumeric() || "/#-_".contains(c)) {
            script.push_str(&format!("window.__PHYSSIM_INITIAL_HASH__ = \"{r}\";"));
        }
    }
    let _ = INIT_SCRIPT.set(script);
    if log_path.is_none() {
        log_path = std::env::var_os("PHYSSIM_BENCH_LOG").map(PathBuf::from);
    }
    BENCHMARK.store(bench, Ordering::Relaxed);
    let _ = LOG_PATH.set(log_path);
    log_mark("MAIN_ENTRY", None);

    log_mark("BEFORE_CONTEXT", None);
    let context = tauri::generate_context!();
    log_mark("CONTEXT_READY", None);
    log_mark("BEFORE_RUN", None);
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            run_simulation,
            run_launch,
            run_rotation,
            run_gravity_assist,
            run_bounce,
            run_double_pendulum,
            run_driven_pendulum,
            run_inertial,
            run_variable_force,
            run_particle_system,
            run_rocket,
            run_kepler,
            run_mercury,
            run_brownian,
            run_tunneling,
            run_phase_shift,
            run_soliton,
            run_damped_oscillator,
            run_lissajous,
            run_wave_fdtd,
            run_beats,
            run_coupled_pendulums,
            run_guitar_string,
            run_large_pendulum,
            run_thermal_protection,
            run_gas_diffusion,
            run_hard_sphere,
            run_otto_cycle,
            run_dsmc,
            run_carnot_cycle,
            run_equipartition,
            run_mean_free_path,
            run_capacitor_field,
            run_dipole_field,
            run_charged_droplet,
            run_image_charge,
            run_mixed_boundary,
            run_magnetic_coil,
            run_cyclotron,
            run_magnetic_mirror,
            run_frame_braking,
            run_eddy_current,
            run_multi_slit,
            run_jones,
            run_diffraction,
            run_fresnel,
            run_white_light,
            run_thin_film,
            run_newton_rings,
            run_grating,
            run_fdtd,
            run_sech2_tunneling,
            run_lensing,
            run_open_quantum,
            run_lorentz,
            run_rel_dynamics,
            run_blackbody,
            run_photoelectric,
            run_compton,
            run_bohr,
            run_debroglie,
            run_uncertainty,
            run_well_tunneling,
            run_spin,
            report_ready,
            report_stats,
            set_ui_zoom
        ])
        .setup(|app| {
            log_mark("SETUP_ENTER", None);
            let window = tauri::WebviewWindowBuilder::new(
                app,
                "main",
                tauri::WebviewUrl::App("index.html".into()),
            )
            .title("PhysSim · 大学物理交互式仿真")
            .inner_size(1600.0, 900.0)
            .min_inner_size(1280.0, 720.0)
            .maximized(true)
            .decorations(true)
            .center()
            .resizable(true)
            .visible(false)
            .initialization_script(INIT_SCRIPT.get().map(|s| s.as_str()).unwrap_or(""))
            .data_directory(std::env::var_os("PHYSSIM_WEBVIEW_DATA").map(PathBuf::from).unwrap_or_else(|| {
                std::env::temp_dir().join("physsim-webview")
            }))
            .build()?;
            log_mark("WINDOW_BUILT", None);
            window.show()?;
            log_mark("WINDOW_SHOW_OK", None);
            if !VISIBLE_LOGGED.swap(true, Ordering::Relaxed) {
                log_mark("WINDOW_VISIBLE", None);
            }
            Ok(())
        })
        .on_window_event(|_window, event| {
            if let tauri::WindowEvent::Focused(true) = event {
                if !VISIBLE_LOGGED.swap(true, Ordering::Relaxed) {
                    log_mark("WINDOW_VISIBLE", None);
                }
            }
        })
        .run(context)
        .unwrap_or_else(|e| {
            log_mark("RUN_ERROR", None);
            panic!("error while running PhysSim skeleton: {e}");
        });
}
