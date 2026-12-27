# NIGHTFINDER

Facebook public group discovery workspace: import group URLs, deduplicate them,
filter a persistent local database, export CSV, and track approval evidence
honestly — `Unknown` stays `Unknown` until real evidence exists.

> **Honest scope of this build (Stage 1, local/static profile)**
>
> - ✅ Working without any API key: URL import, CSV import with duplicate
>   preview, manual entry, dedupe, filters (visibility / member range /
>   approval / activity), evidence recording, collections, saved searches,
>   job history with cancel/retry, CSV export.
> - ✅ Demo mode with synthetic, visibly badged records (`Demo · …`, `DEMO`
>   badge, `is_demo=1` in exports). Demo records never mix into real results
>   unless you turn on “Show demo records”.
> - ✅ Search uses plain **Google search** (google.com) — no API keys, no
>   provider accounts, no server. Type keywords, pick “Facebook groups”
>   (`site:facebook.com/groups`) or “Whole web”, and click a search to open it
>   on google.com in a new tab. Paste the group links you find into Import.
>   See [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).
> - ⚠️ Data lives in your browser’s local storage on this device. There is no
>   server database, account, or sync in the static deployment. Export CSV /
>   JSON backups from Settings.

## Quick start

Requires Node.js ≥ 20 and pnpm.

```bash
pnpm install
pnpm dev        # local development server
pnpm test       # unit + integration tests (Vitest)
pnpm build      # typecheck + production build into dist/
pnpm preview    # serve the production build locally
```

## Website (GitHub Pages)

This repository deploys itself: pushing to `main` runs
`.github/workflows/deploy.yml`, which installs, tests, builds, and publishes
`dist/` to GitHub Pages.

Live site: <https://robinhossainraaj.github.io/nightfinder/>

## What it does

1. **Search on Google** — type keywords, choose Facebook groups or whole web,
   and open the prepared query on google.com in a new tab. No API key is
   needed and the app never fetches or scrapes Google itself.
2. **Import** group URLs found on Google (pasted, CSV file, or one-by-one
   manual entry). URLs are validated (`https://www.facebook.com/groups/…`
   only), tracking parameters stripped, and deduplicated by canonical URL.
3. **Discovery jobs** process imports (and optional demo discovery) one task
   at a time with progress counters, per-source results, warnings, cancel,
   and retry-failed-tasks-only.
4. **Database view** filters/sorts/paginates saved records: public-only
   (excluding Unknown visibility by default), member-count ranges that never
   treat Unknown as 0, approval-evidence status, activity freshness,
   country/language text, tags, collections, and date range.
5. **Approval evidence** is separate from visibility, and membership vs. post
   approval are separate fields. Status changes only from recorded evidence
   with source, date, and confidence; stale evidence is visibly flagged.
   “Verified” requires direct observation of the setting + high confidence +
   a substantive note.
6. **Exports** produce formula-injection-safe CSV (cells starting with
   `= + - @` are neutralized) with source, origin, checked dates, and
   evidence notes.

## What it deliberately does not do

- No Facebook login, scraping, cookie/session use, CAPTCHA or rate-limit
  bypass, private-group access, automated joining/posting/messaging.
- No invented member counts, visibility, approval states, or search results.
- No server-side fetching of user URLs (no SSRF surface in the static build).

## Architecture

Vite + React + TypeScript static SPA. Pure logic lives in `src/lib/`
(URL normalization, Google search link builder, filters, CSV, evidence rules,
import/demo providers, job engine, localStorage store) so it is
unit-testable without a browser. Every selector uses click-bar chips instead
of native dropdowns. The provider interface (`DiscoveryProvider`) is the
seam where a future server-side search adapter plugs in without UI rewrites.

The source spec suggested Next.js + PostgreSQL + a worker. For a free,
keyless GitHub Pages deployment that genuinely runs today, this build uses
the spec’s **Profile A (local development)** as the shipped product — see
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the migration path.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — pipeline, modules, future server profile
- [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) — providers, status, how to add a permitted live source
- [docs/FREE_TIER_LIMITS.md](docs/FREE_TIER_LIMITS.md) — GitHub Pages free-tier notes and limits to verify
- [docs/SECURITY.md](docs/SECURITY.md) — threat notes and implemented controls
- [docs/USER_GUIDE.md](docs/USER_GUIDE.md) — workflows

## Development

```bash
pnpm test       # 56 tests: URL/query/filter/CSV/evidence units + engine integration
pnpm build      # tsc --noEmit && vite build
```

Key rules when contributing: never fabricate group metadata; keep `null`
distinct from `0`; label synthetic data; validate at boundaries; add tests
for filter/CSV/evidence logic changes.
