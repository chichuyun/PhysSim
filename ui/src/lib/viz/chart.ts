import { drawMath, mathTextWidth } from "./mathText";
import { fitCanvas, getTheme } from "./theme";
import { sciTex } from "./sci";
import { axisStep, niceAxis, tickValues, type NiceAxis } from "./axisTicks";

export interface LineSeries {
  x: number[];
  y: number[];
  color?: string;
  width?: number;
  dash?: boolean;
  label?: string;
  points?: boolean;
  /** Scatter marker radius in CSS pixels; defaults to 2.6. */
  pointSize?: number;
  alpha?: number;
  /** Optional translucent fill between the curve and the plot baseline. */
  fill?: string;
}

export interface ChartOptions {
  xLabel?: string;
  yLabel?: string;
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  logY?: boolean;
  markerX?: number;
  markerY?: number;
  zeroLine?: boolean;
  legend?: boolean;
  /** Legend placement inside the plot: top-left (default), bottom-right, or left-middle. */
  legendPos?: "tl" | "tr" | "br" | "lm" | "rm";
  /** Force the plotting rectangle to be square so x and y units have equal pixel length. */
  equalAxis?: boolean;
  tickCount?: number;
  /** Fixed tick spacing for continuous axes. */
  xStep?: number;
  yStep?: number;
  /** Explicit tick positions (used for exact requested axis labels). */
  xTicks?: number[];
  yTicks?: number[];
  /** Uniform text size for ticks, axis labels and legend (defaults per element). */
  textSize?: number;
  /** Relative scale for the rotated y-axis label (default 1). */
  yLabelScale?: number;
  /** Relative scale for the in-plot legend (default 1). */
  legendScale?: number;
  integerTicks?: boolean;
  maxTicks?: number;
  pad?: { l?: number; r?: number; t?: number; b?: number };
  xFormat?: (v: number) => string;
  yFormat?: (v: number) => string;
}

/** Opacity of the complete "ghost" curve drawn behind the growing solid line. */
export const REVEAL_GHOST_ALPHA = 0.5;

/**
 * Standard reveal for a linked chart: keep every complete series as a thicker
 * translucent background curve of the same colour, and put the solid prefix
 * (first `upto` samples) of every series on top. Ghost entries carry no label
 * so the existing legend lists only the live curves in their original order.
 */
export function ghostSeries(series: LineSeries[]): LineSeries[] {
  return series.map((s) => ({
    ...s,
    label: undefined,
    width: Math.max(2.4, (s.width ?? 1.8) * 2.2),
    alpha: REVEAL_GHOST_ALPHA,
    pointSize: s.points ? Math.max(3.6, (s.pointSize ?? 2.6) * 1.75) : s.pointSize,
  }));
}

export function revealSeries(series: LineSeries[], upto: number): LineSeries[] {
  const count = Math.max(0, Math.floor(upto));
  const ghosts = ghostSeries(series);
  const lives = series.map((s) => ({
    ...s,
    x: s.x.slice(0, count),
    y: s.y.slice(0, count),
  }));
  return [...ghosts, ...lives];
}

/** Progressive reveal for a parameter-scan curve driven by playback progress. */
export function revealScan(series: LineSeries[], frac: number, minVisible = 2): LineSeries[] {
  const n = Math.max(0, ...series.map((s) => s.x.length));
  if (n === 0) return revealSeries(series, 0);
  const f = Math.max(0, Math.min(1, Number.isFinite(frac) ? frac : 1));
  const upto = Math.max(Math.min(minVisible, n), Math.floor(f * (n - 1)) + 1);
  return revealSeries(series, upto);
}

function niceStep(range: number, count: number): number {
  return axisStep(range, count);
}

/** Integer-only axis: pick a clean integer step with at most maxTicks intervals. */
export function niceIntegerAxis(span: number, maxTicks: number): { step: number; count: number } {
  const raw = Math.max(1e-9, span) / Math.max(2, maxTicks);
  const mag = 10 ** Math.floor(Math.log10(Math.max(1, raw)));
  for (const m of [1, 2, 5, 10]) {
    const step = m * mag;
    if (!Number.isInteger(step) || step <= 0) continue;
    const count = Math.max(2, Math.ceil(span / step));
    if (count <= maxTicks) return { step, count };
  }
  const step = Math.max(1, Math.ceil(span / maxTicks));
  return { step, count: Math.max(2, Math.ceil(span / step)) };
}

function fmt(v: number, step: number): string {
  const digits = Math.max(0, Math.min(4, Math.ceil(-Math.log10(step))));
  // A tick computed from a padded range can land at 1e-6 instead of exactly
  // zero when the range is nearly symmetric; print it as the zero tick.
  if (Math.abs(v) <= Math.max(1e-12, step * 1e-4)) return (0).toFixed(digits);
  if (Math.abs(v) >= 1e4 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3)) return sciTex(v);
  return v.toFixed(digits);
}

/** Lightweight canvas line chart used by all M1.2 linked views. */
export function drawLineChart(canvas: HTMLCanvasElement, series: LineSeries[], opts: ChartOptions = {}): void {
  const fit = fitCanvas(canvas);
  if (!fit) return;
  const { w, h, ctx } = fit;
  const T = getTheme();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(canvas.width / w, canvas.height / h);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = T.surface;
  ctx.fillRect(0, 0, w, h);

  // A scatter series needs only one point to be meaningful; line series still
  // need at least two so the "waiting for data" state does not flash a dot.
  const used = series.filter((s) => s.x.length > 0 && s.y.length === s.x.length && (s.x.length > 1 || s.points));
  if (!used.length) {
    ctx.fillStyle = T.muted;
    ctx.font = `${opts.textSize ?? 21}px ${T.fontSong}`;
    ctx.fillText("等待数据...", 16, 32);
    return;
  }
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  for (const s of used) {
    for (let i = 0; i < s.x.length; i++) {
      if (!Number.isFinite(s.x[i]) || !Number.isFinite(s.y[i])) continue;
      xMin = Math.min(xMin, s.x[i]);
      xMax = Math.max(xMax, s.x[i]);
      yMin = Math.min(yMin, s.y[i]);
      yMax = Math.max(yMax, s.y[i]);
    }
  }
  if (!Number.isFinite(xMin) || !Number.isFinite(yMin)) return;
  const logY = Boolean(opts.logY);
  if (xMax - xMin < 1e-12) xMax = xMin + 1;
  if (!logY && yMax - yMin < 1e-12) { yMax += 1; yMin -= 1; }
  if (logY) {
    if (opts.yMin === undefined) yMin = Math.max(1e-12, yMin * 0.7);
    if (opts.yMax === undefined) yMax = Math.max(yMax * 1.4, yMin * 10);
  }
  const customX = opts.xTicks && opts.xTicks.length ? opts.xTicks : null;
  const customY = opts.yTicks && opts.yTicks.length ? opts.yTicks : null;
  const maxTicks = Math.max(2, opts.maxTicks ?? 6);
  let xAxis: NiceAxis | null = null, yAxis: NiceAxis | null = null;
  if (logY) {
    if (customX) {
      xMin = opts.xMin ?? Math.min(...customX); xMax = opts.xMax ?? Math.max(...customX);
      xAxis = { min: xMin, max: xMax, step: opts.xStep ?? 1, ticks: customX };
    } else {
      xAxis = niceAxis(xMin, xMax, Math.max(2, opts.tickCount ?? 4), { min: opts.xMin, max: opts.xMax, step: opts.xStep });
      xMin = xAxis.min; xMax = xAxis.max;
    }
    yMin = opts.yMin ?? yMin; yMax = opts.yMax ?? yMax;
  } else if (opts.integerTicks && !customX && !customY) {
    const x0 = opts.xMin ?? xMin, x1 = opts.xMax ?? xMax;
    const xi = niceIntegerAxis(x1 - x0, maxTicks);
    const xlo = Math.floor(x0 / xi.step) * xi.step, xhi = xlo + Math.ceil((x1 - xlo) / xi.step) * xi.step;
    const y0 = opts.yMin ?? yMin, y1 = opts.yMax ?? yMax;
    const yi = niceIntegerAxis(y1 - y0, maxTicks);
    const ylo = Math.floor(y0 / yi.step) * yi.step, yhi = ylo + Math.ceil((y1 - ylo) / yi.step) * yi.step;
    xAxis = { min: xlo, max: xhi, step: xi.step, ticks: tickValues(xlo, xhi, xi.step) };
    yAxis = { min: ylo, max: yhi, step: yi.step, ticks: tickValues(ylo, yhi, yi.step) };
    xMin = xlo; xMax = xhi; yMin = ylo; yMax = yhi;
  } else {
    if (customX) {
      xMin = opts.xMin ?? Math.min(...customX); xMax = opts.xMax ?? Math.max(...customX);
      xAxis = { min: xMin, max: xMax, step: opts.xStep ?? 1, ticks: customX };
    } else {
      xAxis = niceAxis(xMin, xMax, Math.max(2, opts.tickCount ?? 4), { min: opts.xMin, max: opts.xMax, step: opts.xStep });
      xMin = xAxis.min; xMax = xAxis.max;
    }
    if (customY) {
      yMin = opts.yMin ?? Math.min(...customY); yMax = opts.yMax ?? Math.max(...customY);
      yAxis = { min: yMin, max: yMax, step: opts.yStep ?? 1, ticks: customY };
    } else {
      yAxis = niceAxis(yMin, yMax, 4, { min: opts.yMin, max: opts.yMax, step: opts.yStep });
      yMin = yAxis.min; yMax = yAxis.max;
    }
  }
  const pad = { l: 112, r: 18, t: 16, b: 62, ...(opts.pad ?? {}) };
  // True equal-axis: both axes share the same span and the same pixel scale,
  // so a circle in data space is rendered as a circle (not an ellipse).
  if (opts.equalAxis && !logY) {
    const xc = (xMin + xMax) / 2, yc = (yMin + yMax) / 2;
    const span = Math.max(xMax - xMin, yMax - yMin);
    xMin = xc - span / 2; xMax = xc + span / 2;
    yMin = yc - span / 2; yMax = yc + span / 2;
  }
  let pw = Math.max(20, w - pad.l - pad.r);
  let ph = Math.max(20, h - pad.t - pad.b);
  if (opts.equalAxis) {
    const side = Math.min(pw, ph);
    pad.l += (pw - side) / 2; pad.t += (ph - side) / 2;
    pw = side; ph = side;
  }
  const tickSize = opts.textSize ?? 19.5;
  const axisLabelSize = opts.textSize ?? 21.75;
  const yLabelSize = axisLabelSize * (opts.yLabelScale ?? 1);
  const legendSize = (opts.textSize ?? 20.25) * (opts.legendScale ?? 1);
  const tx = (x: number) => pad.l + ((x - xMin) / (xMax - xMin)) * pw;
  const ty = (y: number) => {
    if (logY) {
      const lo = Math.log10(Math.max(1e-15, yMin));
      const hi = Math.log10(Math.max(1e-14, yMax));
      return pad.t + (1 - (Math.log10(Math.max(1e-15, y)) - lo) / (hi - lo)) * ph;
    }
    return pad.t + (1 - (y - yMin) / (yMax - yMin)) * ph;
  };

  ctx.lineWidth = 1;
  ctx.font = `15px ${T.fontLatin}, ${T.fontSong}`;
  ctx.textBaseline = "middle";
  ctx.fillStyle = T.muted;
  ctx.strokeStyle = T.grid;
  let maxYTickW = 0;
  const yTickVals: number[] = customY
    ? customY
    : logY
      ? (() => {
          const lo = Math.floor(Math.log10(Math.max(1e-15, yMin)));
          const hi = Math.ceil(Math.log10(Math.max(1e-14, yMax)));
          const out: number[] = [];
          const n = Math.max(2, 4);
          if (hi - lo > 8) { for (let i = 0; i <= n; i++) out.push(Math.pow(10, lo + ((hi - lo) * i) / n)); }
          else { for (let e = lo; e <= hi; e++) out.push(Math.pow(10, e)); }
          return out;
        })()
      : yAxis!.ticks;
  for (const yv of yTickVals) {
    let label: string;
    if (opts.integerTicks && !customY && !logY) label = String(Math.round(yv));
    else if (logY) label = `10^{${Math.round(Math.log10(yv))}}`;
    else label = opts.yFormat ? opts.yFormat(yv) : fmt(yv, customY ? (opts.yStep ?? axisStep(yMax - yMin, 4)) : yAxis!.step);
    const y = ty(yv);
    if (y < pad.t - 1 || y > pad.t + ph + 1) continue;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + pw, y);
    ctx.stroke();
    maxYTickW = Math.max(maxYTickW, drawMath(ctx, label, pad.l - 9, y, { size: tickSize, color: T.muted, align: "right", baseline: "middle" }));
  }
  const xTickVals: number[] = customX ? customX : xAxis!.ticks;
  for (const xv of xTickVals) {
    const x = tx(xv);
    if (x < pad.l - 1 || x > pad.l + pw + 1) continue;
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + ph);
    ctx.stroke();
    const nearMin = Math.abs(xv - xMin) <= Math.abs(xMax - xMin) * 1e-6;
    const nearMax = Math.abs(xv - xMax) <= Math.abs(xMax - xMin) * 1e-6;
    const align: CanvasTextAlign = nearMin ? "left" : nearMax ? "right" : "center";
    let label: string;
    if (opts.integerTicks && !customX && !logY) label = String(Math.round(xv));
    else label = opts.xFormat ? opts.xFormat(xv) : fmt(xv, customX ? (opts.xStep ?? 1) : xAxis!.step);
    drawMath(ctx, label, x, pad.t + ph + 24, { size: tickSize, color: T.muted, align, baseline: "middle" });
  }
  ctx.strokeStyle = T.border;
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t + ph);
  ctx.lineTo(pad.l + pw, pad.t + ph);
  ctx.stroke();

  if (opts.zeroLine && yMin < 0 && yMax > 0) {
    ctx.save();
    ctx.strokeStyle = T.muted;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(pad.l, ty(0));
    ctx.lineTo(pad.l + pw, ty(0));
    ctx.stroke();
    ctx.restore();
  }
  if (opts.markerX !== undefined) {
    const x = tx(opts.markerX);
    if (x >= pad.l && x <= pad.l + pw) {
      ctx.save();
      ctx.strokeStyle = T.accent;
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, pad.t + ph);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.l, pad.t, pw, ph);
  ctx.clip();
  for (const s of used) {
    if (s.fill) {
      const base = ty(Math.max(yMin, Math.min(0, yMax)));
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
      ctx.beginPath();
      let started = false;
      let firstPx = 0;
      let lastPx = 0;
      for (let i = 0; i < s.x.length; i++) {
        const xv = s.x[i];
        const yv = s.y[i];
        if (!Number.isFinite(xv) || !Number.isFinite(yv) || (logY && yv <= 0)) continue;
        const px = tx(xv);
        const py = ty(yv);
        if (!started) {
          ctx.moveTo(px, base);
          ctx.lineTo(px, py);
          firstPx = px;
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
        lastPx = px;
      }
      if (started) {
        ctx.lineTo(lastPx, base);
        ctx.lineTo(firstPx, base);
        ctx.closePath();
        ctx.fillStyle = s.fill;
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.strokeStyle = s.color ?? T.speed;
    ctx.lineWidth = s.width ?? 1.8;
    ctx.globalAlpha = s.alpha ?? 1;
    ctx.setLineDash(s.dash ? [6, 4] : []);
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < s.x.length; i++) {
      const xv = s.x[i];
      const yv = s.y[i];
      if (!Number.isFinite(xv) || !Number.isFinite(yv) || (logY && yv <= 0)) {
        started = false;
        continue;
      }
      const px = tx(xv);
      const py = ty(yv);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else ctx.lineTo(px, py);
    }
    ctx.stroke();
    if (s.points) {
      ctx.setLineDash([]);
      ctx.fillStyle = s.color ?? T.speed;
      const radius = s.pointSize ?? 2.6;
      for (let i = 0; i < s.x.length; i++) {
        const xv = s.x[i];
        const yv = s.y[i];
        if (!Number.isFinite(xv) || !Number.isFinite(yv)) continue;
        ctx.beginPath();
        ctx.arc(tx(xv), ty(yv), radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  if (opts.markerY !== undefined) {
    const y = ty(opts.markerY);
    if (y >= pad.t && y <= pad.t + ph) {
      ctx.save();
      ctx.strokeStyle = T.accent;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(pad.l + pw, y);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (opts.xLabel) {
    drawMath(ctx, opts.xLabel, pad.l + pw / 2, h - 2, { size: axisLabelSize, color: T.body, align: "center", baseline: "bottom" });
  }
  if (opts.yLabel) {
    ctx.save();
    // Keep the rotated y label just clear of the widest tick label.
    const tickLeft = pad.l - 9 - maxYTickW;
    const yLabelX = Math.max(yLabelSize * 0.5 + 1, tickLeft - 10 - yLabelSize * 0.42);
    ctx.translate(yLabelX, pad.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    drawMath(ctx, opts.yLabel, 0, 0, { size: yLabelSize, color: T.body, align: "center", baseline: "middle" });
    ctx.restore();
  }

  if (opts.legend !== false) {
    const labels = used.filter((s) => s.label);
    if (labels.length) {
      const rowH = legendSize * 1.4;
      const boxH = legendSize * 1.35;
      const pos = opts.legendPos ?? "tl";
      const rightLimit = pad.l + pw - 10;
      let y0 = pos === "br"
        ? pad.t + ph - legendSize * 0.95 - (labels.length - 1) * rowH
        : pos === "lm"
          ? pad.t + ph / 2 - ((labels.length - 1) * rowH) / 2
          : pos === "rm"
            ? pad.t + ph / 2 - ((labels.length - 1) * rowH) / 2
          : pad.t + legendSize * 0.95;
      for (const s of labels) {
        // Adapters historically mixed "$...$" wrappers with raw TeX; the canvas
        // legend uses mathText directly, so strip all dollar delimiters.
        const text = s.label!.replace(/\$/g, "").trim();
        const tw = mathTextWidth(ctx, text, legendSize);
        const boxW = tw + 48;
        const x0 = (pos === "br" || pos === "tr" || pos === "rm") ? rightLimit - boxW + 5 : pad.l + 12;
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.fillRect(x0 - 5, y0 - boxH / 2, boxW, boxH);
        ctx.strokeStyle = s.color ?? T.speed;
        ctx.lineWidth = Math.max(1.3, 2.4 * (opts.legendScale ?? 1));
        ctx.setLineDash(s.dash ? [5, 4] : []);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + 22 * Math.max(0.7, opts.legendScale ?? 1), y0);
        ctx.stroke();
        ctx.setLineDash([]);
        drawMath(ctx, text, x0 + 29, y0, { size: legendSize, color: T.body, align: "left", baseline: "middle" });
        y0 += rowH;
      }
    }
  }
}
