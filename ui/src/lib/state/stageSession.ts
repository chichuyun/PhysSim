/**
 * StageSession (M1.4): owns the recomputation lifecycle of one instance stage.
 *
 *  - parameter writes are debounced (80 ms default) and carry a monotonic
 *    revision from StateBus; a result whose revision is no longer current is
 *    discarded, so 50 rapid parameter changes always end on the last params;
 *  - cursor/transport changes never call the kernel (they only update StateBus
 *    and the FrameStore lookup);
 *  - the last valid result is kept as a ghost FrameStore when a recomputation
 *    succeeds, and retained on failure so the view explains the error instead
 *    of blanking.
 */
import type { ViewAdapter } from "../viz/stage";
import { FrameStore } from "./frameStore";
import { StateBus, type ParamValues } from "./stateBus";

export type SessionPhase = "idle" | "running" | "ready" | "error";

export interface SessionStatus {
  phase: SessionPhase;
  message: string;
  elapsedMs?: number;
}

export interface SessionUpdate<R> {
  store: FrameStore<R> | null;
  ghost: FrameStore<R> | null;
  status: SessionStatus;
  cursor: number;
}

export interface StageSessionOptions {
  debounceMs?: number;
  now?: () => number;
}

export class StageSession<R = unknown> {
  private adapter: ViewAdapter<R>;
  private bus: StateBus;
  private onUpdate: (u: SessionUpdate<R>) => void;
  private debounceMs: number;
  private now: () => number;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private store: FrameStore<R> | null = null;
  private ghost: FrameStore<R> | null = null;
  private running = 0;
  private epoch = 0;
  readonly dispose = (): void => {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    // Invalidate any in-flight result and late callbacks.
    this.epoch += 1;
  };

  constructor(adapter: ViewAdapter<R>, bus: StateBus, onUpdate: (u: SessionUpdate<R>) => void, opts: StageSessionOptions = {}) {
    this.adapter = adapter;
    this.bus = bus;
    this.onUpdate = onUpdate;
    this.debounceMs = opts.debounceMs ?? 80;
    this.now = opts.now ?? (() => (typeof performance !== "undefined" ? performance.now() : Date.now()));
  }

  get currentStore(): FrameStore<R> | null {
    return this.store;
  }

  get ghostStore(): FrameStore<R> | null {
    return this.ghost;
  }

  /** Writes params + active symbols to the bus and schedules a debounced run. */
  requestRun(params: ParamValues, activeParams: string[] = []): void {
    const prev = this.bus.snapshot.params;
    const first = this.bus.revision === 0 && !this.hasRun;
    const changed =
      Object.keys(params).length !== Object.keys(prev).length ||
      Object.entries(params).some(([k, v]) => prev[k] !== v);
    if (!changed && this.hasRun) return;
    this.bus.setParams(params, activeParams);
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.compute(params);
    }, first ? 0 : this.debounceMs);
  }

  private hasRun = false;

  /** Runs the adapter immediately under the current revision. */
  async compute(params: ParamValues): Promise<void> {
    const rev = this.bus.revision;
    const epoch = this.epoch;
    const t0 = this.now();
    this.onUpdate({ store: this.store, ghost: this.ghost, status: { phase: "running", message: "正在计算..." }, cursor: this.bus.cursor });
    try {
      const result = await this.adapter.run(params);
      if (rev !== this.bus.revision || epoch !== this.epoch) return; // stale: newer params pending or view disposed
      const next = FrameStore.fromResult(result);
      if (this.store) this.ghost = this.store;
      this.store = next;
      this.hasRun = true;
      this.bus.setCursor(0, false);
      this.bus.setPlaying(true, false);
      this.onUpdate({
        store: this.store,
        ghost: this.ghost,
        status: { phase: "ready", message: `求解 ${Math.max(0, Math.round(this.now() - t0))} ms`, elapsedMs: this.now() - t0 },
        cursor: 0,
      });
    } catch (err) {
      if (rev !== this.bus.revision || epoch !== this.epoch) return;
      const msg = err instanceof Error ? err.message : String(err);
      this.onUpdate({
        store: this.store,
        ghost: this.ghost,
        status: { phase: "error", message: this.store ? `计算失败,保留上一次有效结果: ${msg}` : `计算失败: ${msg}` },
        cursor: this.bus.cursor,
      });
    }
  }
}
