import { runModel } from "../../models";
import type { OttoResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, dot, grid, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
function bounds(a: number[], pad = 0.08): [number, number] {
  let mn = Math.min(...a), mx = Math.max(...a); const d = Math.max(1e-12, mx - mn) * pad; return [mn - d, mx + d];
}
/** A compact, near-portrait frame for closed cycles: full-width axes made p–V/T–S loops look squashed. */
function cycleBox(W: number, H: number) {
  const l = 66, t = 34, r = 24, b = 42, ratio = 1.5;
  const aw = Math.max(20, W - l - r), ah = Math.max(20, H - t - b);
  const w = Math.min(aw, ah * ratio), h = Math.min(ah, w / ratio);
  return { l: l + (aw - w) / 2, t: t + (ah - h) / 2, r, b, w, h };
}
function drawCycleKey(ctx: CanvasRenderingContext2D, x: number, y: number, T: ReturnType<typeof import("../theme").getTheme>, cols: string[], items: string[]) {
  ctx.save(); ctx.font = `13px ${T.fontSong}`; ctx.textBaseline = "middle"; ctx.fillStyle = T.body;
  ctx.fillText("循环过程", x, y - 26);
  items.forEach((label, i) => { const yy = y + i * 28; ctx.strokeStyle = cols[i]; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + 24, yy); ctx.stroke(); ctx.fillStyle = T.body; ctx.fillText(label, x + 32, yy); });
  ctx.restore();
}
function strokes(res: OttoResult, xs: number[], ys: number[], box: ReturnType<typeof plotBox>, xmin: number, xmax: number, ymin: number, ymax: number, logY = false) {
  const px = (v: number) => box.l + ((v - xmin) / (xmax - xmin)) * box.w;
  const py = (v: number) => { if (!logY) return box.t + (1 - (v - ymin) / (ymax - ymin)) * box.h; const t = (Math.log(Math.max(v, 1e-30)) - Math.log(ymin)) / (Math.log(ymax) - Math.log(ymin)); return box.t + (1 - t) * box.h; };
  return xs.map((x, i) => [px(x), py(ys[i])] as [number, number]);
}
function fillClosed(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, color: string) {
  if (pts.length < 3) return; ctx.save(); ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); ctx.fillStyle = color; ctx.globalAlpha = 0.11; ctx.fill(); ctx.restore();
}
export const ottoAdapter: ViewAdapter<OttoResult> = {
  duration: 5.0, defaultMode: "pv",
  modes: [{ id: "pv", label: "p–V 图" }, { id: "ts", label: "T–S 图" }, { id: "budget", label: "能量收支" }],
  run: (p) => runModel("otto", { p1_kpa: p.p1_kpa, t1_k: p.t1_k, t3_k: p.t3_k, compression_ratio: p.compression_ratio, gamma: p.gamma, samples: p.samples }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 66, 34, 24, 42);
    const cols = [T.speed, T.external, T.energy, "#9467bd"];
    if (state.mode === "budget") {
      const vals = [res.q_in, res.q_out, res.net_work_numeric];
      const labels = ["Q_{\\mathrm{in}}", "Q_{\\mathrm{out}}", "W_{\\mathrm{net}}"];
      const vmax = Math.max(...vals) * 1.12;
      grid(ctx, box, T, 3, 4, ["", "", "", ""], ticks(0, vmax / 1000, 4));
      axisLabels(ctx, W, H, T, "", "\\text{能量} / \\mathrm{kJ/mol}");
      for (let i = 0; i < vals.length; i++) {
        const x = box.l + ((i + 0.5) / 3) * box.w;
        const h = (vals[i] / vmax) * box.h;
        ctx.fillStyle = cols[i]; ctx.globalAlpha = 0.75; ctx.fillRect(x - box.w * 0.08, box.t + box.h - h, box.w * 0.16, h); ctx.globalAlpha = 1;
        drawMath(ctx, labels[i], x, box.t + box.h + 14, { size: 14, color: T.body, align: "center" });
        drawMath(ctx, `${(vals[i] / 1000).toFixed(2)}`, x, box.t + box.h - h - 12, { size: 14, color: T.body, align: "center" });
      }
      return;
    }
    const cycle = cycleBox(W, H);
    const bx = cycle;
    const n = res.stroke_len;
    const path: Array<[number, number]> = [];
    if (state.mode === "ts") {
      const [xmin, xmax] = bounds(res.ts_s), [ymin, ymax] = bounds(res.ts_t);
      grid(ctx, bx, T, 4, 4, ticks(xmin, xmax, 4), ticks(ymin, ymax, 4));
      axisLabels(ctx, W, H, T, "S\\,/\\,(\\mathrm{J\\,mol^{-1}K^{-1}})", "T\\,/\\,\\mathrm{K}");
      for (let k = 0; k < 4; k++) {
        const pts = strokes(res, res.ts_s.slice(k * n, (k + 1) * n), res.ts_t.slice(k * n, (k + 1) * n), bx, xmin, xmax, ymin, ymax);
        polyline(ctx, pts, cols[k], 2.3); path.push(...pts);
      }
    } else {
      const vs = res.pv_v.map((v) => v * 1000);
      const [xmin, xmax] = bounds(vs);
      // Log p axis separates the low-pressure states 1 and 4; peak pressure is ~60x larger.
      // Use the actual positive pressures (not symmetrically padded bounds) for the log limits.
      const ppos = res.pv_p.filter((v) => v > 0);
      const ymin = Math.min(...ppos) * 0.78, ymax = Math.max(...ppos) * 1.16;
      const [ly0, ly1] = [Math.log(ymin), Math.log(ymax)];
      const yt = Array.from({ length: 5 }, (_, i) => niceTick(Math.exp(ly0 + (ly1 - ly0) * i / 4)));
      grid(ctx, bx, T, 4, 4, ticks(xmin, xmax, 4), yt);
      axisLabels(ctx, W, H, T, "V\\,/\\,(\\mathrm{L/mol})", "p\\,/\\,\\mathrm{kPa}\\ (\\log\\ \\mathrm{scale})");
      for (let k = 0; k < 4; k++) {
        const pts = strokes(res, vs.slice(k * n, (k + 1) * n), res.pv_p.slice(k * n, (k + 1) * n), bx, xmin, xmax, ymin, ymax, true);
        polyline(ctx, pts, cols[k], 2.3); path.push(...pts);
      }
    }
    fillClosed(ctx, path, state.mode === "pv" ? T.speed : T.energy);
    const keyX = bx.l + bx.w + 30;
    if (W - keyX >= 170) drawCycleKey(ctx, keyX, bx.t + 52, T, cols, ["1→2 等熵压缩", "2→3 等容吸热", "3→4 等熵膨胀", "4→1 等容放热"]);
    // Number the four corner states at the beginning of each coloured stroke.
    for (let k = 0; k < 4; k++) { const pt = path[k * n]; if (pt) { dot(ctx, pt[0], pt[1], 8, T.paper, T.border); ctx.save(); ctx.fillStyle = T.body; ctx.font = `bold 11px ${T.fontLatin}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(k + 1), pt[0], pt[1] + 0.5); ctx.restore(); } }
    const cur = path[Math.min(path.length - 1, Math.floor(state.frac * (path.length - 1)))];
    if (cur) dot(ctx, cur[0], cur[1], 5.5, T.ink, T.paper);
    drawMath(ctx, `\\eta=${(res.efficiency_numeric * 100).toFixed(2)}%`, 16, 18, { size: 15, color: T.body });
    drawMath(ctx, `W_{\\mathrm{net}}=${(res.net_work_numeric / 1000).toFixed(2)}\\,\\mathrm{kJ/mol}`, W - 18, 18, { size: 14, color: T.body, align: "right" });
  },
  charts(res, state, T) {
    const n = res.stroke_len;
    return [
      { title: "p–V 循环图", series: [{ x: res.pv_v.map((v) => v * 1000), y: res.pv_p, color: T.speed, width: 1.8 }], opts: { xLabel: "V\\,/\\,(L/mol)", yLabel: "p\\,/\\,\\mathrm{kPa}", legend: false, yMin: 0 } },
      { title: "T–S 循环图", series: [{ x: res.ts_s, y: res.ts_t, color: "#9467bd", width: 1.8 }], opts: { xLabel: "S\\,/\\,(J\\,mol^{-1}K^{-1})", yLabel: "T\\,/\\,\\mathrm{K}", legend: false } },
    ];
  },
  readouts(res) {
    return [
      { label: "数值热效率", value: `${(res.efficiency_numeric * 100).toFixed(3)}%`, unit: "", accent: true },
      { label: "解析热效率", value: `${(res.efficiency_analytic * 100).toFixed(3)}%`, unit: "" },
      { label: "净功 $W_{\\mathrm{net}}$", value: (res.net_work_numeric / 1000).toFixed(3), unit: "kJ/mol" },
      { label: "吸热 $Q_{\\mathrm{in}}$", value: (res.q_in / 1000).toFixed(3), unit: "kJ/mol" },
      { label: "积分相对误差", value: sciLabel(res.work_rel_error), unit: "" },
      { label: "循环熵变和", value: sciLabel(Math.abs(res.entropy_cycle_sum)), unit: "J/(mol·K)" },
    ];
  },
  cursorLabel: (res, frac) => `$\\text{循环进度 }${(frac * 100).toFixed(0)}\\%$`,
};
