import type { Confidence, MemberCountType, Visibility } from './types';
import { parsePastedGroupUrls } from './url';
import { parseImportCsv } from './csv';
import { DEMO_FIXTURES } from './demo-data';

export type { Confidence, MemberCountType, Visibility };

export interface CandidateGroup {
  name?: string | null;
  /** Original URL as supplied by the source; the engine normalizes it. */
  url: string;
  snippet?: string | null;
  sourceKey: string;
  sourceResultId?: string | null;
  observedAt: string;
  visibility?: Visibility;
  memberCount?: number | null;
  memberCountType?: MemberCountType;
  category?: string | null;
  language?: string | null;
  countryOrRegion?: string | null;
  demo?: boolean;
}

export interface ProviderSearchRequest {
  query: string;
  limit: number;
  locale?: string;
}

export interface ProviderSearchResult {
  candidates: CandidateGroup[];
  warnings: string[];
}

export interface DiscoveryProvider {
  key: string;
  displayName: string;
  description: string;
  termsNote: string;
  isConfigured(): boolean;
  search(request: ProviderSearchRequest): Promise<ProviderSearchResult>;
}

const nowIso = () => new Date().toISOString();

/** Always-available provider: pasted group URLs. No network, no API key. */
export const importProvider: DiscoveryProvider = {
  key: 'import',
  displayName: 'URL import',
  description: 'Imports group URLs you paste yourself. Creates records with Unknown metadata unless you supply more later.',
  termsNote: 'Uses only URLs you provide. No Facebook access is performed.',
  isConfigured: () => true,
  async search(request) {
    const { accepted, rejected } = parsePastedGroupUrls(request.query);
    const warnings: string[] = [];
    if (rejected.length > 0) {
      warnings.push(`${rejected.length} pasted URL(s) were rejected as invalid or unsafe.`);
    }
    return {
      candidates: accepted.slice(0, request.limit).map((a) => ({
        url: a.original,
        sourceKey: 'import',
        observedAt: nowIso(),
      })),
      warnings,
    };
  },
};

/** Always-available provider: CSV file content supplied by the user. */
export const csvImportProvider: DiscoveryProvider = {
  key: 'csv-import',
  displayName: 'CSV import',
  description: 'Imports a CSV you supply (url column required). Invalid rows are reported, never silently coerced.',
  termsNote: 'Uses only the file you upload. No network access is performed.',
  isConfigured: () => true,
  async search(request) {
    const parsed = parseImportCsv(request.query);
    const warnings = parsed.errors.map((e) => e.message);
    if (parsed.truncated) warnings.push('Import was truncated at the maximum row limit.');
    return {
      candidates: parsed.rows.slice(0, request.limit).map((r) => ({
        name: r.name,
        url: r.originalUrl,
        snippet: r.description,
        sourceKey: 'csv-import',
        observedAt: nowIso(),
        visibility: r.visibility,
        memberCount: r.memberCount,
        memberCountType: r.memberCountType,
        category: r.category,
        language: r.language,
        countryOrRegion: r.countryOrRegion,
      })),
      warnings,
    };
  },
};

/** Demo fixture provider: synthetic data, enabled only in demo mode. */
export const demoProvider: DiscoveryProvider = {
  key: 'demo',
  displayName: 'Demo fixtures (synthetic)',
  description: 'Returns clearly labeled synthetic demo records for trying the workflow. Not live Facebook data.',
  termsNote: 'Demo mode only. Enable it explicitly; records are badged DEMO everywhere.',
  isConfigured: () => true,
  async search(request) {
    const tokens = request.query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    const stamp = (daysAgo: number) => new Date(Date.now() - daysAgo * 24 * 3600 * 1000).toISOString();
    const matched = DEMO_FIXTURES.filter((f) => {
      if (tokens.length === 0) return true;
      const hay = `${f.name} ${f.snippet ?? ''} ${f.category ?? ''} ${f.language ?? ''} ${f.countryOrRegion ?? ''}`.toLowerCase();
      return tokens.some((t) => hay.includes(t));
    });
    return {
      candidates: matched.slice(0, request.limit).map((f) => ({
        name: f.name,
        url: f.url,
        snippet: f.snippet,
        sourceKey: 'demo',
        observedAt: stamp(f.daysAgo),
        visibility: f.visibility,
        memberCount: f.memberCount,
        memberCountType: f.memberCountType,
        category: f.category,
        language: f.language,
        countryOrRegion: f.countryOrRegion,
        demo: true,
      })),
      warnings: ['Demo mode: these records are synthetic and are not live Facebook results.'],
    };
  },
};

/* ------------------------------------------------------------------ */
/* Bring-your-own-key search providers (Google).                        */
/* Keys are entered by the user in Settings and stored ONLY in their   */
/* own browser local storage — never in this repo, never in the bundle, */
/* never in JSON backups. Requests go directly from the browser to     */
/* the provider. Without a key the provider is simply not configured   */
/* and returns no candidates plus an explicit warning.                 */
/* ------------------------------------------------------------------ */

export interface GoogleConfig {
  apiKey: string;
  cx: string;
}

export interface SerperConfig {
  apiKey: string;
}

export const GOOGLE_STORAGE_KEY = 'nightfinder.google';
export const SERPER_STORAGE_KEY = 'nightfinder.serper';

function readStoredJson<T>(key: string): T | null {
  try {
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    if (!ls) return null;
    const raw = ls.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeStoredJson(key: string, value: unknown): void {
  try {
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    if (!ls) return;
    if (value === null) ls.removeItem(key);
    else ls.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode / quota: config simply will not persist */
  }
}

export function loadGoogleConfig(): GoogleConfig | null {
  const parsed = readStoredJson<GoogleConfig>(GOOGLE_STORAGE_KEY);
  if (!parsed || typeof parsed.apiKey !== 'string' || typeof parsed.cx !== 'string') return null;
  if (!parsed.apiKey.trim() || !parsed.cx.trim()) return null;
  return { apiKey: parsed.apiKey.trim(), cx: parsed.cx.trim() };
}

export function saveGoogleConfig(config: GoogleConfig | null): void {
  writeStoredJson(GOOGLE_STORAGE_KEY, config ? { apiKey: config.apiKey.trim(), cx: config.cx.trim() } : null);
}

export function loadSerperConfig(): SerperConfig | null {
  const parsed = readStoredJson<SerperConfig>(SERPER_STORAGE_KEY);
  if (!parsed || typeof parsed.apiKey !== 'string' || !parsed.apiKey.trim()) return null;
  return { apiKey: parsed.apiKey.trim() };
}

export function saveSerperConfig(config: SerperConfig | null): void {
  writeStoredJson(SERPER_STORAGE_KEY, config ? { apiKey: config.apiKey.trim() } : null);
}

export type FetchFn = (
  url: string,
  init?: RequestInit,
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

const defaultFetch: FetchFn = (url, init) => fetch(url, init);

function withTimeoutSignal(ms: number): { signal: AbortSignal; done: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, done: () => clearTimeout(timer) };
}

export interface GoogleProviderDeps {
  getConfig?: () => GoogleConfig | null;
  fetchFn?: FetchFn;
}

/**
 * Official Google Custom Search JSON API (Programmable Search Engine).
 * NOTE (verified against Google's official overview, Dec 2026): this API is
 * closed to NEW customers and existing customers only until its
 * discontinuation on January 1, 2027 (100 free queries/day, then $5/1,000
 * up to 10k/day). It works today only with an already-enabled API key + cx.
 */
export function createGoogleProvider(deps: GoogleProviderDeps = {}): DiscoveryProvider {
  const getConfig = deps.getConfig ?? loadGoogleConfig;
  const fetchFn = deps.fetchFn ?? defaultFetch;
  return {
    key: 'google',
    displayName: 'Google Programmable Search',
    description:
      'Official Google Custom Search JSON API. Requires your own Google API key + Programmable Search Engine ID (cx), added in Settings. Google has closed this API to new customers — existing customers only until January 1, 2027.',
    termsNote:
      'Google official pricing for existing customers: 100 queries/day free, then $5 per 1,000 (max 10,000/day). Verify current terms at developers.google.com/custom-search.',
    isConfigured: () => getConfig() !== null,
    async search(request) {
      const config = getConfig();
      if (!config) {
        return {
          candidates: [],
          warnings: [
            'Google provider is not configured. Add your Google API key and Search Engine ID in Settings. No live search was run and no results were invented.',
          ],
        };
      }
      const warnings: string[] = [];
      const candidates: CandidateGroup[] = [];
      const pages = [1, 11, 21];
      for (const start of pages) {
        if (candidates.length >= request.limit) break;
        const url = new URL('https://www.googleapis.com/customsearch/v1');
        url.searchParams.set('key', config.apiKey);
        url.searchParams.set('cx', config.cx);
        url.searchParams.set('q', request.query);
        url.searchParams.set('num', '10');
        url.searchParams.set('start', String(start));
        const { signal, done } = withTimeoutSignal(12_000);
        try {
          const res = await fetchFn(url.toString(), { signal });
          if (!res.ok) {
            warnings.push(
              res.status === 429
                ? 'Google API quota/rate limit reached (HTTP 429). Wait for the daily reset or check your Google Cloud quota.'
                : `Google API request failed with HTTP ${res.status}. Check the API key, Search Engine ID, and that the Custom Search API is enabled.`,
            );
            break;
          }
          const data = (await res.json()) as {
            items?: { title?: string; link?: string; snippet?: string; cacheId?: string }[];
          };
          const items = Array.isArray(data.items) ? data.items : [];
          for (const item of items) {
            if (!item.link) continue;
            candidates.push({
              name: item.title?.trim() ? item.title.trim() : null,
              url: item.link,
              snippet: item.snippet ?? null,
              sourceKey: 'google',
              sourceResultId: item.cacheId ?? null,
              observedAt: nowIso(),
            });
          }
          if (items.length < 10) break;
        } catch {
          warnings.push('Google request failed (network error or timeout). No results were invented for this query.');
          break;
        } finally {
          done();
        }
      }
      return { candidates: candidates.slice(0, request.limit), warnings };
    },
  };
}

/**
 * Google results via Serper.dev (third-party SERP API). Per Serper's official
 * site (verified Dec 2026): 2,500 free queries, no credit card required;
 * prepaid top-ups afterwards. Requires the user's own API key (Settings).
 */
export function createSerperProvider(
  deps: { getConfig?: () => SerperConfig | null; fetchFn?: FetchFn } = {},
): DiscoveryProvider {
  const getConfig = deps.getConfig ?? loadSerperConfig;
  const fetchFn = deps.fetchFn ?? defaultFetch;
  return {
    key: 'serper',
    displayName: 'Google results via Serper',
    description:
      'Live Google search results through the Serper API. Requires your own Serper API key, added in Settings — new accounts get 2,500 free queries with no credit card (per serper.dev).',
    termsNote: 'Serper prepaid top-ups after free queries (see serper.dev). Your key is sent only to serper.dev, directly from your browser.',
    isConfigured: () => getConfig() !== null,
    async search(request) {
      const config = getConfig();
      if (!config) {
        return {
          candidates: [],
          warnings: [
            'Serper provider is not configured. Add your Serper API key in Settings. No live search was run and no results were invented.',
          ],
        };
      }
      const { signal, done } = withTimeoutSignal(12_000);
      try {
        const res = await fetchFn('https://google.serper.dev/search', {
          method: 'POST',
          signal,
          headers: {
            'X-API-KEY': config.apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ q: request.query, num: Math.min(Math.max(request.limit, 1), 100) }),
        });
        if (!res.ok) {
          const warning =
            res.status === 429
              ? 'Serper quota/rate limit reached (HTTP 429) — free queries or credits may be exhausted. Check your Serper dashboard.'
              : res.status === 401 || res.status === 403
                ? `Serper rejected the API key (HTTP ${res.status}). Copy a fresh key from your Serper dashboard into Settings.`
                : `Serper request failed with HTTP ${res.status}.`;
          return { candidates: [], warnings: [warning] };
        }
        const data = (await res.json()) as {
          organic?: { title?: string; link?: string; snippet?: string }[];
        };
        const organic = Array.isArray(data.organic) ? data.organic : [];
        return {
          candidates: organic
            .filter((item) => Boolean(item.link))
            .map((item) => ({
              name: item.title?.trim() ? item.title.trim() : null,
              url: item.link as string,
              snippet: item.snippet ?? null,
              sourceKey: 'serper',
              observedAt: nowIso(),
            }))
            .slice(0, request.limit),
          warnings: [],
        };
      } catch {
        return {
          candidates: [],
          warnings: ['Serper request failed (network error, timeout, or browser CORS block). No results were invented for this query.'],
        };
      } finally {
        done();
      }
    },
  };
}

export const googleSearchProvider: DiscoveryProvider = createGoogleProvider();
export const serperSearchProvider: DiscoveryProvider = createSerperProvider();

export const PROVIDERS: Record<string, DiscoveryProvider> = {
  [importProvider.key]: importProvider,
  [csvImportProvider.key]: csvImportProvider,
  [demoProvider.key]: demoProvider,
  [googleSearchProvider.key]: googleSearchProvider,
  [serperSearchProvider.key]: serperSearchProvider,
};

export const providerList = (): DiscoveryProvider[] => Object.values(PROVIDERS);

/** Providers the UI may offer for a new job right now. */
export function configuredProviders(demoMode: boolean): DiscoveryProvider[] {
  return providerList().filter((p) => {
    if (!p.isConfigured()) return false;
    if (p.key === 'demo') return demoMode;
    if (p.key === 'csv-import') return false; // entered via CSV import controls, not the job source list
    return true;
  });
}
