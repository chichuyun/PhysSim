//! Export M2.2 verification summary (JSON on stdout) and figure CSV data.
//! Run from the project root:
//!   cargo run -q -p phys-core --release --example export_m22 > 项目文档/data/m22_verification.json

use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::Path;

use phys_core::carnot_cycle::{simulate_carnot, CarnotParams};
use phys_core::dsmc::{simulate_dsmc, DsmcParams};
use phys_core::equipartition::{simulate_equipartition, EquipartitionParams};
use phys_core::gas_diffusion::{simulate_gas_diffusion, GasDiffusionParams};
use phys_core::hard_sphere::{simulate_hard_sphere, HardSphereParams};
use phys_core::mean_free_path::{simulate_mean_free_path, MeanFreePathParams};
use phys_core::otto_cycle::{simulate_otto, OttoParams};
use phys_core::thermal_protection::{simulate_thermal, ThermalParams};

fn create(path: &str) -> BufWriter<File> {
    let p = Path::new(path);
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent).unwrap();
    }
    BufWriter::new(File::create(p).unwrap())
}

fn main() {
    let out = "项目文档/data/m22";
    println!("{{");
    println!("  \"generated_by\": \"crates/phys-core/examples/export_m22.rs\",");

    // 1 thermal protection
    {
        let p = ThermalParams::default();
        let r = simulate_thermal(p).unwrap();
        let mut w = create(&format!("{out}/thermal_profiles.csv"));
        writeln!(w, "time_s,x_mm,temperature_k").unwrap();
        let nf = r.frame_times.len();
        for frac in [0.0_f64, 0.05, 0.15, 0.3, 0.6, 1.0] {
            let fi = ((nf as f64 - 1.0) * frac).round() as usize;
            for i in 0..r.n_cells {
                writeln!(w, "{:.2},{:.5},{:.6}", r.frame_times[fi], r.x_mm[i], r.frames[fi * r.n_cells + i]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/thermal_history.csv"));
        writeln!(w, "time_s,front_k,back_k,heat_flux_hot_w_m2").unwrap();
        for i in 0..nf {
            writeln!(w, "{:.2},{:.6},{:.6},{:.6}", r.frame_times[i], r.front_temp_k[i], r.back_temp_k[i], r.heat_flux_hot[i]).unwrap();
        }
        let mut w = create(&format!("{out}/thermal_sensitivity.csv"));
        writeln!(w, "case,ins_mm,k_ins,t_hot_k,front_k,back_k,rise_time_s").unwrap();
        for &(name, q) in &[
            ("default", p),
            ("thick20", ThermalParams { ins_mm: 20.0, ..p }),
            ("low-k", ThermalParams { k_ins: 0.01, ..p }),
            ("high-h", ThermalParams { h_hot: 500.0, ..p }),
        ] {
            let rr = simulate_thermal(q).unwrap();
            writeln!(w, "{name},{:.2},{:.3},{:.1},{:.5},{:.5},{:.4}", q.ins_mm, q.k_ins, q.t_hot_k, rr.front_temp_k.last().unwrap(), rr.back_temp_k.last().unwrap(), rr.back_rise_time_s.unwrap_or(f64::NAN)).unwrap();
        }
        println!("  \"thermal\": {{\"front_k\": {:.5}, \"back_k\": {:.5}, \"rise_s\": {:.4}, \"steady_flux_w_m2\": {:.6}, \"steady_resistance_m2k_w\": {:.6}, \"frames\": {}}},",
            r.front_temp_k.last().unwrap(), r.back_temp_k.last().unwrap(), r.back_rise_time_s.unwrap_or(f64::NAN), r.steady_heat_flux_w_m2, r.steady_resistance_m2k_w, nf);
    }

    // 2 gas diffusion
    {
        let r = simulate_gas_diffusion(GasDiffusionParams::default()).unwrap();
        let mut w = create(&format!("{out}/gas_msd.csv"));
        writeln!(w, "time_s,msd_m2,theory_m2").unwrap();
        for i in 0..r.msd_times_s.len() {
            writeln!(w, "{:.9e},{:.9e},{:.9e}", r.msd_times_s[i], r.msd_m2[i], r.theory_msd_m2[i]).unwrap();
        }
        let mut w = create(&format!("{out}/gas_hist.csv"));
        writeln!(w, "dx_um,hist_pdf_per_um,gauss_pdf_per_um").unwrap();
        for i in 0..r.hist_centers_um.len() {
            writeln!(w, "{:.6},{:.7},{:.7}", r.hist_centers_um[i], r.hist_pdf_per_um[i], r.gauss_pdf_per_um[i]).unwrap();
        }
        let mut w = create(&format!("{out}/gas_traj.csv"));
        writeln!(w, "particle,t_s,x_um,y_um").unwrap();
        for ip in 0..12.min(r.traj_particles) {
            for k in 0..r.traj_points {
                let t = r.msd_times_s[k.min(r.msd_times_s.len() - 1)];
                writeln!(w, "{ip},{t:.9e},{:.6},{:.6}", r.traj_x_um[ip * r.traj_points + k], r.traj_y_um[ip * r.traj_points + k]).unwrap();
            }
        }
        println!("  \"gas_diffusion\": {{\"d_theory\": {:.9e}, \"d_fit\": {:.9e}, \"rel_error\": {:.6}, \"r2\": {:.8}, \"lambda_nm\": {:.4}, \"vbar_m_s\": {:.5}, \"tau_s\": {:.6e}}},",
            r.d_theory, r.d_fit, r.rel_error, r.r2, r.lambda_m * 1e9, r.vbar_m_s, r.tau_s);
    }

    // 3 hard sphere MD
    {
        let p = HardSphereParams::default();
        let r = simulate_hard_sphere(p).unwrap();
        let n = r.particles;
        let nf = r.frame_times.len();
        let mut w = create(&format!("{out}/hs_snapshot.csv"));
        writeln!(w, "x_m,y_m").unwrap();
        for i in 0..n {
            let x = r.frames[((nf - 1) * n + i) * 2] as f64 * r.box_length_m;
            let y = r.frames[((nf - 1) * n + i) * 2 + 1] as f64 * r.box_length_m;
            writeln!(w, "{x:.9e},{y:.9e}").unwrap();
        }
        let mut w = create(&format!("{out}/hs_speed.csv"));
        writeln!(w, "speed_m_s,hist_pdf,theory_pdf").unwrap();
        for i in 0..r.speed_bins_m_s.len() {
            writeln!(w, "{:.6},{:.8},{:.8}", r.speed_bins_m_s[i], r.speed_hist_pdf[i], r.speed_theory_pdf[i]).unwrap();
        }
        let mut w = create(&format!("{out}/hs_pressure_scan.csv"));
        writeln!(w, "packing,pressure_ratio,temp_rel_error").unwrap();
        for &phi in &[0.02_f64, 0.04, 0.06, 0.08, 0.10, 0.12, 0.15, 0.18, 0.20] {
            let rr = simulate_hard_sphere(HardSphereParams { packing_fraction: phi, ..p }).unwrap();
            writeln!(w, "{phi:.2},{:.6},{:.3e}", rr.pressure_ratio, rr.temp_rel_error).unwrap();
        }
        println!("  \"hard_sphere\": {{\"temp_set\": {:.3}, \"temp_measured\": {:.9}, \"temp_rel_error\": {:.3e}, \"pressure_measured\": {:.6e}, \"pressure_ideal\": {:.6e}, \"pressure_ratio\": {:.6}, \"mean_speed_mc\": {:.5}, \"mean_speed_theory\": {:.5}, \"elapsed_s\": {:.6e}}},",
            r.temperature_k, r.temp_measured_k, r.temp_rel_error, r.pressure_measured_pa, r.pressure_ideal_pa, r.pressure_ratio, r.mean_speed_mc_m_s, r.mean_speed_theory_m_s, r.elapsed_s);
    }

    // 4 Otto cycle
    {
        let p = OttoParams::default();
        let r = simulate_otto(p).unwrap();
        let mut w = create(&format!("{out}/otto_pv.csv"));
        writeln!(w, "v_m3_per_mol,p_kpa").unwrap();
        for i in 0..r.pv_v.len() {
            writeln!(w, "{:.9e},{:.7}", r.pv_v[i], r.pv_p[i]).unwrap();
        }
        let mut w = create(&format!("{out}/otto_ts.csv"));
        writeln!(w, "entropy_j_per_mol_k,temperature_k").unwrap();
        for i in 0..r.ts_s.len() {
            writeln!(w, "{:.8},{:.6}", r.ts_s[i], r.ts_t[i]).unwrap();
        }
        let mut w = create(&format!("{out}/otto_ratio_scan.csv"));
        writeln!(w, "ratio,efficiency_analytic,efficiency_numeric").unwrap();
        for k in 0..=48 {
            let cr = 4.0 + 12.0 * k as f64 / 48.0;
            let rr = simulate_otto(OttoParams { compression_ratio: cr, samples: 200.0, ..p }).unwrap();
            writeln!(w, "{cr:.4},{:.8},{:.8}", rr.efficiency_analytic, rr.efficiency_numeric).unwrap();
        }
        println!("  \"otto\": {{\"work_numeric\": {:.6}, \"work_analytic\": {:.6}, \"work_rel_error\": {:.3e}, \"efficiency_numeric\": {:.9}, \"efficiency_analytic\": {:.9}, \"q_in\": {:.6}, \"entropy_sum\": {:.3e}, \"t2\": {:.6}, \"t4\": {:.6}}},",
            r.net_work_numeric, r.net_work_analytic, r.work_rel_error, r.efficiency_numeric, r.efficiency_analytic, r.q_in, r.entropy_cycle_sum, r.state_t[1], r.state_t[3]);
    }

    // 5 DSMC
    {
        let p = DsmcParams::default();
        let r = simulate_dsmc(p).unwrap();
        let n = r.particles;
        let nf = r.frame_times_s.len();
        let off = (nf - 1) * n;
        let mut w = create(&format!("{out}/dsmc_flow.csv"));
        writeln!(w, "x_m,y_m,speed_m_s").unwrap();
        for i in 0..n {
            writeln!(w, "{:.7},{:.7},{:.5}", r.frames_pos[(off + i) * 2], r.frames_pos[(off + i) * 2 + 1], r.frames_speed[off + i]).unwrap();
        }
        let mut w = create(&format!("{out}/dsmc_speed.csv"));
        writeln!(w, "speed_m_s,hist_pdf").unwrap();
        for i in 0..r.speed_bins_m_s.len() {
            writeln!(w, "{:.5},{:.8}", r.speed_bins_m_s[i], r.speed_hist_pdf[i]).unwrap();
        }
        let mut w = create(&format!("{out}/dsmc_temperature.csv"));
        writeln!(w, "time_s,temperature_k").unwrap();
        for i in 0..r.sample_times_s.len() {
            writeln!(w, "{:.8e},{:.6}", r.sample_times_s[i], r.sample_temp_k[i]).unwrap();
        }
        let mut w = create(&format!("{out}/dsmc_kn_scan.csv"));
        writeln!(w, "kn,mean_vx_m_s,collisions,temp_rel_error").unwrap();
        for &kn in &[0.1_f64, 0.2, 0.3, 0.6, 1.0, 2.0] {
            let rr = simulate_dsmc(DsmcParams { kn, ..p }).unwrap();
            writeln!(w, "{kn:.2},{:.5},{},{:.5}", rr.mean_vx_m_s, rr.collisions, rr.temp_rel_error).unwrap();
        }
        println!("  \"dsmc\": {{\"collisions\": {}, \"temp_inf\": {:.3}, \"temp_measured\": {:.4}, \"temp_rel_error\": {:.5}, \"mean_vx\": {:.4}, \"inflow\": {:.4}, \"lambda_m\": {:.5}, \"vbar\": {:.4}, \"collision_rate\": {:.4e}, \"realized_collision_rate\": {:.4e}}},",
            r.collisions, r.temp_inf_k, r.temp_measured_k, r.temp_rel_error, r.mean_vx_m_s, r.inflow_speed_m_s, r.lambda_m, r.vbar_m_s, r.collision_rate_s, r.realized_collision_rate_s);
    }

    // 6 Carnot
    {
        let p = CarnotParams::default();
        let r = simulate_carnot(p).unwrap();
        let mut w = create(&format!("{out}/carnot_pv.csv"));
        writeln!(w, "v_m3_per_mol,p_kpa").unwrap();
        for i in 0..r.pv_v.len() {
            writeln!(w, "{:.8},{:.6}", r.pv_v[i], r.pv_p[i]).unwrap();
        }
        let mut w = create(&format!("{out}/carnot_ts.csv"));
        writeln!(w, "entropy_j_per_mol_k,temperature_k").unwrap();
        for i in 0..r.ts_s.len() {
            writeln!(w, "{:.8},{:.6}", r.ts_s[i], r.ts_t[i]).unwrap();
        }
        let mut w = create(&format!("{out}/carnot_scan.csv"));
        writeln!(w, "t_cold_k,efficiency,efficiency_loss30,cop_cooling,cop_cooling_loss30").unwrap();
        for j in 0..=20 {
            let tc = 220.0 + (p.t_hot_k - 250.0 - 220.0) * j as f64 / 20.0;
            let a = simulate_carnot(CarnotParams { t_cold_k: tc, ..p }).unwrap();
            let b = simulate_carnot(CarnotParams { t_cold_k: tc, loss_fraction: 0.3, ..p }).unwrap();
            writeln!(w, "{tc:.2},{:.7},{:.7},{:.6},{:.6}", a.efficiency, b.efficiency, a.cop_cooling_rev, b.cop_cooling).unwrap();
        }
        println!("  \"carnot\": {{\"efficiency\": {:.9}, \"eta_carnot\": {:.9}, \"work\": {:.6}, \"q_hot\": {:.6}, \"q_cold\": {:.6}, \"cop_cooling\": {:.6}, \"cop_heating\": {:.6}, \"entropy_generation\": {:.3e}, \"work_input_refrigerator\": {:.6}, \"q_cold_refrigerator\": {:.6}, \"q_hot_refrigerator\": {:.6}, \"entropy_generation_refrigerator\": {:.3e}, \"work_rel_error\": {:.3e}}},",
            r.efficiency, r.efficiency_carnot, r.work_j, r.q_hot_j, r.q_cold_j, r.cop_cooling_rev, r.cop_heating_rev, r.entropy_generation_j_k, r.work_input_refrigerator_j, r.q_cold_refrigerator_j, r.q_hot_refrigerator_j, r.entropy_generation_refrigerator_j_k, r.work_rel_error);
    }

    // 7 equipartition
    {
        let p = EquipartitionParams::default();
        let r = simulate_equipartition(p).unwrap();
        let mut w = create(&format!("{out}/equip_pdf.csv"));
        writeln!(w, "energy_kt,pdf_mc,pdf_theory").unwrap();
        for i in 0..r.energy_bins_kt.len() {
            writeln!(w, "{:.6},{:.8},{:.8}", r.energy_bins_kt[i], r.pdf_mc[i], r.pdf_theory[i]).unwrap();
        }
        let mut w = create(&format!("{out}/equip_running.csv"));
        writeln!(w, "samples,running_mean_kt").unwrap();
        for i in 0..r.running_n.len() {
            writeln!(w, "{:.1},{:.8}", r.running_n[i], r.running_mean_kt[i]).unwrap();
        }
        let mut w = create(&format!("{out}/equip_capacity.csv"));
        writeln!(w, "dof,cv_molar,cp_molar,gamma").unwrap();
        for dof in 3..=10 {
            let rr = simulate_equipartition(EquipartitionParams { dof: dof as f64, molecules: 500.0, ..p }).unwrap();
            writeln!(w, "{dof},{:.6},{:.6},{:.8}", rr.cv_molar, rr.cp_molar, rr.gamma).unwrap();
        }
        println!("  \"equipartition\": {{\"dof\": {}, \"mean_theory\": {:.6}, \"mean_mc\": {:.6}, \"mean_rel_error\": {:.6}, \"variance_theory\": {:.6}, \"variance_mc\": {:.6}, \"cv\": {:.6}, \"cp\": {:.6}, \"gamma\": {:.8}}},",
            r.dof, r.mean_energy_kt_theory, r.mean_energy_kt_mc, r.mean_rel_error, r.variance_kt_theory, r.variance_kt_mc, r.cv_molar, r.cp_molar, r.gamma);
    }

    // 8 mean free path
    {
        let p = MeanFreePathParams::default();
        let r = simulate_mean_free_path(p).unwrap();
        let mut w = create(&format!("{out}/mfp_pdf.csv"));
        writeln!(w, "relative_speed_m_s,pdf_mc,pdf_theory").unwrap();
        for i in 0..r.bins_m_s.len() {
            writeln!(w, "{:.5},{:.8},{:.8}", r.bins_m_s[i], r.rel_pdf_mc[i], r.rel_pdf_theory[i]).unwrap();
        }
        let mut w = create(&format!("{out}/mfp_pressure.csv"));
        writeln!(w, "pressure_kpa,lambda_m").unwrap();
        for i in 0..r.scan_p_kpa.len() {
            writeln!(w, "{:.5},{:.8e}", r.scan_p_kpa[i], r.scan_lambda_m[i]).unwrap();
        }
        let mut w = create(&format!("{out}/mfp_diameter.csv"));
        writeln!(w, "diameter_nm,lambda_nm").unwrap();
        for j in 0..=24 {
            let d = 0.15 + 1.6 * j as f64 / 24.0;
            let rr = simulate_mean_free_path(MeanFreePathParams { diameter_nm: d, samples: 500.0, ..p }).unwrap();
            writeln!(w, "{d:.4},{:.6}", rr.mean_free_path_m * 1e9).unwrap();
        }
        println!("  \"mean_free_path\": {{\"lambda_m\": {:.6e}, \"lambda_nm\": {:.6}, \"vbar\": {:.6}, \"gbar\": {:.6}, \"gbar_mc\": {:.6}, \"g_rel_error\": {:.6}, \"lambda_mc\": {:.6e}, \"lambda_rel_error\": {:.6}, \"collision_frequency\": {:.6e}, \"number_density\": {:.6e}}},",
            r.mean_free_path_m, r.mean_free_path_m * 1e9, r.vbar_m_s, r.gbar_m_s, r.gbar_mc_m_s, r.g_rel_error, r.lambda_mc_m, r.lambda_rel_error, r.collision_frequency_s, r.number_density_m3);
    }
    println!("  \"end\": true");
    println!("}}");
}
