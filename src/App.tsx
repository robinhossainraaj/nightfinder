import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import type {
  DiscoveryJob,
  GroupRecord,
  JobFilters,
  ResultFilters,
  SavedSearch,
  StoreState,
} from './lib/types';
import { defaultResultFilters, emptyStore } from './lib/types';
import { APP_VERSION, PRODUCT_NAME, REPO_URL } from './lib/config';
import {
  addEvidence,
  addGroupsToCollection,
  addManualGroup,
  bulkPatchGroups,
  cancelJob,
  clearDemoData,
  computeOverview,
  createCsvImportJob,
  createDemoJob,
  createImportJob,
  createKeywordJob,
  createCollection,
  createStorageAdapter,
  deleteCollection,
  deleteGroups,
  deleteSavedSearch,
  loadState,
  markGroupChecked,
  patchGroup,
  resumeInterruptedJobs,
  retryFailedTasks,
  saveState,
  saveSearch,
  seedDemo,
  setDemoMode,
  stepJob,
  type EvidenceInput,
  type GroupPatch,
  type ManualGroupInput,
} from './lib/store';
import { groupsToCsv } from './lib/csv';
import {
  configuredProviders,
  loadGoogleConfig,
  loadSerperConfig,
  saveGoogleConfig,
  saveSerperConfig,
  type GoogleConfig,
  type SerperConfig,
} from './lib/providers';
import Discover, { type DiscoverPreset } from './components/Discover';
import Results from './components/Results';
import Overview from './components/Overview';
import History from './components/History';
import Collections from './components/Collections';
import Sources from './components/Sources';
import SettingsView, { type UserPrefs } from './components/SettingsView';
import GroupDrawer, { type ToastMsg } from './components/GroupDrawer';
import {
  IconDatabase,
  IconHealth,
  IconHistory,
  IconLayers,
  IconMenu,
  IconMoon,
  IconOverview,
  IconPlus,
  IconRadar,
  IconSearch,
  IconSettings,
  IconSun,
  downloadText,
} from './components/ui';

export type ThemeName = 'dark' | 'light';
type View = 'overview' | 'discover' | 'results' | 'collections' | 'history' | 'sources' | 'settings';

const VIEWS: View[] = ['overview', 'discover', 'results', 'collections', 'history', 'sources', 'settings'];

const VIEW_META: Record<View, { title: string; subtitle: string }> = {
  overview: { title: 'Overview', subtitle: 'Saved groups, recent jobs, and what still needs verification.' },
  discover: { title: 'Discover', subtitle: 'Import URLs, run demo discovery, or prepare a keyword search.' },
  results: { title: 'Group database', subtitle: 'Filter, sort, export, and verify saved records.' },
  collections: { title: 'Collections', subtitle: 'Named group lists and saved search presets.' },
  history: { title: 'Scan history', subtitle: 'Job progress, per-source counts, warnings, and retries.' },
  sources: { title: 'Sources & health', subtitle: 'Configured providers, tracked usage, and honest availability.' },
  settings: { title: 'Settings', subtitle: 'Theme, defaults, demo mode, and your local data.' },
};

const NAV_ITEMS: { view: View; label: string; Icon: ComponentType<{ size?: number }> }[] = [
  { view: 'overview', label: 'Overview', Icon: IconOverview },
  { view: 'discover', label: 'Discover', Icon: IconSearch },
  { view: 'results', label: 'Group database', Icon: IconDatabase },
  { view: 'collections', label: 'Collections', Icon: IconLayers },
  { view: 'history', label: 'Scan history', Icon: IconHistory },
  { view: 'sources', label: 'Sources & health', Icon: IconHealth },
  { view: 'settings', label: 'Settings', Icon: IconSettings },
];

const TERMINAL_STATUSES = new Set(['completed', 'completed_with_warnings', 'failed', 'cancelled']);

function viewFromHash(): View {
  const raw = window.location.hash.replace(/^#\/?/, '').split(/[?#]/)[0] ?? '';
  return (VIEWS as string[]).includes(raw) ? (raw as View) : 'overview';
}

function loadPrefs(adapter: ReturnType<typeof createStorageAdapter>): UserPrefs {
  const defaults: UserPrefs = {
    publicOnlyByDefault: true,
    includeUnknownVisibilityByDefault: false,
    pageSize: 25,
  };
  try {
    const raw = adapter.getItem('nightfinder.prefs');
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<UserPrefs>;
    return {
      publicOnlyByDefault: typeof parsed.publicOnlyByDefault === 'boolean' ? parsed.publicOnlyByDefault : defaults.publicOnlyByDefault,
      includeUnknownVisibilityByDefault:
        typeof parsed.includeUnknownVisibilityByDefault === 'boolean'
          ? parsed.includeUnknownVisibilityByDefault
          : defaults.includeUnknownVisibilityByDefault,
      pageSize: [10, 25, 50, 100].includes(parsed.pageSize ?? 0) ? (parsed.pageSize as number) : defaults.pageSize,
    };
  } catch {
    return defaults;
  }
}

interface UiToast extends ToastMsg {
  id: string;
}

export default function App() {
  const adapter = useMemo(() => createStorageAdapter(), []);
  const initialPrefs = useMemo(() => loadPrefs(adapter), [adapter]);

  const [state, setState] = useState<StoreState>(() => resumeInterruptedJobs(loadState(adapter)));
  const [filters, setFilters] = useState<ResultFilters>(() => ({
    ...defaultResultFilters(),
    publicOnly: initialPrefs.publicOnlyByDefault,
    includeUnknownVisibility: initialPrefs.includeUnknownVisibilityByDefault,
  }));
  const [view, setView] = useState<View>(() => viewFromHash());
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeName>(() =>
    document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
  );
  const [reducedMotion, setReducedMotion] = useState<boolean>(
    () => document.documentElement.dataset.motion === 'reduced',
  );
  const [prefs, setPrefs] = useState<UserPrefs>(initialPrefs);
  const [toasts, setToasts] = useState<UiToast[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [googleCfg, setGoogleCfg] = useState<GoogleConfig | null>(() => loadGoogleConfig());
  const [serperCfg, setSerperCfg] = useState<SerperConfig | null>(() => loadSerperConfig());
  const [discoverPreset, setDiscoverPreset] = useState<DiscoverPreset | null>(null);
  const [drawerGroupId, setDrawerGroupId] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  const steppingRef = useRef(false);
  const drawerTriggerRef = useRef<HTMLElement | null>(null);
  const prevJobStatusRef = useRef<Map<string, string>>(new Map());
  const jobToastPrimedRef = useRef(false);
  const storageWarnedRef = useRef(false);

  const pushToast = useCallback((toast: ToastMsg) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((t) => [...t.slice(-3), { ...toast, id }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
  }, []);

  const navigate = useCallback((next: View) => {
    setView(next);
    setSidebarOpen(false);
    if (window.location.hash !== `#/${next}`) window.location.hash = `/${next}`;
    window.scrollTo({ top: 0 });
  }, []);

  /* hash routing */
  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  /* theme + motion prefs */
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      adapter.setItem('nightfinder.theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme, adapter]);

  useEffect(() => {
    if (reducedMotion) {
      document.documentElement.dataset.motion = 'reduced';
      try {
        adapter.setItem('nightfinder.motion', 'reduced');
      } catch {
        /* ignore */
      }
    } else {
      delete document.documentElement.dataset.motion;
      try {
        adapter.removeItem('nightfinder.motion');
      } catch {
        /* ignore */
      }
    }
  }, [reducedMotion, adapter]);

  useEffect(() => {
    try {
      adapter.setItem('nightfinder.prefs', JSON.stringify(prefs));
    } catch {
      /* ignore */
    }
  }, [prefs, adapter]);

  /* persist store */
  useEffect(() => {
    const ok = saveState(adapter, state);
    if (!ok && !storageWarnedRef.current) {
      storageWarnedRef.current = true;
      pushToast({
        kind: 'error',
        text: 'Could not save to browser storage (quota or private mode). Export a CSV/backup now or data may be lost.',
      });
    }
    if (ok) storageWarnedRef.current = false;
  }, [state, adapter, pushToast]);

  /* job engine: step one task at a time while a job is active */
  useEffect(() => {
    const active = state.jobs.find((j) => j.status === 'queued' || j.status === 'running');
    if (!active) return;
    const timer = window.setTimeout(() => {
      if (steppingRef.current) return;
      steppingRef.current = true;
      void stepJob(stateRef.current, active.id)
        .then((next) => setState(next))
        .catch(() => {
          /* stepJob handles provider errors internally; ignore unexpected failures */
        })
        .finally(() => {
          steppingRef.current = false;
        });
    }, 260);
    return () => window.clearTimeout(timer);
  }, [state]);

  /* announce job completion once per transition */
  useEffect(() => {
    const prev = prevJobStatusRef.current;
    if (!jobToastPrimedRef.current) {
      for (const job of state.jobs) prev.set(job.id, job.status);
      jobToastPrimedRef.current = true;
      return;
    }
    for (const job of state.jobs) {
      const before = prev.get(job.id);
      if (before && before !== job.status && TERMINAL_STATUSES.has(job.status)) {
        if (job.status === 'completed') {
          pushToast({ kind: 'success', text: `Job completed: ${job.uniqueGroupsFound} unique group(s) found.` });
        } else if (job.status === 'completed_with_warnings') {
          pushToast({ kind: 'info', text: `Job finished with warnings. ${job.uniqueGroupsFound} unique group(s) saved — see Scan History.` });
        } else if (job.status === 'failed') {
          pushToast({ kind: 'error', text: 'Job failed. See Scan History for safe error codes and retry options.' });
        } else if (job.status === 'cancelled') {
          pushToast({ kind: 'info', text: 'Job cancelled. Work saved before cancellation is kept.' });
        }
      }
      prev.set(job.id, job.status);
    }
  }, [state.jobs, pushToast]);

  /* close drawer if its group was deleted */
  useEffect(() => {
    if (drawerGroupId && !state.groups.some((g) => g.id === drawerGroupId)) {
      setDrawerGroupId(null);
    }
  }, [drawerGroupId, state.groups]);

  const startJobAndWatch = useCallback(
    (job: DiscoveryJob) => {
      setSelectedJobId(job.id);
      prevJobStatusRef.current.set(job.id, job.status);
      pushToast({ kind: 'success', text: 'Job queued. Progress is shown in Scan History.' });
      navigate('history');
    },
    [navigate, pushToast],
  );

  const handleStartImport = useCallback(
    (text: string, jobFilters: JobFilters) => {
      const result = createImportJob(stateRef.current, text, jobFilters);
      if (result.error || !result.job) return result.error ?? 'Could not create import job.';
      setState(result.state);
      startJobAndWatch(result.job);
      return undefined;
    },
    [startJobAndWatch],
  );

  const handleStartCsv = useCallback(
    (csvText: string, jobFilters: JobFilters) => {
      const result = createCsvImportJob(stateRef.current, csvText, jobFilters);
      if (result.error || !result.job) return result.error ?? 'Could not create CSV import job.';
      setState(result.state);
      startJobAndWatch(result.job);
      return undefined;
    },
    [startJobAndWatch],
  );

  const handleStartDemo = useCallback(
    (terms: string, jobFilters: JobFilters) => {
      const result = createDemoJob(stateRef.current, terms, jobFilters);
      if (result.error || !result.job) return result.error ?? 'Could not create demo job.';
      setState(result.state);
      startJobAndWatch(result.job);
      return undefined;
    },
    [startJobAndWatch],
  );

  const handleStartKeyword = useCallback(
    (terms: string, jobFilters: JobFilters, sourceKeys: string[]) => {
      const result = createKeywordJob(stateRef.current, terms, jobFilters, sourceKeys);
      if (result.error || !result.job) return result.error ?? 'Could not create keyword job.';
      setState(result.state);
      startJobAndWatch(result.job);
      return undefined;
    },
    [startJobAndWatch],
  );

  const handleSaveSearch = useCallback(
    (input: { name: string; mode: 'keyword' | 'demo'; queryTerms: string[]; filters: JobFilters }) => {
      const result = saveSearch(stateRef.current, input);
      if (result.error) return result.error;
      setState(result.state);
      return undefined;
    },
    [],
  );

  const openGroup = useCallback((group: GroupRecord, trigger?: HTMLElement | null) => {
    drawerTriggerRef.current = trigger ?? (document.activeElement as HTMLElement | null);
    setDrawerGroupId(group.id);
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerGroupId(null);
    const trigger = drawerTriggerRef.current;
    if (trigger && document.contains(trigger)) {
      window.requestAnimationFrame(() => trigger.focus());
    }
  }, []);

  const toggleDemo = useCallback(
    (enabled: boolean) => {
      setState((s) => setDemoMode(s, enabled));
      pushToast({
        kind: 'info',
        text: enabled
          ? 'Demo mode on: synthetic records will be badged DEMO everywhere.'
          : 'Demo mode off: the demo provider is hidden again. Existing demo records stay stored and badged until cleared.',
      });
    },
    [pushToast],
  );

  const handleManualAdd = useCallback((input: ManualGroupInput) => {
    const result = addManualGroup(stateRef.current, input);
    if (result.error) return result.error;
    setState(result.state);
    return undefined;
  }, []);

  const handleAddEvidence = useCallback((groupId: string, input: EvidenceInput) => {
    const result = addEvidence(stateRef.current, groupId, input);
    if (result.error) return result.error;
    setState(result.state);
    return undefined;
  }, []);

  const handleViewResultsForJob = useCallback(
    (job: DiscoveryJob) => {
      setFilters((f) => ({
        ...defaultResultFilters(),
        ...job.filters,
        showDemo: job.kind === 'demo' ? true : f.showDemo,
      }));
      navigate('results');
    },
    [navigate],
  );

  const stats = useMemo(() => computeOverview(state), [state]);
  const verificationNeeded = useMemo(
    () => state.groups.filter((g) => !g.demo && g.postApproval === 'unknown'),
    [state.groups],
  );
  const existingCanonicals = useMemo(
    () => new Set(state.groups.map((g) => g.canonicalUrl)),
    [state.groups],
  );
  const demoGroupCount = useMemo(() => state.groups.filter((g) => g.demo).length, [state.groups]);
  const availableSources = configuredProviders(state.demoMode).length;
  const drawerGroup = drawerGroupId ? state.groups.find((g) => g.id === drawerGroupId) ?? null : null;

  const meta = VIEW_META[view];

  return (
    <div className="app-shell">
      <nav className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Primary">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <IconRadar size={19} />
          </span>
          <span>
            <span className="brand-name">{PRODUCT_NAME}</span>
            <span className="brand-sub" style={{ display: 'block' }}>
              Group discovery workspace
            </span>
          </span>
        </div>

        {NAV_ITEMS.map(({ view: v, label, Icon }) => (
          <button
            key={v}
            type="button"
            className={`nav-item ${view === v ? 'active' : ''}`}
            aria-current={view === v ? 'page' : undefined}
            onClick={() => navigate(v)}
          >
            <Icon size={19} />
            {label}
          </button>
        ))}

        <div className="sidebar-footer">
          <span className="env-line">
            <span className={`dot ${state.demoMode ? 'warn' : ''}`} aria-hidden="true" />
            {state.demoMode ? 'Demo mode on' : 'Local workspace'}
          </span>
          <span>
            {availableSources} source(s) available · <span className="mono">v{APP_VERSION}</span>
          </span>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
            Source code & docs
          </a>
          <span className="muted">Storage: {adapter.label}</span>
        </div>
      </nav>

      <div className="main">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn menu-btn"
            aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((o) => !o)}
          >
            <IconMenu />
          </button>
          <div>
            <h1>{meta.title}</h1>
            <p className="subtitle">{meta.subtitle}</p>
          </div>
          <div className="topbar-actions">
            <button
              type="button"
              className="icon-btn"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            >
              {theme === 'dark' ? <IconSun /> : <IconMoon />}
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('discover')}>
              <IconPlus /> New discovery
            </button>
          </div>
        </header>

        <main className="content" id="main">
          {state.demoMode ? (
            <div className="demo-banner" role="status">
              <strong>Demo mode:</strong>
              <span>Synthetic records are badged DEMO and are not live Facebook results.</span>
              <span className="spacer" />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setFilters((f) => ({ ...f, showDemo: true }));
                  navigate('results');
                }}
              >
                Show demo records
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => toggleDemo(false)}>
                Turn demo off
              </button>
            </div>
          ) : null}

          {view === 'overview' ? (
            <Overview
              stats={stats}
              jobs={state.jobs}
              verificationNeeded={verificationNeeded}
              demoMode={state.demoMode}
              onNewDiscovery={() => navigate('discover')}
              onOpenGroup={openGroup}
              onViewJob={(id) => {
                setSelectedJobId(id);
                navigate('history');
              }}
              onGoResults={() => navigate('results')}
            />
          ) : null}

          {view === 'discover' ? (
            <Discover
              demoMode={state.demoMode}
              demoGroupCount={demoGroupCount}
              existingCanonicals={existingCanonicals}
              savedSearches={state.savedSearches}
              preset={discoverPreset}
              onToggleDemo={toggleDemo}
              onStartImport={handleStartImport}
              onStartCsv={handleStartCsv}
              onStartDemo={handleStartDemo}
              onSeedDemo={() => {
                setState((s) => seedDemo(s));
                pushToast({ kind: 'success', text: 'Demo dataset loaded. Records are badged DEMO — synthetic, not live results.' });
              }}
              onClearDemo={() => {
                setState((s) => clearDemoData(s));
                pushToast({ kind: 'success', text: 'Demo data cleared. Real records were not touched.' });
              }}
              onSaveSearch={handleSaveSearch}
              googleConfigured={googleCfg !== null}
              serperConfigured={serperCfg !== null}
              onStartKeyword={handleStartKeyword}
              onGoSettings={() => navigate('settings')}
              onToast={pushToast}
            />
          ) : null}

          {view === 'results' ? (
            <Results
              groups={state.groups}
              evidence={state.evidence}
              collections={state.collections}
              filters={filters}
              onFiltersChange={setFilters}
              onOpenGroup={openGroup}
              onGoDiscover={() => navigate('discover')}
              onBulkPatch={(ids, patch) => setState((s) => bulkPatchGroups(s, ids, patch))}
              onDeleteGroups={(ids) => setState((s) => deleteGroups(s, ids))}
              onAddManual={handleManualAdd}
              onAddToCollection={(collectionId, ids) =>
                setState((s) => addGroupsToCollection(s, collectionId, ids))
              }
              onToast={pushToast}
              defaultPageSize={prefs.pageSize}
            />
          ) : null}

          {view === 'collections' ? (
            <Collections
              collections={state.collections}
              savedSearches={state.savedSearches}
              groups={state.groups}
              onCreateCollection={(name) => {
                const result = createCollection(stateRef.current, name);
                if (result.error) return result.error;
                setState(result.state);
                return undefined;
              }}
              onDeleteCollection={(id) => setState((s) => deleteCollection(s, id))}
              onOpenCollection={(id) => {
                setFilters((f) => ({ ...defaultResultFilters(), showDemo: f.showDemo, collectionId: id }));
                navigate('results');
              }}
              onApplySavedSearch={(search: SavedSearch) => {
                setDiscoverPreset({
                  mode: search.mode,
                  terms: search.queryTerms,
                  filters: search.filters,
                  nonce: Date.now(),
                });
                navigate('discover');
                pushToast({ kind: 'info', text: `Loaded preset “${search.name}” into Discover.` });
              }}
              onDeleteSavedSearch={(id) => setState((s) => deleteSavedSearch(s, id))}
              onOpenGroup={openGroup}
            />
          ) : null}

          {view === 'history' ? (
            <History
              jobs={state.jobs}
              selectedJobId={selectedJobId}
              onSelectJob={setSelectedJobId}
              onCancel={(id) => {
                setState((s) => cancelJob(s, id));
                pushToast({ kind: 'info', text: 'Cancellation requested for queued tasks.' });
              }}
              onRetry={(id) => {
                setState((s) => retryFailedTasks(s, id));
                pushToast({ kind: 'success', text: 'Failed tasks re-queued. Succeeded tasks were not re-run.' });
              }}
              onViewResults={handleViewResultsForJob}
              onGoDiscover={() => navigate('discover')}
            />
          ) : null}

          {view === 'sources' ? (
            <Sources
              demoMode={state.demoMode}
              sourceHealth={state.sourceHealth}
              googleConfigured={googleCfg !== null}
              serperConfigured={serperCfg !== null}
              onToggleDemo={toggleDemo}
              onGoSettings={() => navigate('settings')}
              onToast={pushToast}
            />
          ) : null}

          {view === 'settings' ? (
            <SettingsView
              theme={theme}
              onThemeChange={setTheme}
              reducedMotion={reducedMotion}
              onReducedMotionChange={setReducedMotion}
              demoMode={state.demoMode}
              onToggleDemo={toggleDemo}
              storageLabel={adapter.label}
              storagePersistent={adapter.persistent}
              prefs={prefs}
              onPrefsChange={setPrefs}
              onExportAllCsv={() => {
                downloadText(
                  `nightfinder-all-${new Date().toISOString().slice(0, 10)}.csv`,
                  groupsToCsv(state.groups, state.evidence),
                );
                pushToast({ kind: 'success', text: `Exported ${state.groups.length} group(s) to CSV.` });
              }}
              onExportBackup={() => undefined}
              backupJson={JSON.stringify(state, null, 2)}
              googleConfig={googleCfg}
              serperConfig={serperCfg}
              onSaveGoogle={(cfg) => {
                saveGoogleConfig(cfg);
                setGoogleCfg(loadGoogleConfig());
              }}
              onSaveSerper={(cfg) => {
                saveSerperConfig(cfg);
                setSerperCfg(loadSerperConfig());
              }}
              onDeleteAllData={() => {
                setState(emptyStore());
                setSelectedJobId(null);
                setDrawerGroupId(null);
                pushToast({ kind: 'success', text: 'All local data deleted.' });
              }}
              onToast={pushToast}
            />
          ) : null}
        </main>
      </div>

      {drawerGroup ? (
        <GroupDrawer
          key={drawerGroup.id}
          group={drawerGroup}
          evidence={state.evidence.filter((e) => e.groupId === drawerGroup.id)}
          observations={state.observations.filter((o) => o.groupId === drawerGroup.id)}
          collections={state.collections}
          onClose={closeDrawer}
          onPatch={(patch: GroupPatch) => setState((s) => patchGroup(s, drawerGroup.id, patch))}
          onMarkChecked={() => {
            setState((s) => markGroupChecked(s, drawerGroup.id));
            pushToast({ kind: 'success', text: 'Record marked as checked today.' });
          }}
          onAddEvidence={(input) => handleAddEvidence(drawerGroup.id, input)}
          onAddToCollection={(collectionId) =>
            setState((s) => addGroupsToCollection(s, collectionId, [drawerGroup.id]))
          }
          onToast={pushToast}
        />
      ) : null}

      <div className="toast-stack" aria-live="polite" aria-label="Notifications">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind === 'error' ? 'toast-error' : t.kind === 'success' ? 'toast-success' : ''}`} role="status">
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
