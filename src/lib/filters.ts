import type { GroupRecord, ResultFilters, SortDir, SortKey } from './types';
import { RECENT_ACTIVITY_DAYS } from './config';
import { daysSince } from './evidence';

/**
 * Single-record filter test. Rules that matter:
 * - Public-only excludes `unknown` visibility unless explicitly included.
 * - Unknown member counts are never treated as 0: they are excluded by a
 *   member range unless `includeUnknownCounts` is on.
 * - Demo records stay out unless `showDemo` is on.
 */
export function matchesFilters(
  group: GroupRecord,
  f: ResultFilters,
  now: Date = new Date(),
): boolean {
  if (group.demo && !f.showDemo) return false;

  if (f.publicOnly && group.visibility !== 'public') {
    if (!(f.includeUnknownVisibility && group.visibility === 'unknown')) return false;
  }
  if (!f.publicOnly && f.includeUnknownVisibility === false) {
    // publicOnly off + includeUnknown off still honours the toggle semantics:
    // nothing extra to exclude.
  }

  const hasRange = f.minMembers !== null || f.maxMembers !== null;
  if (hasRange) {
    if (group.memberCount === null || group.memberCountType === 'unknown') {
      if (!f.includeUnknownCounts) return false;
    } else {
      if (f.exactOnlyCounts && group.memberCountType !== 'exact') return false;
      if (f.minMembers !== null && group.memberCount < f.minMembers) return false;
      if (f.maxMembers !== null && group.memberCount > f.maxMembers) return false;
    }
  }

  if (f.approvalStatus !== 'any') {
    const wanted = f.approvalStatus;
    const hit =
      wanted === 'unknown'
        ? group.postApproval === 'unknown' && group.membershipApproval === 'unknown'
        : group.postApproval === wanted || group.membershipApproval === wanted;
    if (!hit) return false;
  }

  if (f.activity !== 'any') {
    const checked = group.lastCheckedAt ?? group.lastSeenAt;
    const age = daysSince(checked, now);
    if (f.activity === 'recent' && (age === null || age > RECENT_ACTIVITY_DAYS)) return false;
    if (f.activity === 'stale' && age !== null && age <= RECENT_ACTIVITY_DAYS) return false;
  }

  if (f.country.trim()) {
    const hay = (group.countryOrRegion ?? '').toLowerCase();
    if (!hay.includes(f.country.trim().toLowerCase())) return false;
  }
  if (f.language.trim()) {
    const hay = (group.language ?? '').toLowerCase();
    if (!hay.includes(f.language.trim().toLowerCase())) return false;
  }

  if (f.searchText.trim()) {
    const q = f.searchText.trim().toLowerCase();
    const hay = [group.name ?? '', group.canonicalUrl, group.description ?? '', group.category ?? '', group.tags.join(' ')]
      .join(' ')
      .toLowerCase();
    if (!hay.includes(q)) return false;
  }

  if (f.bookmarkedOnly && !group.bookmarked) return false;
  if (f.reviewedOnly && !group.reviewed) return false;
  if (f.tag.trim() && !group.tags.some((t) => t.toLowerCase() === f.tag.trim().toLowerCase())) return false;

  if (f.dateFrom) {
    if (group.firstDiscoveredAt < `${f.dateFrom}T00:00:00.000Z` && group.firstDiscoveredAt.slice(0, 10) < f.dateFrom) return false;
  }
  if (f.dateTo) {
    if (group.firstDiscoveredAt.slice(0, 10) > f.dateTo) return false;
  }

  return true;
}

export function applyFilters(groups: GroupRecord[], f: ResultFilters): GroupRecord[] {
  const now = new Date();
  return groups.filter((g) => matchesFilters(g, f, now));
}

/** Null member counts always sort last, in both directions. */
export function sortGroups(groups: GroupRecord[], key: SortKey, dir: SortDir): GroupRecord[] {
  const sign = dir === 'asc' ? 1 : -1;
  const str = (v: string | null) => (v ?? '\uffff');
  return [...groups].sort((a, b) => {
    switch (key) {
      case 'name':
        return sign * str(a.name).localeCompare(str(b.name));
      case 'memberCount': {
        if (a.memberCount === null && b.memberCount === null) return 0;
        if (a.memberCount === null) return 1;
        if (b.memberCount === null) return -1;
        return sign * (a.memberCount - b.memberCount);
      }
      case 'lastChecked':
        return sign * str(a.lastCheckedAt).localeCompare(str(b.lastCheckedAt));
      case 'firstDiscovered':
        return sign * a.firstDiscoveredAt.localeCompare(b.firstDiscoveredAt);
    }
  });
}

export function paginate<T>(items: T[], page: number, pageSize: number): { pageItems: T[]; pageCount: number; page: number } {
  const safeSize = Math.max(1, Math.min(200, pageSize || 25));
  const pageCount = Math.max(1, Math.ceil(items.length / safeSize));
  const safePage = Math.min(Math.max(1, page), pageCount);
  const start = (safePage - 1) * safeSize;
  return { pageItems: items.slice(start, start + safeSize), pageCount, page: safePage };
}

export function countActiveFilters(f: ResultFilters): number {
  let n = 0;
  if (f.publicOnly) n++;
  if (f.includeUnknownVisibility) n++;
  if (f.minMembers !== null || f.maxMembers !== null) n++;
  if (f.includeUnknownCounts) n++;
  if (f.exactOnlyCounts) n++;
  if (f.approvalStatus !== 'any') n++;
  if (f.activity !== 'any') n++;
  if (f.country.trim()) n++;
  if (f.language.trim()) n++;
  if (f.bookmarkedOnly) n++;
  if (f.reviewedOnly) n++;
  if (f.tag.trim()) n++;
  if (f.collectionId) n++;
  if (f.dateFrom || f.dateTo) n++;
  return n;
}
