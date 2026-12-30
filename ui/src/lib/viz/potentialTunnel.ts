import type { TunnelingResult } from "../models/types";

export type TunnelMode = "square" | "sech2" | "well" | "triangle" | "double";

export const TUNNEL_MODES: Array<{ id: TunnelMode; label: string }> = [
  { id: "square", label: "方势垒" },
  { id: "sech2", label: "sech²势垒" },
  { id: "well", label: "无限深势阱" },
  { id: "triangle", label: "三角势垒" },
  { id: "double", label: "双势垒" },
];

export interface TunnelParams { v0: number; width: number; energy: number; sigma: number; }
export interface TunnelSim extends TunnelingResult { potential_ev: number[]; mode: TunnelMode; }

const A = 0.0381; // hbar^2 / (2 m_e) in eV nm^2
const HBAR = 0.6582119569; // eV fs

export function potentialAt(mode: TunnelMode, x: number, p: TunnelParams): number {
  const w = Math.max(0.2, p.width);
  if (mode === "sech2") {
    const t = Math.exp(-Math.abs(x) / (w * 0.9));
    const s = (2 * t) / (1 + t * t);
    return p.v0 * s * s;
  }
  if (mode === "triangle") return Math.abs(x) <= w * 0.9 ? p.v0 * (1 - Math.abs(x) / (w * 0.9)) : 0;
  if (mode === "double") {
    const gap = w * 0.55, thick = w * 0.42;
    return Math.abs(x) >= gap / 2 && Math.abs(x) <= gap / 2 + thick ? p.v0 : 0;
  }
  if (mode === "well") return Math.abs(x) <= Math.max(2.4, w * 2.4) / 2 ? 0 : Math.max(2.6, p.v0 * 5);
  return Math.abs(x) <= w / 2 ? p.v0 : 0;
}

function transmissionEstimate(mode: TunnelMode, E: number, p: TunnelParams, xs: number[], vs: number[]): number {
  const w = Math.max(0.2, p.width);
  if (mode === "square") {
    if (Math.abs(E - p.v0) < 1e-9) return 1 / (1 + (p.v0 * w) ** 2 * 0.25 / A);
    if (E < p.v0) {
      const kap = Math.sqrt((p.v0 - E) / A);
      const s = Math.sinh(Math.min(40, kap * w));
      return 1 / (1 + (p.v0 * p.v0 * s * s) / Math.max(1e-12, 4 * E * (p.v0 - E)));
    }
    const k2 = Math.sqrt((E - p.v0) / A), k1 = Math.sqrt(E / A);
    const s = Math.sin(k2 * w);
    return 1 / (1 + (p.v0 * p.v0 * s * s) / Math.max(1e-12, 4 * E * (E - p.v0)));
  }
  if (mode === "well") {
    // Quasi-bound resonances of the finite computational well.
    const W = Math.max(2.4, w * 2.4);
    const gamma = 0.05 + 0.02 * Math.max(1, p.v0);
    let t = 0;
    for (let n = 1; n <= 8; n++) {
      const En = (n * n * Math.PI * Math.PI * A) / (W * W);
      if (En > 2.6 * p.v0 + 2) break;
      const u = (E - En) / gamma;
      t = Math.max(t, 1 / (1 + u * u));
    }
    return Math.max(1e-5, t);
  }
  // WKB for smooth / multi-barrier profiles.
  let integral = 0;
  const dx = xs.length > 1 ? xs[1] - xs[0] : 0.1;
  for (let i = 0; i < xs.length; i++) {
    const v = vs[i];
    if (v > E + 1e-9) integral += Math.sqrt((v - E) / A) * dx;
  }
  // smooth barrier prefactor improves above-barrier behavior
  const tWkb = Math.exp(Math.max(-26, -2 * integral));
  const u = Math.max(0, (E - p.v0) / Math.max(0.1, p.v0));
  const above = 1 / (1 + 0.16 * Math.sin(u * 7.5) ** 2);
  return Math.min(1, E >= p.v0 ? above : tWkb);
}

/** Crank-Nicolson wavepacket evolution for a family of 1-D potentials. */
export function simulatePotentialTunnel(mode: TunnelMode, p: TunnelParams): TunnelSim {
  const N = 320, xmin = -12, xmax = 12, dx = (xmax - xmin) / (N - 1);
  const xs = Array.from({ length: N }, (_, i) => xmin + i * dx);
  const vs = xs.map((x) => potentialAt(mode, x, p));
  const wellW = Math.max(2.4, p.width * 2.4);
  const sigma = mode === "well" ? Math.min(p.sigma * 0.24, wellW * 0.24) : Math.max(0.85, Math.min(2.0, p.sigma * 0.27));
  const x0 = mode === "well" ? -wellW * 0.22 : -5.4;
  const k0 = Math.sqrt(Math.max(0.02, p.energy) / A);
  let psiR = new Float64Array(N), psiI = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const x = xs[i];
    const env = Math.exp(-((x - x0) * (x - x0)) / (4 * sigma * sigma));
    psiR[i] = env * Math.cos(k0 * x);
    psiI[i] = env * Math.sin(k0 * x);
  }
  let norm = 0;
  for (let i = 0; i < N; i++) norm += (psiR[i] * psiR[i] + psiI[i] * psiI[i]) * dx;
  const inv = 1 / Math.sqrt(Math.max(1e-30, norm));
  for (let i = 0; i < N; i++) { psiR[i] *= inv; psiI[i] *= inv; }

  const dt = 0.05, nSteps = 640, stride = 1;
  const alpha = dt / (2 * HBAR);
  const Tcoef = A / (dx * dx);
  const aR = -0, aI = -alpha * Tcoef, cR = 0, cI = -alpha * Tcoef;
  const diagR = new Float64Array(N), diagI = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const D = 2 * Tcoef + vs[i];
    diagR[i] = 1; diagI[i] = alpha * D;
  }
  const cpR = new Float64Array(N), cpI = new Float64Array(N), dpR = new Float64Array(N), dpI = new Float64Array(N);
  const rhsR = new Float64Array(N), rhsI = new Float64Array(N);
  const nf = Math.floor(nSteps / stride) + 1;

  const leftIdx = mode === "well" ? -1 : 0;
  const barrierHalf = mode === "well" ? wellW / 2 : mode === "double" ? p.width * 0.7 : mode === "sech2" || mode === "triangle" ? p.width * 0.95 : p.width / 2;
  const frames: number[] = [], times: number[] = [], pL: number[] = [], pB: number[] = [], pR: number[] = [], pRacc: number[] = [];
  const snapshot = (t: number) => {
    let sl = 0, sb = 0, sr = 0;
    const off = frames.length;
    for (let i = 0; i < N; i++) {
      const pr = psiR[i] * psiR[i] + psiI[i] * psiI[i];
      frames.push(pr);
      const x = xs[i];
      if (leftIdx < 0) {
        if (Math.abs(x) < barrierHalf) sl += pr * dx; else sb += pr * dx;
      } else {
        if (x < -barrierHalf) sl += pr * dx; else if (x <= barrierHalf) sb += pr * dx; else sr += pr * dx;
      }
    }
    void off;
    times.push(t); pL.push(sl); pB.push(sb); pR.push(sr); pRacc.push(sr);
  };
  snapshot(0);
  for (let step = 1; step <= nSteps; step++) {
    // rhs = (I - i alpha H) psi
    for (let i = 0; i < N; i++) {
      const leftR = i > 0 ? psiR[i - 1] : 0, leftI = i > 0 ? psiI[i - 1] : 0;
      const rightR = i < N - 1 ? psiR[i + 1] : 0, rightI = i < N - 1 ? psiI[i + 1] : 0;
      const D = 2 * Tcoef + vs[i];
      const fR = 1, fI = -alpha * D;
      const tR = 0, tI = alpha * Tcoef;
      const d0R = fR * psiR[i] - fI * psiI[i];
      const d0I = fR * psiI[i] + fI * psiR[i];
      const sR = leftR + rightR, sI = leftI + rightI;
      rhsR[i] = d0R + (tR * sR - tI * sI);
      rhsI[i] = d0I + (tR * sI + tI * sR);
    }
    // Thomas forward
    for (let i = 0; i < N; i++) {
      let bR = diagR[i], bI = diagI[i], dR = rhsR[i], dI = rhsI[i];
      if (i > 0) {
        const mR = cpR[i - 1], mI = cpI[i - 1];
        const ar = aR * mR - aI * mI, ai = aR * mI + aI * mR;
        bR -= ar; bI -= ai;
        const dr = aR * dpR[i - 1] - aI * dpI[i - 1], di = aR * dpI[i - 1] + aI * dpR[i - 1];
        dR -= dr; dI -= di;
      }
      const den = bR * bR + bI * bI || 1e-30;
      const invR = bR / den, invI = -bI / den;
      const cr = cR, ci = cI;
      cpR[i] = cr * invR - ci * invI; cpI[i] = cr * invI + ci * invR;
      dpR[i] = dR * invR - dI * invI; dpI[i] = dR * invI + dI * invR;
    }
    // back substitution
    psiR[N - 1] = dpR[N - 1]; psiI[N - 1] = dpI[N - 1];
    for (let i = N - 2; i >= 0; i--) {
      const mR = cpR[i], mI = cpI[i];
      const nr = psiR[i + 1], ni = psiI[i + 1];
      psiR[i] = dpR[i] - (mR * nr - mI * ni);
      psiI[i] = dpI[i] - (mR * ni + mI * nr);
    }
    if (step % stride === 0) snapshot(step * dt);
  }
  // normalize stored probability arrays in case of tiny drift
  const last = pR[pR.length - 1];
  const teE = Array.from({ length: 140 }, (_, i) => (Math.max(2.5, p.v0 * 1.8) * i) / 139);
  const teLog = teE.map((E) => Math.log10(Math.max(1e-12, transmissionEstimate(mode, E, p, xs, vs))));
  const tE0 = transmissionEstimate(mode, p.energy, p, xs, vs);
  let weighted = 0;
  for (let i = Math.max(0, pR.length - 20); i < pR.length; i++) weighted += pR[i];
  weighted /= Math.min(20, pR.length);
  let normErr = 0;
  const lastFrame = frames.length / N;
  let normFinal = 0;
  for (let i = 0; i < N; i++) { const v = frames[(lastFrame - 1) * N + i]; normFinal += v * dx; }
  normErr = Math.abs(normFinal - 1);
  return {
    mode,
    t_at_e0: tE0,
    t_weighted: weighted,
    t_cn: last,
    norm_error: normErr,
    x_min: xmin, x_max: xmax, grid_n: N,
    barrier_half_nm: barrierHalf,
    frame_times_fs: times,
    frames,
    p_left: pL, p_barrier: pB, p_right: pR,
    te_energy_ev: teE, te_log10: teLog,
    potential_ev: vs,
  };
}
