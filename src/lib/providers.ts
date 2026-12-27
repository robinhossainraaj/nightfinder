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

/**
 * Placeholder for a future permitted web-search provider. It is NOT configured
 * in this static build: it returns no candidates and an explicit warning
 * instead of fabricating results. To enable live keyword discovery, implement
 * this interface on a server you control using a provider whose terms permit
 * the use, keep the key server-side, and point the UI at that endpoint.
 * See docs/DATA_SOURCES.md.
 */
export const externalSearchProvider: DiscoveryProvider = {
  key: 'web-search',
  displayName: 'Web search provider',
  description: 'Keyword discovery through a permitted search API. Not configured in this build.',
  termsNote: 'Requires a server-side adapter and a provider whose terms permit this use. See docs/DATA_SOURCES.md.',
  isConfigured: () => false,
  async search() {
    return {
      candidates: [],
      warnings: [
        'Web search provider is not configured. No live keyword search was run and no results were invented. Import URLs or use demo mode instead.',
      ],
    };
  },
};

export const PROVIDERS: Record<string, DiscoveryProvider> = {
  [importProvider.key]: importProvider,
  [csvImportProvider.key]: csvImportProvider,
  [demoProvider.key]: demoProvider,
  [externalSearchProvider.key]: externalSearchProvider,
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
