/**
 * Split mixed DOM text into plain and inline-math segments.
 *
 * Adapter labels stay readable in source and for screen readers, e.g.
 * "初始角 $\theta_1$". MixedTex draws the odd segments with the bundled
 * Canvas LaTeX typesetter and leaves the prose in the normal token font.
 */
export interface InlinePiece {
  math: boolean;
  value: string;
}

export function splitInlineMath(text: string): InlinePiece[] {
  const out: InlinePiece[] = [];
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf("$", i);
    if (start < 0) {
      out.push({ math: false, value: text.slice(i) });
      break;
    }
    if (start > i) out.push({ math: false, value: text.slice(i, start) });
    const end = text.indexOf("$", start + 1);
    if (end < 0) {
      // An unmatched dollar is ordinary text, never silently dropped.
      out.push({ math: false, value: text.slice(start) });
      break;
    }
    out.push({ math: true, value: text.slice(start + 1, end) });
    i = end + 1;
  }
  return out;
}

const GREEK: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε",
  zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ",
  lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ",
  tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π",
  Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  infty: "∞", pm: "±", mp: "∓", times: "×", cdot: "·", approx: "≈", sim: "∼",
  le: "≤", leq: "≤", ge: "≥", geq: "≥", neq: "≠", ne: "≠", propto: "∝", to: "→",
  rightarrow: "→", leftarrow: "←", equiv: "≡", div: "÷", ll: "≪", gg: "≫",
  prime: "′", partial: "∂", nabla: "∇", sum: "∑", prod: "∏", int: "∫", sqrt: "√",
  ldots: "…", cdots: "⋯", langle: "⟨", rangle: "⟩",
};
const SUB_DIGITS = "₀₁₂₃₄₅₆₇₈₉";
const SUP_DIGITS = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/** Readable plain-text fallback for an inline TeX fragment (aria labels only). */
export function texToPlain(tex: string): string {
  let s = tex
    .replace(/\^\\circ/g, "°")
    .replace(/\\circ/g, "°")
    .replace(/\\text\{([^}]*)\}/g, "$1")
    .replace(/\\mathrm\{([^}]*)\}/g, "$1")
    .replace(/\\(?:,|;|:|!|quad|qquad|\s)/g, " ")
    .replace(/\\([A-Za-z]+)/g, (_, name: string) => GREEK[name] ?? name)
    .replace(/[{}]/g, "");
  s = s.replace(/_([0-9])/g, (_, d: string) => SUB_DIGITS[Number(d)]);
  s = s.replace(/\^([0-9])/g, (_, d: string) => SUP_DIGITS[Number(d)]);
  return s.replace(/\s+/g, " ").trim();
}

/**
 * Normalise user-facing prose without touching existing TeX segments:
 *  - scientific notation `1.2e-3` becomes inline LaTeX `1.2\times10^{-3}`;
 *  - raw ASCII formula runs containing =, ^, _, ≤ or ≥ are wrapped in `$...$`.
 * This is intentionally conservative; ordinary words without operators are untouched.
 */
export function normalizeMixedText(text: string): string {
  const first = splitInlineMath(text).map((p) => p.math ? `$${p.value}$` : p.value.replace(/(?<![A-Za-z0-9_.])([+-]?\d+(?:\.\d+)?)e([+-]?\d+)(?![A-Za-z0-9_])/gi, (_m, a: string, b: string) => `$${a}\\times10^{${Number(b)}}$`)).join("");
  const wrap = (s: string) => s.replace(/[A-Za-z0-9Α-ωΔδλσγηφθμαβτνχψω²³⁰¹⁴₀₁₂₃₄₅₆₇₈₉()\[\]{}.\+\-−·×/^_=<>≤≥, ]+/g, (run) => {
    const t = run.trim();
    if (!/[=^_≤≥]/.test(t) || !/[A-Za-zΑ-ωΔδλσγηφθμαβτνχψω]/.test(t)) return run;
    return run.replace(t, `$${t}$`);
  });
  return splitInlineMath(first).map((p) => p.math ? `$${p.value}$` : wrap(p.value)).join("");
}
