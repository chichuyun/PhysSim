//! Bouncing ball with quadratic drag and event-detected table impacts (chapter 1).
//!
//! Between impacts:  dv/dt = g - k |v| v  (2-D, g along -y).
//! At y = 0 the vertical velocity is reversed with restitution e: vy+ = -e vy-,
//! while vx is unchanged except for a tangential retention factor (1 - mu_t).
//! Impact times are located by bisection within the step where y crosses zero.

use crate::DEFAULT_G;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct BounceParams {
    pub h0: f64,
    pub vx0: f64,
    pub restitution: f64,
    pub k: f64,
    pub tangential_loss: f64,
}

impl Default for BounceParams {
    fn default() -> Self {
        Self {
            h0: 1.0,
            vx0: 4.0,
            restitution: 0.85,
            k: 0.05,
            tangential_loss: 0.02,
        }
    }
}

#[derive(Debug, Clone)]
pub struct BounceResult {
    pub t: Vec<f64>,
    pub x: Vec<f64>,
    pub y: Vec<f64>,
    pub vx: Vec<f64>,
    pub vy: Vec<f64>,
    pub bounce_t: Vec<f64>,
    pub bounce_x: Vec<f64>,
    pub bounce_vy_in: Vec<f64>,
    pub bounce_vy_out: Vec<f64>,
    pub bounce_heights: Vec<f64>,
    pub n_bounces: usize,
    pub flight_time: f64,
    pub range: f64,
    pub energy0: f64,
    pub energy_end: f64,
    pub dt: f64,
    pub k: f64,
}

fn validate(p: &BounceParams) -> Result<(), String> {
    if ![p.h0, p.vx0, p.restitution, p.k, p.tangential_loss]
        .iter()
        .all(|v| v.is_finite())
    {
        return Err("参数必须为有限数".into());
    }
    if !(0.02..=5.0).contains(&p.h0) {
        return Err("初始高度超出范围 0.02-5 m".into());
    }
    if !(-10.0..=20.0).contains(&p.vx0) {
        return Err("水平速度超出范围 -10 到 20 m/s".into());
    }
    if !(0.3..=1.0).contains(&p.restitution) {
        return Err("恢复系数超出范围 0.3-1".into());
    }
    if !(0.0..=0.5).contains(&p.k) {
        return Err("阻力参数超出范围 0-0.5 1/m".into());
    }
    if !(0.0..=0.5).contains(&p.tangential_loss) {
        return Err("切向损失超出范围 0-0.5".into());
    }
    Ok(())
}

#[derive(Clone, Copy)]
struct S {
    x: f64,
    y: f64,
    vx: f64,
    vy: f64,
}

fn accel(vx: f64, vy: f64, k: f64) -> (f64, f64) {
    let sp = vx.hypot(vy);
    (-k * sp * vx, -DEFAULT_G - k * sp * vy)
}

fn rk4(s: &S, dt: f64, k: f64) -> S {
    let (ax1, ay1) = accel(s.vx, s.vy, k);
    let vx2 = s.vx + 0.5 * dt * ax1;
    let vy2 = s.vy + 0.5 * dt * ay1;
    let (ax2, ay2) = accel(vx2, vy2, k);
    let vx3 = s.vx + 0.5 * dt * ax2;
    let vy3 = s.vy + 0.5 * dt * ay2;
    let (ax3, ay3) = accel(vx3, vy3, k);
    let vx4 = s.vx + dt * ax3;
    let vy4 = s.vy + dt * ay3;
    let (ax4, ay4) = accel(vx4, vy4, k);
    S {
        x: s.x + dt * (s.vx + 2.0 * vx2 + 2.0 * vx3 + vx4) / 6.0,
        y: s.y + dt * (s.vy + 2.0 * vy2 + 2.0 * vy3 + vy4) / 6.0,
        vx: s.vx + dt * (ax1 + 2.0 * ax2 + 2.0 * ax3 + ax4) / 6.0,
        vy: s.vy + dt * (ay1 + 2.0 * ay2 + 2.0 * ay3 + ay4) / 6.0,
    }
}

/// Energy per unit mass: 1/2 v^2 + g y.
fn energy(s: &S) -> f64 {
    0.5 * (s.vx * s.vx + s.vy * s.vy) + DEFAULT_G * s.y
}

pub fn simulate_bounce(p: BounceParams) -> Result<BounceResult, String> {
    validate(&p)?;
    let dt = 1.0 / 1000.0;
    let sample_every = 5usize; // 200 Hz output
    let t_max = 12.0;
    let max_bounces = 60usize;

    let mut s = S {
        x: 0.0,
        y: p.h0,
        vx: p.vx0,
        vy: 0.0,
    };
    let mut t = 0.0;
    let e0 = energy(&s);

    let mut ts = vec![0.0];
    let mut xs = vec![0.0];
    let mut ys = vec![p.h0];
    let mut vxs = vec![p.vx0];
    let mut vys = vec![0.0];
    let mut bounce_t = Vec::new();
    let mut bounce_x = Vec::new();
    let mut bounce_vy_in = Vec::new();
    let mut bounce_vy_out = Vec::new();
    let mut bounce_heights = Vec::new();

    let mut step = 0usize;
    let mut last_bounce_t = 0.0;
    while t < t_max && bounce_t.len() < max_bounces {
        let next = rk4(&s, dt, p.k);
        if next.y <= 0.0 && next.vy < 0.0 {
            // Bisection inside [0, dt] for the exact y = 0 crossing.
            let mut lo = 0.0;
            let mut hi = dt;
            for _ in 0..48 {
                let mid = 0.5 * (lo + hi);
                let sm = rk4(&s, mid, p.k);
                if sm.y > 0.0 {
                    lo = mid;
                } else {
                    hi = mid;
                }
            }
            let tau = 0.5 * (lo + hi);
            let mut hit = rk4(&s, tau, p.k);
            hit.y = 0.0;
            t += tau;
            bounce_t.push(t);
            bounce_x.push(hit.x);
            bounce_vy_in.push(hit.vy);
            let vy_out = -p.restitution * hit.vy;
            bounce_vy_out.push(vy_out);
            let flight = t - last_bounce_t;
            if bounce_t.len() > 1 {
                // Height of the previous bounce interval from v = g_eff * (flight/2)
                // is recorded from the apex reached later; store via analytic vacuum
                // estimate corrected below when apex is crossed.
                bounce_heights.push(f64::NAN);
                let _ = flight;
            } else {
                bounce_heights.push(p.h0);
            }
            last_bounce_t = t;
            let mut bumped = hit;
            bumped.vy = vy_out;
            bumped.vx *= 1.0 - p.tangential_loss;
            ts.push(t);
            xs.push(bumped.x);
            ys.push(0.0);
            vxs.push(bumped.vx);
            vys.push(bumped.vy);
            s = bumped;
            if (vy_out.abs() < 0.05) || p.restitution >= 1.0 - 1e-9 && p.k == 0.0 && bounce_t.len() >= 3 {
                break;
            }
            continue;
        }
        step += 1;
        s = next;
        t += dt;
        if step % sample_every == 0 {
            ts.push(t);
            xs.push(s.x);
            ys.push(s.y);
            vxs.push(s.vx);
            vys.push(s.vy);
        }
        if !s.x.is_finite() || !s.y.is_finite() {
            return Err("数值发散：请检查参数".into());
        }
    }
    // Fill apex-based bounce heights for completed bounce intervals.
    for k in 1..bounce_t.len() {
        let seg_start = bounce_t[k - 1];
        let seg_end = bounce_t[k];
        let mut apex = 0.0_f64;
        for i in 0..ts.len() {
            if ts[i] >= seg_start && ts[i] <= seg_end {
                apex = apex.max(ys[i]);
            }
        }
        bounce_heights[k - 1] = apex;
    }
    if bounce_t.len() > 1 {
        let last_start = *bounce_t.last().unwrap();
        let mut apex = 0.0_f64;
        for i in 0..ts.len() {
            if ts[i] >= last_start {
                apex = apex.max(ys[i]);
            }
        }
        let last = bounce_heights.len() - 1;
        bounce_heights[last] = apex;
    }

    let end = S {
        x: s.x,
        y: s.y,
        vx: s.vx,
        vy: s.vy,
    };
    let _ = step;
    Ok(BounceResult {
        t: ts,
        x: xs,
        y: ys,
        vx: vxs,
        vy: vys,
        n_bounces: bounce_t.len(),
        bounce_t,
        bounce_x,
        bounce_vy_in,
        bounce_vy_out,
        bounce_heights,
        flight_time: t,
        range: end.x,
        energy0: e0,
        energy_end: energy(&end),
        dt: dt * sample_every as f64,
        k: p.k,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn elastic_vacuum_bounce_has_constant_interval() {
        let p = BounceParams {
            h0: 1.0,
            vx0: 0.0,
            restitution: 1.0,
            k: 0.0,
            tangential_loss: 0.0,
        };
        let r = simulate_bounce(p).unwrap();
        assert!(r.bounce_t.len() >= 2);
        let drop = (2.0 * p.h0 / DEFAULT_G).sqrt();
        assert!((r.bounce_t[0] - drop).abs() < 1e-4, "{} vs {}", r.bounce_t[0], drop);
        // Equal restitution keeps the flight interval and the energy constant.
        if r.bounce_t.len() >= 2 {
            let interval = r.bounce_t[1] - r.bounce_t[0];
            assert!((interval - 2.0 * drop).abs() < 2e-3, "interval {interval} vs {}", 2.0 * drop);
        }
        assert!((r.energy_end - r.energy0).abs() / r.energy0 < 5e-3);
    }

    #[test]
    fn restitution_reduces_bounce_heights_geometrically() {
        let p = BounceParams {
            h0: 1.0,
            vx0: 0.0,
            restitution: 0.8,
            k: 0.0,
            tangential_loss: 0.0,
        };
        let r = simulate_bounce(p).unwrap();
        assert!(r.n_bounces >= 3);
        let ratio = r.bounce_heights[1] / r.bounce_heights[0];
        assert!((ratio - 0.64).abs() < 0.02, "ratio={ratio}");
        let ratio2 = r.bounce_heights[2] / r.bounce_heights[1];
        assert!((ratio2 - 0.64).abs() < 0.03, "ratio2={ratio2}");
    }

    #[test]
    fn drag_dissipates_energy_and_impacts_lie_on_ground() {
        let p = BounceParams::default();
        let r = simulate_bounce(p).unwrap();
        assert!(r.n_bounces >= 3);
        assert!(r.energy_end < r.energy0);
        for &y in &r.bounce_heights {
            assert!(y >= 0.0 && y <= p.h0 + 1e-3);
        }
        for &x in &r.bounce_x {
            assert!(x.is_finite());
        }
        let mut e_prev = r.energy0;
        for i in 0..r.t.len() {
            let e = 0.5 * (r.vx[i] * r.vx[i] + r.vy[i] * r.vy[i]) + DEFAULT_G * r.y[i];
            // Energy may only drop at impacts; between impacts drag removes energy.
            assert!(e <= e_prev + 1e-2 * r.energy0, "energy rose at i={i}: {e} > {e_prev}");
            e_prev = e.min(e_prev);
        }
    }

    #[test]
    fn rejects_bad_params() {
        let mut p = BounceParams::default();
        p.restitution = 1.2;
        assert!(simulate_bounce(p).is_err());
        p.restitution = 0.8;
        p.h0 = -1.0;
        assert!(simulate_bounce(p).is_err());
    }
}
