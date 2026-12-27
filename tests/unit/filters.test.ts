import { describe, expect, it } from 'vitest';
import type { GroupRecord, ResultFilters } from '../../src/lib/types';
import { defaultResultFilters } from '../../src/lib/types';
import { applyFilters, paginate, sortGroups } from '../../src/lib/filters';

let seq = 0;
function group(partial: Partial<GroupRecord>): GroupRecord {
  seq += 1;
  return {
    id: `g${seq}`,
    sourceGroupId: null,
    canonicalUrl: `https://www.facebook.com/groups/g${seq}/`,
    originalUrl: `https://www.facebook.com/groups/g${seq}/`,
    name: `Group ${seq}`,
    description: null,
    visibility: 'public',
    visibilityObservedAt: '2026-01-01T00:00:00.000Z',
    memberCount: 100,
    memberCountType: 'approximate',
    memberCountObservedAt: '2026-01-01T00:00:00.000Z',
    language: null,
    countryOrRegion: null,
    category: null,
    firstDiscoveredAt: '2026-01-01T00:00:00.000Z',
    lastSeenAt: '2026-01-01T00:00:00.000Z',
    lastCheckedAt: '2026-01-01T00:00:00.000Z',
    origin: 'import',
    sourceKey: 'import',
    discoveredByQuery: null,
    membershipApproval: 'unknown',
    postApproval: 'unknown',
    bookmarked: false,
    reviewed: false,
    tags: [],
    notes: '',
    demo: false,
    ...partial,
  };
}

const withFilters = (partial: Partial<ResultFilters>): ResultFilters => ({
  ...defaultResultFilters(),
  publicOnly: false,
  ...partial,
});

describe('visibility filtering', () => {
  it('public-only excludes unknown visibility unless explicitly included, and never includes private', () => {
    const pub = group({ visibility: 'public' });
    const unk = group({ visibility: 'unknown' });
    const priv = group({ visibility: 'private' });
    const all = [pub, unk, priv];
    expect(applyFilters(all, withFilters({ publicOnly: true }))).toEqual([pub]);
    expect(applyFilters(all, withFilters({ publicOnly: true, includeUnknownVisibility: true })).sort()).toEqual([pub, unk].sort());
  });
});

describe('member-count filtering', () => {
  it('never treats unknown counts as zero', () => {
    const unknown = group({ memberCount: null, memberCountType: 'unknown' });
    const zero = group({ memberCount: 0, memberCountType: 'exact' });
    const big = group({ memberCount: 5000 });
    const all = [unknown, zero, big];

    // Range from 1: unknown excluded, 0 excluded by value.
    expect(applyFilters(all, withFilters({ minMembers: 1 }))).toEqual([big]);
    // Range from 0 with unknowns excluded: zero included, unknown still excluded.
    expect(applyFilters(all, withFilters({ minMembers: 0 }))).toEqual([zero, big]);
    // Including unknowns keeps them alongside in-range records.
    expect(applyFilters(all, withFilters({ minMembers: 1, includeUnknownCounts: true })).sort()).toEqual([unknown, big].sort());
  });

  it('exact-only excludes approximate counts', () => {
    const approx = group({ memberCount: 100, memberCountType: 'approximate' });
    const exact = group({ memberCount: 100, memberCountType: 'exact' });
    expect(applyFilters([approx, exact], withFilters({ minMembers: 0, exactOnlyCounts: true }))).toEqual([exact]);
  });
});

describe('approval & demo filtering', () => {
  it('matches post OR membership approval; unknown requires both unknown', () => {
    const memberOnly = group({ membershipApproval: 'likely_auto_approval', postApproval: 'unknown' });
    const bothUnknown = group({});
    const notAuto = group({ postApproval: 'not_auto_approval' });
    const all = [memberOnly, bothUnknown, notAuto];
    expect(applyFilters(all, withFilters({ approvalStatus: 'likely_auto_approval' }))).toEqual([memberOnly]);
    expect(applyFilters(all, withFilters({ approvalStatus: 'unknown' }))).toEqual([bothUnknown]);
  });

  it('hides demo records by default', () => {
    const real = group({});
    const demo = group({ demo: true });
    expect(applyFilters([real, demo], withFilters({}))).toEqual([real]);
    expect(applyFilters([real, demo], withFilters({ showDemo: true })).sort()).toEqual([real, demo].sort());
  });
});

describe('sorting & pagination', () => {
  it('sorts null member counts last in both directions', () => {
    const a = group({ memberCount: 10 });
    const b = group({ memberCount: null, memberCountType: 'unknown' });
    const c = group({ memberCount: 999 });
    expect(sortGroups([b, c, a], 'memberCount', 'asc').map((g) => g.memberCount)).toEqual([10, 999, null]);
    expect(sortGroups([b, c, a], 'memberCount', 'desc').map((g) => g.memberCount)).toEqual([999, 10, null]);
  });

  it('clamps page numbers', () => {
    const items = Array.from({ length: 30 }, (_, i) => i);
    expect(paginate(items, 99, 25)).toEqual({ pageItems: [25, 26, 27, 28, 29], pageCount: 2, page: 2 });
    expect(paginate([], 5, 25).page).toBe(1);
  });
});
