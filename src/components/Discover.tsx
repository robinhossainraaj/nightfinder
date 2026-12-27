import { useEffect, useMemo, useRef, useState } from 'react';
import type { JobFilters, SavedSearch } from '../lib/types';
import { defaultJobFilters } from '../lib/types';
import { LIMITS } from '../lib/config';
import {
  googleSearchQuery,
  googleSearchUrl,
  normalizeTerms,
  validateMemberRange,
  type SearchScope,
} from '../lib/query';
import { parseImportCsv } from '../lib/csv';
import { normalizeGroupUrl } from '../lib/url';
import {
  Alert,
  ChipSelect,
  IconDownload,
  IconExternal,
  IconPlus,
  IconSearch,
  IconUpload,
} from './ui';
import type { ToastMsg } from './GroupDrawer';

export interface DiscoverPreset {
  mode: 'keyword' | 'demo';
  terms: string[];
  filters: JobFilters;
  nonce: number;
}

interface Props {
  demoMode: boolean;
  demoGroupCount: number;
  existingCanonicals: Set<string>;
  savedSearches: SavedSearch[];
  preset: DiscoverPreset | null;
  onToggleDemo: (enabled: boolean) => void;
  onStartImport: (text: string, filters: JobFilters) => string | undefined;
  onStartCsv: (csvText: string, filters: JobFilters) => string | undefined;
  onStartDemo: (terms: string, filters: JobFilters) => string | undefined;
  onSeedDemo: () => void;
  onClearDemo: () => void;
  onSaveSearch: (input: { name: string; mode: 'keyword' | 'demo'; queryTerms: string[]; filters: JobFilters }) => string | undefined;
  onToast: (toast: ToastMsg) => void;
}

type Mode = 'keyword' | 'import' | 'demo';

const APPROVAL_FILTER_OPTIONS: { value: JobFilters['approvalStatus']; label: string }[] = [
  { value: 'any', label: 'Any' },
  { value: 'verified_auto_approval', label: 'Verified' },
  { value: 'likely_auto_approval', label: 'Likely' },
  { value: 'unknown', label: 'Unknown' },
  { value: 'not_auto_approval', label: 'Not auto' },
];

const ACTIVITY_FILTER_OPTIONS: { value: JobFilters['activity']; label: string }[] = [
  { value: 'any', label: 'Any' },
  { value: 'recent', label: 'Last 30 days' },
  { value: 'stale', label: 'Stale' },
];

export function FilterFields({
  idPrefix,
  value,
  onChange,
  rangeError,
}: {
  idPrefix: string;
  value: JobFilters;
  onChange: (patch: Partial<JobFilters>) => void;
  rangeError?: string | null;
}) {
  const num = (v: string): number | null => {
    if (v.trim() === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.trunc(n) : null;
  };
  return (
    <>
      <fieldset>
        <legend>Visibility</legend>
        <label className="check-row">
          <input
            type="checkbox"
            checked={value.publicOnly}
            onChange={(e) => onChange({ publicOnly: e.target.checked })}
          />
          Public groups only
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={value.includeUnknownVisibility}
            onChange={(e) => onChange({ includeUnknownVisibility: e.target.checked })}
          />
          Include unknown visibility
        </label>
      </fieldset>

      <fieldset>
        <legend>Members</legend>
        <div className="grid grid-2" style={{ marginBottom: 4 }}>
          <div className="field">
            <label htmlFor={`${idPrefix}-min`}>Minimum</label>
            <input
              id={`${idPrefix}-min`}
              className="input"
              type="number"
              min={0}
              inputMode="numeric"
              placeholder="Any"
              value={value.minMembers ?? ''}
              onChange={(e) => onChange({ minMembers: num(e.target.value) })}
            />
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-max`}>Maximum</label>
            <input
              id={`${idPrefix}-max`}
              className="input"
              type="number"
              min={0}
              inputMode="numeric"
              placeholder="Any"
              value={value.maxMembers ?? ''}
              onChange={(e) => onChange({ maxMembers: num(e.target.value) })}
            />
          </div>
        </div>
        {rangeError ? (
          <div className="field-error" role="alert">
            {rangeError}
          </div>
        ) : null}
        <label className="check-row">
          <input
            type="checkbox"
            checked={value.includeUnknownCounts}
            onChange={(e) => onChange({ includeUnknownCounts: e.target.checked })}
          />
          Include unknown member counts
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={value.exactOnlyCounts}
            onChange={(e) => onChange({ exactOnlyCounts: e.target.checked })}
          />
          Exact counts only
        </label>
      </fieldset>

      <fieldset>
        <legend>Evidence</legend>
        <div className="grid grid-2" style={{ marginBottom: 12 }}>
          <ChipSelect
            label="Approval evidence"
            value={value.approvalStatus}
            options={APPROVAL_FILTER_OPTIONS}
            onChange={(v) => onChange({ approvalStatus: v })}
          />
          <ChipSelect
            label="Activity"
            value={value.activity}
            options={ACTIVITY_FILTER_OPTIONS}
            onChange={(v) => onChange({ activity: v })}
          />
        </div>
        <div className="grid grid-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-country`}>Country / region</label>
            <input
              id={`${idPrefix}-country`}
              className="input"
              value={value.country}
              onChange={(e) => onChange({ country: e.target.value })}
              placeholder="Any"
            />
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-language`}>Language</label>
            <input
              id={`${idPrefix}-language`}
              className="input"
              value={value.language}
              onChange={(e) => onChange({ language: e.target.value })}
              placeholder="Any"
            />
          </div>
        </div>
      </fieldset>
    </>
  );
}

export default function Discover(props: Props) {
  const [mode, setMode] = useState<Mode>('keyword');
  const [filters, setFilters] = useState<JobFilters>(defaultJobFilters());
  const [termsText, setTermsText] = useState('');
  const [scope, setScope] = useState<SearchScope>('facebook');
  const [importText, setImportText] = useState('');
  const [csvText, setCsvText] = useState('');
  const [csvName, setCsvName] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [saveName, setSaveName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!props.preset) return;
    setMode(props.preset.mode);
    setTermsText(props.preset.terms.join('\n'));
    setFilters({ ...props.preset.filters });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.preset?.nonce]);

  const patchFilters = (patch: Partial<JobFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const rangeError = validateMemberRange(filters.minMembers, filters.maxMembers);

  const { terms, truncated } = useMemo(() => normalizeTerms(termsText), [termsText]);
  const planned = useMemo(() => terms.map((t) => googleSearchQuery(t, scope)), [terms, scope]);

  const csvPreview = useMemo(() => {
    if (!csvText.trim()) return null;
    const parsed = parseImportCsv(csvText);
    let duplicates = 0;
    for (const r of parsed.rows) {
      if (props.existingCanonicals.has(r.canonicalUrl)) duplicates++;
    }
    return { ...parsed, duplicates, newRows: parsed.rows.length - duplicates };
  }, [csvText, props.existingCanonicals]);

  const importAcceptedCount = useMemo(() => {
    if (!importText.trim()) return 0;
    const seen = new Set<string>();
    for (const token of importText.split(/[\s,;]+/).filter(Boolean)) {
      const n = normalizeGroupUrl(token);
      if (n.ok) seen.add(n.canonicalUrl);
    }
    return seen.size;
  }, [importText]);

  const startImport = () => {
    setLocalError(null);
    const error = props.onStartImport(importText, filters);
    if (error) setLocalError(error);
    else setImportText('');
  };

  const startCsv = () => {
    setLocalError(null);
    const error = props.onStartCsv(csvText, filters);
    if (error) setLocalError(error);
    else {
      setCsvText('');
      setCsvName('');
    }
  };

  const startDemo = () => {
    setLocalError(null);
    if (rangeError) {
      setLocalError(rangeError);
      return;
    }
    const error = props.onStartDemo(termsText, filters);
    if (error) setLocalError(error);
  };

  const saveCurrentSearch = () => {
    if (terms.length === 0) {
      setLocalError('Enter at least one keyword first.');
      return;
    }
    const error = props.onSaveSearch({ name: saveName, mode: mode === 'demo' ? 'demo' : 'keyword', queryTerms: terms, filters });
    if (error) setLocalError(error);
    else {
      setSaveName('');
      props.onToast({ kind: 'success', text: 'Search saved.' });
    }
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > LIMITS.MAX_IMPORT_CHARS) {
      setLocalError('File is larger than the 1 MB import limit.');
      return;
    }
    void file.text().then((text) => {
      setCsvText(text);
      setCsvName(file.name);
      setLocalError(null);
    });
  };

  const tabButton = (value: Mode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === value}
      className="tab"
      onClick={() => {
        setMode(value);
        setLocalError(null);
      }}
    >
      {label}
    </button>
  );

  const saveRow = (idPrefix: string) => (
    <div className="row" style={{ marginTop: 14, alignItems: 'flex-end' }}>
      <div className="field" style={{ marginBottom: 0, flex: 1, minWidth: 160 }}>
        <label htmlFor={`${idPrefix}-save-name`}>Save search as</label>
        <input
          id={`${idPrefix}-save-name`}
          className="input"
          value={saveName}
          onChange={(e) => setSaveName(e.target.value)}
          placeholder="Name"
        />
      </div>
      <button type="button" className="btn" onClick={saveCurrentSearch}>
        <IconPlus /> Save
      </button>
    </div>
  );

  return (
    <div>
      <div className="tabs" role="tablist" aria-label="Discover mode">
        {tabButton('keyword', 'Search')}
        {tabButton('import', 'Import')}
        {tabButton('demo', 'Demo')}
      </div>

      {localError ? (
        <div style={{ marginTop: 16 }}>
          <Alert tone="danger" title="Could not start">
            {localError}
          </Alert>
        </div>
      ) : null}

      {mode === 'keyword' ? (
        <div style={{ marginTop: 16, maxWidth: 760 }}>
          <div className="card">
            <div className="field">
              <label htmlFor="kw-terms">Keywords</label>
              <textarea
                id="kw-terms"
                className="input"
                rows={4}
                value={termsText}
                onChange={(e) => setTermsText(e.target.value)}
                placeholder={'gardening tools\nseed swap'}
              />
            </div>
            <ChipSelect
              label="Search in"
              value={scope}
              options={[
                { value: 'facebook', label: 'Facebook groups' },
                { value: 'web', label: 'Whole web' },
              ]}
              onChange={setScope}
            />

            {planned.length === 0 ? (
              <p className="small" style={{ marginTop: 12 }}>
                Type a keyword and open it in Google. One keyword per line.
              </p>
            ) : (
              <>
                <p className="small" style={{ marginTop: 12, marginBottom: 0 }}>
                  {planned.length} search{planned.length === 1 ? '' : 'es'} · opens google.com in a new tab
                  {truncated > 0 ? ` · ${truncated} extra keyword(s) ignored (max ${LIMITS.MAX_TERMS_PER_JOB})` : ''}
                </p>
                <div className="search-list">
                  {planned.map((q) => (
                    <a
                      key={q}
                      className={`search-item${planned.length === 1 ? ' search-item-primary' : ''}`}
                      href={googleSearchUrl(q)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="mono">{q}</span>
                      <span className="search-item-go">
                        Google <IconExternal />
                      </span>
                    </a>
                  ))}
                </div>
              </>
            )}

            {saveRow('kw')}
          </div>

          <p className="small" style={{ marginTop: 12 }}>
            Found group links? Paste them in <strong>Import</strong> to save them.
          </p>

          <details className="fold">
            <summary>Filters (optional, saved with the search)</summary>
            <div className="fold-body">
              <FilterFields idPrefix="kw" value={filters} onChange={patchFilters} rangeError={rangeError} />
            </div>
          </details>
        </div>
      ) : null}

      {mode === 'import' ? (
        <div style={{ marginTop: 16 }}>
          <div className="grid grid-2">
            <div className="card">
              <h3>Paste group URLs</h3>
              <div className="field">
                <label htmlFor="import-urls">Facebook group URLs</label>
                <textarea
                  id="import-urls"
                  className="input"
                  rows={8}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder={'https://www.facebook.com/groups/example-group/\nhttps://facebook.com/groups/123456789/'}
                />
              </div>
              <p className="small" style={{ marginTop: -6, marginBottom: 10 }}>
                {importText.trim()
                  ? `${importAcceptedCount} valid group URL(s) found.`
                  : 'One URL per line. Only facebook.com/groups links.'}
              </p>
              <button type="button" className="btn btn-primary" onClick={startImport} disabled={!importText.trim()}>
                <IconUpload /> Import URLs
              </button>
            </div>

            <div className="card">
              <h3>CSV file</h3>
              <div className="field">
                <label htmlFor="csv-file">Upload CSV</label>
                <input
                  id="csv-file"
                  ref={fileRef}
                  type="file"
                  accept=".csv,.txt,text/csv,text/plain"
                  className="input"
                  onChange={(e) => onFile(e.target.files?.[0])}
                />
              </div>
              <div className="field">
                <label htmlFor="csv-text">Or paste CSV</label>
                <textarea
                  id="csv-text"
                  className="input"
                  rows={4}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={'url,name,member_count\nhttps://www.facebook.com/groups/example/,Example Group,12000'}
                />
              </div>
              <p className="small" style={{ marginTop: -6, marginBottom: 10 }}>
                {csvName ? `${csvName} · ` : ''}
                {csvPreview
                  ? `${csvPreview.rows.length} valid · ${csvPreview.newRows} new · ${csvPreview.duplicates} duplicate(s)` +
                    (csvPreview.errors.length ? ` · ${csvPreview.errors.length} error(s)` : '')
                  : 'Required column: url. Optional: name, member_count, visibility, category, language, country_or_region.'}
              </p>
              {csvPreview && csvPreview.errors.length > 0 ? (
                <ul className="small" style={{ margin: '0 0 10px', paddingLeft: 18 }}>
                  {csvPreview.errors.slice(0, 5).map((e, i) => (
                    <li key={i}>{e.message}</li>
                  ))}
                </ul>
              ) : null}
              <button
                type="button"
                className="btn btn-primary"
                onClick={startCsv}
                disabled={!csvPreview || csvPreview.rows.length === 0}
              >
                <IconDownload /> Import CSV{csvPreview ? ` (${csvPreview.rows.length})` : ''}
              </button>
            </div>
          </div>

          <details className="fold">
            <summary>Filters (optional, saved with the import)</summary>
            <div className="fold-body">
              <FilterFields idPrefix="import" value={filters} onChange={patchFilters} rangeError={rangeError} />
            </div>
          </details>
        </div>
      ) : null}

      {mode === 'demo' ? (
        <div style={{ marginTop: 16 }}>
          {!props.demoMode ? (
            <div className="card" style={{ maxWidth: 620 }}>
              <p className="small" style={{ marginTop: 0 }}>
                Demo uses synthetic records, badged DEMO everywhere.
              </p>
              <button type="button" className="btn btn-primary" onClick={() => props.onToggleDemo(true)}>
                Turn demo mode on
              </button>
            </div>
          ) : (
            <div className="grid grid-2">
              <div className="card">
                <div className="field">
                  <label htmlFor="demo-terms">Keywords</label>
                  <textarea
                    id="demo-terms"
                    className="input"
                    rows={4}
                    value={termsText}
                    onChange={(e) => setTermsText(e.target.value)}
                    placeholder="Leave empty for all demo records"
                  />
                </div>
                <div className="row">
                  <button type="button" className="btn btn-primary" onClick={startDemo} disabled={!!rangeError}>
                    <IconSearch /> Run demo discovery
                  </button>
                  <button type="button" className="btn" onClick={() => props.onToggleDemo(false)} aria-pressed>
                    Demo mode: ON
                  </button>
                </div>
                {saveRow('demo')}
              </div>
              <div className="card">
                <h3>Demo data</h3>
                <p className="small" style={{ marginTop: 0 }}>
                  {props.demoGroupCount} demo record(s) stored.
                </p>
                <div className="row">
                  <button type="button" className="btn" onClick={props.onSeedDemo}>
                    Load demo data
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={props.onClearDemo}
                    disabled={props.demoGroupCount === 0}
                  >
                    Clear demo data
                  </button>
                </div>
              </div>
            </div>
          )}
          {props.demoMode ? (
            <details className="fold">
              <summary>Filters (optional)</summary>
              <div className="fold-body">
                <FilterFields idPrefix="demo" value={filters} onChange={patchFilters} rangeError={rangeError} />
              </div>
            </details>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
