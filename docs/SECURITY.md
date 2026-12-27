# Security notes

## Posture of this deployment

Static site + browser-local storage. There are no servers, accounts,
sessions, cookies, or API keys in the shipped build, which removes whole
classes of risk — and sets clear limits: data is only as private as the
device/browser, and there is no multi-user access control.

## Implemented controls

- **No secrets in the client**: `.env.example` contains only commented,
  placeholder server-variable names. Never prefix a secret with `VITE_`.
- **URL safety**: imports accept only `https://` Facebook group URLs on
  allowlisted hosts; credentials, non-default ports, other schemes
  (`javascript:`, `data:`, …), and non-group paths are rejected. External
  links use `target="_blank" rel="noopener noreferrer"`.
- **No SSRF surface**: the app never fetches user-supplied URLs. Evidence
  source links are validated as credential-free `https://` links and only
  rendered as anchors.
- **Input bounds**: term count/length, URL length, import rows/chars,
  export rows, note/tag lengths, and member-range validation are enforced
  in the pure lib and covered by tests.
- **CSV safety**: export escapes spreadsheet formula triggers
  (`= + - @`, tab/CR) and quotes per CSV rules; import validates every row
  and reports errors instead of coercing values.
- **XSS**: all user/provider text is rendered as React text nodes (no
  `dangerouslySetInnerHTML`); descriptions/snippets are plain text.
- **Evidence integrity**: “verified” status requires direct observed-setting
  evidence, high confidence, and a substantive note — enforced in
  `src/lib/evidence.ts` and re-checked in the store layer.
- **Demo isolation**: synthetic records carry `demo=true`, a `DEMO` badge,
  and `is_demo=1` in exports; they are excluded from results by default.

## Known limitations / residual risks

- **Single-user local data**: anyone with access to this browser profile
  can read/export/delete the data. Do not store sensitive research on a
  shared device. Add authentication/authorization before any multi-user
  or public deployment with private data.
- **No transport server**: GitHub Pages serves over HTTPS, but there is no
  server-side rate limiting because there is no server. Job creation is
  bounded locally (caps above); a hostile client only harms its own tab.
- **Backup files**: JSON backups contain everything, unencrypted. Treat
  downloaded backups/exports as sensitive files.
- **Provider keys (future)**: if a server adapter is added, rotate any key
  that was ever committed, keep keys server-side only, and never log
  authorization headers.

## Reporting

Open a private security advisory on the GitHub repository, or an issue
(without exploit details) if the concern is minor.
