//! Export M2.1 verification summary (JSON on stdout) and figure CSV data.
//!
//! Run from the project root:
//!   cargo run -q -p phys-core --release --example export_m21 > 项目文档/data/m21_verification.json

use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::Path;

use phys_core::beats::{simulate_beats, BeatsParams};
use phys_core::coupled_pendulum::{simulate_coupled, CoupledParams};
use phys_core::damped::{simulate_damped, DampedParams};
use phys_core::guitar_string::{simulate_guitar, GuitarParams};
use phys_core::large_pendulum::{simulate_large_pendulum, LargePendulumParams};
use phys_core::lissajous::{simulate_lissajous, LissajousParams};
use phys_core::wave_fdtd::{simulate_wave_fdtd, WaveFdtdParams};

fn create(path: &str) -> BufWriter<File> {
    let p = Path::new(path);
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent).unwrap();
    }
    BufWriter::new(File::create(p).unwrap())
}

fn main() {
    let out = "项目文档/data/m21";
    println!("{{");
    println!("  \"generated_by\": \"crates/phys-core/examples/export_m21.rs\",");

    // ---------------- damped oscillator ----------------
    {
        let base = DampedParams::default();
        let r = simulate_damped(base).unwrap();
        let mut w = create(&format!("{out}/damped_waveforms.csv"));
        writeln!(w, "case,t_s,x_m,v_m_s").unwrap();
        for &(name, zeta) in &[("undamped", 0.0), ("underdamped", 0.15), ("critical", 1.0), ("overdamped", 2.0)] {
            let rr = simulate_damped(DampedParams { zeta, t_end: 8.0, ..base }).unwrap();
            for i in 0..rr.t.len() {
                writeln!(w, "{name},{:.6},{:.9},{:.9}", rr.t[i], rr.x[i], rr.v[i]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/damped_phase.csv"));
        writeln!(w, "case,t_s,x_m,v_m_s").unwrap();
        for &(name, zeta) in &[("underdamped", 0.15), ("moderate", 0.4), ("critical", 1.0), ("overdamped", 2.0)] {
            let rr = simulate_damped(DampedParams { zeta, t_end: 8.0, ..base }).unwrap();
            for i in 0..rr.t.len() {
                writeln!(w, "{name},{:.6},{:.9},{:.9}", rr.t[i], rr.x[i], rr.v[i]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/damped_energy.csv"));
        writeln!(w, "case,t_s,e_rel,dissipated_rel").unwrap();
        for &(name, zeta) in &[("undamped", 0.0), ("underdamped", 0.15)] {
            let rr = simulate_damped(DampedParams { zeta, t_end: 8.0, ..base }).unwrap();
            let e0 = rr.energy0.max(1e-300);
            for i in 0..rr.t.len() {
                writeln!(w, "{name},{:.6},{:.12},{:.12}", rr.t[i], rr.energy[i] / e0, rr.ediss[i] / e0).unwrap();
            }
        }
        println!("  \"damped\": {{");
        println!("    \"analytic_max_error\": {:.3e},", r.exact_max_err);
        println!("    \"energy_relative_residual\": {:.3e},", r.energy_rel_max);
        println!("    \"period_damped_s\": {:.9},", r.period_damped.unwrap());
        println!("    \"period_undamped_s\": {:.9}", r.period_undamped);
        println!("  }},");
    }

    // ---------------- Lissajous ----------------
    {
        let r = simulate_lissajous(LissajousParams::default()).unwrap();
        let mut w = create(&format!("{out}/lissajous_patterns.csv"));
        writeln!(w, "label,fx_hz,fy_hz,phase_deg,x,y").unwrap();
        for &(label, fx, fy, phase, ratio) in &[
            ("1:1", 1.0, 1.0, 90.0, 1.0),
            ("1:2", 1.0, 2.0, 0.0, 1.0),
            ("2:3", 1.5, 2.25, 30.0, 0.85),
            ("3:4", 1.5, 2.0, 45.0, 0.85),
        ] {
            let rr = simulate_lissajous(LissajousParams {
                fx,
                fy,
                phase_deg: phase,
                amp_ratio: ratio,
                noise: 0.0,
                duration: 4.0,
            })
            .unwrap();
            for i in 0..rr.x.len() {
                writeln!(w, "{label},{fx},{fy},{phase},{:.7},{:.7}", rr.x[i], rr.y[i]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/lissajous_spectrum.csv"));
        writeln!(w, "frequency_hz,mag_x,mag_y").unwrap();
        for i in 0..r.spec_freq.len() {
            writeln!(w, "{:.5},{:.7},{:.7}", r.spec_freq[i], r.spec_x[i], r.spec_y[i]).unwrap();
        }
        let mut w = create(&format!("{out}/lissajous_noise.csv"));
        writeln!(w, "noise,snr_x_db,snr_y_db,fx_est_hz,fy_est_hz,ratio_mismatch").unwrap();
        for j in 0..=20 {
            let noise = j as f64 * 0.01;
            let rr = simulate_lissajous(LissajousParams { noise, ..LissajousParams::default() }).unwrap();
            writeln!(
                w,
                "{noise:.2},{:.4},{:.4},{:.5},{:.5},{:.7}",
                rr.snr_x_db, rr.snr_y_db, rr.fx_est, rr.fy_est, rr.ratio_mismatch
            )
            .unwrap();
        }
        println!("  \"lissajous\": {{");
        println!("    \"fx_est_hz\": {:.6}, \"fy_est_hz\": {:.6},", r.fx_est, r.fy_est);
        println!("    \"ratio\": \"{}:{}\", \"ratio_mismatch\": {:.3e},", r.ratio_x, r.ratio_y, r.ratio_mismatch);
        println!("    \"snr_x_db\": {:.3}, \"snr_y_db\": {:.3}", r.snr_x_db, r.snr_y_db);
        println!("  }},");
    }

    // ---------------- FDTD wave ----------------
    {
        let p = WaveFdtdParams::default();
        let r = simulate_wave_fdtd(p).unwrap();
        let nf = r.frame_times.len();
        let mut w = create(&format!("{out}/wave_spacetime.csv"));
        writeln!(w, "t_s,x_m,u_m").unwrap();
        for fi in (0..nf).step_by(2) {
            let t = r.frame_times[fi];
            for xi in (0..r.n).step_by(2) {
                let x = xi as f64 * r.length / r.n as f64;
                writeln!(w, "{t:.6},{x:.6},{:.7}", r.frames[fi * r.n + xi]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/wave_snapshots.csv"));
        writeln!(w, "frame,t_s,x_m,u_m").unwrap();
        for &fi in &[0_usize, nf / 8, nf / 4, (nf * 3) / 8, nf / 2] {
            let fi = fi.min(nf - 1);
            for xi in 0..r.n {
                let x = xi as f64 * r.length / r.n as f64;
                writeln!(w, "{},{:.6},{x:.6},{:.7}", fi, r.frame_times[fi], r.frames[fi * r.n + xi]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/wave_density_scan.csv"));
        writeln!(w, "traveling,expected_density,measured_density,density_ratio").unwrap();
        for j in 0..=20 {
            let tr = j as f64 / 20.0;
            let rr = simulate_wave_fdtd(WaveFdtdParams { traveling: tr, t_end: 6.0, ..p }).unwrap();
            let measured = rr.expected_density * rr.density_ratio;
            writeln!(w, "{tr:.2},{:.9},{:.9},{:.7}", rr.expected_density, measured, rr.density_ratio).unwrap();
        }
        println!("  \"wave_fdtd\": {{");
        println!("    \"frequency_hz\": {:.6}, \"period_s\": {:.6}, \"frames\": {}, \"grid_n\": {},", r.frequency, r.period, nf, r.n);
        println!("    \"energy_rel_drift\": {:.3e}, \"density_ratio\": {:.6},", r.energy_rel_drift, r.density_ratio);
        println!("    \"traveling_theory_density\": {:.9}, \"measured_density\": {:.9}", r.traveling_theory_density, r.expected_density * r.density_ratio);
        println!("  }},");
    }

    // ---------------- beats and timbre ----------------
    {
        let r = simulate_beats(BeatsParams::default()).unwrap();
        let mut w = create(&format!("{out}/beats_waveform.csv"));
        writeln!(w, "t_s,wave,envelope").unwrap();
        for i in 0..r.t.len() {
            writeln!(w, "{:.7},{:.7},{:.7}", r.t[i], r.wave[i], r.envelope[i]).unwrap();
        }
        let mut w = create(&format!("{out}/beats_spectrum.csv"));
        writeln!(w, "case,harmonics,rolloff,frequency_hz,magnitude").unwrap();
        for &(name, h, ro, eg) in &[
            ("pure", 1.0, 1.0, 1.0),
            ("mellow", 4.0, 2.0, 1.0),
            ("bright", 8.0, 0.8, 1.0),
            ("odd", 8.0, 1.0, 0.0),
        ] {
            let rr = simulate_beats(BeatsParams { harmonics: h, rolloff: ro, even_gain: eg, ..BeatsParams::default() }).unwrap();
            for i in 0..rr.spec_freq.len() {
                writeln!(w, "{name},{h},{ro},{:.4},{:.7}", rr.spec_freq[i], rr.spec_mag[i]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/beats_timbre.csv"));
        writeln!(w, "rolloff,centroid_hz,rms").unwrap();
        for j in 0..=20 {
            let ro = 0.5 + j as f64 * 0.1;
            let rr = simulate_beats(BeatsParams { harmonics: 8.0, rolloff: ro, ..BeatsParams::default() }).unwrap();
            writeln!(w, "{ro:.2},{:.4},{:.7}", rr.spectral_centroid_hz, rr.rms).unwrap();
        }
        println!("  \"beats\": {{");
        println!("    \"beat_hz\": {:.4}, \"beat_period_s\": {:.6},", r.beat_hz, r.beat_period);
        println!("    \"peak1_hz\": {:.6}, \"peak2_hz\": {:.6}, \"beat_measured_hz\": {:.6}, \"beat_error_hz\": {:.6},", r.peak1_hz, r.peak2_hz, r.beat_measured_hz, r.beat_error_hz);
        println!("    \"parseval_rel_error\": {:.3e}, \"rms\": {:.6}, \"centroid_hz\": {:.3}, \"resolved\": {}", r.parseval_rel_error, r.rms, r.spectral_centroid_hz, r.resolved);
        println!("  }},");
    }

    // ---------------- coupled pendulums ----------------
    {
        let r = simulate_coupled(CoupledParams::default()).unwrap();
        let mut w = create(&format!("{out}/coupled_time.csv"));
        writeln!(w, "t_s,theta1_deg,theta2_deg,omega1,omega2").unwrap();
        for i in 0..r.t.len() {
            writeln!(w, "{:.6},{:.7},{:.7},{:.7},{:.7}", r.t[i], r.theta1[i].to_degrees(), r.theta2[i].to_degrees(), r.omega1[i], r.omega2[i]).unwrap();
        }
        let mut w = create(&format!("{out}/coupled_energy.csv"));
        writeln!(w, "t_s,e1,e2,e_spring,e_total,e_diss,e1_frac,e2_frac,e_spring_frac").unwrap();
        let e0 = r.e0.max(1e-300);
        for i in 0..r.t.len() {
            writeln!(w, "{:.6},{:.9e},{:.9e},{:.9e},{:.9e},{:.9e},{:.8},{:.8},{:.8}", r.t[i], r.e1[i], r.e2[i], r.e_spring[i], r.e_total[i], r.e_diss[i], r.e1[i] / e0, r.e2[i] / e0, r.e_spring[i] / e0).unwrap();
        }
        let mut w = create(&format!("{out}/coupled_scan.csv"));
        writeln!(w, "k_n_m,beat_period_s,max_e2_fraction,energy_rel_max").unwrap();
        for &k in &[0.5_f64, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0] {
            let rr = simulate_coupled(CoupledParams { k, t_end: 40.0, ..CoupledParams::default() }).unwrap();
            writeln!(w, "{k:.2},{:.6},{:.6},{:.3e}", rr.beat_period, rr.max_e2_fraction, rr.energy_rel_max).unwrap();
        }
        println!("  \"coupled\": {{");
        println!("    \"omega_sym\": {:.6}, \"omega_anti\": {:.6}, \"beat_period_s\": {:.6},", r.omega_sym, r.omega_anti, r.beat_period);
        println!("    \"max_e2_fraction\": {:.6}, \"energy_rel_max\": {:.3e}, \"e0\": {:.6}", r.max_e2_fraction, r.energy_rel_max, r.e0);
        println!("  }},");
    }

    // ---------------- guitar string ----------------
    {
        let p = GuitarParams::default();
        let r = simulate_guitar(p).unwrap();
        let mut w = create(&format!("{out}/guitar_frames.csv"));
        writeln!(w, "frame,t_s,x_m,u_m").unwrap();
        let nf = r.frame_times.len();
        for &fi in &[0_usize, nf / 10, nf / 5, (nf * 3) / 10, (nf * 2) / 5, nf / 2, nf - 1] {
            let fi = fi.min(nf - 1);
            for i in 0..=r.n_cells {
                writeln!(w, "{fi},{:.8},{:.7},{:.8}", r.frame_times[fi], i as f64 * p.length / r.n_cells as f64, r.frames[fi * (r.n_cells + 1) + i]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/guitar_dispersion.csv"));
        writeln!(w, "courant,cells,pitch_theory_cents").unwrap();
        for &courant in &[0.5_f64, 0.7, 0.9] {
            for n in 8..=128 {
                let x = std::f64::consts::PI / (2.0 * n as f64);
                let ratio = (courant * x.sin()).asin() / (courant * x);
                writeln!(w, "{courant:.2},{n},{:.8}", 1200.0 * ratio.log2()).unwrap();
            }
        }
        let mut w = create(&format!("{out}/guitar_energy.csv"));
        writeln!(w, "t_s,energy_rel").unwrap();
        let e0 = r.energy[0].max(1e-300);
        for i in 0..r.energy_t.len() {
            writeln!(w, "{:.8},{:.12}", r.energy_t[i], r.energy[i] / e0).unwrap();
        }
        let mut w = create(&format!("{out}/guitar_spectrum.csv"));
        writeln!(w, "frequency_hz,magnitude").unwrap();
        for i in 0..r.spectrum_freq.len() {
            writeln!(w, "{:.6},{:.8}", r.spectrum_freq[i], r.spectrum_mag[i]).unwrap();
        }
        println!("  \"guitar_string\": {{");
        println!("    \"f_target_hz\": {:.6}, \"f_fund_num_hz\": {:.6}, \"f_est_hz\": {:.6},", r.f_target, r.f_fund_num, r.f_est);
        println!("    \"pitch_theory_cents\": {:.6}, \"pitch_error_cents\": {:.6}, \"energy_rel_max\": {:.3e}", r.pitch_theory_cents, r.pitch_error_cents, r.energy_rel_max);
        println!("  }},");
    }

    // ---------------- large-angle pendulum ----------------
    {
        let p = LargePendulumParams::default();
        let r = simulate_large_pendulum(p).unwrap();
        let mut w = create(&format!("{out}/pendulum_waveforms.csv"));
        writeln!(w, "theta0_deg,t_s,theta_rad").unwrap();
        for &deg in &[10.0_f64, 60.0, 120.0, 170.0] {
            let rr = simulate_large_pendulum(LargePendulumParams { theta0_deg: deg, t_end: 20.0, ..p }).unwrap();
            for i in 0..rr.t.len() {
                writeln!(w, "{deg:.1},{:.6},{:.8}", rr.t[i], rr.theta[i]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/pendulum_period_scan.csv"));
        writeln!(w, "theta0_deg,period_elliptic_s,period_num_s,period_series_s,ratio_elliptic,ratio_num").unwrap();
        for deg in (3..=179).step_by(2) {
            let rr = simulate_large_pendulum(LargePendulumParams { theta0_deg: deg as f64, t_end: 20.0, ..p }).unwrap();
            writeln!(w, "{deg},{:.9},{:.9},{:.9},{:.8},{:.8}", rr.period_elliptic, rr.period_num, rr.period_series, rr.ratio_elliptic, rr.ratio_num).unwrap();
        }
        let mut w = create(&format!("{out}/pendulum_energy.csv"));
        writeln!(w, "t_s,theta_rad,energy_norm,energy_rel_error").unwrap();
        let e0 = r.energy0.max(1e-300);
        for i in 0..r.t.len() {
            let err = (r.energy_norm[i] - r.energy0).abs() / e0;
            writeln!(w, "{:.6},{:.8},{:.10},{:.3e}", r.t[i], r.theta[i], r.energy_norm[i], err).unwrap();
        }
        println!("  \"large_pendulum\": {{");
        println!("    \"period_small_s\": {:.9}, \"period_elliptic_s\": {:.9}, \"period_num_s\": {:.9},", r.period_small, r.period_elliptic, r.period_num);
        println!("    \"period_series_s\": {:.9}, \"ratio_num\": {:.8}, \"ratio_elliptic\": {:.8},", r.period_series, r.ratio_num, r.ratio_elliptic);
        println!("    \"energy_rel_max\": {:.3e}, \"theta_max_rad\": {:.9}", r.energy_rel_max, r.theta_max);
        println!("  }},");
    }
    println!("  \"end\": true");
    println!("}}");
}
