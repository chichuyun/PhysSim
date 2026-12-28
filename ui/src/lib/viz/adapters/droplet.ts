import { runModel } from "../../models";
import type { DropletResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawMath } from "../mathText";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
export const dropletAdapter: ViewAdapter<DropletResult> = {
  duration: 4.0, defaultMode: "trajectory",
  modes: [{ id: "trajectory", label: "减速偏转轨迹" }, { id: "force", label: "受力竞争" }],
  run: (p) => runModel("droplet", { voltage_v: p.voltage_v, gap_mm: p.gap_mm, plate_length_mm: p.plate_length_mm, drift_mm: p.drift_mm, speed_m_s: p.speed_m_s, radius_um: p.radius_um, charge_fc: p.charge_fc }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 68, 34, 24, 42);
    if (state.mode === "force") {
      const fy = res.electric_force_n, fg = res.gravity_n, fnet = fy - fg;
      const vmax = Math.max(Math.abs(fy), Math.abs(fg), Math.abs(fnet)) * 1.15 || 1;
      const mid = box.l + box.w * 0.42;
      polyline(ctx, [[box.l, box.t + box.h / 2], [box.l + box.w, box.t + box.h / 2]], T.muted, 1.0);
      for (const [i, val, label, col] of [[0, fy, "qE", T.error], [1, -fg, "mg", T.speed], [2, fnet, "F_y", T.external]] as Array<[number, number, string, string]>) {
        const len = (Math.abs(val) / vmax) * box.w * 0.38;
        const y = box.t + 24 + i * (box.h / 3.2);
        const x1 = mid + (val >= 0 ? len : -len);
        polyline(ctx, [[mid, y], [x1, y]], col, 4.0);
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x1 + (val >= 0 ? 7 : -7), y); ctx.lineTo(x1, y - 5); ctx.lineTo(x1, y + 5); ctx.closePath(); ctx.fill();
        drawMath(ctx, `${label}=${sciLabel(val, 2)}\\,\\mathrm{N}`, box.l + 8, y - 10, { size: 13.5, color: col });
      }
      drawMath(ctx, `a_y=${res.accel_m_s2.toFixed(2)}\\,\\mathrm{m/s^2}`, mid, box.t + box.h - 6, { size: 15, color: T.body, align: "center" });
      drawMath(ctx, `\\text{平衡电压 }U_{\\rm eq}=mgd/q=${res.neutralizing_voltage_v.toFixed(2)}\\,\\mathrm{V}`, box.l, box.t - 8, { size: 13.5, color: T.body });
      return;
    }
    const xmax = res.plate_length_mm + res.drift_mm, half = res.gap_mm / 2;
    let ymin = -half, ymax = half; for (const y of res.y_mm) { ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); }
    const pa = Math.max(Math.abs(ymin), Math.abs(ymax)) * 1.15 || half * 1.2;
    grid(ctx, box, T, 4, 4, ticks(0, xmax, 4), ticks(-pa, pa, 4));
    axisLabels(ctx, W, H, T, "x\\,/\\,\\mathrm{mm}", "y\\,/\\,\\mathrm{mm}");
    const px = (x: number) => box.l + (x / xmax) * box.w, py = (y: number) => box.t + (1 - (y + pa) / (2 * pa)) * box.h;
    const plateEnd = px(res.plate_length_mm);
    polyline(ctx, [[box.l, py(half)], [plateEnd, py(half)]], T.muted, 3.0);
    polyline(ctx, [[box.l, py(-half)], [plateEnd, py(-half)]], T.muted, 3.0);
    const idx = indexAt(res.x_mm.length, state.frac);
    const pts: Array<[number, number]> = []; for (let i = 0; i <= idx; i++) pts.push([px(res.x_mm[i]), py(res.y_mm[i])]);
    polyline(ctx, pts, T.speed, 2.2);
    dot(ctx, pts[pts.length - 1][0], pts[pts.length - 1][1], 4.5, T.external, T.paper);
    drawMath(ctx, `t=${(res.total_time_s * state.frac * 1000).toFixed(1)}\\,\\mathrm{ms}`, 16, 18, { size: 14, color: T.body });
    if (res.hits_plate) drawMath(ctx, res.hit_side > 0 ? "\\text{撞击上极板}" : "\\text{撞击下极板}", W - 18, 18, { size: 14, color: T.error, align: "right" });
    else drawMath(ctx, `\\text{屏幕 }y=${(res.screen_y_mm ?? 0).toFixed(2)}\\,\\mathrm{mm}`, W - 18, 18, { size: 14, color: T.speed, align: "right" });
  },
  charts(res, state, T) {
    const idx = indexAt(res.x_mm.length, state.frac);
    return [
      { title: "液滴偏转轨迹", series: [{ x: res.x_mm, y: res.y_mm, color: T.speed, width: 1.8 }], opts: { xLabel: "x\\,/\\,\\mathrm{mm}", yLabel: "y\\,/\\,\\mathrm{mm}", legend: false, markerX: res.x_mm[idx], markerY: res.y_mm[idx] } },
      { title: "水平位置随时间", series: [{ x: res.time_s.map((v) => v * 1000), y: res.x_mm, color: T.external, width: 1.7 }], opts: { xLabel: "t\\,/\\,\\mathrm{ms}", yLabel: "x\\,/\\,\\mathrm{mm}", legend: false, markerX: res.time_s[idx] * 1000 } },
    ];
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
  cursorLabel: (res, frac) => `$t = ${(res.total_time_s * frac * 1000).toFixed(2)}\\ \\mathrm{ms}$`,
};
