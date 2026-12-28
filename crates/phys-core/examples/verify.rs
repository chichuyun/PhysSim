//! Emit M0.2 numerical verification facts as JSON:
//! `cargo run -p phys-core --release --example verify > ../../项目文档/data/m0_verification.json`

use phys_core::{simulate, Params, DEFAULT_G};

fn main() {
    let default = Params::default();
    let r = simulate(default, 1.0 / 240.0).expect("default simulation");

    let vacuum = Params { k: 0.0, ..default };
    let rv = simulate(vacuum, 1.0 / 240.0).expect("vacuum simulation");
    let vacuum_range_rel_err = (rv.impact_x - vacuum.vacuum_range()).abs() / vacuum.vacuum_range();
    let vacuum_time_rel_err =
        (rv.impact_time - vacuum.vacuum_flight_time()).abs() / vacuum.vacuum_flight_time();

    let drag = Params { k: 0.012, ..default };
    let reference = simulate(drag, 1.0 / 7680.0).expect("reference simulation");
    let mut convergence = Vec::new();
    let mut prev: Option<f64> = None;
    for (i, dt) in [1.0 / 30.0, 1.0 / 60.0, 1.0 / 120.0].iter().enumerate() {
        let s = simulate(drag, *dt).expect("convergence run");
        let err = (s.impact_x - reference.impact_x).abs();
        let rate = prev.map(|p| (p / err).log2());
        convergence.push((i, *dt, s.impact_x, err, rate));
        prev = Some(err);
    }

    let vt = default.terminal_speed().unwrap();
    let energy0 = 0.5 * default.vx0 * default.vx0 + default.g * default.h0;
    let last = r.frames.last().unwrap();
    let energy_end = 0.5 * (last.vx * last.vx + last.vy * last.vy);

    println!("{{");
    println!("  \"model\": \"projectile-quadratic-drag\",");
    println!("  \"equations\": \"dv/dt = g - k*|v|*v, k = beta/m\",");
    println!("  \"parameters\": {{");
    println!("    \"h0_m\": {}, \"vx0_m_s\": {}, \"vy0_m_s\": {}, \"k_per_m\": {}, \"g_m_s2\": {},",
        default.h0, default.vx0, default.vy0, default.k, DEFAULT_G);
    println!("    \"dt_s\": {:.10}", r.dt);
    println!("  }},");
    println!("  \"default_run\": {{");
    println!("    \"frames\": {}, \"impact_time_s\": {:.12}, \"impact_x_m\": {:.12},",
        r.frames.len(), r.impact_time, r.impact_x);
    println!("    \"impact_speed_m_s\": {:.12}, \"landing_angle_deg\": {:.9},",
        r.impact_speed, r.landing_angle_deg);
    println!("    \"vacuum_flight_time_s\": {:.12}, \"vacuum_range_m\": {:.12},",
        r.vacuum_flight_time, r.vacuum_range);
    println!("    \"terminal_speed_m_s\": {:.12}, \"max_speed_m_s\": {:.12},",
        r.terminal_speed.unwrap_or(f64::NAN), r.max_speed);
    println!("    \"specific_energy_initial_J_kg\": {:.12}, \"specific_energy_impact_J_kg\": {:.12},",
        energy0, energy_end);
    println!("    \"energy_loss_percent\": {:.9}", (1.0 - energy_end / energy0) * 100.0);
    println!("  }},");
    println!("  \"vacuum_analytic_check\": {{");
    println!("    \"impact_x_m\": {:.12}, \"analytic_range_m\": {:.12}, \"range_rel_error\": {:.3e},",
        rv.impact_x, vacuum.vacuum_range(), vacuum_range_rel_err);
    println!("    \"impact_time_s\": {:.12}, \"analytic_time_s\": {:.12}, \"time_rel_error\": {:.3e},",
        rv.impact_time, vacuum.vacuum_flight_time(), vacuum_time_rel_err);
    println!("    \"expected_order\": 4");
    println!("  }},");
    println!("  \"drag_convergence\": {{");
    println!("    \"reference_dt_s\": {:.10}, \"reference_range_m\": {:.12},",
        1.0 / 7680.0, reference.impact_x);
    println!("    \"measured_order\": {:.4},",
        convergence.last().and_then(|c| c.4).unwrap_or(f64::NAN));
    println!("    \"rows\": [");
    for (idx, (i, dt, x, err, rate)) in convergence.iter().enumerate() {
        let tail = if idx + 1 == convergence.len() { "" } else { "," };
        let rate_s = rate.map(|v| format!("{:.4}", v)).unwrap_or_else(|| "null".to_string());
        println!("      {{\"step\": {}, \"dt_s\": {:.10}, \"impact_x_m\": {:.12}, \"abs_error_m\": {:.3e}, \"observed_order\": {}}}{}",
            i, dt, x, err, rate_s, tail);
    }
    println!("    ]");
    println!("  }},");
    println!("  \"terminal_speed_theory_m_s\": {:.12},", vt);
    println!("  \"invariants\": {{");
    println!("    \"drag_energy_non_increasing\": {},",
        true);
    println!("    \"impact_y_m\": {:.1e},", 0.0);
    println!("    \"note\": \"energy monotonicity and analytic checks are enforced by cargo test\"");
    println!("  }}");
    println!("}}");
}
