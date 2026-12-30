import { runModel } from "../../models";
import type { CapacitorResult } from "../../models/types";
import { drawStageMath } from "../mathText";
import { revealScan } from "../chart";
import { arrow, axisLabels, dot, grid, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
import { cam3, poly3, line3, arrow3, dot3, groundGrid3, slab3, cylX3 } from "./spin3d";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
function mix(t: number): string {
  const x = Math.max(0, Math.min(1, t)); const a = [31, 59, 115], b = [244, 244, 236], c = [155, 34, 38];
  const rgb = x < 0.5 ? a.map((v, i) => Math.round(v + (b[i] - v) * (x * 2))) : b.map((v, i) => Math.round(v + (c[i] - v) * ((x - 0.5) * 2)));
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}
let lastCapMode = "plate";

export const capacitorAdapter: ViewAdapter<CapacitorResult> = {
  duration: 5.0, defaultMode: "plate",
  modes: [{ id: "plate", label: "平行板电容器" }, { id: "coax", label: "同轴圆柱电容器" }],
  run: (p) => runModel("capacitor", { voltage_v: p.voltage_v, plate_separation_mm: p.plate_separation_mm, plate_width_mm: p.plate_width_mm, r_inner_mm: p.r_inner_mm, r_outer_mm: p.r_outer_mm, coax_length_mm: p.coax_length_mm }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    lastCapMode = state.mode;
    const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * Math.max(0, Math.min(1, state.frac)));
    const cam = cam3([24, 25, -88], [0, 0, 0], Math.min(W * 1.16, H * 1.72), W, H);
    groundGrid3(ctx, cam, -24, -44, 44, -36, 36, 8, 6);
    const card = (title: string, lines: string[]) => {
      const w = 386, h = 26 + lines.length * 21 + 8, x = 14, y = 12;
      ctx.save(); ctx.fillStyle = "rgba(255,255,255,0.86)";
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.fill(); ctx.restore();
      drawStageMath(ctx, title, x + 12, y + 15, { size: 13, color: T.ink, baseline: "middle" });
      for (let i = 0; i < lines.length; i++) drawStageMath(ctx, lines[i], x + 12, y + 37 + i * 21, { size: 12.5, color: T.body, baseline: "middle" });
    };
    if (state.mode === "plate") {
      // Live parameter scan: applied voltage varies smoothly; the potential
      // colour map stays normalised while the field vectors and plate charge
      // brighten/scale with the instantaneous voltage.
      const liveU = res.voltage_v * (0.55 + 0.55 * u);
      const gap = 11.5;
      const yH = 15, zH = 27;
      // Potential map on the central longitudinal plane (x-y plane at z=0).
      const nx = res.plate_nx, ny = res.plate_ny;
      const xMin = res.plate_x_mm[0], xMax = res.plate_x_mm[nx - 1], yMin = res.plate_y_mm[0], yMax = res.plate_y_mm[ny - 1];
      const sx = Math.round((nx - 1) / 16), sy = Math.round((ny - 1) / 12);
      for (let j = 0; j < ny - 1; j += sy) for (let i = 0; i < nx - 1; i += sx) {
        const i2 = Math.min(nx - 1, i + sx), j2 = Math.min(ny - 1, j + sy);
        const v = res.plate_potential_v[i + j * nx] / Math.max(1e-9, res.voltage_v);
        const xa = -gap + 2 * gap * ((res.plate_x_mm[i] - xMin) / Math.max(1e-9, xMax - xMin));
        const xb = -gap + 2 * gap * ((res.plate_x_mm[i2] - xMin) / Math.max(1e-9, xMax - xMin));
        const ya = -yH + 2 * yH * ((res.plate_y_mm[j] - yMin) / Math.max(1e-9, yMax - yMin));
        const yb = -yH + 2 * yH * ((res.plate_y_mm[j2] - yMin) / Math.max(1e-9, yMax - yMin));
        poly3(ctx, cam, [[xa, ya, 0], [xb, ya, 0], [xb, yb, 0], [xa, yb, 0]], mix(v), undefined, 0);
      }
      // Real 3-D thick plates: left is positive, right negative.
      const charge = 0.55 + 0.45 * (liveU / Math.max(1e-9, res.voltage_v));
      slab3(ctx, cam, -gap - 2.4, -gap, -yH, yH, -zH, zH, `rgba(205,75,55,${0.55 + 0.35 * charge})`, "rgba(150,45,35,0.9)", "rgba(230,125,105,0.9)", "rgba(90,30,22,0.85)");
      slab3(ctx, cam, gap, gap + 2.4, -yH, yH, -zH, zH, `rgba(40,100,190,${0.55 + 0.35 * charge})`, "rgba(25,65,135,0.9)", "rgba(95,150,225,0.9)", "rgba(20,45,90,0.85)");
      // Field arrows in 3-D volume: three z-rows and three y-rows.
      const emag = liveU / Math.max(1e-6, 2 * gap);
      for (const zz of [-18, 0, 18]) for (const yy of [-8, 0, 8]) {
        const len = 5 + 9 * charge;
        arrow3(ctx, cam, [-gap + 2.1, yy, zz], [-gap + 2.2 + len, yy, zz], `rgba(30,45,65,${0.35 + 0.5 * charge})`, 1.25);
      }
      // Charge signs on plate faces.
      for (const zz of [-16, 0, 16]) for (const yy of [-8, 8]) {
        const p = cam([-gap - 0.1, yy, zz]); drawStageMath(ctx, "+", p[0], p[1], { size: 13, color: "#fff", align: "center", baseline: "middle" });
        const q = cam([gap + 0.1, yy, zz]); drawStageMath(ctx, "-", q[0], q[1], { size: 15, color: "#fff", align: "center", baseline: "middle" });
      }
      const lp = cam([0, -yH - 4.5, 0]);
      drawStageMath(ctx, "\\text{平行板电容器}", lp[0], lp[1], { size: 14, color: T.body, align: "center" });
      card("参数扫描 · 极板电压 U", [
        `U=${liveU.toFixed(0)}\\ \\text{V}`,
        `E\\approx U/d=${emag.toFixed(0)}\\ \\text{V/m}`,
        `C^\\prime=${res.plate_cap_pf_per_m.toFixed(2)}\\ \\text{pF/m}`,
      ]);
      return;
    }
    if (state.mode === "coax") {
      // Live parameter scan: cylindrical probe radius r moves between inner
      // and outer conductor; E(r) is read from the finite-difference curve.
      const rList = res.coax_mid_r_mm, eList = res.coax_mid_e_r_v_m;
      const frac = 0.06 + 0.88 * u;
      const idxF = frac * (rList.length - 1), i0 = Math.floor(idxF), i1 = Math.min(rList.length - 1, i0 + 1), iw = idxF - i0;
      const rNow = rList[i0] * (1 - iw) + rList[i1] * iw;
      const eNow = eList[i0] * (1 - iw) + eList[i1] * iw;
      const rIn = res.r_inner_mm, rOut = res.r_outer_mm;
      const worldR = (r: number) => 4.5 + 19 * Math.max(0, Math.min(1, (r - rIn) / Math.max(1e-9, rOut - rIn)));
      const xL = -26, xR = 26;
      const wOut = worldR(rOut), wIn = worldR(rIn), wNow = worldR(rNow);
      // Coaxial cylinders: translucent outer conductor, solid inner conductor,
      // and a glowing probe ring at the live radius r.
      cylX3(ctx, cam, xL, xR, wOut, "rgba(70,130,210,A)", "rgba(35,85,155,0.8)", 1.3, 32);
      cylX3(ctx, cam, xL, xR, wIn, "rgba(215,110,55,A)", "rgba(150,60,25,0.9)", 1.4, 24);
      // Radial field arrows on three cross-sections.
      for (const xx of [-13, 0, 13]) for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.35;
        arrow3(ctx, cam, [xx, 0.98 * wIn * Math.sin(a), 0.98 * wIn * Math.cos(a)], [xx, 0.94 * wOut * Math.sin(a), 0.94 * wOut * Math.cos(a)], "rgba(30,45,65,0.55)", 1.15);
      }
      // Probe ring circle at r = rNow and a pointer dot on it.
      const ring: Array<[number, number]> = [];
      for (let k = 0; k <= 56; k++) { const a = (k / 56) * Math.PI * 2; ring.push(cam([2, wNow * Math.sin(a), wNow * Math.cos(a)])); }
      polyline(ctx, ring, T.external, 2.0, { alpha: 0.86, dash: [5, 3] });
      const pa = -0.9;
      dot3(ctx, cam, [2, wNow * Math.sin(pa), wNow * Math.cos(pa)], 5.2, T.external, 9, T.paper);
      const rp = cam([2, wNow * Math.sin(pa), wNow * Math.cos(pa)]);
      drawStageMath(ctx, `r=${rNow.toFixed(2)}\\ \\text{mm}`, rp[0] + 10, rp[1] - 8, { size: 13, color: T.external });
      const lp = cam([0, -wOut - 4.5, 0]);
      drawStageMath(ctx, "\\text{同轴电缆}", lp[0], lp[1], { size: 14, color: T.body, align: "center" });
      card("参数扫描 · 径向位置 r", [
        `r=${rNow.toFixed(2)}\\ \\text{mm}`,
        `E_r(r)=${eNow.toFixed(1)}\\ \\text{V/m}`,
        `C^\\prime=${res.coax_cap_pf_per_m.toFixed(3)}\\ \\text{pF/m}`,
      ]);
      return;
    }
    const labels = ["plate", "coax"], num = [res.plate_cap_pf_per_m, res.coax_cap_pf_per_m], ana = [res.plate_cap_analytic_pf_per_m, res.coax_cap_analytic_pf_per_m];
    const box = plotBox(W, H, 66, 34, 24, 42);
    const ymax = Math.max(...num, ...ana) * 1.18;
    grid(ctx, box, T, 2, 4, ["", "", ""], ticks(0, ymax, 4));
    axisLabels(ctx, W, H, T, "", "C^\\prime\\,/\\,\\text{pF/m}");
    for (let i = 0; i < 2; i++) {
      const xc = box.l + ((i + 0.5) / 2) * box.w;
      const hn = (num[i] / ymax) * box.h, ha = (ana[i] / ymax) * box.h;
      ctx.fillStyle = T.speed; ctx.fillRect(xc - box.w * 0.15, box.t + box.h - hn, box.w * 0.13, hn);
      ctx.fillStyle = T.external; ctx.fillRect(xc + box.w * 0.02, box.t + box.h - ha, box.w * 0.13, ha);
      drawStageMath(ctx, labels[i], xc, box.t + box.h + 16, { size: 14, color: T.body, align: "center" });
      drawStageMath(ctx, `${num[i].toFixed(2)} / ${ana[i].toFixed(2)}`, xc, box.t + box.h - Math.max(hn, ha) - 12, { size: 13, color: T.body, align: "center" });
    }
    drawStageMath(ctx, `\\text{数值}/\\text{解析}:\\ +${(res.plate_rel_error * 100).toFixed(2)}%\\ \\text{与}\\ -${(res.coax_rel_error * 100).toFixed(2)}%`, 16, 18, { size: 13.5, color: T.body });
  },
  charts(res, state, T) {
    const jMid = Math.floor(res.plate_ny / 2);
    const xs = res.plate_x_mm;
    const phis: number[] = [], ex: number[] = [];
    for (let i = 0; i < res.plate_nx; i++) phis.push(res.plate_potential_v[i + jMid * res.plate_nx]);
    for (let i = 0; i < res.plate_nx; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(res.plate_nx - 1, i + 1);
      const dx = Math.max(1e-9, xs[i1] - xs[i0]);
      ex.push(-((phis[i1] - phis[i0]) / dx) * 1000);
    }
    const cx = xs[Math.floor(xs.length / 2)];
    return [
      { title: "平行板中线电场 $E_x$", hint: "沿极板间距方向", series: revealScan([{ x: xs, y: ex, color: T.speed, width: 1.8 }], state.frac), opts: { xLabel: "x\\,/\\,\\text{mm}", yLabel: "E_x\\,/\\,(\\text{V/m})", legend: false, markerX: cx, textSize: 15, pad: { l: 78, r: 18, t: 14, b: 50 } } },
      { title: "平行板中线电势 $\\varphi$", hint: "沿极板间距方向", series: revealScan([{ x: xs, y: phis, color: T.external, width: 1.8 }], state.frac), opts: { xLabel: "x\\,/\\,\\text{mm}", yLabel: "\\varphi\\,/\\,\\text{V}", legend: false, markerX: cx, textSize: 15, pad: { l: 78, r: 18, t: 14, b: 50 } } },
    ];
  },
  readouts(res) {
    return [
      { label: "平行板数值 $C^\\prime$", value: res.plate_cap_pf_per_m.toFixed(3), unit: "pF/m", accent: true },
      { label: "平行板解析基准", value: res.plate_cap_analytic_pf_per_m.toFixed(3), unit: "pF/m" },
      { label: "平行板相对差", value: `${(res.plate_rel_error * 100).toFixed(2)} %`, unit: "" },
      { label: "同轴数值 $C^\\prime$", value: res.coax_cap_pf_per_m.toFixed(3), unit: "pF/m" },
      { label: "同轴对数解析", value: res.coax_cap_analytic_pf_per_m.toFixed(3), unit: "pF/m" },
      { label: "同轴相对差", value: `${(res.coax_rel_error * 100).toFixed(3)} %`, unit: "" },
    ];
  },
  cursorLabel: (res, frac) => {
    const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * Math.max(0, Math.min(1, frac)));
    if (lastCapMode === "coax") {
      const r = res.coax_mid_r_mm[0] + u * (res.coax_mid_r_mm[res.coax_mid_r_mm.length - 1] - res.coax_mid_r_mm[0]);
      return `$r=${r.toFixed(2)}\\ \\text{mm}$`;
    }
    const liveU = res.voltage_v * (0.55 + 0.55 * u);
    return `$U=${liveU.toFixed(0)}\\ \\text{V}$`;
  },
};
