import Ajv, { type ErrorObject, type ValidateFunction } from "ajv";
import schema from "@content/schemas/manifest.v0.1.schema.json";
import type { PhysSimSimulationManifestV01 } from "@content/schemas/manifest.v0.1.d.ts";

const ajv = new Ajv({ allErrors: true, strict: false, logger: false });
const validateFn: ValidateFunction = ajv.compile(schema);

export type SimulationManifest = PhysSimSimulationManifestV01;
export type ManifestValidation =
  | { ok: true; manifest: SimulationManifest }
  | { ok: false; errors: string[] };

function describe(errors: ErrorObject[] | null | undefined): string[] {
  return (errors ?? []).map((e) => `${e.instancePath || "/"} ${e.message ?? "invalid"}`.trim());
}

/** Runtime validation against the Rust-generated JSON Schema (schema v0.1). */
export function validateManifest(input: unknown): ManifestValidation {
  if (validateFn(input)) {
    return { ok: true, manifest: input as SimulationManifest };
  }
  return { ok: false, errors: describe(validateFn.errors) };
}
