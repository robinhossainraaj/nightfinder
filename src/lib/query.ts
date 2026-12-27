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
 * Planned demo queries: each term plus a site-scoped variant unless the term
 * already scopes to Facebook groups.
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

export type SearchScope = 'facebook' | 'web';

/**
 * Query for the Google search link. "Facebook groups" scopes to
 * site:facebook.com/groups; "Whole web" uses the keyword as typed.
 */
export function googleSearchQuery(term: string, scope: SearchScope): string {
  const t = term.trim();
  if (scope === 'web') return t;
  return /facebook\.com\/groups/i.test(t) ? t : `"${t}" site:facebook.com/groups`;
}

/** Plain link to Google results — no API key, no scraping, user opens it. */
export function googleSearchUrl(query: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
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
