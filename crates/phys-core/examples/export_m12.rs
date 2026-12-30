//! Export M1.2 result-figure data (CSV) and verification summary (JSON on stdout).
//! Run from the project root (仿真软件/):
//!   cargo run -q -p phys-core --release --example export_m12 > 项目文档/data/m12_verification.json

use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::Path;

use phys_core::brownian::{simulate_brownian, BrownianParams};
use phys_core::phase_shift::{simulate_phase_shift, PhaseShiftParams};
use phys_core::soliton::{simulate_soliton, SolitonParams};
use phys_core::tunneling::{
    simulate_tunneling, transmission_transfer, TunnelingParams,
};

fn create(path: &str) -> BufWriter<File> {
    let p = Path::new(path);
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent).unwrap();
    }
    BufWriter::new(File::create(p).unwrap())
}

fn main() {
    let out = "项目文档/data/m12";

    // ---------------- airdrop ----------------
    {
        let mut w = create(&format!("{out}/airdrop_traj.csv"));
        writeln!(w, "k,x_m,y_m").unwrap();
        for &k in &[0.0_f64, 0.004, 0.008, 0.015] {
            let p = phys_core::Params {
                h0: 800.0,
                vx0: 25.0,
                vy0: 0.0,
                k,
                g: phys_core::DEFAULT_G,
            };
            let r = phys_core::simulate(p, 1.0 / 240.0).unwrap();
            for f in &r.frames {
                if r.frames.len() <= 600 || (f.t * 240.0) as i64 % 4 == 0 || f.t >= r.impact_time - 1e-9 {
                    writeln!(w, "{k},{:.6},{:.6}", f.x, f.y).unwrap();
                }
            }
            writeln!(w, "{k},{:.6},0.000000", r.impact_x).unwrap();
        }
        let mut w = create(&format!("{out}/airdrop_range.csv"));
        writeln!(w, "k,range_m,vacuum_m").unwrap();
        let vac = phys_core::Params::default().vacuum_range();
        let mut k = 0.0_f64;
        while k <= 0.0300001 {
            let p = phys_core::Params {
                h0: 800.0,
                vx0: 25.0,
                vy0: 0.0,
                k,
                g: phys_core::DEFAULT_G,
            };
            let r = phys_core::simulate(p, 1.0 / 240.0).unwrap();
            writeln!(w, "{k:.4},{:.4},{vac:.4}", r.impact_x).unwrap();
            k += 0.001;
        }
    }

    // ---------------- brownian ----------------
    let brown = {
        let p = BrownianParams {
            temp_k: 300.0,
            radius_um: 0.5,
            eta_mpa_s: 0.89,
            particles: 2000,
            time_s: 4.0,
            seed: 2026,
        };
        let r = simulate_brownian(p).unwrap();
        let mut w = create(&format!("{out}/brownian_msd.csv"));
        writeln!(w, "t_s,msd_m2,theory_m2").unwrap();
        for (t, m) in r.msd_times.iter().zip(r.msd_m2.iter()) {
            writeln!(w, "{t:.6},{m:.9e},{:.9e}", 4.0 * r.d_theory * t).unwrap();
        }
        let mut w = create(&format!("{out}/brownian_paths.csv"));
        writeln!(w, "particle,x_um,y_um").unwrap();
        for ip in 0..r.trace_particles {
            for k in 0..r.trace_points {
                let base = (ip * r.trace_points + k) * 2;
                writeln!(w, "{ip},{:.5},{:.5}", r.trace_um[base], r.trace_um[base + 1]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/brownian_hist.csv"));
        writeln!(w, "center_um,pdf,gauss_pdf").unwrap();
        for i in 0..r.hist_centers_um.len() {
            writeln!(
                w,
                "{:.5},{:.5},{:.5}",
                r.hist_centers_um[i], r.hist_pdf_per_um[i], r.gauss_pdf_per_um[i]
            )
            .unwrap();
        }
        r
    };

    // ---------------- tunneling ----------------
    let tunnel = {
        let p = TunnelingParams::default();
        let r = simulate_tunneling(p).unwrap();
        let mut w = create(&format!("{out}/tunnel_te.csv"));
        writeln!(w, "energy_ev,log10_t_default,log10_t_high,log10_t_wide").unwrap();
        for i in 0..r.te_energy_ev.len() {
            let e = r.te_energy_ev[i] as f64;
            let a = transmission_transfer(e, 0.8, 0.8).max(1e-300).log10();
            let b = transmission_transfer(e, 1.0, 0.8).max(1e-300).log10();
            let c = transmission_transfer(e, 0.8, 1.2).max(1e-300).log10();
            writeln!(w, "{e:.5},{a:.6},{b:.6},{c:.6}").unwrap();
        }
        let n = r.grid_n;
        let nf = r.frames.len() / n;
        let picks = [0usize, 20, 30, 45, nf - 1];
        let mut w = create(&format!("{out}/tunnel_frames.csv"));
        writeln!(w, "frame,t_fs,x_nm,psi2").unwrap();
        for &fi in &picks {
            if fi >= nf {
                continue;
            }
            for i in 0..n {
                let x = r.x_min + i as f64 * (r.x_max - r.x_min) / (n - 1) as f64;
                writeln!(w, "{fi},{:.3},{x:.3},{:.7}", r.frame_times_fs[fi], r.frames[fi * n + i]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/tunnel_prob.csv"));
        writeln!(w, "frame,t_fs,p_left,p_barrier,p_right").unwrap();
        for i in 0..r.frame_times_fs.len() {
            writeln!(
                w,
                "{i},{:.3},{:.6},{:.6},{:.6}",
                r.frame_times_fs[i], r.p_left[i], r.p_barrier[i], r.p_right[i]
            )
            .unwrap();
        }
        r
    };

    // ---------------- phase shift ----------------
    let phase = {
        let p = PhaseShiftParams::default();
        let r = simulate_phase_shift(p).unwrap();
        let n = r.n;
        let mut w = create(&format!("{out}/phase_fringes.csv"));
        writeln!(w, "frame,iy,ix,val").unwrap();
        for fr in 0..4 {
            for iy in 0..n {
                for ix in 0..n {
                    writeln!(w, "{fr},{iy},{ix},{:.5}", r.fringe_frames[(fr * n + iy) * n + ix]).unwrap();
                }
            }
        }
        let mut w = create(&format!("{out}/phase_profile.csv"));
        writeln!(w, "index,truth_rad,retrieved_rad").unwrap();
        for i in 0..n {
            writeln!(w, "{i},{:.6},{:.6}", r.profile_truth[i], r.profile_retrieved[i]).unwrap();
        }
        let mut w = create(&format!("{out}/phase_noise_scan.csv"));
        writeln!(w, "noise,rmse_rad").unwrap();
        for i in 0..r.scan_noise.len() {
            writeln!(w, "{:.3},{:.6}", r.scan_noise[i], r.scan_rmse[i]).unwrap();
        }
        r
    };

    // ---------------- soliton ----------------
    let soliton = {
        let p = SolitonParams {
            order: 2.0,
            z_ld: 3.0,
            ..Default::default()
        };
        let r = simulate_soliton(p).unwrap();
        let mut w = create(&format!("{out}/soliton_map.csv"));
        writeln!(w, "z_ld,t_ps,power_w").unwrap();
        let cols = r.map_t_ps.len();
        for (row, z) in r.map_z_ld.iter().enumerate() {
            for c in 0..cols {
                writeln!(w, "{z:.4},{:.4},{:.5}", r.map_t_ps[c], r.map_power[row * cols + c]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/soliton_n2_peak.csv"));
        writeln!(w, "z_ld,peak_w").unwrap();
        for i in 0..r.peak_z_ld.len() {
            writeln!(w, "{:.4},{:.5}", r.peak_z_ld[i], r.peak_power[i]).unwrap();
        }
        // Fundamental soliton profile overlap (N=1, 4 L_D).
        let r1 = simulate_soliton(SolitonParams {
            order: 1.0,
            z_ld: 4.0,
            ..Default::default()
        })
        .unwrap();
        let mut w = create(&format!("{out}/soliton_n1_profiles.csv"));
        writeln!(w, "t_ps,init_w,final_w").unwrap();
        for i in 0..r1.profile_t_ps.len() {
            writeln!(
                w,
                "{:.4},{:.5},{:.5}",
                r1.profile_t_ps[i], r1.profile_init[i], r1.profile_final[i]
            )
            .unwrap();
        }
        (r, r1)
    };

    // ---------------- summary JSON ----------------
    let d_rel = (brown.d_fit - brown.d_theory).abs() / brown.d_theory;
    let peak1_rel = (soliton.1.peak_final_w - soliton.1.peak_init_w).abs() / soliton.1.peak_init_w;
    println!("{{");
    println!("  \"generated_by\": \"crates/phys-core/examples/export_m12.rs\",");
    println!("  \"airdrop\": {{\"default_range_m\": 168.33, \"vacuum_range_m\": 319.33}},");
    println!(
        "  \"brownian\": {{\"d_theory_m2_s\": {:.6e}, \"d_fit_m2_s\": {:.6e}, \"rel_error\": {:.4}, \"r2\": {:.6}, \"particles\": 2000}},",
        brown.d_theory, brown.d_fit, d_rel, brown.r2
    );
    println!(
        "  \"tunneling\": {{\"t_at_e0\": {:.6}, \"t_weighted\": {:.6}, \"t_cn\": {:.6}, \"norm_error\": {:.3e}, \"t_cn_rel_diff\": {:.4}}}, ",
        tunnel.t_at_e0,
        tunnel.t_weighted,
        tunnel.t_cn,
        tunnel.norm_error,
        (tunnel.t_cn - tunnel.t_weighted).abs() / tunnel.t_weighted
    );
    println!(
        "  \"phase_shift\": {{\"error_rms_rad\": {:.5}, \"error_max_rad\": {:.5}, \"noise\": 0.03, \"scan_noise\": {:?}, \"scan_rmse\": {:?}}},",
        phase.error_rms, phase.error_max, phase.scan_noise, phase.scan_rmse
    );
    println!(
        "  \"soliton\": {{\"n2_max_peak_w\": {:.4}, \"n2_energy_rel_err\": {:.3e}, \"n1_peak_rel_change\": {:.5}, \"n1_energy_rel_err\": {:.3e}, \"l_d_km\": {:.4}, \"p_soliton_w\": {:.4}}}",
        soliton.0.peak_power.iter().cloned().fold(0.0_f32, f32::max),
        soliton.0.energy_rel_err,
        peak1_rel,
        soliton.1.energy_rel_err,
        soliton.0.l_d_km,
        soliton.0.p_soliton_w
    );
    println!("}}");
}
