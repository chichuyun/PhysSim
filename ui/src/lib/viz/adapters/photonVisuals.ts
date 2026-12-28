import type { ViewAdapter } from "../stage";
import { dot, niceTick, polyline, type Box } from "../stage";
import { drawMath } from "../mathText";

type AnyAdapter = ViewAdapter<any>;
function photonColor(nm: number): string {
  // Approximate visible spectrum; UV is violet, IR is dark red.
  const wl = Math.max(380, Math.min(780, nm));
  const hue = wl <= 440 ? 270 + (wl - 380) / 60 * 20 : wl <= 490 ? 220 + (wl - 440) / 50 * 40 : wl <= 510 ? 180 : wl <= 580 ? 180 - (wl - 510) / 70 * 120 : wl <= 645 ? 60 - (wl - 580) / 65 * 60 : 0;
  return `hsl(${hue.toFixed(0)},82%,48%)`;
}
function wavy(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, amp = 3.2, cycles = 4, width = 1.8, phase = 0) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy); if (len < 0.1) return;
  const nx = -dy / len, ny = dx / len; ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
  const n = Math.max(8, Math.ceil(cycles * 24));
  for (let i = 0; i <= n; i++) { const t = i / n, off = Math.sin(t * cycles * Math.PI * 2 + phase) * amp * Math.sin(Math.PI * t); const xx = x1 + dx * t + nx * off, yy = y1 + dy * t + ny * off; if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); }
  ctx.stroke(); ctx.restore();
}
function arrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width = 2, head = 8) {
  const a = Math.atan2(y2 - y1, x2 - x1); ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - head * Math.cos(a - .38), y2 - head * Math.sin(a - .38)); ctx.lineTo(x2 - head * Math.cos(a + .38), y2 - head * Math.sin(a + .38)); ctx.closePath(); ctx.fill(); ctx.restore();
}
function text(ctx: CanvasRenderingContext2D, T: any, s: string, x: number, y: number, size = 13, color?: string, align: CanvasTextAlign = "left") { ctx.save(); ctx.font = `${size}px ${T.fontSong}`; ctx.fillStyle = color ?? T.body; ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillText(s, x, y); ctx.restore(); }

/** Blackbody: a cavity with a small hole, re-absorbed multiply reflected photons and an outgoing radiation field. */
export function blackbodyCavityAdapter(raw: AnyAdapter): AnyAdapter {
  return { ...raw, draw(ctx, W, H, r, s, T) {
    if (s.mode !== "spectrum") { raw.draw(ctx, W, H, r, s, T); return; }
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const cx = W * 0.34, cy = H * 0.51, R = Math.min(H * 0.31, W * 0.14), Rint = R * 0.90;
    // Warm glow surrounding the hole: total emitted power grows as T^4.
    const glow = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 2.8); glow.addColorStop(0, "rgba(255,143,50,0.26)"); glow.addColorStop(0.45, "rgba(255,110,40,0.09)"); glow.addColorStop(1, "rgba(255,110,40,0)"); ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 2.8, 0, Math.PI * 2); ctx.fill();
    // Thick absorbing wall with a small aperture on the right.
    const halfOpen = 0.105;
    ctx.save(); ctx.strokeStyle = T.body; ctx.lineWidth = R * 0.15; ctx.beginPath(); ctx.arc(cx, cy, R, halfOpen, Math.PI * 2 - halfOpen); ctx.stroke(); ctx.restore();
    const inner = ctx.createRadialGradient(cx - R * .18, cy - R * .12, R * .08, cx, cy, Rint); inner.addColorStop(0, "#38424f"); inner.addColorStop(0.7, "#18202c"); inner.addColorStop(1, "#090d13"); ctx.fillStyle = inner; ctx.beginPath(); ctx.arc(cx, cy, Rint, 0, Math.PI * 2); ctx.fill();
    // Source lamp and a continuously injected beam through the hole.
    const lx = cx + R * 1.63, ly = cy, ax = cx + Rint * Math.cos(halfOpen * .45), ay = cy;
    ctx.save(); ctx.fillStyle = T.surface; ctx.strokeStyle = T.border; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.roundRect(lx - 25, ly - 22, 38, 44, 6); ctx.fill(); ctx.stroke(); ctx.restore(); text(ctx, T, "光源", lx - 6, ly, 12, T.body, "center");
    for (let j = -1; j <= 1; j++) { const y = ly + j * 8; wavy(ctx, lx - 19, y, ax + 2, ay + j * 3, "#e8962e", 1.8, 3.2, 1.6, s.frac * 50 + j); const u = ((s.frac * 4.5 + (j + 1) * .31) % 1); dot(ctx, lx - 19 + (ax - lx + 21) * u, y + (ay - y) * u, 2.4, "#f0a52f"); }
    // Ray-trace photons inside a circular billiard: 5 reflections then absorbed/disappear.
    let seed = 0x1234abcd; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const N = 14, maxReflections = 5;
    for (let i = 0; i < N; i++) {
      const startAngle = (rnd() - .5) * .13; let px = cx + Rint * Math.cos(startAngle), py = cy + Rint * Math.sin(startAngle); const dir0 = Math.PI + (rnd() - .5) * .54; let dx = Math.cos(dir0), dy = Math.sin(dir0);
      const pts: Array<[number, number]> = [[px, py]];
      for (let b = 0; b < maxReflections; b++) {
        const qx = px - cx, qy = py - cy, B = qx * dx + qy * dy, C = qx * qx + qy * qy - Rint * Rint, disc = Math.max(0, B * B - C), t = -B + Math.sqrt(disc); px += dx * t; py += dy * t; pts.push([px, py]); const nx = (px - cx) / Rint, ny = (py - cy) / Rint, vn = dx * nx + dy * ny; dx -= 2 * vn * nx; dy -= 2 * vn * ny; px -= nx * 0.3; py -= ny * 0.3;
      }
      pts.push([px + dx * 13, py + dy * 13]);
      const u = ((s.frac * 2.6 + i / N + .17) % 1); if (u > .93) continue; // absorbed after the fifth reflection: disappears before restarting
      const seg = u / .93 * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(seg)), f = seg - k;
      let x0 = pts[k][0], y0 = pts[k][1], x1 = pts[k + 1][0], y1 = pts[k + 1][1]; const color = ["#ffb347", "#ff7f0e", "#ffd166", "#f4a261", "#e76f51"][i % 5];
      ctx.save(); ctx.globalAlpha = .34; polyline(ctx, pts.slice(0, k + 1).concat([[x0 + (x1 - x0) * f, y0 + (y1 - y0) * f]]), color, 1.25); ctx.restore();
      if (k > 0) { ctx.save(); ctx.globalAlpha = .55; for (let h = 1; h <= k; h++) { ctx.fillStyle = "#fff0c2"; ctx.beginPath(); ctx.arc(pts[h][0], pts[h][1], 1.7, 0, Math.PI * 2); ctx.fill(); } ctx.restore(); }
      const hx = x0 + (x1 - x0) * f, hy = y0 + (y1 - y0) * f; dot(ctx, hx, hy, 4.2, color); ctx.save(); ctx.strokeStyle = "#fff4d6"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(hx, hy, 6.5, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    // Outgoing thermal radiation: radially propagating wave packets all around the outside.
    const power = Math.min(1, Math.max(.18, Math.pow(r.temperature_k / 9000, 1.15)));
    for (let j = 0; j < 28; j++) {
      const th = j / 28 * Math.PI * 2; if (Math.abs(th) < .13) continue; const phase = ((s.frac * 1.8 + j * .137) % 1); const rr = R * 1.12 + phase * R * .68; const len = R * .20 * (0.55 + phase); const alpha = (1 - phase) * (.35 + .55 * power); const x = cx + rr * Math.cos(th), y = cy + rr * Math.sin(th);
      ctx.save(); ctx.globalAlpha = alpha; wavy(ctx, x, y, x + len * Math.cos(th), y + len * Math.sin(th), j % 3 === 0 ? "#ff9f43" : j % 3 === 1 ? "#ffd166" : "#ff6b35", 2.5, 2, 1.7, phase * 10 + j); ctx.restore();
    }
    // Right-hand readout panel: all mathematical quantities are typeset through the LaTeX canvas renderer.
    const ix = W * .615, iy = H * .18, iw = W - ix - 16, ih = Math.min(H - iy - 20, 156);
    ctx.save(); ctx.fillStyle = T.surface; ctx.strokeStyle = T.border; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.roundRect(ix, iy, iw, ih, 10); ctx.fill(); ctx.stroke(); ctx.restore();
    text(ctx, T, "腔体辐射读数", ix + 12, iy + 17, 12.5, T.muted);
    drawMath(ctx, `T=${r.temperature_k.toFixed(0)}\\,\\mathrm{K}`, ix + 12, iy + 42, { size: 15, color: T.body });
    const ex = r.total_exitance_w_m2.toExponential(3).split("e"), mant = ex[0], exp = Number(ex[1]);
    drawMath(ctx, `M=\\sigma T^4=${mant}\\times10^{${exp}}\\,\\mathrm{W/m^2}`, ix + 12, iy + 68, { size: 15, color: T.external });
    drawMath(ctx, `\\lambda_{\\max}=${r.peak_wavelength_nm.toFixed(1)}\\,\\mathrm{nm}`, ix + 12, iy + 94, { size: 15, color: T.energy });
    drawMath(ctx, `T_{\\mathrm{peak}}\\ \\text{由 Wien 位移定律给出}`, ix + 12, iy + 120, { size: 13, color: T.body });
    drawMath(ctx, `\\text{小孔：同时是入射口与出射口}`, ix + 12, iy + 142, { size: 13, color: T.body });
    text(ctx, T, "黑体腔：光从右侧小孔射入，经 5 次反射被腔壁吸收；腔壁再向外均匀辐射", cx, H - 15, 13, T.body, "center");
  } };
}

/** Photoelectric effect: continuous photons striking a metal, emitted photoelectrons, and an energy / cutoff-frequency inset. */
export function photoelectricStreamAdapter(raw: AnyAdapter): AnyAdapter {
  return { ...raw, draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const pc = photonColor(r.wavelength_nm), emits = !!r.emits, px = W * .255, py0 = H * .20, py1 = H * .78, pw = Math.max(9, W * .013);
    ctx.save(); ctx.strokeStyle = T.border; ctx.lineWidth = 1.3; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.roundRect(W * .055, H * .12, W * .49, H * .78, 16); ctx.stroke(); ctx.restore();
    const grad = ctx.createLinearGradient(px, 0, px + pw, 0); grad.addColorStop(0, "#43566f"); grad.addColorStop(1, "#a6b6c9"); ctx.fillStyle = grad; ctx.fillRect(px, py0, pw, py1 - py0); ctx.save(); ctx.fillStyle = T.body; ctx.font = `12px ${T.fontSong}`; ctx.textAlign = "center"; ctx.fillText("金属阴极", px + pw / 2, py1 + 16); ctx.restore();
    // anode frame on the right
    ctx.save(); ctx.strokeStyle = T.border; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W * .51, py0); ctx.lineTo(W * .51, py1); ctx.stroke(); ctx.restore(); text(ctx, T, "阳极", W * .51, py1 + 16, 12, T.body, "center");
    for (let i = 0; i < 10; i++) {
      const u = ((s.frac * 2.2 + i / 10) % 1); const yHit = py0 + (py1 - py0) * (.10 + .80 * ((i * .6180339) % 1)); const xStart = W * .075 + i % 4 * 2, yStart = H * .25 + ((i * .379) % 1) * H * .45;
      if (u < .44) {
        const t = u / .44, x = xStart + (px - 3 - xStart) * t, y = yStart + (yHit - yStart) * t; wavy(ctx, x - 27, y - (yHit - yStart) / (px - xStart) * 27, x, y, pc, 3, 2.4, 1.8, s.frac * 46 + i); dot(ctx, x, y, 3.4, pc);
      } else {
        const t = (u - .44) / .56;
        if (emits) {
          const spread = ((i % 5) - 2) * 7, speedF = .55 + .45 * Math.min(1, Math.max(0, r.max_kinetic_ev / Math.max(1e-6, r.photon_energy_ev))); const ex = px + (W * .50 - px) * Math.min(1, t * 1.25 * speedF), ey = yHit + spread * Math.min(1, t * 1.2); ctx.save(); ctx.globalAlpha = t > .9 ? (1 - t) * 8 : .9; wavy(ctx, ex - 15, ey, ex - 3, ey, "#56b6ff", 2.4, 1.4, 1.4, s.frac * 60 + i); dot(ctx, ex, ey, 4.2, "#35a7ff", "#e5f6ff"); drawMath(ctx, "e^-", ex + 8, ey - 2, { size: 11, color: "#1b86dc" }); ctx.restore();
        } else if (t < .28) { ctx.save(); ctx.globalAlpha = (1 - t / .28) * .85; ctx.strokeStyle = T.error; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px - 7, yHit - 5); ctx.lineTo(px + 3, yHit + 5); ctx.moveTo(px + 3, yHit - 5); ctx.lineTo(px - 7, yHit + 5); ctx.stroke(); ctx.restore(); }
      }
    }
    drawMath(ctx, emits ? "h\\nu\\ge W:\ \text{光电子持续逸出}" : "h\\nu<W:\ \text{光子被吸收,无光电子逸出}", W * .085, H * .11, { size: 14, color: emits ? T.speed : T.error });
    // Right inset: energy ladder and cutoff frequency
    const ix = W * .60, iy = H * .20, iw = W * .30, ih = H * .47; const emax = Math.max(r.work_function_ev, r.photon_energy_ev) * 1.25 || 1; const Y = (e: number) => iy + ih * (1 - e / emax);
    ctx.save(); ctx.fillStyle = T.surface; ctx.strokeStyle = T.border; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.roundRect(ix - 12, iy - 22, iw + 24, ih + 60, 10); ctx.fill(); ctx.stroke(); ctx.restore(); text(ctx, T, "能量与截止频率示意", ix, iy - 10, 12.5, T.body);
    ctx.save(); ctx.strokeStyle = T.muted; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(ix, Y(r.work_function_ev)); ctx.lineTo(ix + iw * .56, Y(r.work_function_ev)); ctx.stroke(); ctx.restore(); drawMath(ctx, `W=${r.work_function_ev.toFixed(2)}\\,\\mathrm{eV}`, ix + 4, Y(r.work_function_ev) - 10, { size: 12.5, color: T.body });
    arrow(ctx, ix + iw * .20, Y(0), ix + iw * .20, Y(r.photon_energy_ev), pc, 3.2, 9); drawMath(ctx, `h\\nu=${r.photon_energy_ev.toFixed(2)}\\,\\mathrm{eV}`, ix + iw * .25, Y(r.photon_energy_ev), { size: 14, color: pc });
    const pp = ((s.frac * 2.8) % 1); dot(ctx, ix + iw * .20, Y(0) + (Y(r.photon_energy_ev) - Y(0)) * pp, 4.0, pc, T.paper);
    if (emits) { arrow(ctx, ix + iw * .44, Y(r.work_function_ev), ix + iw * .44, Y(r.photon_energy_ev), T.external, 2.6, 7); drawMath(ctx, `K_{max}=${r.max_kinetic_ev.toFixed(2)}\\,\\mathrm{eV}`, ix + iw * .47, Y((r.work_function_ev + r.photon_energy_ev) / 2), { size: 12, color: T.external }); const pe = ((s.frac * 3.4 + .2) % 1); dot(ctx, ix + iw * .44, Y(r.work_function_ev) + (Y(r.photon_energy_ev) - Y(r.work_function_ev)) * pe, 3.6, T.external, T.paper); }
    const fThz = 299792.458 / r.wavelength_nm, ratio = Math.min(1, Math.max(0, fThz / Math.max(1e-9, r.cutoff_frequency_thz))); const gy = iy + ih + 22;
    ctx.save(); ctx.fillStyle = T.grid; ctx.beginPath(); ctx.roundRect(ix, gy, iw * .56, 8, 4); ctx.fill(); ctx.fillStyle = emits ? T.speed : T.error; ctx.beginPath(); ctx.roundRect(ix, gy, Math.max(2, iw * .56 * ratio), 8, 4); ctx.fill(); ctx.strokeStyle = T.external; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ix + iw * .56, gy - 4); ctx.lineTo(ix + iw * .56, gy + 12); ctx.stroke(); ctx.restore();
    drawMath(ctx, `f=${fThz.toFixed(0)}\\,\\mathrm{THz},\\quad f_c=${r.cutoff_frequency_thz.toFixed(0)}\\,\\mathrm{THz}`, ix, gy + 27, { size: 13, color: T.body });
    drawMath(ctx, `f\\ge f_c\\ \\Rightarrow\\ \\text{发射}`, ix + iw * .64, gy + 27, { size: 13, color: emits ? T.speed : T.error });
  } ,
    charts(res: any, state: any, T: any) {
      const f = Math.max(0, Math.min(1, state?.frac ?? 1));
      // Progressive I–V sweep: the drawn curve grows with playback; the orange point marks the current operating bias.
      const nv = Math.max(2, Math.floor(f * (res.voltage_scan_v.length - 1)) + 1);
      const a = { title: "理想化光电流–电压 (随动画扫描)", series: [{ x: res.voltage_scan_v.slice(0, nv), y: res.current_scan_na.slice(0, nv), color: T.speed, width: 2.0, label: "I–V" }], opts: { xLabel: "U\\,/\\,\\mathrm{V}", yLabel: "I\\,/\\,\\mathrm{nA}", legend: true, markerX: res.voltage_v, markerY: res.current_na } };
      // Kmax(λ) = max(0, hc/λ − W): the threshold at λc where the curve touches zero is visible as the scan draws.
      const lam = Array.from({ length: 221 }, (_, i) => 180 + i * 4), kk = lam.map(l => Math.max(0, 1239.841984 / l - res.work_function_ev));
      const nk = Math.max(2, Math.floor(f * (lam.length - 1)) + 1);
      const b = { title: "最大初动能与红限 (随动画扫描)", series: [{ x: lam.slice(0, nk), y: kk.slice(0, nk), color: T.external, width: 2.0, label: "K_{max}" }], opts: { xLabel: "\\lambda\\,/\\,\\mathrm{nm}", yLabel: "K_{max}\\,/\\,\\mathrm{eV}", legend: false, markerX: res.wavelength_nm, markerY: res.max_kinetic_ev } };
      return [a, b];
    } };
}

/** Compton scattering: animated collision geometry plus the angle-scan distribution being built. */
export function comptonFormationAdapter(raw: AnyAdapter): AnyAdapter {
  return { ...raw, draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const ox = W * .29, oy = H * .46, th = r.angle_deg * Math.PI / 180, ph = r.electron_recoil_angle_deg * Math.PI / 180;
    // Target electron at rest.
    ctx.save(); ctx.fillStyle = "rgba(31,119,180,.10)"; ctx.beginPath(); ctx.arc(ox, oy, 34, 0, Math.PI * 2); ctx.fill(); ctx.restore(); dot(ctx, ox, oy, 8.5, "#2b8ae2", T.paper); drawMath(ctx, "e^-", ox + 12, oy + 13, { size: 13, color: "#1b6fb5" });
    // Axis guide for incident direction.
    ctx.save(); ctx.strokeStyle = T.grid; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(ox - W * .14, oy); ctx.lineTo(ox + W * .24, oy); ctx.stroke(); ctx.restore();
    for (let i = 0; i < 5; i++) {
      const u = ((s.frac * 2.1 + i / 5) % 1), colorIn = "#d64545";
      if (u < .42) { const t = u / .42, x = W * .045 + (ox - 10 - W * .045) * t; wavy(ctx, x - 36, oy, x, oy, colorIn, 3.4, 2.8, 2, s.frac * 56 + i); arrow(ctx, x - 6, oy, x + 5, oy, colorIn, 2, 7); dot(ctx, x, oy, 3.4, colorIn); }
      else { const v = (u - .42) / .58;
        if (v < .08) { ctx.save(); ctx.globalAlpha = .8; const rg = ctx.createRadialGradient(ox, oy, 0, ox, oy, 26); rg.addColorStop(0, "#ffe9a8"); rg.addColorStop(1, "rgba(255,200,80,0)"); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(ox, oy, 28, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
        // scattered photon: wiggly outgoing packet above the beam axis
        const dist = 14 + v * Math.min(W * .18, H * .44); const sx = ox + Math.cos(th) * dist, sy = oy - Math.sin(th) * dist; wavy(ctx, sx - Math.cos(th) * 27, sy + Math.sin(th) * 27, sx, sy, "#e05a47", 3.2, 2.2, 2, s.frac * 62 + i); arrow(ctx, sx - Math.cos(th) * 5, sy + Math.sin(th) * 5, sx + Math.cos(th) * 4, sy - Math.sin(th) * 4, "#e05a47", 1.8, 6); dot(ctx, sx, sy, 3.2, "#e05a47");
        // recoil electron: straight blue track below axis
        const ed = 9 + v * Math.min(W * .13, H * .29) * Math.sqrt(Math.max(.05, r.electron_kinetic_kev / Math.max(r.energy_kev, 1e-6))); const ex = ox + Math.cos(ph) * ed, ey = oy + Math.sin(ph) * ed; ctx.save(); ctx.globalAlpha = .9; polyline(ctx, [[ox, oy], [ex, ey]], "#2b8ae2", 3.0); dot(ctx, ex, ey, 5.2, "#2b8ae2", T.paper); ctx.restore();
      }
    }
    // Event labels
    drawMath(ctx, `\\text{入射 }E_0=${r.energy_kev.toFixed(2)}\\,\\mathrm{keV}`, W * .045, H * .11, { size: 13.5, color: "#c0392b" });
    drawMath(ctx, `\\text{散射 }E'=${r.scattered_energy_kev.toFixed(3)}\\,\\mathrm{keV}`, W * .045, H * .20, { size: 13.5, color: "#c0392b" });
    drawMath(ctx, `\\theta=${r.angle_deg.toFixed(1)}^\\circ,\\quad \\Delta\\lambda=${r.lambda_shift_pm.toFixed(4)}\\,\\mathrm{pm},\\quad K_e=${r.electron_kinetic_kev.toFixed(3)}\\,\\mathrm{keV},\\quad \\phi_e=${r.electron_recoil_angle_deg.toFixed(1)}^\\circ`, W * .04, H * .95, { size: 13.5, color: T.body });
    // Right inset: build the angle-dependent shift distribution progressively.
    const box: Box = { l: W * .64, t: 42, r: 24, b: 58, w: W * .31, h: H * .60 };
    const xs: number[] = r.angle_scan_deg, ys: number[] = r.shift_scan_pm; const xmax = Math.max(...xs), ymax = Math.max(...ys) * 1.12 || 1;
    ctx.save(); ctx.strokeStyle = T.border; ctx.lineWidth = 1; ctx.strokeRect(box.l, box.t, box.w, box.h); ctx.strokeStyle = T.grid; for (let j = 0; j <= 4; j++) { const y = box.t + box.h * j / 4; ctx.beginPath(); ctx.moveTo(box.l, y); ctx.lineTo(box.l + box.w, y); ctx.stroke(); const x = box.l + box.w * j / 4; ctx.beginPath(); ctx.moveTo(x, box.t); ctx.lineTo(x, box.t + box.h); ctx.stroke(); } ctx.restore();
    for (let j = 0; j <= 4; j++) { drawMath(ctx, String(Math.round(xmax * j / 4)), box.l + box.w * j / 4, box.t + box.h + 15, { size: 11.5, color: T.muted, align: "center" }); drawMath(ctx, niceTick(ymax * j / 4), box.l - 6, box.t + box.h * (1 - j / 4), { size: 11.5, color: T.muted, align: "right" }); }
    drawMath(ctx, "\\theta\\,/\\,^\\circ", box.l + box.w / 2, H - 10, { size: 13, color: T.body, align: "center" }); drawMath(ctx, "\\Delta\\lambda\\,/\\,\\mathrm{pm}", box.l - 8, box.t - 17, { size: 13, color: T.body });
    ctx.save(); ctx.globalAlpha = .20; polyline(ctx, xs.map((x, i) => [box.l + x / xmax * box.w, box.t + (1 - ys[i] / ymax) * box.h]), T.external, 1.6); ctx.restore();
    const upto = Math.max(2, Math.floor(s.frac * (xs.length - 1))); const partial: Array<[number, number]> = []; for (let i = 0; i <= upto; i++) partial.push([box.l + xs[i] / xmax * box.w, box.t + (1 - ys[i] / ymax) * box.h]); polyline(ctx, partial, "#d64545", 2.2); const tip = partial[partial.length - 1]; dot(ctx, tip[0], tip[1], 4.5, "#d64545", T.paper);
    let near = 0; for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - r.angle_deg) < Math.abs(xs[near] - r.angle_deg)) near = i; const mx = box.l + xs[near] / xmax * box.w, my = box.t + (1 - ys[near] / ymax) * box.h; ctx.save(); ctx.strokeStyle = "#1b6fb5"; ctx.lineWidth = 1.4; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(mx, box.t + box.h); ctx.lineTo(mx, my); ctx.stroke(); ctx.restore(); dot(ctx, mx, my, 5.3, "#1b6fb5", T.paper);
    text(ctx, T, "角度扫描：波长差分布的逐点形成", box.l + box.w / 2, 22, 12.5, T.body, "center");
  } };
}
