# Architecture

## Shipped profile: local/static (spec Profile A)

The deployed build is a static single-page application (Vite + React +
TypeScript) hosted on GitHub Pages. It needs no server, database, or API key:

- **State**: a versioned store (`nightfinder.store.v1`) in browser local
  storage — groups, evidence, observations, jobs, saved searches,
  collections, per-source health counters. If local storage is unavailable
  (private mode / quota), an in-memory adapter is used and the UI warns that
  data will not survive reload.
- **Jobs**: a database-backed queue is replaced by an in-app engine that
  processes one task per step (`stepJob`), so progress, cancellation, and
  retry-failed-only work in a single tab. Reloading mid-job marks the job
  failed-but-retryable (`interrupted_by_reload`) instead of pretending it
  finished.
- **Routing**: hash-based views (`#/discover`, `#/results`, …) so deep links
  and refresh work under the GitHub Pages project path with a relative base.

### Why not Next.js + PostgreSQL here?

The product spec recommends Next.js App Router + PostgreSQL + a worker, and
documents it as the preferred stack. GitHub Pages cannot run API routes,
server secrets, or a persistent worker, so an SSR/server build deployed
there would either not build as a website or would ship dead API routes
pretending to work. The honest free-first choice for “a website on GitHub
that actually runs” is the static profile, with the server seams kept:

- `src/lib/providers.ts` — the spec’s `DiscoveryProvider` interface
  (`isConfigured()` + `search()`), with import / CSV / demo providers only.
- `src/lib/query.ts` — term normalization and `googleSearchUrl` /
  `googleSearchQuery` for opening plain google.com searches in a new tab
  (no API keys, no network calls).
- `src/lib/store.ts` — pure store operations (`upsertCandidate`, evidence,
  jobs) that map 1:1 onto future repository functions over Postgres tables
  (`groups`, `discovery_jobs`, `discovery_tasks`, `group_observations`,
  `approval_evidence`, `saved_searches`, `collections`, `source_runs`).

### Migration path to a hosted profile (spec Profile B/C)

1. Stand up a server (any Node host) exposing the same provider interface;
   keep provider keys in server-only env vars (never `VITE_*`).
2. Swap the localStorage adapter for API calls; keep the pure lib logic
   (normalizer, planner, filters, CSV, evidence) unchanged — it is already
   framework-free.
3. Persist jobs/tasks in Postgres and run `stepJob` in a worker; enforce
   per-IP/job rate limits server-side; add auth before storing private data
   for multiple users.
4. The UI’s source selector/power states already render “not configured”
   honestly, so enabling a real source requires no fake-data removal.

## Pipeline (unchanged from spec)

`Search Request → Query Planner → Source Adapters → Candidate Parser →
URL Normalizer → Deduplicator → Metadata Enrichment → Evidence Evaluator →
Database → Results API/UI`

In this build the “database” is the local store and the “Results API” is the
pure filter/sort module; both are designed to be lifted server-side.

## Module map

| File | Responsibility |
| --- | --- |
| `src/lib/types.ts` | Domain types, store shape, filter defaults |
| `src/lib/url.ts` | Facebook group URL validation/canonicalization, dedupe key |
| `src/lib/query.ts` | Term normalization (NFC, dedupe, caps), Google search link + scope query builders |
| `src/lib/filters.ts` | Record filtering (Unknown-safe), sorting, pagination |
| `src/lib/evidence.ts` | Evidence validation rules, status derivation, staleness |
| `src/lib/csv.ts` | Formula-safe CSV export, RFC-4180-ish import parser |
| `src/lib/providers.ts` | Provider interface + import / CSV / demo providers (no API keys or network calls) |
| `src/lib/demo-data.ts` | Synthetic fixtures (labeled, demo-only) |
| `src/lib/store.ts` | Store operations, job engine, persistence adapters, stats |
| `src/components/ui.tsx` | Shared UI: icons, badges, alerts, `ChipSelect` click-bar selector (no `<select>` dropdowns) |
| `src/components/*` | Views: Overview, Discover, Results, Detail drawer, History, Collections, Sources, Settings |
| `src/App.tsx` | Shell, hash routing, theme/prefs, engine driver, toasts |
