/**
 * Scientific-notation numbers for math typesetting.
 * Plain application output used to expose JavaScript's `2.0e-6` form;
 * these helpers return TeX math (`2.0 x 10^{-6}`) instead.
 */
export function pow10Tex(exponent: number | string, coefficient: number | string = 1): string {
  const exp = Number(exponent);
  const coef = Number(coefficient);
  if (coef === 1) return `10^{${exp}}`;
  if (coef === -1) return `-10^{${exp}}`;
  return `${coefficient}\\times 10^{${exp}}`;
}

export function sciTex(v: number, digits = 1): string {
  if (!Number.isFinite(v)) return "\\text{-}";
  if (v === 0) return "0";
  const exp = Math.floor(Math.log10(Math.abs(v)));
  let mant = Number((v / Math.pow(10, exp)).toFixed(digits));
  let e = exp;
  if (Math.abs(mant) >= 10) {
    mant = Number((mant / 10).toFixed(digits));
    e += 1;
  } else if (Math.abs(mant) < 1) {
    mant = Number((mant * 10).toFixed(digits));
    e -= 1;
  }
  return pow10Tex(e, mant.toFixed(digits));
}

/** Wrapped form for MixedTex (which splits inline math at `$`). */
export function sciLabel(v: number, digits = 1): string {
  if (!Number.isFinite(v)) return "-";
  return `$${sciTex(v, digits)}$`;
}
