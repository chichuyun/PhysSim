import { describe, expect, it } from "vitest";
import validAirdrop from "@content/schemas/examples/valid/airdrop-drag.json";
import missingPitfall from "@content/schemas/examples/invalid/missing_pitfall.json";
import extraStudentId from "@content/schemas/examples/invalid/extra_student_id.json";
import { validateManifest } from "../src/lib/content/manifest";

describe("manifest schema v0.1 validation (Ajv)", () => {
  it("accepts the valid airdrop example", () => {
    const res = validateManifest(validAirdrop);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.manifest.title).toBe("空投物资的有阻力弹道模拟");
  });

  it("rejects a manifest without pitfall", () => {
    const res = validateManifest(missingPitfall);
    expect(res.ok).toBe(false);
  });

  it("rejects unexpected fields such as student_id", () => {
    const res = validateManifest(extraStudentId);
    expect(res.ok).toBe(false);
  });

  it("rejects an unknown schema_version and engine", () => {
    const bad = structuredClone(validAirdrop) as Record<string, unknown>;
    bad.schema_version = "9.9";
    bad.engine = "unknown-engine";
    const res = validateManifest(bad);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.length).toBeGreaterThanOrEqual(2);
  });

  it("flags limits that are checked by the Python semantic layer", () => {
    // reviewed=false and duplicate ids are valid at JSON Schema level; the CI
    // semantic validator (scripts/validate_content.py) is responsible for them.
    const unreviewed = structuredClone(validAirdrop) as Record<string, unknown>;
    unreviewed.reviewed = false;
    expect(validateManifest(unreviewed).ok).toBe(true);
  });
});
