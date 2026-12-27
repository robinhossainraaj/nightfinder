import { useState } from 'react';
import type { ThemeName } from '../App';
import { APP_VERSION, PRODUCT_NAME, REPO_URL } from '../lib/config';
import { Alert, ChipSelect, ConfirmModal, IconDownload, IconMoon, IconSun, IconTrash, downloadText } from './ui';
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
  onToast: (toast: ToastMsg) => void;
}

export default function SettingsView(props: Props) {
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const prefs = props.prefs;

  return (
    <div>
      <div className="grid grid-2">
        <section className="card" aria-label="Appearance">
          <h3 style={{ marginTop: 0 }}>Appearance</h3>
          <ChipSelect
            label="Theme"
            value={props.theme}
            options={[
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
            ]}
            onChange={(v) => props.onThemeChange(v)}
          />
          <label className="check-row" style={{ marginTop: 8 }}>
            <input
              type="checkbox"
              checked={props.reducedMotion}
              onChange={(e) => props.onReducedMotionChange(e.target.checked)}
            />
            Reduce motion
          </label>
        </section>

        <section className="card" aria-label="Defaults and demo">
          <h3 style={{ marginTop: 0 }}>Defaults</h3>
          <ChipSelect
            label="Rows per page"
            value={String(prefs.pageSize)}
            options={['10', '25', '50', '100'].map((n) => ({ value: n, label: n }))}
            onChange={(v) => props.onPrefsChange({ ...prefs, pageSize: Number(v) })}
          />
          <div style={{ marginTop: 8 }}>
            <label className="check-row">
              <input
                type="checkbox"
                checked={props.demoMode}
                onChange={(e) => props.onToggleDemo(e.target.checked)}
              />
              Demo mode (synthetic records)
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
            </label>
          </div>
        </section>

        <section className="card" aria-label="Your data">
          <h3 style={{ marginTop: 0 }}>Your data</h3>
          <dl className="kv">
            <div>
              <dt>Storage</dt>
              <dd>{props.storageLabel}</dd>
            </div>
            <div>
              <dt>Saved across reloads</dt>
              <dd>{props.storagePersistent ? 'Yes' : 'No — export before closing'}</dd>
            </div>
          </dl>
          {!props.storagePersistent ? (
            <div style={{ marginTop: 10 }}>
              <Alert tone="warning" title="Browser storage unavailable">
                Data is kept in memory for this tab only — export before closing.
              </Alert>
            </div>
          ) : null}
          <div className="row" style={{ marginTop: 12 }}>
            <button type="button" className="btn btn-sm" onClick={props.onExportAllCsv}>
              <IconDownload /> Export CSV
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                downloadText(`nightfinder-backup-${new Date().toISOString().slice(0, 10)}.json`, props.backupJson, 'application/json;charset=utf-8');
                props.onToast({ kind: 'success', text: 'Backup downloaded.' });
              }}
            >
              <IconDownload /> Backup JSON
            </button>
            <button type="button" className="btn btn-sm btn-danger" onClick={() => setConfirmDeleteAll(true)}>
              <IconTrash /> Delete all data
            </button>
          </div>
        </section>

        <section className="card" aria-label="About">
          <h3 style={{ marginTop: 0 }}>{PRODUCT_NAME}</h3>
          <dl className="kv">
            <div>
              <dt>Version</dt>
              <dd className="mono">{APP_VERSION}</dd>
            </div>
            <div>
              <dt>Mode</dt>
              <dd>Local, no server</dd>
            </div>
            <div>
              <dt>Search</dt>
              <dd>Opens google.com in a new tab</dd>
            </div>
            <div>
              <dt>Repository</dt>
              <dd>
                <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
                  GitHub
                </a>
              </dd>
            </div>
          </dl>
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
            props.onToast({ kind: 'success', text: 'All local data deleted.' });
          }}
        >
          <p>Removes every group, evidence record, job, collection, and saved search in this browser. No undo.</p>
        </ConfirmModal>
      ) : null}
    </div>
  );
}
