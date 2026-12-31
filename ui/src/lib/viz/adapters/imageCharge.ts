import { runModel } from "../../models";
import type { ImageChargeResult } from "../../models/types";
import { sciLabel } from "../sci";
import { revealScan } from "../chart";
import { drawStageMath } from "../mathText";
import { arrow, axisLabels, dot, grid, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
import { cam3, line3, arrow3, dot3, groundGrid3, slab3 } from "./spin3d";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
export const imageChargeAdapter: ViewAdapter<ImageChargeResult> = {
  duration: 2.0, defaultMode: "lines",
  modes: [],
  run: (p) => runModel("image", { charge_nc: p.charge_nc, height_mm: p.height_mm, domain_mm: p.domain_mm, n_lines: p.n_lines, line_steps: p.line_steps, surface_points: p.surface_points }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 66, 34, 24, 42);
    if (state.mode === "lines") {
      // True 3-D perspective view: a thick grounded conducting slab, the real
      // charge above it, its mirror image below, and the traced field lines in
      // the x-y plane. The live probe scans along the surface (x parameter).
      const half = res.domain_mm / 2 * 0.92;
      const ymax = Math.max(res.height_mm * 1.8, ...res.line_y_mm) * 1.1;
      const camRaw = cam3([14, 30, -92], [0, res.height_mm / ymax * 7 + 1, 0], Math.min(W * 1.18, H * 1.66), W, H);
      // Move the whole apparatus down 15% of the stage height.
      const cam: typeof camRaw = (p) => { const q = camRaw(p); return [q[0], q[1] + H * 0.15]; };
      groundGrid3(ctx, cam, -14, -42, 42, -30, 30, 8, 5);
      const hW = (res.height_mm / ymax) * 20;
      const xW = (x: number) => (x / half) * 34;
      const yW = (y: number) => (y / ymax) * 22;
      // Thick conducting slab with its top surface at y = 0.
      slab3(ctx, cam, -36, 36, -3.2, 0, -19, 19, "rgba(203,213,225,0.82)", "rgba(148,163,184,0.88)", "rgba(230,237,246,0.92)", "rgba(100,116,139,0.75)");
      // Surface normal hatching on the front edge.
      for (let x = -34; x <= 34; x += 6) line3(ctx, cam, [x, 0.4, 19], [x + 2, 2.8, 19], "rgba(100,116,139,0.35)", 1);
      // Mirrored charge sphere below the plane (ghost image).
      dot3(ctx, cam, [0, -hW, 0], 8.5, "rgba(31,119,180,0.30)", 10, "rgba(31,119,180,0.5)");
      // Field lines in the vertical symmetry plane z = 0.
      const cols = ["#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b", "#e377c2", "#17becf"];
      const azimuths = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4];
      for (let pz = 0; pz < azimuths.length; pz++) {
        const az = azimuths[pz], ca = Math.cos(az), sa = Math.sin(az);
        for (let k = 0; k < res.n_lines; k++) {
          const a = res.line_offsets[k], b = res.line_offsets[k + 1], pts: Array<[number, number]> = [];
          for (let i = a; i < b; i++) {
            const xw = xW(res.line_x_mm[i]), yw = yW(res.line_y_mm[i]);
            pts.push(cam([xw * ca, yw, xw * sa]));
          }
          polyline(ctx, pts, cols[k % cols.length], pz === 0 ? 1.45 : 1.05, { alpha: pz === 0 ? 0.58 : 0.32 });
          if (pz === 0 && pts.length > 6) {
            const phase = (((state.frac * 1.4 + k / Math.max(1, res.n_lines)) % 1) + 1) % 1;
            const head = Math.min(pts.length - 2, Math.floor(phase * (pts.length - 2)));
            const tail = Math.max(0, head - Math.max(3, Math.floor(pts.length * 0.05)));
            arrow(ctx, pts[tail][0], pts[tail][1], pts[head + 1][0], pts[head + 1][1], cols[k % cols.length], 2.2);
          }
        }
      }
      // Real charge sphere.
      dot3(ctx, cam, [0, hW, 0], 8.5, T.error, 20, T.paper);
      dot3(ctx, cam, [-2.2, hW + 2.6, -3], 2.4, "rgba(255,255,255,0.8)", 2);
      // Probe scans along the grounded surface: parameter x (not time).
      const sxList = res.surface_x_mm, sg = res.surface_sigma_nc_m2;
      const xf = 0.06 + 0.88 * Math.max(0, Math.min(1, state.frac));
      const sIdx = xf * (sxList.length - 1), s0 = Math.floor(sIdx), s1 = Math.min(sxList.length - 1, s0 + 1), sw = sIdx - s0;
      const xNow = sxList[s0] * (1 - sw) + sxList[s1] * sw;
      const sigmaNow = sg[s0] * (1 - sw) + sg[s1] * sw;
      const probeW: [number, number, number] = [xW(xNow), 0.25, 7.5];
      line3(ctx, cam, [probeW[0], 0.2, probeW[2]], [probeW[0], -hW * 0.75, probeW[2]], "rgba(255,127,14,0.55)", 1.1, [4, 3]);
      dot3(ctx, cam, probeW, 5.2, T.external, 9, T.paper);
      const pp = cam(probeW);
      drawStageMath(ctx, `x=${xNow.toFixed(1)}\\ \\text{mm}`, pp[0] + 9, pp[1] + 18, { size: 11.5, color: T.external });
      // Top-left legend identifies the real and image charges by colour/sign.
      ctx.save();
      ctx.fillStyle = T.error; ctx.beginPath(); ctx.arc(18, 24, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = T.speed; ctx.beginPath(); ctx.arc(18, 49, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      drawStageMath(ctx, "\\text{实电荷 }+q\\ \\text{(正)}", 30, 24, { size: 11.5, color: T.body, baseline: "middle" });
      drawStageMath(ctx, "\\text{镜像电荷 }-q\\ \\text{(负)}", 30, 49, { size: 11.5, color: T.body, baseline: "middle" });
      drawStageMath(ctx, "\\text{接地导体平面 }y=0", 16, 74, { size: 11.5, color: T.body, baseline: "middle" });
      drawStageMath(ctx, `\\sigma(x)=${sigmaNow.toFixed(0)}\\,\\text{nC/m}^2`, W - 18, 18, { size: 11.5, color: T.external, align: "right" });
      return;
    }
    if (state.mode === "surface") {
      const x = res.surface_x_mm, y = res.surface_sigma_nc_m2;
      const ymin = Math.min(...y) * 1.08, ymax = Math.max(0, ...y) * 1.08;
      grid(ctx, box, T, 4, 4, ticks(x[0], x[x.length - 1], 4), ticks(ymin, ymax, 4));
      axisLabels(ctx, W, H, T, "x\\,/\\,\\text{mm}", "\\sigma\\,/\\,(\\text{nC/m}^{2})");
      const px = (v: number) => box.l + ((v - x[0]) / (x[x.length - 1] - x[0])) * box.w, py = (v: number) => box.t + (1 - (v - ymin) / (ymax - ymin)) * box.h;
      const cutS = Math.max(2, Math.min(x.length, Math.floor(Math.max(0, Math.min(1, state.frac)) * (x.length - 1)) + 1));
      polyline(ctx, x.map((v, i) => [px(v), py(y[i])]), T.speed, 4.0, { alpha: 0.16 });
      polyline(ctx, x.slice(0, cutS).map((v, i) => [px(v), py(y[i])]), T.speed, 2.0);
      dot(ctx, px(x[cutS - 1]), py(y[cutS - 1]), 4.5, T.speed, T.paper);
      drawStageMath(ctx, `\\sigma(0)=${y[Math.floor(y.length / 2)].toFixed(0)}\\,\\text{nC/m}^{2}`, 16, 18, { size: 14, color: T.speed });
      return;
    }
    const hmax = res.domain_mm / 2, fmax = res.image_force_n * 1.25;
    grid(ctx, box, T, 4, 4, ticks(res.height_mm * 0.3, hmax, 4), ticks(0, fmax, 4));
    axisLabels(ctx, W, H, T, "d\\,/\\,\\text{mm}", "F\\,/\\,\\text{N}");
    const px = (v: number) => box.l + ((v - res.height_mm * 0.3) / (hmax - res.height_mm * 0.3)) * box.w, py = (v: number) => box.t + (1 - v / fmax) * box.h;
    const pts: Array<[number, number]> = [], a = res.height_mm * 0.3;
    for (let i = 0; i <= 80; i++) { const h = a + (hmax - a) * i / 80; pts.push([px(h), py(res.image_force_n * (res.height_mm / h) ** 2)]); }
    const cutF = Math.max(2, Math.min(pts.length, Math.floor(Math.max(0, Math.min(1, state.frac)) * (pts.length - 1)) + 1));
    polyline(ctx, pts, T.energy, 3.6, { alpha: 0.16 });
    polyline(ctx, pts.slice(0, cutF), T.energy, 1.9);
    dot(ctx, pts[cutF - 1][0], pts[cutF - 1][1], 4.5, T.energy, T.paper);
    if (res.height_mm >= a) dot(ctx, px(res.height_mm), py(res.image_force_n), 5.2, T.external, T.paper);
    drawStageMath(ctx, `F\\propto 1/d^2`, 16, 18, { size: 15, color: T.energy });
    drawStageMath(ctx, `F=${sciLabel(res.image_force_n, 2)}\\,\\text{N}`, W - 18, 18, { size: 14, color: T.external, align: "right" });
  },
  charts(res, state, T) {
    const x = res.surface_x_mm, s = res.surface_sigma_nc_m2;
    const hmax = res.domain_mm / 2, a = res.height_mm * 0.3, hx: number[] = [], ff: number[] = [];
    for (let i = 0; i <= 100; i++) { const h = a + (hmax - a) * i / 100; hx.push(h); ff.push(res.image_force_n * (res.height_mm / h) ** 2); }
    const ix = Math.max(0, Math.min(x.length - 1, Math.floor(Math.max(0, Math.min(1, state.frac)) * (x.length - 1))));
    const seq = [{ x, y: s, color: T.speed, width: 1.8 }];
    const seq2 = [{ x: hx, y: ff, color: "#9467bd", width: 1.8 }];
    return [
      { title: "接地平面感应面电荷密度", hint: "显示至当前扫描点的曲线", series: revealScan(seq, state.frac), opts: { xLabel: "x\\,/\\,\\text{mm}", yLabel: "\\sigma\\,/\\,(\\text{nC/m}^{2})", legend: false, markerX: x[ix] } },
      { title: "镜像吸引力 $F$ 随高度 $d$ 的变化", hint: "显示至当前高度的曲线", series: revealScan(seq2, state.frac), opts: { xLabel: "d\\,/\\,\\text{mm}", yLabel: "F\\,/\\,\\text{N}", legend: false, markerX: hx[Math.min(hx.length - 1, Math.floor(state.frac * (hx.length - 1)))], markerY: res.image_force_n } },
    ];
  },
  readouts(res) {
    return [
      { label: "镜像吸引力", value: sciLabel(res.image_force_n, 3), unit: "N", accent: true },
      { label: "有限圆盘感应电荷", value: res.induced_charge_disk_nc.toFixed(3), unit: "nC" },
      { label: "无限平面总感应电荷", value: res.expected_total_image_charge_nc.toFixed(3), unit: "nC" },
      { label: "边界 $y=0$ 最大 $\\varphi$ 绝对值", value: sciLabel(res.boundary_plane_max_abs_v, 2), unit: "V" },
      { label: "电荷高度 / 电荷", value: `${res.height_mm.toFixed(1)} / ${res.charge_nc.toFixed(1)}`, unit: "mm / nC" },
      { label: "场线 / 表面点", value: `${res.n_lines} / ${res.surface_points}`, unit: "条 / 点" },
    ];
  },
  cursorLabel: (res, frac) => {
    const x = res.surface_x_mm ?? [0];
    const ix = Math.max(0, Math.min(x.length - 1, Math.floor(Math.max(0, Math.min(1, frac ?? 0)) * (x.length - 1))));
    return `$x=${x[ix].toFixed(2)}\\,\\text{mm}$`;
  },
};
