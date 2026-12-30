import { runModel } from "../../models";
import type { CarnotResult } from "../../models/types";
import { drawStageMath, mathTextWidth } from "../mathText";
import { dot, grid, niceTick, polyline, type ViewAdapter } from "../stage";
import { revealSeries } from "../chart";
import { niceAxis } from "../axisTicks";
import type { VizTheme } from "../theme";

const R_GAS = 8.314462618;
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
function fmtNum(v: number): string {
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e4 || a < 1e-3)) return niceTick(v);
  return String(Number(v.toPrecision(6)));
}
function bounds(a: number[], pad = 0.08): [number, number] {
  const mn = Math.min(...a), mx = Math.max(...a), d = Math.max(1e-12, mx - mn) * pad; return [mn - d, mx + d];
}
function panelBox(x0: number, width: number, height: number) {
  const l = 88, t = 62, r = 18, b = 60;
  return { l: x0 + l, t, w: Math.max(40, width - l - r), h: Math.max(40, height - t - b), r, b };
}
function axisTags(ctx: CanvasRenderingContext2D, box: { l: number; t: number; w: number; h: number }, T: VizTheme, xText: string, yText: string) {
  drawStageMath(ctx, xText, box.l + box.w / 2, box.t + box.h + 43, { size: 14.5, color: T.body, align: "center", baseline: "middle" });
  ctx.save();
  ctx.translate(box.l - 68, box.t + box.h / 2);
  ctx.rotate(-Math.PI / 2);
  drawStageMath(ctx, yText, 0, 0, { size: 14.5, color: T.body, align: "center", baseline: "middle" });
  ctx.restore();
}
function niceLogBounds(loP: number, hiP: number): { lo: number; hi: number; ticks: number[] } {
  const loWant = Math.max(1e-9, loP * 0.94), hiWant = Math.max(loWant * 1.05, hiP * 1.06);
  const e0 = Math.floor(Math.log10(loWant)) - 1, e1 = Math.ceil(Math.log10(hiWant)) + 1;
  const cand: number[] = [];
  for (let e = e0; e <= e1; e++) for (const m of [1, 2, 5]) cand.push(m * Math.pow(10, e));
  cand.sort((a, b) => a - b);
  const below = cand.filter((v) => v <= loWant), above = cand.filter((v) => v >= hiWant);
  const lo = below.length ? below[below.length - 1] : cand[0];
  const hi = above.length ? above[0] : cand[cand.length - 1];
  return { lo, hi, ticks: cand.filter((v) => v >= lo - 1e-12 && v <= hi + 1e-12) };
}

function drawLogGrid(ctx: CanvasRenderingContext2D, box: { l: number; t: number; w: number; h: number }, T: VizTheme, xVals: number[], xMin: number, xMax: number, pVals: number[], pMin: number, pMax: number) {
  ctx.save();
  ctx.strokeStyle = T.grid;
  ctx.lineWidth = 1;
  const l0 = Math.log(pMin), l1 = Math.log(pMax);
  for (const pv of pVals) {
    const y = box.t + (1 - (Math.log(pv) - l0) / (l1 - l0)) * box.h;
    ctx.beginPath(); ctx.moveTo(box.l, y); ctx.lineTo(box.l + box.w, y); ctx.stroke();
    drawStageMath(ctx, fmtNum(pv), box.l - 6, y, { size: 13, color: T.muted, align: "right", baseline: "middle" });
  }
  for (const xv of xVals) {
    const x = box.l + ((xv - xMin) / (xMax - xMin)) * box.w;
    ctx.beginPath(); ctx.moveTo(x, box.t); ctx.lineTo(x, box.t + box.h); ctx.stroke();
    const align = Math.abs(xv - xMin) <= (xMax - xMin) * 1e-6 ? "left" : Math.abs(xv - xMax) <= (xMax - xMin) * 1e-6 ? "right" : "center";
    drawStageMath(ctx, fmtNum(xv), x, box.t + box.h + 13, { size: 13, color: T.muted, align, baseline: "middle" });
  }
  ctx.strokeStyle = T.border;
  ctx.beginPath();
  ctx.moveTo(box.l, box.t + box.h); ctx.lineTo(box.l + box.w, box.t + box.h);
  ctx.moveTo(box.l, box.t); ctx.lineTo(box.l, box.t + box.h);
  ctx.stroke();
  ctx.restore();
}
function segs(xs: number[], ys: number[], box: ReturnType<typeof panelBox>, xmin: number, xmax: number, ymin: number, ymax: number, logY = false) {
  const px = (v: number) => box.l + ((v - xmin) / (xmax - xmin)) * box.w;
  const py = (v: number) => {
    if (!logY) return box.t + (1 - (v - ymin) / (ymax - ymin)) * box.h;
    const tt = (Math.log(Math.max(v, 1e-30)) - Math.log(ymin)) / (Math.log(ymax) - Math.log(ymin));
    return box.t + (1 - tt) * box.h;
  };
  return xs.map((x, i) => [px(x), py(ys[i])] as [number, number]);
}
function fillClosed(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, color: string) {
  if (pts.length < 3) return;
  ctx.save(); ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.fillStyle = color; ctx.globalAlpha = 0.11; ctx.fill(); ctx.restore();
}
function drawKey(ctx: CanvasRenderingContext2D, x0: number, y: number, width: number, T: VizTheme, cols: string[], items: string[]) {
  const slot = width / items.length;
  const size = 13, fs = size * 1.3;
  const lineLen = 26, gap = 7;
  for (let i = 0; i < items.length; i++) {
    const tw = mathTextWidth(ctx, items[i], fs);
    const total = lineLen + gap + tw;
    const sx = x0 + i * slot + Math.max(0, (slot - total) / 2);
    ctx.save(); ctx.strokeStyle = cols[i]; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx + lineLen, y); ctx.stroke(); ctx.restore();
    drawStageMath(ctx, items[i], sx + lineLen + gap, y, { size, color: T.body, baseline: "middle" });
  }
}

interface MetricRow { label: string; value: string; accent?: boolean }
function drawMetrics(ctx: CanvasRenderingContext2D, box: { l: number; t: number; w: number; h: number }, rows: MetricRow[], T: VizTheme) {
  let size = 13;
  const gap = 18;
  const measure = (sz: number) => {
    const fs = sz * 1.3;
    let lw = 0, vw = 0;
    for (const r of rows) {
      lw = Math.max(lw, mathTextWidth(ctx, r.label.replace(/\$/g, ""), fs));
      vw = Math.max(vw, mathTextWidth(ctx, r.value.replace(/\$/g, ""), fs));
    }
    return { lw, vw };
  };
  let { lw, vw } = measure(size);
  if (lw + vw + gap > box.w - 28) { size = 11.5; ({ lw, vw } = measure(size)); }
  const total = lw + vw + gap;
  const right = box.l + box.w - 14;
  const left = Math.max(box.l + 12, right - total);
  const rowH = 25;
  let y = box.t + 24;
  ctx.save();
  ctx.shadowColor = T.paper;
  ctx.shadowBlur = 5;
  for (const r of rows) {
    const labelTex = r.label.replace(/\$/g, "");
    const valueTex = r.value.replace(/\$/g, "");
    drawStageMath(ctx, labelTex, left, y, { size, color: T.body, baseline: "middle" });
    drawStageMath(ctx, valueTex, right, y, { size, color: r.accent ? T.accent : T.ink, baseline: "middle", align: "right", weight: r.accent ? "600" : "500" });
    y += rowH;
  }
  ctx.restore();
}

interface CycleData {
  pv_v: number[];
  pv_p: number[];
  ts_s: number[];
  ts_t: number[];
  stroke_len: number;
  gamma: number;
  title: string;
  labels: string[];
  ratio: number;
}
interface CycleBundle extends CarnotResult {
  cycles?: Record<string, CycleData>;
}

const CARNOT_LABELS = [
  "1\\to 2\\ \\text{等温膨胀}",
  "2\\to 3\\ \\text{等熵膨胀}",
  "3\\to 4\\ \\text{等温压缩}",
  "4\\to 1\\ \\text{等熵压缩}",
];

function makeCycle(
  title: string,
  strokes: Array<{ V: number[]; T: number[] }>,
  gamma: number,
  labels: string[],
  ratio: number,
): CycleData {
  const cv = R_GAS / Math.max(1e-6, gamma - 1);
  const pv_v: number[] = [], pv_p: number[] = [], ts_s: number[] = [], ts_t: number[] = [];
  const stroke_len = strokes[0].V.length;
  for (const st of strokes) {
    for (let i = 0; i < stroke_len; i++) {
      const V = st.V[i], T = st.T[i];
      pv_v.push(V);
      pv_p.push((R_GAS * T) / (V * 1000));
      ts_s.push(cv * Math.log(T) + R_GAS * Math.log(V));
      ts_t.push(T);
    }
  }
  const numbered = labels.map((s, i) => /^\d/.test(s) ? s : `${i + 1}\\to ${((i + 1) % 4) + 1}\\ \\text{${s}}`);
  return { pv_v, pv_p, ts_s, ts_t, stroke_len, gamma, title, labels: numbered, ratio };
}

function sampleStroke(n: number, fn: (u: number) => [number, number]): { V: number[]; T: number[] } {
  const V: number[] = [], T: number[] = [];
  for (let i = 0; i < n; i++) {
    const u = i / Math.max(1, n - 1);
    const [v, t] = fn(u);
    V.push(v);
    T.push(t);
  }
  return { V, T };
}

function cycleThermo(p: Record<string, number>) {
  const rawHot = Math.max(120, p.t_hot_k ?? 600);
  const rawCold = Math.max(50, p.t_cold_k ?? 300);
  const Tc = Math.min(rawCold, rawHot - 20);
  const Th = rawHot;
  const gamma = Math.max(1.05, Math.min(1.8, p.gamma ?? 1.4));
  const ratio = Math.max(1.2, Math.min(8, p.volume_ratio ?? 4));
  const n = Math.max(20, Math.min(800, Math.round(p.samples ?? 600)));
  const cv = R_GAS / (gamma - 1);
  const V1 = (R_GAS * Tc) / (100 * 1000 * 1);
  return { Tc, Th, gamma, ratio, n, cv, V1 };
}

function makeOtto(p: Record<string, number>): CycleData {
  const { Tc, Th, gamma, ratio: r, n, V1 } = cycleThermo(p);
  const T1 = Tc;
  const T2 = T1 * Math.pow(r, gamma - 1);
  const T3 = Math.max(Th, T2 * 1.05);
  const T4 = T3 / Math.pow(r, gamma - 1);
  const V2 = V1 / r;
  return makeCycle("奥托循环", [
    sampleStroke(n, (u) => { const V = V1 * Math.pow(V2 / V1, u); return [V, T1 * Math.pow(V1 / V, gamma - 1)]; }),
    sampleStroke(n, (u) => [V2, T2 + (T3 - T2) * u]),
    sampleStroke(n, (u) => { const V = V2 * Math.pow(V1 / V2, u); return [V, T3 * Math.pow(V2 / V, gamma - 1)]; }),
    sampleStroke(n, (u) => [V1, T4 + (T1 - T4) * u]),
  ], gamma, ["等熵压缩", "等容吸热", "等熵膨胀", "等容放热"], r);
}

function makeDiesel(p: Record<string, number>): CycleData {
  const { Tc, Th, gamma, ratio: r, n, V1 } = cycleThermo(p);
  const T1 = Tc;
  const V2 = V1 / r;
  const T2 = T1 * Math.pow(r, gamma - 1);
  const rhoMax = r * 0.95;
  const rho = Math.max(1.03, Math.min(rhoMax, Math.max(Th, T2 * 1.08) / T2));
  const T3 = T2 * rho;
  const V3 = V2 * rho;
  const T4 = T3 * Math.pow(V3 / V1, gamma - 1);
  return makeCycle("狄塞尔循环", [
    sampleStroke(n, (u) => { const V = V1 * Math.pow(V2 / V1, u); return [V, T1 * Math.pow(V1 / V, gamma - 1)]; }),
    sampleStroke(n, (u) => [V2 + (V3 - V2) * u, T2 + (T3 - T2) * u]),
    sampleStroke(n, (u) => { const V = V3 * Math.pow(V1 / V3, u); return [V, T3 * Math.pow(V3 / V, gamma - 1)]; }),
    sampleStroke(n, (u) => [V1, T4 + (T1 - T4) * u]),
  ], gamma, ["等熵压缩", "等压吸热", "等熵膨胀", "等容放热"], r);
}

function makeBrayton(p: Record<string, number>): CycleData {
  const { Tc, Th, gamma, ratio: rp, n, cv } = cycleThermo(p);
  const g1 = (gamma - 1) / gamma;
  const T1 = Tc;
  const T2 = T1 * Math.pow(rp, g1);
  const T3 = Math.max(Th, T2 * 1.05);
  const T4 = T3 / Math.pow(rp, g1);
  const p1 = 100;
  const p2 = p1 * rp;
  const Vof = (T: number, pKpa: number) => (R_GAS * T) / (pKpa * 1000);
  const V1 = Vof(T1, p1);
  const V2 = Vof(T2, p2);
  const V3 = Vof(T3, p2);
  const V4 = Vof(T4, p1);
  void cv;
  return makeCycle("布雷顿循环", [
    sampleStroke(n, (u) => { const pK = p1 * Math.pow(rp, u), T = T1 * Math.pow(pK / p1, g1); return [Vof(T, pK), T]; }),
    sampleStroke(n, (u) => [V2 + (V3 - V2) * u, T2 + (T3 - T2) * u]),
    sampleStroke(n, (u) => { const pK = p2 / Math.pow(rp, u), T = T3 * Math.pow(pK / p2, g1); return [Vof(T, pK), T]; }),
    sampleStroke(n, (u) => [V4 + (V1 - V4) * u, T4 + (T1 - T4) * u]),
  ], gamma, ["等熵压缩", "等压吸热", "等熵膨胀", "等压放热"], rp);
}

function makeStirling(p: Record<string, number>): CycleData {
  const { Tc, Th, gamma, ratio: r, n, V1 } = cycleThermo(p);
  const V2 = V1 / r;
  return makeCycle("斯特林循环", [
    sampleStroke(n, (u) => [V1 + (V2 - V1) * u, Tc]),
    sampleStroke(n, (u) => [V2, Tc + (Th - Tc) * u]),
    sampleStroke(n, (u) => [V2 + (V1 - V2) * u, Th]),
    sampleStroke(n, (u) => [V1, Th + (Tc - Th) * u]),
  ], gamma, ["等温压缩", "等容吸热", "等温膨胀", "等容放热"], r);
}

function baseCycle(res: CarnotResult): CycleData {
  return {
    pv_v: res.pv_v,
    pv_p: res.pv_p,
    ts_s: res.ts_s,
    ts_t: res.ts_t,
    stroke_len: res.stroke_len,
    gamma: res.gamma,
    title: "卡诺循环",
    labels: CARNOT_LABELS,
    ratio: res.volume_ratio,
  };
}

function pickCycle(res: CarnotResult, mode: string): CycleData {
  const b = res as CycleBundle;
  return b.cycles?.[mode] ?? b.cycles?.carnot ?? baseCycle(res);
}

function energySeries(c: { pv_v: number[]; pv_p: number[]; ts_t: number[]; gamma: number }) {
  const cv = R_GAS / Math.max(1e-6, c.gamma - 1);
  const N = c.pv_p.length;
  const U: number[] = c.ts_t.map((t) => cv * t);
  const W: number[] = [0];
  const Q: number[] = [0];
  for (let i = 1; i < N; i++) {
    const dV = c.pv_v[i] - c.pv_v[i - 1];
    const dw = 0.5 * (c.pv_p[i] + c.pv_p[i - 1]) * 1000 * dV;
    W.push(W[i - 1] + dw);
    Q.push(Q[i - 1] + (U[i] - U[i - 1]) + dw);
  }
  const prog = U.map((_, i) => (i / Math.max(1, N - 1)) * 100);
  return { prog, U, Q, W };
}

function cycleSummary(c: CycleData) {
  const { Q, W } = energySeries(c);
  let qIn = 0, qOut = 0;
  for (let i = 1; i < Q.length; i++) {
    const dQ = Q[i] - Q[i - 1];
    if (dQ >= 0) qIn += dQ; else qOut -= dQ;
  }
  const net = W[W.length - 1] ?? 0;
  const eta = qIn > 1e-9 ? net / qIn : 0;
  return { qIn, qOut, net, eta };
}

function cycleMetrics(res: CarnotResult, mode: string): MetricRow[] {
  if (mode === "carnot") {
    return [
      { label: "$\\text{热效率}\\ \\eta$", value: `${(res.efficiency * 100).toFixed(2)}\\,\\%`, accent: true },
      { label: "$\\text{净功 / 制冷输入功}$", value: `${(res.work_j / 1000).toFixed(2)} / ${(res.work_input_refrigerator_j / 1000).toFixed(2)}\\ \\text{kJ}` },
      { label: "$\\text{制冷 }\\text{COP}_c / \\text{COP}_h$", value: `${res.cop_cooling.toFixed(3)} / ${res.cop_heating.toFixed(3)}` },
      { label: "$\\text{熵产（热机 / 制冷）}$", value: `${res.entropy_generation_j_k.toFixed(2)} / ${res.entropy_generation_refrigerator_j_k.toFixed(2)}\\ \\text{J/K}` },
    ];
  }
  const cyc = pickCycle(res, mode);
  const { qIn, qOut, net, eta } = cycleSummary(cyc);
  return [
    { label: "$\\text{热效率}\\ \\eta$", value: `${(eta * 100).toFixed(2)}\\,\\%`, accent: true },
    { label: "$\\text{吸热 / 放热}$", value: `${(qIn / 1000).toFixed(2)} / ${(qOut / 1000).toFixed(2)}\\ \\text{kJ}` },
    { label: "$\\text{净功}$", value: `${(net / 1000).toFixed(2)}\\ \\text{kJ}` },
    { label: "$\\text{压缩 / 膨胀比}$", value: cyc.ratio.toFixed(2) },
  ];
}

export const carnotAdapter: ViewAdapter<CarnotResult> = {
  duration: 5.0,
  defaultMode: "carnot",
  modes: [
    { id: "carnot", label: "卡诺循环" },
    { id: "otto", label: "奥托循环" },
    { id: "diesel", label: "狄塞尔循环" },
    { id: "brayton", label: "布雷顿循环" },
    { id: "stirling", label: "斯特林循环" },
  ],
  run: async (p) => {
    const base = await runModel("carnot", {
      t_hot_k: p.t_hot_k,
      t_cold_k: p.t_cold_k,
      volume_ratio: p.volume_ratio,
      gamma: p.gamma,
      loss_fraction: p.loss_fraction,
      samples: p.samples,
    });
    (base as CycleBundle).cycles = {
      carnot: baseCycle(base),
      otto: makeOtto(p),
      diesel: makeDiesel(p),
      brayton: makeBrayton(p),
      stirling: makeStirling(p),
    };
    return base;
  },
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const cols = [T.error, T.external, T.speed, T.energy];
    const cyc = pickCycle(res, state.mode);
    const n = cyc.stroke_len;
    const gap = 20, pagePad = 10;
    const pw = Math.max(180, (W - pagePad * 2 - gap) / 2);
    const pvBox = panelBox(pagePad, pw, H);
    const tsBox = panelBox(pagePad + pw + gap, pw, H);

    // Left panel: p-V (log pressure axis) with clean 0 / 0.01 / 0.02 / 0.03 ticks.
    const vMax = Math.max(...cyc.pv_v);
    const vAxis = niceAxis(0, vMax * 1.08, 4);
    const xmin = vAxis.min, xmax = vAxis.max;
    const ppos = cyc.pv_p.filter((v) => v > 0);
    const pAxis = niceLogBounds(Math.min(...ppos) * 0.92, Math.max(...ppos));
    const pmin = pAxis.lo, pmax = pAxis.hi;
    drawLogGrid(ctx, pvBox, T, vAxis.ticks, xmin, xmax, pAxis.ticks, pmin, pmax);
    const pvPath: Array<[number, number]> = [];
    for (let k = 0; k < 4; k++) pvPath.push(...segs(cyc.pv_v.slice(k * n, (k + 1) * n), cyc.pv_p.slice(k * n, (k + 1) * n), pvBox, xmin, xmax, pmin, pmax, true));
    fillClosed(ctx, pvPath, T.speed);
    for (let k = 0; k < 4; k++) polyline(ctx, pvPath.slice(k * n, (k + 1) * n), cols[k], 2.2);
    axisTags(ctx, pvBox, T, "V\\,/\\,(\\text{m}^{3/mol})", "p\\,/\\,\\text{kPa}\\ (\\log\\ \\text{scale})");
    drawStageMath(ctx, "p\\text{-}V", pvBox.l, pvBox.t - 12, { size: 16, color: T.body });
    for (let k = 0; k < 4; k++) {
      const pt = pvPath[k * n];
      if (pt) {
        dot(ctx, pt[0], pt[1], 13, T.paper, T.border);
        ctx.save(); ctx.fillStyle = T.body; ctx.font = `bold 22px ${T.fontLatin}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(k + 1), pt[0], pt[1] + 1); ctx.restore();
      }
    }

    // Right panel: T-S with clean linear ticks.
    const sRawMin = Math.min(...cyc.ts_s), sRawMax = Math.max(...cyc.ts_s);
    const tRawMin = Math.min(...cyc.ts_t), tRawMax = Math.max(...cyc.ts_t);
    const sPad = Math.max(1e-6, (sRawMax - sRawMin) * 0.12);
    const tPad = Math.max(1e-6, (tRawMax - tRawMin) * 0.12);
    const sAxis = niceAxis(sRawMin - sPad, sRawMax + sPad, 4);
    const tAxis = niceAxis(tRawMin - tPad, tRawMax + tPad, 4);
    const sx0 = sAxis.min, sx1 = sAxis.max, ty0 = tAxis.min, ty1 = tAxis.max;
    grid(ctx, tsBox, T, sAxis.ticks.length - 1, tAxis.ticks.length - 1, sAxis.ticks.map(fmtNum), tAxis.ticks.map(fmtNum));
    const tsPath: Array<[number, number]> = [];
    for (let k = 0; k < 4; k++) tsPath.push(...segs(cyc.ts_s.slice(k * n, (k + 1) * n), cyc.ts_t.slice(k * n, (k + 1) * n), tsBox, sx0, sx1, ty0, ty1));
    fillClosed(ctx, tsPath, T.energy);
    for (let k = 0; k < 4; k++) polyline(ctx, tsPath.slice(k * n, (k + 1) * n), cols[k], 2.2);
    axisTags(ctx, tsBox, T, "S\\,/\\,(\\text{J\\,mol^{-1}K^{-1}})", "T\\,/\\,\\text{K}");
    drawStageMath(ctx, "T\\text{-}S", tsBox.l, tsBox.t - 12, { size: 16, color: T.body });
    for (let k = 0; k < 4; k++) {
      const pt = tsPath[k * n];
      if (pt) {
        dot(ctx, pt[0], pt[1], 13, T.paper, T.border);
        ctx.save(); ctx.fillStyle = T.body; ctx.font = `bold 22px ${T.fontLatin}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(k + 1), pt[0], pt[1] + 1); ctx.restore();
      }
    }

    const pvCur = pvPath[Math.min(pvPath.length - 1, Math.floor(state.frac * (pvPath.length - 1)))];
    const tsCur = tsPath[Math.min(tsPath.length - 1, Math.floor(state.frac * (tsPath.length - 1)))];
    if (pvCur) dot(ctx, pvCur[0], pvCur[1], 5.8, T.ink, T.paper);
    if (tsCur) dot(ctx, tsCur[0], tsCur[1], 5.8, T.ink, T.paper);
    drawMetrics(ctx, pvBox, cycleMetrics(res, state.mode), T);
    drawKey(ctx, 24, 20, W - 48, T, cols, cyc.labels);
  },
  charts(res, state, T) {
    const cyc = pickCycle(res, state.mode);
    const { prog, U, Q, W } = energySeries(cyc);
    const idx = Math.max(0, Math.min(prog.length - 1, Math.floor(state.frac * (prog.length - 1))));
    const markerX = state.frac * 100;
    const kj = (arr: number[]) => arr.map((v) => v / 1000);
    const base = { xLabel: "\\text{循环进度}\\,(%)", legend: false, markerX, xMin: 0, xMax: 100, xStep: 25, pad: { l: 86 } };
    const ser = (arr: number[], color: string) => revealSeries([{ x: prog, y: kj(arr), color, width: 1.9 }], idx + 1);
    return [
      { title: "内能 $U$ - 循环进度", series: ser(U, T.speed), opts: { ...base, yLabel: "U\\,/\\,(\\text{kJ/mol})" } },
      { title: "热量 $Q$ - 循环进度", series: ser(Q, T.external), opts: { ...base, yLabel: "Q\\,/\\,(\\text{kJ/mol})" } },
      { title: "做功 $W$ - 循环进度", series: ser(W, T.energy), opts: { ...base, yLabel: "W\\,/\\,(\\text{kJ/mol})" } },
    ];
  },
  readouts() {
    return [];
  },
  cursorLabel: (_res, frac) => `$\\text{循环进度 }${(frac * 100).toFixed(0)}\\%$`,
};