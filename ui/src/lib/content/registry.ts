import { validateManifest, type SimulationManifest } from "./manifest";

const modules = import.meta.glob("../../../../content/simulations/*.json", { eager: true }) as Record<
  string,
  { default: unknown }
>;

const loaded: SimulationManifest[] = [];
for (const [path, mod] of Object.entries(modules)) {
  const res = validateManifest(mod.default);
  if (!res.ok) {
    throw new Error(`invalid manifest ${path}: ${res.errors.join("; ")}`);
  }
  loaded.push(res.manifest);
}

export const manifests: SimulationManifest[] = loaded.sort(
  (a, b) => a.chapter_id - b.chapter_id || a.title.localeCompare(b.title, "zh-CN"),
);

export function manifestById(id: string): SimulationManifest | undefined {
  return manifests.find((m) => m.id === id);
}

export function manifestByTitle(title: string): SimulationManifest | undefined {
  return manifests.find((m) => m.title === title);
}
