import { useEffect, useRef, useState } from 'react';
import type {
  ApprovalType,
  Confidence,
  EvidenceRecord,
  GroupRecord,
  Observation,
} from '../lib/types';
import {
  APPROVAL_STATUS_LABELS,
  EVIDENCE_TYPES,
  isEvidenceStale,
  validateEvidenceInput,
} from '../lib/evidence';
import { isSafeHttpsUrl } from '../lib/url';
import { STALE_EVIDENCE_DAYS } from '../lib/config';
import {
  Alert,
  ApprovalBadge,
  DemoBadge,
  IconBookmark,
  IconCheck,
  IconCopy,
  IconExternal,
  IconRefresh,
  IconX,
  VisibilityBadge,
  formatDate,
  formatDateTime,
  formatMemberCount,
} from './ui';
import type { EvidenceInput, GroupPatch } from '../lib/store';

export interface ToastMsg {
  kind: 'info' | 'success' | 'error';
  text: string;
}

interface Props {
  group: GroupRecord;
  evidence: EvidenceRecord[];
  observations: Observation[];
  collections: { id: string; name: string }[];
  onClose: () => void;
  onPatch: (patch: GroupPatch) => void;
  onMarkChecked: () => void;
  onAddEvidence: (input: EvidenceInput) => string | undefined;
  onAddToCollection: (collectionId: string) => void;
  onToast: (toast: ToastMsg) => void;
}

const todayInputValue = () => new Date().toISOString().slice(0, 10);

export default function GroupDrawer({
  group,
  evidence,
  observations,
  collections,
  onClose,
  onPatch,
  onMarkChecked,
  onAddEvidence,
  onAddToCollection,
  onToast,
}: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [approvalType, setApprovalType] = useState<ApprovalType>('post');
  const [status, setStatus] = useState<EvidenceRecord['status']>('likely_auto_approval');
  const [evidenceType, setEvidenceType] = useState<string>('observed_posts');
  const [confidence, setConfidence] = useState<Confidence>('medium');
  const [checkedAt, setCheckedAt] = useState(todayInputValue());
  const [expiresAt, setExpiresAt] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [notesDraft, setNotesDraft] = useState(group.notes);
  const [tagsDraft, setTagsDraft] = useState(group.tags.join(', '));
  const [nameDraft, setNameDraft] = useState(group.name ?? '');
  const [categoryDraft, setCategoryDraft] = useState(group.category ?? '');
  const [languageDraft, setLanguageDraft] = useState(group.language ?? '');
  const [countryDraft, setCountryDraft] = useState(group.countryOrRegion ?? '');
  const [collectionId, setCollectionId] = useState(collections[0]?.id ?? '');

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const latestFor = (type: ApprovalType) =>
    evidence.filter((e) => e.approvalType === type).sort((a, b) => b.checkedAt.localeCompare(a.checkedAt))[0];

  const submitEvidence = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateEvidenceInput({
      status,
      evidenceType,
      evidenceNote: note,
      confidence,
      checkedAt,
    });
    if (validationError) {
      setFormError(validationError);
      return;
    }
    if (sourceUrl.trim() && !isSafeHttpsUrl(sourceUrl.trim())) {
      setFormError('Evidence source URL must be a valid https:// link without credentials.');
      return;
    }
    const error = onAddEvidence({
      approvalType,
      status,
      evidenceType,
      evidenceNote: note,
      evidenceSourceUrl: sourceUrl.trim() || undefined,
      checkedAt,
      confidence,
      expiresAt: expiresAt || null,
    });
    if (error) {
      setFormError(error);
      return;
    }
    setFormError(null);
    setNote('');
    setSourceUrl('');
    onToast({ kind: 'success', text: 'Evidence saved. Approval status updated from this observation.' });
  };

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(group.canonicalUrl);
      onToast({ kind: 'success', text: 'Group URL copied.' });
    } catch {
      onToast({ kind: 'error', text: 'Copy failed. Select the URL and copy it manually.' });
    }
  };

  const renderApprovalBlock = (type: ApprovalType, current: GroupRecord['postApproval']) => {
    const latest = latestFor(type);
    const stale = latest ? isEvidenceStale(latest) : false;
    const typeLabel = EVIDENCE_TYPES.find((t) => t.value === latest?.evidenceType)?.label ?? latest?.evidenceType;
    return (
      <div className="card" style={{ padding: 14 }}>
        <div className="row-between">
          <strong style={{ textTransform: 'capitalize' }}>{type} approval</strong>
          <ApprovalBadge status={current} />
        </div>
        {latest ? (
          <div style={{ marginTop: 8 }}>
            <div className="small">
              Checked {formatDate(latest.checkedAt)} · {typeLabel} · confidence {latest.confidence}
              {latest.verifierType === 'manual' ? ' · recorded by you' : ''}
            </div>
            {stale ? (
              <div className="stale-text small" style={{ marginTop: 4 }}>
                Stale evidence — last checked more than {STALE_EVIDENCE_DAYS} days ago or past its expiry. Re-check before relying on this.
              </div>
            ) : null}
            <p style={{ margin: '8px 0 0', fontSize: 14 }}>{latest.evidenceNote}</p>
            {latest.evidenceSourceUrl && isSafeHttpsUrl(latest.evidenceSourceUrl) ? (
              <p className="small" style={{ marginTop: 6 }}>
                Source:{' '}
                <a href={latest.evidenceSourceUrl} target="_blank" rel="noopener noreferrer">
                  {latest.evidenceSourceUrl}
                </a>
              </p>
            ) : null}
          </div>
        ) : (
          <p className="small" style={{ marginTop: 8 }}>
            No evidence recorded yet. Status stays Unknown until someone records what they actually observed.
          </p>
        )}
      </div>
    );
  };

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} aria-hidden="true" />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={`Group details: ${group.name ?? group.canonicalUrl}`}>
        <div className="drawer-head">
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2>{group.name ?? 'Unnamed group'}</h2>
            <div className="row" style={{ marginTop: 6 }}>
              <VisibilityBadge visibility={group.visibility} />
              <ApprovalBadge status={group.postApproval} />
              {group.demo ? <DemoBadge /> : null}
              {group.bookmarked ? <span className="badge badge-violet">Bookmarked</span> : null}
              {group.reviewed ? <span className="badge badge-success">Reviewed</span> : null}
            </div>
          </div>
          <button ref={closeRef} type="button" className="icon-btn" aria-label="Close group details" onClick={onClose}>
            <IconX size={17} />
          </button>
        </div>

        {group.demo ? (
          <div style={{ marginTop: 14 }}>
            <Alert tone="demo" title="Synthetic demo record">
              This record comes from demo fixtures. It is not a live Facebook group and proves nothing about any real group.
            </Alert>
          </div>
        ) : null}

        <div className="row" style={{ marginTop: 16 }}>
          <a className="btn btn-primary" href={group.canonicalUrl} target="_blank" rel="noopener noreferrer">
            Open group <IconExternal />
          </a>
          <button type="button" className="btn" onClick={() => void copyUrl()}>
            <IconCopy /> Copy URL
          </button>
          <button
            type="button"
            className="btn"
            aria-pressed={group.bookmarked}
            onClick={() => onPatch({ bookmarked: !group.bookmarked })}
          >
            <IconBookmark /> {group.bookmarked ? 'Bookmarked' : 'Bookmark'}
          </button>
        </div>

        <p className="mono muted" style={{ marginTop: 12, overflowWrap: 'anywhere' }}>
          {group.canonicalUrl}
        </p>

        {group.description ? <p style={{ fontSize: 14 }}>{group.description}</p> : null}

        <dl className="meta-grid">
          <div>
            <dt>Visibility</dt>
            <dd>
              {group.visibility === 'unknown' ? 'Unknown' : group.visibility}
              {group.visibilityObservedAt ? <span className="muted"> · {formatDate(group.visibilityObservedAt)}</span> : null}
            </dd>
          </div>
          <div>
            <dt>Member count</dt>
            <dd>
              {formatMemberCount(group)}
              {group.memberCountObservedAt ? <span className="muted"> · {formatDate(group.memberCountObservedAt)}</span> : null}
            </dd>
          </div>
          <div>
            <dt>Category</dt>
            <dd>{group.category ?? 'Unknown'}</dd>
          </div>
          <div>
            <dt>Language / region</dt>
            <dd>
              {group.language ?? 'Unknown'}
              {group.countryOrRegion ? ` · ${group.countryOrRegion}` : ''}
            </dd>
          </div>
          <div>
            <dt>Source</dt>
            <dd>
              <span className="mono">{group.sourceKey}</span> <span className="muted">({group.origin})</span>
            </dd>
          </div>
          <div>
            <dt>First discovered</dt>
            <dd>{formatDateTime(group.firstDiscoveredAt)}</dd>
          </div>
          <div>
            <dt>Last seen</dt>
            <dd>{formatDateTime(group.lastSeenAt)}</dd>
          </div>
          <div>
            <dt>Last checked</dt>
            <dd>{formatDateTime(group.lastCheckedAt)}</dd>
          </div>
          <div>
            <dt>Discovered by query</dt>
            <dd>{group.discoveredByQuery ?? '—'}</dd>
          </div>
          <div>
            <dt>Tags</dt>
            <dd>{group.tags.length > 0 ? group.tags.join(', ') : 'None'}</dd>
          </div>
        </dl>

        <div className="row">
          <button type="button" className="btn btn-sm" onClick={onMarkChecked}>
            <IconRefresh /> Mark checked now
          </button>
          <button
            type="button"
            className="btn btn-sm"
            aria-pressed={group.reviewed}
            onClick={() => onPatch({ reviewed: !group.reviewed })}
          >
            <IconCheck /> {group.reviewed ? 'Reviewed' : 'Mark as reviewed'}
          </button>
        </div>
        <p className="small" style={{ marginTop: 8 }}>
          “Mark checked now” records that you looked at this record today. It does not verify any Facebook setting by itself.
        </p>

        <h3 style={{ marginTop: 24 }}>Approval evidence</h3>
        <p className="small">
          Membership approval and post approval are separate. A public group listing proves neither. Status only changes when evidence is recorded below.
        </p>
        <div className="grid" style={{ marginTop: 12 }}>
          {renderApprovalBlock('membership', group.membershipApproval)}
          {renderApprovalBlock('post', group.postApproval)}
        </div>

        <form onSubmit={submitEvidence} style={{ marginTop: 18 }} noValidate>
          <h3>Add verification evidence</h3>
          <p className="small">
            Record only what you actually observed, and the date you observed it. “Verified” requires direct observation of the setting, high confidence, and a note of at least 20 characters.
          </p>
          <div className="grid grid-2">
            <div className="field">
              <label htmlFor="ev-type-approval">Approval type</label>
              <select id="ev-type-approval" className="input" value={approvalType} onChange={(e) => setApprovalType(e.target.value as ApprovalType)}>
                <option value="post">Post approval</option>
                <option value="membership">Membership approval</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="ev-status">Outcome</label>
              <select id="ev-status" className="input" value={status} onChange={(e) => setStatus(e.target.value as EvidenceRecord['status'])}>
                {(Object.keys(APPROVAL_STATUS_LABELS) as EvidenceRecord['status'][]).map((s) => (
                  <option key={s} value={s}>
                    {APPROVAL_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ev-evidence-type">Evidence type</label>
              <select id="ev-evidence-type" className="input" value={evidenceType} onChange={(e) => setEvidenceType(e.target.value)}>
                {EVIDENCE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ev-confidence">Confidence</label>
              <select id="ev-confidence" className="input" value={confidence} onChange={(e) => setConfidence(e.target.value as Confidence)}>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
                <option value="unknown">Unknown</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="ev-checked">Date checked</label>
              <input id="ev-checked" type="date" className="input" value={checkedAt} onChange={(e) => setCheckedAt(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="ev-expires">
                Recheck after <span className="hint">(optional)</span>
              </label>
              <input id="ev-expires" type="date" className="input" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="ev-source">Evidence source URL <span className="hint">(optional, https only)</span></label>
            <input id="ev-source" className="input" type="url" placeholder="https://…" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="ev-note">What did you observe?</label>
            <textarea id="ev-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Describe the evidence concretely, e.g. what you saw and when." required />
          </div>
          {formError ? (
            <div className="field-error" role="alert" style={{ marginBottom: 12 }}>
              {formError}
            </div>
          ) : null}
          <button type="submit" className="btn btn-primary">
            Save evidence
          </button>
          <span className="small" style={{ marginLeft: 10 }}>
            Manually recorded evidence can become outdated.
          </span>
        </form>

        <h3 style={{ marginTop: 28 }}>Notes and tags</h3>
        <div className="field">
          <label htmlFor="group-notes">Your notes</label>
          <textarea id="group-notes" className="input" value={notesDraft} onChange={(e) => setNotesDraft(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="group-tags">Tags <span className="hint">(comma separated)</span></label>
          <input id="group-tags" className="input" value={tagsDraft} onChange={(e) => setTagsDraft(e.target.value)} placeholder="e.g. local, gardening" />
        </div>
        <div className="row">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              onPatch({ notes: notesDraft, tags: tagsDraft.split(',').map((t) => t.trim()).filter(Boolean) });
              onToast({ kind: 'success', text: 'Notes and tags saved.' });
            }}
          >
            Save notes & tags
          </button>
        </div>

        {collections.length > 0 ? (
          <div className="row" style={{ marginTop: 16, alignItems: 'flex-end' }}>
            <div className="field" style={{ marginBottom: 0, flex: 1, minWidth: 180 }}>
              <label htmlFor="add-collection">Add to collection</label>
              <select id="add-collection" className="input" value={collectionId} onChange={(e) => setCollectionId(e.target.value)}>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                if (!collectionId) return;
                onAddToCollection(collectionId);
                onToast({ kind: 'success', text: 'Added to collection.' });
              }}
            >
              Add
            </button>
          </div>
        ) : null}

        <details style={{ marginTop: 24 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 650, minHeight: 44, display: 'flex', alignItems: 'center' }}>
            Edit metadata manually
          </summary>
          <div style={{ marginTop: 12 }}>
            <div className="field">
              <label htmlFor="meta-name">Group name</label>
              <input id="meta-name" className="input" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} />
            </div>
            <div className="grid grid-2">
              <div className="field">
                <label htmlFor="meta-category">Category</label>
                <input id="meta-category" className="input" value={categoryDraft} onChange={(e) => setCategoryDraft(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="meta-language">Language</label>
                <input id="meta-language" className="input" value={languageDraft} onChange={(e) => setLanguageDraft(e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="meta-country">Country / region</label>
              <input id="meta-country" className="input" value={countryDraft} onChange={(e) => setCountryDraft(e.target.value)} />
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                onPatch({
                  name: nameDraft.trim() ? nameDraft.trim() : null,
                  category: categoryDraft.trim() ? categoryDraft.trim() : null,
                  language: languageDraft.trim() ? languageDraft.trim() : null,
                  countryOrRegion: countryDraft.trim() ? countryDraft.trim() : null,
                });
                onToast({ kind: 'success', text: 'Metadata updated.' });
              }}
            >
              Save metadata
            </button>
            <p className="small" style={{ marginTop: 8 }}>
              Member count and visibility are not editable here — they come from observations. Use “Mark checked now” plus evidence notes to date your checks.
            </p>
          </div>
        </details>

        <h3 style={{ marginTop: 28 }}>History</h3>
        {observations.length === 0 ? (
          <p className="small">No observations recorded.</p>
        ) : (
          <div className="timeline">
            {[...observations]
              .sort((a, b) => b.observedAt.localeCompare(a.observedAt))
              .slice(0, 30)
              .map((o) => (
                <div key={o.id} className="timeline-item">
                  <div>
                    <strong>{o.fieldName}</strong>
                    {o.fieldValue !== null ? <span>: {String(o.fieldValue)}</span> : null}
                  </div>
                  <div className="when">
                    {formatDateTime(o.observedAt)} · <span className="mono">{o.sourceKey}</span> · {o.observationType}
                    {o.note ? ` · ${o.note}` : ''}
                  </div>
                </div>
              ))}
          </div>
        )}
      </aside>
    </>
  );
}
