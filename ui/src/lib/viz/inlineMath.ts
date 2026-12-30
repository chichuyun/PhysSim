import { pow10Tex } from "./sci";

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
const SUB_DIGITS = "\u2080₁₂₃₄₅₆₇₈₉";
const SUP_DIGITS = "⁰¹²³⁴⁵⁶⁷⁸⁹";

// Raw Unicode maths glyphs are converted to TeX so they are always drawn by
// the formula typesetter (KaTeX_Math / KaTeX_Main) instead of the prose font.
const UNICODE_TEX: Record<string, string> = {
  α: "\\alpha", β: "\\beta", γ: "\\gamma", δ: "\\delta", ε: "\\epsilon", ϵ: "\\epsilon",
  ζ: "\\zeta", η: "\\eta", θ: "\\theta", ϑ: "\\vartheta", ι: "\\iota", κ: "\\kappa",
  λ: "\\lambda", μ: "\\mu", ν: "\\nu", ξ: "\\xi", π: "\\pi", ρ: "\\rho", ς: "\\sigma",
  σ: "\\sigma", τ: "\\tau", υ: "\\upsilon", φ: "\\phi", ϕ: "\\phi", χ: "\\chi",
  ψ: "\\psi", ω: "\\omega", Γ: "\\Gamma", Δ: "\\Delta", Θ: "\\Theta", Λ: "\\Lambda",
  Ξ: "\\Xi", Π: "\\Pi", Σ: "\\Sigma", Φ: "\\Phi", Ψ: "\\Psi", Ω: "\\Omega",
  "±": "\\pm", "∓": "\\mp", "×": "\\times", "÷": "\\div", "·": "\\cdot",
  "≈": "\\approx", "≤": "\\le", "≥": "\\ge", "∞": "\\infty", "∝": "\\propto",
  "≠": "\\neq", "≡": "\\equiv", "∼": "\\sim", "≪": "\\ll", "≫": "\\gg",
  "∈": "\\in", "→": "\\to", "←": "\\leftarrow", "∂": "\\partial", "∇": "\\nabla",
  "∑": "\\sum", "∏": "\\prod", "∫": "\\int", "⟨": "\\langle", "⟩": "\\rangle",
  "…": "\\ldots", "⋯": "\\cdots", "°": "^{\\circ}", "′": "^\\prime", "″": "^{\\prime\\prime}",
  "℃": "^{\\circ}\\text{C}", "√": "\\sqrt{}",
};
const UNICODE_MATH_SET = new Set(Object.keys(UNICODE_TEX));
const SUP_TO_ASCII: Record<string, string> = {
  "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6",
  "⁷": "7", "⁸": "8", "⁹": "9", "⁺": "+", "⁻": "-",
};
const SUB_TO_ASCII: Record<string, string> = {
  "\u2080": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6",
  "₇": "7", "₈": "8", "₉": "9",
};
const FORMULA_RUN =
  /[A-Za-z0-9()\[\]{}.+\-−/^_=<>≤≥, \u{00b9}\u{00b2}\u{00b3}\u{0370}-\u{03ff}\u{2070}-\u{209f}°±∓×÷·≈∞∝√≠≡∼≪≫∈→←∂∇∑∏∫⟨⟩…⋯′″℃]+/gu;

function unicodeToTex(text: string): string {
  let s = text;
  for (let i = 0; i < 4; i++) {
    s = s.replace(/√\(([^()]*)\)/g, (_m, inner: string) => `\\sqrt{${inner}}`);
  }
  s = s.replace(/√([A-Za-z0-9]+)/g, (_m, inner: string) => `\\sqrt{${inner}}`);
  s = s.replace(/°C/g, "^{\\circ}\\text{C}");
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+/g, (run) => `^{${[...run].map((c) => SUP_TO_ASCII[c] ?? c).join("")}}`);
  s = s.replace(/[\u2080₁₂₃₄₅₆₇₈₉]+/g, (run) => `_{${[...run].map((c) => SUB_TO_ASCII[c] ?? c).join("")}}`);
  // SI prefix mu belongs with an upright unit symbol, e.g. μm -> \mu\text{m}.
  s = s.replace(/μ([A-Za-z]+)/g, (_m, unit: string) => `\\mu\\text{${unit}}`);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const mapped = UNICODE_TEX[ch];
    if (mapped) {
      out += mapped;
      // A TeX control word must be separated from a following Latin letter.
      if (/[A-Za-z]/.test(s[i + 1] ?? "") && /\\[A-Za-z]+$/.test(mapped)) out += " ";
    } else {
      out += ch;
    }
  }
  return out;
}

function hasUnicodeMath(text: string): boolean {
  for (const ch of text) {
    if (UNICODE_MATH_SET.has(ch) || ch in SUP_TO_ASCII || ch in SUB_TO_ASCII) return true;
  }
  return false;
}

/** Readable plain-text fallback for an inline TeX fragment (aria labels only). */
export function texToPlain(tex: string): string {
  let s = tex
    .replace(/\^\\circ/g, "°")
    .replace(/\\circ/g, "°")
    .replace(/\\text\{([^}]*)\}/g, "$1")
    .replace(/\\text\{([^}]*)\}/g, "$1")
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
/**
 * Tighten prose punctuation around inline formulas without touching math content:
 * spaces between Chinese text/full-width punctuation and an inline formula are
 * removed, as are stray half-width spaces after Chinese punctuation.
 */
export function tightenInlineMathParts(parts: InlinePiece[]): InlinePiece[] {
  const out = parts.map((p) => ({ ...p }));
  const edge = /[\u4e00-\u9fff，。；：！？、（）《》“”‘’]/;
  for (let i = 0; i < out.length; i++) {
    if (!out[i].math) continue;
    const prev = out[i - 1];
    if (prev && !prev.math) {
      const m = prev.value.match(/ +$/);
      if (m) {
        const rest = prev.value.slice(0, -m[0].length);
        if (rest && edge.test(rest.slice(-1))) prev.value = rest;
      }
    }
    const next = out[i + 1];
    if (next && !next.math) {
      const m = next.value.match(/^ +/);
      if (m) {
        const ch = next.value[m[0].length] ?? "";
        if (ch && edge.test(ch)) next.value = next.value.slice(m[0].length);
      }
    }
  }
  for (const p of out) {
    if (!p.math) p.value = p.value.replace(/([，。；：！？、]) +/g, "$1").replace(/ +([，。；：！？、])/g, "$1");
  }
  return out;
}

export function normalizeMixedText(text: string, wrapRaw = true): string {
  const first = splitInlineMath(text).map((p) => p.math ? `$${unicodeToTex(p.value)}$` : p.value.replace(/(?<![A-Za-z0-9_.])([+-]?\d+(?:\.\d+)?)e([+-]?\d+)(?![A-Za-z0-9_])/gi, (_m, a: string, b: string) => `$${pow10Tex(Number(b), a)}$`)).join("");
  // Result-figure provenance strings mix version labels and prose with real
  // formulas. Only explicit $...$ math and scientific notation belong to the
  // formula engine there; never promote an ASCII run merely because it has an
  // equals sign, a hyphen or a version number.
  if (!wrapRaw) return first;
  const wrap = (s: string) => s.replace(FORMULA_RUN, (run) => {
    const t = run.trim();
    // File names and data paths are prose/code references, not mathematics.
    // In particular their underscores must stay visible instead of becoming subscripts.
    if (/\.(?:json|csv|tsv|txt|md|png|svg|pdf)\b/i.test(t) || /\b(?:data|temp)\/[A-Za-z0-9_.-/]+/.test(t)) return run;
    const unicode = hasUnicodeMath(t);
    if (!unicode && (!/[=^_≤≥]/.test(t) || !/[A-Za-zΑ-ωΔδλσγηφθμαβτνχψω]/.test(t))) return run;
    return run.replace(t, `$${unicodeToTex(t)}$`);
  });
  return splitInlineMath(first).map((p) => p.math ? `$${p.value}$` : wrap(p.value)).join("");
}
