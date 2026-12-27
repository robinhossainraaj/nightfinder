# Free-tier limits

“Free” here means: no paid service is required to run this deployment.
Free tiers change — verify current numbers on the provider’s official
pricing/docs before relying on them, and never promise permanence.

## GitHub Pages (current deployment)

- **Cost**: free for public repositories.
- **Published site size**: commonly documented soft limit of 1 GB
  (this build’s `dist/` is well under 1 MB).
- **Bandwidth**: commonly documented soft limit of 100 GB/month.
- **Builds**: GitHub Actions minutes from the account plan apply
  (each push to `main` runs install + tests + build + deploy).
- **Runtime limits**: static only — no server code, no secrets, no
  persistent background worker. That is why the job engine runs in-tab and
  storage is browser-local.
- **Verify at**: <https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages>
  and the Actions billing page for your account.

## Browser local storage (the “database”)

- Typically ~5–10 MB per origin (browser-dependent), stored only on the
  user’s device/browser profile.
- Clearing site data, private-mode sessions, or quota pressure can erase
  it. The app detects unavailable storage, warns in Settings, and provides
  CSV + full JSON backup exports. Import is capped at 5,000 rows / 1 MB and
  export at 10,000 rows to stay comfortably inside limits.

## Google search providers (user’s own keys, verified Dec 2026)

- **Google Custom Search JSON API** (official docs,
  developers.google.com/custom-search/v1/overview): closed to new
  customers; pricing for **existing** customers until discontinuation on
  January 1, 2027 — 100 queries/day free, then $5 per 1,000 queries, up to
  10,000/day. A new user cannot newly enable this API; the in-app Google
  provider serves users who already have an enabled key + Search Engine ID.
- **Serper (Google results)**: official site offers 2,500 free queries with
  no credit card for new accounts; prepaid top-ups afterwards
  (e.g. $50 / 50k queries at time of writing). Verify current pricing and
  free-credit expiry in the Serper dashboard.
- Either way the key lives only in the user’s browser and their quota is
  their own; the app surfaces HTTP 429/quota responses as job warnings.

## Future server profile (not deployed)

Before selecting any of these, record: free quota and what consumes it,
whether a card is required, storage/bandwidth limits, sleep/cold-start
behavior, cron/worker support, build-minute limits, retention/deletion
policy, terms compatibility, and the exit path if the tier changes.
Candidates to evaluate at that time (verify current terms/pricing first):
a free-tier Postgres host, a static host with serverless functions for the
provider adapter, and GitHub Actions scheduled refresh within quota.
Do not move to any paid service without explicit approval.
