import { LIMITS } from './config';

const ALLOWED_HOSTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'web.facebook.com',
]);

/** Numeric group id or vanity slug: letters, digits, dots, underscores, hyphens. */
const GROUP_SEGMENT = /^[A-Za-z0-9._-]+$/;

export type UrlErrorCode =
  | 'empty'
  | 'too_long'
  | 'malformed'
  | 'not_https'
  | 'unexpected_host'
  | 'credentials_present'
  | 'not_a_group_path'
  | 'invalid_group_segment';

export type NormalizedGroupUrl =
  | { ok: true; canonicalUrl: string; groupKey: string; segment: string }
  | { ok: false; error: UrlErrorCode };

const MESSAGES: Record<UrlErrorCode, string> = {
  empty: 'URL is empty.',
  too_long: 'URL is longer than the allowed maximum.',
  malformed: 'URL could not be parsed.',
  not_https: 'Only https:// Facebook group URLs are accepted.',
  unexpected_host: 'Host is not an allowed Facebook host.',
  credentials_present: 'URLs with embedded credentials are rejected.',
  not_a_group_path: 'Path does not point to a Facebook group.',
  invalid_group_segment: 'Group identifier in the path is invalid.',
};

export const urlErrorMessage = (code: UrlErrorCode): string => MESSAGES[code];

/**
 * Validate and canonicalize a Facebook group URL.
 * Strips query strings, fragments (tracking parameters included) and trailing
 * paths after /groups/<segment>/. The segment is lower-cased in the canonical
 * form because Facebook vanity names are case-insensitive and unique — this is
 * the deduplication key. The caller's original string is stored separately.
 */
export function normalizeGroupUrl(raw: string): NormalizedGroupUrl {
  const input = raw.trim();
  if (!input) return { ok: false, error: 'empty' };
  if (input.length > LIMITS.MAX_URL_LENGTH) return { ok: false, error: 'too_long' };

  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return { ok: false, error: 'malformed' };
  }
  if (parsed.protocol !== 'https:') return { ok: false, error: 'not_https' };
  if (parsed.username || parsed.password) return { ok: false, error: 'credentials_present' };
  if (parsed.port && parsed.port !== '443') return { ok: false, error: 'unexpected_host' };

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) return { ok: false, error: 'unexpected_host' };

  const segments = parsed.pathname.split('/').filter((s) => s.length > 0);
  if (segments[0] !== 'groups' || segments.length < 2) {
    return { ok: false, error: 'not_a_group_path' };
  }
  const rawSegment = segments[1] ?? '';
  let segment: string;
  try {
    segment = decodeURIComponent(rawSegment);
  } catch {
    return { ok: false, error: 'invalid_group_segment' };
  }
  if (!GROUP_SEGMENT.test(segment)) return { ok: false, error: 'invalid_group_segment' };

  const key = segment.toLowerCase();
  return {
    ok: true,
    canonicalUrl: `https://www.facebook.com/groups/${key}/`,
    groupKey: key,
    segment: key,
  };
}

/** Deterministic short hash of a canonical URL, for display/stable fallback IDs. */
export function hashString(input: string): string {
  let h1 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0');
}

/**
 * Validate a user-supplied evidence/source link. The app never fetches these
 * URLs server-side (static build), so any https host is renderable as a link;
 * credentials and non-https schemes are rejected.
 */
export function isSafeHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch {
    return false;
  }
}

/**
 * Split pasted text into candidate URL tokens (whitespace/comma separated),
 * validate each, and return accepted canonical URLs plus per-token errors.
 */
export function parsePastedGroupUrls(text: string): {
  accepted: { original: string; canonicalUrl: string; segment: string }[];
  rejected: { token: string; error: UrlErrorCode }[];
} {
  const tokens = text.split(/[\s,;]+/).map((t) => t.trim()).filter(Boolean);
  const accepted: NormalizedGroupUrl[] = [];
  const result: ReturnType<typeof parsePastedGroupUrls> = { accepted: [], rejected: [] };
  const seen = new Set<string>();
  for (const token of tokens) {
    const n = normalizeGroupUrl(token);
    if (!n.ok) {
      result.rejected.push({ token, error: n.error });
      continue;
    }
    if (seen.has(n.canonicalUrl)) continue;
    seen.add(n.canonicalUrl);
    accepted.push(n);
    result.accepted.push({ original: token, canonicalUrl: n.canonicalUrl, segment: n.segment });
  }
  void accepted;
  return result;
}
