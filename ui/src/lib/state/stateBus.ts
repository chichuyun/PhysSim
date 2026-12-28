/**
 * StateBus (M1.4): single source of truth for an instance page.
 *
 * Holds parameters (debounced recomputation is triggered only by setParams),
 * the normalized cursor (0..1, O(1) lookup into FrameStore), transport state,
 * the active view mode, the probe index, the changed-parameter list, the
 * monotonic recomputation revision and the ghost flag. Views never keep their
 * own copy of these values.
 */
export type ParamValues = Record<string, number>;

export interface StateBusOptions {
  params: ParamValues;
  mode?: string;
  duration?: number;
  ghost?: boolean;
  rate?: number;
}

export interface StateBusSnapshot {
  params: ParamValues;
  activeParams: string[];
  cursor: number;
  playing: boolean;
  mode: string;
  probe: number | null;
  revision: number;
  ghost: boolean;
  rate: number;
}

export type BusListener = (state: StateBusSnapshot) => void;

export class StateBus {
  private state: StateBusSnapshot;
  private listeners = new Set<BusListener>();
  readonly duration: number;

  constructor(init: StateBusOptions) {
    this.duration = init.duration ?? 1;
    this.state = {
      params: { ...init.params },
      activeParams: [],
      cursor: 0,
      playing: true,
      mode: init.mode ?? "",
      probe: null,
      revision: 0,
      ghost: init.ghost ?? true,
      rate: init.rate ?? 0.5,
    };
  }

  get snapshot(): Readonly<StateBusSnapshot> {
    return this.state;
  }

  get cursor(): number {
    return this.state.cursor;
  }

  get revision(): number {
    return this.state.revision;
  }

  /** Cursor time in seconds for labels; duration is the full play-through length. */
  get cursorTime(): number {
    return this.state.cursor * this.duration;
  }

  subscribe(fn: BusListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn(this.state);
  }

  /**
   * Writes new parameters and bumps the recomputation revision.
   * Returns the new revision; late results carrying an older revision must be
   * discarded by the caller.
   */
  setParams(params: ParamValues, activeParams: string[] = []): number {
    const same =
      Object.keys(params).length === Object.keys(this.state.params).length &&
      Object.entries(params).every(([k, v]) => this.state.params[k] === v);
    if (same) return this.state.revision;
    this.state = {
      ...this.state,
      params: { ...params },
      activeParams: [...activeParams],
      revision: this.state.revision + 1,
    };
    this.emit();
    return this.state.revision;
  }

  setActiveParams(activeParams: string[]): void {
    this.state = { ...this.state, activeParams: [...activeParams] };
    this.emit();
  }

  /** Hot path: changing the cursor never triggers recomputation nor allocation. */
  setCursor(cursor: number, notify = false): void {
    const c = Number.isFinite(cursor) ? Math.min(1, Math.max(0, cursor)) : 0;
    if (c === this.state.cursor) return;
    this.state = { ...this.state, cursor: c };
    if (notify) this.emit();
  }

  setPlaying(playing: boolean, notify = true): void {
    if (this.state.playing === playing) return;
    this.state = { ...this.state, playing };
    if (notify) this.emit();
  }

  setMode(mode: string): void {
    if (this.state.mode === mode) return;
    this.state = { ...this.state, mode, cursor: 0, probe: null };
    this.emit();
  }

  setProbe(probe: number | null): void {
    if (this.state.probe === probe) return;
    this.state = { ...this.state, probe };
    this.emit();
  }

  setGhost(ghost: boolean): void {
    if (this.state.ghost === ghost) return;
    this.state = { ...this.state, ghost };
    this.emit();
  }

  /** Playback time scale (1 = base duration). Changing it never recomputes. */
  setRate(rate: number): void {
    const r = Number.isFinite(rate) ? Math.min(4, Math.max(0.1, rate)) : 1;
    if (this.state.rate === r) return;
    this.state = { ...this.state, rate: r };
    this.emit();
  }

  /** Marks the view as showing the last valid result after a failed recomputation. */
  markResultArrived(revision: number): boolean {
    return revision === this.state.revision;
  }
}
