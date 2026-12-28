#!/usr/bin/env node
// Build-time KaTeX prerender for M1.4.
//
// Renders every formula in content/simulations/*.json with
// katex.renderToString(latex, { output: "htmlAndMathml", trust: false }) and
// writes static HTML+MathML to content/generated/formulas.json. Parameters
// bound through linkage.param_formulas are anchored with data-sym="<param>"
// using scripts/formula_symbol_bindings.json. A parse error, a missing glyph
// warning, a forbidden command or an empty anchor set fails the build.
//
// Usage:
//   node scripts/prerender_formulas.mjs            # write generated file
//   node scripts/prerender_formulas.mjs --check    # verify it is up to date
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const simDir = path.join(root, "content", "simulations");
const outFile = path.join(root, "content", "generated", "formulas.json");
const reportFile = path.join(root, "项目文档", "data", "m14_formula_prerender.json");
const bindingsFile = path.join(here, "formula_symbol_bindings.json");

const require = createRequire(path.join(root, "ui", "package.json"));
const katex = require("katex");

const FORBIDDEN = /\\(href|url|includegraphics|input|include|def|newcommand|require|usepackage|htmlClass|htmlId|htmlStyle|htmlData)|<\/?script|<img|<iframe/i;
const KATEX_VERSION = katex.version;

function fail(msg) {
  console.error(`[prerender_formulas] FAIL: ${msg}`);
  process.exit(1);
}

/** Extract the visible math fragment (without the strut span) of a standalone symbol. */
function symbolFragment(latex) {
  const html = katex.renderToString(latex, {
    displayMode: false,
    output: "htmlAndMathml",
    trust: false,
    strict: "ignore",
    throwOnError: true,
  });
  const marker = 'aria-hidden="true"><span class="base">';
  const i = html.indexOf(marker);
  if (i < 0) fail(`cannot extract fragment for symbol ${JSON.stringify(latex)}`);
  let s = html.slice(i + marker.length);
  const close = s.lastIndexOf("</span></span></span>");
  if (close < 0) fail(`unexpected KaTeX markup for symbol ${JSON.stringify(latex)}`);
  s = s.slice(0, close);
  s = s.replace(/^<span class="strut"[^>]*><\/span>/, "");
  return s;
}

function renderFormula(manifestId, formula) {
  const latex = formula.latex ?? "";
  if (FORBIDDEN.test(latex)) {
    fail(`${manifestId}/${formula.id}: forbidden LaTeX command in ${JSON.stringify(latex)}`);
  }
  const warnings = [];
  let html;
  try {
    html = katex.renderToString(latex, {
      displayMode: true,
      output: "htmlAndMathml",
      trust: false,
      throwOnError: true,
      strict: (code, message, token) => {
        warnings.push(`${code}: ${message}${token ? ` @${token.text ?? ""}` : ""}`);
        return code === "unicodeTextInMathMode" ? "error" : "ignore";
      },
    });
  } catch (err) {
    fail(`${manifestId}/${formula.id}: KaTeX render error: ${err.message}`);
  }
  if (html.includes("katex-error")) fail(`${manifestId}/${formula.id}: rendered KaTeX error markup`);
  if (/<a[\s>]|<img[\s>]|<script|<iframe/i.test(html)) {
    fail(`${manifestId}/${formula.id}: rendered HTML contains an external or active element`);
  }
  return { html, warnings };
}

function anchor(html, symbolLatex, paramKey, manifestId, formulaId) {
  const frag = symbolFragment(symbolLatex);
  const marker = 'class="katex-html"';
  const idx = html.indexOf(marker);
  if (idx < 0) fail(`${manifestId}/${formulaId}: no katex-html section`);
  const head = html.slice(0, idx);
  const body = html.slice(idx);
  let out = "";
  let pos = 0;
  let count = 0;
  for (;;) {
    const i = body.indexOf(frag, pos);
    if (i < 0) {
      out += body.slice(pos);
      break;
    }
    const before = body.slice(0, i);
    const already = /<span class="psym" data-sym="[a-z0-9_]+">$/.test(before);
    out += body.slice(pos, i);
    if (already) {
      out += frag;
    } else {
      out += `<span class="psym" data-sym="${paramKey}">${frag}</span>`;
      count += 1;
    }
    pos = i + frag.length;
  }
  return { html: head + out, count };
}

function build() {
  const bindings = JSON.parse(fs.readFileSync(bindingsFile, { encoding: "utf8" })).bindings;
  const files = fs.readdirSync(simDir).filter((f) => f.endsWith(".json")).sort();
  if (files.length === 0) fail("no production manifests found");
  const out = {
    generator: "scripts/prerender_formulas.mjs",
    katex_version: KATEX_VERSION,
    output: "htmlAndMathml",
    trust: false,
    manifests: {},
  };
  const report = {
    generated_at: new Date().toISOString(),
    katex_version: KATEX_VERSION,
    manifests: 0,
    formulas: 0,
    anchored_bindings: 0,
    unanchored_bindings: [],
    anchors_per_manifest: {},
    total_anchors: 0,
  };

  for (const file of files) {
    const manifest = JSON.parse(fs.readFileSync(path.join(simDir, file), { encoding: "utf8" }));
    const id = manifest.id;
    const mBind = bindings[id];
    if (!mBind && manifest.linkage.param_formulas && Object.keys(manifest.linkage.param_formulas).length > 0) {
      fail(`${id}: no symbol bindings declared in scripts/formula_symbol_bindings.json`);
    }
    const formulas = {};
    let manifestAnchors = 0;
    for (const f of manifest.info.formulas) {
      const res = renderFormula(id, f);
      let html = res.html;
      let anchors = [];
      for (const [param, formulaIds] of Object.entries(manifest.linkage.param_formulas || {})) {
        if (!formulaIds.includes(f.id)) continue;
        const sym = mBind?.[param];
        if (!sym) {
          report.unanchored_bindings.push({ manifest: id, param, formula: f.id, reason: "no binding entry" });
          continue;
        }
        const { html: next, count } = anchor(html, sym, param, id, f.id);
        if (count === 0) {
          report.unanchored_bindings.push({ manifest: id, param, formula: f.id, symbol: sym, reason: "symbol not present in formula" });
          continue;
        }
        html = next;
        anchors.push({ param, symbol: sym, count });
        manifestAnchors += count;
        report.anchored_bindings += 1;
      }
      formulas[f.id] = { html, anchors };
      report.formulas += 1;
    }
    if (manifestAnchors < 1) fail(`${id}: no data-sym anchor produced for any parameter-formula binding`);
    out.manifests[id] = { id, chapter_id: manifest.chapter_id, formulas };
    report.anchors_per_manifest[id] = manifestAnchors;
    report.total_anchors += manifestAnchors;
    report.manifests += 1;
  }

  return { out, report };
}

const check = process.argv.includes("--check");
const { out, report } = build();
const next = JSON.stringify(out, null, 1) + "\n";

if (check) {
  if (!fs.existsSync(outFile)) fail("content/generated/formulas.json missing; run node scripts/prerender_formulas.mjs");
  const current = fs.readFileSync(outFile, { encoding: "utf8" });
  if (current !== next) fail("content/generated/formulas.json is stale; run node scripts/prerender_formulas.mjs");
  console.log(
    `formula prerender up to date: ${report.manifests} manifests, ${report.formulas} formulas, ` +
      `${report.anchored_bindings} anchored bindings, ${report.total_anchors} data-sym anchors`,
  );
} else {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, next, { encoding: "utf8" });
  fs.mkdirSync(path.dirname(reportFile), { recursive: true });
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + "\n", { encoding: "utf8" });
  console.log(
    `wrote ${path.relative(root, outFile)}: ${report.manifests} manifests, ${report.formulas} formulas, ` +
      `${report.total_anchors} data-sym anchors at ${report.anchored_bindings} bindings ` +
      `(${report.unanchored_bindings.length} bindings without an anchor in that formula)`,
  );
}
