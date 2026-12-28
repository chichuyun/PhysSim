import { describe, expect, it } from "vitest";
import { splitInlineMath, texToPlain } from "../src/lib/viz/inlineMath";

describe("inline math label splitting", () => {
  it("leaves labels without math as one plain segment", () => {
    expect(splitInlineMath("能量漂移")).toEqual([{ math: false, value: "能量漂移" }]);
    expect(splitInlineMath("")).toEqual([]);
  });

  it("turns $...$ spans into math segments while keeping surrounding prose", () => {
    expect(splitInlineMath("初始角 $\\theta_1$ 与 $\\omega_1$")).toEqual([
      { math: false, value: "初始角 " },
      { math: true, value: "\\theta_1" },
      { math: false, value: " 与 " },
      { math: true, value: "\\omega_1" },
    ]);
    expect(splitInlineMath("$\\lambda(t)$")).toEqual([{ math: true, value: "\\lambda(t)" }]);
  });

  it("keeps an unmatched dollar as plain text instead of dropping content", () => {
    expect(splitInlineMath("成本 $5 元")).toEqual([
      { math: false, value: "成本 " },
      { math: false, value: "$5 元" },
    ]);
    expect(splitInlineMath("$x")).toEqual([{ math: false, value: "$x" }]);
  });

  it("builds a readable fallback for accessibility labels", () => {
    expect(texToPlain("\\theta_1")).toBe("θ₁");
    expect(texToPlain("\\lambda")).toBe("λ");
    expect(texToPlain("120^\\circ")).toBe("120°");
    expect(texToPlain("P_L + P_R \\equiv 1")).toContain("≡");
  });
});
