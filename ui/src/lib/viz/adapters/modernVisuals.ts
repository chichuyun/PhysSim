import { runModel } from "../../models";
import { drawStageMath } from "../mathText";
import { arrow, dot, grid, indexAt, niceTick, polyline, type ViewAdapter } from "../stage";
import { revealScan, revealSeries } from "../chart";
import { renderBohrThree } from "../threeModern";
import { spectralColor } from "./opticsVisuals";
import { sech2Adapter as baseSech2, wellAdapter as baseWell, uncertaintyAdapter as baseUncertainty, debroglieAdapter as baseDebroglie, reldynAdapter as baseReldyn, lensingAdapter as baseLensing, openqAdapter as baseOpenq } from "./modernPhysics";
import { equipartitionAdapter as baseEquipartition } from "./equipartition";

function beamPath(x0: number, y0: number, x1: number, y1: number, bend: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * Math.pow(t, bend)]);
  }
  return pts;
}

/** Stern-Gerlach: silver-atom beam crossing the gradient magnet splits into
 * two spin branches onto a screen; branch brightness follows the current
 * analyzer-angle probabilities. */
export const spinAdapter: ViewAdapter<any> = {
  duration: 2.4,
  defaultMode: "schematic",
  modes: [],
  run: (p) => runModel("spin", { analyzer_angle_deg: p.analyzer_angle_deg, gradient_t_per_m: p.gradient_t_per_m, flight_length_m: p.flight_length_m, speed_m_s: p.speed_m_s, principal_n: p.principal_n, orbital_l: p.orbital_l, magnetic_m: p.magnetic_m }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const yb = H * 0.50;
    const xSrc = W * 0.055, xOven = W * 0.19, xMag = W * 0.48, xScr = W * 0.90;
    // Oven and collimated beam
    ctx.save(); ctx.fillStyle = "rgba(140,150,165,0.28)"; ctx.strokeStyle = T.border; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(xSrc, yb - 26, xOven - xSrc, 52, 8); ctx.fill(); ctx.stroke(); ctx.restore();
    drawStageMath(ctx, "\\text{银炉}", (xSrc + xOven) / 2, yb + 3, { size: 14, color: T.body, align: "center" });
    polyline(ctx, [[xOven, yb], [xMag - W * 0.075, yb]], T.speed, 2.2);
    // Magnet poles (N above, S below) with an inhomogeneous field gap.
    const magW = W * 0.15, gap = Math.min(H * 0.20, 68);
    ctx.save();
    ctx.fillStyle = "rgba(220,90,60,0.65)"; ctx.strokeStyle = T.error; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(xMag - magW / 2, yb - gap - 18, magW, 18, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(60,120,190,0.65)"; ctx.strokeStyle = T.speed;
    ctx.beginPath(); ctx.roundRect(xMag - magW / 2, yb + gap, magW, 18, 3); ctx.fill(); ctx.stroke();
    ctx.restore();
    drawStageMath(ctx, "N", xMag - magW / 2 - 10, yb - gap - 12, { size: 14, color: T.error });
    drawStageMath(ctx, "S", xMag - magW / 2 - 10, yb + gap + 12, { size: 14, color: T.speed });
    // A few field-gradient arrows in the gap.
    for (let k = 0; k < 5; k++) {
      const x = xMag - magW * 0.38 + k * magW * 0.19;
      arrow(ctx, x, yb - gap * 0.64, x, yb - gap * 0.18, T.muted, 1.0);
    }
    drawStageMath(ctx, "\\nabla B", xMag + magW * 0.42, yb - gap * 0.55, { size: 13, color: T.body });
    // Screen
    const sw = 16, st = H * 0.12, sb = H * 0.88;
    ctx.save(); ctx.fillStyle = "rgba(35,45,60,0.88)"; ctx.strokeStyle = T.border; ctx.lineWidth = 1.2;
    ctx.fillRect(xScr, st, sw, sb - st); ctx.strokeRect(xScr, st, sw, sb - st); ctx.restore();
    drawStageMath(ctx, "\\text{探测屏}", xScr + sw / 2, st - 8, { size: 14, color: T.body, align: "center" });
    const maxDefl = Math.max(1e-6, Math.abs(r.deflection_up_mm), Math.abs(r.deflection_down_mm));
    const maxPix = Math.min(H * 0.29, 96);
    const upY = yb - (r.deflection_up_mm / maxDefl) * maxPix;
    const downY = yb - (r.deflection_down_mm / maxDefl) * maxPix;
    // Branch paths and moving silver atoms.
    const branches: Array<{ y1: number; p: number; color: string; label: string }> = [
      { y1: upY, p: r.probability_up, color: T.speed, label: "自旋向上" },
      { y1: downY, p: r.probability_down, color: T.external, label: "自旋向下" },
    ];
    for (const b of branches) {
      if (b.p < 1e-6) continue;
      const path = beamPath(xMag - W * 0.05, yb, xScr + sw / 2, b.y1, 1.7);
      polyline(ctx, path, b.color, 1.9, { alpha: 0.30 + 0.65 * b.p });
      for (let k = 0; k < 4; k++) {
        const u = ((s.frac * 1.8 + k / 4) % 1);
        const idx = Math.min(path.length - 1, Math.floor(u * (path.length - 1)));
        dot(ctx, path[idx][0], path[idx][1], 3.4, b.color, T.paper);
      }
      dot(ctx, xScr + sw / 2, b.y1, 5.2, b.color, T.paper);
      drawStageMath(ctx, b.label, xScr - 6, b.y1 - 14, { size: 13, color: b.color, align: "right" });
    }
    drawStageMath(ctx, "\\text{斯特恩-盖拉赫磁铁}", xMag, yb + gap + 36, { size: 14, color: T.body, align: "center" });
  },
  charts(r, _s, T) {
    const a = Array.from({ length: 181 }, (_, i) => i);
    return [
      { title: "自旋投影概率 cos²(α/2), sin²(α/2)", series: [{ x: a, y: a.map((v) => (1 + Math.cos((v * Math.PI) / 180)) / 2), color: T.speed, width: 1.6 }, { x: a, y: a.map((v) => (1 - Math.cos((v * Math.PI) / 180)) / 2), color: T.external, width: 1.6 }], opts: { xLabel: "\\alpha°", yLabel: "probability", legend: false } },
      { title: "斯特恩-盖拉赫分裂", series: [{ x: [0, r.gradient_t_per_m], y: [0, r.splitting_mm], color: T.energy, width: 1.5 }], opts: { xLabel: "\\partial B_z/\\partial z\\,/\\,T/m", yLabel: "\\Delta\\,/\\,\\text{mm}", legend: false } },
    ] as any;
  },
  readouts(r) {
    return [{ label: "$P$ 自旋向上", value: r.probability_up.toFixed(4), unit: "", accent: true }, { label: "$P$ 自旋向下", value: r.probability_down.toFixed(4), unit: "" }, { label: "上束偏移", value: r.deflection_up_mm.toFixed(4), unit: "mm" }, { label: "两束分裂", value: r.splitting_mm.toFixed(4), unit: "mm" }, { label: "主壳容量 $2n^2$", value: String(r.shell_capacity), unit: "" }, { label: "亚壳容量 $2(2l+1)$", value: String(r.subshell_capacity), unit: "" }];
  },
};

export const bohrAdapter: ViewAdapter<any> = {
  duration: 4,
  defaultMode: "atom",
  modes: [],
  run: async (p) => {
    const r: any = await runModel("bohr", { n_low: p.n_low, n_max: p.n_max });
    return { ...r, __p: p };
  },
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const p = r.__p || {};
    const nmax = Math.max(1, Math.min(20, r.level_n.length ? r.level_n[r.level_n.length - 1] : (p.n_max || 8)));
    const nLow = Math.max(1, Math.min(nmax - 1, Math.round(p.n_low || r.transition_to[0] || 2)));
    const nFrom = Math.max(nLow + 1, Math.min(nmax, Math.round(p.transition_n || Math.max(nLow + 2, 4))));
    const tilt = Math.max(0, Math.min(80, Number.isFinite(p.tilt_deg) ? p.tilt_deg : 28));
    let ti = -1;
    for (let i = 0; i < r.transition_from.length; i++) {
      if (r.transition_from[i] === nFrom && r.transition_to[i] === nLow) { ti = i; break; }
    }
    if (ti < 0) ti = Math.max(0, Math.min(r.transition_from.length - 1, r.transition_from.indexOf(nFrom)));
    const wl = r.wavelength_nm[ti] ?? 0;
    renderBohrThree(ctx, W, H, { nmax, nFrom, nTo: nLow, wavelength_nm: wl, tilt_deg: tilt, frac: s.frac });
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.beginPath(); ctx.roundRect(W * 0.5 - 190, H - 42, 380, 30, 8); ctx.fill();
    ctx.restore();
    drawStageMath(ctx, `\\text{跃迁 }n_i=${nFrom}\\to n_f=${nLow}\\quad \\lambda=${wl.toFixed(1)}\\ \\text{nm}\\quad \\text{俯仰角 }${tilt.toFixed(0)}^\\circ`, W * 0.5, H - 27, { size: 14, color: T.body, align: "center", baseline: "middle" });
  },
  charts(r, _s, T) {
    const p = r.__p || {};
    const nmax = Math.max(1, r.level_n.length ? r.level_n[r.level_n.length - 1] : (p.n_max || 8));
    const nLow = Math.max(1, Math.min(nmax - 1, Math.round(p.n_low || 2)));
    const nFrom = Math.max(nLow + 1, Math.min(nmax, Math.round(p.transition_n || 4)));
    const Ei = (n: number) => -13.605693 / (n * n);
    // sorted stick spectrum
    const pairs = r.wavelength_nm.map((w: number, i: number) => ({ w, from: r.transition_from[i], to: r.transition_to[i] })).filter((q: any) => Number.isFinite(q.w)).sort((a: any, b: any) => a.w - b.w);
    const sx: number[] = [], sy: number[] = [];
    for (const q of pairs) { sx.push(q.w, q.w, NaN); sy.push(0, 1, NaN); }
    const wlSel = (() => {
      const hit = pairs.find((q: any) => q.from === nFrom && q.to === nLow);
      if (hit) return hit.w;
      const e = Math.abs(Ei(nFrom) - Ei(nLow));
      return 1239.84198 / Math.max(1e-9, e);
    })();
    const selStick = [{ x: [wlSel, wlSel], y: [0, 1.05], color: T.speed, width: 2.6 }];
    const hl = [
      { x: [nFrom, nLow], y: [Ei(nFrom), Ei(nLow)], color: T.speed, width: 0, points: true, pointSize: 6 },
    ];
    return [
      { title: "能级与选定跃迁", hint: "", series: [{ x: r.level_n, y: r.level_energy_ev, color: T.border, width: 1.4, points: true, pointSize: 3 }, ...hl], opts: { xLabel: "n", yLabel: "E_n\\,/\\,\\text{eV}", legend: false, xMin: 0, xMax: nmax + 0.6, pad: { l: 76, r: 20, t: 16, b: 54 } } },
      { title: "线系发射光谱", hint: "", series: [{ x: sx, y: sy, color: T.external, width: 1.5 }, ...selStick], opts: { xLabel: "\\lambda\\,/\\,\\text{nm}", yLabel: "I_{\\text{rel}}", legend: false, yMin: 0, yMax: 1.15, markerX: wlSel, markerY: 1, pad: { l: 76, r: 20, t: 16, b: 54 } } },
    ] as any;
  },
  readouts(r) {
    const p = r.__p || {};
    const nmax = Math.max(1, r.level_n.length ? r.level_n[r.level_n.length - 1] : (p.n_max || 8));
    const nLow = Math.max(1, Math.min(nmax - 1, Math.round(p.n_low || 2)));
    const nFrom = Math.max(nLow + 1, Math.min(nmax, Math.round(p.transition_n || 4)));
    const hitIdx = r.transition_from.findIndex((n: number, i: number) => n === nFrom && r.transition_to[i] === nLow);
    const wl = hitIdx >= 0 ? r.wavelength_nm[hitIdx] : 1239.84198 / Math.max(1e-9, Math.abs(-13.605693 / (nFrom * nFrom) + 13.605693 / (nLow * nLow)));
    const dE = Math.abs(-13.605693 / (nFrom * nFrom) + 13.605693 / (nLow * nLow));
    return [
      { label: "跃迁初态 $n_i$", value: String(nFrom), unit: "", accent: true },
      { label: "跃迁末态 $n_f$", value: String(nLow), unit: "" },
      { label: "发射波长", value: wl.toFixed(3), unit: "nm" },
      { label: "光子能量", value: dE.toFixed(4), unit: "eV" },
      { label: "线系", value: r.series_name, unit: "" },
      { label: "线系极限", value: r.series_limit_nm.toFixed(3), unit: "nm" },
    ];
  },
};

function lorentzLive(r: any, frac: number) {
  const restL = Number.isFinite(r.rest_length_m) ? r.rest_length_m : r.contracted_length_m * r.gamma;
  const properTau = Number.isFinite(r.proper_lifetime_us) ? r.proper_lifetime_us : r.dilated_lifetime_us / r.gamma;
  const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * Math.max(0, Math.min(1, frac)));
  const bmax = Math.max(0.2, Math.min(0.99999, r.beta));
  const bmin = Math.min(0.05, bmax * 0.5);
  const beta = bmin + (bmax - bmin) * u;
  const gamma = 1 / Math.sqrt(Math.max(1e-12, 1 - beta * beta));
  const length = restL / gamma;
  const tau = properTau * gamma;
  const decay = beta * 299792458 * tau * 1e-6;
  const survival = Math.exp(-r.lab_distance_m / Math.max(1e-9, decay));
  return { beta, gamma, length, tau, decay, survival, u };
}

function drawGammaInset(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: any, live: any, T: any) {
  drawStageMath(ctx, "\\gamma\\ \\text{随}\\ \\beta\\ \\text{变化}", x + 18, y + 20, { size: 16, color: T.ink, baseline: "middle" });
  const pl = x + 62, pr = x + w - 18, pt = y + 48, pb = y + h - 44;
  const bs = r.scan_beta as number[], gs = r.scan_gamma as number[];
  const bmax = Math.max(0.5, Math.min(0.99999, bs[bs.length - 1] ?? 0.99));
  let gmax = 1;
  for (let i = 0; i < gs.length; i++) if (bs[i] <= live.beta + 1e-9) gmax = Math.max(gmax, gs[i]);
  gmax = Math.max(2, Math.ceil(gmax));
  const X = (b: number) => pl + (Math.max(0, Math.min(bmax, b)) / bmax) * (pr - pl);
  const Y = (g: number) => pb - (Math.min(gmax, Math.max(0, g)) / gmax) * (pb - pt);
  ctx.save();
  ctx.strokeStyle = "rgba(71,85,105,0.75)"; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(pl, pt); ctx.lineTo(pl, pb); ctx.lineTo(pr, pb); ctx.stroke();
  ctx.strokeStyle = "rgba(148,163,184,0.35)"; ctx.lineWidth = 1;
  // normal x ticks (beta) and y ticks (gamma)
  const nx = 4, ny = Math.min(6, Math.max(2, gmax));
  for (let k = 1; k <= nx; k++) {
    const xx = pl + ((pr - pl) * k) / nx;
    ctx.beginPath(); ctx.moveTo(xx, pb); ctx.lineTo(xx, pb + 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(xx, pt); ctx.lineTo(xx, pb); ctx.stroke();
    drawStageMath(ctx, ((bmax * k) / nx).toFixed(2).replace(/0+$/, "").replace(/\.$/, ""), xx, pb + 15, { size: 15, color: T.muted, align: "center", baseline: "middle" });
  }
  drawStageMath(ctx, "0", pl, pb + 15, { size: 15, color: T.muted, align: "center", baseline: "middle" });
  for (let k = 1; k <= ny; k++) {
    const yy = pb - ((pb - pt) * k) / ny;
    ctx.beginPath(); ctx.moveTo(pl - 4, yy); ctx.lineTo(pl, yy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(pl, yy); ctx.lineTo(pr, yy); ctx.stroke();
    const yTick = Number(((gmax * k) / ny).toPrecision(1));
    drawStageMath(ctx, String(yTick), pl - 10, yy, { size: 15, color: T.muted, align: "right", baseline: "middle" });
  }
  ctx.restore();
  // faint full curve + bright scanned part
  const all: Array<[number, number]> = bs.map((b, i) => [X(b), Y(gs[i])]);
  polyline(ctx, all, "rgba(59,130,246,0.25)", 1.5);
  const livePts: Array<[number, number]> = [];
  for (let i = 0; i < bs.length; i++) { if (bs[i] <= live.beta + 1e-9) livePts.push([X(bs[i]), Y(gs[i])]); }
  livePts.push([X(live.beta), Y(live.gamma)]);
  polyline(ctx, livePts, T.speed, 2.2);
  dot(ctx, X(live.beta), Y(live.gamma), 4.2, T.external, T.paper);
  drawStageMath(ctx, "\\beta", pr, pb + 34, { size: 16, color: T.muted, align: "right", baseline: "middle" });
  drawStageMath(ctx, "\\gamma", pl - 48, pt, { size: 16, color: T.muted, align: "left", baseline: "middle" });
  drawStageMath(ctx, `\\gamma=${live.gamma.toFixed(2)}`, pr, pt - 12, { size: 15, color: T.speed, align: "right" });
}

export const lorentzAdapter: ViewAdapter<any> = {
  duration: 6,
  defaultMode: "ship",
  modes: [],
  run: (p) => runModel("lorentz", { beta: p.beta, proper_lifetime_us: p.proper_lifetime_us, lab_distance_m: p.lab_distance_m, rest_length_m: p.rest_length_m, scan_points: p.scan_points }),
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const live = lorentzLive(r, s.frac);
    const xLeft = W * 0.18;
    const L0 = Math.min(W * 0.46, 290);
    const yRest = H * 0.22, yLab = H * 0.43;
    const ship = (x: number, y: number, len: number, color: string, glow = false) => {
      if (glow) {
        const g = ctx.createRadialGradient(x + len * 0.5, y, 4, x + len * 0.5, y, len * 0.72);
        g.addColorStop(0, "rgba(255,150,50,0.20)"); g.addColorStop(1, "rgba(255,150,50,0)");
        ctx.save(); ctx.fillStyle = g; ctx.fillRect(x - 40, y - 42, len + 100, 84); ctx.restore();
      }
      ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = T.border; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(x, y - 14, len, 28, Math.min(14, len * 0.35)); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + len - 2, y - 7); ctx.lineTo(x + len + 22, y); ctx.lineTo(x + len - 2, y + 7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = T.paper;
      const winCount = len > 70 ? 4 : 2;
      for (let k = 0; k < winCount; k++) { ctx.beginPath(); ctx.arc(x + len * (0.24 + 0.62 * k / Math.max(1, winCount - 1)), y, 3.2, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    };
    // Moving star streaks: apparent speed tracks the instantaneous beta.
    for (let k = 0; k < 16; k++) {
      const speed = 0.5 + 2.8 * live.beta;
      const sx = (((k / 16) * (W + 200) - s.frac * W * speed) % (W + 200) + (W + 200)) % (W + 200) - 100;
      const len = 10 + 18 * live.beta + (k % 3) * 8;
      polyline(ctx, [[sx, yLab - 46 - (k % 4) * 8], [Math.max(0, sx - len), yLab - 46 - (k % 4) * 8]], "rgba(100,120,140,0.24)", 1.2);
    }
    ship(xLeft, yRest, L0, "rgba(31,119,180,0.55)");
    ship(xLeft, yLab, Math.max(12, L0 / live.gamma), "rgba(255,127,14,0.65)", true);
    const dim = (y: number, len: number, color: string) => {
      arrow(ctx, xLeft, y + 20, xLeft + len, y + 20, color, 1.2);
      polyline(ctx, [[xLeft, y + 25], [xLeft, y + 15]], color, 1.2);
      polyline(ctx, [[xLeft + len, y + 25], [xLeft + len, y + 15]], color, 1.2);
    };
    dim(yRest, L0, T.speed); dim(yLab, Math.max(12, L0 / live.gamma), T.external);
    drawStageMath(ctx, "\\text{静止系：固有长度 }L_0", xLeft, yRest - 30, { size: 14.5, color: T.body });
    drawStageMath(ctx, `\\text{实验室系：}L=L_0/\\gamma=${live.length.toFixed(2)}\\ \\text{m}`, xLeft, yLab - 30, { size: 14.5, color: T.body });
    drawStageMath(ctx, `\\beta=${live.beta.toFixed(3)}`, xLeft + L0 + 34, yRest + 4, { size: 15, color: T.speed });
    drawStageMath(ctx, `\\beta=${live.beta.toFixed(3)}`, xLeft + Math.max(12, L0 / live.gamma) + 34, yLab + 4, { size: 15, color: T.external });
    // Live scan readout: bottom-left, transparent background, no frame.
    ctx.save(); ctx.shadowColor = "rgba(255,255,255,0.95)"; ctx.shadowBlur = 5;
    drawStageMath(ctx, "\\text{参数扫描：速度参数 }\\beta", xLeft * 0.7, H - 72, { size: 13.5, color: T.ink, baseline: "middle" });
    drawStageMath(ctx, `\\beta=${live.beta.toFixed(3)},\\quad \\gamma=${live.gamma.toFixed(3)}`, xLeft * 0.7, H - 50, { size: 13, color: T.speed, baseline: "middle" });
    drawStageMath(ctx, `L=${live.length.toFixed(2)}\\ \\text{m},\\quad \\gamma\\tau_0=${live.tau.toFixed(2)}\\ \\mu\\text{s}`, xLeft * 0.7, H - 28, { size: 13, color: T.external, baseline: "middle" });
    ctx.restore();
    // Embedded gamma-beta inset at the lower-right blank area.
    const insetW = Math.max(330, Math.round(W * 0.32)), insetH = Math.max(210, Math.round(H * 0.42));
    drawGammaInset(ctx, W - insetW - 14, H - insetH - 14, insetW, insetH, r, live, T);
  },
  charts(r, s, T) {
    const f = Math.max(0, Math.min(1, s.frac));
    const live = lorentzLive(r, s.frac);
    const m = [{ x: r.scan_beta, y: r.scan_gamma, color: T.speed, width: 1.8 }];
    const t = [{ x: r.scan_beta, y: r.scan_gamma, color: T.external, width: 1.8 }];
    const restL = Number.isFinite(r.rest_length_m) ? r.rest_length_m : r.contracted_length_m * r.gamma;
    const lenRatio = (r.scan_gamma as number[]).map((g) => restL / g / Math.max(1e-12, restL));
    const lSeries = [{ x: r.scan_beta, y: lenRatio, color: T.energy, width: 1.8 }];
    const pad = { l: 68, r: 16, t: 14, b: 54 };
    return [
      { title: "质量随速度变化", hint: "", series: revealScan(m, f), opts: { xLabel: "\\beta", yLabel: "m\\,/\\,m_0", legend: false, markerX: live.beta, markerY: live.gamma, pad } },
      { title: "时间随速度变化", hint: "", series: revealScan(t, f), opts: { xLabel: "\\beta", yLabel: "t\\,/\\,t_0", legend: false, markerX: live.beta, markerY: live.gamma, pad } },
      { title: "长度随速度变化", hint: "", series: revealScan(lSeries as any, f), opts: { xLabel: "\\beta", yLabel: "L\\,/\\,L_0", legend: false, markerX: live.beta, markerY: 1 / live.gamma, yMin: 0, yMax: 1.05, pad } },
    ] as any;
  },
  readouts(r) {
    return [{ label: "洛伦兹因子 $\\gamma$", value: r.gamma.toFixed(5), unit: "", accent: true }, { label: "实验室寿命", value: r.dilated_lifetime_us.toFixed(4), unit: "μs" }, { label: "平均衰变长度", value: r.mean_decay_length_m.toFixed(1), unit: "m" }, { label: "给定距离存活率", value: (r.survival_probability * 100).toFixed(3), unit: "%" }, { label: "收缩后长度", value: r.contracted_length_m.toFixed(4), unit: "m" }, { label: "$\\beta$", value: r.beta.toFixed(5), unit: "" }];
  },
  cursorLabel: (r, frac) => {
    const live = lorentzLive(r, frac);
    return `$\\beta=${live.beta.toFixed(3)}$`;
  },
};

export const sech2Adapter: ViewAdapter<any> = {
  ...baseSech2,
  defaultMode: "wave",
  modes: [],
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const x = r.x_nm as number[];
    const n = x.length;
    const xmin = x[0], xmax = x[n - 1];
    const padX = 28;
    const px = (xx: number) => padX + ((xx - xmin) / Math.max(1e-12, xmax - xmin)) * (W - padX * 2);
    const potMax = Math.max(1e-12, ...(r.potential_ev as number[]));
    const potTop = 26, potH = H * 0.22;
    // sech² barrier
    const pv: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) pv.push([px(x[i]), potTop + potH * (1 - r.potential_ev[i] / potMax)]);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pv[0][0], potTop + potH);
    for (const p of pv) ctx.lineTo(p[0], p[1]);
    ctx.lineTo(pv[pv.length - 1][0], potTop + potH);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,127,14,0.16)"; ctx.fill();
    ctx.strokeStyle = T.external; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.restore();
    drawStageMath(ctx, "\\text{势垒 }V(x)=\\operatorname{sech}^2", padX, 18, { size: 14, color: T.body });
    // Wave-packet density: morph from the initial to the final distribution as
    // the playback time advances (a visual interpolation of the two computed states).
    const u = Math.max(0, Math.min(1, s.frac));
    const peak = Math.max(1e-12, ...(r.probability_initial as number[]), ...(r.probability_final as number[]));
    const yBase = H - 30, hW = H * 0.48;
    const current: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) {
      const prob = (1 - u) * r.probability_initial[i] + u * r.probability_final[i];
      current.push([px(x[i]), yBase - (prob / peak) * hW]);
    }
    // faint initial and final guides
    ctx.save(); ctx.globalAlpha = 0.22; ctx.strokeStyle = T.external; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < n; i++) { const yy = yBase - (r.probability_initial[i] / peak) * hW; if (i === 0) ctx.moveTo(px(x[i]), yy); else ctx.lineTo(px(x[i]), yy); }
    ctx.stroke(); ctx.restore();
    ctx.save(); ctx.globalAlpha = 0.22; ctx.strokeStyle = T.energy; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < n; i++) { const yy = yBase - (r.probability_final[i] / peak) * hW; if (i === 0) ctx.moveTo(px(x[i]), yy); else ctx.lineTo(px(x[i]), yy); }
    ctx.stroke(); ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.moveTo(current[0][0], yBase);
    for (const p of current) ctx.lineTo(p[0], p[1]);
    ctx.lineTo(current[current.length - 1][0], yBase); ctx.closePath();
    ctx.fillStyle = "rgba(31,119,180,0.16)"; ctx.fill();
    ctx.strokeStyle = T.speed; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.restore();
    drawStageMath(ctx, "\\text{波包概率密度 }|\\psi|^2", padX, H - 8, { size: 14, color: T.body });
  },
};

export const wellAdapter: ViewAdapter<any> = {
  ...baseWell,
  defaultMode: "levels",
  modes: [],
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    // Left: infinite square well with the selected eigenfunction.
    const lx0 = 30, lx1 = W * 0.39, ly0 = 32, ly1 = H - 38;
    const wall = (x: number) => {
      ctx.save(); ctx.strokeStyle = T.ink; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, ly0); ctx.lineTo(x, ly1); ctx.stroke(); ctx.restore();
    };
    wall(lx0); wall(lx1);
    polyline(ctx, [[lx0, ly1], [lx1, ly1]], T.border, 1.4);
    const nq = Math.max(1, Math.round(r.quantum_number));
    const fn: Array<[number, number]> = [];
    const cy = (ly0 + ly1) / 2;
    for (let i = 0; i <= 140; i++) {
      const t = i / 140;
      fn.push([lx0 + t * (lx1 - lx0), cy - Math.sin(nq * Math.PI * t) * (ly1 - ly0) * 0.27]);
    }
    polyline(ctx, fn, T.speed, 2.3);
    drawStageMath(ctx, `\\text{无限深势阱 }n=${nq}`, (lx0 + lx1) / 2, ly0 - 10, { size: 14, color: T.body, align: "center" });
    // Right: rectangular barrier and a wave incident from the left.
    const rx0 = W * 0.47, rx1 = W * 0.79;
    const baseY = H - 40, topY = 60;
    const vmax = Math.max(1e-9, r.barrier_height_ev, r.particle_energy_ev);
    const scale = (baseY - topY) / vmax;
    const bh = r.barrier_height_ev * scale;
    const bw = Math.max(0, (r.barrier_width_nm / Math.max(1e-9, r.well_width_nm + r.barrier_width_nm + 1)) * (rx1 - rx0) * 2.4);
    const bx = W * 0.625;
    if (bw > 0.5) {
      ctx.save(); ctx.fillStyle = "rgba(255,127,14,0.20)"; ctx.strokeStyle = T.external; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.rect(bx, baseY - bh, bw, bh); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    const eY = baseY - r.particle_energy_ev * scale;
    ctx.save(); ctx.strokeStyle = T.energy; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(rx0, eY); ctx.lineTo(rx1, eY); ctx.stroke(); ctx.restore();
    const amp = Math.min(22, Math.max(6, (H - 120) * 0.12));
    const wave = (xa: number, xb: number, phaseShift: number): Array<[number, number]> => {
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= 80; i++) {
        const t = i / 80, xx = xa + (xb - xa) * t;
        pts.push([xx, eY - Math.sin(t * Math.PI * 8 + s.frac * Math.PI * 4 + phaseShift) * amp]);
      }
      return pts;
    };
    polyline(ctx, wave(rx0, Math.max(rx0 + 2, bx), 0), T.speed, 2.0);
    if (bw > 0.5) {
      const decay = Math.exp(-Math.max(0, r.decay_constant_nm_inv) * r.barrier_width_nm * 0.7);
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        pts.push([bx + bw * t, eY - Math.sin(s.frac * Math.PI * 4) * amp * Math.exp(-Math.max(0, r.decay_constant_nm_inv) * r.barrier_width_nm * t)]);
      }
      polyline(ctx, pts, T.external, 1.8);
      const ampR = amp * Math.sqrt(Math.max(0, r.barrier_transmission)) * (0.35 + 0.65 * decay);
      const ptsR: Array<[number, number]> = [];
      for (let i = 0; i <= 80; i++) {
        const t = i / 80, xx = bx + bw + t * (rx1 - bx - bw);
        ptsR.push([xx, eY - Math.sin(t * Math.PI * 8 + s.frac * Math.PI * 4) * ampR]);
      }
      polyline(ctx, ptsR, T.speed, 1.8, { alpha: 0.8 });
    } else {
      polyline(ctx, wave(bx, rx1, 0), T.speed, 2.0);
    }
    drawStageMath(ctx, "\\text{矩形势垒隧穿}", (rx0 + rx1) / 2, 34, { size: 14, color: T.body, align: "center" });
    drawStageMath(ctx, "E", rx0 - 2, eY - 10, { size: 14, color: T.energy });
  },
};

export const uncertaintyAdapter: ViewAdapter<any> = {
  ...baseUncertainty,
  defaultMode: "position",
  modes: [],
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    // Position-space wave packet on the left, with a slit-size marker.
    const lx0 = 28, lx1 = W * 0.56, base = H - 36, top = 34;
    const x = r.x_nm as number[], px = r.probability_x as number[];
    let pmax = 1e-12;
    for (const v of px) if (v > pmax) pmax = v;
    const x0 = x[0], x1 = x[x.length - 1];
    const xpix = (v: number) => lx0 + ((v - x0) / Math.max(1e-12, x1 - x0)) * (lx1 - lx0);
    ctx.save();
    ctx.beginPath(); ctx.moveTo(lx0, base);
    for (let i = 0; i < x.length; i++) ctx.lineTo(xpix(x[i]), base - (px[i] / pmax) * (base - top - 30));
    ctx.lineTo(lx1, base); ctx.closePath();
    ctx.fillStyle = "rgba(31,119,180,0.18)"; ctx.fill();
    ctx.strokeStyle = T.speed; ctx.lineWidth = 2.3; ctx.stroke();
    ctx.restore();
    drawStageMath(ctx, "\\text{位置概率密度 }|\\psi(x)|^2", lx0, 20, { size: 14, color: T.body });
    // A translucent illustration of the slit opening around the packet width.
    const cxp = xpix(0);
    const slitHalf = Math.min(14, Math.max(3, (r.delta_x_nm / Math.max(1e-12, x1 - x0)) * (lx1 - lx0) * 0.6));
    ctx.save();
    ctx.strokeStyle = T.external; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(cxp - slitHalf, top); ctx.lineTo(cxp - slitHalf, base + 8); ctx.moveTo(cxp + slitHalf, top); ctx.lineTo(cxp + slitHalf, base + 8); ctx.stroke();
    ctx.restore();
    drawStageMath(ctx, "\\text{狭缝宽度 }\\Delta x", cxp, base + 8, { size: 13, color: T.external, align: "center" });
    // Momentum-space distribution rendered as an opaque observation screen.
    const sx = W * 0.64, sw = Math.min(150, W * 0.18), sy = 30, sh = H - 62;
    drawStageMath(ctx, "\\text{动量空间分布}", sx + sw / 2, sy - 11, { size: 14, color: T.body, align: "center" });
    ctx.save(); ctx.fillStyle = "#0a111c"; ctx.fillRect(sx, sy, sw, sh); ctx.strokeStyle = T.border; ctx.lineWidth = 1.2; ctx.strokeRect(sx, sy, sw, sh); ctx.restore();
    const pk = r.probability_k as number[];
    let kmax = 1e-12; for (const v of pk) if (v > kmax) kmax = v;
    const rows = Math.min(420, Math.max(140, Math.round(sh)));
    for (let j = 0; j < rows; j++) {
      const idx = Math.min(pk.length - 1, Math.floor((j / rows) * pk.length));
      const b = Math.pow(Math.max(0, Math.min(1, pk[idx] / kmax)), 0.65);
      ctx.fillStyle = `rgba(255,180,70,${0.025 + 0.975 * b})`;
      ctx.fillRect(sx + 1, sy + (j / rows) * sh, sw - 2, sh / rows + 0.8);
    }
    // Waves going from the position packet toward the screen.
    for (let k = 0; k < 3; k++) {
      ctx.save(); ctx.strokeStyle = "rgba(200,130,30,0.20)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(lx1 - 4, base - 40 - k * 18); ctx.lineTo(sx, sy + sh * (0.3 + 0.2 * k)); ctx.stroke(); ctx.restore();
    }
  },
};

type DeMode = "sc" | "bcc" | "fcc" | "hcp" | "diamond";
const DE_LABELS: Record<DeMode, string> = { sc: "简单立方", bcc: "体心立方", fcc: "面心立方", hcp: "密排六方", diamond: "金刚石立方" };
type F3 = [number, number, number];

function deCell(mode: DeMode, a: number, c: number): { atoms: F3[]; edges: Array<[F3, F3]> } {
  if (mode === "hcp") {
    // Normalized base height; actual a and c scaling is applied independently in draw().
    const h = 0.86;
    const R = 0.52;
    const bot: F3[] = [], top: F3[] = [];
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2;
      bot.push([R * Math.cos(ang), -h / 2, R * Math.sin(ang)]);
      top.push([R * Math.cos(ang), h / 2, R * Math.sin(ang)]);
    }
    const inner: F3[] = [];
    for (let k = 0; k < 3; k++) {
      const ang = Math.PI / 6 + (k / 3) * Math.PI * 2;
      inner.push([0.30 * Math.cos(ang), 0, 0.30 * Math.sin(ang)]);
    }
    const edges: Array<[F3, F3]> = [];
    for (let k = 0; k < 6; k++) {
      const j = (k + 1) % 6;
      edges.push([bot[k], bot[j]], [top[k], top[j]], [bot[k], top[k]]);
    }
    return { atoms: [...bot, ...top, ...inner], edges };
  }
  const c4: F3[] = [];
  for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) c4.push([x, y, z]);
  const edges: Array<[F3, F3]> = [];
  for (let i = 0; i < c4.length; i++) for (let j = i + 1; j < c4.length; j++) {
    const d = Math.abs(c4[i][0] - c4[j][0]) + Math.abs(c4[i][1] - c4[j][1]) + Math.abs(c4[i][2] - c4[j][2]);
    if (Math.abs(d - 1) < 1e-6) edges.push([c4[i], c4[j]]);
  }
  const atoms: F3[] = [...c4];
  if (mode === "bcc") {
    atoms.push([0, 0, 0]);
  } else if (mode === "fcc") {
    atoms.push([0, -0.5, -0.5], [0, 0.5, -0.5], [0, -0.5, 0.5], [0, 0.5, 0.5], [-0.5, 0, -0.5], [0.5, 0, -0.5], [-0.5, 0, 0.5], [0.5, 0, 0.5], [-0.5, -0.5, 0], [-0.5, 0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0]);
  } else if (mode === "diamond") {
    atoms.push([0, -0.5, -0.5], [0, 0.5, -0.5], [0, -0.5, 0.5], [0, 0.5, 0.5], [-0.5, 0, -0.5], [0.5, 0, -0.5], [-0.5, 0, 0.5], [0.5, 0, 0.5], [-0.5, -0.5, 0], [-0.5, 0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0]);
    for (const p of [[0.25, 0.25, 0.25], [0.25, 0.75, 0.75], [0.75, 0.25, 0.75], [0.75, 0.75, 0.25]]) atoms.push([p[0] - 0.5, p[1] - 0.5, p[2] - 0.5]);
  }
  return { atoms, edges };
}

function deFirstG(mode: DeMode): number {
  if (mode === "bcc") return Math.SQRT2;
  if (mode === "fcc") return 2;
  if (mode === "diamond") return 2 * Math.SQRT2;
  return 1;
}

interface DeSpot { x: number; y: number; I: number }
function deSpots(mode: DeMode, a: number, c: number, lam: number, orderMax: number): DeSpot[] {
  const out: DeSpot[] = [];
  const C = 0.5;
  const hm = Math.max(1, Math.round(orderMax)) * 2;
  if (mode === "hcp") {
    for (let p = -hm; p <= hm; p++) for (let q = -hm; q <= hm; q++) {
      if (p === 0 && q === 0) continue;
      const x = C * (lam / a) * (p + q * 0.5);
      const y = C * (lam / a) * (q * Math.sqrt(3) / 2) * (a / Math.max(1e-6, c));
      const rr = Math.hypot(x, y);
      if (rr > 1.10) continue;
      out.push({ x, y, I: 1 / (1 + 2.4 * rr * rr) });
    }
  } else {
    for (let h = -hm; h <= hm; h++) for (let k = -hm; k <= hm; k++) {
      if (h === 0 && k === 0) continue;
      if (mode === "bcc" && ((h + k) % 2 !== 0)) continue;
      if ((mode === "fcc" || mode === "diamond") && (h % 2 !== 0 || k % 2 !== 0)) continue;
      if (mode === "diamond" && (((h + k) % 4 + 4) % 4 !== 0)) continue;
      const x = C * (lam / a) * h;
      const y = C * (lam / a) * k;
      const rr = Math.hypot(x, y);
      if (rr > 1.10) continue;
      out.push({ x, y, I: 1 / (1 + 2.4 * rr * rr) });
    }
  }
  return out;
}

function deBraggDeg(lam: number, d: number): number {
  const s = lam / (2 * Math.max(1e-9, d));
  if (!Number.isFinite(s) || s >= 1) return NaN;
  return Math.asin(s) * 180 / Math.PI;
}

const fmtVolt = (v: number) => (v === 0 ? "0" : `${Math.round(v)}`);

export const debroglieAdapter: ViewAdapter<any> = {
  ...baseDebroglie,
  duration: 4,
  timeLabel: "动画",
  defaultMode: "sc",
  modes: [{ id: "sc", label: "简单立方" }, { id: "bcc", label: "体心立方" }, { id: "fcc", label: "面心立方" }, { id: "hcp", label: "密排六方" }, { id: "diamond", label: "金刚石立方" }],
  run: async (p) => {
    const a = Number.isFinite(p.cell_a_nm) ? p.cell_a_nm : 0.35;
    const r: any = await runModel("debroglie", {
      accelerating_voltage_v: p.accelerating_voltage_v,
      crystal_spacing_nm: a,
      order_max: p.order_max,
      angle_span_deg: p.angle_span_deg,
      samples: p.samples,
    });
    return { ...r, __p: p };
  },
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const p = r.__p || {};
    const mode = ((s.mode || "sc") as DeMode);
    const cell: DeMode = (mode in DE_LABELS ? mode : "sc");
    (r as any).__mode = cell;
    s.mode = cell;
    const a = Number.isFinite(p.cell_a_nm) ? p.cell_a_nm : 0.35;
    const c = Number.isFinite(p.cell_c_nm) ? p.cell_c_nm : 0.57;
    const U = Number.isFinite(p.accelerating_voltage_v) ? p.accelerating_voltage_v : 54;
    const orderMax = Number.isFinite(p.order_max) ? p.order_max : 3;
    const lam = 1.226426 / Math.sqrt(Math.max(1e-6, U));
    const { atoms, edges } = deCell(cell, a, c);
    const spots = deSpots(cell, a, c, lam, orderMax);

    // ---- Left: 3-D rotating unit cell. a and c scale the cell independently and visibly.
    const cx = W * 0.38 - 60, cy = H * 0.56;
    const R = Math.min(W * 0.175, H * 0.25);
    const sa = Math.max(0.72, Math.min(1.35, a / 0.35));
    const hs = cell === "hcp" ? Math.max(0.65, Math.min(1.35, c / 0.57)) : sa;
    const yaw = 0.62 + s.frac * Math.PI * 2;
    const pitch = 0.46;
    const proj = (v: F3): [number, number, number] => {
      const vx = v[0] * sa, vy = v[1] * hs, vz = v[2] * sa;
      const x1 = vx * Math.cos(yaw) - vz * Math.sin(yaw);
      const z1 = vx * Math.sin(yaw) + vz * Math.cos(yaw);
      const y2 = vy * Math.cos(pitch) - z1 * Math.sin(pitch);
      const z2 = vy * Math.sin(pitch) + z1 * Math.cos(pitch);
      return [cx + x1 * R, cy - y2 * R, z2];
    };
    // Cell frame edges.
    for (const [pa, pb] of edges) {
      const qa = proj(pa), qb = proj(pb);
      ctx.save(); ctx.strokeStyle = "rgba(71,85,105,0.78)"; ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.moveTo(qa[0], qa[1]); ctx.lineTo(qb[0], qb[1]); ctx.stroke(); ctx.restore();
    }
    // Atoms: far to near.
    const pa2 = atoms.map((v) => { const q = proj(v); return { x: q[0], y: q[1], z: q[2] }; }).sort((u, v) => u.z - v.z);
    const baseCol = cell === "hcp" ? [167, 139, 250] : cell === "diamond" ? [45, 212, 191] : cell === "fcc" ? [96, 165, 250] : cell === "bcc" ? [251, 146, 60] : [56, 189, 248];
    for (const q of pa2) {
      const depth = Math.max(0, Math.min(1, (q.z + 0.75) / 1.5));
      const rad = (3.5 + 2.3 * depth) * Math.max(0.9, Math.min(1.3, R / 140));
      const g = ctx.createRadialGradient(q.x - rad * 0.32, q.y - rad * 0.36, rad * 0.1, q.x, q.y, rad);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.35, `rgb(${Math.round(baseCol[0] * 0.55 + 100)},${Math.round(baseCol[1] * 0.55 + 100)},${Math.round(baseCol[2] * 0.55 + 100)})`);
      g.addColorStop(1, `rgb(${baseCol[0]},${baseCol[1]},${baseCol[2]})`);
      ctx.save(); ctx.fillStyle = g; ctx.strokeStyle = "rgba(15,23,42,0.35)"; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(q.x, q.y, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    // ---- Right-hand detector geometry (needed early so diffracted electrons can aim at real Bragg spots).
    const side = Math.min(W * 0.44 * 1.2, H * 0.82 * 1.2);
    const scx = W * 0.73, scy = H * 0.50;
    const screenHalf = side / 2 - 8;
    // A bunch of incident electrons from the far left; after passing the lattice most continue as
    // orange diffracted electrons heading toward discrete Bragg spots on the 2-D detector.
    const bx0 = 18, cellExitX = cx + R * 0.78;
    const N_e = 9;
    const targets = spots.length ? [spots[0], spots[Math.floor(spots.length / 3)], spots[Math.floor(2 * spots.length / 3)], spots[spots.length - 1]] : [{ x: 0, y: 0, I: 1 }];
    for (let i = 0; i < N_e; i++) {
      const offset = ((i % 5) - 2) * Math.min(13, H * 0.018);
      const phase = ((s.frac * (0.72 + 0.22 * Math.sqrt(U / 120)) + i / N_e) % 1 + 1) % 1;
      if (phase < 0.56) {
        // Incident electron: blue, streaming rightwards from the left edge.
        const u = phase / 0.56;
        const ex = bx0 + (cellExitX - bx0) * u, ey = cy + offset * (1 - 0.35 * u);
        for (let k = 1; k <= 5; k++) {
          const tx = Math.max(bx0, ex - k * 11);
          dot(ctx, tx, ey, Math.max(1.2, 2.4 - k * 0.28), `rgba(37,99,235,${Math.max(0.05, 0.34 - k * 0.055)})`);
        }
        const gl = ctx.createRadialGradient(ex, ey, 0, ex, ey, 14);
        gl.addColorStop(0, "rgba(125,211,252,0.9)"); gl.addColorStop(0.45, "rgba(37,99,235,0.25)"); gl.addColorStop(1, "rgba(37,99,235,0)");
        ctx.save(); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(ex, ey, 14, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        dot(ctx, ex, ey, 3.9, T.speed, T.paper);
      } else {
        // Diffracted electron: orange, deflected from the cell toward a Bragg spot on the detector.
        const u = (phase - 0.56) / 0.44;
        const tgt = targets[i % targets.length];
        const tx = scx + tgt.x * screenHalf, ty = scy - tgt.y * screenHalf;
        const sx = cellExitX, sy = cy + offset * 0.65;
        const ex = sx + (tx - sx) * u, ey = sy + (ty - sy) * u;
        const ux = (tx - sx) / Math.max(1e-6, Math.hypot(tx - sx, ty - sy));
        const uy = (ty - sy) / Math.max(1e-6, Math.hypot(tx - sx, ty - sy));
        for (let k = 1; k <= 5; k++) {
          dot(ctx, ex - ux * k * 10, ey - uy * k * 10, Math.max(1.1, 2.3 - k * 0.27), `rgba(234,88,12,${Math.max(0.05, 0.36 - k * 0.06)})`);
        }
        const gl = ctx.createRadialGradient(ex, ey, 0, ex, ey, 15);
        gl.addColorStop(0, "rgba(254,215,170,0.95)"); gl.addColorStop(0.42, "rgba(249,115,22,0.3)"); gl.addColorStop(1, "rgba(249,115,22,0)");
        ctx.save(); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(ex, ey, 15, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        dot(ctx, ex, ey, 4.1, T.external, T.paper);
      }
    }
    // Cell type label: shifted up by 2.5 character heights (14 px font).
    const cellLabelY = cy + R * 1.46 - 35;
    drawStageMath(ctx, `\\text{三维晶胞：}${DE_LABELS[cell]}`, cx, cellLabelY + 18, { size: 14, color: T.body, align: "center", baseline: "middle" });

    // ---- Right: square black 2-D detector with discrete Bragg spots (1.2× larger than before).
    const sx0 = scx - side / 2, sy0 = scy - side / 2;
    ctx.save();
    ctx.shadowColor = "rgba(15,23,42,0.22)"; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5;
    ctx.fillStyle = "#04070d"; ctx.beginPath(); ctx.roundRect(sx0, sy0, side, side, 6); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = "rgba(71,85,105,0.9)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(sx0, sy0, side, side, 6); ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.rect(sx0 + 1.5, sy0 + 1.5, side - 3, side - 3); ctx.clip();
    const bgv = ctx.createRadialGradient(scx, scy, side * 0.05, scx, scy, side * 0.72);
    bgv.addColorStop(0, "#0a1220"); bgv.addColorStop(1, "#04070d");
    ctx.fillStyle = bgv; ctx.fillRect(sx0, sy0, side, side);
    ctx.globalCompositeOperation = "lighter";
    const spot = (nx: number, ny: number, I: number, scale = 1) => {
      const px = scx + nx * screenHalf, py = scy - ny * screenHalf;
      const core = Math.max(1.4, side * 0.0075) * scale * (0.75 + 0.65 * I);
      const glowR = core * (2.2 + 1.8 * I);
      const g = ctx.createRadialGradient(px, py, 0, px, py, glowR);
      g.addColorStop(0, `rgba(255,255,255,${0.95 * Math.min(1, 0.45 + I)})`);
      g.addColorStop(0.28, `rgba(165,243,252,${0.72 * Math.min(1, 0.35 + I)})`);
      g.addColorStop(0.58, `rgba(56,189,248,${0.26 * I + 0.05})`);
      g.addColorStop(1, "rgba(56,189,248,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, glowR, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(248,250,252,${0.75 + 0.25 * Math.min(1, I)})`;
      ctx.beginPath(); ctx.arc(px, py, core * 0.52, 0, Math.PI * 2); ctx.fill();
    };
    // Center (000) direct spot.
    spot(0, 0, 1.0, 1.35);
    for (const q of spots) spot(q.x, q.y, q.I, 1.0);
    ctx.restore();
    // Vertical upright label to the LEFT of the detector: only "电子衍射屏", no long caption inside/below.
    const capX = sx0 - 18;
    const capTxt = "电子衍射屏";
    const capFs = 13.5;
    ctx.save();
    ctx.fillStyle = T.body; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(255,255,255,0.9)"; ctx.shadowBlur = 4;
    for (let i = 0; i < capTxt.length; i++) {
      ctx.font = `600 ${capFs}px "PhysSim Song", "PhysSim Kai", serif`;
      ctx.fillText(capTxt[i], capX, scy + (i - (capTxt.length - 1) / 2) * (capFs + 4));
    }
    ctx.restore();
  },
  charts(r, _s, T) {
    const p = r.__p || {};
    const mode = ((_s.mode || "sc") as DeMode);
    const cell: DeMode = (mode in DE_LABELS ? mode : "sc");
    const a = Number.isFinite(p.cell_a_nm) ? p.cell_a_nm : 0.35;
    const c = Number.isFinite(p.cell_c_nm) ? p.cell_c_nm : 0.57;
    const U = Number.isFinite(p.accelerating_voltage_v) ? p.accelerating_voltage_v : 54;
    const orderMax = Number.isFinite(p.order_max) ? p.order_max : 3;
    const lamOf = (u: number) => 1.226426 / Math.sqrt(Math.max(1e-6, u));
    const lam = lamOf(U);
    const g1 = deFirstG(cell);
    const d1 = a / g1;
    const th1 = deBraggDeg(lam, d1);
    const pad = { l: 62, r: 14, t: 12, b: 68 };
    // 1) Bragg angle vs accelerating voltage.
    const ux: number[] = [], uy: number[] = [];
    const uMax = 300;
    for (let i = 0; i <= 260; i++) {
      const u = 1 + (i / 260) * (uMax - 1);
      ux.push(u); uy.push(deBraggDeg(lamOf(u), d1));
    }
    // 2) Bragg angle vs cell length a.
    const ax: number[] = [], ay: number[] = [];
    for (let i = 0; i <= 220; i++) {
      const av = 0.15 + (i / 220) * (0.8 - 0.15);
      ax.push(av); ay.push(deBraggDeg(lam, av / g1));
    }
    // 3) First-order angle vs d-spacing for all visible reflections.
    const spots = deSpots(cell, a, c, lam, orderMax);
    const seen = new Map<number, number>();
    const addD = (d: number) => {
      const key = Math.round(d * 1000);
      if (seen.has(key)) return;
      const th = deBraggDeg(lam, d);
      if (Number.isFinite(th)) seen.set(key, th);
    };
    addD(d1);
    for (const q of spots) {
      // recover reflection harmonic factor from normalized position: |G| proportional to screen radius
      const rNorm = Math.hypot(q.x, q.y);
      if (rNorm < 1e-9) continue;
      const gfac = rNorm / Math.max(1e-9, 0.5 * lam / a);
      if (gfac > 0.05) addD(a / gfac);
    }
    const dArr = Array.from(seen.entries()).sort((u, v) => u[0] - v[0]);
    const dx = dArr.map((q) => q[0] / 1000), dy = dArr.map((q) => q[1]);
    // 4) First-ring spot radius ~ 1/U^(1/2).
    const rx: number[] = [], ry: number[] = [];
    for (let i = 0; i <= 260; i++) {
      const u = 1 + (i / 260) * (uMax - 1);
      rx.push(u); ry.push(0.5 * (lamOf(u) / a) * g1);
    }
    const rCur = 0.5 * (lam / a) * g1;
    return [
      { title: "布拉格角随加速电压", hint: "", series: [{ x: ux, y: uy, color: T.speed, width: 1.8 }], opts: { xLabel: "U\\,/\\,\\text{V}", yLabel: "\\theta\\,/\\,^\\circ", legend: false, markerX: U, markerY: th1, xMin: 0, xMax: 300, xFormat: fmtVolt, pad, tickCount: 3 } },
      { title: "布拉格角随晶胞长度", hint: "", series: [{ x: ax, y: ay, color: T.external, width: 1.8 }], opts: { xLabel: "a\\,/\\,\\text{nm}", yLabel: "\\theta\\,/\\,^\\circ", legend: false, markerX: a, markerY: th1, pad, tickCount: 4 } },
      { title: "晶面间距与布拉格角", hint: "", series: [{ x: dx, y: dy, color: T.energy, width: 0, points: true, pointSize: 3.6 }], opts: { xLabel: "d\\,/\\,\\text{nm}", yLabel: "\\theta\\,/\\,^\\circ", legend: false, markerX: d1, markerY: th1, pad, tickCount: 3 } },
      { title: "首环斑点半径随电压", hint: "", series: [{ x: rx, y: ry, color: T.speed, width: 1.8 }], opts: { xLabel: "U\\,/\\,\\text{V}", yLabel: "R", legend: false, markerX: U, markerY: rCur, xMin: 0, xMax: 300, xFormat: fmtVolt, pad, tickCount: 3 } },
    ] as any;
  },
  readouts(r) {
    const p = r.__p || {};
    const mode = (((r.__mode || "sc")) as DeMode);
    const cell: DeMode = (mode in DE_LABELS ? mode : "sc");
    const a = Number.isFinite(p.cell_a_nm) ? p.cell_a_nm : 0.35;
    const c = Number.isFinite(p.cell_c_nm) ? p.cell_c_nm : 0.57;
    const U = Number.isFinite(p.accelerating_voltage_v) ? p.accelerating_voltage_v : 54;
    const lam = 1.226426 / Math.sqrt(Math.max(1e-6, U));
    const d1 = a / deFirstG(cell);
    const th1 = deBraggDeg(lam, d1);
    return [
      { label: "晶胞构型", value: DE_LABELS[cell], unit: "", accent: true },
      { label: "加速电压 $U$", value: U.toFixed(1), unit: "V" },
      { label: "德布罗意波长", value: lam.toFixed(4), unit: "nm" },
      { label: "晶胞边长 $a$", value: a.toFixed(3), unit: "nm" },
      { label: cell === "hcp" ? "晶胞高度 $c$" : "首环晶面间距 $d$", value: (cell === "hcp" ? c : d1).toFixed(3), unit: "nm" },
      { label: "首环布拉格角 $\\theta$", value: Number.isFinite(th1) ? th1.toFixed(2) : "—", unit: "°" },
    ];
  },
  cursorLabel: (r) => {
    const p = r.__p || {};
    const U = p.accelerating_voltage_v ?? 0, a = p.cell_a_nm ?? 0;
    return `$U=${Number(U).toFixed(1)}\\ \\text{V}$`;
  },
};

type P3 = [number, number, number];

function relCam3(W: number, H: number) {
  const eye: P3 = [6, 25, -91];
  const target: P3 = [3, 5.2, 0];
  const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot3 = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a: P3): P3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const fwd = norm(sub(target, eye));
  const right = norm(cross([0, 1, 0], fwd));
  const up = cross(fwd, right);
  const focal = Math.min(W * 1.34, H * 1.76);
  return (p: P3): [number, number] => {
    const r = sub(p, eye), d = dot3(r, fwd);
    return [W / 2 + (focal * dot3(r, right)) / d, H / 2 - (focal * dot3(r, up)) / d];
  };
}

function relPoly3(ctx: CanvasRenderingContext2D, cam: (p: P3) => [number, number], pts: P3[], fill?: string, stroke?: string, lw = 1) {
  ctx.save(); ctx.beginPath();
  const q = cam(pts[0]); ctx.moveTo(q[0], q[1]);
  for (let i = 1; i < pts.length; i++) { const t = cam(pts[i]); ctx.lineTo(t[0], t[1]); }
  if (fill) { ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  ctx.restore();
}

function relLine3(ctx: CanvasRenderingContext2D, cam: (p: P3) => [number, number], a: P3, b: P3, color: string, lw = 1, dash?: number[]) {
  const p = cam(a), q = cam(b);
  ctx.save(); if (dash) ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); ctx.restore();
}

function relDot3(ctx: CanvasRenderingContext2D, cam: (p: P3) => [number, number], p: P3, r: number, color: string, glow = 0) {
  const q = cam(p);
  ctx.save();
  if (glow > 0) {
    const g = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], r + glow);
    g.addColorStop(0, color); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q[0], q[1], r + glow, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

function relCylinder3(ctx: CanvasRenderingContext2D, cam: (p: P3) => [number, number], x0: number, x1: number, radius: number, seg = 16) {
  const ring = (x: number, r: number): P3[] => Array.from({ length: seg }, (_, i) => {
    const a = (i / seg) * Math.PI * 2;
    return [x, r * Math.sin(a), r * Math.cos(a)];
  });
  const r0 = ring(x0, radius), r1 = ring(x1, radius);
  // Back opening disk and inner wall hint.
  relPoly3(ctx, cam, r1.slice().reverse(), "rgba(226,235,246,0.10)", "rgba(100,120,145,0.42)", 1.0);
  // Outer cylindrical surface, translucent enough that the electron stays visible inside.
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    const shade = 0.5 + 0.5 * Math.cos((i / seg) * Math.PI * 2 - 0.6);
    const fill = `rgba(${Math.round(150 + 55 * shade)},${Math.round(174 + 48 * shade)},${Math.round(202 + 40 * shade)},0.26)`;
    relPoly3(ctx, cam, [r0[i], r0[j], r1[j], r1[i]], fill, "rgba(85,105,130,0.36)", 0.75);
  }
  // Front annular face with a darker inner bore so the drift tube reads as a hollow 3-D cylinder.
  relPoly3(ctx, cam, r0, "rgba(222,234,248,0.22)", "rgba(51,70,95,0.82)", 1.3);
  const ri = ring(x0, radius * 0.62);
  relPoly3(ctx, cam, ri, "rgba(40,56,76,0.14)", "rgba(51,70,95,0.75)", 1.1);
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    relLine3(ctx, cam, r0[i], r0[j], "rgba(51,70,95,0.85)", 1.4);
  }
  // Highlight on the upper rim.
  const top: P3[] = []; for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI; top.push([x0, radius * Math.sin(a), radius * Math.cos(a)]); }
  for (let k = 0; k < 8; k++) relLine3(ctx, cam, top[k], top[k + 1], "rgba(255,255,255,0.55)", 1.0);
}

export const reldynAdapter: ViewAdapter<any> = {
  ...baseReldyn,
  duration: 3,
  defaultMode: "trajectory",
  modes: [],
  draw(ctx, W, H, r, s, T) {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#fafdff"); bg.addColorStop(0.62, "#f3f8fd"); bg.addColorStop(1, "#e9f2fb");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const halo = ctx.createRadialGradient(W * 0.5, H * 0.60, 20, W * 0.5, H * 0.60, W * 0.48);
    halo.addColorStop(0, "rgba(191,219,254,0.35)"); halo.addColorStop(1, "rgba(191,219,254,0)");
    ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
    const cam = relCam3(W, H);
    ctx.save();
    ctx.translate(0, H * 0.05);
    // Drift tubes with increasing lengths toward the high-energy end.
    const tubes: Array<{ x0: number; x1: number }> = [];
    let cursor = -57;
    for (let k = 0; k < 9; k++) {
      const len = 6.2 + k * 0.98;
      tubes.push({ x0: cursor, x1: cursor + len });
      cursor += len + 2.75;
    }
    const xEndWorld = Math.min(59, cursor - 2.75);
    // RF phase rings in the gaps between drift tubes.
    for (let k = 0; k < tubes.length - 1; k++) {
      const gx = (tubes[k].x1 + tubes[k + 1].x0) / 2;
      const sign = k % 2 === 0 ? "+" : "-";
      for (const pass of [0, 1]) {
        const rr = 4.1 + pass * 0.6;
        const ring: P3[] = [];
        for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI * 2; ring.push([gx, rr * Math.sin(a), rr * Math.cos(a)]); }
        relPoly3(ctx, cam, ring, undefined, pass === 0 ? "rgba(255,127,14,0.55)" : "rgba(255,127,14,0.18)", pass === 0 ? 1.5 : 0.8);
      }
      const lab = cam([gx, 7.2, 0]);
      drawStageMath(ctx, sign, lab[0], lab[1], { size: 13, color: k % 2 === 0 ? T.error : T.speed, align: "center" });
    }
    for (let k = 0; k < tubes.length; k++) relCylinder3(ctx, cam, tubes[k].x0, tubes[k].x1, 5.2 - k * 0.08);
    // Dashed beam axis.
    relLine3(ctx, cam, [-59, 0, 0], [xEndWorld, 0, 0], "rgba(80,100,125,0.42)", 1.2, [4, 4]);
    const n = r.x_m.length;
    const idx = Math.min(n - 1, Math.max(0, Math.round(s.frac * (n - 1))));
    const lengthM = Math.max(1e-12, r.length_m);
    const xWorldAt = (j: number) => -57 + Math.max(0, Math.min(1, (r.x_m[j] ?? 0) / lengthM)) * (xEndWorld + 57);
    const xNow = xWorldAt(idx);
    const betaNow = r.beta[idx] ?? 0;
    // Three-dimensional comet tail behind the electron.
    for (let k = 8; k >= 1; k--) {
      const j = Math.max(0, idx - k);
      const age = k / 8;
      relDot3(ctx, cam, [xWorldAt(j), 0, 0], Math.max(1.4, 3.2 - 0.22 * k), `rgba(35,119,180,${0.42 * (1 - age) + 0.05})`, 3);
    }
    // Glowing electron sphere moving along the axis inside the translucent tubes.
    const ep = cam([xNow, 0, 0]);
    const eg = ctx.createRadialGradient(ep[0], ep[1], 0, ep[0], ep[1], 28 + 8 * betaNow);
    eg.addColorStop(0, "rgba(80,180,255,0.95)"); eg.addColorStop(0.35, "rgba(40,130,230,0.35)"); eg.addColorStop(1, "rgba(40,130,230,0)");
    ctx.save(); ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(ep[0], ep[1], 28 + 8 * betaNow, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    relDot3(ctx, cam, [xNow, 0, 0], 5.2 + betaNow * 1.8, T.speed, 8);
    relDot3(ctx, cam, [xNow - 0.8, 1.2, 1.0], 2.0, "rgba(255,255,255,0.92)", 2);
    drawStageMath(ctx, "e^-", ep[0], ep[1] - 22, { size: 14.5, color: T.speed, align: "center" });
    ctx.restore();
    // Transparent live K / beta readout (no frame, no progress bars).
    const K = r.kinetic_mev[idx] ?? 0;
    ctx.save(); ctx.shadowColor = "rgba(255,255,255,0.95)"; ctx.shadowBlur = 6;
    drawStageMath(ctx, `K=${K.toFixed(1)}\\ \\text{MeV},\\quad \\beta=${betaNow.toFixed(4)}`, 18, 24, { size: 14, color: T.body, baseline: "middle" });
    ctx.restore();
  },
  charts(r, s, T) {
    const idx = Math.max(0, Math.min(r.x_m.length - 1, Math.floor(Math.max(0, Math.min(1, s.frac)) * (r.x_m.length - 1))));
    const upto = Math.max(2, idx + 1);
    const pad = { l: 72, r: 16, t: 14, b: 54 };
    return [
      { title: "动能随位置增加", hint: "曲线随粒子前进延伸", series: revealSeries([{ x: r.x_m, y: r.kinetic_mev, color: T.speed, width: 1.7 }], upto), opts: { xLabel: "x\\,/\\,\\text m", yLabel: "K\\,/\\,\\text{MeV}", legend: false, markerX: r.x_m[idx], markerY: r.kinetic_mev[idx], xMin: 0, xMax: r.length_m, pad } },
      { title: "相对论速度随位置", hint: "曲线随粒子前进延伸", series: revealSeries([{ x: r.x_m, y: r.beta, color: T.energy, width: 1.7 }], upto), opts: { xLabel: "x\\,/\\,\\text m", yLabel: "\\beta", legend: false, markerX: r.x_m[idx], markerY: r.beta[idx], xMin: 0, xMax: r.length_m, pad } },
    ] as any;
  },
};

type LensPad = { x: number; y: number; w: number; h: number };
type LensState = { pts: Array<[number, number]>; strokes: Array<Array<[number, number]>>; committedStrokes: Array<Array<[number, number]>> | null; hover: [number, number] | null; drawing: boolean; pad: LensPad | null; btnClear: { x: number; y: number; w: number; h: number } | null; btnConfirm: { x: number; y: number; w: number; h: number } | null; W: number; H: number };
const lensStates = new WeakMap<HTMLCanvasElement, LensState>();

function defaultLensShape(): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const cx = 0.12, cy = -0.04;
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const rr = i % 2 === 0 ? 0.82 : 0.36;
    out.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return out;
}

function ensureLensState(canvas: HTMLCanvasElement): LensState {
  let st = lensStates.get(canvas);
  if (st) return st;
  st = { pts: [], strokes: [], committedStrokes: null, hover: null, drawing: false, pad: null, btnClear: null, btnConfirm: null, W: canvas.clientWidth || 800, H: canvas.clientHeight || 420 };
  lensStates.set(canvas, st);
  const toNorm = (e: PointerEvent): [number, number] | null => {
    const s2 = lensStates.get(canvas); if (!s2 || !s2.pad) return null;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (s2.W / Math.max(1, rect.width));
    const y = (e.clientY - rect.top) * (s2.H / Math.max(1, rect.height));
    if (x < s2.pad.x - 8 || x > s2.pad.x + s2.pad.w + 8 || y < s2.pad.y - 8 || y > s2.pad.y + s2.pad.h + 8) return null;
    const nx = ((x - s2.pad.x) / Math.max(1, s2.pad.w)) * 2 - 1;
    const ny = 1 - ((y - s2.pad.y) / Math.max(1, s2.pad.h)) * 2;
    // Physical source coordinates preserve drawn pixels: the full wide pad maps
    // isotropically in display pixels, so the entire box is editable.
    const aspect = s2.pad.w / Math.max(1, s2.pad.h);
    return [Math.max(-aspect, Math.min(aspect, nx * aspect)), Math.max(-1, Math.min(1, ny))];
  };
  canvas.style.cursor = "crosshair";
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown", (e) => {
    const s2 = lensStates.get(canvas); if (!s2) return;
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (s2.W / Math.max(1, rect.width));
    const py = (e.clientY - rect.top) * (s2.H / Math.max(1, rect.height));
    const hit = (b: { x: number; y: number; w: number; h: number } | null) => !!b && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
    if (hit(s2.btnClear)) {
      s2.pts = []; s2.strokes = []; s2.committedStrokes = []; s2.drawing = false; e.preventDefault(); return;
    }
    if (hit(s2.btnConfirm)) {
      s2.committedStrokes = s2.strokes.length ? s2.strokes.map((q) => q.map((p) => [p[0], p[1]] as [number, number])) : [defaultLensShape()];
      s2.pts = []; s2.drawing = false; e.preventDefault(); return;
    }
    const q = toNorm(e); if (!q) return;
    e.preventDefault();
    s2.drawing = true; s2.pts = [q]; s2.hover = q;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  });
  canvas.addEventListener("pointermove", (e) => {
    const s2 = lensStates.get(canvas); if (!s2) return;
    const q = toNorm(e);
    s2.hover = q;
    canvas.style.cursor = q ? "none" : "crosshair";
    if (!s2 || !s2.drawing) return;
    if (!q) return;
    const last = s2.pts[s2.pts.length - 1];
    if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > 0.004) s2.pts.push(q);
  });
  canvas.addEventListener("pointerleave", () => {
    const s2 = lensStates.get(canvas); if (s2) s2.hover = null;
    canvas.style.cursor = "crosshair";
  });
  const end = (e: PointerEvent) => {
    const s2 = lensStates.get(canvas); if (!s2) return;
    if (s2.drawing && s2.pts.length >= 2) s2.strokes.push(s2.pts.map((p) => [p[0], p[1]] as [number, number]));
    s2.pts = [];
    s2.drawing = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  return st;
}

function drawLensPanel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, stroke: string, rad = 10) {
  ctx.save();
  ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, rad); ctx.fill(); ctx.stroke();
  ctx.restore();
}

export const lensingAdapter: ViewAdapter<any> = {
  ...baseLensing,
  defaultMode: "ray",
  modes: [],
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = "#070b12"; ctx.fillRect(0, 0, W, H);
    const st = ensureLensState(ctx.canvas as HTMLCanvasElement);
    st.W = W; st.H = H;
    const gap = 12;
    // Three regions: left original Schwarzschild ray animation, right-top user drawing pad, right-bottom lensed image.
    const lw = Math.max(230, W * 0.43) - gap;
    const lx = gap, ly = gap, lh = H - gap * 2;
    const rx = lx + lw + gap, rw = W - rx - gap;
    const topH = Math.max(120, (H - gap * 3) * 0.47);
    const ty = gap;
    const by = ty + topH + gap;
    const bh = H - by - gap;
    drawLensPanel(ctx, lx, ly, lw, lh, "#0a1322", "rgba(96,165,250,0.32)");
    drawLensPanel(ctx, rx, ty, rw, topH, "#0c1729", "rgba(251,191,36,0.38)");
    drawLensPanel(ctx, rx, by, rw, bh, "#071120", "rgba(56,189,248,0.40)");

    // ---- Left: original gravitational-lensing ray tracing (clipped inside its panel).
    ctx.save();
    ctx.beginPath(); ctx.rect(lx, ly, lw, lh); ctx.clip();
    for (let i = 0; i < 56; i++) {
      const sx = lx + ((i * 137.5) % lw), sy = ly + ((i * 79.3 + 23) % lh);
      ctx.save(); ctx.globalAlpha = 0.15 + (i % 4) * 0.12; dot(ctx, sx, sy, i % 5 === 0 ? 1.4 : 0.8, "#cfe4ff"); ctx.restore();
    }
    const xs = r.trace_x as number[], ys = r.trace_y as number[];
    const cx = lx + lw * 0.52, cy = ly + lh * 0.48;
    // Zoom into the strong-field region (a few tens of M) so the deflection and photon ring are clearly visible.
    const span = Math.max(45, r.critical_b * 14);
    const scale = Math.min(lw * 0.42, lh * 0.38) / span;
    const shadowR = Math.max(12, Math.min(30, r.critical_b * scale));
    const glow = ctx.createRadialGradient(cx, cy, shadowR * 0.9, cx, cy, shadowR * 3.2);
    glow.addColorStop(0, "rgba(255,180,70,0.48)"); glow.addColorStop(0.35, "rgba(255,130,50,0.15)"); glow.addColorStop(1, "rgba(255,120,50,0)");
    ctx.save(); ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, shadowR * 3.2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.save(); ctx.fillStyle = "#000"; ctx.beginPath(); ctx.arc(cx, cy, shadowR, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.save(); ctx.strokeStyle = "rgba(255,190,90,0.95)"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(cx, cy, shadowR, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    const allPts: Array<[number, number]> = xs.map((x, i) => [cx + x * scale, cy - ys[i] * scale]);
    const lim = span * 1.45;
    let i0 = -1, i1 = -1;
    for (let i = 0; i < xs.length; i++) {
      if (Math.abs(xs[i]) <= lim && Math.abs(ys[i]) <= lim) { if (i0 < 0) i0 = i; i1 = i; }
    }
    const pts = i0 >= 0 && i1 - i0 >= 3 ? allPts.slice(i0, i1 + 1) : allPts;
    polyline(ctx, pts, T.speed, 1.4, { alpha: 0.28, dash: [4, 4] });
    const n = Math.max(2, Math.min(pts.length, Math.round(s.frac * (pts.length - 1)) + 1));
    polyline(ctx, pts.slice(0, n), T.speed, 2.6);
    const head = pts[n - 1];
    dot(ctx, head[0], head[1], 5.2, T.external, T.paper);
    // Coordinate scale ring for reference.
    ctx.save(); ctx.strokeStyle = "rgba(148,163,184,0.18)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, Math.min(lw * 0.42, lh * 0.38), 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    drawStageMath(ctx, "\\text{史瓦西光线追踪}", lx + 14, ly + 22, { size: 14, color: "#e2e8f0", baseline: "middle" });
    drawStageMath(ctx, "\\text{光线被黑洞偏折（局部放大）}", lx + 14, ly + 44, { size: 11.5, color: "#93c5fd", baseline: "middle" });
    drawStageMath(ctx, "\\text{黑洞}", cx + shadowR + 8, cy - shadowR * 0.6, { size: 13, color: "#ffd08a" });
    ctx.restore();

    // ---- Right-top: interactive drawing pad with clear/confirm buttons.
    drawStageMath(ctx, "\\text{① 在框内按住鼠标绘制源图形}", rx + 14, ty + 21, { size: 12.5, color: "#fde68a", baseline: "middle" });
    const btnClear = { x: rx + rw - 134, y: ty + 8, w: 54, h: 24 };
    const btnConfirm = { x: rx + rw - 72, y: ty + 8, w: 60, h: 24 };
    st.btnClear = btnClear; st.btnConfirm = btnConfirm;
    for (const [b, label, hot] of [[btnClear, "清除", false], [btnConfirm, "确认", true]] as Array<[typeof btnClear, string, boolean]>) {
      ctx.save();
      ctx.fillStyle = hot ? "rgba(56,189,248,0.22)" : "rgba(148,163,184,0.14)";
      ctx.strokeStyle = hot ? "rgba(56,189,248,0.85)" : "rgba(148,163,184,0.65)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = hot ? "#bae6fd" : "#cbd5e1";
      ctx.font = '12px "PhysSim Song", "PhysSim Kai", serif';
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 0.5);
      ctx.restore();
    }
    const pad: LensPad = { x: rx + 20, y: ty + 42, w: rw - 40, h: topH - 58 };
    st.pad = pad;
    ctx.save();
    ctx.fillStyle = "#08101d"; ctx.strokeStyle = "rgba(148,163,184,0.35)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(pad.x, pad.y, pad.w, pad.h, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "rgba(148,163,184,0.14)";
    ctx.beginPath(); ctx.moveTo(pad.x + pad.w / 2, pad.y + 4); ctx.lineTo(pad.x + pad.w / 2, pad.y + pad.h - 4); ctx.moveTo(pad.x + 4, pad.y + pad.h / 2); ctx.lineTo(pad.x + pad.w - 4, pad.y + pad.h / 2); ctx.stroke();
    ctx.restore();
    const srcPts = st.pts;
    const showDefault = st.strokes.length === 0 && srcPts.length < 2 && !(st.committedStrokes && st.committedStrokes.length === 0) && st.committedStrokes === null;
    const committedForPad = st.strokes.length ? st.strokes : (st.committedStrokes ?? (showDefault ? [defaultLensShape()] : []));
    const pcx = pad.x + pad.w / 2, pcy = pad.y + pad.h / 2;
    const srcHalf = pad.h * 0.5;
    const toPad = (p: [number, number]): [number, number] => [pcx + p[0] * srcHalf, pcy - p[1] * srcHalf];
    const drawStroke = (stroke: Array<[number, number]>, active: boolean) => {
      if (stroke.length < 2) return;
      const d = stroke.map(toPad);
      polyline(ctx, d, active ? "rgba(251,191,36,0.22)" : "rgba(251,191,36,0.14)", active ? 7.5 : 5.5);
      polyline(ctx, d, active ? "#fbbf24" : "#e8b84b", active ? 2.5 : 2.1);
    };
    for (const stroke of committedForPad) drawStroke(stroke, st.strokes.length === 0 ? false : st.committedStrokes !== null);
    if (srcPts.length >= 2) {
      drawStroke(srcPts, true);
      for (let i = 0; i < srcPts.length; i += 3) dot(ctx, toPad(srcPts[i])[0], toPad(srcPts[i])[1], 1.8, "#fef3c7");
      // Exact rubber-band segment to the live pointer so the stroke catches up with the brush tip.
      if (st.hover) {
        const a = toPad(srcPts[srcPts.length - 1]), b = toPad(st.hover);
        ctx.save(); ctx.strokeStyle = "#fde68a"; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.restore();
      }
    }
    // Brush cursor aligned exactly with the pointer (drawn in canvas coordinates, hides OS crosshair over the pad).
    if (st.hover) {
      const hp = toPad(st.hover);
      ctx.save();
      ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(hp[0], hp[1], 5.4, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#fef3c7"; ctx.beginPath(); ctx.arc(hp[0], hp[1], 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(251,191,36,0.55)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(hp[0] - 9, hp[1]); ctx.lineTo(hp[0] + 9, hp[1]); ctx.moveTo(hp[0], hp[1] - 9); ctx.lineTo(hp[0], hp[1] + 9); ctx.stroke();
      ctx.restore();
    }
    if (showDefault) drawStageMath(ctx, "\\text{默认源图形：五角星（可多次绘制，逐笔保留）}", pad.x + 10, pad.y + pad.h - 10, { size: 10.5, color: "#94a3b8", align: "left", baseline: "bottom" });
    if (st.committedStrokes && st.committedStrokes.length === 0 && st.strokes.length === 0) drawStageMath(ctx, "\\text{已清除图形，请重新绘制后点击确认}", pad.x + pad.w - 10, pad.y + pad.h - 10, { size: 10.5, color: "#94a3b8", align: "right", baseline: "bottom" });

    // ---- Right-bottom: lensed image computed with point-mass lens equation.
    drawStageMath(ctx, "\\text{② 引力透镜成像结果}", rx + 14, by + 21, { size: 12.5, color: "#bae6fd", baseline: "middle" });
    const ipad: LensPad = { x: rx + 20, y: by + 38, w: rw - 40, h: bh - 52 };
    ctx.save();
    ctx.fillStyle = "#040a13"; ctx.strokeStyle = "rgba(148,163,184,0.30)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(ipad.x, ipad.y, ipad.w, ipad.h, 7); ctx.fill(); ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 36; i++) {
      const sx = ipad.x + ((i * 97.3) % ipad.w), sy = ipad.y + ((i * 53.7 + 11) % ipad.h);
      ctx.save(); ctx.globalAlpha = 0.12 + (i % 3) * 0.09; dot(ctx, sx, sy, i % 4 === 0 ? 1.1 : 0.7, "#cfe4ff"); ctx.restore();
    }
    const icx = ipad.x + ipad.w / 2, icy = ipad.y + ipad.h / 2;
    const resScale = Math.min(ipad.w, ipad.h) * 0.34;
    const thetaE = 0.34;
    ctx.save();
    ctx.beginPath(); ctx.rect(ipad.x, ipad.y, ipad.w, ipad.h); ctx.clip();
    // Einstein ring.
    ctx.save(); ctx.strokeStyle = "rgba(56,189,248,0.55)"; ctx.lineWidth = 1.3; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.arc(icx, icy, thetaE * resScale, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    // Black hole shadow at the lens centre.
    ctx.save(); ctx.fillStyle = "#000"; ctx.beginPath(); ctx.arc(icx, icy, Math.max(4, thetaE * resScale * 0.40), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,190,90,0.85)"; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
    // Results update only after the user presses 确认, never live while drawing.
    const resultStrokes: Array<Array<[number, number]>> = st.committedStrokes !== null
      ? st.committedStrokes
      : [defaultLensShape()];
    if (resultStrokes.length === 0) drawStageMath(ctx, "\\text{请在上方画图并点击确认}", icx, icy, { size: 12, color: "#64748b", align: "center", baseline: "middle" });
    for (const sign of [1, -1]) {
      for (const stroke of resultStrokes) {
        if (stroke.length < 2) continue;
        const img: Array<[number, number]> = [];
        for (const [sx, sy] of stroke) {
          const b = Math.hypot(sx, sy);
          if (b < 1e-5) { img.push([icx, icy]); continue; }
          const root = Math.sqrt(b * b + 4 * thetaE * thetaE);
          const rr = sign * (b + root) / 2;
          const k = rr / b;
          img.push([icx + sx * k * resScale, icy - sy * k * resScale]);
        }
        const col = sign > 0 ? "#38bdf8" : "#fb923c";
        polyline(ctx, img, sign > 0 ? "rgba(56,189,248,0.22)" : "rgba(251,146,60,0.22)", 7.0);
        polyline(ctx, img, col, 2.2);
        for (let i = 0; i < img.length - 1; i += 5) dot(ctx, img[i][0], img[i][1], 1.9, "#f8fafc");
      }
    }
    ctx.restore();
    // Legend in result box.
    drawStageMath(ctx, "\\text{主像}", ipad.x + ipad.w - 92, ipad.y + 16, { size: 11, color: "#38bdf8", baseline: "middle" });
    polyline(ctx, [[ipad.x + ipad.w - 112, ipad.y + 16], [ipad.x + ipad.w - 100, ipad.y + 16]], "#38bdf8", 2.2);
    drawStageMath(ctx, "\\text{次像}", ipad.x + ipad.w - 92, ipad.y + 34, { size: 11, color: "#fb923c", baseline: "middle" });
    polyline(ctx, [[ipad.x + ipad.w - 112, ipad.y + 34], [ipad.x + ipad.w - 100, ipad.y + 34]], "#fb923c", 2.2);
    drawStageMath(ctx, "\\text{爱因斯坦环}", ipad.x + ipad.w - 14, ipad.y + ipad.h - 12, { size: 10.5, color: "#7dd3fc", align: "right", baseline: "bottom" });
  },
  charts(r, s, T) {
    const f = Math.max(0, Math.min(1, s.frac));
    const n = r.trace_x.length;
    const upto = Math.max(2, Math.min(n, Math.floor(f * (n - 1)) + 1));
    const ray = [{ x: r.trace_x, y: r.trace_y, color: T.speed, width: 1.7 }];
    const defl = [{ x: r.scan_b, y: r.scan_deflection_deg, color: T.energy, width: 1.7 }];
    const ib = Math.max(0, Math.min(r.scan_b.length - 1, Math.floor(f * (r.scan_b.length - 1))));
    return [
      { title: "史瓦西光线轨迹", hint: "光线轨迹随积分推进", series: revealSeries(ray, upto), opts: { xLabel: "x\\,/\\,M", yLabel: "y\\,/\\,M", legend: false, markerX: r.trace_x[upto - 1], markerY: r.trace_y[upto - 1] } },
      { title: "偏折角随碰撞参数", hint: "曲线随碰撞参数扫描延伸", series: revealScan(defl, f), opts: { xLabel: "b\\,/\\,M", yLabel: "\\alpha°", legend: false, markerX: r.scan_b[ib], markerY: r.scan_deflection_deg[ib] } },
    ] as any;
  },
};

export const openqAdapter: ViewAdapter<any> = {
  ...baseOpenq,
  defaultMode: "coherence",
  modes: [],
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const n = r.time_us.length;
    const idx = Math.min(n - 1, Math.max(0, Math.round(s.frac * (n - 1))));
    const coh = Math.max(0, Math.min(1, r.coherence[idx] ?? 0));
    const pur = Math.max(0, Math.min(1, r.purity[idx] ?? 0));
    const cx = W * 0.28, cy = H * 0.52;
    const R = Math.min(W * 0.16, H * 0.36, 108);
    // Bloch sphere in orthographic perspective.
    ctx.save();
    ctx.strokeStyle = T.border; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([4, 4]); ctx.strokeStyle = T.muted; ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.ellipse(cx, cy, R, R * 0.30, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, cy, R * 0.30, R, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // Bloch vector lengths follow coherence / purity (both decay in an open system).
    const angle = s.frac * Math.PI * 2 + 0.4;
    const vx = cx + Math.cos(angle) * R * coh, vy = cy - Math.sin(angle) * R * coh * 0.38;
    arrow(ctx, cx, cy, vx, vy, T.speed, 3.6);
    dot(ctx, vx, vy, 5.3, T.speed, T.paper);
    if (pur > 0.02) {
      ctx.save(); ctx.strokeStyle = T.external; ctx.lineWidth = 1.8; ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(angle) * R * pur, cy - Math.sin(angle) * R * pur * 0.38); ctx.stroke(); ctx.restore();
    }
    dot(ctx, cx, cy, 3.2, T.ink);
    drawStageMath(ctx, "\\text{布洛赫球：退相干}", cx, cy + R + 28, { size: 14, color: T.body, align: "center" });
    // Side: coherence decay as a shrinking bar / ring, both derived from real arrays.
    const bx = W * 0.60, by = H * 0.30, bw = Math.min(W * 0.28, 250);
    drawStageMath(ctx, "\\text{相干性随时间衰减}", bx, by - 18, { size: 14, color: T.body });
    ctx.save(); ctx.fillStyle = "rgba(148,163,184,0.25)"; ctx.fillRect(bx, by, bw, 12); ctx.fillStyle = T.speed; ctx.fillRect(bx, by, bw * coh, 12); ctx.restore();
    drawStageMath(ctx, "\\text{纯度}", bx, by + 44, { size: 14, color: T.body });
    ctx.save(); ctx.fillStyle = "rgba(255,127,14,0.24)"; ctx.fillRect(bx, by + 54, bw, 12); ctx.fillStyle = T.external; ctx.fillRect(bx, by + 54, bw * pur, 12); ctx.restore();
    drawStageMath(ctx, "\\text{时间 } \\to", bx + bw * 0.5, by + 98, { size: 14, color: T.muted, align: "center" });
  },
};

function gasBadge(atoms: number): { name: string; shape: string } {
  if (atoms === 1) return { name: "He", shape: "单原子" };
  if (atoms === 3) return { name: "CO$_2$", shape: "直线三原子" };
  if (atoms === 4) return { name: "NH$_3$", shape: "三角锥四原子" };
  if (atoms >= 5) return { name: "CH$_4$", shape: "正四面体五原子" };
  return { name: "O$_2$", shape: "双原子" };
}

function gasDofText(atoms: number, dof: number): string {
  const rot = atoms === 1 ? 0 : atoms === 2 ? 2 : atoms === 3 ? 2 : 3;
  const base = 3 + rot;
  const vib = Math.max(0, dof - base);
  let txt = rot ? `3 平动+${rot} 转动` : "3 平动";
  if (vib > 0) txt += `+${vib} 振动`;
  return txt;
}

function atomDisc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, T: any) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x + 1.2, y + 1.6, r, 0, Math.PI * 2); ctx.fillStyle = "rgba(15,23,42,0.13)"; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = fill === "#f8fafc" ? "#94a3b8" : T.paper; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.beginPath(); ctx.arc(x - r * 0.32, y - r * 0.34, r * 0.30, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,255,255,0.72)"; ctx.fill();
  ctx.restore();
}

function drawMolecule(ctx: CanvasRenderingContext2D, x: number, y: number, atoms: number, angle: number, vib: number, T: any) {
  const stretch = 1 + vib * 0.22 * Math.sin(angle * 2.2);
  ctx.save();
  ctx.strokeStyle = "rgba(71,85,105,0.72)";
  ctx.lineCap = "round";
  if (atoms === 1) {
    // Helium: single atom with a faint thermal-motion trail.
    ctx.beginPath(); ctx.arc(x, y, 7.2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(56,189,248,0.14)"; ctx.fill();
    atomDisc(ctx, x, y, 6.0, "#38bdf8", T);
  } else if (atoms === 2) {
    const dx = Math.cos(angle) * 7.4 * stretch, dy = Math.sin(angle) * 7.4 * stretch;
    ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(x - dx, y - dy); ctx.lineTo(x + dx, y + dy); ctx.stroke();
    atomDisc(ctx, x - dx, y - dy, 5.4, "#ef4444", T);
    atomDisc(ctx, x + dx, y + dy, 5.4, "#ef4444", T);
  } else if (atoms === 3) {
    // CO2: linear O=C=O molecule.
    const dx = Math.cos(angle) * 9.4 * stretch, dy = Math.sin(angle) * 9.4 * stretch;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(x - dx, y - dy); ctx.lineTo(x + dx, y + dy); ctx.stroke();
    const bend = vib * 1.8 * Math.sin(angle * 3.1);
    atomDisc(ctx, x - dx, y - dy - bend, 5.1, "#ef4444", T);
    atomDisc(ctx, x, y, 5.6, "#475569", T);
    atomDisc(ctx, x + dx, y + dy - bend, 5.1, "#ef4444", T);
  } else if (atoms === 4) {
    // NH3: nitrogen at the apex with three hydrogens in a trigonal pyramid.
    const ring = 8.8 * stretch;
    const hs: Array<[number, number]> = [];
    for (let k = 0; k < 3; k++) {
      const aa = angle + (k * Math.PI * 2) / 3;
      hs.push([x + Math.cos(aa) * ring, y + Math.sin(aa) * ring * 0.62 - 1.2 + (k === 1 ? 2.2 : 0)]);
    }
    ctx.lineWidth = 2.1;
    for (const h of hs) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(h[0], h[1]); ctx.stroke(); }
    for (const h of hs) atomDisc(ctx, h[0], h[1], 4.2, "#f8fafc", T);
    atomDisc(ctx, x, y - 0.8, 5.9, "#2563eb", T);
  } else {
    // CH4: carbon at the centre with four hydrogens in a tetrahedral projection.
    const ring = 9.4 * stretch;
    const hs: Array<[number, number, number]> = [];
    for (let k = 0; k < 3; k++) {
      const aa = angle + (k * Math.PI * 2) / 3;
      hs.push([x + Math.cos(aa) * ring, y + Math.sin(aa) * ring * 0.74, 4.2]);
    }
    const a4 = angle + Math.PI / 3;
    hs.push([x + Math.cos(a4) * ring * 0.44 + 1.2, y + Math.sin(a4) * ring * 0.40 + 1.8, 3.7]);
    ctx.lineWidth = 2.1;
    for (const h of hs) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(h[0], h[1]); ctx.stroke(); }
    for (const h of hs) atomDisc(ctx, h[0], h[1], h[2], "#f8fafc", T);
    atomDisc(ctx, x, y, 5.8, "#475569", T);
  }
  ctx.restore();
}

let eqSamplePool: { dof: number; vals: Float32Array } | null = null;
function equipartitionPool(dof: number): Float32Array {
  if (eqSamplePool && eqSamplePool.dof === dof) return eqSamplePool.vals;
  const shape = Math.max(1.5, dof / 2);
  const POOL = 16384;
  const vals = new Float32Array(POOL);
  let seed = (0x9e3779b1 ^ Math.imul(dof, 2654435761)) >>> 0;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-12, rnd()))) * Math.cos(2 * Math.PI * rnd());
  const d = shape - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (let i = 0; i < POOL; i++) {
    let out = 1;
    for (let tries = 0; tries < 40; tries++) {
      let x = 0, v = 0;
      do { x = gauss(); v = 1 + c * x; } while (v <= 0);
      v = v * v * v;
      const u = rnd();
      if (u < 1 - 0.0331 * x * x * x * x || Math.log(Math.max(1e-12, u)) < 0.5 * x * x + d * (1 - v + Math.log(v))) {
        out = d * v; break;
      }
    }
    vals[i] = out;
  }
  eqSamplePool = { dof, vals };
  return vals;
}

export const equipartitionAdapter: ViewAdapter<any> = {
  ...baseEquipartition,
  defaultMode: "distribution",
  modes: [],
  run: async (p) => {
    const r: any = await baseEquipartition.run(p);
    r.__atoms = Math.max(1, Math.min(5, Math.round(p.atoms ?? 2)));
    return r;
  },
  draw(ctx, W, H, r, s, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const atoms = Math.max(1, Math.min(5, Math.round(r.__atoms ?? 2)));
    // Main molecule animation height is compressed to 0.8 of its former height.
    const topH = Math.max(140, Math.min(H * 0.57, H - 190) * 0.8);
    const x0 = 10, x1 = W - 10, y0 = 8, y1 = topH - 6;
    const bw = x1 - x0, bh = y1 - y0;
    ctx.save();
    ctx.fillStyle = "#fbfdff";
    ctx.strokeStyle = T.border; ctx.lineWidth = 1.6;
    const rr = 12;
    ctx.beginPath();
    ctx.moveTo(x0 + rr, y0); ctx.arcTo(x1, y0, x1, y1, rr); ctx.arcTo(x1, y1, x0, y1, rr);
    ctx.arcTo(x0, y1, x0, y0, rr); ctx.arcTo(x0, y0, x1, y0, rr); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    // Faint thermal motion streaks.
    ctx.save(); ctx.strokeStyle = "rgba(148,163,184,0.15)"; ctx.lineWidth = 1;
    for (let k = 1; k < 7; k++) { const yy = y0 + (bh * k) / 7; ctx.beginPath(); ctx.moveTo(x0 + 14, yy); ctx.lineTo(x1 - 14, yy); ctx.stroke(); }
    ctx.restore();

    const N = Math.min(28, Math.max(18, Math.round(r.molecules / 180)));
    const t = s.frac * Math.PI * 2;
    const frac = (v: number) => v - Math.floor(v);
    const tri = (v: number) => 1 - Math.abs(2 * v - 1);
    const tempScale = Math.sqrt(Math.max(60, r.temp_k) / 300);
    const dof = Math.max(0, Math.round(r.dof));
    const vib = atoms === 1 ? 0 : Math.max(0, dof - (atoms === 4 ? 6 : atoms === 3 ? 5 : 5));
    const m = 30;
    for (let i = 0; i < N; i++) {
      const seed = i * 0.754877666;
      const vx = (0.045 + (i % 5) * 0.011) * tempScale;
      const vy = (0.038 + ((i * 3) % 7) * 0.008) * tempScale;
      const px = x0 + m + tri(frac(seed + t * vx * 1.2)) * (bw - 2 * m);
      const py = y0 + m + tri(frac(seed * 3.1 + t * vy * 1.2)) * (bh - 2 * m);
      const ang = t * (0.7 + (i % 4) * 0.22) * (atoms === 1 ? 0 : 1) + i * 1.37;
      drawMolecule(ctx, px, py, atoms, ang, vib, T);
    }

    // Two live result panels underneath the molecule chamber, each inside a rounded frame.
    const topY = topH + 4;
    const gap = 22;
    const cardY = topY + 1;
    const cardH = Math.max(164, H - cardY - 6);
    const cardW = Math.max(190, (W - 24 - gap) / 2);
    const frameL = { x: 12, y: cardY, w: cardW, h: cardH };
    const frameR = { x: 12 + cardW + gap, y: cardY, w: cardW, h: cardH };
    const drawCard = (f: { x: number; y: number; w: number; h: number }) => {
      ctx.save();
      const rr = 12;
      ctx.beginPath();
      ctx.moveTo(f.x + rr, f.y);
      ctx.arcTo(f.x + f.w, f.y, f.x + f.w, f.y + f.h, rr);
      ctx.arcTo(f.x + f.w, f.y + f.h, f.x, f.y + f.h, rr);
      ctx.arcTo(f.x, f.y + f.h, f.x, f.y, rr);
      ctx.arcTo(f.x, f.y, f.x + f.w, f.y, rr);
      ctx.closePath();
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = T.border;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
    };
    drawCard(frameL);
    drawCard(frameR);
    const padL = 52, padR = 16, padT = 32, padB = 44;
    const bL = { l: frameL.x + padL, t: frameL.y + padT, r: frameL.x + frameL.w - padR, b: frameL.y + frameL.h - padB, w: frameL.w - padL - padR, h: frameL.h - padT - padB };
    const bR = { l: frameR.x + padL, t: frameR.y + padT, r: frameR.x + frameR.w - padR, b: frameR.y + frameR.h - padB, w: frameR.w - padL - padR, h: frameR.h - padT - padB };
    const ticks = (lo: number, hi: number, n: number) => Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));

    // Left: MC energy histogram building up toward the Gamma theory curve.
    const xmaxL = 25;
    const ymaxL = 0.4;
    grid(ctx, bL, T, 5, 4, ["0", "5", "10", "15", "20", "25"], ["0", "0.1", "0.2", "0.3", "0.4"]);
    const dxK = r.energy_bins_kt[1] - r.energy_bins_kt[0];
    const nb = r.energy_bins_kt.length;
    // Live molecular sampling: redraw a fresh Monte-Carlo histogram every frame so
    // the instantaneous energy distribution keeps fluctuating around the gamma curve.
    const pool = equipartitionPool(dof);
    const counts = new Float32Array(nb);
    const nLive = Math.max(200, Math.round(r.molecules));
    const frame = Math.floor(performance.now() / 45);
    const off = ((frame * 7919 + dof * 131) % pool.length + pool.length) % pool.length;
    const stridePool = 40503;
    for (let k = 0; k < nLive; k++) {
      const val = pool[(off + k * stridePool) % pool.length];
      const bi = Math.min(nb - 1, Math.max(0, Math.floor(val / dxK)));
      counts[bi] += 1;
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(bL.l, bL.t, bL.w, bL.h); ctx.clip();
    for (let i = 0; i < nb; i++) {
      const bx = r.energy_bins_kt[i];
      if (bx < 0 || bx > xmaxL) continue;
      const pdfLive = Math.min(ymaxL, counts[i] / (nLive * dxK));
      const xx = bL.l + (bx / xmaxL) * bL.w;
      const hh = (pdfLive / ymaxL) * bL.h;
      ctx.fillStyle = T.speed; ctx.globalAlpha = 0.46;
      ctx.fillRect(xx - Math.max(1, (dxK / xmaxL) * bL.w * 0.45), bL.t + bL.h - hh, Math.max(1.4, (dxK / xmaxL) * bL.w), hh);
      ctx.globalAlpha = 1;
    }
    const theoryPts: Array<[number, number]> = [];
    for (let i = 0; i < nb; i++) {
      const x = r.energy_bins_kt[i];
      if (x > xmaxL) continue;
      const y = Math.min(ymaxL, r.pdf_theory[i]);
      theoryPts.push([bL.l + (x / xmaxL) * bL.w, bL.t + (1 - y / ymaxL) * bL.h]);
    }
    if (theoryPts.length > 1) polyline(ctx, theoryPts, T.external, 2.0);
    ctx.restore();
    drawStageMath(ctx, "\\text{能量分布}", bL.l, bL.t - 12, { size: 13.5, color: T.ink, baseline: "middle" });
    drawStageMath(ctx, "E/(k_BT)", bL.l + bL.w / 2, bL.b + 32, { size: 12.5, color: T.body, align: "center", baseline: "middle" });

    // Right: running-mean convergence toward i/2, y ticks at integer multiples of 1/2.
    const rn0 = r.running_n[0], rn1 = r.running_n[r.running_n.length - 1];
    const rnHi = Math.max(1000, Math.ceil(rn1 / 1000) * 1000);
    const xTicksR = Array.from({ length: rnHi / 1000 + 1 }, (_, i) => String(i * 1000));
    const ixR = indexAt(r.running_mean_kt.length, s.frac);
    const theory = r.mean_energy_kt_theory;
    const rawLo = Math.min(theory, ...r.running_mean_kt);
    const rawHi = Math.max(theory, ...r.running_mean_kt);
    let loR = Math.max(0, Math.floor(rawLo * 2) / 2);
    let hiR = Math.ceil(rawHi * 2) / 2;
    if (hiR - loR < 0.5) hiR = loR + 0.5;
    const yTicksR: number[] = [];
    for (let v = loR; v <= hiR + 1e-9; v += 0.5) yTicksR.push(Number(v.toFixed(4)));
    const fmtHalf = (v: number) => {
      const n = Math.round(v * 2);
      if (n % 2 === 0) return String(n / 2);
      return `${n}/2`;
    };
    grid(ctx, bR, T, xTicksR.length - 1, yTicksR.length - 1, xTicksR, yTicksR.map(fmtHalf));
    const pxN = (n: number) => bR.l + (n / Math.max(1, rnHi)) * bR.w;
    const pyR = (v: number) => bR.t + (1 - (v - loR) / Math.max(1e-9, hiR - loR)) * bR.h;
    polyline(ctx, [[bR.l, pyR(theory)], [bR.l + bR.w, pyR(theory)]], T.external, 1.4, { dash: [5, 4] });
    const stride = Math.max(1, Math.floor(r.running_mean_kt.length / 260));
    const pts: Array<[number, number]> = [];
    const ix = ixR;
    for (let i = 0; i <= ix; i += stride) pts.push([pxN(r.running_n[i]), pyR(r.running_mean_kt[i])]);
    if (pts.length > 1) polyline(ctx, pts, T.speed, 2.0);
    dot(ctx, pxN(r.running_n[ix]), pyR(r.running_mean_kt[ix]), 4.6, T.external, T.paper);
    drawStageMath(ctx, "\\text{样本均值收敛}", bR.l, bR.t - 12, { size: 13.5, color: T.ink, baseline: "middle" });
    drawStageMath(ctx, "N", bR.l + bR.w / 2, bR.b + 32, { size: 12.5, color: T.body, align: "center", baseline: "middle" });
  },
  readouts(res: any) {
    const atoms = Math.max(1, Math.min(5, Math.round(res.__atoms ?? 2)));
    const badge = gasBadge(atoms);
    return [
      { label: "气体", value: badge.name, unit: "" },
      { label: "分子构型", value: badge.shape, unit: "" },
      { label: "二次自由度", value: `${res.dof}（${gasDofText(atoms, res.dof)}）`, unit: "", accent: true },
      { label: "MC 均值 $\\langle x\\rangle$", value: res.mean_energy_kt_mc.toFixed(4), unit: "" },
      { label: "理论 $i/2$", value: res.mean_energy_kt_theory.toFixed(2), unit: "" },
      { label: "均值相对误差", value: `${(res.mean_rel_error * 100).toFixed(2)} %`, unit: "" },
      { label: "定容热容 $C_V$", value: res.cv_molar.toFixed(3), unit: "J/(mol K)" },
      { label: "定压热容 $C_p$", value: res.cp_molar.toFixed(3), unit: "J/(mol K)" },
      { label: "比热比 $\\gamma$", value: res.gamma.toFixed(4), unit: "" },
    ];
  },
  charts() {
    return [];
  },
};
