import { useState } from 'react';
import type { Collection, GroupRecord, SavedSearch } from '../lib/types';
import {
  ConfirmModal,
  DemoBadge,
  EmptyState,
  IconPlus,
  IconTrash,
  formatDateTime,
} from './ui';

interface Props {
  collections: Collection[];
  savedSearches: SavedSearch[];
  groups: GroupRecord[];
  onCreateCollection: (name: string) => string | undefined;
  onDeleteCollection: (id: string) => void;
  onOpenCollection: (id: string) => void;
  onApplySavedSearch: (search: SavedSearch) => void;
  onDeleteSavedSearch: (id: string) => void;
  onOpenGroup: (group: GroupRecord, trigger?: HTMLElement | null) => void;
}

export default function Collections(props: Props) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteCollection, setPendingDeleteCollection] = useState<Collection | null>(null);
  const [pendingDeleteSearch, setPendingDeleteSearch] = useState<SavedSearch | null>(null);

  const groupById = new Map(props.groups.map((g) => [g.id, g]));

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    const err = props.onCreateCollection(name);
    if (err) setError(err);
    else {
      setError(null);
      setName('');
    }
  };

  return (
    <div>
      <h2 className="page-title">Collections & saved searches</h2>
      <p className="page-sub">
        Organize saved groups into named collections, and reuse keyword presets. Collections only regroup records
        already in your database — nothing is fetched from Facebook here.
      </p>

      <form className="card" onSubmit={create} style={{ marginTop: 16 }} noValidate>
        <h3 style={{ marginTop: 0 }}>New collection</h3>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="field" style={{ marginBottom: 0, flex: '1 1 260px' }}>
            <label htmlFor="col-name">Collection name</label>
            <input id="col-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Local gardening groups" />
          </div>
          <button type="submit" className="btn btn-primary">
            <IconPlus /> Create collection
          </button>
        </div>
        {error ? (
          <div className="field-error" role="alert" style={{ marginTop: 10 }}>
            {error}
          </div>
        ) : null}
        <p className="small" style={{ marginTop: 8 }}>
          Add groups to a collection from the Database bulk actions or from a group’s detail view.
        </p>
      </form>

      <h3 style={{ marginTop: 24 }}>Collections ({props.collections.length})</h3>
      {props.collections.length === 0 ? (
        <EmptyState title="No collections yet">Create one above, then add groups from the database.</EmptyState>
      ) : (
        <div className="grid grid-3" style={{ marginTop: 12 }}>
          {props.collections.map((col) => (
            <article key={col.id} className="card">
              <div className="row-between">
                <h4 style={{ margin: 0 }}>{col.name}</h4>
                <span className="badge">{col.groupIds.length} group(s)</span>
              </div>
              <p className="small muted" style={{ marginTop: 6 }}>
                Created {formatDateTime(col.createdAt)}
              </p>
              <div style={{ marginTop: 10, display: 'grid', gap: 6 }}>
                {col.groupIds.slice(0, 4).map((id) => {
                  const g = groupById.get(id);
                  if (!g) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ justifyContent: 'flex-start', padding: '4px 6px' }}
                      onClick={(e) => props.onOpenGroup(g, e.currentTarget)}
                    >
                      <span>{g.name ?? 'Unnamed group'}</span>
                      {g.demo ? <DemoBadge /> : null}
                    </button>
                  );
                })}
                {col.groupIds.length > 4 ? <div className="small muted">…and {col.groupIds.length - 4} more</div> : null}
                {col.groupIds.length === 0 ? <div className="small">Empty — add groups from the database.</div> : null}
              </div>
              <div className="row" style={{ marginTop: 14 }}>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => props.onOpenCollection(col.id)}>
                  View in database
                </button>
                <button type="button" className="btn btn-sm btn-danger" onClick={() => setPendingDeleteCollection(col)}>
                  <IconTrash /> Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <h3 style={{ marginTop: 28 }}>Saved searches ({props.savedSearches.length})</h3>
      {props.savedSearches.length === 0 ? (
        <EmptyState title="No saved searches">
          Save a keyword preset from Discover (keyword or demo tab) and it will appear here for one-click reuse.
        </EmptyState>
      ) : (
        <div className="grid" style={{ marginTop: 12 }}>
          {props.savedSearches.map((s) => (
            <article key={s.id} className="card">
              <div className="row-between">
                <div>
                  <strong>{s.name}</strong>{' '}
                  <span className="badge badge-violet">{s.mode === 'demo' ? 'Demo' : 'Keyword'} preset</span>
                  <div className="small" style={{ marginTop: 4 }}>
                    Terms: {s.queryTerms.join(' · ') || '(all fixtures)'} · Saved {formatDateTime(s.createdAt)}
                  </div>
                  <div className="small muted">
                    Public only: {s.filters.publicOnly ? 'yes' : 'no'} · Members:{' '}
                    {s.filters.minMembers ?? 'any'}–{s.filters.maxMembers ?? 'any'} · Approval:{' '}
                    {s.filters.approvalStatus === 'any' ? 'any' : s.filters.approvalStatus}
                  </div>
                </div>
                <div className="row">
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => props.onApplySavedSearch(s)}>
                    Apply in Discover
                  </button>
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => setPendingDeleteSearch(s)}>
                    <IconTrash /> Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {pendingDeleteCollection ? (
        <ConfirmModal
          title={`Delete collection “${pendingDeleteCollection.name}”?`}
          confirmLabel="Delete collection"
          onCancel={() => setPendingDeleteCollection(null)}
          onConfirm={() => {
            props.onDeleteCollection(pendingDeleteCollection.id);
            setPendingDeleteCollection(null);
          }}
        >
          <p>The collection list is deleted. The groups themselves stay in the database.</p>
        </ConfirmModal>
      ) : null}

      {pendingDeleteSearch ? (
        <ConfirmModal
          title={`Delete saved search “${pendingDeleteSearch.name}”?`}
          confirmLabel="Delete preset"
          onCancel={() => setPendingDeleteSearch(null)}
          onConfirm={() => {
            props.onDeleteSavedSearch(pendingDeleteSearch.id);
            setPendingDeleteSearch(null);
          }}
        >
          <p>The preset is deleted. Past jobs are not affected.</p>
        </ConfirmModal>
      ) : null}
    </div>
  );
}
