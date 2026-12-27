import type { SourceHealth } from '../lib/types';
import { providerList } from '../lib/providers';
import { normalizeGroupUrl } from '../lib/url';
import { parseImportCsv } from '../lib/csv';
import { DEMO_FIXTURES } from '../lib/demo-data';
import { Alert, IconRefresh, formatDateTime } from './ui';
import type { ToastMsg } from './GroupDrawer';

interface Props {
  demoMode: boolean;
  sourceHealth: Record<string, SourceHealth>;
  onToggleDemo: (enabled: boolean) => void;
  onToast: (toast: ToastMsg) => void;
}

export default function Sources({ demoMode, sourceHealth, onToggleDemo, onToast }: Props) {
  const providers = providerList();

  const statusFor = (key: string): { label: string; tone: 'badge-success' | 'badge-warning' | 'badge-danger' | '' } => {
    if (key === 'web-search') return { label: 'Not configured', tone: 'badge-warning' };
    if (key === 'demo') {
      return demoMode
        ? { label: 'Configured (demo)', tone: 'badge-success' }
        : { label: 'Disabled — demo mode off', tone: 'badge-warning' };
    }
    return { label: 'Configured', tone: 'badge-success' };
  };

  const testConnection = (key: string, displayName: string) => {
    if (key === 'import' || key === 'csv-import') {
      const urlOk = normalizeGroupUrl('https://www.facebook.com/groups/example-group/').ok;
      const csvOk = parseImportCsv('url,name\nhttps://www.facebook.com/groups/example/,Example,').rows.length === 1;
      if (urlOk && csvOk) {
        onToast({ kind: 'success', text: `${displayName}: local self-test passed (URL validation + CSV parsing). No network request was made.` });
      } else {
        onToast({ kind: 'error', text: `${displayName}: local self-test FAILED. Check the browser console.` });
      }
      return;
    }
    if (key === 'demo') {
      if (!demoMode) {
        onToast({ kind: 'info', text: 'Demo provider is disabled until demo mode is turned on. No test was run.' });
        return;
      }
      onToast({ kind: 'success', text: `Demo provider self-test passed: ${DEMO_FIXTURES.length} synthetic fixtures available. No network request was made.` });
      return;
    }
    onToast({
      kind: 'error',
      text: 'Web search provider is not configured in this build, so no connection test was run and no data was fetched.',
    });
  };

  return (
    <div>
      <h2 className="page-title">Sources &amp; health</h2>
      <p className="page-sub">
        Only configured, operational sources can produce records. Unconfigured sources return no candidates and an
        explicit warning — they never invent results.
      </p>

      <div className="grid" style={{ marginTop: 16 }}>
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
              <p className="small" style={{ marginTop: 10 }}>
                {p.description}
              </p>
              <p className="small muted">
                <strong>Terms / limits:</strong> {p.termsNote}
              </p>
              <dl className="kv" style={{ marginTop: 8 }}>
                <div>
                  <dt>Last successful request</dt>
                  <dd>{health?.lastSuccessAt ? formatDateTime(health.lastSuccessAt) : 'Never (in this browser)'}</dd>
                </div>
                <div>
                  <dt>Last attempt</dt>
                  <dd>{health?.lastAttemptAt ? formatDateTime(health.lastAttemptAt) : '—'}</dd>
                </div>
                <div>
                  <dt>Requests today (tracked locally)</dt>
                  <dd>{health ? health.requestsToday : 0}</dd>
                </div>
                <div>
                  <dt>Last error</dt>
                  <dd className="mono">{health?.lastErrorCode ?? '—'}</dd>
                </div>
              </dl>
              <div className="row" style={{ marginTop: 14 }}>
                <button type="button" className="btn btn-sm" onClick={() => testConnection(p.key, p.displayName)}>
                  <IconRefresh /> Test connection
                </button>
                {p.key === 'demo' ? (
                  <button type="button" className="btn btn-sm" onClick={() => onToggleDemo(!demoMode)} aria-pressed={demoMode}>
                    Demo mode: {demoMode ? 'ON' : 'OFF'}
                  </button>
                ) : null}
                {p.key === 'web-search' ? (
                  <span className="small muted">Needs a server-side adapter — see below.</span>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>

      <div style={{ marginTop: 16 }}>
        <Alert tone="warning" title="Why is live keyword search unavailable?">
          This static build has no server, so it cannot hold a search-provider API key safely and must not scrape
          search pages or bypass provider limits. To enable live discovery: (1) pick a provider whose current terms
          explicitly permit this use, (2) implement the <span className="mono">DiscoveryProvider</span> interface on a
          server you control with the key in a server-only environment variable, (3) point this UI at that endpoint.
          Full checklist: <span className="mono">docs/DATA_SOURCES.md</span> in the repository. Until then, URL import
          and manual entry are the genuinely working sources.
        </Alert>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>Manual entry</h3>
        <p className="small">
          Always available, no provider involved: add single groups with metadata you observed in the Database view
          (“Add group manually”), and record approval evidence from each group’s detail view. Manual evidence is
          labeled with its date and can go stale.
        </p>
      </div>
    </div>
  );
}
