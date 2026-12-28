import { describe, expect, it } from "vitest";
import { mathDebugTokens, measureMath } from "../src/lib/viz/mathText";

describe("canvas math typesetter", () => {
  it("tokenizes variables, scripts, Greek letters and units", () => {
    const tokens = mathDebugTokens("\\theta_1 = 2.0^\\circ,\\quad \\omega = 1.2\\,\\mathrm{rad/s}");
    const text = tokens.map((t) => t.text).join("");
    expect(text).toContain("θ");
    expect(text).toContain("ω");
    expect(text).toContain("2.0");
    expect(text).toContain("rad/s");
    expect(tokens.find((t) => t.text === "θ")?.italic).toBe(true);
    const sub = tokens.filter((t) => t.script === "sub").map((t) => t.text).join("");
    expect(sub).toContain("1");
  });

  it("keeps \\text upright (including CJK) and operators upright", () => {
    const tokens = mathDebugTokens("\\text{水平位移 }x\\,/\\,\\mathrm{m} + 1");
    expect(tokens.some((t) => t.text.includes("水平位移") && !t.italic)).toBe(true);
    expect(tokens.find((t) => t.text === "x")?.italic).toBe(true);
    expect(tokens.find((t) => t.text === "+")?.italic).toBe(false);
  });

  it("handles fractions, roots, accents and relation symbols", () => {
    const tokens = mathDebugTokens("\\frac{a}{b}+\\sqrt{x}+\\vec{v}+\\dot{\\theta}\\approx 2");
    const texts = tokens.map((t) => t.text);
    expect(texts).toContain("a");
    expect(texts).toContain("b");
    expect(texts).toContain("v");
    expect(texts).toContain("θ");
    expect(texts).toContain("≈");
    expect(tokens.some((t) => t.script === "sup" && t.text === "a")).toBe(true);
    expect(tokens.some((t) => t.script === "sub" && t.text === "b")).toBe(true);
  });

  it("puts math-mode spacing around relations and after punctuation", () => {
    const tokens = mathDebugTokens("E=mc^2; t=1, x:y");
    expect(tokens.find((t) => t.text === "=")?.spaced).toBe(true);
    expect(tokens.find((t) => t.text === ";")?.spaced).toBe(true);
    expect(tokens.find((t) => t.text === ",")?.spaced).toBe(true);
    const ctx = { font: "", measureText: (t: string) => ({ width: t.length * 6 }) } as unknown as CanvasRenderingContext2D;
    expect(measureMath(ctx, "a=b", 12)).toBeGreaterThan(measureMath(ctx, "ab", 12) + 5);
    expect(measureMath(ctx, "a,b", 12)).toBeGreaterThan(measureMath(ctx, "ab", 12) + 1.5);
  });

  it("renders the set-membership relation used by interval labels", () => {
    const tokens = mathDebugTokens("t\\in[0,4]\\,\\mathrm{s}");
    expect(tokens.map((t) => t.text).join("")).toContain("∈");
    expect(tokens.find((t) => t.text === "∈")?.spaced).toBe(true);
  });
});
