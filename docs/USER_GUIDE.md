# User guide

## 1. Import groups you already found

**Discover → Import URLs**

- Paste one `https://www.facebook.com/groups/…` URL per line (commas work
  too). Tracking parameters are stripped; the original URL is kept.
- Or upload/paste a CSV with a required `url` column (optional: `name`,
  `description`, `visibility`, `member_count`, `member_count_type`,
  `category`, `language`, `country_or_region`). You’ll see a preview —
  new vs. duplicate rows and per-row errors — before anything is imported.
- New records start with **Unknown** member count, visibility, and approval.
  That’s honest, not broken: import cannot know those fields.

## 2. Run and watch jobs

Starting an import (or demo discovery) opens **Scan history**. Progress,
per-source counts, warnings, and safe error codes update as tasks finish.
You can cancel a running job; already-saved work is kept. If a job finishes
with warnings or failures, **Retry failed tasks only** re-runs just the
failed tasks. Reloading mid-job marks it failed-but-retryable.

## 3. Filter the database

**Group database** filters:

- *Public only* (default on) hides non-public records **including Unknown
  visibility**. Turn on *Include unknown visibility* to review imports you
  haven’t observed yet.
- *Member range* never treats Unknown as 0. Toggle *Include unknown counts*
  to keep Unknown-count records in a ranged view; *Exact counts only*
  excludes approximate (`≈`) counts.
- *Approval evidence*, *Activity* (recent ≤30 days vs. stale/never),
  country/language text, tag, collection, and discovery date range combine
  freely. Active filters appear as removable chips.

Select rows for bulk actions: export selected CSV, bookmark, mark reviewed,
add a tag, add to a collection, or delete (with confirmation). Bulk actions
only change your local records.

## 4. Verify approval (evidence)

Open a group’s details (“i” button). Membership approval and post approval
are tracked separately. Use **Add verification evidence** to record what you
actually observed: type (e.g. “directly observed setting”), outcome,
confidence, date checked, optional source URL and recheck date, and a note.

- **Verified** = direct observation of the setting + high confidence +
  a note of ≥20 characters. Anything weaker must be *Likely* or *Unknown*.
- Evidence older than 90 days (or past its recheck date) shows as **stale**.
- **Mark checked now** dates your check without claiming any setting.

## 5. Demo mode

Settings → *Demo mode*, or the Demo tab in Discover. Demo records are
synthetic fixtures: badged `DEMO`, hidden from results by default, and
removable via *Clear demo data* without touching real records. Use demo
mode to learn filters/jobs risk-free.

## 6. Search on Google (no API key)

**Discover → Search**

1. Type keywords, one per line.
2. Pick **Facebook groups** (`site:facebook.com/groups`) or **Whole web**.
3. Click a search result link — it opens google.com in a new tab. No API
   key, no account, and the app never fetches Google for you.
4. On Google, open the groups you want, copy their links, then paste them
   in **Discover → Import** to save them. Records start with Unknown member
   counts, visibility, and approval until you supply evidence.

You can save a search (name + optional filters) and reuse it from
Collections later. Filters saved with a search or import apply in the
Database view.

## 7. Back up and delete

Settings → *Export all groups (CSV)* or *Export full backup (JSON)*.
*Delete all data* permanently removes everything stored in this browser —
export first; there is no undo and no server copy.
