import { describe, expect, it } from "vitest";
import { sciLabel, sciTex } from "../src/lib/viz/sci";

describe("scientific notation", () => {
  it("formats numbers as TeX powers of ten instead of JavaScript e-notation", () => {
    expect(sciTex(2e-6)).toBe("2.0\\times 10^{-6}");
    expect(sciTex(-1.4e-13)).toBe("-1.4\\times 10^{-13}");
    expect(sciTex(9.4e-9)).toBe("9.4\\times 10^{-9}");
    expect(sciTex(9.96e-9)).toBe("1.0\\times 10^{-8}");
    expect(sciTex(0)).toBe("0");
    expect(sciLabel(2e-6)).toBe("$2.0\\times 10^{-6}$");
    expect(sciLabel(2e-6)).not.toContain("e-6");
  });
});
