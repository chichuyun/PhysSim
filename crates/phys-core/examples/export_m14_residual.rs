//! Export M1.4 paper-vs-software comparison data (CSV).
//! Run from 仿真软件/:
//!   cargo run -q -p phys-core --release --example export_m14_residual
//!
//! Parameters follow the students' papers exactly:
//!  - projectile: Huang Ruifan, v0=50 m/s, 45 deg, k=0.00635857 1/m (Cd=0.35, d=0.074 m, m=0.145 kg);
//!  - bouncing ball: Wu Yuxuan, h0=0.3 m, vx0=4 m/s, e=0.75, k=0.13398 1/m, mu_t=0.10;
//!  - double pendulum: Cheng Bingyan, m=l=1, theta1=2.0 rad, theta2=2.5 rad, 20 s.
use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::Path;

use phys_core::bounce::{simulate_bounce, BounceParams};
use phys_core::double_pendulum::{simulate_double_pendulum, DoublePendulumParams};
use phys_core::{simulate, Params, DEFAULT_G};

fn create(path: &str) -> BufWriter<File> {
    let p = Path::new(path);
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent).unwrap();
    }
    BufWriter::new(File::create(p).unwrap())
}

fn main() {
    let out = "项目文档/data/m14";

    // ---------------- projectile: Huang Ruifan (Cd = 0.35) ----------------
    {
        let k = 0.006_358_569_989_518_096_5_f64;
        let v0 = 50.0_f64;
        let ang = 45.0_f64.to_radians();
        let r = simulate(
            Params { h0: 1e-6, vx0: v0 * ang.cos(), vy0: v0 * ang.sin(), k, g: DEFAULT_G },
            1.0 / 240.0,
        )
        .unwrap();
        let mut w = create(&format!("{out}/launch_paper_sw.csv"));
        writeln!(w, "t_s,x_m,y_m").unwrap();
        for f in &r.frames {
            writeln!(w, "{:.6},{:.6},{:.6}", f.t, f.x, f.y).unwrap();
        }
        eprintln!(
            "launch: k={k} range={:.5} m impact_t={:.5} s (paper: 122.49744 m)",
            r.impact_x, r.impact_time
        );
    }

    // ---------------- bouncing ball: Wu Yuxuan ----------------
    {
        let p = BounceParams {
            h0: 0.3,
            vx0: 4.0,
            restitution: 0.75,
            k: 0.13398,
            tangential_loss: 0.10,
        };
        let r = simulate_bounce(p).unwrap();
        let mut w = create(&format!("{out}/bounce_paper_sw.csv"));
        writeln!(w, "t_s,x_m,h_m,vx_m_s,vy_m_s").unwrap();
        for i in 0..r.t.len() {
            writeln!(w, "{:.5},{:.6},{:.6},{:.6},{:.6}", r.t[i], r.x[i], r.y[i], r.vx[i], r.vy[i]).unwrap();
        }
        let mut w = create(&format!("{out}/bounce_paper_heights.csv"));
        writeln!(w, "n,t_bounce_s,apex_m,vy_in_m_s,vy_out_m_s").unwrap();
        for n in 0..r.bounce_t.len() {
            let apex = r.bounce_heights.get(n).copied().unwrap_or(f64::NAN);
            writeln!(
                w,
                "{},{:.5},{:.6},{:.6},{:.6}",
                n + 1,
                r.bounce_t[n],
                apex,
                r.bounce_vy_in[n],
                r.bounce_vy_out[n]
            )
            .unwrap();
        }
        eprintln!(
            "bounce: t1={:.5} s, apex[1..4]={:?}, n={}",
            r.bounce_t[0],
            &r.bounce_heights[..r.bounce_heights.len().min(4)],
            r.n_bounces
        );
    }

    // ---------------- double pendulum: Cheng Bingyan ----------------
    {
        let p = DoublePendulumParams {
            m1: 1.0,
            m2: 1.0,
            l1: 1.0,
            l2: 1.0,
            theta1_deg: 2.0_f64.to_degrees(),
            theta2_deg: 2.5_f64.to_degrees(),
            t_end: 20.0,
        };
        let r = simulate_double_pendulum(p).unwrap();
        let mut w = create(&format!("{out}/dp_paper_sw.csv"));
        writeln!(w, "t_s,theta1_rad,theta2_rad,omega1_rad_s,omega2_rad_s").unwrap();
        for i in 0..r.t.len() {
            writeln!(
                w,
                "{:.3},{:.9},{:.9},{:.9},{:.9}",
                r.t[i], r.theta1[i], r.theta2[i], r.omega1[i], r.omega2[i]
            )
            .unwrap();
        }
        eprintln!(
            "double pendulum: lambda={:.4} 1/s, energy0={:.5} J, rel_drift={:.3e}, frames={}",
            r.lambda, r.energy0, r.energy_rel_max, r.t.len()
        );
    }
}
