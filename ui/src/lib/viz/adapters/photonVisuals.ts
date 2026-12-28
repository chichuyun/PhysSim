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
  },
    charts(res: any, state: any, T: any) {
        const wl: number[] = res.wavelength_nm, planck: number[] = res.spectral_exitance_w_m2_per_nm, rj: number[] = res.rayleigh_jeans_w_m2_per_nm;
        const peak = res.peak_wavelength_nm, xmin = Math.max(wl[0], peak * 0.25), xmax = Math.min(wl[wl.length - 1], peak * 3.2);
        const keep = wl.map((x: number, i: number) => ({ x, p: planck[i], r: rj[i] })).filter((q: any) => q.x >= xmin && q.x <= xmax);
        const xs = keep.map((q: any) => q.x), pp = keep.map((q: any) => q.p), rr = keep.map((q: any) => q.r);
        const wien = xs.map((x: number, i: number) => { const u = 1.438776877e7 / (x * res.temperature_k); return pp[i] * (1 - Math.exp(-u)); });
        // Deterministic photon-wavelength sampling from the Planck law on the displayed band.
        const cdf: number[] = []; let area = 0; for (let i = 0; i < xs.length; i++) { const dx = i ? xs[i] - xs[i - 1] : 0; area += (pp[i] + (i ? pp[i - 1] : pp[i])) * .5 * dx; cdf.push(area); }
        const sampled: number[] = []; let seed = 123456789; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }; const totalSamples = 360;
        for (let k = 0; k < totalSamples; k++) { const target = rnd() * area; let lo = 0, hi = cdf.length - 1; while (lo < hi) { const md = (lo + hi) >> 1; if (cdf[md] < target) lo = md + 1; else hi = md; } sampled.push(xs[lo]); }
        const NB = 34, bw = (xmax - xmin) / NB, bins = Array.from({ length: NB }, (_, j) => xmin + (j + .5) * bw), counts = new Array(NB).fill(0);
        const shown = Math.max(2, Math.floor(totalSamples * Math.max(0, Math.min(1, state?.frac ?? 1))));
        for (let k = 0; k < shown; k++) counts[Math.min(NB - 1, Math.max(0, Math.floor((sampled[k] - xmin) / bw)))]++;
        const maxC = Math.max(1, ...counts); const hist = counts.map((c: number) => c / maxC);
        const norm = (a: number[]) => { const m = Math.max(...a) || 1; return a.map((v) => v / m); };
        const mk = (title: string, ref: number[], lab: string): any => ({ title, hint: `采样点 ${shown}/${totalSamples} · 归一化峰值`, series: [{ x: xs, y: norm(ref), color: T.external, width: 1.8, label: lab, dash: true }, { x: bins, y: hist, color: T.speed, width: 1.25, points: true, label: "光子采样分布" }], opts: { xLabel: "\\lambda\\,/\\,\\mathrm{nm}", yLabel: "\\text{归一化强度}", legend: true, xMin: xmin, xMax: xmax, yMin: 0, yMax: 1.12 } });
        return [mk("Wien 分布对照", wien, "Wien 参考"), mk("Rayleigh–Jeans 分布对照", rr, "Rayleigh–Jeans 参考"), mk("普朗克分布与采样", pp, "Planck 参考")];
      },
  };
}

/** Photoelectric effect: continuous photons striking a metal, emitted photoelectrons, and an energy / cutoff-frequency inset. */
export function photoelectricStreamAdapter(raw: AnyAdapter): AnyAdapter {
  return { ...raw, draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const nv = r.voltage_scan_v.length, pos = Math.max(0, Math.min(1, s.frac)) * (nv - 1), vi = Math.min(nv - 1, Math.floor(pos)), vf = pos - vi, vNext = Math.min(nv - 1, vi + 1);
    const uNow = r.voltage_scan_v[vi] * (1 - vf) + r.voltage_scan_v[vNext] * vf, iNow = r.current_scan_na[vi] * (1 - vf) + r.current_scan_na[vNext] * vf;
    const iSat = Math.max(...r.current_scan_na.map((v: number) => Math.abs(v)), 1e-12), satRatio = Math.max(0, Math.min(1.08, iNow / iSat)), emits = !!r.emits && satRatio > 1e-5;
    const pc = photonColor(r.wavelength_nm), tubeX = W * .065, tubeW = W * .655, left = W * .275, right = W * .575, topY = H * .21, botY = H * .64, wireY = H * .84, srcX = (left + right) / 2, srcR = Math.min(21, H * .065);
    // Vacuum tube and electrodes.
    ctx.save(); ctx.strokeStyle = T.border; ctx.lineWidth = 1.3; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.roundRect(tubeX, H * .10, tubeW, H * .67, 18); ctx.stroke(); ctx.restore();
    ctx.save(); const cg = ctx.createLinearGradient(left - 7, 0, left + 7, 0); cg.addColorStop(0, "#40556d"); cg.addColorStop(1, "#b4c4d6"); ctx.fillStyle = cg; ctx.fillRect(left - 7, topY, 14, botY - topY); const ag = ctx.createLinearGradient(right - 7, 0, right + 7, 0); ag.addColorStop(0, "#b4c4d6"); ag.addColorStop(1, "#40556d"); ctx.fillStyle = ag; ctx.fillRect(right - 7, topY, 14, botY - topY); ctx.restore();
    text(ctx, T, "金属阴极 K", left, botY + 18, 12.5, T.body, "center"); text(ctx, T, "阳极 A", right, botY + 18, 12.5, T.body, "center");
    // External circuit with variable DC source below the tube.
    polyline(ctx, [[left, botY], [left, wireY], [srcX - srcR, wireY]], T.border, 2.2); polyline(ctx, [[right, botY], [right, wireY], [srcX + srcR, wireY]], T.border, 2.2);
    dot(ctx, left, botY, 4, T.body); dot(ctx, right, botY, 4, T.body);
    ctx.save(); ctx.fillStyle = T.surface; ctx.strokeStyle = uNow >= 0 ? T.speed : T.external; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(srcX, wireY, srcR, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    drawMath(ctx, "U", srcX, wireY, { size: 16, color: uNow >= 0 ? T.speed : T.external, align: "center", baseline: "middle" });
    // Variable-source arrow across the source.
    polyline(ctx, [[srcX - srcR * .68, wireY + srcR * .74], [srcX + srcR * .68, wireY - srcR * .74]], T.external, 1.5);
    ctx.save(); ctx.fillStyle = T.external; const ah = srcX + srcR * .68, av = wireY - srcR * .74; ctx.beginPath(); ctx.moveTo(ah, av); ctx.lineTo(ah - 7, av + 1); ctx.lineTo(ah - 1, av + 7); ctx.closePath(); ctx.fill(); ctx.restore();
    // Conventional current beads flow from anode through the source back to cathode when current is appreciable.
    if (satRatio > .015) { for (let k = 0; k < 10; k++) { const p = ((s.frac * 3.6 + k / 10) % 1); const x = right + (left - right) * p; const y = wireY + Math.sin(p * Math.PI * 2) * 3; dot(ctx, x, y, 2.7, T.external); } }
    drawMath(ctx, `U_{\\mathrm{AK}}=${uNow.toFixed(2)}\\,\\mathrm{V}`, tubeX + 8, H * .085, { size: 16, color: uNow >= 0 ? T.speed : T.external });
    drawMath(ctx, `I=${iNow.toFixed(3)}\\,\\mathrm{nA}\\quad (${(satRatio * 100).toFixed(1)}\\%\\ \\text{饱和})\\quad U_{\\mathrm{stop}}=${r.stopping_potential_v.toFixed(2)}\\,\\mathrm{V}`, W * .70, H * .085, { size: 14, color: T.body, align: "right" });
    drawMath(ctx, !r.emits ? "h\\nu<W:\\ \\text{光子被吸收,无光电子逸出}" : (satRatio > 1e-4 ? "h\\nu\\ge W:\\ \\text{光电子在电场中加速/到达阳极}" : "h\\nu\\ge W:\\ \\text{反向电压抑制光电子,未达阳极}"), tubeX + 6, H * .18, { size: 14, color: (emits || r.emits) ? T.speed : T.error });
    // Light source + continuous photon stream from left towards cathode.
    ctx.save(); ctx.fillStyle = T.surface; ctx.strokeStyle = T.border; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.roundRect(tubeX + 5, H * .35, 30, 38, 6); ctx.fill(); ctx.stroke(); ctx.restore(); text(ctx, T, "光源", tubeX + 20, H * .35 + 19, 12, T.body, "center");
    for (let i = 0; i < 12; i++) {
      const u = ((s.frac * 3.0 + i / 12) % 1), yHit = topY + (botY - topY) * (.08 + .84 * ((i * .6180339) % 1)), yStart = topY + (botY - topY) * (.12 + .74 * ((i * .379 + .2) % 1)), x0 = tubeX + 38, x1 = left - 3, x = x0 + (x1 - x0) * u, y = yStart + (yHit - yStart) * u;
      wavy(ctx, x - 25, y - (yHit - yStart) / (x1 - x0) * 25, x, y, pc, 2.7, 2.3, 1.8, s.frac * 46 + i); dot(ctx, x, y, 3.2, pc);
      // Electrons appear at the cathode surface, with the number set by the scanned current.
      const ePhase = ((s.frac * 4.3 + i / 12 + .32) % 1);
      if (emits && ePhase > .30 && (i / 12) < satRatio * .96) {
        const q = (ePhase - .30) / .70, ey = yHit + ((i % 5) - 2) * 3.2, ex = left + 8 + (right - left - 16) * Math.min(1, q * 1.12), drift = (i % 2 ? 1 : -1) * (1 - satRatio) * 4;
        wavy(ctx, ex - 13, ey, ex - 2, ey + drift, "#56b6ff", 1.9, 1.3, 1.3, s.frac * 55 + i); dot(ctx, ex, ey + drift, 3.8, "#2b8ae2", "#e5f6ff"); drawMath(ctx, "e^-", ex + 6, ey - 4, { size: 10.5, color: "#1b86dc" });
      }
    }
    // Polarity marks on the electrodes.
    drawMath(ctx, uNow >= 0 ? "-" : "+", left + 15, topY + 10, { size: 17, color: T.body });
    drawMath(ctx, uNow >= 0 ? "+" : "-", right + 15, topY + 10, { size: 17, color: T.body });
    // Small live voltage progress ruler under the source.
    const bx = W * .30, by = H * .94, bw = W * .40; const vmin = r.voltage_scan_v[0], vmax = r.voltage_scan_v[nv - 1], fracV = (uNow - vmin) / Math.max(1e-9, vmax - vmin);
    ctx.save(); ctx.strokeStyle = T.grid; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + bw, by); ctx.stroke(); ctx.strokeStyle = T.external; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + bw * fracV, by); ctx.stroke(); ctx.restore(); dot(ctx, bx + bw * fracV, by, 5, T.external, T.paper);
    drawMath(ctx, `\\text{电压扫描 }${vmin.toFixed(1)}\\,\\mathrm{V}\\ \\to\\ ${vmax.toFixed(1)}\\,\\mathrm{V}`, bx + bw / 2, H - 2, { size: 12.5, color: T.body, align: "center", baseline: "bottom" });
  },
    charts(res: any, state: any, T: any) {
      const f = Math.max(0, Math.min(1, state?.frac ?? 1)), nv = res.voltage_scan_v.length, idx = Math.min(nv - 1, Math.round(f * (nv - 1))), count = Math.max(2, idx + 1);
      const sat = Math.max(...res.current_scan_na);
      const a = { title: "I–V 扫描：电压升高 → 光电子流增大 → 饱和", series: [{ x: res.voltage_scan_v.slice(0, count), y: res.current_scan_na.slice(0, count), color: T.speed, width: 2.2, label: "I(U)" }, { x: res.voltage_scan_v, y: res.voltage_scan_v.map(() => sat), color: T.external, width: 1.3, dash: true, label: "饱和电流" }], opts: { xLabel: "U_{\\mathrm{AK}}\\,/\\,\\mathrm{V}", yLabel: "I\\,/\\,\\mathrm{nA}", legend: true, markerX: res.voltage_scan_v[idx], markerY: res.current_scan_na[idx] } };
      const lam = Array.from({ length: 181 }, (_, i) => 180 + i * 4), kk = lam.map(l => Math.max(0, 1239.841984 / l - res.work_function_ev));
      const b = { title: "最大初动能与红限", series: [{ x: lam, y: kk, color: T.external, width: 2.0, label: "K_{max}" }], opts: { xLabel: "\\lambda\\,/\\,\\mathrm{nm}", yLabel: "K_{max}\\,/\\,\\mathrm{eV}", legend: false, markerX: res.wavelength_nm, markerY: res.max_kinetic_ev } };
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
