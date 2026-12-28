/**
 * Course term shown in the info-card credits. Only the term and the authors'
 * names are displayed (no class, no role, no student IDs), per course policy.
 */
export const COURSE_TERM = "2026-2027-1";

export interface CreditLike {
  name: string;
}

/** Unique author names in manifest order, joined with an enumeration comma. */
export function creditNames(credits: CreditLike[]): string {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const c of credits) {
    const name = (c.name ?? "").trim();
    if (name && !seen.has(name)) {
      seen.add(name);
      names.push(name);
    }
  }
  return names.join("、");
}
