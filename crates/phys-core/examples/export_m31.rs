//! M3.1 verification summary (JSON on stdout) and figure CSV data.
//! cargo run -q -p phys-core --release --example export_m31 > 项目文档/data/m31_verification.json

use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::Path;

use phys_core::capacitor_field::{simulate_capacitor, CapacitorParams};
use phys_core::charged_droplet::{simulate_charged_droplet, DropletParams};
use phys_core::dipole_field::{simulate_dipole_field, DipoleParams};
use phys_core::image_charge::{simulate_image_charge, ImageParams};
use phys_core::mixed_boundary_mc::{simulate_mixed_boundary, MixedBoundaryParams};

fn create(path: &str) -> BufWriter<File> {
    if let Some(parent) = Path::new(path).parent() { fs::create_dir_all(parent).unwrap(); }
    BufWriter::new(File::create(path).unwrap())
}

fn main() {
    let out = "项目文档/data/m31";
    println!("{{");
    println!("  \"generated_by\": \"crates/phys-core/examples/export_m31.rs\",");

    // 1 capacitor field
    {
        let p = CapacitorParams::default();
        let r = simulate_capacitor(p).unwrap();
        let mut w = create(&format!("{out}/capacitor_plate.csv"));
        writeln!(w, "x_mm,y_mm,potential_v").unwrap();
        for j in 0..r.plate_ny {
            for i in 0..r.plate_nx {
                writeln!(w, "{:.6},{:.6},{:.6}", r.plate_x_mm[i], r.plate_y_mm[j], r.plate_potential_v[i + j * r.plate_nx]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/capacitor_coax.csv"));
        writeln!(w, "r_mm,z_mm,potential_v").unwrap();
        for j in 0..r.coax_nz {
            for i in 0..r.coax_nr {
                writeln!(w, "{:.6},{:.6},{:.6}", r.coax_r_mm[i], r.coax_z_mm[j], r.coax_potential_v[i + j * r.coax_nr]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/capacitor_mid.csv"));
        writeln!(w, "r_mm,e_numeric_v_m,e_analytic_v_m").unwrap();
        for i in 0..r.coax_mid_r_mm.len() {
            writeln!(w, "{:.6},{:.6},{:.6}", r.coax_mid_r_mm[i], r.coax_mid_e_r_v_m[i], r.coax_mid_e_analytic_v_m[i]).unwrap();
        }
        let mut w = create(&format!("{out}/capacitor_compare.csv"));
        writeln!(w, "case,numeric_pf_per_m,analytic_pf_per_m").unwrap();
        writeln!(w, "plate,{:.8},{:.8}", r.plate_cap_pf_per_m, r.plate_cap_analytic_pf_per_m).unwrap();
        writeln!(w, "coax,{:.8},{:.8}", r.coax_cap_pf_per_m, r.coax_cap_analytic_pf_per_m).unwrap();
        println!("  \"capacitor\": {{\"plate_cap_pf_per_m\": {:.8}, \"plate_analytic\": {:.8}, \"plate_rel_error\": {:.6}, \"plate_iters\": {}, \"plate_energy_j_per_m\": {:.9e}, \"coax_cap_pf_per_m\": {:.8}, \"coax_analytic\": {:.8}, \"coax_rel_error\": {:.6}, \"coax_iters\": {}, \"coax_energy_j_per_m\": {:.9e}}},",
            r.plate_cap_pf_per_m, r.plate_cap_analytic_pf_per_m, r.plate_rel_error, r.plate_sor_iterations, r.plate_energy_j_per_m,
            r.coax_cap_pf_per_m, r.coax_cap_analytic_pf_per_m, r.coax_rel_error, r.coax_sor_iterations, r.coax_energy_j_per_m);
    }

    // 2 dipole field
    {
        let p = DipoleParams::default();
        let r = simulate_dipole_field(p).unwrap();
        let mut w = create(&format!("{out}/dipole_lines.csv"));
        writeln!(w, "line,index,x_mm,y_mm").unwrap();
        for k in 0..r.n_lines {
            let a = r.line_offsets[k] as usize;
            let b = r.line_offsets[k + 1] as usize;
            for i in a..b { writeln!(w, "{k},{},{:.6},{:.6}", i - a, r.line_x_mm[i], r.line_y_mm[i]).unwrap(); }
        }
        let mut w = create(&format!("{out}/dipole_flux.csv"));
        writeln!(w, "radius_mm,plus_centered_vm,origin_centered_vm,expected_plus_vm,expected_origin_vm").unwrap();
        for i in 0..r.scan_radii_mm.len() {
            writeln!(w, "{:.6},{:.8},{:.8},{:.8},{:.8}", r.scan_radii_mm[i], r.flux_plus_centered_vm[i], r.flux_origin_centered_vm[i], r.expected_plus_centered_vm[i], r.expected_origin_centered_vm[i]).unwrap();
        }
        println!("  \"dipole\": {{\"charge_nc\": {:.3}, \"separation_mm\": {:.3}, \"single_plus_ratio\": {:.10}, \"single_origin_flux_over_qeps\": {:.3e}, \"gauss_samples\": {}, \"lines\": {}, \"points\": {}, \"boundary_flux\": {:.5e}}},",
            r.charge_nc, r.separation_mm, r.single_plus_flux_vm / r.expected_single_plus_vm, r.single_origin_flux_vm / r.expected_single_plus_vm, r.gauss_samples, r.n_lines, r.line_x_mm.len(), r.expected_single_plus_vm);
    }

    // 3 charged droplet
    {
        let p = DropletParams::default();
        let r = simulate_charged_droplet(p).unwrap();
        let mut w = create(&format!("{out}/droplet_trajectory.csv"));
        writeln!(w, "time_s,x_mm,y_mm").unwrap();
        for i in 0..r.time_s.len() { writeln!(w, "{:.9e},{:.6},{:.6}", r.time_s[i], r.x_mm[i], r.y_mm[i]).unwrap(); }
        let mut w = create(&format!("{out}/droplet_voltage_scan.csv"));
        writeln!(w, "voltage_v,hits_plate,hit_side,screen_y_mm,exit_y_mm,accel_m_s2").unwrap();
        for &v in &[10.0_f64, 20.0, 30.0, 35.0, 40.0, 45.0, 50.0, 55.0, 60.0, 70.0, 80.0, 100.0, 150.0, 200.0, 300.0, 400.0] {
            let rr = simulate_charged_droplet(DropletParams { voltage_v: v, ..p }).unwrap();
            writeln!(w, "{v:.2},{},{},{}, {:.6},{:.6e}", rr.hits_plate, rr.hit_side, rr.screen_y_mm.map(|x| format!("{x:.6}")).unwrap_or_else(|| "nan".into()), rr.exit_y_mm, rr.accel_m_s2).unwrap();
        }
        let mut w = create(&format!("{out}/droplet_charge_scan.csv"));
        writeln!(w, "charge_fc,hits_plate,hit_side,screen_y_mm,accel_m_s2").unwrap();
        for &q in &[1.0_f64, 2.0, 4.0, 6.0, 8.0, 10.0, 11.0, 12.0, 15.0, 20.0, 30.0, 40.0] {
            let rr = simulate_charged_droplet(DropletParams { charge_fc: q, ..p }).unwrap();
            writeln!(w, "{q:.2},{},{},{},{:.6e}", rr.hits_plate, rr.hit_side, rr.screen_y_mm.map(|x| format!("{x:.6}")).unwrap_or_else(|| "nan".into()), rr.accel_m_s2).unwrap();
        }
        println!("  \"droplet\": {{\"hits_plate\": {}, \"exit_y_mm\": {:.6}, \"exit_vy_m_s\": {:.6}, \"screen_y_mm\": {:.6}, \"accel_m_s2\": {:.6}, \"neutralizing_voltage_v\": {:.6}, \"field_v_m\": {:.3}, \"mass_kg\": {:.6e}, \"electric_force_n\": {:.6e}, \"gravity_n\": {:.6e}}},",
            r.hits_plate, r.exit_y_mm, r.exit_vy_m_s, r.screen_y_mm.unwrap_or(f64::NAN), r.accel_m_s2, r.neutralizing_voltage_v, r.field_v_m, r.mass_kg, r.electric_force_n, r.gravity_n);
    }

    // 4 image charge
    {
        let p = ImageParams::default();
        let r = simulate_image_charge(p).unwrap();
        let mut w = create(&format!("{out}/image_lines.csv"));
        writeln!(w, "line,index,x_mm,y_mm").unwrap();
        for k in 0..r.n_lines {
            let a = r.line_offsets[k] as usize;
            let b = r.line_offsets[k + 1] as usize;
            for i in a..b { writeln!(w, "{k},{},{:.6},{:.6}", i - a, r.line_x_mm[i], r.line_y_mm[i]).unwrap(); }
        }
        let mut w = create(&format!("{out}/image_surface.csv"));
        writeln!(w, "x_mm,sigma_nc_m2").unwrap();
        for i in 0..r.surface_x_mm.len() { writeln!(w, "{:.6},{:.8}", r.surface_x_mm[i], r.surface_sigma_nc_m2[i]).unwrap(); }
        let mut w = create(&format!("{out}/image_force_scan.csv"));
        writeln!(w, "height_mm,force_n,induced_disk_nc").unwrap();
        for &h in &[3.0_f64, 4.0, 5.0, 6.0, 8.0, 10.0, 12.0, 15.0, 20.0, 25.0, 30.0] {
            let rr = simulate_image_charge(ImageParams { height_mm: h, domain_mm: 120.0, n_lines: 12.0, line_steps: 300.0, surface_points: 101.0, ..p }).unwrap();
            writeln!(w, "{h:.2},{:.8e},{:.6}", rr.image_force_n, rr.induced_charge_disk_nc).unwrap();
        }
        println!("  \"image\": {{\"force_n\": {:.8e}, \"boundary_plane_max_abs_v\": {:.3e}, \"induced_disk_nc\": {:.6}, \"expected_total_nc\": {:.3}, \"lines\": {}, \"points\": {}}},",
            r.image_force_n, r.boundary_plane_max_abs_v, r.induced_charge_disk_nc, r.expected_total_image_charge_nc, r.n_lines, r.line_x_mm.len());
    }

    // 5 mixed dielectric Monte Carlo
    {
        let p = MixedBoundaryParams::default();
        let r = simulate_mixed_boundary(p).unwrap();
        let mut w = create(&format!("{out}/mixed_profile.csv"));
        writeln!(w, "y_mm,phi_mc_v,phi_analytic_v,phi_fd_v,std_error_v").unwrap();
        for i in 0..r.probe_y_mm.len() {
            writeln!(w, "{:.6},{:.6},{:.6},{:.6},{:.6}", r.probe_y_mm[i], r.probe_phi_mc_v[i], r.probe_phi_analytic_v[i], r.probe_phi_fd_v[i], r.probe_std_error_v[i]).unwrap();
        }
        let mut w = create(&format!("{out}/mixed_grid.csv"));
        writeln!(w, "x_mm,y_mm,potential_v").unwrap();
        for j in 0..r.grid_ny {
            for i in 0..r.grid_nx {
                writeln!(w, "{:.5},{:.5},{:.6}", r.grid_x_mm[i], r.grid_y_mm[j], r.phi_grid_v[i + j * r.grid_nx]).unwrap();
            }
        }
        let mut w = create(&format!("{out}/mixed_walk.csv"));
        writeln!(w, "walker,step,x_mm,y_mm").unwrap();
        let mut start = 0_usize;
        for (k, &len) in r.walk_offsets.iter().enumerate() {
            let end = (start + len as usize).min(r.walk_x_mm.len());
            for i in start..end { writeln!(w, "{k},{},{:.6},{:.6}", i - start, r.walk_x_mm[i], r.walk_y_mm[i]).unwrap(); }
            start = end;
        }
        println!("  \"mixed\": {{\"interface_y_mm\": {:.5}, \"interface_mc_v\": {:.5}, \"interface_analytic_v\": {:.5}, \"interface_fd_v\": {:.5}, \"rmse_v\": {:.5}, \"max_abs_error_v\": {:.5}, \"truncated_walkers\": {}, \"fd_iterations\": {}, \"fd_residual_v\": {:.4e}, \"cap_area_nf_m2\": {:.6}, \"e_lower_v_m\": {:.3}, \"e_upper_v_m\": {:.3}, \"walk_points\": {}}},",
            r.interface_y_mm, r.interface_phi_mc_v, r.interface_phi_analytic_v, r.interface_phi_fd_v, r.rmse_mc_v, r.max_abs_error_mc_v, r.truncated_walkers, r.fd_iterations, r.fd_residual_v, r.capacitance_area_nf_m2, r.e_lower_v_m, r.e_upper_v_m, r.walk_x_mm.len());
    }
    println!("  \"end\": true");
    println!("}}");
}
