import { describe, expect, it } from "vitest";
import { manifestById, manifestByTitle, manifests } from "../src/lib/content/registry";
import { getAdapter } from "../src/lib/viz/adapters";
import catalog from "@content/catalog.json";

describe("production manifest registry", () => {
  it("loads 65 validated manifests for all chapters", () => {
    expect(manifests).toHaveLength(65);
    expect(manifests.filter((m) => m.chapter_id === 0)).toHaveLength(8);
    expect(manifests.filter((m) => m.chapter_id === 1)).toHaveLength(12);
    expect(manifests.filter((m) => m.chapter_id === 2)).toHaveLength(8);
    expect(manifests.filter((m) => m.chapter_id === 3)).toHaveLength(8);
    expect(manifests.filter((m) => m.chapter_id === 4)).toHaveLength(5);
    expect(manifests.filter((m) => m.chapter_id === 5)).toHaveLength(5);
    expect(manifests.filter((m) => m.chapter_id === 6)).toHaveLength(9);
    expect(manifests.filter((m) => m.chapter_id === 7)).toHaveLength(10);
    expect(manifests.every((m) => m.reviewed)).toBe(true);
  });

  it("matches catalog titles and declares result figure files", () => {
    const titles = new Set(
      [...catalog.chapters[0].topics, ...catalog.chapters[1].topics, ...catalog.chapters[2].topics, ...catalog.chapters[3].topics, ...catalog.chapters[4].topics, ...catalog.chapters[5].topics, ...catalog.chapters[6].topics, ...catalog.chapters[7].topics].map(
        (t: { title: string }) => t.title,
      ),
    );
    for (const m of manifests) {
      expect(titles.has(m.title)).toBe(true);
      expect(manifestByTitle(m.title)?.id).toBe(m.id);
      expect(manifestById(m.id)?.model_id).toBe(m.model_id);
      expect(m.info.result_figures.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("registers a view path for every delivered manifest", () => {
    const customViews = new Set([
      "airdrop-drag",
      "brownian-diffusion",
      "barrier-tunneling",
      "phase-shift-interferometry",
      "fiber-soliton",
    ]);
    for (const m of manifests) {
      expect(Boolean(getAdapter(m.id)) || customViews.has(m.id), m.id).toBe(true);
    }
    expect(manifests.filter((m) => m.chapter_id >= 2).every((m) => Boolean(getAdapter(m.id)))).toBe(true);
  });

  it("shares models across topics and merges the duplicate pendulum topics", () => {
    const byId = (id: string) => manifestById(id);
    expect(byId("double-pendulum-chaos")?.model_id).toBe("double-pendulum-chaos");
    expect(byId("double-pendulum-conservation")).toBeUndefined();
    expect(byId("driven-pendulum-chaos")?.model_id).toBe("driven-damped-pendulum");
    expect(byId("driven-pendulum-chaos")?.info.result_figures).toHaveLength(5);
    expect(byId("driven-pendulum-bifurcation")).toBeUndefined();
    expect(byId("kepler-verlet")?.model_id).toBe("central-force-verlet");
    expect(byId("central-force-orbit")?.model_id).toBe("central-force-verlet");
    expect(byId("projectile-drag")?.model_id).toBe("projectile-quadratic-drag");
  });
});
