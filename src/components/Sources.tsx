import type { SourceHealth } from '../lib/types';
import { googleSearchProvider, providerList, serperSearchProvider } from '../lib/providers';
import { normalizeGroupUrl } from '../lib/url';
import { parseImportCsv } from '../lib/csv';
import { DEMO_FIXTURES } from '../lib/demo-data';
import { Alert, IconRefresh, formatDateTime } from './ui';
import type { ToastMsg } from './GroupDrawer';

interface Props {
  demoMode: boolean;
  sourceHealth: Record<string, SourceHealth>;
  googleConfigured: boolean;
  serperConfigured: boolean;
  onToggleDemo: (enabled: boolean) => void;
  onGoSettings: () => void;
  onToast: (toast: ToastMsg) => void;
}

export default function Sources({ demoMode, sourceHealth, googleConfigured, serperConfigured, onToggleDemo, onGoSettings, onToast }: Props) {
  const providers = providerList();

  const statusFor = (key: string): { label: string; tone: 'badge-success' | 'badge-warning' | 'badge-danger' | '' } => {
    if (key === 'google') {
      return googleConfigured
        ? { label: 'Configured (your key)', tone: 'badge-success' as const }
        : { label: 'Not configured', tone: 'badge-warning' as const };
    }
    if (key === 'serper') {
      return serperConfigured
        ? { label: 'Configured (your key)', tone: 'badge-success' as const }
        : { label: 'Not configured', tone: 'badge-warning' as const };
    }
    if (key === 'demo') {
      return demoMode
        ? { label: 'Configured (demo)', tone: 'badge-success' }
        : { label: 'Disabled — demo mode off', tone: 'badge-warning' };
    }
    return { label: 'Configured', tone: 'badge-success' };
  };

  const testConnection = async (key: string, displayName: string) => {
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
    const provider = key === 'google' ? googleSearchProvider : key === 'serper' ? serperSearchProvider : null;
    if (!provider) return;
    if (!provider.isConfigured()) {
      onToast({
        kind: 'info',
        text: `${displayName} has no key in this browser yet, so no connection test was run. Add your key in Settings first.`,
      });
      return;
    }
    onToast({ kind: 'info', text: `Testing ${displayName} with a live query (spends a little of your quota)…` });
    const startedAt = Date.now();
    const result = await provider.search({ query: 'site:facebook.com/groups gardening', limit: 5 });
    const elapsedMs = Date.now() - startedAt;
    if (result.candidates.length > 0) {
      onToast({
        kind: 'success',
        text: `${displayName}: connection OK — ${result.candidates.length} live result(s) in ${elapsedMs} ms. Search is ready.`,
      });
    } else {
      onToast({
        kind: 'error',
        text: `${displayName}: no results (${elapsedMs} ms). ${result.warnings[0] ?? 'The provider returned an empty result set.'}`,
      });
    }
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
                <button type="button" className="btn btn-sm" onClick={() => void testConnection(p.key, p.displayName)}>
                  <IconRefresh /> Test connection
                </button>
                {p.key === 'demo' ? (
                  <button type="button" className="btn btn-sm" onClick={() => onToggleDemo(!demoMode)} aria-pressed={demoMode}>
                    Demo mode: {demoMode ? 'ON' : 'OFF'}
                  </button>
                ) : null}
                {(p.key === 'google' || p.key === 'serper') && !status.tone.includes('success') ? (
                  <button type="button" className="btn btn-sm btn-primary" onClick={onGoSettings}>
                    Add your key in Settings
                  </button>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>

      <div style={{ marginTop: 16 }}>
        <Alert tone="warning" title="How live keyword search works here">
          This static build has no server, so there is no shared key in the website bundle. Instead you bring your
          own key: paste it in Settings and it stays only in this browser, sent directly to the provider. Google’s
          official Custom Search JSON API is closed to new customers (existing customers only until January 1,
          2027), so new users should start with Serper’s 2,500 free Google queries. URL import and manual entry
          keep working with no key at all. A future hosted profile would move keys server-side — see{' '}
          <span className="mono">docs/DATA_SOURCES.md</span>.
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
