import { useState } from 'react';
import type { ThemeName } from '../App';
import { APP_VERSION, PRODUCT_NAME, REPO_URL } from '../lib/config';
import type { GoogleConfig, SerperConfig } from '../lib/providers';
import { Alert, ConfirmModal, IconDownload, IconMoon, IconSun, IconTrash, downloadText } from './ui';
import type { ToastMsg } from './GroupDrawer';

export interface UserPrefs {
  publicOnlyByDefault: boolean;
  includeUnknownVisibilityByDefault: boolean;
  pageSize: number;
}

interface Props {
  theme: ThemeName;
  onThemeChange: (theme: ThemeName) => void;
  reducedMotion: boolean;
  onReducedMotionChange: (reduced: boolean) => void;
  demoMode: boolean;
  onToggleDemo: (enabled: boolean) => void;
  storageLabel: string;
  storagePersistent: boolean;
  prefs: UserPrefs;
  onPrefsChange: (prefs: UserPrefs) => void;
  onExportAllCsv: () => void;
  onExportBackup: (json: string) => void;
  backupJson: string;
  onDeleteAllData: () => void;
  googleConfig: GoogleConfig | null;
  serperConfig: SerperConfig | null;
  onSaveGoogle: (config: GoogleConfig | null) => void;
  onSaveSerper: (config: SerperConfig | null) => void;
  onToast: (toast: ToastMsg) => void;
}

export default function SettingsView(props: Props) {
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const prefs = props.prefs;
  const [googleKey, setGoogleKey] = useState(props.googleConfig?.apiKey ?? '');
  const [googleCx, setGoogleCx] = useState(props.googleConfig?.cx ?? '');
  const [serperKey, setSerperKey] = useState(props.serperConfig?.apiKey ?? '');

  const saveGoogle = () => {
    if (!googleKey.trim() || !googleCx.trim()) {
      props.onToast({ kind: 'error', text: 'Google needs both the API key and the Search Engine ID (cx).' });
      return;
    }
    props.onSaveGoogle({ apiKey: googleKey, cx: googleCx });
    props.onToast({ kind: 'success', text: 'Google provider configured in this browser. Keyword search is now enabled.' });
  };

  const clearGoogle = () => {
    props.onSaveGoogle(null);
    setGoogleKey('');
    setGoogleCx('');
    props.onToast({ kind: 'info', text: 'Google key removed from this browser.' });
  };

  const saveSerper = () => {
    if (!serperKey.trim()) {
      props.onToast({ kind: 'error', text: 'Paste your Serper API key first.' });
      return;
    }
    props.onSaveSerper({ apiKey: serperKey });
    props.onToast({ kind: 'success', text: 'Serper provider configured in this browser. Keyword search is now enabled.' });
  };

  const clearSerper = () => {
    props.onSaveSerper(null);
    setSerperKey('');
    props.onToast({ kind: 'info', text: 'Serper key removed from this browser.' });
  };

  return (
    <div>
      <h2 className="page-title">Settings</h2>
      <p className="page-sub">
        Preferences and data controls for this browser. No account, no server storage: records live in{' '}
        {props.storagePersistent ? 'browser local storage' : 'in-memory storage (browser storage unavailable)'} on
        this device only.
      </p>

      <div className="grid grid-2" style={{ marginTop: 16 }}>
        <section className="card" aria-label="Appearance">
          <h3 style={{ marginTop: 0 }}>Appearance</h3>
          <div className="field">
            <span className="field-label" id="theme-label">Theme</span>
            <div className="row" role="group" aria-labelledby="theme-label">
              <button
                type="button"
                className={`btn btn-sm ${props.theme === 'dark' ? 'btn-primary' : ''}`}
                aria-pressed={props.theme === 'dark'}
                onClick={() => props.onThemeChange('dark')}
              >
                <IconMoon /> Dark
              </button>
              <button
                type="button"
                className={`btn btn-sm ${props.theme === 'light' ? 'btn-primary' : ''}`}
                aria-pressed={props.theme === 'light'}
                onClick={() => props.onThemeChange('light')}
              >
                <IconSun /> Light
              </button>
            </div>
            <span className="hint">Saved in this browser and applied before the page paints.</span>
          </div>
          <label className="check-row">
            <input
              type="checkbox"
              checked={props.reducedMotion}
              onChange={(e) => props.onReducedMotionChange(e.target.checked)}
            />
            Reduce motion
            <span className="hint">Disables transitions; your OS reduced-motion setting is also respected</span>
          </label>
        </section>

        <section className="card" aria-label="Defaults and demo">
          <h3 style={{ marginTop: 0 }}>Defaults &amp; demo</h3>
          <label className="check-row">
            <input
              type="checkbox"
              checked={props.demoMode}
              onChange={(e) => props.onToggleDemo(e.target.checked)}
            />
            Demo mode (synthetic fixtures)
            <span className="hint">Off by default</span>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={prefs.publicOnlyByDefault}
              onChange={(e) => props.onPrefsChange({ ...prefs, publicOnlyByDefault: e.target.checked })}
            />
            Public-only filter on at startup
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={prefs.includeUnknownVisibilityByDefault}
              onChange={(e) => props.onPrefsChange({ ...prefs, includeUnknownVisibilityByDefault: e.target.checked })}
            />
            Include unknown visibility at startup
            <span className="hint">Off by default</span>
          </label>
          <div className="field">
            <label htmlFor="pref-pagesize">Default rows per page</label>
            <select
              id="pref-pagesize"
              className="input"
              value={prefs.pageSize}
              onChange={(e) => props.onPrefsChange({ ...prefs, pageSize: Number(e.target.value) })}
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <span className="hint">Startup defaults apply on next reload.</span>
          </div>
        </section>

        <section className="card" aria-label="Google search providers" style={{ gridColumn: '1 / -1' }}>
          <h3 style={{ marginTop: 0 }}>Google search providers (bring your own key)</h3>
          <p className="small">
            Keys you paste here are stored <strong>only in this browser</strong> and sent directly from your browser
            to the provider. They are never committed to the GitHub repository, never baked into the site bundle,
            and are not included in JSON backups. Anyone who can open this browser profile can read them — treat
            them like passwords, and restrict your Google key by HTTP referrer (this site’s address) in Google Cloud.
          </p>

          <div className="row-between" style={{ marginTop: 14 }}>
            <strong>Google Programmable Search (official Google API)</strong>
            {props.googleConfig ? (
              <span className="badge badge-success">Configured</span>
            ) : (
              <span className="badge badge-warning">Not configured</span>
            )}
          </div>
          <div className="grid grid-2" style={{ marginTop: 10 }}>
            <div className="field">
              <label htmlFor="google-api-key">Google API key</label>
              <input
                id="google-api-key"
                className="input"
                type="password"
                autoComplete="off"
                placeholder="AIza…"
                value={googleKey}
                onChange={(e) => setGoogleKey(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="google-cx">Search Engine ID (cx)</label>
              <input
                id="google-cx"
                className="input"
                type="text"
                autoComplete="off"
                placeholder="0123456789abcdef:xyz…"
                value={googleCx}
                onChange={(e) => setGoogleCx(e.target.value)}
              />
            </div>
          </div>
          <div className="row">
            <button type="button" className="btn btn-sm btn-primary" onClick={saveGoogle}>
              Save Google key
            </button>
            <button type="button" className="btn btn-sm" onClick={clearGoogle} disabled={!props.googleConfig}>
              Remove
            </button>
          </div>
          <p className="small muted" style={{ marginTop: 8 }}>
            Verified against Google’s official docs (Dec 2026): the Custom Search JSON API is closed to new
            customers — existing customers only until January 1, 2027 (100 free queries/day, then $5 per 1,000).
            Create your engine at{' '}
            <a href="https://programmablesearchengine.google.com/controlpanel/all" target="_blank" rel="noopener noreferrer">
              Programmable Search Engine
            </a>{' '}
            (search the entire web), enable the Custom Search API, then paste key + cx here. Docs:{' '}
            <a href="https://developers.google.com/custom-search/v1/overview" target="_blank" rel="noopener noreferrer">
              developers.google.com/custom-search
            </a>
            .
          </p>

          <div className="row-between" style={{ marginTop: 20 }}>
            <strong>Google results via Serper (works for new users)</strong>
            {props.serperConfig ? (
              <span className="badge badge-success">Configured</span>
            ) : (
              <span className="badge badge-warning">Not configured</span>
            )}
          </div>
          <div className="field" style={{ marginTop: 10 }}>
            <label htmlFor="serper-api-key">Serper API key</label>
            <input
              id="serper-api-key"
              className="input"
              type="password"
              autoComplete="off"
              placeholder="Paste your key from serper.dev dashboard"
              value={serperKey}
              onChange={(e) => setSerperKey(e.target.value)}
            />
          </div>
          <div className="row">
            <button type="button" className="btn btn-sm btn-primary" onClick={saveSerper}>
              Save Serper key
            </button>
            <button type="button" className="btn btn-sm" onClick={clearSerper} disabled={!props.serperConfig}>
              Remove
            </button>
          </div>
          <p className="small muted" style={{ marginTop: 8 }}>
            Sign up at <a href="https://serper.dev/" target="_blank" rel="noopener noreferrer">serper.dev</a> —
            new accounts get 2,500 free Google queries with no credit card (per Serper’s official site, verified
            Dec 2026). Copy the API key from your dashboard and paste it above. After the free queries run out,
            Serper uses prepaid top-ups; the app will show quota warnings instead of inventing results.
          </p>
        </section>

        <section className="card" aria-label="Your data">
          <h3 style={{ marginTop: 0 }}>Your data</h3>
          <dl className="kv">
            <div>
              <dt>Storage</dt>
              <dd>{props.storageLabel}</dd>
            </div>
            <div>
              <dt>Persistent across reloads</dt>
              <dd>{props.storagePersistent ? 'Yes' : 'No — export before closing'}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>This device / browser only</dd>
            </div>
          </dl>
          {!props.storagePersistent ? (
            <div style={{ marginTop: 10 }}>
              <Alert tone="warning" title="Browser storage unavailable">
                Private browsing or a full quota blocked local storage. Records are kept in memory for this tab only —
                export a CSV/backup before closing, or they will be lost.
              </Alert>
            </div>
          ) : null}
          <div className="row" style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-sm" onClick={props.onExportAllCsv}>
              <IconDownload /> Export all groups (CSV)
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                downloadText(`nightfinder-backup-${new Date().toISOString().slice(0, 10)}.json`, props.backupJson, 'application/json;charset=utf-8');
                props.onToast({ kind: 'success', text: 'Full backup JSON downloaded.' });
              }}
            >
              <IconDownload /> Export full backup (JSON)
            </button>
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button type="button" className="btn btn-sm btn-danger" onClick={() => setConfirmDeleteAll(true)}>
              <IconTrash /> Delete all data in this browser
            </button>
          </div>
          <p className="small" style={{ marginTop: 8 }}>
            Deletion removes groups, evidence, jobs, collections, and saved searches stored locally. Export first if
            you need a copy — there is no server copy and no undo.
          </p>
        </section>

        <section className="card" aria-label="About and limitations">
          <h3 style={{ marginTop: 0 }}>About {PRODUCT_NAME}</h3>
          <dl className="kv">
            <div>
              <dt>Version</dt>
              <dd className="mono">{APP_VERSION}</dd>
            </div>
            <div>
              <dt>Mode</dt>
              <dd>Local static build (no server)</dd>
            </div>
            <div>
              <dt>Repository</dt>
              <dd>
                <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
                  GitHub
                </a>
              </dd>
            </div>
            <div>
              <dt>Live keyword search</dt>
              <dd>
                {props.googleConfig || props.serperConfig
                  ? 'Enabled (your key in this browser)'
                  : 'Add a Google or Serper key above'}
              </dd>
            </div>
          </dl>
          <p className="small" style={{ marginTop: 10 }}>
            Documentation lives in the repository <span className="mono">docs/</span> folder (architecture, data
            sources, free-tier limits, security, user guide). This prototype is single-user/local: do not expose
            private saved data publicly without adding authentication and authorization first.
          </p>
        </section>
      </div>

      {confirmDeleteAll ? (
        <ConfirmModal
          title="Delete ALL data in this browser?"
          confirmLabel="Delete everything"
          onCancel={() => setConfirmDeleteAll(false)}
          onConfirm={() => {
            props.onDeleteAllData();
            setConfirmDeleteAll(false);
            props.onToast({ kind: 'success', text: 'All local data deleted. The workspace is empty again.' });
          }}
        >
          <p>
            This permanently removes every group, evidence record, job, collection, and saved search stored in this
            browser. Export a backup first if needed. There is no undo and no server copy.
          </p>
        </ConfirmModal>
      ) : null}
    </div>
  );
}
