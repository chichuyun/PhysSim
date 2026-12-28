/**
 * FrameStore (M1.4): Structure-of-Arrays ring buffer for one model result.
 *
 * Every top-level numeric array of the kernel result becomes a Float64Array
 * channel. Frames are written sequentially into a power-of-two ring; a
 * normalized cursor maps to a frame index in O(1) without scanning. Animation,
 * charts, readouts and exports read the same store; the original result object
 * is kept as `payload` so existing view adapters can still draw complex shapes.
 */
export type Frame = Record<string, number>;

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

function isNumericArray(value: unknown): value is number[] {
  if (!Array.isArray(value) || value.length === 0) return false;
  const probe = Math.min(value.length, 24);
  for (let i = 0; i < probe; i++) {
    if (typeof value[i] !== "number" || !Number.isFinite(value[i])) return false;
  }
  return true;
}

export class FrameStore<T = unknown> {
  readonly payload: T;
  readonly capacity: number;
  readonly keys: string[];
  private data = new Map<string, Float64Array>();
  private head = 0;
  private count = 0;

  constructor(keys: string[], capacity: number, payload: T) {
    this.keys = keys;
    this.capacity = Math.max(1, capacity);
    this.payload = payload;
    for (const k of keys) this.data.set(k, new Float64Array(this.capacity));
  }

  /** Builds a store from a kernel result object (top-level arrays of finite numbers). */
  static fromResult<T>(result: T): FrameStore<T> {
    const keys: string[] = [];
    let n = 0;
    if (result && typeof result === "object") {
      for (const [k, v] of Object.entries(result as Record<string, unknown>)) {
        if (isNumericArray(v)) {
          keys.push(k);
          n = Math.max(n, v.length);
        } else if (Array.isArray(v) && v.length > 0 && typeof v[0] === "object" && v[0] !== null) {
          // Array of frame records (e.g. {t, x, y}) is also accepted; sample fields.
          const probe = Math.min(v.length, 24) as number;
          const fields = Object.keys(v[0] as Record<string, unknown>).filter((f) =>
            isNumericArray((v as Record<string, unknown>[]).slice(0, 24).map((r) => r[f])),
          );
          for (const f of fields) keys.push(`${k}.${f}`);
          n = Math.max(n, v.length);
        }
      }
    }
    const capacity = nextPow2(Math.max(1, n));
    const store = new FrameStore<T>(keys, capacity, result);
    if (result && typeof result === "object") {
      store.appendFromResult(result);
    }
    return store;
  }

  private appendFromResult(result: T): void {
    const obj = result as Record<string, unknown>;
    const arrays: Record<string, unknown[]> = {};
    const recordKeys: string[] = [];
    for (const key of this.keys) {
      if (key.includes(".")) recordKeys.push(key);
      else arrays[key] = obj[key] as unknown[];
    }
    const n = Object.values(arrays).reduce((m, a) => Math.max(m, a?.length ?? 0), 0) ||
      recordKeys.reduce((m, key) => {
        const [root] = key.split(".");
        return Math.max(m, (obj[root] as unknown[] | undefined)?.length ?? 0);
      }, 0);
    for (let i = 0; i < n; i++) {
      const frame: Frame = {};
      for (const [k, arr] of Object.entries(arrays)) frame[k] = Number((arr as number[])[i] ?? 0);
      for (const key of recordKeys) {
        const [root, field] = key.split(".");
        const rec = (obj[root] as Record<string, unknown>[])[i] as Record<string, unknown> | undefined;
        frame[key] = Number(rec?.[field] ?? 0);
      }
      this.push(frame);
    }
  }

  get length(): number {
    return this.count;
  }

  reset(): void {
    this.head = 0;
    this.count = 0;
    for (const arr of this.data.values()) arr.fill(0);
  }

  /** Pushes one frame; when the ring is full the oldest frame is overwritten. */
  push(frame: Frame): void {
    for (const k of this.keys) {
      const arr = this.data.get(k);
      if (arr) arr[this.head] = frame[k] ?? 0;
    }
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) this.count += 1;
  }

  private physical(index: number): number {
    if (index < 0 || index >= this.count) throw new RangeError(`frame index ${index} out of range 0..${this.count - 1}`);
    const start = this.count >= this.capacity ? this.head : 0;
    return (start + index) % this.capacity;
  }

  /** O(1) lookup of a frame by logical index (oldest = 0). */
  frameByIndex(index: number): Frame {
    const p = this.physical(index);
    const out: Frame = {};
    for (const k of this.keys) out[k] = (this.data.get(k) as Float64Array)[p];
    return out;
  }

  /** O(1) lookup by normalized cursor. */
  frameAt(cursor: number): Frame {
    const c = Math.min(1, Math.max(0, cursor));
    const index = this.count <= 1 ? 0 : Math.round(c * (this.count - 1));
    return this.frameByIndex(index);
  }

  valueAt(key: string, cursor: number): number {
    const c = Math.min(1, Math.max(0, cursor));
    const index = this.count <= 1 ? 0 : Math.round(c * (this.count - 1));
    const arr = this.data.get(key);
    if (!arr || this.count === 0) return 0;
    return arr[this.physical(index)];
  }

  /** Ordered copy of one channel (for charts / export in chronological order). */
  values(key: string): number[] {
    const arr = this.data.get(key);
    if (!arr) return [];
    const out = new Array<number>(this.count);
    for (let i = 0; i < this.count; i++) out[i] = arr[this.physical(i)];
    return out;
  }

  /** O(1) single-frame read access by physical tap (for tests / diagnostics). */
  slot(key: string): Float64Array | undefined {
    return this.data.get(key);
  }
}
