import { describe, expect, it } from "vitest";
import catalog from "@content/catalog.json";

describe("content catalog", () => {
  it("covers 8 chapters and 65 topics with per-chapter counts", () => {
    expect(catalog.chapters).toHaveLength(8);
    expect(catalog.total).toBe(65);
    let sum = 0;
    for (const ch of catalog.chapters) {
      expect(ch.topics).toHaveLength(ch.total);
      sum += ch.total;
    }
    expect(sum).toBe(65);
  });

  it("keeps chapter 0 and 7 on the parallel track and others on main", () => {
    for (const ch of catalog.chapters) {
      const expected = ch.id === 0 || ch.id === 7 ? "parallel" : "main";
      expect(ch.track).toBe(expected);
    }
  });
});
