import type { ViewAdapter } from "../stage";
import { arrow, dot, polyline } from "../stage";
import { drawStageMath } from "../mathText";
import { prepareBlackbodyCharts, type BlackbodyChartModel } from "../blackbodyCharts";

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
function text(ctx: CanvasRenderingContext2D, T: any, s: string, x: number, y: number, size = 13, color?: string, align: CanvasTextAlign = "left") { ctx.save(); ctx.font = `${size}px ${T.fontSong}`; ctx.fillStyle = color ?? T.body; ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillText(s, x, y); ctx.restore(); }

const blackbodyChartsCache = new WeakMap<object, BlackbodyChartModel>();
function blackbodyChartData(res: any): BlackbodyChartModel {
  let prepared = blackbodyChartsCache.get(res);
  if (!prepared) {
    prepared = prepareBlackbodyCharts(res);
    blackbodyChartsCache.set(res, prepared);
  }
  return prepared;
}

export interface PhotoelectricVoltagePanel {
  x: number;
  y: number;
  w: number;
  h: number;
  barX: number;
  barTop: number;
  barBottom: number;
}

/** Right-hand readout card for the photoelectric voltage scan. */
export function photoelectricVoltagePanel(W: number, H: number): PhotoelectricVoltagePanel {
  const x = W * .755, y = H * .12, w = W - x - 20, h = H * .75;
  return { x, y, w, h, barX: x + 22, barTop: y + 102, barBottom: y + h - 30 };
}

/** Map voltage onto a bottom-to-top progress bar. */
export function photoelectricScanY(voltage: number, vmin: number, vmax: number, top: number, bottom: number): number {
  const f = Math.max(0, Math.min(1, (voltage - vmin) / Math.max(1e-9, vmax - vmin)));
  return bottom + (top - bottom) * f;
}

/** Visual recoil distance for the Compton electron.  It is deliberately
 * large enough to leave the former target halo during the animation. */
export function comptonRecoilDistance(v: number, energyKev: number, kineticKev: number, W: number, H: number): number {
  const f = Math.max(0, Math.min(1, v));
  const ratio = kineticKev / Math.max(energyKev, 1e-6);
  if (!(ratio > 0)) return 6;
  const reach = Math.min(W * .15, H * .34);
  return 6 + f * reach * (.45 + .55 * Math.sqrt(ratio));
}

/** Blackbody: incident light, the heated aperture and the outgoing thermal radiation field. */
export function blackbodyCavityAdapter(raw: AnyAdapter): AnyAdapter {
  return { ...raw, modes: [], defaultMode: "spectrum", draw(ctx, W, H, r, s, T) {
    if (s.mode !== "spectrum") { raw.draw(ctx, W, H, r, s, T); return; }
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const cx = W * 0.5, cy = H * 0.54, R = Math.min(H * 0.27, W * 0.27), Rint = R * 0.90;
    // Warm glow surrounding the hole: total emitted power grows as T^4.
    const glow = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 2.8); glow.addColorStop(0, "rgba(255,143,50,0.26)"); glow.addColorStop(0.45, "rgba(255,110,40,0.09)"); glow.addColorStop(1, "rgba(255,110,40,0)"); ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 2.8, 0, Math.PI * 2); ctx.fill();
    // Thick absorbing wall with a small aperture on the right.
    const halfOpen = 0.105;
    ctx.save(); ctx.strokeStyle = T.body; ctx.lineWidth = R * 0.15; ctx.beginPath(); ctx.arc(cx, cy, R, halfOpen, Math.PI * 2 - halfOpen); ctx.stroke(); ctx.restore();
    const inner = ctx.createRadialGradient(cx - R * .18, cy - R * .12, R * .08, cx, cy, Rint); inner.addColorStop(0, "#38424f"); inner.addColorStop(0.7, "#18202c"); inner.addColorStop(1, "#090d13"); ctx.fillStyle = inner; ctx.beginPath(); ctx.arc(cx, cy, Rint, 0, Math.PI * 2); ctx.fill();
    // Source lamp and a continuously injected beam through the hole.
    const lx = cx + R * 1.63, ly = cy, ax = cx + Rint * Math.cos(halfOpen * .45), ay = cy;
    ctx.save(); ctx.fillStyle = T.surface; ctx.strokeStyle = T.border; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.roundRect(lx - 29, ly - 24, 46, 48, 6); ctx.fill(); ctx.stroke(); ctx.restore(); text(ctx, T, "光源", lx - 6, ly, 15, T.body, "center");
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
  },
    readouts(res: any, state: any) {
        const frac = Math.max(0, Math.min(1, Number(state?.frac ?? 1)));
        const data = blackbodyChartData(res);
        const sampleReadout = { label: "采样点", value: `${data.shownFor(frac)}/${data.totalSamples}` };
        const base = raw.readouts(res, state);
        return [base[0], sampleReadout, ...base.slice(1)].filter(Boolean);
    },
    charts(res: any, state: any, T: any) {
        const frac = Math.max(0, Math.min(1, Number(state?.frac ?? 1)));
        const data = blackbodyChartData(res);
        const { hist } = data.histogramFor(frac);
        const mk = (title: string, curve: { x: number[]; y: number[] }, lab: string): any => ({ title, series: [{ x: curve.x, y: curve.y, color: T.external, width: 1.8, label: lab, dash: true }, { x: data.bins, y: hist, color: T.speed, width: 1.25, points: true, label: "光子采样分布" }], opts: { xLabel: "\\lambda\\,/\\,\\text{nm}", yLabel: "\\text{归一化到普朗克峰值}", legend: true, xMin: data.xMin, xMax: data.xMax, yMin: 0, yMax: 1.4 } });
        // All three comparisons share the same linear axes and the same
        // intensity reference, so RJ visibly changes with temperature instead
        // of being re-normalised to an almost T-independent shape.
        return [mk("Wien 分布对照", data.wien, "Wien 参考"), mk("Rayleigh-Jeans 对照", data.rayleighJeans, "Rayleigh-Jeans 参考"), mk("普朗克分布与采样", data.planck, "Planck 参考")];
      },
  };
}

/** Photoelectric effect: continuous photons striking a metal, emitted photoelectrons, and an energy / cutoff-frequency inset. */
export function photoelectricStreamAdapter(raw: AnyAdapter): AnyAdapter {
  return { ...raw, modes: [], defaultMode: "iv", draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const nv = r.voltage_scan_v.length, pos = Math.max(0, Math.min(1, s.frac)) * (nv - 1), vi = Math.min(nv - 1, Math.floor(pos)), vf = pos - vi, vNext = Math.min(nv - 1, vi + 1);
    const uNow = r.voltage_scan_v[vi] * (1 - vf) + r.voltage_scan_v[vNext] * vf, iNow = r.current_scan_na[vi] * (1 - vf) + r.current_scan_na[vNext] * vf;
    const iSat = Math.max(...r.current_scan_na.map((v: number) => Math.abs(v)), 1e-12);
    const satRatio = Math.max(0, Math.min(1.08, iNow / iSat));
    const emits = !!r.emits && satRatio > 1e-5;
    const pc = photonColor(r.wavelength_nm);
    const tubeX = W * .075, tubeW = W * .85, tubeTop = H * .235, tubeBot = H * .79;
    const left = W * .31, right = W * .69, topY = H * .305, botY = H * .715, wireY = H * .885;
    const srcX = W * .5, srcR = Math.min(21, H * .058);
    const srcBoxX = tubeX + 9, srcBoxY = topY + (botY - topY) * .36, srcBoxW = 42, srcBoxH = 42;
    // Vacuum tube and electrodes.
    ctx.save(); ctx.strokeStyle = T.border; ctx.lineWidth = 1.3; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.roundRect(tubeX, tubeTop, tubeW, tubeBot - tubeTop, 18); ctx.stroke(); ctx.restore();
    ctx.save(); const cg = ctx.createLinearGradient(left - 7, 0, left + 7, 0); cg.addColorStop(0, "#40556d"); cg.addColorStop(1, "#b4c4d6"); ctx.fillStyle = cg; ctx.fillRect(left - 7, topY, 14, botY - topY); const ag = ctx.createLinearGradient(right - 7, 0, right + 7, 0); ag.addColorStop(0, "#b4c4d6"); ag.addColorStop(1, "#40556d"); ctx.fillStyle = ag; ctx.fillRect(right - 7, topY, 14, botY - topY); ctx.restore();
    text(ctx, T, "金属阴极 K", left, botY + 20, 15, T.body, "center"); text(ctx, T, "阳极 A", right, botY + 20, 15, T.body, "center");
    // External circuit with variable DC source below the tube.
    polyline(ctx, [[left, botY], [left, wireY], [srcX - srcR, wireY]], T.border, 2.2); polyline(ctx, [[right, botY], [right, wireY], [srcX + srcR, wireY]], T.border, 2.2);
    dot(ctx, left, botY, 4, T.body); dot(ctx, right, botY, 4, T.body);
    ctx.save(); ctx.fillStyle = T.surface; ctx.strokeStyle = uNow >= 0 ? T.speed : T.external; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(srcX, wireY, srcR, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    drawStageMath(ctx, "U", srcX, wireY, { size: 16, color: uNow >= 0 ? T.speed : T.external, align: "center", baseline: "middle" });
    // Variable-source arrow across the source.
    arrow(ctx, srcX - srcR * .68, wireY + srcR * .74, srcX + srcR * .68, wireY - srcR * .74, T.external, 2.2);
    // Conventional current beads flow from anode through the source back to cathode when current is appreciable.
    if (satRatio > .015) { for (let k = 0; k < 10; k++) { const p = ((s.frac * 3.6 + k / 10) % 1); const x = right + (left - right) * p; const y = wireY + Math.sin(p * Math.PI * 2) * 3; dot(ctx, x, y, 2.7, T.external); } }
    // Light source + continuous photon stream from left towards cathode.
    ctx.save(); ctx.fillStyle = T.surface; ctx.strokeStyle = T.border; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.roundRect(srcBoxX, srcBoxY, srcBoxW, srcBoxH, 6); ctx.fill(); ctx.stroke(); ctx.restore(); text(ctx, T, "光源", srcBoxX + srcBoxW / 2, srcBoxY + 19, 15, T.body, "center");
    for (let i = 0; i < 12; i++) {
      const u = ((s.frac * 3.0 + i / 12) % 1), yHit = topY + (botY - topY) * (.08 + .84 * ((i * .6180339) % 1)), yStart = topY + (botY - topY) * (.12 + .74 * ((i * .379 + .2) % 1)), x0 = srcBoxX + srcBoxW + 2, x1 = left - 3, x = x0 + (x1 - x0) * u, y = yStart + (yHit - yStart) * u;
      wavy(ctx, x - 25, y - (yHit - yStart) / Math.max(1, x1 - x0) * 25, x, y, pc, 2.7, 2.3, 1.8, s.frac * 46 + i); dot(ctx, x, y, 3.2, pc);
      // Electrons appear at the cathode surface; their reach grows with collected current.
      const ePhase = ((s.frac * 4.3 + i / 12 + .32) % 1);
      if (emits && ePhase > .30 && (i / 12) < satRatio * .96) {
        const q = (ePhase - .30) / .70, ey = yHit + ((i % 5) - 2) * 3.2;
        const ex = left + 10 + (right - left - 20) * Math.min(1, q * 1.12);
        const drift = (i % 2 ? 1 : -1) * (1 - satRatio) * 4;
        wavy(ctx, ex - 13, ey, ex - 2, ey + drift, "#56b6ff", 1.9, 1.3, 1.3, s.frac * 55 + i); dot(ctx, ex, ey + drift, 3.8, "#2b8ae2", "#e5f6ff"); drawStageMath(ctx, "e^-", ex + 6, ey - 4, { size: 11.5, color: "#1b86dc" });
      }
    }
    // Polarity marks on the electrodes.
    drawStageMath(ctx, uNow >= 0 ? "-" : "+", left + 15, topY + 10, { size: 17, color: T.body });
    drawStageMath(ctx, uNow >= 0 ? "+" : "-", right + 15, topY + 10, { size: 17, color: T.body });
  } };
}

/** Compton scattering: animated collision geometry only; angle scans stay in the charts below. */
export function comptonFormationAdapter(raw: AnyAdapter): AnyAdapter {
  return {
    ...raw,
    modes: [{ id: "angle", label: "散射角扫描" }, { id: "energy", label: "入射光子能量扫描" }],
    defaultMode: "angle",
    timeLabel: "扫描参数",
    readouts: (r: any, s: any) => [
      { label: "散射角 $\\theta$", value: r.angle_deg.toFixed(1), unit: "°" },
      { label: "入射光子能量 $E_0$", value: r.energy_kev.toFixed(2), unit: "keV" },
      ...raw.readouts(r, s),
    ],
    swatches: [
      { label: "光子", color: "#e05a47", dot: true },
      { label: "电子", color: "#2b8ae2", dot: true },
    ],
    draw(ctx, W, H, r, s, T) {
      ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
      const ox = W * .30, oy = H * .52, th = r.angle_deg * Math.PI / 180, ph = r.electron_recoil_angle_deg * Math.PI / 180;
      // The model treats the target as a free electron, not one bound in a
      // nucleus, so there is no atomic halo to contain the recoil electron.
      dot(ctx, ox, oy, 8.5, "#2b8ae2", T.paper); text(ctx, T, "自由静止电子", ox - 18, oy - 26, 15, "#1b6fb5", "right");
      // Axis guide for incident direction.
      ctx.save(); ctx.strokeStyle = T.grid; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(ox - W * .14, oy); ctx.lineTo(ox + W * .24, oy); ctx.stroke(); ctx.restore();
      for (let i = 0; i < 5; i++) {
        const u = ((s.frac * 2.1 + i / 5) % 1), colorIn = "#d64545";
        if (u < .42) { const t = u / .42, x = W * .045 + (ox - 10 - W * .045) * t; wavy(ctx, x - 36, oy, x, oy, colorIn, 3.4, 2.8, 2, s.frac * 56 + i); arrow(ctx, x - 6, oy, x + 5, oy, colorIn, 2.6); dot(ctx, x, oy, 3.4, colorIn); }
        else { const v = (u - .42) / .58;
          if (v < .08) { ctx.save(); ctx.globalAlpha = .8; const rg = ctx.createRadialGradient(ox, oy, 0, ox, oy, 26); rg.addColorStop(0, "#ffe9a8"); rg.addColorStop(1, "rgba(255,200,80,0)"); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(ox, oy, 28, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
          // scattered photon: wiggly outgoing packet above the beam axis
          const dist = 14 + v * Math.min(W * .23, H * .40); const sx = ox + Math.cos(th) * dist, sy = oy - Math.sin(th) * dist; wavy(ctx, sx - Math.cos(th) * 27, sy + Math.sin(th) * 27, sx, sy, "#e05a47", 3.2, 2.2, 2, s.frac * 62 + i); arrow(ctx, sx - Math.cos(th) * 5, sy + Math.sin(th) * 5, sx + Math.cos(th) * 4, sy - Math.sin(th) * 4, "#e05a47", 2.6); dot(ctx, sx, sy, 3.2, "#e05a47");
          // recoil electron: straight blue track below axis
          const ed = comptonRecoilDistance(v, r.energy_kev, r.electron_kinetic_kev, W, H); const ex = ox + Math.cos(ph) * ed, ey = oy + Math.sin(ph) * ed; ctx.save(); ctx.globalAlpha = .9; polyline(ctx, [[ox, oy], [ex, ey]], "#2b8ae2", 3.0); dot(ctx, ex, ey, 5.2, "#2b8ae2", T.paper); ctx.restore();
        }
      }
    },
  };
}
