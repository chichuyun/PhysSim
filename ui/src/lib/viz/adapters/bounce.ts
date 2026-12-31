import { runModel } from "../../models";
import type { BounceResult } from "../../models/types";
import {
  axisLabels,
  bounds,
  dot,
  grid,
  indexAt,
  niceTick,
  plotBox,
  polyline,
  type ChartSpec,
  type ViewAdapter,
} from "../stage";
import type { VizTheme } from "../theme";
import { niceAxis } from "../axisTicks";

function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}

/**
 * Time at which the ball reaches the apex that produced each bounce height.
 * Entry k is the maximum of y(t) between bounce k and bounce k+1 (the last
 * entry uses the remainder of the flight).
 */
export function bounceApexTimes(res: BounceResult): number[] {
  const times: number[] = [];
  const count = res.bounce_heights.length;
  let i = 0;
  for (let k = 0; k < count; k++) {
    const start = res.bounce_t[k] ?? 0;
    const end = k + 1 < res.bounce_t.length ? res.bounce_t[k + 1] : res.flight_time;
    while (i < res.t.length && res.t[i] < start - 1e-9) i++;
    let best = i;
    let bestY = -Infinity;
    for (let j = i; j < res.t.length && res.t[j] <= end + 1e-9; j++) {
      if (res.y[j] > bestY) {
        bestY = res.y[j];
        best = j;
      }
    }
    times.push(res.t[best] ?? start);
  }
  return times;
}

const G = 9.80665;

/** Speed magnitude and force-based acceleration magnitude at every sample. */
export function bounceKinematics(res: BounceResult): { speed: number[]; accel: number[] } {
  const k = Number.isFinite(res.k) ? res.k : 0;
  const speed: number[] = [];
  const accel: number[] = [];
  for (let i = 0; i < res.t.length; i++) {
    const vx = res.vx[i] ?? 0;
    const vy = res.vy[i] ?? 0;
    const sp = Math.hypot(vx, vy);
    speed.push(sp);
    const ax = -k * sp * vx;
    const ay = -G - k * sp * vy;
    accel.push(Math.hypot(ax, ay));
  }
  return { speed, accel };
}

/**
 * Linked charts follow the animation cursor. Each complete curve stays
 * visible as a thick translucent background in the series colour while a thin
 * solid line draws on top up to the current time. The scatter of bounce
 * heights shows the full run faintly and brings one solid point forward each
 * time the ball actually reaches the corresponding apex.
 */
export function bounceCharts(res: BounceResult, frac: number, T: VizTheme): [ChartSpec, ChartSpec, ChartSpec] {
  const n = res.t.length;
  const idx = indexAt(n, frac);
  const upto = Math.min(n, Math.max(2, idx + 1));
  const tNow = res.t[idx] ?? 0;
  const { speed, accel } = bounceKinematics(res);
  const [vLo, vHi] = bounds([0, ...speed], 0.08);
  const [aLo, aHi] = bounds(accel, 0.08);
  const apex = bounceApexTimes(res);
  const shown = apex.filter((t) => t <= tNow + 1e-9).length;
  const heights = res.bounce_heights.slice(0, shown);
  const [hLo, hHi] = bounds(res.bounce_heights, 0.08);
  const tMax = res.t[n - 1] ?? res.flight_time;
  return [
    {
      title: "加速度 - 时间",
      hint: "显示至当前时刻的演化曲线",
      series: [
        { x: res.t, y: accel, color: T.energy, width: 4, alpha: 0.2 },
        { x: res.t.slice(0, upto), y: accel.slice(0, upto), color: T.energy, width: 1.6 },
      ],
      opts: {
        xLabel: "t\\,/\\,\\text{s}",
        yLabel: "a\\,/\\,\\text{m/s}^2",
        legend: false,
        xMin: 0,
        xMax: tMax,
        yMin: aLo,
        yMax: aHi,
        markerX: tNow,
        pad: { l: 78 },
      },
    },
    {
      title: "速度 - 时间",
      hint: "显示至当前时刻的演化曲线",
      series: [
        { x: res.t, y: speed, color: T.speed, width: 4, alpha: 0.2 },
        { x: res.t.slice(0, upto), y: speed.slice(0, upto), color: T.speed, width: 1.6 },
      ],
      opts: {
        xLabel: "t\\,/\\,\\text{s}",
        yLabel: "v\\,/\\,\\text{m/s}",
        legend: false,
        xMin: 0,
        xMax: tMax,
        yMin: vLo,
        yMax: vHi,
        markerX: tNow,
        pad: { l: 78 },
      },
    },
    {
      title: "每次弹起的最高点",
      hint: "按弹起时刻逐点显示",
      series: [
        {
          x: res.bounce_heights.map((_, i) => i + 1),
          y: res.bounce_heights,
          color: T.external,
          width: 2.6,
          points: true,
          pointSize: 4.6,
          alpha: 0.2,
        },
        {
          x: heights.map((_, i) => i + 1),
          y: heights,
          color: T.external,
          width: 1.2,
          points: true,
          label: "$h_n$",
        },
      ],
      opts: {
        xLabel: "\\text{弹起序号 }n",
        yLabel: "h_n\\,/\\,\\text{m}",
        legend: false,
        xMin: 1,
        xMax: Math.max(2, res.bounce_heights.length),
        yMin: hLo,
        yMax: hHi,
        pad: { l: 78 },
      },
    },
  ];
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
    const box = plotBox(W, H, 86, 18, 18, 54);
    const ax = niceAxis(0, Math.max(res.range * 1.06, 1), 4, { min: 0 });
    const ay = niceAxis(0, Math.max(...res.y, 0.05) * 1.15, 4, { min: 0 });
    const maxX = ax.max, maxY = ay.max;
    grid(ctx, box, T, ax.ticks.length - 1, ay.ticks.length - 1, ax.ticks.map(niceTick), ay.ticks.map(niceTick));
    axisLabels(ctx, W, H, T, "\\text{水平位移 }x\\,/\\,\\text{m}", "\\text{高度 }y\\,/\\,\\text{m}");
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
  charts: (res, state, T) => bounceCharts(res, state.frac, T),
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
  cursorLabel: (res, frac) => `$t = ${(res.flight_time * frac).toFixed(2)}\\ \\text{s}$`,
};
