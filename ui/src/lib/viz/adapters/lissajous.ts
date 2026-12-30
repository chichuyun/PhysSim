import { runModel } from "../../models";
import type { LissajousResult } from "../../models/types";
import { drawStageMath } from "../mathText";
import { cometPath, dot, grid, indexAt, niceTick, polyline, type ViewAdapter } from "../stage";
import type { VizTheme } from "../theme";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

let curFx = 1.5;
let curFy = 2.25;
let curAmp = 0.8;

function gcd(a: number, b: number): number {
  a = Math.abs(a); b = Math.abs(b);
  while (b) { const t = a % b; a = b; b = t; }
  return a || 1;
}

/** TeX fraction of π for an angle in degrees (e.g. 30° → \frac{\pi}{6}). */
function piFractionTex(deg: number): string {
  let d = Math.round(deg * 10) / 10;
  if (Math.abs(d) < 1e-9) return "0";
  const sign = d < 0 ? "-" : "";
  d = Math.abs(d);
  const num0 = Math.round(d * 2);
  let num = num0, den = 360;
  const g = gcd(num, den);
  num /= g; den /= g;
  if (num === 0) return "0";
  const top = num === 1 ? "\\pi" : `${num}\\pi`;
  return den === 1 ? `${sign}${top}` : `${sign}\\frac{${top}}{${den}}`;
}

const SPECIAL_PHASES: Array<{ rad: number }> = [
  { rad: -Math.PI / 2 },
  { rad: -Math.PI / 4 },
  { rad: 0 },
  { rad: Math.PI / 4 },
  { rad: Math.PI / 2 },
  { rad: (3 * Math.PI) / 4 },
  { rad: Math.PI },
  { rad: (5 * Math.PI) / 4 },
  { rad: (3 * Math.PI) / 2 },
  { rad: (7 * Math.PI) / 4 },
];

function squareAxes(
  ctx: CanvasRenderingContext2D,
  box: { l: number; t: number; r: number; b: number; w: number; h: number },
  T: VizTheme,
  m: number,
  tickLabels: string[],
) {
  grid(ctx, box, T, 2, 2, tickLabels, tickLabels);
}

function yLabel(ctx: CanvasRenderingContext2D, box: { l: number; t: number; r: number; b: number; w: number; h: number }, text: string, color: string) {
  ctx.save();
  ctx.translate(box.l - 44, box.t + box.h / 2);
  ctx.rotate(-Math.PI / 2);
  drawStageMath(ctx, text, 0, 0, { size: 15, color, align: "center", baseline: "middle" });
  ctx.restore();
}

export const lissajousAdapter: ViewAdapter<LissajousResult> = {
  duration: 4.0,
  defaultMode: "curve",
  modes: [{ id: "curve", label: "利萨如图形" }],
  run: (p) => {
    curFx = p.fx;
    curFy = p.fy;
    curAmp = p.amp_ratio;
    return runModel("lissajous", { fx: p.fx, fy: p.fy, phase_deg: p.phase_deg, amp_ratio: p.amp_ratio, noise: p.noise, duration: p.duration });
  },
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const idx = indexAt(res.t.length, state.frac);
    const rawM = Math.max(1e-6, ...res.x.map((v) => Math.abs(v)), ...res.y.map((v) => Math.abs(v))) * 1.04;
    const m = Math.max(1, Math.ceil(rawM * 5) / 5);

    // Right: ten companion figures in two columns x five rows.
    const cols = 2;
    const perCol = 5;
    const gapY = 10, gapX = 18;
    const rightEdge = W - 8;
    const small = Math.max(64, Math.min(150, Math.floor((H - 12 - (perCol - 1) * gapY) / perCol)));
    const rightW = cols * small + gapX;
    const rightH = perCol * small + (perCol - 1) * gapY;

    // Left: largest possible square filling the height and the space left of
    // the 2x5 block; x and y labels sit inside the plot frame.
    const side = Math.max(220, Math.min(H - 12, W - rightW - 34));
    const left = 8;
    const top = (H - side) / 2;
    const box = { l: left, t: top, r: 0, b: 0, w: side, h: side };
    grid(ctx, box, T, 2, 2);
    const px = (x: number) => box.l + ((x + m) / (2 * m)) * box.w;
    const py = (y: number) => box.t + (1 - (y + m) / (2 * m)) * box.h;
    const pts: Array<[number, number]> = res.x.map((x, i) => [px(x), py(res.y[i])]);
    polyline(ctx, pts, T.speed, 1.3, { alpha: 0.16 });
    polyline(ctx, pts.slice(0, idx + 1), T.speed, 2.4);
    dot(ctx, pts[idx][0], pts[idx][1], 5.5, T.external, T.paper);
    const phaseText = `\\text{参数相位差 }\\varphi = ${piFractionTex(res.phase_deg)}`;
    const phW = Math.min(box.w - 20, 176);
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.fillRect(box.l + 6, box.t + 6, phW, 26);
    ctx.restore();
    drawStageMath(ctx, phaseText, box.l + 14, box.t + 19, { size: 14, color: T.body, align: "left", baseline: "middle" });
    drawStageMath(ctx, "x", box.l + box.w - 12, box.t + box.h - 14, { size: 16, color: T.body, align: "right", baseline: "middle" });
    drawStageMath(ctx, "y", box.l + 12, box.t + 48, { size: 16, color: T.body, align: "left", baseline: "middle" });

    const startX = rightEdge - rightW;
    const startY = Math.max(6, (H - rightH) / 2);
    const n = res.t.length;
    for (let k = 0; k < SPECIAL_PHASES.length; k++) {
      const ph = SPECIAL_PHASES[k];
      const col = Math.floor(k / perCol);
      const row = k % perCol;
      const sx = startX + col * (small + gapX);
      const t = startY + row * (small + gapY);
      const sb = { l: sx, t, r: 0, b: 0, w: small, h: small };
      grid(ctx, sb, T, 2, 2);
      const sxScale = (v: number) => sb.l + ((v + m) / (2 * m)) * sb.w;
      const syScale = (v: number) => sb.t + (1 - (v + m) / (2 * m)) * sb.h;
      const spts: Array<[number, number]> = [];
      for (let i = 0; i < n; i++) {
        const tt = res.t[i];
        const xv = Math.sin(2 * Math.PI * curFx * tt + ph.rad);
        const yv = curAmp * Math.sin(2 * Math.PI * curFy * tt);
        spts.push([sxScale(xv), syScale(yv)]);
      }
      const phaseTex = piFractionTex((ph.rad * 180) / Math.PI);
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.76)";
      ctx.fillRect(sb.l + 4, sb.t + 4, Math.min(small - 8, 76), 19);
      ctx.restore();
      drawStageMath(ctx, `\\varphi = ${phaseTex}`, sb.l + 8, sb.t + 14, { size: 11.5, color: T.body, align: "left", baseline: "middle" });
      cometPath(ctx, spts, Math.min(idx, spts.length - 1), T.speed, { ghost: 0.16, ghostColor: T.muted, tail: Math.max(14, Math.round(n * 0.12)), width: 1.9, head: 3.6, ring: T.paper });
    }
  },
  charts() {
    return [];
  },
  readouts(res) {
    return [
      { label: "识别频率比", value: `${res.ratio_x}:${res.ratio_y}`, unit: "", accent: true },
      { label: "$\\hat f_x$", value: res.fx_est.toFixed(4), unit: "Hz" },
      { label: "$\\hat f_y$", value: res.fy_est.toFixed(4), unit: "Hz" },
      { label: "频率比失配度", value: `${(res.ratio_mismatch * 100).toFixed(3)} %`, unit: "" },
      { label: "SNR $(x)$", value: res.snr_x_db.toFixed(1), unit: "dB" },
      { label: "噪声幅值", value: res.noise.toFixed(3), unit: "" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.duration * frac).toFixed(2)}\\ \\text{s}$`,
};
