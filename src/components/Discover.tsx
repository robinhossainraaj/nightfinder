import { useEffect, useMemo, useRef, useState } from 'react';
import type { JobFilters, SavedSearch } from '../lib/types';
import { defaultJobFilters } from '../lib/types';
import { LIMITS } from '../lib/config';
import { buildPlannedQueries, normalizeTerms, validateMemberRange } from '../lib/query';
import { parseImportCsv } from '../lib/csv';
import { normalizeGroupUrl } from '../lib/url';
import { googleSearchProvider, serperSearchProvider } from '../lib/providers';
import {
  Alert,
  IconDownload,
  IconInfo,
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
  googleConfigured: boolean;
  serperConfigured: boolean;
  onStartKeyword: (terms: string, filters: JobFilters, sourceKeys: string[]) => string | undefined;
  onGoSettings: () => void;
  onToast: (toast: ToastMsg) => void;
}

type Mode = 'keyword' | 'import' | 'demo';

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
          <span className="hint">Unknown visibility is excluded</span>
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={value.includeUnknownVisibility}
            onChange={(e) => onChange({ includeUnknownVisibility: e.target.checked })}
          />
          Include unknown visibility
          <span className="hint">Off by default</span>
        </label>
      </fieldset>

      <fieldset>
        <legend>Member count</legend>
        <div className="grid grid-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-min`}>Minimum members</label>
            <input
              id={`${idPrefix}-min`}
              className="input"
              type="number"
              min={0}
              inputMode="numeric"
              placeholder="No minimum"
              value={value.minMembers ?? ''}
              onChange={(e) => onChange({ minMembers: num(e.target.value) })}
            />
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-max`}>Maximum members</label>
            <input
              id={`${idPrefix}-max`}
              className="input"
              type="number"
              min={0}
              inputMode="numeric"
              placeholder="No maximum"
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
          Include records with unknown member counts
          <span className="hint">Unknown is never treated as 0</span>
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={value.exactOnlyCounts}
            onChange={(e) => onChange({ exactOnlyCounts: e.target.checked })}
          />
          Exact counts only
          <span className="hint">Excludes approximate counts</span>
        </label>
      </fieldset>

      <fieldset>
        <legend>Approval evidence & activity</legend>
        <div className="grid grid-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-approval`}>Approval evidence</label>
            <select
              id={`${idPrefix}-approval`}
              className="input"
              value={value.approvalStatus}
              onChange={(e) => onChange({ approvalStatus: e.target.value as JobFilters['approvalStatus'] })}
            >
              <option value="any">Any</option>
              <option value="verified_auto_approval">Verified auto-approval</option>
              <option value="likely_auto_approval">Likely auto-approval</option>
              <option value="unknown">Unknown</option>
              <option value="not_auto_approval">Not auto-approved</option>
            </select>
            <span className="hint">Matches post or membership approval evidence. Most records will be Unknown until evidence is recorded.</span>
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-activity`}>Activity evidence</label>
            <select
              id={`${idPrefix}-activity`}
              className="input"
              value={value.activity}
              onChange={(e) => onChange({ activity: e.target.value as JobFilters['activity'] })}
            >
              <option value="any">Any</option>
              <option value="recent">Checked/seen in last 30 days</option>
              <option value="stale">Stale or never checked</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-country`}>Country / region <span className="hint">(optional text)</span></label>
            <input
              id={`${idPrefix}-country`}
              className="input"
              value={value.country}
              onChange={(e) => onChange({ country: e.target.value })}
              placeholder="Only used when a source supplies it"
            />
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-language`}>Language <span className="hint">(optional text)</span></label>
            <input
              id={`${idPrefix}-language`}
              className="input"
              value={value.language}
              onChange={(e) => onChange({ language: e.target.value })}
              placeholder="e.g. en"
            />
          </div>
        </div>
      </fieldset>
    </>
  );
}

export default function Discover(props: Props) {
  const [mode, setMode] = useState<Mode>('import');
  const [filters, setFilters] = useState<JobFilters>(defaultJobFilters());
  const [termsText, setTermsText] = useState('');
  const [importText, setImportText] = useState('');
  const [csvText, setCsvText] = useState('');
  const [csvName, setCsvName] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [saveName, setSaveName] = useState('');
  const [keywordSources, setKeywordSources] = useState<string[]>(['serper', 'google']);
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

  const planned = useMemo(() => {
    const { terms } = normalizeTerms(termsText);
    return buildPlannedQueries(terms);
  }, [termsText]);

  const csvPreview = useMemo(() => {
    if (!csvText.trim()) return null;
    const parsed = parseImportCsv(csvText);
    let duplicates = 0;
    for (const r of parsed.rows) {
      if (props.existingCanonicals.has(r.canonicalUrl)) duplicates++;
    }
    return { ...parsed, duplicates, newRows: parsed.rows.length - duplicates };
  }, [csvText, props.existingCanonicals]);

  const effectiveSources = keywordSources.filter((k) =>
    k === 'google' ? props.googleConfigured : props.serperConfigured,
  );
  const toggleSource = (key: string, checked: boolean) =>
    setKeywordSources((s) => (checked ? [...new Set([...s, key])] : s.filter((x) => x !== key)));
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

  const startKeyword = () => {
    setLocalError(null);
    if (rangeError) {
      setLocalError(rangeError);
      return;
    }
    if (effectiveSources.length === 0) {
      setLocalError('No search source is configured. Add your Google or Serper API key in Settings first.');
      return;
    }
    const error = props.onStartKeyword(termsText, filters, effectiveSources);
    if (error) setLocalError(error);
  };

  const saveCurrentSearch = () => {
    const { terms } = normalizeTerms(termsText);
    if (terms.length === 0) {
      setLocalError('Enter at least one keyword before saving a search.');
      return;
    }
    const error = props.onSaveSearch({ name: saveName, mode: mode === 'demo' ? 'demo' : 'keyword', queryTerms: terms, filters });
    if (error) setLocalError(error);
    else {
      setSaveName('');
      props.onToast({ kind: 'success', text: 'Search preset saved. Find it under Collections.' });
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

  return (
    <div>
      <h2 className="page-title">Discover groups</h2>
      <p className="page-sub">
        Import group URLs you already have, search live with your own Google or Serper API key (added in Settings),
        or run a clearly labeled demo discovery.
      </p>

      <div style={{ marginTop: 18 }}>
        <Alert tone="info" title="What filters can and cannot do">
          Filters only use metadata that actually exists on a record. Imported records start with Unknown member
          counts, visibility, and approval until that data is supplied by a CSV column, a provider, or your own
          recorded evidence. Unknown never becomes zero.
        </Alert>
      </div>

      <div className="tabs" role="tablist" aria-label="Discovery mode" style={{ marginTop: 20 }}>
        {tabButton('import', 'Import URLs')}
        {tabButton('keyword', 'Keyword search')}
        {tabButton('demo', 'Demo discovery')}
      </div>

      {localError ? (
        <div style={{ marginTop: 16 }}>
          <Alert tone="danger" title="Could not start">
            {localError}
          </Alert>
        </div>
      ) : null}

      {mode === 'import' ? (
        <div style={{ marginTop: 20 }}>
          <div className="grid grid-2">
            <div className="card">
              <h3>Paste group URLs</h3>
              <div className="field">
                <label htmlFor="import-urls">Facebook group URLs <span className="hint">(one per line, commas also work)</span></label>
                <textarea
                  id="import-urls"
                  className="input"
                  rows={9}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder={'https://www.facebook.com/groups/example-group/\nhttps://facebook.com/groups/123456789/'}
                />
              </div>
              <p className="small">
                {importText.trim()
                  ? `${importAcceptedCount} unique valid group URL(s) detected. Invalid lines are rejected with a reason; duplicates update existing records instead of creating copies.`
                  : 'Only https://www.facebook.com/groups/… URLs are accepted. Tracking parameters are stripped; the original URL is kept.'}
              </p>
              <div className="row" style={{ marginTop: 12 }}>
                <button type="button" className="btn btn-primary" onClick={startImport} disabled={!importText.trim()}>
                  <IconUpload /> Start import job
                </button>
              </div>
              <p className="small" style={{ marginTop: 8 }}>
                Import performs no Facebook access. New records get Unknown metadata until you add data via CSV,
                manual entry, or evidence.
              </p>
            </div>

            <div className="card">
              <h3>Import a CSV file</h3>
              <p className="small">
                Required column: <span className="mono">url</span> (or <span className="mono">group_url</span> /{' '}
                <span className="mono">canonical_url</span>). Optional columns: name, description, visibility,
                member_count, member_count_type, category, language, country_or_region. Max{' '}
                {LIMITS.MAX_IMPORT_ROWS} rows / 1 MB.
              </p>
              <div className="field">
                <label htmlFor="csv-file">CSV file</label>
                <input
                  id="csv-file"
                  ref={fileRef}
                  type="file"
                  accept=".csv,.txt,text/csv,text/plain"
                  className="input"
                  onChange={(e) => onFile(e.target.files?.[0])}
                />
              </div>
              {csvName ? <p className="small">Selected: {csvName}</p> : null}
              <div className="field">
                <label htmlFor="csv-text">…or paste CSV text</label>
                <textarea id="csv-text" className="input" rows={5} value={csvText} onChange={(e) => setCsvText(e.target.value)} placeholder={'url,name,member_count\nhttps://www.facebook.com/groups/example/,Example Group,12000'} />
              </div>
              {csvPreview ? (
                <Alert tone={csvPreview.rows.length > 0 ? 'success' : 'warning'} title="Import preview">
                  {csvPreview.rows.length} valid row(s): {csvPreview.newRows} new, {csvPreview.duplicates} duplicate(s) of
                  existing records. {csvPreview.errors.length} row error(s)
                  {csvPreview.truncated ? ' — file truncated at the row limit' : ''}.
                  {csvPreview.errors.length > 0 ? (
                    <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                      {csvPreview.errors.slice(0, 8).map((e, i) => (
                        <li key={i}>{e.message}</li>
                      ))}
                    </ul>
                  ) : null}
                </Alert>
              ) : null}
              <div className="row" style={{ marginTop: 12 }}>
                <button type="button" className="btn btn-primary" onClick={startCsv} disabled={!csvPreview || csvPreview.rows.length === 0}>
                  <IconDownload /> Import CSV ({csvPreview ? csvPreview.rows.length : 0})
                </button>
              </div>
            </div>
          </div>

          <details style={{ marginTop: 16 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 650, minHeight: 44, display: 'flex', alignItems: 'center' }}>
              Filters saved with the job (applied in the Database view)
            </summary>
            <p className="small" style={{ marginTop: 8 }}>
              Import itself cannot know member counts or visibility, so these preferences are stored on the job and
              applied when you view results. They never fabricate metadata at import time.
            </p>
            <div style={{ marginTop: 12 }}>
              <FilterFields idPrefix="import" value={filters} onChange={patchFilters} rangeError={rangeError} />
            </div>
          </details>

          <div className="card" style={{ marginTop: 16 }}>
            <h3 style={{ marginTop: 0 }}>Single manual entry</h3>
            <p className="small">
              Add one group with metadata you observed yourself (name, visibility, member count, category). Use the
              form in the Database view — “Add group manually”.
            </p>
          </div>
        </div>
      ) : null}

      {mode === 'keyword' ? (
        <div style={{ marginTop: 20 }}>
          <div className="grid grid-2">
            <div>
              <div className="field">
                <label htmlFor="kw-terms">Keywords <span className="hint">(one phrase per line or comma separated, max {LIMITS.MAX_TERMS_PER_JOB})</span></label>
                <textarea id="kw-terms" className="input" rows={6} value={termsText} onChange={(e) => setTermsText(e.target.value)} placeholder={'gardening tools\nseed swap'} />
              </div>
              <FilterFields idPrefix="kw" value={filters} onChange={patchFilters} rangeError={rangeError} />
            </div>
            <div>
              <div className="card">
                <h3 style={{ marginTop: 0 }}>Search sources (your own key)</h3>
                {[
                  { provider: googleSearchProvider, ok: props.googleConfigured, hint: 'API key + Engine ID in Settings' },
                  { provider: serperSearchProvider, ok: props.serperConfigured, hint: 'API key in Settings · 2,500 free queries' },
                ].map(({ provider, ok, hint }) => (
                  <label key={provider.key} className="check-row" style={{ opacity: ok ? 1 : 0.75 }}>
                    <input
                      type="checkbox"
                      checked={keywordSources.includes(provider.key)}
                      disabled={!ok}
                      onChange={(e) => toggleSource(provider.key, e.target.checked)}
                    />
                    <span>
                      {provider.displayName}{' '}
                      {ok ? (
                        <span className="badge badge-success">Configured</span>
                      ) : (
                        <span className="badge badge-warning">Not configured</span>
                      )}
                    </span>
                    <span className="hint">{hint}</span>
                  </label>
                ))}
                <p className="small" style={{ marginTop: 10 }}>
                  {googleSearchProvider.description}
                </p>
                <p className="small">{serperSearchProvider.description}</p>
                {!props.googleConfigured && !props.serperConfigured ? (
                  <div style={{ marginTop: 12 }}>
                    <Alert tone="warning" title="Add a free search key to enable live search">
                      Serper gives new accounts 2,500 free Google queries with no credit card. Paste your key in
                      Settings (stored only in this browser) and come back here — search enables instantly.
                    </Alert>
                    <div className="row" style={{ marginTop: 10 }}>
                      <button type="button" className="btn btn-primary btn-sm" onClick={props.onGoSettings}>
                        Add API key in Settings
                      </button>
                    </div>
                  </div>
                ) : null}
                <p className="small muted" style={{ marginTop: 10 }}>
                  Search results are discovery evidence from the provider at query time. They do not prove current
                  visibility, exact member counts, or approval — those stay Unknown until observed.
                </p>
              </div>

              <div className="card" style={{ marginTop: 16 }}>
                <h3 style={{ marginTop: 0 }}>
                  Planned queries ({planned.length}) · {effectiveSources.length} source(s) = {planned.length * effectiveSources.length} task(s)
                </h3>
                {planned.length > 0 ? (
                  <pre className="plan">{planned.join('\n')}</pre>
                ) : (
                  <p className="small">Enter keywords to preview the exact queries that would be submitted to each selected source. Nothing is expanded silently.</p>
                )}
                <div className="row" style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={planned.length === 0 || effectiveSources.length === 0 || !!rangeError}
                    aria-describedby="kw-disabled-reason"
                    onClick={startKeyword}
                  >
                    <IconSearch /> Start discovery
                  </button>
                  <span id="kw-disabled-reason" className="small">
                    {planned.length === 0
                      ? 'Enter at least one keyword above.'
                      : effectiveSources.length === 0
                        ? 'No source configured — add a Google or Serper key in Settings.'
                        : rangeError
                          ? rangeError
                          : `${planned.length} quer${planned.length === 1 ? 'y' : 'ies'} × ${effectiveSources.length} source(s). Each task spends provider quota.`}
                  </span>
                </div>
                <div className="row" style={{ marginTop: 14, alignItems: 'flex-end' }}>
                  <div className="field" style={{ marginBottom: 0, flex: 1, minWidth: 180 }}>
                    <label htmlFor="kw-save-name">Save this search as</label>
                    <input id="kw-save-name" className="input" value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="Preset name" />
                  </div>
                  <button type="button" className="btn" onClick={saveCurrentSearch}>
                    <IconPlus /> Save search
                  </button>
                </div>
                {props.savedSearches.length > 0 ? (
                  <p className="small" style={{ marginTop: 8 }}>
                    {props.savedSearches.length} saved search(es) under Collections.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {mode === 'demo' ? (
        <div style={{ marginTop: 20 }}>
          {!props.demoMode ? (
            <Alert tone="demo" title="Demo mode is off">
              Demo discovery uses synthetic fixture records — never live Facebook data. Enable demo mode explicitly to
              try the workflow. Demo records are badged DEMO in the table, the detail view, and exports, and are
              hidden from results unless you turn on “Show demo records”.
            </Alert>
          ) : (
            <>
              <Alert tone="demo" title="Demo mode is ON — synthetic data">
                Records created here are fake fixtures for trying the interface. They are labeled Demo everywhere and
                can be removed with “Clear demo data” without touching real records.
              </Alert>
              <div className="grid grid-2" style={{ marginTop: 16 }}>
                <div>
                  <div className="field">
                    <label htmlFor="demo-terms">Keywords <span className="hint">(leave empty to match all fixtures; one per line)</span></label>
                    <textarea id="demo-terms" className="input" rows={5} value={termsText} onChange={(e) => setTermsText(e.target.value)} placeholder={'baking\ngardening'} />
                  </div>
                  <FilterFields idPrefix="demo" value={filters} onChange={patchFilters} rangeError={rangeError} />
                </div>
                <div>
                  <div className="card">
                    <h3 style={{ marginTop: 0 }}>Demo discovery job</h3>
                    <p className="small">
                      Planned queries ({planned.length || 1}):
                    </p>
                    <pre className="plan">{planned.length > 0 ? planned.join('\n') : '(all fixtures)'}</pre>
                    <div className="row">
                      <button type="button" className="btn btn-primary" onClick={startDemo} disabled={!!rangeError}>
                        <IconSearch /> Run demo discovery
                      </button>
                    </div>
                    <div className="row" style={{ marginTop: 14, alignItems: 'flex-end' }}>
                      <div className="field" style={{ marginBottom: 0, flex: 1, minWidth: 180 }}>
                        <label htmlFor="demo-save-name">Save this search as</label>
                        <input id="demo-save-name" className="input" value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="Preset name" />
                      </div>
                      <button type="button" className="btn" onClick={saveCurrentSearch}>
                        <IconPlus /> Save search
                      </button>
                    </div>
                  </div>
                  <div className="card" style={{ marginTop: 16 }}>
                    <h3 style={{ marginTop: 0 }}>Demo dataset</h3>
                    <p className="small">
                      {props.demoGroupCount} demo record(s) currently stored. Loading seeds the full synthetic fixture
                      set (includes Unknown counts and one private fixture so filters are visible).
                    </p>
                    <div className="row">
                      <button type="button" className="btn" onClick={props.onSeedDemo}>
                        Load full demo dataset
                      </button>
                      <button type="button" className="btn btn-danger" onClick={props.onClearDemo} disabled={props.demoGroupCount === 0}>
                        Clear demo data
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
          <div className="row" style={{ marginTop: 16 }}>
            <button type="button" className="btn" onClick={() => props.onToggleDemo(!props.demoMode)} aria-pressed={props.demoMode}>
              Demo mode: {props.demoMode ? 'ON' : 'OFF'}
            </button>
            <span className="hint small" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <IconInfo size={15} /> Turning demo mode off hides the demo provider again; existing demo records stay badged and stored until cleared.
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
