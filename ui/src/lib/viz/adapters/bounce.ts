import { runModel } from "../../models";
import type { BounceResult } from "../../models/types";
import { axisLabels, dot, grid, indexAt, niceTick, plotBox, polyline, type ViewAdapter } from "../stage";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

export const bounceAdapter: ViewAdapter<BounceResult> = {
  duration: 3.4,
  run: (p) =>
    runModel("bounce", {
      h0: p.h0,
      vx0: p.vx0,
      restitution: p.restitution,
      k: p.k,
      tangential_loss: p.tangential_loss,
    }),
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, W, H);
    const box = plotBox(W, H, 50, 18, 18, 34);
    const maxX = Math.max(res.range * 1.06, 1);
    const maxY = Math.max(...res.y, 0.05) * 1.15;
    grid(ctx, box, T, 5, 4, ticks(0, maxX, 5), ticks(0, maxY, 4));
    axisLabels(ctx, W, H, T, "\\text{水平位移 }x\\,/\\,\\mathrm{m}", "\\text{高度 }y\\,/\\,\\mathrm{m}");
    const sx = (x: number) => box.l + (x / maxX) * box.w;
    const sy = (y: number) => box.t + (1 - y / maxY) * box.h;
    // table surface
    ctx.save();
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(box.l, sy(0));
    ctx.lineTo(box.l + box.w, sy(0));
    ctx.stroke();
    ctx.restore();
    const n = res.t.length;
    const idx = indexAt(n, state.frac);
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= idx; i++) pts.push([sx(res.x[i]), sy(res.y[i])]);
    const all: Array<[number, number]> = res.t.map((_, i) => [sx(res.x[i]), sy(res.y[i])] as [number, number]);
    polyline(ctx, all, T.speed, 1.6, { alpha: 0.16 });
    polyline(ctx, pts, T.speed, 2.0);
    // bounce markers reached so far
    const tNow = res.t[idx];
    for (let b = 0; b < res.bounce_t.length; b++) {
      if (res.bounce_t[b] > tNow + 1e-9) break;
      dot(ctx, sx(res.bounce_x[b]), sy(0), 3.2, T.external);
    }
    dot(ctx, sx(res.x[idx]), sy(res.y[idx]), 6.5, T.external, T.paper);
  },
  charts: (res, state, T) => {
    const idx = indexAt(res.t.length, state.frac);
    const hs = res.bounce_heights.map((v, i) => ({ n: i + 1, h: v }));
    return [
      {
        title: "高度 — 时间",
        series: [{ x: res.t, y: res.y, color: T.speed, width: 1.6 }],
        opts: { xLabel: "t\\,/\\,\\mathrm{s}", yLabel: "y\\,/\\,\\mathrm{m}", legend: false, markerX: res.t[idx] },
      },
      {
        title: "每次弹起的最高点",
        series: [
          {
            x: hs.map((p) => p.n),
            y: hs.map((p) => p.h),
            color: T.external,
            width: 1.2,
            points: true,
            label: "h_n",
          },
        ],
        opts: { xLabel: "\\text{弹起序号 }n", yLabel: "h_n\\,/\\,\\mathrm{m}", legend: false },
      },
    ];
  },
  readouts: (res, state) => {
    const i = indexAt(res.t.length, state.frac);
    return [
      { label: "碰撞次数", value: String(res.n_bounces), unit: "次", accent: true },
      { label: "$x$", value: res.x[i].toFixed(2), unit: "m" },
      { label: "$y$", value: res.y[i].toFixed(3), unit: "m" },
      { label: "速率", value: Math.hypot(res.vx[i], res.vy[i]).toFixed(2), unit: "m/s" },
      { label: "总射程", value: res.range.toFixed(2), unit: "m" },
      { label: "总飞行时间", value: res.flight_time.toFixed(2), unit: "s" },
    ];
  },
  cursorLabel: (res, frac) => `$t = ${(res.flight_time * frac).toFixed(2)}\\ \\mathrm{s}$`,
};
