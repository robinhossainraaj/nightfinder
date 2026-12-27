import { LIMITS } from './config';

/**
 * Normalize raw multi-line / comma-separated terms: Unicode NFC, trimmed,
 * internal whitespace collapsed, empties dropped, case-insensitive duplicates
 * removed (first occurrence kept), bounded count and length.
 */
export function normalizeTerms(raw: string): { terms: string[]; truncated: number } {
  const parts = raw.split(/[\n,]+/);
  const seen = new Set<string>();
  const terms: string[] = [];
  let truncated = 0;
  for (const part of parts) {
    const term = part.normalize('NFC').trim().replace(/\s+/g, ' ');
    if (!term) continue;
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (terms.length >= LIMITS.MAX_TERMS_PER_JOB) {
      truncated++;
      continue;
    }
    terms.push(term.slice(0, LIMITS.MAX_TERM_LENGTH));
  }
  return { terms, truncated };
}

/**
 * Transparent query plan: for each term we plan the term itself and, unless it
 * already scopes to Facebook groups, a site-scoped variant. The UI shows this
 * exact list before a job starts — nothing is expanded silently.
 */
export function buildPlannedQueries(terms: string[]): string[] {
  const queries: string[] = [];
  for (const term of terms) {
    queries.push(term);
    if (!/facebook\.com\/groups/i.test(term)) {
      queries.push(`"${term}" site:facebook.com/groups`);
    }
  }
  return queries;
}

export function validateMemberRange(
  min: number | null,
  max: number | null,
): string | null {
  if (min !== null && (!Number.isInteger(min) || min < 0)) return 'Minimum members must be a non-negative integer.';
  if (max !== null && (!Number.isInteger(max) || max < 0)) return 'Maximum members must be a non-negative integer.';
  if (min !== null && max !== null && min > max) return 'Minimum members cannot be greater than maximum members.';
  return null;
}
