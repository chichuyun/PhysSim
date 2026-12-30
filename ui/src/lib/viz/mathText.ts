/**
 * Lightweight LaTeX math typesetter for Canvas 2D (M1.5 UI polish).
 *
 * Canvas has no DOM, so KaTeX HTML cannot be drawn directly. This module
 * typesets a practical LaTeX subset with the KaTeX fonts already shipped with
 * the app (KaTeX_Main / KaTeX_Math): italic math variables, upright digits,
 * operators and units, real sub/superscripts, Greek letters, common accents,
 * \text, \text (CJK via the Song token) and simple fractions/roots.
 *
 * It is used for every formula shown on the animation stage, chart axes,
 * legends and annotations so that canvas labels match the build-time KaTeX
 * formulas in the info card.
 */

export type MathAlign = "left" | "center" | "right";
export type MathBaseline = "alphabetic" | "middle" | "top" | "bottom";

export interface MathDrawOptions {
  size?: number;
  color?: string;
  align?: MathAlign;
  baseline?: MathBaseline;
  italic?: boolean;
  weight?: string;
}

const MATH_MAIN = '"KaTeX_Main", "PhysSim Bookman", "PhysSim Song", serif';
const MATH_MATH = '"KaTeX_Math", "KaTeX_Main", "PhysSim Song", serif';
const MATH_TEXT = '"PhysSim Song", "KaTeX_Main", serif';
const MATH_MONO = '"KaTeX_Typewrite", "PhysSim Mono", "PhysSim Song", monospace';
const MATH_FUNCTIONS = new Set([
  "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "coth", "sech", "csch",
  "sin", "cos", "tan", "cot", "sec", "csc", "sinc", "ln", "log", "exp",
  "lim", "max", "min", "det", "dim", "ker", "deg", "gcd", "sgn", "erf", "mod", "arg",
]);

const GREEK_LOWER: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε",
  zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ",
  lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ",
  tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω", varpi: "ϖ",
};
const GREEK_UPPER: Record<string, string> = {
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π",
  Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
};
const SYMBOLS: Record<string, string> = {
  infty: "∞", partial: "∂", cdot: "·", times: "×", approx: "≈", le: "≤", leq: "≤",
  ge: "≥", geq: "≥", pm: "±", mp: "∓", to: "→", rightarrow: "→", leftarrow: "←",
  propto: "∝", sim: "∼", equiv: "≡", ldots: "…", cdots: "⋯", prime: "′",
  circ: "∘", degree: "°", div: "÷", ll: "≪", gg: "≫", neq: "≠", ne: "≠",
  langle: "⟨", rangle: "⟩", int: "∫", sum: "∑", prod: "∏", nabla: "∇",
  uparrow: "↑", downarrow: "↓",
  in: "∈",
};

const SPACES: Record<string, number> = {
  ",": 0.1667, ":": 0.2222, ";": 0.2778, "!": -0.1667, " ": 0.25, quad: 1, qquad: 2,
};
const ACCENTS: Record<string, string> = { dot: "dot", ddot: "ddot", bar: "ba", overline: "ba", vec: "vec", hat: "hat", tilde: "tilde" };
// TeX spacing around operators: thick space (5/18 em) around relations and
// medium space (4/18 em) around binary operators. Punctuation gets a
// thin space (3/18 em) after it, matching math-mode ",;" rather than
// running them straight into the next token.
const RELATIONS = new Set(["=", "<", ">", "≈", "≤", "≥", "→", "←", "∝", "∼", "≡", "≠", "≪", "≫", "∈"]);
const BINARY = new Set(["+", "-", "−", "±", "∓", "×", "·", "÷", "/"]);
const PUNCT = new Set([",", ";", ":"]);
const REL_GAP = 5 / 18;
const BIN_GAP = 4 / 18;
const PUNCT_GAP = 3 / 18;

interface Run {
  kind: "run";
  text: string;
  font: "main" | "math" | "text" | "mono";
  italic: boolean;
  spaced: boolean;
  w: number;
}
interface Space {
  kind: "space";
  em: number;
}
interface Scripts {
  kind: "scripts";
  base: Item | null;
  sub: Item[] | null;
  sup: Item[] | null;
  w: number;
  subW: number;
  supW: number;
  baseW: number;
}
interface Accent {
  kind: "accent";
  accent: string;
  base: Item[];
  w: number;
}
interface Frac {
  kind: "frac";
  num: Item[];
  den: Item[];
  w: number;
  numW: number;
  denW: number;
}
interface Root {
  kind: "root";
  body: Item[];
  w: number;
  bodyW: number;
}
type Item = Run | Space | Scripts | Accent | Frac | Root;

type Group = Item[];

interface Ctx2D {
  font: string;
  measureText(text: string): { width: number };
}

function measureRun(ctx: Ctx2D, text: string, font: Run["font"], italic: boolean, size: number): number {
  const family = font === "math" ? MATH_MATH : font === "text" ? MATH_TEXT : font === "mono" ? MATH_MONO : MATH_MAIN;
  ctx.font = `${italic ? "italic " : ""}${size}px ${family}`;
  return ctx.measureText(text).width;
}

function fontOf(font: Run["font"], italic: boolean, size: number, weight = ""): string {
  const family = font === "math" ? MATH_MATH : font === "text" ? MATH_TEXT : font === "mono" ? MATH_MONO : MATH_MAIN;
  const style = italic ? "italic " : "";
  return `${style}${weight ? `${weight} ` : ""}${size}px ${family}`;
}

/**
 * Parser for the supported LaTeX subset. Produces a flat item list that can be
 * measured and drawn without a DOM.
 */
class Parser {
  private pos = 0;
  constructor(private src: string, private ctx: Ctx2D, private size: number) {}

  parse(): Group {
    const items = this.parseList("math", false);
    return items;
  }

  private peek(): string {
    return this.src[this.pos] ?? "";
  }

  private readCommand(): string {
    // assumes current char is backslash
    this.pos += 1;
    const m = /^[a-zA-Z]+/.exec(this.src.slice(this.pos));
    if (m) {
      this.pos += m[0].length;
      return m[0];
    }
    const ch = this.src[this.pos] ?? "";
    this.pos += 1;
    return ch;
  }

  private readRawGroup(): string {
    this.skipSpaces();
    if (this.peek() !== "{") {
      const ch = this.peek();
      this.pos += 1;
      return ch;
    }
    this.pos += 1;
    let depth = 1;
    let out = "";
    while (this.pos < this.src.length && depth > 0) {
      const ch = this.src[this.pos++];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      if (depth > 0) out += ch;
    }
    return out;
  }

  private skipSpaces(): void {
    while (this.peek() === " ") this.pos += 1;
  }

  private parseArg(mode: "math" | "rm" | "text"): Group {
    this.skipSpaces();
    if (this.peek() === "{") {
      this.pos += 1;
      const items = this.parseList(mode, true);
      if (this.peek() === "}") this.pos += 1;
      return items;
    }
    // single token argument
    const ch = this.peek();
    if (!ch) return [];
    if (ch === "\\") {
      const cmd = this.readCommand();
      const one = this.commandToItem(cmd, mode);
      return one ? [one] : [];
    }
    this.pos += 1;
    return [this.charToRun(ch, mode, false)];
  }

  private parseList(mode: "math" | "rm" | "text", stopAtBrace: boolean): Group {
    const out: Group = [];
    while (this.pos < this.src.length) {
      const ch = this.peek();
      if (stopAtBrace && ch === "}") break;
      if (ch === " ") {
        this.pos += 1;
        if (mode === "text") out.push(this.makeRun(" ", "text", false));
        continue;
      }
      if (ch === "{") {
        this.pos += 1;
        const inner = this.parseList(mode, true);
        if (this.peek() === "}") this.pos += 1;
        out.push(...inner);
        continue;
      }
      if (ch === "}" && !stopAtBrace) {
        this.pos += 1;
        continue;
      }
      if (ch === "\\") {
        const cmd = this.readCommand();
        this.handleCommand(cmd, mode, out);
        continue;
      }
      if (ch === "_" || ch === "^") {
        this.pos += 1;
        const script = this.parseArg(mode);
        this.attachScript(out, ch === "_" ? "sub" : "sup", script);
        continue;
      }
      if (mode !== "text" && /[A-Za-z]/.test(ch)) {
        let end = this.pos;
        while (end < this.src.length && /[A-Za-z]/.test(this.src[end])) end += 1;
        const word = this.src.slice(this.pos, end);
        if (MATH_FUNCTIONS.has(word)) {
          this.pos = end;
          out.push(this.makeRun(word, "main", false, true));
          out.push({ kind: "space", em: 0.12 });
          continue;
        }
      }
      this.pos += 1;
      out.push(this.charToRun(ch, mode, false));
    }
    return out;
  }

  private handleCommand(cmd: string, mode: "math" | "rm" | "text", out: Group): void {
    if (cmd in SPACES) {
      out.push({ kind: "space", em: SPACES[cmd] });
      return;
    }
    if (cmd === "left" || cmd === "right") {
      // Delimiters are rendered as ordinary characters by the following token.
      this.skipSpaces();
      if (this.peek() === "\\") {
        const d = this.readCommand();
        const mapped = SYMBOLS[d] ?? d;
        out.push(this.makeRun(mapped, "main", false));
      } else {
        const d = this.peek();
        if (d && d !== ".") out.push(this.charToRun(d, mode, false));
        this.pos += 1;
      }
      return;
    }
    if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
      const num = this.parseArg(mode === "text" ? "rm" : mode);
      const den = this.parseArg(mode === "text" ? "rm" : mode);
      const numW = measureItems(this.ctx, num, this.size * 0.82, this.size);
      const denW = measureItems(this.ctx, den, this.size * 0.82, this.size);
      out.push({ kind: "frac", num, den, numW, denW, w: Math.max(numW, denW) + this.size * 0.22 });
      return;
    }
    if (cmd === "sqrt") {
      const body = this.parseArg(mode);
      const bw = measureItems(this.ctx, body, this.size, this.size);
      out.push({ kind: "root", body, bodyW: bw, w: bw + this.size * 0.62 });
      return;
    }
    if (cmd in ACCENTS) {
      const base = this.parseArg(mode);
      const w = measureItems(this.ctx, base, this.size, this.size);
      out.push({ kind: "accent", accent: ACCENTS[cmd], base, w });
      return;
    }
    if (cmd === "text" || cmd === "textrm" || cmd === "mbox") {
      const raw = this.readRawGroup();
      // \text is upright text with tight kerning, but still supports scripts,
      // braces and symbols (e.g. \text{s}^{-1}, \text{J}\,\text{mol}^{-1}\,\text{K}^{-1}).
      out.push(...this.parseTextMath(raw));
      return;
    }
    if (cmd === "operatorname" || cmd === "rm") {
      const raw = this.readRawGroup();
      const inner = new Parser(raw, this.ctx, this.size).parseMixedRigid();
      out.push(...inner);
      return;
    }
    if (cmd === "mathbf" || cmd === "mathit") {
      const raw = this.readRawGroup();
      out.push(...this.parseRawText(raw, cmd === "mathit" ? "math" : "rm"));
      return;
    }
    if (cmd === "textstyle" || cmd === "displaystyle" || cmd === "limits" || cmd === "nolimits") return;
    if (cmd === "\\") {
      out.push({ kind: "space", em: 0.6 });
      return;
    }
    if (cmd in GREEK_LOWER) {
      const r = this.makeRun(GREEK_LOWER[cmd], "math", true);
      out.push(r);
      return;
    }
    if (cmd in GREEK_UPPER) {
      out.push(this.makeRun(GREEK_UPPER[cmd], "main", false));
      return;
    }
    if (cmd in SYMBOLS) {
      out.push(this.makeRun(SYMBOLS[cmd], "main", false));
      return;
    }
    if (MATH_FUNCTIONS.has(cmd)) {
      out.push(this.makeRun(cmd, "main", false, true));
      out.push({ kind: "space", em: 0.12 });
      return;
    }
    if (cmd === "quad" || cmd === "qquad") {
      out.push({ kind: "space", em: SPACES[cmd] });
      return;
    }
    if (cmd === "%" || cmd === "{" || cmd === "}" || cmd === "|" || cmd === "#" || cmd === "&" || cmd === "_") {
      out.push(this.makeRun(cmd, mode === "text" ? "text" : "main", false));
      return;
    }
    if (cmd === " ") {
      out.push({ kind: "space", em: 0.25 });
      return;
    }
    // Unknown command: show upright, keeps labels visible instead of dropping text.
    out.push(this.makeRun(cmd, "main", false));
  }

  private parseRawText(raw: string, mode: "text" | "rm" | "math"): Group {
    // Plain text mode keeps spaces as one rigid run; other modes go through
    // the rigid mixed parser so scripts stay supported.
    if (mode === "text") {
      return raw.length ? [this.makeRun(raw, "text", false, true)] : [];
    }
    return new Parser(raw, this.ctx, this.size).parseMixedRigid();
  }

  /**
   * Upright text group (\text{...}): tight word kerning while still honoring
   * sub/superscripts, braces and math symbols, e.g. \text{m/s}^{2},
   * \text{s}^{-1}, \text{J}\,\text{mol}^{-1}\,\text{K}^{-1}.
   */
  private parseTextMath(raw: string): Group {
    const out: Group = [];
    let buf = "";
    const flush = () => {
      if (buf) {
        out.push(this.makeRun(buf, "text", false, true));
        buf = "";
      }
    };
    const readGroup = (start: number): [string, number] => {
      // start is the index just after "{"
      let depth = 1;
      let j = start;
      while (j < raw.length && depth > 0) {
        if (raw[j] === "{") depth += 1;
        else if (raw[j] === "}") depth -= 1;
        if (depth > 0) j += 1;
      }
      return [raw.slice(start, j), depth === 0 ? j + 1 : j];
    };
    let i = 0;
    while (i < raw.length) {
      const ch = raw[i];
      if (ch === "\\") {
        let j = i + 1;
        if (j >= raw.length) break;
        if (/[A-Za-z]/.test(raw[j])) {
          while (j < raw.length && /[A-Za-z]/.test(raw[j])) j += 1;
          const cmd = raw.slice(i + 1, j);
          i = j;
          if (cmd in SPACES || cmd === "quad" || cmd === "qquad") {
            flush();
            out.push({ kind: "space", em: cmd in SPACES ? SPACES[cmd] : SPACES[cmd] });
            continue;
          }
          if (cmd === "mathcal" || cmd === "mathbb") {
            while (i < raw.length && raw[i] === " ") i += 1;
            if (raw[i] === "{") {
              const [inner, next] = readGroup(i + 1);
              i = next;
              flush();
              out.push(...this.parseTextMath(inner));
            }
            continue;
          }
          if (cmd === "text" || cmd === "textrm" || cmd === "mbox") {
            while (i < raw.length && raw[i] === " ") i += 1;
            if (raw[i] === "{") {
              const [inner, next] = readGroup(i + 1);
              i = next;
              flush();
              out.push(...this.parseTextMath(inner));
            }
            continue;
          }
          if (cmd === "%" || cmd === "_" || cmd === "&" || cmd === "#") {
            buf += cmd;
            continue;
          }
          if (cmd === "{" || cmd === "}" || cmd === "|") {
            flush();
            out.push(this.makeRun(cmd, "main", false));
            continue;
          }
          flush();
          if (cmd in GREEK_LOWER) out.push(this.makeRun(GREEK_LOWER[cmd], "math", true));
          else if (cmd in GREEK_UPPER) out.push(this.makeRun(GREEK_UPPER[cmd], "main", false));
          else if (cmd in SYMBOLS) out.push(this.makeRun(SYMBOLS[cmd], "main", false));
          else out.push(this.makeRun(cmd, "main", false));
          continue;
        }
        // Single-character command such as \, \; \! \{ \% or "\ ".
        const sym = raw[j];
        i = j + 1;
        if (sym === " " || sym === "," || sym === ":" || sym === ";" || sym === "!") {
          flush();
          out.push({ kind: "space", em: sym === " " ? 0.25 : SPACES[sym] });
          continue;
        }
        if (sym === "\\") {
          flush();
          out.push({ kind: "space", em: 0.6 });
          continue;
        }
        if (sym === "%" || sym === "_" || sym === "&" || sym === "#") {
          buf += sym;
          continue;
        }
        if (sym === "{" || sym === "}" || sym === "|") {
          flush();
          out.push(this.makeRun(sym, "main", false));
          continue;
        }
        flush();
        out.push(this.makeRun(sym, "main", false));
        continue;
      }
      if (ch === "{") {
        const [inner, next] = readGroup(i + 1);
        i = next;
        flush();
        out.push(...this.parseTextMath(inner));
        continue;
      }
      if (ch === "}") {
        i += 1;
        continue;
      }
      if (ch === "_" || ch === "^") {
        const which = ch === "_" ? "sub" : "sup";
        i += 1;
        let argRaw = "";
        if (raw[i] === "{") {
          const [inner, next] = readGroup(i + 1);
          argRaw = inner;
          i = next;
        } else if (raw[i] === "\\") {
          let j = i + 1;
          if (j < raw.length && /[A-Za-z]/.test(raw[j])) {
            while (j < raw.length && /[A-Za-z]/.test(raw[j])) j += 1;
            argRaw = raw.slice(i, j);
          } else {
            argRaw = raw.slice(i, Math.min(raw.length, i + 2));
            j = i + 2;
          }
          i = j;
        } else if (i < raw.length) {
          argRaw = raw[i];
          i += 1;
        }
        flush();
        this.attachScript(out, which, this.parseTextMath(argRaw));
        continue;
      }
      buf += ch;
      i += 1;
    }
    flush();
    return out;
  }

  parseMixedRigid(): Group {
    // Upright parser: same syntax as math, but Latin letters upright (KaTeX_Main)
    // and binary/relation spacing suppressed.
    const out: Group = [];
    while (this.pos < this.src.length) {
      const ch = this.peek();
      if (ch === " ") {
        this.pos += 1;
        continue;
      }
      if (ch === "{") {
        this.pos += 1;
        const inner = this.parseMixedRigid();
        if (this.peek() === "}") this.pos += 1;
        out.push(...inner);
        continue;
      }
      if (ch === "}") break;
      if (ch === "\\") {
        const cmd = this.readCommand();
        if (cmd in GREEK_LOWER) out.push(this.makeRun(GREEK_LOWER[cmd], "math", true));
        else if (cmd in GREEK_UPPER) out.push(this.makeRun(GREEK_UPPER[cmd], "main", false));
        else if (cmd in SYMBOLS) out.push(this.makeRun(SYMBOLS[cmd], "main", false));
        else if (cmd in SPACES) out.push({ kind: "space", em: SPACES[cmd] });
        else if (cmd === " ") out.push({ kind: "space", em: 0.25 });
        else if (cmd === "\\") out.push({ kind: "space", em: 0.6 });
        else if (cmd === "%" || cmd === "{" || cmd === "}" || cmd === "|" || cmd === "_" || cmd === "&") out.push(this.makeRun(cmd, "main", false));
        else out.push(this.makeRun(cmd, "main", false));
        continue;
      }
      if (ch === "_" || ch === "^") {
        this.pos += 1;
        const script = this.parseRigidArg();
        this.attachScript(out, ch === "_" ? "sub" : "sup", script);
        continue;
      }
      this.pos += 1;
      out.push(this.makeRun(ch, ch === "-" ? "main" : "main", false, true));
    }
    return out;
  }

  private parseRigidArg(): Group {
    this.skipSpaces();
    if (this.peek() === "{") {
      this.pos += 1;
      const g = this.parseMixedRigid();
      if (this.peek() === "}") this.pos += 1;
      return g;
    }
    const ch = this.peek();
    if (!ch) return [];
    this.pos += 1;
    return [this.makeRun(ch, "main", false)];
  }

  private attachScript(out: Group, which: "sub" | "sup", script: Group): void {
    const last = out[out.length - 1];
    if (last && last.kind === "scripts") {
      if (which === "sub") last.sub = last.sub ?? script;
      else last.sup = last.sup ?? script;
      this.recomputeScriptWidth(last);
      return;
    }
    const base = last ?? null;
    if (last) out.pop();
    const item: Scripts = {
      kind: "scripts",
      base,
      sub: which === "sub" ? script : null,
      sup: which === "sup" ? script : null,
      w: 0,
      subW: 0,
      supW: 0,
      baseW: 0,
    };
    this.recomputeScriptWidth(item);
    out.push(item);
  }

  private recomputeScriptWidth(item: Scripts): void {
    const baseW = item.base ? measureItems(this.ctx, [item.base], this.size, this.size) : 0;
    const subW = item.sub ? measureItems(this.ctx, item.sub, this.size * 0.68, this.size * 0.68) : 0;
    const supW = item.sup ? measureItems(this.ctx, item.sup, this.size * 0.68, this.size * 0.68) : 0;
    item.baseW = baseW;
    item.subW = subW;
    item.supW = supW;
    item.w = baseW + Math.max(subW, supW);
  }

  private makeRun(text: string, font: Run["font"], italic: boolean, rigid = false): Run {
    const w = measureRun(this.ctx, text, font, italic, this.size);
    return { kind: "run", text, font, italic, spaced: !rigid, w };
  }

  private charToRun(ch: string, mode: "math" | "rm" | "text", forceUpright: boolean): Run {
    if (mode === "rm" || forceUpright) {
      return this.makeRun(ch, "main", false, true);
    }
    if (mode === "text") {
      return this.makeRun(ch, "text", false, true);
    }
    if (/[a-zA-Z]/.test(ch)) {
      return this.makeRun(ch, "math", true);
    }
    if (ch === "-" || ch === "−") {
      return this.makeRun("−", "main", false);
    }
    if (/[α-ωΑ-Ω]/.test(ch)) {
      // Lowercase Greek letters are italic in TeX math; uppercase upright.
      const upper = ch >= "Α" && ch <= "Ω";
      return this.makeRun(ch, upper ? "main" : "math", !upper);
    }
    if (BINARY.has(ch) || RELATIONS.has(ch) || PUNCT.has(ch)) {
      return this.makeRun(ch, "main", false);
    }
    return this.makeRun(ch, "main", false, true);
  }

  private commandToItem(cmd: string, mode: "math" | "rm" | "text"): Item | null {
    if (cmd in GREEK_LOWER) return this.makeRun(GREEK_LOWER[cmd], "math", true);
    if (cmd in GREEK_UPPER) return this.makeRun(GREEK_UPPER[cmd], "main", false);
    if (cmd in SYMBOLS) return this.makeRun(SYMBOLS[cmd], "main", false);
    if (cmd in SPACES) return { kind: "space", em: SPACES[cmd] };
    if (cmd === "%" || cmd === "{" || cmd === "}" || cmd === "|" || cmd === "_") return this.makeRun(cmd, "main", false);
    return this.makeRun(cmd, mode === "text" ? "text" : "main", false);
  }
}

function measureItems(ctx: Ctx2D, items: Item[], size: number, _parentSize: number): number {
  let w = 0;
  let prevOp = false;
  for (const it of items) {
    if (it.kind === "space") {
      w += it.em * size;
      prevOp = false;
      continue;
    }
    if (it.kind === "run") {
      const isRel = it.spaced && RELATIONS.has(it.text);
      const isBinary = it.spaced && BINARY.has(it.text);
      const unary: boolean = isBinary && (w === 0 || prevOp);
      if ((isRel || (isBinary && !unary)) && !prevOp && w > 0) w += (isRel ? REL_GAP : BIN_GAP) * size;
      w += it.w;
      if (isRel) w += REL_GAP * size;
      else if (isBinary && !unary) w += BIN_GAP * size;
      else if (it.spaced && PUNCT.has(it.text)) w += PUNCT_GAP * size;
      prevOp = isRel || (isBinary && !unary);
      continue;
    }
    if (it.kind === "scripts") {
      w += it.w;
      prevOp = false;
      continue;
    }
    if (it.kind === "accent") {
      w += it.w;
      prevOp = false;
      continue;
    }
    if (it.kind === "frac") {
      w += it.w;
      prevOp = false;
      continue;
    }
    if (it.kind === "root") {
      w += it.w;
      prevOp = false;
      continue;
    }
  }
  return w;
}

/** Measures a LaTeX label at the given font size (in CSS pixels). */
export function measureMath(ctx: CanvasRenderingContext2D, tex: string, size = 12): number {
  const parser = new Parser(tex, ctx, size);
  const items = parser.parse();
  return measureItems(ctx, items, size, size);
}

function drawItems(
  ctx: CanvasRenderingContext2D,
  items: Item[],
  x: number,
  y: number,
  size: number,
  color: string,
  weight?: string,
): number {
  let cx = x;
  let prevOp = false;
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  for (const it of items) {
    if (it.kind === "space") {
      cx += it.em * size;
      prevOp = false;
      continue;
    }
    if (it.kind === "run") {
      const isRel = it.spaced && RELATIONS.has(it.text);
      const isBinary = it.spaced && BINARY.has(it.text);
      const unary: boolean = isBinary && (cx === x || prevOp);
      if ((isRel || (isBinary && !unary)) && !prevOp && cx > x) cx += (isRel ? REL_GAP : BIN_GAP) * size;
      ctx.font = fontOf(it.font, it.italic, size, weight);
      ctx.fillStyle = color;
      if (it.font === "text" && it.italic) ctx.font = `italic ${weight ? `${weight} ` : ""}${size}px ${MATH_TEXT}`;
      ctx.fillText(it.text, cx, y);
      cx += it.w;
      if (isRel) cx += REL_GAP * size;
      else if (isBinary && !unary) cx += BIN_GAP * size;
      else if (it.spaced && PUNCT.has(it.text)) cx += PUNCT_GAP * size;
      prevOp = isRel || (isBinary && !unary);
      continue;
    }
    if (it.kind === "scripts") {
      if (it.base) cx += drawItems(ctx, [it.base], cx, y, size, color, weight);
      const sSize = size * 0.68;
      if (it.sub) {
        drawItems(ctx, it.sub, cx, y + 0.26 * size, sSize, color, weight);
      }
      if (it.sup) {
        drawItems(ctx, it.sup, cx, y - 0.44 * size, sSize, color, weight);
      }
      cx += Math.max(it.subW, it.supW);
      prevOp = false;
      continue;
    }
    if (it.kind === "accent") {
      const w = drawItems(ctx, it.base, cx, y, size, color, weight);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = Math.max(1, size * 0.075);
      const mid = cx + w / 2;
      const top = y - 0.76 * size;
      if (it.accent === "vec") {
        // LaTeX-style vector arrow, raised above the glyph with curved open barbs.
        const half = Math.max(size * 0.22, Math.min(size * 0.32, w * 0.54));
        const ax0 = mid - half;
        const ax1 = mid + half;
        const ay = y - size * 0.86;
        const headLen = size * 0.22;
        const headHalf = size * 0.105;
        ctx.lineWidth = Math.max(1.25, size * 0.085);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(ax0, ay);
        ctx.lineTo(ax1 - headLen * 0.2, ay);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ax1 - headLen, ay - headHalf);
        ctx.quadraticCurveTo(ax1 - headLen * 0.52, ay - headHalf * 0.18, ax1, ay);
        ctx.quadraticCurveTo(ax1 - headLen * 0.52, ay + headHalf * 0.18, ax1 - headLen, ay + headHalf);
        ctx.stroke();
      } else if (it.accent === "dot" || it.accent === "ddot") {
        ctx.beginPath();
        ctx.arc(mid - (it.accent === "ddot" ? size * 0.1 : 0), top + size * 0.06, size * 0.055, 0, Math.PI * 2);
        ctx.fill();
        if (it.accent === "ddot") {
          ctx.beginPath();
          ctx.arc(mid + size * 0.1, top + size * 0.06, size * 0.055, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (it.accent === "ba") {
        ctx.beginPath();
        ctx.moveTo(mid - w / 2, top + size * 0.1);
        ctx.lineTo(mid + w / 2, top + size * 0.1);
        ctx.stroke();
      } else if (it.accent === "hat") {
        ctx.beginPath();
        ctx.moveTo(mid - size * 0.16, top + size * 0.12);
        ctx.lineTo(mid, top);
        ctx.lineTo(mid + size * 0.16, top + size * 0.12);
        ctx.stroke();
      } else if (it.accent === "tilde") {
        ctx.beginPath();
        ctx.moveTo(mid - size * 0.18, top + size * 0.1);
        ctx.quadraticCurveTo(mid - size * 0.08, top + size * 0.02, mid, top + size * 0.08);
        ctx.quadraticCurveTo(mid + size * 0.08, top + size * 0.14, mid + size * 0.18, top + size * 0.06);
        ctx.stroke();
      }
      ctx.restore();
      cx += w;
      prevOp = false;
      continue;
    }
    if (it.kind === "frac") {
      const fs = size * 0.82;
      const barY = y - size * 0.32;
      drawItems(ctx, it.num, cx + (it.w - it.numW) / 2, barY - size * 0.14, fs, color, weight);
      drawItems(ctx, it.den, cx + (it.w - it.denW) / 2, barY + size * 0.62, fs, color, weight);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, size * 0.06);
      ctx.beginPath();
      ctx.moveTo(cx + size * 0.06, barY);
      ctx.lineTo(cx + it.w - size * 0.06, barY);
      ctx.stroke();
      ctx.restore();
      cx += it.w;
      prevOp = false;
      continue;
    }
    if (it.kind === "root") {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = Math.max(1, size * 0.07);
      const rx = cx + size * 0.1;
      const top = y - size * 0.72;
      ctx.beginPath();
      ctx.moveTo(rx, y - size * 0.28);
      ctx.lineTo(rx + size * 0.14, y - size * 0.02);
      ctx.lineTo(rx + size * 0.3, top);
      ctx.lineTo(cx + it.w, top);
      ctx.stroke();
      ctx.restore();
      drawItems(ctx, it.body, cx + size * 0.4, y, size, color, weight);
      cx += it.w;
      prevOp = false;
      continue;
    }
  }
  return cx - x;
}

/**
 * Draws a LaTeX label on a Canvas 2D context. `x, y` follow Canvas text
 * conventions; with the default `alphabetic` baseline y is the text baseline.
 */
export function drawMath(
  ctx: CanvasRenderingContext2D,
  tex: string,
  x: number,
  y: number,
  opts: MathDrawOptions = {},
): number {
  const size = opts.size ?? 12;
  const color = opts.color ?? ctx.fillStyle?.toString() ?? "#16324a";
  const parser = new Parser(tex, ctx as unknown as Ctx2D, size);
  const items = parser.parse();
  const width = measureItems(ctx as unknown as Ctx2D, items, size, size);
  let x0 = x;
  if (opts.align === "center") x0 = x - width / 2;
  else if (opts.align === "right") x0 = x - width;
  let y0 = y;
  if (opts.baseline === "middle") y0 = y + size * 0.28;
  else if (opts.baseline === "top") y0 = y + size * 0.76;
  else if (opts.baseline === "bottom") y0 = y - size * 0.2;
  drawItems(ctx, items, x0, y0, size, color, opts.weight);
  return width;
}

const STAGE_FONT_SCALE = 1.3;
const STAGE_FONT_SCALE_MAX = 17.5;

/** Stage drawings use a common larger label scale; explicit sizes >= 18 stay fixed. */
export function drawStageMath(
  ctx: CanvasRenderingContext2D,
  tex: string,
  x: number,
  y: number,
  opts: MathDrawOptions = {},
): number {
  const base = opts.size ?? 12;
  const size = base <= STAGE_FONT_SCALE_MAX ? base * STAGE_FONT_SCALE : base;
  return drawMath(ctx, tex, x, y, { ...opts, size });
}

/** Width of a label with the same options used by drawMath (for layout). */
export function mathTextWidth(ctx: CanvasRenderingContext2D, tex: string, size = 12): number {
  const parser = new Parser(tex, ctx as unknown as Ctx2D, size);
  const items = parser.parse();
  return measureItems(ctx as unknown as Ctx2D, items, size, size);
}

/** Exposed for unit tests: flatten a LaTeX label into readable text tokens. */
export function mathDebugTokens(tex: string, ctxLike?: Ctx2D): { text: string; italic: boolean; spaced?: boolean; script?: "sub" | "sup" }[] {
  const ctx = ctxLike ?? { font: "", measureText: (t: string) => ({ width: t.length * 6 }) };
  const parser = new Parser(tex, ctx, 12);
  const items = parser.parse();
  const out: { text: string; italic: boolean; spaced?: boolean; script?: "sub" | "sup" }[] = [];
  const walk = (list: Item[], script?: "sub" | "sup"): void => {
    for (const it of list) {
      if (it.kind === "run") out.push({ text: it.text, italic: it.italic, spaced: it.spaced, script });
      else if (it.kind === "space") out.push({ text: " ", italic: false, script });
      else if (it.kind === "scripts") {
        if (it.base) walk([it.base], script);
        if (it.sub) walk(it.sub, "sub");
        if (it.sup) walk(it.sup, "sup");
      } else if (it.kind === "accent") walk(it.base, script);
      else if (it.kind === "frac") {
        walk(it.num, "sup");
        walk(it.den, "sub");
      } else if (it.kind === "root") walk(it.body, script);
    }
  };
  walk(items);
  return out;
}
