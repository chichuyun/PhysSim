//! M3.2 verification summary (JSON stdout) and figure CSV data.
use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::Path;
use phys_core::magnetic_field_coil::*;
use phys_core::cyclotron_motion::*;
use phys_core::magnetic_mirror::*;
use phys_core::frame_braking::*;
use phys_core::eddy_current::*;
fn create(path: &str) -> BufWriter<File> {
    if let Some(p) = Path::new(path).parent() { fs::create_dir_all(p).unwrap(); }
    BufWriter::new(File::create(path).unwrap())
}
fn main() {
    let out = "项目文档/data/m32";
    println!("{{");
    println!("  \"generated_by\": \"crates/phys-core/examples/export_m32.rs\",");
    // coil
    {
        let r = simulate_coil(CoilParams::default()).unwrap();
        let mut w = create(&format!("{out}/coil_axis.csv"));
        writeln!(w, "kind,z_mm,bz_t").unwrap();
        for i in 0..r.loop_axis_z_mm.len() { writeln!(w, "loop,{:.6},{:.9}", r.loop_axis_z_mm[i], r.loop_axis_bz_t[i]).unwrap(); }
        for i in 0..r.solenoid_axis_z_mm.len() { writeln!(w, "solenoid,{:.6},{:.9}", r.solenoid_axis_z_mm[i], r.solenoid_axis_bz_t[i]).unwrap(); }
        let mut w = create(&format!("{out}/coil_map.csv"));
        writeln!(w, "x_mm,z_mm,loop_bmag_t,solenoid_bmag_t").unwrap();
        for j in 0..r.grid_n { for i in 0..r.grid_n {
            let k = i + j * r.grid_n;
            writeln!(w, "{:.6},{:.6},{:.9},{:.9}", r.grid_x_mm[i], r.grid_z_mm[j], r.loop_bmag_t[k], r.solenoid_bmag_t[k]).unwrap();
        }}
        println!("  \"coil\": {{\"loop_center_bz_t\": {:.9}, \"loop_center_analytic_t\": {:.9}, \"loop_quadrature_rel_error\": {:.3e}, \"solenoid_center_bz_t\": {:.9}, \"solenoid_ideal_bz_t\": {:.9}, \"turns\": {}, \"grid_n\": {}}},",
            r.loop_center_bz_t, r.loop_center_analytic_t, r.loop_center_quadrature_rel_error, r.solenoid_center_bz_t, r.solenoid_ideal_bz_t, r.turns, r.grid_n);
    }
    // cyclotron
    {
        let r = simulate_cyclotron(CyclotronParams::default()).unwrap();
        let mut w = create(&format!("{out}/cyclotron_trajectory.csv"));
        writeln!(w, "time_ns,x_mm,y_mm,z_mm").unwrap();
        for i in 0..r.time_ns.len() { writeln!(w, "{:.8},{:.7},{:.7},{:.7}", r.time_ns[i], r.x_mm[i], r.y_mm[i], r.z_mm[i]).unwrap(); }
        let mut w = create(&format!("{out}/cyclotron_scan.csv"));
        writeln!(w, "v_perp_m_s,radius_mm,period_ns").unwrap();
        for i in 0..r.scan_v_perp_m_s.len() { writeln!(w, "{:.6e},{:.7},{:.7}", r.scan_v_perp_m_s[i], r.scan_radius_mm[i], r.scan_period_ns[i]).unwrap(); }
        println!("  \"cyclotron\": {{\"field_t\": {:.3}, \"v_perp\": {:.6e}, \"v_parallel\": {:.6e}, \"radius_mm\": {:.7}, \"period_ns\": {:.7}, \"pitch_mm\": {:.7}, \"omega\": {:.4e}, \"energy_ev\": {:.6}, \"energy_drift_rel\": {:.3e}, \"turns\": {}, \"steps\": {}}},",
            r.field_t, r.v_perp_m_s, r.v_parallel_m_s, r.radius_mm, r.period_ns, r.pitch_mm, r.omega_rad_s, r.energy_ev, r.energy_drift_rel, r.turns, r.x_mm.len());
    }
    // mirror
    {
        let p = MirrorParams::default();
        let r = simulate_magnetic_mirror(p).unwrap();
        let mut w = create(&format!("{out}/mirror_trajectory.csv"));
        writeln!(w, "time_us,x_mm,y_mm,z_mm").unwrap();
        for i in 0..r.time_us.len() { writeln!(w, "{:.7},{:.7},{:.7},{:.7}", r.time_us[i], r.x_mm[i], r.y_mm[i], r.z_mm[i]).unwrap(); }
        let mut w = create(&format!("{out}/mirror_axis.csv"));
        writeln!(w, "z_mm,b_t").unwrap();
        for j in 0..=200 { let z = -2.0 * p.length_mm + 4.0 * p.length_mm * j as f64 / 200.0; let b = p.b0_t * (1.0 + (p.mirror_ratio - 1.0) * (z / p.length_mm).powi(2)); writeln!(w, "{z:.5},{b:.9}").unwrap(); }
        let mut w = create(&format!("{out}/mirror_cases.csv"));
        writeln!(w, "pitch_deg,trapped,max_abs_z_mm,mirror_z_analytic_mm,mu_drift_rel").unwrap();
        for a in [10.0_f64,15.0,20.0,25.0,30.0,35.0,40.0,45.0,50.0,60.0,70.0,80.0] {
            let rr = simulate_magnetic_mirror(MirrorParams { pitch_angle_deg: a, duration_us: 20.0, ..p }).unwrap();
            writeln!(w, "{a:.1},{},{:.4},{:.4},{:.6e}", rr.trapped, rr.mirror_z_mm, rr.mirror_z_analytic_mm, rr.mu_drift_rel).unwrap();
        }
        println!("  \"mirror\": {{\"loss_cone_deg\": {:.6}, \"trapped\": {}, \"mirror_z_mm\": {:.6}, \"mirror_z_analytic_mm\": {:.6}, \"mirror_field_t\": {:.7}, \"mu_initial\": {:.7e}, \"mu_drift_rel\": {:.5}, \"energy_drift_rel\": {:.3e}, \"gyro_radius_mm\": {:.6}, \"steps\": {}}},",
            r.loss_cone_angle_deg, r.trapped, r.mirror_z_mm, r.mirror_z_analytic_mm, r.mirror_field_actual_t, r.mu_initial_j_t, r.mu_drift_rel, r.energy_drift_rel, r.gyro_radius_center_mm, r.steps);
    }
    // frame braking
    {
        let r = simulate_frame(FrameParams::default()).unwrap();
        let mut w = create(&format!("{out}/frame_series.csv"));
        writeln!(w, "time_ms,x_mm,v_m_s,current_a,force_n,flux_wb").unwrap();
        for i in 0..r.time_s.len() { writeln!(w, "{:.7},{:.6},{:.8},{:.8},{:.8},{:.9e}", r.time_s[i]*1e3, r.x_mm[i], r.velocity_m_s[i], r.current_a[i], r.force_n[i], r.flux_wb[i]).unwrap(); }
        let mut w = create(&format!("{out}/frame_energy.csv"));
        writeln!(w, "time_ms,kinetic_j,magnetic_j").unwrap();
        for i in 0..r.time_s.len() { let ke=0.5*r.mass_kg*r.velocity_m_s[i]*r.velocity_m_s[i]; let mag=0.5*r.inductance_h*r.current_a[i]*r.current_a[i]; writeln!(w, "{:.7},{:.9e},{:.9e}", r.time_s[i]*1e3, ke, mag).unwrap(); }
        println!("  \"frame\": {{\"exited_field\": {}, \"stopped\": {}, \"final_v_m_s\": {:.6}, \"final_x_mm\": {:.5}, \"max_force_n\": {:.7}, \"peak_current_a\": {:.6}, \"kinetic_initial_j\": {:.8}, \"kinetic_final_j\": {:.8}, \"magnetic_final_j\": {:.5e}, \"dissipated_j\": {:.8}, \"energy_balance_rel_error\": {:.4e}, \"duration_s\": {:.6}}},",
            r.exited_field, r.stopped, r.final_v_m_s, r.final_x_mm, r.max_force_n, r.peak_current_a, r.kinetic_initial_j, r.kinetic_final_j, r.magnetic_final_j, r.dissipated_j, r.energy_balance_rel_error, r.duration_s);
    }
    // eddy current
    {
        let p = EddyParams::default();
        let r = simulate_eddy(p).unwrap();
        let mut w = create(&format!("{out}/eddy_rl.csv"));
        writeln!(w, "time_ms,current_a,field_t").unwrap();
        for i in 0..r.rl_time_ms.len() { writeln!(w, "{:.6},{:.7},{:.9}", r.rl_time_ms[i], r.current_a[i], r.field_t[i]).unwrap(); }
        let mut w = create(&format!("{out}/eddy_profile.csv"));
        writeln!(w, "z_mm,field_amp_t,field_ratio,j_amp_a_m2,phase_lag_deg").unwrap();
        for i in 0..r.z_mm.len() { writeln!(w, "{:.6},{:.9e},{:.9e},{:.9e},{:.5}", r.z_mm[i], r.field_amp_t[i], r.field_ratio[i], r.current_density_amp_a_m2[i], r.phase_lag_deg[i]).unwrap(); }
        let mut w = create(&format!("{out}/eddy_frequency_scan.csv"));
        writeln!(w, "frequency_hz,shielding_factor,center_field_t,power_w_m2,skin_depth_mm").unwrap();
        for f in [500.0_f64,1000.0,2000.0,5000.0,10000.0,20000.0] {
            let rr = simulate_eddy(EddyParams { frequency_hz: f, ..p }).unwrap();
            writeln!(w, "{f:.1},{:.8e},{:.8e},{:.8e},{:.6}", rr.shielding_factor, rr.center_field_t, rr.power_per_area_w_m2, rr.skin_depth_mm).unwrap();
        }
        println!("  \"eddy\": {{\"current_ss_a\": {:.6}, \"time_constant_s\": {:.6}, \"b_gap_ss_t\": {:.6}, \"skin_depth_mm\": {:.6}, \"center_field_t\": {:.6e}, \"shielding_factor\": {:.9}, \"phase_lag_center_deg\": {:.6}, \"power_per_area_w_m2\": {:.7e}, \"rl_final_current_rel_error\": {:.4e}, \"frequency_hz\": {:.1}}},",
            r.current_ss_a, r.time_constant_s, r.b_gap_ss_t, r.skin_depth_mm, r.center_field_t, r.shielding_factor, r.phase_lag_center_deg, r.power_per_area_w_m2, r.rl_final_current_rel_error, r.frequency_hz);
    }
    println!("  \"end\": true");
    println!("}}");
}
