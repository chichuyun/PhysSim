/** Small helpers to typeset readout labels/units that live in HTML (not Canvas). */

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const GREEK = "ωθλΔφην";

/** Escape first, then turn subscripts (θ1, x_cm, v∞, L_D) into real <sub> markup. */
export function formatReadoutLabel(raw: string): string {
  let s = escapeHtml(raw);
  s = s.replace(new RegExp(`([${GREEK}A-Za-z∞])_([A-Za-z0-9]+)`, "g"), "$1<sub>$2</sub>");
  s = s.replace(new RegExp(`([${GREEK}])([0-9]+)`, "g"), "$1<sub>$2</sub>");
  s = s.replace(/v∞/g, "v<sub>∞</sub>");
  s = s.replace(/E0(?=[)]|$)/g, "E<sub>0</sub>");
  return s;
}

/** Turn ASCII exponent notation in units into real <sup> markup: m/s^2 -> m/s<sup>2</sup>. */
export function formatUnit(unit: string): string {
  return escapeHtml(unit).replace(/\^([+-]?\d+)/g, (_, g: string) => `<sup>${g}</sup>`);
}
