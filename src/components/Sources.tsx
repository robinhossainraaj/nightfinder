import type { SourceHealth } from '../lib/types';
import { providerList } from '../lib/providers';
import { normalizeGroupUrl } from '../lib/url';
import { parseImportCsv } from '../lib/csv';
import { DEMO_FIXTURES } from '../lib/demo-data';
import { IconRefresh, formatDateTime } from './ui';
import type { ToastMsg } from './GroupDrawer';

interface Props {
  demoMode: boolean;
  sourceHealth: Record<string, SourceHealth>;
  onToggleDemo: (enabled: boolean) => void;
  onToast: (toast: ToastMsg) => void;
}

export default function Sources({ demoMode, sourceHealth, onToggleDemo, onToast }: Props) {
  const providers = providerList();

  const statusFor = (key: string): { label: string; tone: 'badge-success' | 'badge-warning' } => {
    if (key === 'demo') {
      return demoMode
        ? { label: 'On', tone: 'badge-success' }
        : { label: 'Off — demo mode off', tone: 'badge-warning' };
    }
    return { label: 'Ready', tone: 'badge-success' };
  };

  const testConnection = (key: string, displayName: string) => {
    if (key === 'import' || key === 'csv-import') {
      const urlOk = normalizeGroupUrl('https://www.facebook.com/groups/example-group/').ok;
      const csvOk = parseImportCsv('url,name\nhttps://www.facebook.com/groups/example/,Example,').rows.length === 1;
      if (urlOk && csvOk) {
        onToast({ kind: 'success', text: `${displayName}: local test passed (no network).` });
      } else {
        onToast({ kind: 'error', text: `${displayName}: local test failed.` });
      }
      return;
    }
    if (key === 'demo') {
      if (!demoMode) {
        onToast({ kind: 'info', text: 'Demo is off. Turn on demo mode first.' });
        return;
      }
      onToast({ kind: 'success', text: `Demo: ${DEMO_FIXTURES.length} synthetic fixtures available.` });
    }
  };

  return (
    <div>
      <div className="grid grid-2">
        {providers.map((p) => {
          const health = sourceHealth[p.key];
          const status = statusFor(p.key);
          return (
            <article key={p.key} className="card">
              <div className="row-between">
                <div>
                  <h3 style={{ margin: 0 }}>{p.displayName}</h3>
                  <span className="mono muted">{p.key}</span>
                </div>
                <span className={`badge ${status.tone}`}>{status.label}</span>
              </div>
              <p className="small" style={{ marginTop: 8 }}>
                {p.description}
              </p>
              {health?.lastSuccessAt || health?.requestsToday ? (
                <dl className="kv" style={{ marginTop: 8 }}>
                  <div>
                    <dt>Last success</dt>
                    <dd>{health?.lastSuccessAt ? formatDateTime(health.lastSuccessAt) : '—'}</dd>
                  </div>
                  <div>
                    <dt>Requests today</dt>
                    <dd>{health?.requestsToday ?? 0}</dd>
                  </div>
                </dl>
              ) : null}
              <div className="row" style={{ marginTop: 12 }}>
                <button type="button" className="btn btn-sm" onClick={() => testConnection(p.key, p.displayName)}>
                  <IconRefresh /> Test
                </button>
                {p.key === 'demo' ? (
                  <button type="button" className="btn btn-sm" onClick={() => onToggleDemo(!demoMode)} aria-pressed={demoMode}>
                    Demo mode: {demoMode ? 'ON' : 'OFF'}
                  </button>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
