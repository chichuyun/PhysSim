import generated from "@content/generated/formulas.json";

export interface PrerenderedFormula {
  html: string;
  anchors: { param: string; symbol: string; count: number }[];
}

interface GeneratedFormulas {
  generator: string;
  katex_version: string;
  output: string;
  trust: boolean;
  manifests: Record<string, { id: string; chapter_id: number; formulas: Record<string, PrerenderedFormula> }>;
}

const data = generated as unknown as GeneratedFormulas;

/** Static HTML+MathML rendered at build time (katex.renderToString, trust:false). */
export function formulaHtml(manifestId: string, formulaId: string): string {
  return data.manifests[manifestId]?.formulas[formulaId]?.html ?? "";
}

export function formulaAnchors(manifestId: string, formulaId: string): { param: string; symbol: string; count: number }[] {
  return data.manifests[manifestId]?.formulas[formulaId]?.anchors ?? [];
}

export function prerenderedManifestIds(): string[] {
  return Object.keys(data.manifests);
}

export const prerenderMeta = {
  generator: data.generator,
  katexVersion: data.katex_version,
  output: data.output,
  trust: data.trust,
};
