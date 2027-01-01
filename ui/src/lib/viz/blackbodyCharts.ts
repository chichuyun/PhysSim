/**
 * Pure data preparation for the blackbody comparison charts.
 *
 * The physics result may contain up to one million wavelength samples.  All of
 * them take part in the photon histogram, while the three reference curves are
 * reduced to a canvas-sized subset so redraws stay responsive.
 */

export interface BlackbodySpectrumResult {
  temperature_k: number;
  wavelength_max_nm: number;
  samples: number;
  wavelength_nm: number[];
  spectral_exitance_w_m2_per_nm: number[];
  rayleigh_jeans_w_m2_per_nm: number[];
}

export interface BlackbodyCurve {
  x: number[];
  y: number[];
}

export interface BlackbodyChartModel {
  totalSamples: number;
  xMin: number;
  xMax: number;
  bins: number[];
  planck: BlackbodyCurve;
  rayleighJeans: BlackbodyCurve;
  wien: BlackbodyCurve;
  histogramFor(frac: number): { shown: number; hist: number[] };
  shownFor(frac: number): number;
  hintFor(frac: number): string;
}

const MAX_CURVE_POINTS = 1800;
const HISTOGRAM_BINS = 34;
const WIEN_NM_K = 1.438776877e7;

function clampFraction(frac: number): number {
  return Number.isFinite(frac) ? Math.max(0, Math.min(1, frac)) : 0;
}

export function prepareBlackbodyCharts(res: BlackbodySpectrumResult): BlackbodyChartModel {
  const wl = res.wavelength_nm;
  const planck = res.spectral_exitance_w_m2_per_nm;
  const rj = res.rayleigh_jeans_w_m2_per_nm;
  const n = wl.length;
  if (n < 2 || planck.length !== n || rj.length !== n) {
    throw new Error("blackbody chart data must contain at least two aligned wavelength samples");
  }
  const totalSamples = Math.max(1, Math.round(res.samples));
  const xMin = wl[0];
  const xMax = wl[n - 1];

  // Photon number per wavelength interval is proportional to
  // M_lambda * lambda / (h c), so sample from that weighted spectrum by
  // inverse-CDF over the exact wavelength range selected in the controls.
  const cdf = new Float64Array(n);
  let area = 0;
  let maxPlanck = planck[0];
  let planckPeak = 0;
  let photonWeightPrev = planck[0] * wl[0];
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      const photonWeight = planck[i] * wl[i];
      area += 0.5 * (photonWeight + photonWeightPrev) * (wl[i] - wl[i - 1]);
      photonWeightPrev = photonWeight;
    }
    cdf[i] = area;
    if (planck[i] > maxPlanck) {
      maxPlanck = planck[i];
      planckPeak = i;
    }
  }

  const sampled = new Float64Array(totalSamples);
  let seed = 123456789;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let k = 0; k < totalSamples; k++) {
    const target = rnd() * area;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    sampled[k] = wl[lo];
  }

  const indices: number[] = [];
  if (n <= MAX_CURVE_POINTS) {
    for (let i = 0; i < n; i++) indices.push(i);
  } else {
    const selected = new Set<number>([0, n - 1, planckPeak]);
    const uniformCount = MAX_CURVE_POINTS - selected.size;
    for (let i = 0; i < uniformCount; i++) selected.add(Math.round((i * (n - 1)) / (uniformCount - 1)));
    indices.push(...[...selected].sort((a, b) => a - b));
  }
  const xs = indices.map((i) => wl[i]);
  const planckCurve: BlackbodyCurve = {
    x: xs,
    y: indices.map((i) => planck[i] / (maxPlanck || 1)),
  };
  const rjCurve: BlackbodyCurve = {
    x: xs,
    // Both classical comparisons share the Planck peak as their intensity
    // reference. Normalising RJ to its own UV maximum used to cancel T and
    // hide the λ^-4 amplitude growth that the temperature controls produce.
    y: indices.map((i) => rj[i] / (maxPlanck || 1)),
  };
  const wienCurve: BlackbodyCurve = {
    x: xs,
    y: indices.map((i) => (planck[i] * (1 - Math.exp(-WIEN_NM_K / (wl[i] * res.temperature_k)))) / (maxPlanck || 1)),
  };

  const bins = Array.from({ length: HISTOGRAM_BINS }, (_, j) => xMin + ((j + 0.5) * (xMax - xMin)) / HISTOGRAM_BINS);
  const binWidth = (xMax - xMin) / HISTOGRAM_BINS;
  const counts = new Uint32Array(HISTOGRAM_BINS);
  let counted = 0;
  const shownAt = (frac: number) => Math.min(totalSamples, Math.floor(totalSamples * clampFraction(frac)));

  const histogramFor = (frac: number) => {
    const shown = shownAt(frac);
    if (shown < counted) {
      counts.fill(0);
      counted = 0;
    }
    for (let k = counted; k < shown; k++) {
      const bin = Math.max(0, Math.min(HISTOGRAM_BINS - 1, Math.floor((sampled[k] - xMin) / binWidth)));
      counts[bin]++;
    }
    counted = shown;
    let maxCount = 1;
    for (let i = 0; i < counts.length; i++) if (counts[i] > maxCount) maxCount = counts[i];
    return { shown, hist: Array.from(counts, (c) => c / maxCount) };
  };

  return {
    totalSamples,
    xMin,
    xMax,
    bins,
    planck: planckCurve,
    rayleighJeans: rjCurve,
    wien: wienCurve,
    histogramFor,
    shownFor: shownAt,
    hintFor(frac: number) {
      return `采样点 ${shownAt(frac)}/${totalSamples} | 归一化峰值`;
    },
  };
}
