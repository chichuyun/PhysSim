import { describe, expect, it } from "vitest";
import formulas from "@content/generated/formulas.json";
import { manifests } from "../src/lib/content/registry";

interface Gen {
  katex_version: string;
  output: string;
  trust: boolean;
  manifests: Record<string, { formulas: Record<string, { html: string; anchors: { param: string; symbol: string; count: number }[] }> }>;
}

const gen = formulas as unknown as Gen;

describe("build-time KaTeX prerender", () => {
  it("covers every production manifest and formula with static HTML+MathML", () => {
    expect(gen.output).toBe("htmlAndMathml");
    expect(gen.trust).toBe(false);
    for (const m of manifests) {
      const entry = gen.manifests[m.id];
      expect(entry, m.id).toBeTruthy();
      for (const f of m.info.formulas) {
        const html = entry.formulas[f.id]?.html ?? "";
        expect(html.length, `${m.id}/${f.id}`).toBeGreaterThan(40);
        expect(html).toContain('class="katex-mathml"');
        expect(html).toContain('class="katex-html"');
        expect(html).not.toContain("katex-error");
        expect(html).not.toMatch(/<a[\s>]|<img[\s>]|<script/i);
      }
      expect(Object.keys(entry.formulas)).toHaveLength(m.info.formulas.length);
    }
  });

  it("anchors at least one parameter-bound symbol per manifest", () => {
    for (const m of manifests) {
      const entry = gen.manifests[m.id];
      const anchored = Object.values(entry.formulas).flatMap((f) => f.anchors);
      expect(anchored.length, m.id).toBeGreaterThanOrEqual(1);
      for (const a of anchored) {
        expect(a.count).toBeGreaterThan(0);
        const bound = Object.entries(m.linkage.param_formulas ?? {})
          .filter(([, ids]) => ids.some((id) => entry.formulas[id]?.anchors.some((x) => x.param === a.param)))
          .map(([k]) => k);
        expect(bound).toContain(a.param);
      }
      for (const f of Object.values(entry.formulas)) {
        for (const a of f.anchors) {
          expect(f.html).toContain(`data-sym="${a.param}"`);
        }
      }
    }
  });
});
