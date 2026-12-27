import { useEffect, useMemo, useState } from 'react';
import type {
  ApprovalStatus,
  Collection,
  EvidenceRecord,
  GroupRecord,
  MemberCountType,
  ResultFilters,
  SortDir,
  SortKey,
  Visibility,
} from '../lib/types';
import { defaultResultFilters } from '../lib/types';
import { applyFilters, countActiveFilters, paginate, sortGroups } from '../lib/filters';
import { groupsToCsv } from '../lib/csv';
import { APPROVAL_STATUS_LABELS } from '../lib/evidence';
import {
  ApprovalBadge,
  ChipSelect,
  ConfirmModal,
  DemoBadge,
  EmptyState,
  IconBookmark,
  IconCopy,
  IconDownload,
  IconExternal,
  IconInfo,
  IconPlus,
  IconTrash,
  VisibilityBadge,
  downloadText,
  formatDate,
  formatMemberCount,
} from './ui';
import type { ManualGroupInput } from '../lib/store';
import type { ToastMsg } from './GroupDrawer';

interface Props {
  groups: GroupRecord[];
  evidence: EvidenceRecord[];
  collections: Collection[];
  filters: ResultFilters;
  onFiltersChange: (filters: ResultFilters) => void;
  onOpenGroup: (group: GroupRecord, trigger?: HTMLElement | null) => void;
  onGoDiscover: () => void;
  onBulkPatch: (ids: string[], patch: { bookmarked?: boolean; reviewed?: boolean; addTag?: string }) => void;
  onDeleteGroups: (ids: string[]) => void;
  onAddManual: (input: ManualGroupInput) => string | undefined;
  onAddToCollection: (collectionId: string, ids: string[]) => void;
  onToast: (toast: ToastMsg) => void;
  defaultPageSize?: number;
}

const APPROVAL_OPTIONS: { value: 'any' | ApprovalStatus; label: string }[] = [
  { value: 'any', label: 'Any' },
  { value: 'verified_auto_approval', label: 'Verified' },
  { value: 'likely_auto_approval', label: 'Likely' },
  { value: 'unknown', label: 'Unknown' },
  { value: 'not_auto_approval', label: 'Not auto' },
];

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'firstDiscovered', label: 'Discovered' },
  { value: 'name', label: 'Name' },
  { value: 'memberCount', label: 'Members' },
  { value: 'lastChecked', label: 'Last checked' },
];

const DIR_OPTIONS: { value: SortDir; label: string }[] = [
  { value: 'desc', label: 'Desc' },
  { value: 'asc', label: 'Asc' },
];

const PAGE_SIZE_OPTIONS = ['10', '25', '50', '100'].map((n) => ({ value: n, label: n }));

const ACTIVITY_OPTIONS: { value: ResultFilters['activity']; label: string }[] = [
  { value: 'any', label: 'Any' },
  { value: 'recent', label: 'Last 30 days' },
  { value: 'stale', label: 'Stale' },
];

const VISIBILITY_OPTIONS: { value: Visibility; label: string }[] = [
  { value: 'unknown', label: 'Unknown' },
  { value: 'public', label: 'Public' },
  { value: 'private', label: 'Private' },
];

const COUNT_TYPE_OPTIONS: { value: MemberCountType; label: string }[] = [
  { value: 'approximate', label: 'Approximate' },
  { value: 'exact', label: 'Exact' },
];

export default function Results(props: Props) {
  const { groups, evidence, collections, filters } = props;
  const [sortKey, setSortKey] = useState<SortKey>('firstDiscovered');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(props.defaultPageSize ?? 25);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkTag, setBulkTag] = useState('');
  const [bulkCollection, setBulkCollection] = useState(collections[0]?.id ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showManual, setShowManual] = useState(false);

  // Manual-add form state
  const [mUrl, setMUrl] = useState('');
  const [mName, setMName] = useState('');
  const [mVisibility, setMVisibility] = useState<Visibility>('unknown');
  const [mCount, setMCount] = useState('');
  const [mCountType, setMCountType] = useState<MemberCountType>('approximate');
  const [mCategory, setMCategory] = useState('');
  const [mLanguage, setMLanguage] = useState('');
  const [mCountry, setMCountry] = useState('');
  const [mError, setMError] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [filters, sortKey, sortDir, pageSize]);

  const collectionGroups = useMemo(() => {
    if (!filters.collectionId) return groups;
    const col = collections.find((c) => c.id === filters.collectionId);
    if (!col) return groups;
    const ids = new Set(col.groupIds);
    return groups.filter((g) => ids.has(g.id));
  }, [groups, filters.collectionId, collections]);

  const filtered = useMemo(() => applyFilters(collectionGroups, filters), [collectionGroups, filters]);
  const sorted = useMemo(() => sortGroups(filtered, sortKey, sortDir), [filtered, sortKey, sortDir]);
  const { pageItems, pageCount, page: safePage } = paginate(sorted, page, pageSize);

  const selectedExisting = selected.filter((id) => groups.some((g) => g.id === id));
  const unknownCounts = filtered.filter((g) => g.memberCount === null).length;
  const unknownVisibility = filtered.filter((g) => g.visibility === 'unknown').length;
  const demoInStore = groups.filter((g) => g.demo).length;
  const activeCount = countActiveFilters(filters);

  const patch = (p: Partial<ResultFilters>) => props.onFiltersChange({ ...filters, ...p });
  const clearFilters = () => props.onFiltersChange({ ...defaultResultFilters(), showDemo: filters.showDemo });

  const toggleSelect = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const pageIds = pageItems.map((g) => g.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.includes(id));
  const toggleSelectPage = () =>
    setSelected((s) => {
      if (allPageSelected) return s.filter((id) => !pageIds.includes(id));
      return [...new Set([...s, ...pageIds])];
    });

  const exportCsv = (list: GroupRecord[], label: string) => {
    const csv = groupsToCsv(list, evidence);
    downloadText(`nightfinder-${label}-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    props.onToast({ kind: 'success', text: `Exported ${Math.min(list.length, 10000)} record(s) to CSV.` });
  };

  const copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      props.onToast({ kind: 'success', text: 'Group URL copied.' });
    } catch {
      props.onToast({ kind: 'error', text: 'Copy failed. Select the URL and copy it manually.' });
    }
  };

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    setMError(null);
    const countRaw = mCount.trim();
    const parsedCount = countRaw === '' ? null : Number(countRaw);
    if (countRaw !== '' && (!Number.isInteger(parsedCount) || (parsedCount ?? -1) < 0)) {
      setMError('Member count must be a non-negative integer, or blank for Unknown.');
      return;
    }
    const error = props.onAddManual({
      url: mUrl,
      name: mName || undefined,
      visibility: mVisibility,
      memberCount: parsedCount,
      memberCountType: countRaw === '' ? 'unknown' : mCountType,
      category: mCategory || undefined,
      language: mLanguage || undefined,
      countryOrRegion: mCountry || undefined,
    });
    if (error) {
      setMError(error);
      return;
    }
    props.onToast({ kind: 'success', text: 'Group saved.' });
    setMUrl('');
    setMName('');
    setMCount('');
    setMCategory('');
    setMLanguage('');
    setMCountry('');
    setShowManual(false);
  };

  const sortHeader = (key: SortKey, label: string) => (
    <th
      className="sortable"
      scope="col"
      aria-sort={sortKey === key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
      onClick={() => {
        if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
        else {
          setSortKey(key);
          setSortDir(key === 'name' ? 'asc' : 'desc');
        }
      }}
    >
      {label} {sortKey === key ? (sortDir === 'asc' ? '▲' : '▼') : ''}
    </th>
  );

  const chips: { label: string; clear: () => void }[] = [];
  if (filters.publicOnly) chips.push({ label: 'Public only', clear: () => patch({ publicOnly: false }) });
  if (filters.includeUnknownVisibility) chips.push({ label: 'Include unknown visibility', clear: () => patch({ includeUnknownVisibility: false }) });
  if (filters.minMembers !== null || filters.maxMembers !== null) {
    chips.push({
      label: `Members ${filters.minMembers ?? '0'}–${filters.maxMembers ?? '∞'}`,
      clear: () => patch({ minMembers: null, maxMembers: null }),
    });
  }
  if (filters.includeUnknownCounts) chips.push({ label: 'Include unknown counts', clear: () => patch({ includeUnknownCounts: false }) });
  if (filters.exactOnlyCounts) chips.push({ label: 'Exact counts only', clear: () => patch({ exactOnlyCounts: false }) });
  if (filters.approvalStatus !== 'any') chips.push({ label: `Approval: ${APPROVAL_STATUS_LABELS[filters.approvalStatus]}`, clear: () => patch({ approvalStatus: 'any' }) });
  if (filters.activity !== 'any') chips.push({ label: filters.activity === 'recent' ? 'Recent activity' : 'Stale activity', clear: () => patch({ activity: 'any' }) });
  if (filters.country.trim()) chips.push({ label: `Region: ${filters.country.trim()}`, clear: () => patch({ country: '' }) });
  if (filters.language.trim()) chips.push({ label: `Language: ${filters.language.trim()}`, clear: () => patch({ language: '' }) });
  if (filters.bookmarkedOnly) chips.push({ label: 'Bookmarked only', clear: () => patch({ bookmarkedOnly: false }) });
  if (filters.reviewedOnly) chips.push({ label: 'Reviewed only', clear: () => patch({ reviewedOnly: false }) });
  if (filters.tag.trim()) chips.push({ label: `Tag: ${filters.tag.trim()}`, clear: () => patch({ tag: '' }) });
  if (filters.collectionId) {
    const colName = collections.find((c) => c.id === filters.collectionId)?.name ?? 'Collection';
    chips.push({ label: `Collection: ${colName}`, clear: () => patch({ collectionId: null }) });
  }
  if (filters.dateFrom || filters.dateTo) {
    chips.push({ label: `Discovered ${filters.dateFrom || '…'} to ${filters.dateTo || '…'}`, clear: () => patch({ dateFrom: '', dateTo: '' }) });
  }

  const collectionOptions = [
    { value: '', label: 'All' },
    ...collections.map((c) => ({ value: c.id, label: `${c.name} (${c.groupIds.length})` })),
  ];
  const effectiveBulkCollection = bulkCollection || collections[0]?.id || '';

  return (
    <div>
      <div className="row-between">
        <p className="small" style={{ margin: 0 }}>
          {filtered.length} of {groups.length} groups · {unknownCounts} unknown members · {unknownVisibility} unknown
          visibility{demoInStore > 0 ? ` · ${demoInStore} demo stored` : ''}
        </p>
        <div className="row">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => exportCsv(sorted, 'filtered')} disabled={sorted.length === 0}>
            <IconDownload /> Export CSV
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setShowManual((v) => !v)} aria-expanded={showManual}>
            <IconPlus /> Add group
          </button>
        </div>
      </div>

      {showManual ? (
        <form className="card" onSubmit={submitManual} style={{ marginTop: 16 }} noValidate>
          <h3 style={{ marginTop: 0 }}>Add group manually</h3>
          <div className="grid grid-2">
            <div className="field">
              <label htmlFor="m-url">Group URL *</label>
              <input id="m-url" className="input" type="url" value={mUrl} onChange={(e) => setMUrl(e.target.value)} placeholder="https://www.facebook.com/groups/…" required />
            </div>
            <div className="field">
              <label htmlFor="m-name">Group name</label>
              <input id="m-name" className="input" value={mName} onChange={(e) => setMName(e.target.value)} />
            </div>
            <ChipSelect label="Visibility" value={mVisibility} options={VISIBILITY_OPTIONS} onChange={setMVisibility} />
            <div className="field-row">
              <div className="field">
                <label htmlFor="m-count">Member count</label>
                <input id="m-count" className="input" type="number" min={0} inputMode="numeric" value={mCount} onChange={(e) => setMCount(e.target.value)} placeholder="Blank = Unknown" />
              </div>
              <ChipSelect label="Count type" value={mCountType} options={COUNT_TYPE_OPTIONS} onChange={setMCountType} />
            </div>
            <div className="field">
              <label htmlFor="m-category">Category</label>
              <input id="m-category" className="input" value={mCategory} onChange={(e) => setMCategory(e.target.value)} />
            </div>
            <div className="grid grid-2" style={{ gap: 10 }}>
              <div className="field">
                <label htmlFor="m-language">Language</label>
                <input id="m-language" className="input" value={mLanguage} onChange={(e) => setMLanguage(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="m-country">Country / region</label>
                <input id="m-country" className="input" value={mCountry} onChange={(e) => setMCountry(e.target.value)} />
              </div>
            </div>
          </div>
          {mError ? (
            <div className="field-error" role="alert">
              {mError}
            </div>
          ) : null}
          <div className="row" style={{ marginTop: 6 }}>
            <button type="submit" className="btn btn-primary">
              Save group
            </button>
            <button type="button" className="btn" onClick={() => setShowManual(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      <div className="card" style={{ marginTop: 16 }}>
        <div className="toolbar">
          <div className="field" style={{ flex: '1 1 220px' }}>
            <label htmlFor="db-search">Search</label>
            <input id="db-search" className="input" type="search" value={filters.searchText} onChange={(e) => patch({ searchText: e.target.value })} placeholder="Name, URL, category, tag…" />
          </div>
          <div className="field" style={{ flex: '0 1 140px' }}>
            <label htmlFor="db-tag">Tag</label>
            <input id="db-tag" className="input" value={filters.tag} onChange={(e) => patch({ tag: e.target.value })} placeholder="Any" />
          </div>
          <ChipSelect label="Sort by" value={sortKey} options={SORT_OPTIONS} onChange={setSortKey} />
          <ChipSelect label="Order" value={sortDir} options={DIR_OPTIONS} onChange={setSortDir} />
          <ChipSelect
            label="Per page"
            value={String(pageSize)}
            options={PAGE_SIZE_OPTIONS}
            onChange={(v) => setPageSize(Number(v))}
          />
        </div>

        <div className="toolbar" style={{ marginTop: 14 }}>
          <ChipSelect
            label="Approval evidence"
            value={filters.approvalStatus}
            options={APPROVAL_OPTIONS}
            onChange={(v) => patch({ approvalStatus: v })}
          />
          {collections.length > 0 ? (
            <ChipSelect
              label="Collection"
              value={filters.collectionId ?? ''}
              options={collectionOptions}
              onChange={(v) => patch({ collectionId: v || null })}
            />
          ) : null}
          <ChipSelect
            label="Activity"
            value={filters.activity}
            options={ACTIVITY_OPTIONS}
            onChange={(v) => patch({ activity: v })}
          />
        </div>

        <div className="row" style={{ marginTop: 12 }}>
          <label className="check-row" style={{ minHeight: 38 }}>
            <input type="checkbox" checked={filters.publicOnly} onChange={(e) => patch({ publicOnly: e.target.checked })} /> Public only
          </label>
          <label className="check-row" style={{ minHeight: 38 }}>
            <input type="checkbox" checked={filters.includeUnknownVisibility} onChange={(e) => patch({ includeUnknownVisibility: e.target.checked })} /> Include unknown visibility
          </label>
          <label className="check-row" style={{ minHeight: 38 }}>
            <input type="checkbox" checked={filters.bookmarkedOnly} onChange={(e) => patch({ bookmarkedOnly: e.target.checked })} /> Bookmarked
          </label>
          <label className="check-row" style={{ minHeight: 38 }}>
            <input type="checkbox" checked={filters.reviewedOnly} onChange={(e) => patch({ reviewedOnly: e.target.checked })} /> Reviewed
          </label>
          <label className="check-row" style={{ minHeight: 38 }}>
            <input type="checkbox" checked={filters.showDemo} onChange={(e) => patch({ showDemo: e.target.checked })} /> Show demo
          </label>
          <label className="check-row" style={{ minHeight: 38 }}>
            <input type="checkbox" checked={filters.includeUnknownCounts} onChange={(e) => patch({ includeUnknownCounts: e.target.checked })} /> Include unknown counts
          </label>
          <label className="check-row" style={{ minHeight: 38 }}>
            <input type="checkbox" checked={filters.exactOnlyCounts} onChange={(e) => patch({ exactOnlyCounts: e.target.checked })} /> Exact counts only
          </label>
        </div>

        <div className="field-row" style={{ marginTop: 10 }}>
          <div className="field">
            <label htmlFor="db-min">Min members</label>
            <input
              id="db-min"
              className="input"
              type="number"
              min={0}
              inputMode="numeric"
              placeholder="Any"
              value={filters.minMembers ?? ''}
              onChange={(e) => patch({ minMembers: e.target.value.trim() === '' ? null : Math.trunc(Number(e.target.value)) || 0 })}
            />
          </div>
          <div className="field">
            <label htmlFor="db-max">Max members</label>
            <input
              id="db-max"
              className="input"
              type="number"
              min={0}
              inputMode="numeric"
              placeholder="Any"
              value={filters.maxMembers ?? ''}
              onChange={(e) => patch({ maxMembers: e.target.value.trim() === '' ? null : Math.trunc(Number(e.target.value)) || 0 })}
            />
          </div>
          <div className="field">
            <label htmlFor="db-country">Country / region</label>
            <input id="db-country" className="input" value={filters.country} onChange={(e) => patch({ country: e.target.value })} placeholder="Any" />
          </div>
          <div className="field">
            <label htmlFor="db-language">Language</label>
            <input id="db-language" className="input" value={filters.language} onChange={(e) => patch({ language: e.target.value })} placeholder="Any" />
          </div>
          <div className="field">
            <label htmlFor="db-from">Discovered from</label>
            <input id="db-from" className="input" type="date" value={filters.dateFrom} onChange={(e) => patch({ dateFrom: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="db-to">Discovered to</label>
            <input id="db-to" className="input" type="date" value={filters.dateTo} onChange={(e) => patch({ dateTo: e.target.value })} />
          </div>
        </div>

        {chips.length > 0 ? (
          <div className="row" style={{ marginTop: 12 }} aria-label="Active filters">
            {chips.map((chip) => (
              <span key={chip.label} className="chip">
                {chip.label}
                <button type="button" aria-label={`Remove filter ${chip.label}`} onClick={chip.clear}>
                  ×
                </button>
              </span>
            ))}
            <button type="button" className="btn btn-sm btn-ghost" onClick={clearFilters}>
              Clear all{activeCount > 0 ? ` (${activeCount})` : ''}
            </button>
          </div>
        ) : null}
      </div>

      {selectedExisting.length > 0 ? (
        <div className="card" style={{ marginTop: 16 }} aria-label="Bulk actions">
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <strong style={{ alignSelf: 'center' }}>{selectedExisting.length} selected</strong>
            <button type="button" className="btn btn-sm" onClick={() => exportCsv(groups.filter((g) => selectedExisting.includes(g.id)), 'selected')}>
              <IconDownload /> Export
            </button>
            <button type="button" className="btn btn-sm" onClick={() => { props.onBulkPatch(selectedExisting, { bookmarked: true }); props.onToast({ kind: 'success', text: 'Bookmarked selected groups.' }); }}>
              <IconBookmark /> Bookmark
            </button>
            <button type="button" className="btn btn-sm" onClick={() => { props.onBulkPatch(selectedExisting, { reviewed: true }); props.onToast({ kind: 'success', text: 'Marked selected groups as reviewed.' }); }}>
              Reviewed
            </button>
            <div className="field" style={{ marginBottom: 0, flex: '0 1 150px' }}>
              <label htmlFor="bulk-tag">Add tag</label>
              <input id="bulk-tag" className="input" value={bulkTag} onChange={(e) => setBulkTag(e.target.value)} placeholder="tag" />
            </div>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!bulkTag.trim()}
              onClick={() => {
                props.onBulkPatch(selectedExisting, { addTag: bulkTag.trim() });
                setBulkTag('');
                props.onToast({ kind: 'success', text: 'Tag added.' });
              }}
            >
              Apply tag
            </button>
            {collections.length > 0 ? (
              <>
                <ChipSelect
                  label="Collection"
                  value={effectiveBulkCollection}
                  options={collections.map((c) => ({ value: c.id, label: c.name }))}
                  onChange={setBulkCollection}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!effectiveBulkCollection}
                  onClick={() => {
                    props.onAddToCollection(effectiveBulkCollection, selectedExisting);
                    props.onToast({ kind: 'success', text: 'Added to collection.' });
                  }}
                >
                  Add to collection
                </button>
              </>
            ) : null}
            <button type="button" className="btn btn-sm btn-danger" onClick={() => setConfirmDelete(true)}>
              <IconTrash /> Delete
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSelected([])}>
              Clear
            </button>
          </div>
        </div>
      ) : null}

      <div style={{ marginTop: 16 }}>
        {groups.length === 0 ? (
          <EmptyState
            title="No groups saved yet"
            action={
              <button type="button" className="btn btn-primary" onClick={props.onGoDiscover}>
                <IconPlus /> Find groups
              </button>
            }
          >
            Search on Google in Discover and import the group links, or add one manually.
          </EmptyState>
        ) : filtered.length === 0 ? (
          <EmptyState title="No groups match these filters" action={<button type="button" className="btn" onClick={clearFilters}>Clear filters</button>}>
            <span>
              Try widening the member range or including unknown counts.
              {demoInStore > 0 && !filters.showDemo ? ' Demo records are stored — turn on “Show demo” to see them.' : ''}
            </span>
          </EmptyState>
        ) : (
          <>
            <div className="table-wrap results-table">
              <table className="data">
                <thead>
                  <tr>
                    <th scope="col">
                      <input
                        type="checkbox"
                        aria-label="Select all groups on this page"
                        checked={allPageSelected}
                        onChange={toggleSelectPage}
                        style={{ width: 18, height: 18, accentColor: 'var(--accent-cyan)' }}
                      />
                    </th>
                    {sortHeader('name', 'Group')}
                    <th scope="col">Visibility</th>
                    {sortHeader('memberCount', 'Members')}
                    <th scope="col">Post approval</th>
                    <th scope="col">Category</th>
                    <th scope="col">Source</th>
                    {sortHeader('lastChecked', 'Last checked')}
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((g) => (
                    <tr key={g.id} className={selected.includes(g.id) ? 'selected' : undefined}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Select ${g.name ?? g.canonicalUrl}`}
                          checked={selected.includes(g.id)}
                          onChange={() => toggleSelect(g.id)}
                          style={{ width: 18, height: 18, accentColor: 'var(--accent-cyan)' }}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '2px 4px', height: 'auto', justifyContent: 'flex-start' }}
                          onClick={(e) => props.onOpenGroup(g, e.currentTarget)}
                        >
                          <span className="group-name-cell">{g.name ?? 'Unnamed group'}</span>
                        </button>
                        <div className="row" style={{ gap: 6, marginTop: 2 }}>
                          {g.demo ? <DemoBadge /> : null}
                          {g.bookmarked ? <span className="badge badge-violet">Bookmarked</span> : null}
                          {g.tags.slice(0, 3).map((t) => (
                            <span key={t} className="badge">
                              {t}
                            </span>
                          ))}
                        </div>
                        <div className="group-url-cell">{g.canonicalUrl}</div>
                      </td>
                      <td>
                        <VisibilityBadge visibility={g.visibility} />
                      </td>
                      <td>{formatMemberCount(g)}</td>
                      <td>
                        <ApprovalBadge status={g.postApproval} />
                      </td>
                      <td>{g.category ?? '—'}</td>
                      <td>
                        <span className="mono">{g.sourceKey}</span>
                      </td>
                      <td>{formatDate(g.lastCheckedAt)}</td>
                      <td>
                        <div className="row" style={{ flexWrap: 'nowrap' }}>
                          <button type="button" className="icon-btn" aria-label={`Details for ${g.name ?? g.canonicalUrl}`} onClick={(e) => props.onOpenGroup(g, e.currentTarget)}>
                            <IconInfo size={17} />
                          </button>
                          <button type="button" className="icon-btn" aria-label={`Copy URL for ${g.name ?? g.canonicalUrl}`} onClick={() => void copyUrl(g.canonicalUrl)}>
                            <IconCopy />
                          </button>
                          <a className="icon-btn" aria-label={`Open ${g.name ?? g.canonicalUrl} on Facebook in a new tab`} href={g.canonicalUrl} target="_blank" rel="noopener noreferrer">
                            <IconExternal />
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mobile-cards" aria-label="Groups list">
              {pageItems.map((g) => (
                <article key={g.id} className="card">
                  <div className="row-between">
                    <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '2px 4px' }} onClick={(e) => props.onOpenGroup(g, e.currentTarget)}>
                      <span className="group-name-cell">{g.name ?? 'Unnamed group'}</span>
                    </button>
                    <input
                      type="checkbox"
                      aria-label={`Select ${g.name ?? g.canonicalUrl}`}
                      checked={selected.includes(g.id)}
                      onChange={() => toggleSelect(g.id)}
                      style={{ width: 20, height: 20, accentColor: 'var(--accent-cyan)' }}
                    />
                  </div>
                  <div className="row" style={{ marginTop: 8 }}>
                    <VisibilityBadge visibility={g.visibility} />
                    <ApprovalBadge status={g.postApproval} />
                    {g.demo ? <DemoBadge /> : null}
                  </div>
                  <dl className="kv" style={{ marginTop: 10 }}>
                    <div><dt>Members</dt><dd>{formatMemberCount(g)}</dd></div>
                    <div><dt>Category</dt><dd>{g.category ?? '—'}</dd></div>
                    <div><dt>Source</dt><dd className="mono">{g.sourceKey}</dd></div>
                    <div><dt>Last checked</dt><dd>{formatDate(g.lastCheckedAt)}</dd></div>
                  </dl>
                  <div className="group-url-cell" style={{ marginTop: 8 }}>{g.canonicalUrl}</div>
                  <div className="row" style={{ marginTop: 12 }}>
                    <button type="button" className="btn btn-sm" onClick={(e) => props.onOpenGroup(g, e.currentTarget)}>Details</button>
                    <button type="button" className="btn btn-sm" onClick={() => void copyUrl(g.canonicalUrl)}>Copy URL</button>
                    <a className="btn btn-sm btn-primary" href={g.canonicalUrl} target="_blank" rel="noopener noreferrer">
                      Open <IconExternal />
                    </a>
                  </div>
                </article>
              ))}
            </div>

            <div className="pagination" style={{ marginTop: 14 }}>
              <span className="small">
                Page {safePage} of {pageCount} · {sorted.length} group(s)
              </span>
              <button type="button" className="btn btn-sm" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>
                Previous
              </button>
              <button type="button" className="btn btn-sm" disabled={safePage >= pageCount} onClick={() => setPage(safePage + 1)}>
                Next
              </button>
            </div>
          </>
        )}
      </div>

      {confirmDelete ? (
        <ConfirmModal
          title={`Delete ${selectedExisting.length} group(s)?`}
          confirmLabel="Delete permanently"
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            props.onDeleteGroups(selectedExisting);
            setSelected([]);
            setConfirmDelete(false);
            props.onToast({ kind: 'success', text: 'Selected groups deleted.' });
          }}
        >
          <p>Removes the records, their evidence, and their history from this browser. No undo.</p>
        </ConfirmModal>
      ) : null}
    </div>
  );
}
