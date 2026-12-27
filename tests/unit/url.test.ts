import { describe, expect, it } from 'vitest';
import { normalizeGroupUrl, parsePastedGroupUrls } from '../../src/lib/url';

describe('normalizeGroupUrl', () => {
  it('canonicalizes host, strips tracking params, fragments and trailing path', () => {
    const r = normalizeGroupUrl('https://m.facebook.com/groups/Gardeners-Club/?ref=share#comments');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.canonicalUrl).toBe('https://www.facebook.com/groups/gardeners-club/');
      expect(r.groupKey).toBe('gardeners-club');
    }
  });

  it('treats vanity casing as the same group', () => {
    const a = normalizeGroupUrl('https://facebook.com/groups/EXAMPLE/');
    const b = normalizeGroupUrl('https://www.facebook.com/groups/example/members/');
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) expect(a.canonicalUrl).toBe(b.canonicalUrl);
  });

  it('accepts numeric group ids', () => {
    const r = normalizeGroupUrl('https://www.facebook.com/groups/1234567890123/');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.segment).toBe('1234567890123');
  });

  it.each([
    ['http://www.facebook.com/groups/example/', 'not_https'],
    ['javascript:alert(1)', 'not_https'],
    ['https://facebook.com.evil.example/groups/example/', 'unexpected_host'],
    ['https://example.com/groups/example/', 'unexpected_host'],
    ['https://user:pass@www.facebook.com/groups/example/', 'credentials_present'],
    ['https://www.facebook.com:8080/groups/example/', 'unexpected_host'],
    ['https://www.facebook.com/profile.php?id=1', 'not_a_group_path'],
    ['https://www.facebook.com/groups/', 'not_a_group_path'],
    ['https://www.facebook.com/groups/bad%20space/', 'invalid_group_segment'],
    ['', 'empty'],
  ])('rejects %s with %s', (input, code) => {
    const r = normalizeGroupUrl(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe(code);
  });
});

describe('parsePastedGroupUrls', () => {
  it('deduplicates and reports rejected tokens', () => {
    const r = parsePastedGroupUrls(
      'https://facebook.com/groups/One/\nhttps://www.facebook.com/groups/one/?x=1, not-a-url https://evil.example/groups/x/',
    );
    expect(r.accepted).toHaveLength(1);
    expect(r.accepted[0]?.canonicalUrl).toBe('https://www.facebook.com/groups/one/');
    expect(r.rejected.length).toBeGreaterThanOrEqual(2);
  });
});
