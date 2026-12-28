import { drawMath, mathTextWidth } from "./mathText";
import { fitCanvas, getTheme } from "./theme";
import { sciTex } from "./sci";

export interface LineSeries {
  x: number[];
  y: number[];
  color?: string;
  width?: number;
  dash?: boolean;
  label?: string;
  points?: boolean;
  alpha?: number;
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
  tickCount?: number;
  xFormat?: (v: number) => string;
  yFormat?: (v: number) => string;
}

function niceStep(range: number, count: number): number {
  const raw = range / Math.max(2, count);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10;
  return step * mag;
}

function fmt(v: number, step: number): string {
  if (Math.abs(v) >= 1e4 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3)) return sciTex(v);
  const digits = Math.max(0, Math.min(4, Math.ceil(-Math.log10(step))));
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

  const used = series.filter((s) => s.x.length > 1 && s.y.length === s.x.length);
  if (!used.length) {
    ctx.fillStyle = T.muted;
    ctx.font = `14px ${T.fontSong}`;
    ctx.fillText("等待数据…", 16, 28);
    return;
  }
  let xMin = opts.xMin ?? Infinity;
  let xMax = opts.xMax ?? -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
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
  if (opts.xMin !== undefined) xMin = opts.xMin;
  if (opts.xMax !== undefined) xMax = opts.xMax;
  if (opts.yMin !== undefined) yMin = opts.yMin;
  if (opts.yMax !== undefined) yMax = opts.yMax;
  if (xMax - xMin < 1e-12) xMax = xMin + 1;
  const logY = Boolean(opts.logY);
  if (!logY) {
    if (yMax - yMin < 1e-12) {
      yMax += 1;
      yMin -= 1;
    }
    const pad = (yMax - yMin) * 0.08;
    if (opts.yMin === undefined) yMin -= pad;
    if (opts.yMax === undefined) yMax += pad;
  } else {
    if (opts.yMin === undefined) yMin = Math.max(1e-12, yMin * 0.7);
    if (opts.yMax === undefined) yMax = Math.max(yMax * 1.4, yMin * 10);
  }
  const pad = { l: 92, r: 14, t: 12, b: 44 };
  const pw = Math.max(20, w - pad.l - pad.r);
  const ph = Math.max(20, h - pad.t - pad.b);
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
  ctx.font = `10px ${T.fontLatin}, ${T.fontSong}`;
  ctx.textBaseline = "middle";
  ctx.fillStyle = T.muted;
  ctx.strokeStyle = T.grid;
  const yTicks = 4;
  for (let i = 0; i <= yTicks; i++) {
    let yv: number;
    let label: string;
    if (logY) {
      const lo = Math.floor(Math.log10(Math.max(1e-15, yMin)));
      const hi = Math.ceil(Math.log10(Math.max(1e-14, yMax)));
      const linear = lo + ((hi - lo) * i) / yTicks;
      const exp = Math.round(linear);
      yv = hi - lo > 8 ? Math.pow(10, linear) : Math.pow(10, exp);
      label = `10^{${exp}}`;
    } else {
      yv = yMin + ((yMax - yMin) * i) / yTicks;
      label = (opts.yFormat ?? ((v: number) => fmt(v, niceStep(yMax - yMin, yTicks))))(yv);
    }
    const y = ty(yv);
    if (y < pad.t - 1 || y > pad.t + ph + 1) continue;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + pw, y);
    ctx.stroke();
    drawMath(ctx, label, pad.l - 7, y, { size: 13, color: T.muted, align: "right", baseline: "middle" });
  }
  const xTicks = Math.max(2, opts.tickCount ?? 4);
  for (let i = 0; i <= xTicks; i++) {
    const xv = xMin + ((xMax - xMin) * i) / xTicks;
    const x = tx(xv);
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + ph);
    ctx.stroke();
    const align = i === 0 ? "left" : i === xTicks ? "right" : "center";
    const label = (opts.xFormat ?? ((v: number) => fmt(v, niceStep(xMax - xMin, xTicks))))(xv);
    drawMath(ctx, label, x, pad.t + ph + 14, { size: 13, color: T.muted, align, baseline: "middle" });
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
      for (let i = 0; i < s.x.length; i++) {
        const xv = s.x[i];
        const yv = s.y[i];
        if (!Number.isFinite(xv) || !Number.isFinite(yv)) continue;
        ctx.beginPath();
        ctx.arc(tx(xv), ty(yv), 2.6, 0, Math.PI * 2);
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
    drawMath(ctx, opts.xLabel, pad.l + pw / 2, h - 1, { size: 14.5, color: T.body, align: "center", baseline: "bottom" });
  }
  if (opts.yLabel) {
    ctx.save();
    ctx.translate(10, pad.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    drawMath(ctx, opts.yLabel, 0, 0, { size: 14.5, color: T.body, align: "center", baseline: "middle" });
    ctx.restore();
  }

  if (opts.legend !== false) {
    const labels = used.filter((s) => s.label);
    if (labels.length) {
      const x0 = pad.l + 8;
      let y0 = pad.t + 11;
      for (const s of labels) {
        const text = s.label!;
        const tw = mathTextWidth(ctx, text, 13.5);
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.fillRect(x0 - 4, y0 - 8, tw + 34, 17);
        ctx.strokeStyle = s.color ?? T.speed;
        ctx.lineWidth = 2;
        ctx.setLineDash(s.dash ? [4, 3] : []);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + 16, y0);
        ctx.stroke();
        ctx.setLineDash([]);
        drawMath(ctx, text, x0 + 21, y0, { size: 13.5, color: T.body, align: "left", baseline: "middle" });
        y0 += 17;
      }
    }
  }
}
