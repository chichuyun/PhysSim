//! Export M1.3 result-figure data (CSV) and verification summary (JSON on stdout).
//! Run from 仿真软件/:
//!   cargo run -q -p phys-core --release --example export_m13 > 项目文档/data/m13_verification.json

use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::Path;

use phys_core::bounce::{simulate_bounce, BounceParams};
use phys_core::double_pendulum::{simulate_double_pendulum, DoublePendulumParams};
use phys_core::driven_pendulum::{simulate_driven_pendulum, DrivenPendulumParams};
use phys_core::gravity_assist::{simulate_assist, AssistParams};
use phys_core::inertial::{simulate_inertial, InertialParams};
use phys_core::kepler::{
    simulate_kepler, simulate_mercury, KeplerParams, MercuryParams,
};
use phys_core::particle_system::{simulate_particle_system, ParticleSystemParams};
use phys_core::rocket::{simulate_rocket, RocketParams};
use phys_core::rotation::{simulate_rotation, RotationParams};
use phys_core::variable_force::{simulate_variable_force, VariableForceParams};
use phys_core::{simulate, Params, DEFAULT_G};

fn create(path: &str) -> BufWriter<File> {
    let p = Path::new(path);
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent).unwrap();
    }
    BufWriter::new(File::create(p).unwrap())
}

fn launch(v0: f64, angle_deg: f64, k: f64) -> phys_core::SimResult {
    let a = angle_deg.to_radians();
    simulate(
        Params { h0: 1e-6, vx0: v0 * a.cos(), vy0: v0 * a.sin(), k, g: DEFAULT_G },
        1.0 / 240.0,
    )
    .unwrap()
}

fn main() {
    let out = "项目文档/data/m13";

    // ---------------- flagship: projectile with drag ----------------
    {
        let mut w = create(&format!("{out}/launch_traj.csv"));
        writeln!(w, "k,x_m,y_m").unwrap();
        for &k in &[0.0_f64, 0.006359, 0.02, 0.04] {
            let r = launch(50.0, 45.0, k);
            for f in &r.frames {
                if r.frames.len() <= 700 || (f.t * 240.0) as i64 % 3 == 0 || f.t >= r.impact_time - 1e-9 {
                    writeln!(w, "{k},{:.6},{:.6}", f.x, f.y).unwrap();
                }
            }
        }
        let mut w = create(&format!("{out}/launch_range.csv"));
        writeln!(w, "angle_deg,k,range_m,vacuum_m").unwrap();
        let vac = launch(50.0, 45.0, 0.0);
        let mut ang = 5.0_f64;
        while ang <= 85.001 {
            for &k in &[0.0_f64, 0.006359, 0.02] {
                let r = launch(50.0, ang, k);
                writeln!(w, "{ang:.2},{k},{:.4},{:.4}", r.impact_x, vac.impact_x).unwrap();
            }
            ang += 2.5;
        }
        let mut w = create(&format!("{out}/launch_default.csv"));
        writeln!(w, "t_s,x_m,y_m,v_m_s").unwrap();
        let r = launch(50.0, 45.0, 0.02);
        for f in &r.frames {
            if r.frames.len() <= 800 || (f.t * 240.0) as i64 % 3 == 0 || f.t >= r.impact_time - 1e-9 {
                writeln!(w, "{:.5},{:.5},{:.5},{:.5}", f.t, f.x, f.y, f.speed).unwrap();
            }
        }
        eprintln!("launch: 45deg k=0.02 range={:.3} vac={:.3}", r.impact_x, r.vacuum_range);
    }

    // ---------------- flywheel ----------------
    {
        let r = simulate_rotation(RotationParams::default()).unwrap();
        let mut w = create(&format!("{out}/rotation_time.csv"));
        writeln!(w, "t_s,omega_rad_s,theta_rad,ek_j,p_drive_w").unwrap();
        for i in 0..r.t.len() {
            writeln!(w, "{:.5},{:.6},{:.6},{:.6},{:.4}", r.t[i], r.omega[i], r.theta[i], r.ek[i], r.p_drive[i]).unwrap();
        }
        eprintln!("rotation: omega_max={:.3} t_stop={:.3} Wd={:.4} Wf={:.4} Ek={:.2e}",
            r.omega_max, r.t_stop, r.work_drive, r.work_friction, r.energy_final);
    }

    // ---------------- gravity assist ----------------
    {
        let mut w = create(&format!("{out}/assist_path.csv"));
        writeln!(w, "case,b_au,t_yr,sc_x_au,sc_y_au,planet_x_au,planet_y_au").unwrap();
        for (tag, b) in [("accel", -0.12_f64), ("decel", 0.12), ("far", -0.40)] {
            let r = simulate_assist(AssistParams { v_inf_kms: 8.0, b_au: b }).unwrap();
            for i in 0..r.t.len() {
                writeln!(w, "{tag},{b},{:.5},{:.6},{:.6},{:.6},{:.6}", r.t[i], r.sc_x[i], r.sc_y[i], r.planet_x[i], r.planet_y[i]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/assist_sweep.csv"));
        writeln!(w, "v_inf_kms,b_au,delta_v_kms,deflection_deg,patched_deg,v_inf_out_kms").unwrap();
        for &v in &[5.0_f64, 8.0, 12.0] {
            let mut b = -0.45_f64;
            while b <= 0.4501 {
                if b.abs() >= 0.05 {
                    if let Ok(r) = simulate_assist(AssistParams { v_inf_kms: v, b_au: b }) {
                        writeln!(w, "{v},{b:.3},{:.4},{:.4},{:.4},{:.4}",
                            r.delta_v_helio_kms, r.deflection_deg, r.patched_deflection_deg, r.v_inf_out_kms).unwrap();
                    }
                }
                b += 0.025;
            }
        }
        let r = simulate_assist(AssistParams::default()).unwrap();
        eprintln!("assist: vinf {:.2}->{:.2} defl {:.2}/{:.2} dv {:.2} km/s", r.v_inf_in_kms, r.v_inf_out_kms, r.deflection_deg, r.patched_deflection_deg, r.delta_v_helio_kms);
    }

    // ---------------- bouncing ball ----------------
    {
        let mut w = create(&format!("{out}/bounce_path.csv"));
        writeln!(w, "case,e,k,x_m,y_m,bounce_no").unwrap();
        for (tag, e, k) in [("default", 0.85_f64, 0.05_f64), ("elastic", 0.95, 0.0), ("lossy", 0.70, 0.12)] {
            let r = simulate_bounce(BounceParams { restitution: e, k, ..BounceParams::default() }).unwrap();
            let mut next_b = 0usize;
            for i in 0..r.t.len() {
                while next_b < r.bounce_t.len() && (r.t[i] - r.bounce_t[next_b]).abs() < 1e-9 {
                    next_b += 1;
                }
                // thin the trace for smaller CSV
                if i % 2 == 0 || next_b > 0 {
                    writeln!(w, "{tag},{e},{k},{:.5},{:.5},{next_b}", r.x[i], r.y[i]).unwrap();
                }
            }
        }
        let mut w = create(&format!("{out}/bounce_heights.csv"));
        writeln!(w, "e,n,height_m").unwrap();
        for &e in &[0.70_f64, 0.85, 0.92] {
            let r = simulate_bounce(BounceParams { restitution: e, k: 0.05, ..BounceParams::default() }).unwrap();
            for (n, h) in r.bounce_heights.iter().enumerate().take(15) {
                if h.is_finite() {
                    writeln!(w, "{e},{n},{h:.6}").unwrap();
                }
            }
        }
        let r = simulate_bounce(BounceParams::default()).unwrap();
        eprintln!("bounce: n={} t={:.3} range={:.2}", r.n_bounces, r.flight_time, r.range);
    }

    // ---------------- double pendulum ----------------
    {
        let r = simulate_double_pendulum(DoublePendulumParams::default()).unwrap();
        let r2 = simulate_double_pendulum(DoublePendulumParams { theta1_deg: 120.001, ..DoublePendulumParams::default() }).unwrap();
        let mut w = create(&format!("{out}/dp_sensitivity.csv"));
        writeln!(w, "t_s,theta1_deg_a,theta1_deg_b,omega1_a,omega1_b").unwrap();
        let n = r.t.len().min(r2.t.len());
        for i in 0..n {
            writeln!(w, "{:.5},{:.6},{:.6},{:.6},{:.6}", r.t[i], r.theta1[i].to_degrees(), r2.theta1[i].to_degrees(), r.omega1[i], r2.omega1[i]).unwrap();
        }
        let r3 = simulate_double_pendulum(DoublePendulumParams { theta1_deg: 120.0, theta2_deg: -10.0, t_end: 30.0, ..DoublePendulumParams::default() }).unwrap();
        let mut w = create(&format!("{out}/dp_energy.csv"));
        writeln!(w, "t_s,theta1_deg,theta2_deg,omega1,omega2").unwrap();
        for i in (0..r3.t.len()).step_by(4) {
            writeln!(w, "{:.5},{:.6},{:.6},{:.6},{:.6}", r3.t[i], r3.theta1[i].to_degrees(), r3.theta2[i].to_degrees(), r3.omega1[i], r3.omega2[i]).unwrap();
        }
        let mut w = create(&format!("{out}/dp_lambda.csv"));
        writeln!(w, "t_s,lambda").unwrap();
        for i in 0..r.lambda_t.len() {
            writeln!(w, "{:.4},{:.6}", r.lambda_t[i], r.lambda_series[i]).unwrap();
        }
        eprintln!("double pendulum: lambda={:.4} s^-1, Erel_max={:.2e}", r.lambda, r.energy_rel_max);
    }

    // ---------------- driven pendulum ----------------
    {
        let r = simulate_driven_pendulum(DrivenPendulumParams::default()).unwrap();
        let mut w = create(&format!("{out}/driven_wave.csv"));
        writeln!(w, "t_s,theta_rad").unwrap();
        for i in (0..r.t.len()).step_by(2) {
            writeln!(w, "{:.5},{:.6}", r.t[i], r.theta[i]).unwrap();
        }
        let mut w = create(&format!("{out}/driven_bifurcation.csv"));
        writeln!(w, "f,theta_rad").unwrap();
        for (i, &f) in r.bif_f.iter().enumerate() {
            for j in 0..r.bif_samples {
                writeln!(w, "{f:.5},{:.6}", r.bif_theta[i * r.bif_samples + j]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/driven_lyapunov.csv"));
        writeln!(w, "f,lambda").unwrap();
        for i in 0..r.lyap_f.len() {
            writeln!(w, "{:.5},{:.6}", r.lyap_f[i], r.lyap_lambda[i]).unwrap();
        }
        let mut w = create(&format!("{out}/driven_spectrum.csv"));
        writeln!(w, "freq_hz,power_db").unwrap();
        for i in 0..r.spec_freq.len() {
            writeln!(w, "{:.6},{:.4}", r.spec_freq[i], r.spec_db[i]).unwrap();
        }
        let mut w = create(&format!("{out}/driven_poincare.csv"));
        writeln!(w, "theta_rad,omega").unwrap();
        for i in 0..r.poincare_theta.len() {
            writeln!(w, "{:.6},{:.6}", r.poincare_theta[i], r.poincare_omega[i]).unwrap();
        }
        eprintln!("driven pendulum: lambda={:.4} max_theta={:.2} lyap_max={:.3}",
            r.lambda, r.max_theta, r.lyap_lambda.iter().cloned().fold(f64::MIN, f64::max));
    }

    // ---------------- inertial frames ----------------
    {
        let r = simulate_inertial(InertialParams::default()).unwrap();
        let mut w = create(&format!("{out}/inertial_cart.csv"));
        writeln!(w, "t_s,cart_x_m,theta_deg").unwrap();
        for i in (0..r.t.len()).step_by(2) {
            writeln!(w, "{:.5},{:.5},{:.5}", r.t[i], r.cart_x[i], r.cart_theta[i].to_degrees()).unwrap();
        }
        let mut w = create(&format!("{out}/inertial_turntable.csv"));
        writeln!(w, "t_s,in_x,in_y,rot_x,rot_y").unwrap();
        for i in 0..r.rot_x.len() {
            let tt = i as f64 * 4.0 / (r.rot_x.len() - 1) as f64;
            writeln!(w, "{:.5},{:.6},{:.6},{:.6},{:.6}", tt, r.turntable_ax[i], r.turntable_ay[i], r.rot_x[i], r.rot_y[i]).unwrap();
        }
        eprintln!("inertial: theta_eq={:.2} deg", r.theta_eq.to_degrees());
    }

    // ---------------- variable force ----------------
    {
        let r = simulate_variable_force(VariableForceParams::default()).unwrap();
        let mut w = create(&format!("{out}/vf_time.csv"));
        writeln!(w, "t_s,x_m,v_m_s,force_n,power_w,work_j,ke_j").unwrap();
        for i in (0..r.t.len()).step_by(2) {
            writeln!(w, "{:.5},{:.5},{:.5},{:.5},{:.5},{:.6},{:.6}",
                r.t[i], r.x[i], r.v[i], r.force[i], r.power[i], r.work[i], r.ke[i]).unwrap();
        }
        let r2 = simulate_variable_force(VariableForceParams { f0: 0.0, k: 2.0, v0: 4.0, ..VariableForceParams::default() }).unwrap();
        let mut w = create(&format!("{out}/vf_spring.csv"));
        writeln!(w, "t_s,x_m,v_m_s,power_w,work_j,ke_j").unwrap();
        for i in (0..r2.t.len()).step_by(2) {
            writeln!(w, "{:.5},{:.5},{:.5},{:.5},{:.6},{:.6}",
                r2.t[i], r2.x[i], r2.v[i], r2.power[i], r2.work[i], r2.ke[i]).unwrap();
        }
        eprintln!("variable force: work_end={:.5} residual={:.2e} pmax={:.3} pmin={:.3}", r.work_end, r.work_residual, r.p_max, r.p_min);
    }

    // ---------------- particle system ----------------
    {
        let r = simulate_particle_system(ParticleSystemParams::default()).unwrap();
        let mut w = create(&format!("{out}/ps_time.csv"));
        writeln!(w, "t_s,x1,x2,x_cm,k_cm,k_rel,k_total,pe_spring,e_total,work_ext,stretch").unwrap();
        for i in (0..r.t.len()).step_by(2) {
            writeln!(w, "{:.5},{:.5},{:.5},{:.5},{:.6},{:.6},{:.6},{:.6},{:.6},{:.6},{:.5}",
                r.t[i], r.x1[i], r.x2[i], r.x_cm[i], r.k_cm[i], r.k_rel[i], r.k_total[i], r.pe_spring[i], r.e_total[i], r.work_ext[i], r.stretch[i]).unwrap();
        }
        let r2 = simulate_particle_system(ParticleSystemParams { f_ext: 3.0, ..ParticleSystemParams::default() }).unwrap();
        let mut w = create(&format!("{out}/ps_external.csv"));
        writeln!(w, "t_s,x_cm,k_total,pe_spring,e_total,work_ext").unwrap();
        for i in (0..r2.t.len()).step_by(2) {
            writeln!(w, "{:.5},{:.5},{:.6},{:.6},{:.6},{:.6}",
                r2.t[i], r2.x_cm[i], r2.k_total[i], r2.pe_spring[i], r2.e_total[i], r2.work_ext[i]).unwrap();
        }
        eprintln!("particle system: dE={:.2e} koenig={:.2e} Wext={:.4} dE_ext={:.4}",
            r.total_energy_change, r.k_verlet, r2.work_ext_end, r2.total_energy_change);
    }

    // ---------------- rocket ----------------
    {
        let r = simulate_rocket(RocketParams::default()).unwrap();
        let mut w = create(&format!("{out}/rocket_time.csv"));
        writeln!(w, "t_s,v_m_s,h_m,m_kg,a_m_s2").unwrap();
        for i in (0..r.t.len()).step_by(4) {
            writeln!(w, "{:.4},{:.5},{:.4},{:.4},{:.5}", r.t[i], r.v[i], r.h[i], r.m[i], r.a[i]).unwrap();
        }
        let mut w = create(&format!("{out}/rocket_flow.csv"));
        writeln!(w, "mass_flow,dv_ideal,v_burn,gravity_loss,apogee_km").unwrap();
        for flow in [4.0_f64, 6.0, 8.0, 12.0, 16.0, 24.0, 32.0] {
            if let Ok(rr) = simulate_rocket(RocketParams { mass_flow: flow, ..RocketParams::default() }) {
                writeln!(w, "{flow},{:.3},{:.3},{:.3},{:.2}", rr.delta_v_ideal, rr.v_burn, rr.gravity_loss, rr.apogee / 1000.0).unwrap();
            }
        }
        let r2 = simulate_rocket(RocketParams { exhaust_speed: 3500.0, mass_flow: 6.0, ..RocketParams::default() }).unwrap();
        eprintln!("rocket: dv_ideal={:.1} v_burn={:.1} loss={:.1} apogee={:.0} m (alt exhaust: apogee={:.0} m)",
            r.delta_v_ideal, r.v_burn, r.gravity_loss, r.apogee, r2.apogee);
    }

    // ---------------- kepler / central force ----------------
    {
        let r = simulate_kepler(KeplerParams::default()).unwrap();
        let mut w = create(&format!("{out}/kepler_orbit.csv"));
        writeln!(w, "x_au,y_au").unwrap();
        for i in 0..r.x.len() {
            writeln!(w, "{:.6},{:.6}", r.x[i], r.y[i]).unwrap();
        }
        let mut w = create(&format!("{out}/kepler_drift.csv"));
        writeln!(w, "steps_per_orbit,energy_rel_max").unwrap();
        for &n in &[200u32, 400, 800, 1600] {
            let rr = simulate_kepler(KeplerParams { steps_per_orbit: n, e: 0.6, ..KeplerParams::default() }).unwrap();
            writeln!(w, "{n},{:.6e}", rr.energy_rel_max).unwrap();
        }
        let mut w = create(&format!("{out}/central_orbits.csv"));
        writeln!(w, "power,x_au,y_au").unwrap();
        for &p in &[1.5_f64, 2.0, 2.5] {
            let rr = simulate_kepler(KeplerParams { power: p, e: 0.1, steps_per_orbit: 1200, ..KeplerParams::default() }).unwrap();
            for i in 0..rr.x.len() {
                writeln!(w, "{p},{:.6},{:.6}", rr.x[i], rr.y[i]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/central_precession.csv"));
        writeln!(w, "power,precession_deg_per_orbit").unwrap();
        let mut p = 1.1_f64;
        while p <= 2.9001 {
            let rr = simulate_kepler(KeplerParams { power: p, e: 0.1, steps_per_orbit: 1200, ..KeplerParams::default() }).unwrap();
            writeln!(w, "{p:.2},{:.4}", rr.precession_deg_per_orbit).unwrap();
            p += 0.1;
        }
        eprintln!("kepler: default precession={:.4} deg/orbit Erel={:.2e}; p=1.1..2.9 done", r.precession_deg_per_orbit, r.energy_rel_max);

        // Mercury
        let m = simulate_mercury(MercuryParams::default()).unwrap();
        let mut w = create(&format!("{out}/mercury_perihelion.csv"));
        writeln!(w, "orbit,theta_rad,shift_arcsec").unwrap();
        for (k, &th) in m.perihelion_theta.iter().enumerate() {
            writeln!(w, "{k},{:.12},{}", th, (th - k as f64 * std::f64::consts::TAU) * 206264.806247).unwrap();
        }
        let mut w = create(&format!("{out}/mercury_orbit.csv"));
        writeln!(w, "case,x_au,y_au").unwrap();
        let boost = simulate_mercury(MercuryParams { gr_on: true, gr_boost: 1800.0, orbits: 6, ..MercuryParams::default() }).unwrap();
        for i in 0..boost.x.len() {
            writeln!(w, "gr1800,{:.7},{:.7}", boost.x[i], boost.y[i]).unwrap();
        }
        let newton = simulate_mercury(MercuryParams { gr_on: false, orbits: 6, ..MercuryParams::default() }).unwrap();
        for i in (0..newton.x.len()).step_by(3) {
            writeln!(w, "newton,{:.7},{:.7}", newton.x[i], newton.y[i]).unwrap();
        }
        eprintln!("mercury: {:.4} arcsec/orbit, {:.2} arcsec/century, analytic {:.2}",
            m.precession_arcsec_per_orbit, m.precession_arcsec_per_century, m.analytic_arcsec_per_century_gr1);
    }

    // ---------------- verification summary ----------------
    let rot = simulate_rotation(RotationParams::default()).unwrap();
    let b = simulate_bounce(BounceParams::default()).unwrap();
    let dp = simulate_double_pendulum(DoublePendulumParams::default()).unwrap();
    let dr = simulate_driven_pendulum(DrivenPendulumParams::default()).unwrap();
    let ine = simulate_inertial(InertialParams::default()).unwrap();
    let vf = simulate_variable_force(VariableForceParams::default()).unwrap();
    let ps = simulate_particle_system(ParticleSystemParams::default()).unwrap();
    let ps_ext = simulate_particle_system(ParticleSystemParams { f_ext: 3.0, ..ParticleSystemParams::default() }).unwrap();
    let rk = simulate_rocket(RocketParams::default()).unwrap();
    let kp = simulate_kepler(KeplerParams::default()).unwrap();
    let me = simulate_mercury(MercuryParams::default()).unwrap();
    let me_n = simulate_mercury(MercuryParams { gr_on: false, ..MercuryParams::default() }).unwrap();
    let ga = simulate_assist(AssistParams::default()).unwrap();
    let ga_dec = simulate_assist(AssistParams { b_au: 0.12, ..AssistParams::default() }).unwrap();
    let lp = launch(50.0, 45.0, 0.02);
    let lp_vac = launch(50.0, 45.0, 0.0);

    println!("{{");
    println!("  \"chapter_id\": 1,");
    println!("  \"unit_tests_phys_core\": 64,");
    println!("  \"launch\": {{\"v0_m_s\": 50, \"angle_deg\": 45, \"k\": 0.02, \"range_m\": {:.4}, \"vacuum_range_m\": {:.4}, \"flight_time_s\": {:.4}, \"impact_speed_m_s\": {:.4}}},",
        lp.impact_x, lp_vac.impact_x, lp.impact_time, lp.impact_speed);
    println!("  \"rotation\": {{\"omega_max_rad_s\": {:.4}, \"t_stop_s\": {:.4}, \"theta_total_rad\": {:.4}, \"work_drive_J\": {:.4}, \"work_friction_J\": {:.4}, \"energy_balance_abs_err\": {:.3e}, \"energy_final_J\": {:.3e}}},",
        rot.omega_max, rot.t_stop, rot.theta_total, rot.work_drive, rot.work_friction,
        (rot.work_drive - rot.work_friction - rot.energy_final).abs(), rot.energy_final);
    println!("  \"bounce\": {{\"n_bounces\": {}, \"flight_time_s\": {:.4}, \"range_m\": {:.4}, \"first_bounce_height_m\": {:.5}, \"energy0\": {:.5}, \"energy_end\": {:.5}}},",
        b.n_bounces, b.flight_time, b.range, b.bounce_heights[0], b.energy0, b.energy_end);
    println!("  \"double_pendulum\": {{\"lambda_per_s\": {:.4}, \"energy_rel_max\": {:.3e}, \"frames\": {}}},",
        dp.lambda, dp.energy_rel_max, dp.t.len());
    println!("  \"driven_pendulum\": {{\"lambda_per_s\": {:.4}, \"max_theta_rad\": {:.4}, \"lyap_max\": {:.4}, \"lyap_min\": {:.4}, \"spectrum_bins\": {}, \"bif_f_count\": {}, \"bif_samples\": {}}},",
        dr.lambda, dr.max_theta, dr.lyap_lambda.iter().cloned().fold(f64::MIN, f64::max),
        dr.lyap_lambda.iter().cloned().fold(f64::MAX, f64::min), dr.spec_freq.len(), dr.bif_f.len(), dr.bif_samples);
    println!("  \"inertial\": {{\"theta_eq_deg\": {:.4}, \"cart_theta_end_deg\": {:.4}, \"coriolis_drift_deg\": {:.3e}}},",
        ine.theta_eq.to_degrees(), ine.cart_theta.last().unwrap().to_degrees(), ine.coriolis_drift_deg);
    println!("  \"variable_force\": {{\"work_end_J\": {:.6}, \"ke_end_J\": {:.6}, \"work_residual_J\": {:.3e}, \"p_max_W\": {:.4}, \"p_min_W\": {:.4}}},",
        vf.work_end, vf.ke_end, vf.work_residual, vf.p_max, vf.p_min);
    println!("  \"particle_system\": {{\"energy_change_J\": {:.3e}, \"koenig_residual_J\": {:.3e}, \"max_stretch_m\": {:.4}, \"external_work_J\": {:.5}, \"external_energy_change_J\": {:.5}}},",
        ps.total_energy_change, ps.k_verlet, ps.stretch.iter().fold(0.0_f64, |m, a| m.max(a.abs())),
        ps_ext.work_ext_end, ps_ext.total_energy_change);
    println!("  \"rocket\": {{\"delta_v_ideal_m_s\": {:.2}, \"v_burn_m_s\": {:.2}, \"gravity_loss_m_s\": {:.2}, \"h_burn_m\": {:.1}, \"apogee_m\": {:.1}, \"t_apogee_s\": {:.1}, \"mass_ratio\": {:.3}}},",
        rk.delta_v_ideal, rk.v_burn, rk.gravity_loss, rk.h_burn, rk.apogee, rk.t_apogee, rk.mass_ratio);
    println!("  \"kepler_verlet\": {{\"precession_deg_per_orbit\": {:.5}, \"energy_rel_max\": {:.3e}, \"r_min_au\": {:.4}, \"r_max_au\": {:.4}, \"p15_precession_deg\": {:.3}, \"p25_precession_deg\": {:.3}}},",
        kp.precession_deg_per_orbit, kp.energy_rel_max, kp.r_min, kp.r_max,
        simulate_kepler(KeplerParams { power: 1.5, e: 0.1, steps_per_orbit: 1200, ..KeplerParams::default() }).unwrap().precession_deg_per_orbit,
        simulate_kepler(KeplerParams { power: 2.5, e: 0.1, steps_per_orbit: 1200, ..KeplerParams::default() }).unwrap().precession_deg_per_orbit);
    println!("  \"mercury\": {{\"precession_arcsec_per_orbit\": {:.5}, \"precession_arcsec_per_century\": {:.3}, \"analytic_gr_arcsec_per_century\": {:.3}, \"newton_arcsec_per_century\": {:.5}, \"t_orbit_yr\": {:.5}, \"orbits_per_century\": {:.2}}},",
        me.precession_arcsec_per_orbit, me.precession_arcsec_per_century, me.analytic_arcsec_per_century_gr1, me_n.precession_arcsec_per_century, me.t_orbit_yr, me.orbits_per_century);
    println!("  \"gravity_assist\": {{\"v_inf_in_kms\": {:.3}, \"v_inf_out_kms\": {:.3}, \"deflection_deg\": {:.3}, \"patched_deflection_deg\": {:.3}, \"v_helio_in_kms\": {:.3}, \"v_helio_out_kms\": {:.3}, \"delta_v_kms\": {:.3}, \"closest_au\": {:.4}, \"decel_delta_v_kms\": {:.3}}},",
        ga.v_inf_in_kms, ga.v_inf_out_kms, ga.deflection_deg, ga.patched_deflection_deg, ga.v_helio_in_kms, ga.v_helio_out_kms, ga.delta_v_helio_kms, ga.closest_approach_au, ga_dec.delta_v_helio_kms);
    println!("  \"checks\": [\"analytic\", \"convergence\", \"conservation\", \"symplectic\", \"statistics\"]");
    println!("}}");
}
