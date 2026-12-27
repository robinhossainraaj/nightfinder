import { describe, expect, it } from 'vitest';
import {
  buildPlannedQueries,
  googleSearchQuery,
  googleSearchUrl,
  normalizeTerms,
  validateMemberRange,
} from '../../src/lib/query';
import { LIMITS } from '../../src/lib/config';

describe('normalizeTerms', () => {
  it('trims, collapses whitespace, dedupes case-insensitively, drops empties', () => {
    const { terms } = normalizeTerms('  Gardening   tools \n gardening tools, , Seed  Swap\n');
    expect(terms).toEqual(['Gardening tools', 'Seed Swap']);
  });

  it('normalizes Unicode to NFC', () => {
    const { terms } = normalizeTerms('cafe\u0301');
    expect(terms).toEqual(['café']);
  });

  it('caps the term count and reports truncation', () => {
    const raw = Array.from({ length: LIMITS.MAX_TERMS_PER_JOB + 5 }, (_, i) => `term ${i}`).join('\n');
    const { terms, truncated } = normalizeTerms(raw);
    expect(terms).toHaveLength(LIMITS.MAX_TERMS_PER_JOB);
    expect(truncated).toBe(5);
  });
});

describe('buildPlannedQueries', () => {
  it('adds a site-scoped variant per term', () => {
    expect(buildPlannedQueries(['baking'])).toEqual(['baking', '"baking" site:facebook.com/groups']);
  });

  it('does not double-scope an already scoped term', () => {
    expect(buildPlannedQueries(['"x" site:facebook.com/groups/y'])).toEqual(['"x" site:facebook.com/groups/y']);
  });
});

describe('googleSearchQuery', () => {
  it('scopes to facebook groups by default', () => {
    expect(googleSearchQuery('gardening tools', 'facebook')).toBe('"gardening tools" site:facebook.com/groups');
  });

  it('does not double-scope an already scoped term', () => {
    expect(googleSearchQuery('"x" site:facebook.com/groups/y', 'facebook')).toBe('"x" site:facebook.com/groups/y');
  });

  it('leaves the term plain on whole-web scope', () => {
    expect(googleSearchQuery(' gardening tools ', 'web')).toBe('gardening tools');
  });
});

describe('googleSearchUrl', () => {
  it('builds a plain google.com search URL with the query encoded', () => {
    expect(googleSearchUrl('"gardening" site:facebook.com/groups')).toBe(
      'https://www.google.com/search?q=%22gardening%22%20site%3Afacebook.com%2Fgroups',
    );
  });

  it('encodes unicode and special characters', () => {
    const url = googleSearchUrl('café & tea?');
    expect(url.startsWith('https://www.google.com/search?q=')).toBe(true);
    expect(url).toContain(encodeURIComponent('café & tea?'));
  });
});

describe('validateMemberRange', () => {
  it('accepts valid ranges and blanks', () => {
    expect(validateMemberRange(null, null)).toBeNull();
    expect(validateMemberRange(0, 100)).toBeNull();
  });

  it('rejects inverted and negative ranges', () => {
    expect(validateMemberRange(10, 5)).not.toBeNull();
    expect(validateMemberRange(-1, null)).not.toBeNull();
  });
});
