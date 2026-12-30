/**
 * Educational 3-D hard-sphere relaxation demo (precomputed in the UI layer, deterministic).
 * Start: all particles have the same speed (a non-Maxwell delta distribution) and isotropic directions.
 * Equal-mass elastic collisions redistribute only the normal velocity components; the speed
 * histogram broadens and approaches the 3-D Maxwell distribution while total kinetic energy stays fixed.
 */
export interface MaxwellRelaxation {
  frames: Float32Array;        // frame-major positions, 3 per particle, normalised to [0,1)
  vel_frames: Float32Array;    // frame-major velocities, 3 per particle, in m/s
  speed_frames: Float32Array;  // frame-major speeds in m/s
  hist_frames: Float32Array;   // frame-major normalised speed pdf on bins
  bins: number[];
  theory: number[];
  times_us: number[];
  mean_speed: number[];
  rms_speed: number[];
  collisions: number[];
  N: number;
  radius_norm: number;
  v0: number;
  sigma: number;
  theory_mean: number;
  final_mean: number;
  final_rms: number;
  final_collisions: number;
}
export function buildMaxwellRelaxation(temperatureK: number, particles: number, packing: number): MaxwellRelaxation {
  const N = Math.max(4, Math.round(particles)), KB = 1.380649e-23, M = 4.65e-26; // same monatomic mass as the Rust hard-disk model
  const sigma = Math.sqrt(KB * temperatureK / M), v0 = Math.sqrt(3) * sigma;
  const phi = Math.max(0.005, Math.min(0.28, packing));
  const radius = Math.cbrt(3 * phi / (4 * Math.PI * N)); // 3-D packing fraction; dimensionless box side 1
  const d = 2 * radius, dt = 0.025, steps = Math.max(110, Math.round(220 * Math.cbrt(200 / N))), nf = 81;
  let s = 0x9e3779b9; const rnd = () => { s = (Math.imul(s ^ (s >>> 15), 2246822507) + 1013904223) | 0; s ^= s >>> 13; s = Math.imul(s, 1597334677); return ((s >>> 0) + .5) / 4294967296; };
  const gaussian = () => { const u1 = Math.max(1e-12, rnd()), u2 = rnd(); return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); };
  const pos = new Float64Array(N * 3), vel = new Float64Array(N * 3);
  // Evenly spread lattice seed positions, then small deterministic jitter.
  const g = Math.ceil(Math.cbrt(N)), sites = g * g * g;
  for (let i = 0; i < N; i++) {
    const idx = Math.floor((i + .5) * sites / N), ix = idx % g, iy = Math.floor(idx / g) % g, iz = Math.floor(idx / (g * g));
    pos[i * 3] = (ix + .5) / g + (rnd() - .5) * .22 / g; pos[i * 3 + 1] = (iy + .5) / g + (rnd() - .5) * .22 / g; pos[i * 3 + 2] = (iz + .5) / g + (rnd() - .5) * .22 / g;
    let x = gaussian(), y = gaussian(), z = gaussian(), len = Math.hypot(x, y, z) || 1; // non-Maxwell initial condition: fixed speed v0, isotropic directions
    vel[i * 3] = v0 * x / len; vel[i * 3 + 1] = v0 * y / len; vel[i * 3 + 2] = v0 * z / len;
  }
  const frames = new Float32Array(nf * N * 3), velFrames = new Float32Array(nf * N * 3), speedFrames = new Float32Array(nf * N), histFrames = new Float32Array(nf * 46), timesUs = new Float64Array(nf), meanSpeed = new Float64Array(nf), rmsSpeed = new Float64Array(nf), collisions = new Float64Array(nf);
  const vmax = 4.5 * sigma, NB = 42, dv = vmax / NB, bins = Array.from({ length: NB }, (_, j) => (j + .5) * dv);
  const theory = bins.map(v => { const x = v / sigma; return Math.sqrt(2 / Math.PI) * x * x / sigma * Math.exp(-x * x / 2); });
  const physicalTime = (L: number) => L * 1e-3 / v0 * 1e6; // microseconds for a 1 mm box
  let collisionCount = 0, frame = 0, totalTime = 0;
  const snap = (time: number) => {
    let sum = 0, sq = 0; const hist = new Float64Array(NB);
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < 3; k++) {
        frames[(frame * N + i) * 3 + k] = pos[i * 3 + k];
        velFrames[(frame * N + i) * 3 + k] = vel[i * 3 + k];
      }
      const vx = vel[i * 3], vy = vel[i * 3 + 1], vz = vel[i * 3 + 2], sp = Math.hypot(vx, vy, vz);
      speedFrames[frame * N + i] = sp; sum += sp; sq += sp * sp; hist[Math.min(NB - 1, Math.floor(sp / dv))]++;
    }
    for (let j = 0; j < NB; j++) histFrames[frame * NB + j] = hist[j] / (N * dv);
    timesUs[frame] = physicalTime(time); meanSpeed[frame] = sum / N; rmsSpeed[frame] = Math.sqrt(sq / N); collisions[frame] = collisionCount;
    frame++;
  };
  const nc = Math.max(1, Math.floor(1 / Math.max(1e-6, d)));
  const nc3 = nc * nc * nc;
  const head = new Int32Array(nc3), next = new Int32Array(N);
  const cellOf = (i: number, out: number[]) => {
    out[0] = Math.min(nc - 1, Math.max(0, Math.floor(pos[i * 3] * nc)));
    out[1] = Math.min(nc - 1, Math.max(0, Math.floor(pos[i * 3 + 1] * nc)));
    out[2] = Math.min(nc - 1, Math.max(0, Math.floor(pos[i * 3 + 2] * nc)));
  };
  snap(0);
  const ci = [0, 0, 0];
  for (let step = 1; step <= steps; step++) {
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { let q = pos[i * 3 + k] + vel[i * 3 + k] * dt; q -= Math.floor(q); pos[i * 3 + k] = q; }
    head.fill(-1);
    for (let i = 0; i < N; i++) {
      cellOf(i, ci);
      const idx = (ci[2] * nc + ci[1]) * nc + ci[0];
      next[i] = head[idx]; head[idx] = i;
    }
    for (let i = 0; i < N; i++) {
      cellOf(i, ci);
      const cx = ci[0], cy = ci[1], cz = ci[2];
      for (let oz = -1; oz <= 1; oz++) for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const nx = (cx + ox + nc) % nc, ny = (cy + oy + nc) % nc, nz = (cz + oz + nc) % nc;
        const idx = (nz * nc + ny) * nc + nx;
        for (let j = head[idx]; j !== -1; j = next[j]) {
          if (j <= i) continue;
          let dx = pos[j * 3] - pos[i * 3], dy = pos[j * 3 + 1] - pos[i * 3 + 1], dz = pos[j * 3 + 2] - pos[i * 3 + 2];
          dx -= Math.round(dx); dy -= Math.round(dy); dz -= Math.round(dz);
          const dist = Math.hypot(dx, dy, dz); if (dist >= d || dist < 1e-12) continue;
          const ux = dx / dist, uy = dy / dist, uz = dz / dist;
          const vn = (vel[i * 3] - vel[j * 3]) * ux + (vel[i * 3 + 1] - vel[j * 3 + 1]) * uy + (vel[i * 3 + 2] - vel[j * 3 + 2]) * uz;
          if (vn > 0) {
            vel[i * 3] -= vn * ux; vel[i * 3 + 1] -= vn * uy; vel[i * 3 + 2] -= vn * uz;
            vel[j * 3] += vn * ux; vel[j * 3 + 1] += vn * uy; vel[j * 3 + 2] += vn * uz;
            collisionCount++;
          }
          const half = (d - dist) / 2;
          pos[i * 3] -= ux * half; pos[i * 3 + 1] -= uy * half; pos[i * 3 + 2] -= uz * half;
          pos[j * 3] += ux * half; pos[j * 3 + 1] += uy * half; pos[j * 3 + 2] += uz * half;
        }
      }
    }
    totalTime += dt; if (frame < nf && (step % Math.max(1, Math.floor(steps / (nf - 1))) === 0 || step === steps)) snap(totalTime);
  }
  while (frame < nf) {
    timesUs[frame] = timesUs[frame - 1]; meanSpeed[frame] = meanSpeed[frame - 1]; rmsSpeed[frame] = rmsSpeed[frame - 1]; collisions[frame] = collisions[frame - 1];
    frames.set(frames.subarray((frame - 1) * N * 3, frame * N * 3), frame * N * 3);
    velFrames.set(velFrames.subarray((frame - 1) * N * 3, frame * N * 3), frame * N * 3);
    speedFrames.set(speedFrames.subarray((frame - 1) * N, frame * N), frame * N);
    histFrames.set(histFrames.subarray((frame - 1) * NB, frame * NB), frame * NB);
    frame++;
  }
  return { frames, vel_frames: velFrames, speed_frames: speedFrames, hist_frames: histFrames, bins, theory, times_us: Array.from(timesUs), mean_speed: Array.from(meanSpeed), rms_speed: Array.from(rmsSpeed), collisions: Array.from(collisions), N, radius_norm: radius, v0, sigma, theory_mean: 2 * sigma * Math.sqrt(2 / Math.PI), final_mean: meanSpeed[nf - 1], final_rms: rmsSpeed[nf - 1], final_collisions: collisions[nf - 1] };
}
