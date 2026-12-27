# Data sources

Every record carries `sourceKey`, `origin`, observation timestamps, and —
where a provider supplies it — the query that produced it. A source that is
not configured returns **zero candidates plus an explicit warning**; it
never fabricates results.

| Provider key | Name | Configured? | What it does |
| --- | --- | --- | --- |
| `import` | URL import | ✅ Always | Parses group URLs you paste. No network access. New records: Unknown metadata. |
| `csv-import` | CSV import | ✅ Always | Parses a CSV you supply (`url` required; optional name/description/visibility/member_count/…). Invalid rows are reported. |
| `manual` | Manual entry | ✅ Always | Single-group form + “mark checked” + evidence notes. Everything you record is dated and labeled manual. |
| `demo` | Demo fixtures | ⚠️ Only when demo mode is ON | Synthetic fixtures (`Demo · …` names, `demo=true`). For trying the workflow only. |
| `web-search` | Web search provider | ❌ Not configured | Placeholder for a future permitted search API. Returns no candidates. |

## Adding a real keyword source

Live Facebook-group keyword search today requires a third-party search API
whose **current** terms explicitly permit automated searching for this use.
Free tiers, quotas, and key requirements change often — verify on the
provider’s official docs before building, and record the quota in
`docs/FREE_TIER_LIMITS.md`.

Checklist:

1. Choose a provider whose terms permit the intended automated use. Do not
   scrape search-engine result pages if the provider prohibits it, and do
   not rotate IPs/accounts/keys to evade limits.
2. Implement `DiscoveryProvider` **on a server you control** (this static
   site cannot hold secrets). Keep the key in a server-only environment
   variable — never `VITE_`-prefixed, never in this repo.
3. Map provider results to `CandidateGroup` (original URL, snippet,
   `sourceResultId` when available). The engine normalizes, deduplicates,
   and stamps observations; unknown fields stay `null`/`unknown`.
4. Honor timeouts, `Retry-After`, and provider quotas with backoff. Log
   request IDs and counts only — never keys or authorization headers.
5. Flip `isConfigured()` to reflect real server configuration and update the
   Sources screen copy. The Discover keyword tab enables itself once a
   configured provider exists (the engine already handles
   `completed` / `completed_with_warnings` / `failed` per task).

What a search result can and cannot prove: a matching web result is
discovery evidence at a point in time. It does not prove current visibility
beyond what the source states, exact member counts, or any approval
setting. Visibility/approval remain `Unknown` until a source or a person
records direct evidence.

## Metadata honesty rules

- `memberCount: null` + `memberCountType: 'unknown'` when unavailable —
  never `0`. Approximate counts are labeled approximate (`≈` in UI).
- `visibility: 'unknown'` until actually observed/reported by a source.
- Approval (`membership` / `post`) derives only from evidence records;
  see `src/lib/evidence.ts` for the “verified” bar.
