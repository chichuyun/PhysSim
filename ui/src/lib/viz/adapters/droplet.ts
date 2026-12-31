import { runModel } from "../../models";
import type { DropletResult } from "../../models/types";
import { sciLabel, sciTex } from "../sci";
import { revealSeries } from "../chart";
import { drawStageMath } from "../mathText";
import { arrow, axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
import { cam3, slab3, arrow3, dot3, groundGrid3, line3 } from "./spin3d";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
export const dropletAdapter: ViewAdapter<DropletResult> = {
  duration: 4.0, defaultMode: "trajectory",
  modes: [],
  run: (p) => runModel("droplet", { voltage_v: p.voltage_v, gap_mm: p.gap_mm, plate_length_mm: p.plate_length_mm, drift_mm: p.drift_mm, speed_m_s: p.speed_m_s, radius_um: p.radius_um, charge_fc: p.charge_fc }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 68, 34, 24, 42);
    if (state.mode === "force") {
      const fy = res.electric_force_n, fg = res.gravity_n, fnet = fy - fg;
      const vmax = Math.max(Math.abs(fy), Math.abs(fg), Math.abs(fnet)) * 1.15 || 1;
      const mid = box.l + box.w * 0.42;
      polyline(ctx, [[box.l, box.t + box.h / 2], [box.l + box.w, box.t + box.h / 2]], T.muted, 1.0);
      for (const [i, val, label, col] of [[0, fy, "\\vec{F}_E", T.error], [1, -fg, "m\\vec g", T.speed], [2, fnet, "\\vec{F}_y", T.external]] as Array<[number, number, string, string]>) {
        const len = (Math.abs(val) / vmax) * box.w * 0.38;
        const y = box.t + 78 + i * (box.h / 3.4);
        const x1 = mid + (val >= 0 ? len : -len);
        arrow(ctx, mid, y, x1, y, col, 4.4);
        drawStageMath(ctx, `${label}=${sciTex(val, 2)}\\,\\text{N}`, box.l + 8, y - 14, { size: 18, color: col });
      }
      drawStageMath(ctx, `a_y=${res.accel_m_s2.toFixed(2)}\\,\\text{m/s}^{2}`, mid, box.t + box.h - 6, { size: 15, color: T.body, align: "center" });
      drawStageMath(ctx, `\\text{平衡电压 }U_{\\rm eq}=mgd/q=${res.neutralizing_voltage_v.toFixed(2)}\\,\\text{V}`, box.l, box.t - 8, { size: 13.5, color: T.body });
      return;
    }
    // True 3-D parallel-plate deflector with a live scan of the plate voltage.
    const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * Math.max(0, Math.min(1, state.frac)));
    const Unow = res.voltage_v * (0.35 + 0.9 * u);
    const denom = res.voltage_v - res.neutralizing_voltage_v;
    const ratio = Math.abs(denom) > 1e-6 ? (Unow - res.neutralizing_voltage_v) / denom : 1;
    const xTot = Math.max(1e-6, res.plate_length_mm + res.drift_mm);
    const k = 58 / xTot, XW = 29, xPlateEnd = -XW + res.plate_length_mm * k;
    const halfGapW = Math.max(1.5, res.gap_mm * 0.5 * k);
    const ZW = Math.min(11, Math.max(4.5, res.plate_length_mm * k * 0.26));
    const cam = cam3([26, 15, -82], [0, -0.5, 0], Math.min(W * 1.24, H * 1.72), W, H);
    const yFloor = -halfGapW - 5.2;
    groundGrid3(ctx, cam, yFloor, -XW - 2, XW + 2, -ZW - 4, ZW + 4, 9, 5);
    // Upper and lower conducting plates with real thickness.
    const pT = 1.1;
    slab3(ctx, cam, -XW, xPlateEnd, halfGapW, halfGapW + pT, -ZW, ZW, "rgba(215,110,70,0.55)", "rgba(165,70,40,0.65)", "rgba(245,170,130,0.65)", "rgba(140,55,30,0.9)");
    slab3(ctx, cam, -XW, xPlateEnd, -halfGapW - pT, -halfGapW, -ZW, ZW, "rgba(65,120,200,0.55)", "rgba(40,80,150,0.65)", "rgba(125,165,230,0.65)", "rgba(30,60,115,0.9)");
    // Uniform field arrows in the gap.
    const eNorm = Math.min(1.2, Unow / Math.max(1e-6, res.voltage_v));
    for (let ix = 0; ix < 5; ix++) {
      const xw = -XW + (ix + 0.5) * (res.plate_length_mm * k) / 5;
      for (const zz of [-ZW * 0.45, ZW * 0.45]) {
        arrow3(ctx, cam, [xw, halfGapW * 0.86, zz], [xw, -halfGapW * 0.86, zz], `rgba(30,45,65,${0.22 + 0.42 * Math.min(1, eNorm)})`, 1.15);
      }
    }
    // Translucent screen at the right end.
    slab3(ctx, cam, XW, XW + 1.2, yFloor, halfGapW + 5.5, -ZW - 1.5, ZW + 1.5, "rgba(210,220,235,0.30)", "rgba(165,180,200,0.38)", "rgba(230,238,248,0.32)", "rgba(120,135,155,0.55)");
    // Live trajectory: y scales linearly with (U - U_eq).
    const path: Array<[number, number, number]> = [];
    let hit = false, hitP: [number, number, number] | null = null;
    for (let i = 0; i < res.x_mm.length; i++) {
      const yy = res.y_mm[i] * ratio;
      const xw = -XW + res.x_mm[i] * k;
      const yw = yy * k;
      if (res.x_mm[i] <= res.plate_length_mm + 1e-6 && Math.abs(yy) >= res.gap_mm * 0.5) {
        hit = true; hitP = [xw, Math.sign(yy) * halfGapW, 0]; break;
      }
      path.push([xw, yw, 0]);
    }
    if (!hit) {
      // Smooth final point to the screen.
      const last = path[path.length - 1];
      path.push([XW, last ? last[1] : 0, 0]);
    }
    if (path.length > 1) line3(ctx, cam, path[0], path[path.length - 1], "rgba(31,119,180,0.16)", 6);
    if (path.length > 1) {
      ctx.save(); ctx.beginPath();
      const q0 = cam(path[0]); ctx.moveTo(q0[0], q0[1]);
      for (let i = 1; i < path.length; i++) { const q = cam(path[i]); ctx.lineTo(q[0], q[1]); }
      ctx.strokeStyle = T.speed; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(); ctx.restore();
    }
    // Glowing droplet at the current end / impact point.
    const endPt = hit && hitP ? hitP : path[path.length - 1];
    if (endPt) {
      dot3(ctx, cam, endPt, 5.4, hit ? T.error : T.external, 12, T.paper);
      if (hit) {
        const ip = cam(endPt); drawStageMath(ctx, "\\text{撞击极板}", ip[0] + 12, ip[1] - 10, { size: 13, color: T.error });
      }
    }
    // Source nozzle on the left.
    line3(ctx, cam, [-XW - 3, 0, 0], [-XW, 0, 0], T.muted, 2.4);
    const startP = cam(path[0] ?? [-XW, 0, 0]);
    drawStageMath(ctx, "\\text{液滴}", startP[0] + 2, startP[1] - 15, { size: 12.5, color: T.body, align: "left" });
    // Live parameter card.
    const aLive = (res.electric_force_n * (Unow / Math.max(1e-6, res.voltage_v)) - res.gravity_n) / Math.max(1e-15, res.mass_kg);
    const lastY = path.length ? path[path.length - 1][1] / k : 0;
    const lines = [
      `U=${Unow.toFixed(1)}\\ \\text{V},\\quad E=${(Unow / Math.max(1e-6, res.gap_mm) * 1000).toFixed(0)}\\ \\text{V/m}`,
      `a_y=${aLive.toFixed(2)}\\ \\text{m/s}^2`,
      hit ? `\\text{撞击极板 }(U_{\\rm eq}=${res.neutralizing_voltage_v.toFixed(1)}\\ \\text{V})` : `y_{\\text{screen}}=${(res.screen_y_mm != null ? res.screen_y_mm * ratio : lastY).toFixed(2)}\\ \\text{mm}`,
      `F_E=${sciLabel(res.electric_force_n * (Unow / Math.max(1e-6, res.voltage_v)), 2)}\\,\\text{N}\\quad mg=${sciLabel(res.gravity_n, 2)}\\,\\text{N}`,
      `F_{\\text{net}}=${sciLabel(res.electric_force_n * (Unow / Math.max(1e-6, res.voltage_v)) - res.gravity_n, 2)}\\,\\text{N}`,
    ];
    const cw = 366, ch = 26 + lines.length * 21 + 8;
    ctx.save(); ctx.fillStyle = "rgba(255,255,255,0.86)";
    ctx.beginPath(); ctx.roundRect(14, 12, cw, ch, 9); ctx.fill(); ctx.restore();
    drawStageMath(ctx, "\\text{参数扫描 · 偏转电压 }U", 26, 28, { size: 13, color: T.ink, baseline: "middle" });
    for (let i = 0; i < lines.length; i++) drawStageMath(ctx, lines[i], 26, 50 + i * 21, { size: 12.5, color: i === 1 ? T.external : (hit && i === 2 ? T.error : T.body), baseline: "middle" });
    drawStageMath(ctx, "\\text{平行板偏转场}", W / 2, H - 12, { size: 13, color: T.muted, align: "center" });
  },
  charts(res, state, T) {
    const frac = Math.max(0, Math.min(1, state?.frac ?? 0));
    const uScan = 0.5 - 0.5 * Math.cos(2 * Math.PI * frac);
    const Unow = (res.voltage_v ?? 0) * (0.35 + 0.9 * uScan);
    const den = (res.voltage_v ?? 0) - (res.neutralizing_voltage_v ?? 0);
    const ratio = Math.abs(den) > 1e-6 ? (Unow - (res.neutralizing_voltage_v ?? 0)) / den : 1;
    const xs: number[] = res.x_mm ?? [0, 1], ys: number[] = res.y_mm ?? [0, 0];
    const xTot = Math.max(1e-6, res.plate_length_mm ?? 60) + Math.max(0, res.drift_mm ?? 40);
    const scaled = ys.map((v: number) => (v ?? 0) * ratio);
    const yMax = Math.max(1.2, ...scaled.map((v: number) => Math.abs(v))) * 1.15;
    const u = (frac * 1.25) % 1;
    const i1 = Math.min(xs.length - 1, Math.max(1, Math.ceil(u * (xs.length - 1))));
    const series: any[] = [
      { x: xs, y: scaled, color: T.speed, width: 1.8, dash: true, alpha: 0.32 },
      { x: xs.slice(0, i1 + 1), y: scaled.slice(0, i1 + 1), color: T.speed, width: 1.8 },
    ];
    return [{
      title: "液滴偏转轨迹", hint: "按电压扫描的偏转轨迹",
      series,
      opts: { xLabel: "x\\,/\\,\\text{mm}", yLabel: "y\\,/\\,\\text{mm}", legend: false, xMin: 0, xMax: xTot, yMin: -yMax, yMax, markerX: xs[i1], textSize: 15, pad: { l: 58, r: 16, t: 10, b: 42 } },
    }] as any;
  },
  readouts(res) {
    return [
      { label: "屏幕偏转", value: res.hits_plate ? "撞击极板" : `${(res.screen_y_mm ?? 0).toFixed(2)}`, unit: res.hits_plate ? "" : "mm", accent: true },
      { label: "出射偏转", value: res.hits_plate ? "未出射" : res.exit_y_mm.toFixed(3), unit: res.hits_plate ? "" : "mm" },
      { label: "竖直加速度", value: res.accel_m_s2.toFixed(3), unit: "m/s²" },
      { label: "电场力", value: sciLabel(res.electric_force_n, 2), unit: "N" },
      { label: "重力", value: sciLabel(res.gravity_n, 2), unit: "N" },
      { label: "平衡电压", value: res.neutralizing_voltage_v.toFixed(2), unit: "V" },
    ];
  },
  cursorLabel: (res, frac) => { const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * Math.max(0, Math.min(1, frac))); const U = res.voltage_v * (0.35 + 0.9 * u); return `$U=${U.toFixed(1)}\\ \\text{V}$`; },
};
