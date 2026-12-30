/** Shared "clean tick" helpers for canvas charts and stage drawings. */

export function axisStep(range: number, count = 4): number {
  const raw = Math.max(1e-15, Math.abs(range)) / Math.max(2, count);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = norm < 1.5 ? 1 : norm < 3.2 ? 2 : norm < 7.2 ? 5 : 10;
  return step * mag;
}

export function tickValues(min: number, max: number, step: number): number[] {
  const eps = step * 1e-8;
  const first = Math.ceil(min / step - eps);
  const last = Math.floor(max / step + eps);
  const out: number[] = [];
  for (let k = first; k <= last; k++) {
    const v = k * step;
    out.push(Math.abs(v) < eps ? 0 : Number(v.toPrecision(12)));
  }
  return out;
}

export interface NiceAxis {
  min: number;
  max: number;
  step: number;
  ticks: number[];
}

/** Snap an axis range to clean multiples of a 1/2/5×10^n step. */
export function niceAxis(dataMin: number, dataMax: number, targetTicks = 4, fixed?: { min?: number; max?: number; step?: number }): NiceAxis {
  let lo = Number.isFinite(dataMin) ? dataMin : 0;
  let hi = Number.isFinite(dataMax) ? dataMax : 1;
  if (hi - lo < 1e-12) {
    const d = Math.max(1e-9, Math.abs(hi) * 0.1 || 1);
    lo -= d;
    hi += d;
  }
  const fMin = fixed?.min;
  const fMax = fixed?.max;
  const useMin = fMin !== undefined && Number.isFinite(fMin) ? fMin : lo;
  const useMax = fMax !== undefined && Number.isFinite(fMax) ? fMax : hi;
  const step = fixed?.step && fixed.step > 0 ? fixed.step : axisStep(useMax - useMin, targetTicks);
  let min = fMin !== undefined && Number.isFinite(fMin) ? fMin : Math.floor(useMin / step + 1e-8) * step;
  let max = fMax !== undefined && Number.isFinite(fMax) ? fMax : Math.ceil(useMax / step - 1e-8) * step;
  if (max - min < step * 0.5) max = min + step;
  let ticks = tickValues(min, max, step);
  if (ticks.length < 2) {
    const mid = (min + max) / 2;
    const half = Math.max(step, Math.abs(max - min) / 2);
    min = mid - half;
    max = mid + half;
    ticks = [min, max];
  }
  return { min, max, step, ticks };
}

/** Format a tick number with just enough decimals for its step. */
export function tickLabel(v: number, step: number, sciThreshold = 1e-3): string {
  if (Math.abs(v) <= Math.max(1e-12, step * 1e-4)) v = 0;
  const digits = Math.max(0, Math.min(5, Math.ceil(-Math.log10(Math.abs(step))) - 1e-9));
  if (Math.abs(v) >= 1e4 || (Math.abs(v) > 0 && Math.abs(v) < sciThreshold)) {
    return v.toExponential(1).replace("e+", "e").replace("e-", "×10^-");
  }
  const out = v.toFixed(digits);
  return out === "-0" ? "0" : out;
}

/** Clean linear tick labels for a stage axis between lo and hi. */
export function niceTickLabels(lo: number, hi: number, count = 4): string[] {
  const ax = niceAxis(lo, hi, count);
  return ax.ticks.map((v) => tickLabel(v, ax.step));
}