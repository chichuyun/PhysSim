import { describe, expect, it } from "vitest";
import { StateBus } from "../src/lib/state/stateBus";
import { FrameStore } from "../src/lib/state/frameStore";
import { StageSession, type SessionUpdate } from "../src/lib/state/stageSession";
import type { ViewAdapter } from "../src/lib/viz/stage";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("StateBus", () => {
  it("bumps revision on parameter changes and never on cursor movement", () => {
    const bus = new StateBus({ params: { k: 1 }, mode: "a" });
    const r0 = bus.revision;
    bus.setCursor(0.5);
    bus.setCursor(0.9);
    expect(bus.revision).toBe(r0);
    expect(bus.cursor).toBe(0.9);
    const r1 = bus.setParams({ k: 2 }, ["k"]);
    expect(r1).toBe(r0 + 1);
    expect(bus.snapshot.activeParams).toEqual(["k"]);
    expect(bus.setParams({ k: 2 }, ["k"])).toBe(r1);
  });

  it("resets cursor on mode switch and notifies subscribers", () => {
    const bus = new StateBus({ params: { f: 1 }, mode: "chaos" });
    bus.setCursor(0.4);
    const seen: string[] = [];
    const off = bus.subscribe((s) => seen.push(s.mode));
    bus.setMode("bifurcation");
    off();
    bus.setMode("other");
    expect(seen).toEqual(["bifurcation"]);
    expect(bus.cursor).toBe(0);
  });
});

describe("FrameStore", () => {
  it("extracts numeric channels from a result and looks frames up by cursor", () => {
    const res = { t: [0, 1, 2, 3], y: [0, 2, 4, 6], note: "x", frames: [{ x: 1, y: 2 }, { x: 3, y: 4 }] };
    const store = FrameStore.fromResult(res);
    expect(store.length).toBe(4);
    expect(store.values("t")).toEqual([0, 1, 2, 3]);
    expect(store.values("y")).toEqual([0, 2, 4, 6]);
    expect(store.frameAt(0.5).y).toBe(4);
    expect(store.frameAt(0).y).toBe(0);
    expect(store.valueAt("y", 1)).toBe(6);
    expect(store.values("frames.x")).toEqual([1, 3, 0, 0]);
    expect(store.payload).toBe(res);
  });

  it("keeps a power-of-two ring and wraps oldest frames in O(1)", () => {
    const store = new FrameStore<null>(["v"], 4, null);
    for (let i = 0; i < 6; i++) store.push({ v: i });
    expect(store.length).toBe(4);
    expect(store.values("v")).toEqual([2, 3, 4, 5]);
    expect(store.frameAt(0).v).toBe(2);
    expect(store.frameAt(1).v).toBe(5);
    expect(() => store.frameByIndex(4)).toThrow();
    const t0 = performance.now();
    for (let i = 0; i < 20000; i++) store.frameAt((i % 100) / 100);
    expect(performance.now() - t0).toBeLessThan(200);
  });
});

function dummyAdapter(run: (p: Record<string, number>) => Promise<unknown>): ViewAdapter<unknown> {
  return {
    run: run as ViewAdapter<unknown>["run"],
    draw: () => undefined,
    charts: () => [
      { title: "a", series: [], opts: {} },
      { title: "b", series: [], opts: {} },
    ],
    readouts: () => [],
  } as unknown as ViewAdapter<unknown>;
}

describe("StageSession", () => {
  it("debounces 50 rapid parameter changes into one run with the last params", async () => {
    const calls: Record<string, number>[] = [];
    const adapter = dummyAdapter(async (p) => {
      calls.push(p);
      return { t: [0, 1], y: [p.v, p.v * 2] };
    });
    const bus = new StateBus({ params: { v: 0 } });
    const updates: SessionUpdate<unknown>[] = [];
    const session = new StageSession(adapter, bus, (u) => updates.push(u), { debounceMs: 25 });
    for (let i = 1; i <= 50; i++) session.requestRun({ v: i }, ["v"]);
    await wait(90);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual({ v: 50 });
    expect(session.currentStore?.valueAt("y", 1)).toBe(100);
    expect(updates.at(-1)?.status.phase).toBe("ready");
    expect(bus.revision).toBe(50);
  });

  it("discards a stale result that resolves after newer params were written", async () => {
    let release: ((v: unknown) => void) | undefined;
    let n = 0;
    const adapter = dummyAdapter((p) => {
      n += 1;
      if (n === 1) return new Promise((resolve) => (release = resolve)) as Promise<unknown>;
      return Promise.resolve({ t: [0], y: [p.v] });
    });
    const bus = new StateBus({ params: { v: 0 } });
    const updates: SessionUpdate<unknown>[] = [];
    const session = new StageSession(adapter, bus, (u) => updates.push(u), { debounceMs: 10 });
    const pending = session.compute({ v: 1 });
    bus.setParams({ v: 2 }, ["v"]);
    release?.({ t: [0], y: [1] });
    await pending;
    expect(session.currentStore).toBeNull();
    await session.compute({ v: 2 });
    expect(session.currentStore?.valueAt("y", 0)).toBe(2);
  });

  it("200 cursor moves trigger no recomputation; failed runs keep the ghost and last result", async () => {
    let runs = 0;
    const adapter = dummyAdapter(async (p) => {
      runs += 1;
      if (p.v === 3) throw new Error("boom");
      return { t: [0, 1], y: [p.v, p.v] };
    });
    const bus = new StateBus({ params: { v: 1 } });
    const updates: SessionUpdate<unknown>[] = [];
    const session = new StageSession(adapter, bus, (u) => updates.push(u), { debounceMs: 5 });
    await session.compute({ v: 1 });
    const rev = bus.revision;
    for (let i = 0; i < 200; i++) bus.setCursor(i / 200, true);
    expect(runs).toBe(1);
    expect(bus.revision).toBe(rev);

    bus.setParams({ v: 2 }, ["v"]);
    await session.compute({ v: 2 });
    expect(session.ghostStore?.valueAt("y", 0)).toBe(1);
    expect(session.currentStore?.valueAt("y", 0)).toBe(2);

    bus.setParams({ v: 3 }, ["v"]);
    await session.compute({ v: 3 });
    expect(updates.at(-1)?.status.phase).toBe("error");
    expect(updates.at(-1)?.status.message).toContain("boom");
    expect(session.currentStore?.valueAt("y", 0)).toBe(2);
    expect(session.ghostStore?.valueAt("y", 0)).toBe(1);
  });
});
