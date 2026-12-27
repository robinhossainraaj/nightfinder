import { describe, expect, it } from 'vitest';
import { escapeCsvCell, groupsToCsv, parseCsvText, parseImportCsv } from '../../src/lib/csv';
import type { GroupRecord } from '../../src/lib/types';

describe('escapeCsvCell', () => {
  it('neutralizes spreadsheet formula triggers', () => {
    expect(escapeCsvCell('=2+5+cmd')).toBe("'=2+5+cmd");
    expect(escapeCsvCell('+SUM(A1)')).toBe("'+SUM(A1)");
    expect(escapeCsvCell('-2+3')).toBe("'-2+3");
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });

  it('quotes commas, quotes and newlines', () => {
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"');
  });

  it('renders null as empty, never as 0', () => {
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
  });
});

describe('parseCsvText', () => {
  it('handles quoted commas, escaped quotes and CRLF', () => {
    const rows = parseCsvText('a,b\r\n"x, y","say ""hi"""\r\nplain,2');
    expect(rows).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
      ['plain', '2'],
    ]);
  });
});

describe('parseImportCsv', () => {
  it('parses typed columns and keeps invalid counts unknown with an error', () => {
    const csv = [
      'url,name,member_count,visibility',
      'https://www.facebook.com/groups/alpha/,Alpha Group,12000,public',
      'https://www.facebook.com/groups/beta/,Beta Group,not-a-number,whatever',
      'https://evil.example/groups/gamma/,Gamma,10,public',
    ].join('\n');
    const result = parseImportCsv(csv);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({ name: 'Alpha Group', memberCount: 12000, visibility: 'public', memberCountType: 'approximate' });
    expect(result.rows[1]).toMatchObject({ name: 'Beta Group', memberCount: null, memberCountType: 'unknown', visibility: 'unknown' });
    expect(result.errors.length).toBeGreaterThanOrEqual(2);
  });

  it('requires a URL column', () => {
    const result = parseImportCsv('name,members\nFoo,3');
    expect(result.rows).toHaveLength(0);
    expect(result.errors[0]?.message).toContain('url');
  });
});

describe('groupsToCsv', () => {
  it('includes status/source/demo columns and escapes dangerous names', () => {
    const group: GroupRecord = {
      id: 'x1',
      sourceGroupId: null,
      canonicalUrl: 'https://www.facebook.com/groups/x/',
      originalUrl: 'https://www.facebook.com/groups/x/',
      name: '=HYPERLINK("http://evil")',
      description: null,
      visibility: 'unknown',
      visibilityObservedAt: null,
      memberCount: null,
      memberCountType: 'unknown',
      memberCountObservedAt: null,
      language: null,
      countryOrRegion: null,
      category: 'Fun, Games',
      firstDiscoveredAt: '2026-01-01T00:00:00.000Z',
      lastSeenAt: null,
      lastCheckedAt: null,
      origin: 'demo',
      sourceKey: 'demo',
      discoveredByQuery: null,
      membershipApproval: 'unknown',
      postApproval: 'unknown',
      bookmarked: false,
      reviewed: false,
      tags: [],
      notes: '',
      demo: true,
    };
    const csv = groupsToCsv([group], []);
    const lines = csv.split('\n');
    expect(lines[0]).toContain('is_demo');
    expect(lines[0]).toContain('post_approval_status');
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain('"Fun, Games"');
    expect(csv).toContain(',1,2026-01-01');
  });
});
