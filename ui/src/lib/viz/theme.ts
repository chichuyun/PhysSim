export interface VizTheme {
  paper: string;
  surface: string;
  ink: string;
  body: string;
  muted: string;
  grid: string;
  border: string;
  speed: string;
  energy: string;
  external: string;
  error: string;
  success: string;
  accent: string;
  fontLatin: string;
  fontSong: string;
  fontMono: string;
}

let cached: VizTheme | null = null;

let uiScale = 1;
/** Global UI scale relative to the 1920×1080 baseline (width-driven, 16:9-safe). */
export function setUiScale(s: number) {
  uiScale = Number.isFinite(s) && s > 0 ? s : 1;
}
export function getUiScale() {
  return uiScale;
}
/** Backing-store ratio so canvases stay crisp under the CSS zoom. */
export function uiPixelRatio(legacyCap = 2) {
  const dpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
  return Math.max(1, Math.min(3, legacyCap, dpr * uiScale));
}


/** Reads semantic colours and font stacks from the CSS tokens (single source). */
export function getTheme(): VizTheme {
  if (cached) return cached;
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  cached = {
    paper: v("--color-bg"),
    surface: v("--color-surface"),
    ink: v("--color-ink"),
    body: v("--color-body"),
    muted: v("--color-muted"),
    grid: v("--color-grid"),
    border: v("--color-border"),
    speed: v("--color-speed"),
    energy: v("--color-energy"),
    external: v("--color-external"),
    error: v("--color-error"),
    success: v("--color-success"),
    accent: v("--color-accent-text"),
    fontLatin: v("--font-latin"),
    fontSong: v("--font-song"),
    fontMono: v("--font-mono"),
  };
  return cached;
}

export function fitCanvas(canvas: HTMLCanvasElement): { w: number; h: number; ctx: CanvasRenderingContext2D } | null {
  const parent = canvas.parentElement;
  if (!parent) return null;
  const dpr = uiPixelRatio(2);
  const w = Math.max(120, parent.clientWidth);
  const h = Math.max(80, parent.clientHeight);
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  return { w, h, ctx: canvas.getContext("2d") as CanvasRenderingContext2D };
}

const STOPS: Record<string, number[][]> = {
  inferno: [
    [0, 0, 4],
    [40, 11, 84],
    [101, 21, 110],
    [159, 42, 99],
    [212, 72, 66],
    [245, 125, 21],
    [250, 193, 39],
    [252, 255, 164],
  ],
  viridis: [
    [68, 1, 84],
    [59, 82, 139],
    [33, 145, 140],
    [94, 201, 98],
    [253, 231, 37],
  ],
  gray: [
    [18, 22, 28],
    [245, 247, 250],
  ],
};

export function colormap(t: number, name: keyof typeof STOPS | string): [number, number, number] {
  const stops = STOPS[name] ?? STOPS.viridis;
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const a = stops[i];
  const b = stops[i + 1];
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
  ];
}

/** Renders a rows x cols scalar map into the canvas. Row 0 is drawn at the top unless invertY. */
export function drawHeatmap(
  canvas: HTMLCanvasElement,
  values: ArrayLike<number>,
  rows: number,
  cols: number,
  opts: { vmin?: number; vmax?: number; cmap?: string; invertY?: boolean } = {},
): void {
  const fit = fitCanvas(canvas);
  if (!fit) return;
  const { w, h, ctx } = fit;
  let vmin = opts.vmin;
  let vmax = opts.vmax;
  if (vmin === undefined || vmax === undefined) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < rows * cols; i++) {
      const v = values[i];
      if (Number.isFinite(v)) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }
    vmin = vmin ?? lo;
    vmax = vmax ?? hi;
  }
  const span = Math.max(1e-12, vmax - vmin);
  const off = document.createElement("canvas");
  off.width = cols;
  off.height = rows;
  const octx = off.getContext("2d")!;
  const img = octx.createImageData(cols, rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = values[r * cols + c];
      const t = (v - vmin) / span;
      const rgb = colormap(t, opts.cmap ?? "viridis");
      const dr = opts.invertY ? rows - 1 - r : r;
      const idx = (dr * cols + c) * 4;
      img.data[idx] = rgb[0];
      img.data[idx + 1] = rgb[1];
      img.data[idx + 2] = rgb[2];
      img.data[idx + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(off, 0, 0, w, h);
}
