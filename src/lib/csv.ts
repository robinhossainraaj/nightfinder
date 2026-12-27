import type { EvidenceRecord, GroupRecord, MemberCountType, Visibility } from './types';
import { LIMITS } from './config';
import { normalizeGroupUrl } from './url';

/**
 * Spreadsheet formula-injection defense: a cell starting with =, +, -, @, tab
 * or carriage return gets a leading apostrophe so spreadsheet apps treat it
 * as text. Standard quoting is applied on top when needed.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

const row = (cells: (string | number | null | undefined)[]) => cells.map(escapeCsvCell).join(',');

export const EXPORT_HEADERS = [
  'name',
  'canonical_url',
  'original_url',
  'visibility',
  'member_count',
  'member_count_type',
  'member_count_observed_at',
  'membership_approval_status',
  'post_approval_status',
  'approval_evidence_note',
  'category',
  'language',
  'country_or_region',
  'source_key',
  'origin',
  'is_demo',
  'first_discovered_at',
  'last_checked_at',
  'last_seen_at',
  'tags',
  'bookmarked',
  'reviewed',
  'notes',
] as const;

export function groupsToCsv(groups: GroupRecord[], evidence: EvidenceRecord[]): string {
  const lines: string[] = [EXPORT_HEADERS.join(',')];
  const limited = groups.slice(0, LIMITS.MAX_EXPORT_ROWS);
  for (const g of limited) {
    const latest = evidence
      .filter((e) => e.groupId === g.id)
      .sort((a, b) => b.checkedAt.localeCompare(a.checkedAt))[0];
    lines.push(
      row([
        g.name,
        g.canonicalUrl,
        g.originalUrl,
        g.visibility,
        g.memberCount,
        g.memberCountType,
        g.memberCountObservedAt,
        g.membershipApproval,
        g.postApproval,
        latest?.evidenceNote ?? '',
        g.category,
        g.language,
        g.countryOrRegion,
        g.sourceKey,
        g.origin,
        g.demo ? '1' : '0',
        g.firstDiscoveredAt,
        g.lastCheckedAt,
        g.lastSeenAt,
        g.tags.join(';'),
        g.bookmarked ? '1' : '0',
        g.reviewed ? '1' : '0',
        g.notes,
      ]),
    );
  }
  return lines.join('\n');
}

/** Minimal RFC-4180-style parser: quoted fields, doubled quotes, CRLF/LF. */
export function parseCsvText(text: string): string[][] {
  const rows: string[][] = [];
  let cur: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  const pushField = () => {
    cur.push(field);
    field = '';
  };
  const pushRow = () => {
    pushField();
    rows.push(cur);
    cur = [];
  };
  while (i < text.length) {
    const ch = text[i] ?? '';
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }
    if (ch === '"') {
      inQuotes = field.length === 0;
      if (inQuotes) {
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }
    if (ch === ',') {
      pushField();
      i++;
      continue;
    }
    if (ch === '\r') {
      i++;
      continue;
    }
    if (ch === '\n') {
      pushRow();
      i++;
      continue;
    }
    field += ch;
    i++;
  }
  if (field.length > 0 || cur.length > 0) pushRow();
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

export interface ImportRow {
  line: number;
  originalUrl: string;
  canonicalUrl: string;
  name: string | null;
  description: string | null;
  visibility: Visibility;
  memberCount: number | null;
  memberCountType: MemberCountType;
  category: string | null;
  language: string | null;
  countryOrRegion: string | null;
}

export interface ImportParseResult {
  rows: ImportRow[];
  errors: { line: number; message: string }[];
  truncated: boolean;
}

const VISIBILITIES: Visibility[] = ['public', 'private', 'unknown'];
const MEMBER_TYPES: MemberCountType[] = ['exact', 'approximate', 'unknown'];

function colIndex(headers: string[], names: string[]): number {
  const wanted = names.map((n) => n.toLowerCase());
  return headers.findIndex((h) => wanted.includes(h.trim().toLowerCase()));
}

/**
 * Parse an import CSV. Requires a URL column (`url`, `group_url` or
 * `canonical_url`). Unknown/invalid optional values stay null/unknown —
 * never coerced to 0 or false. Bounded by LIMITS.MAX_IMPORT_ROWS.
 */
export function parseImportCsv(text: string): ImportParseResult {
  const errors: { line: number; message: string }[] = [];
  const rows: ImportRow[] = [];
  if (text.length > LIMITS.MAX_IMPORT_CHARS) {
    return { rows: [], errors: [{ line: 0, message: 'File is larger than the import limit (1 MB).' }], truncated: true };
  }
  const parsed = parseCsvText(text);
  if (parsed.length === 0) {
    return { rows: [], errors: [{ line: 0, message: 'CSV is empty.' }], truncated: false };
  }
  const headers = parsed[0] ?? [];
  const urlCol = colIndex(headers, ['url', 'group_url', 'canonical_url', 'canonicalUrl']);
  if (urlCol < 0) {
    return {
      rows: [],
      errors: [{ line: 1, message: 'CSV needs a url, group_url or canonical_url column.' }],
      truncated: false,
    };
  }
  const nameCol = colIndex(headers, ['name', 'group_name']);
  const descCol = colIndex(headers, ['description', 'snippet']);
  const visCol = colIndex(headers, ['visibility']);
  const countCol = colIndex(headers, ['member_count', 'members']);
  const typeCol = colIndex(headers, ['member_count_type']);
  const catCol = colIndex(headers, ['category']);
  const langCol = colIndex(headers, ['language']);
  const countryCol = colIndex(headers, ['country_or_region', 'country', 'region']);

  const trimmed = (r: string[], c: number) => (c >= 0 ? (r[c] ?? '').trim() : '');

  let truncated = false;
  for (let idx = 1; idx < parsed.length; idx++) {
    const line = idx + 1;
    if (rows.length + errors.length >= LIMITS.MAX_IMPORT_ROWS) {
      truncated = true;
      break;
    }
    const r = parsed[idx] ?? [];
    const rawUrl = trimmed(r, urlCol);
    const n = normalizeGroupUrl(rawUrl);
    if (!n.ok) {
      errors.push({ line, message: `Line ${line}: invalid group URL (${n.error}).` });
      continue;
    }
    const countRaw = trimmed(r, countCol);
    let memberCount: number | null = null;
    if (countRaw) {
      const parsedCount = Number(countRaw.replace(/,/g, ''));
      if (Number.isInteger(parsedCount) && parsedCount >= 0) memberCount = parsedCount;
      else errors.push({ line, message: `Line ${line}: member_count is not a non-negative integer; stored as unknown.` });
    }
    const visRaw = trimmed(r, visCol).toLowerCase();
    const visibility: Visibility = (VISIBILITIES as string[]).includes(visRaw) ? (visRaw as Visibility) : 'unknown';
    const typeRaw = trimmed(r, typeCol).toLowerCase();
    const memberCountType: MemberCountType =
      memberCount === null
        ? 'unknown'
        : (MEMBER_TYPES as string[]).includes(typeRaw) && typeRaw !== 'unknown'
          ? (typeRaw as MemberCountType)
          : 'approximate';
    const orNull = (v: string) => (v ? v : null);
    rows.push({
      line,
      originalUrl: rawUrl,
      canonicalUrl: n.canonicalUrl,
      name: orNull(trimmed(r, nameCol)),
      description: orNull(trimmed(r, descCol)),
      visibility,
      memberCount,
      memberCountType,
      category: orNull(trimmed(r, catCol)),
      language: orNull(trimmed(r, langCol)),
      countryOrRegion: orNull(trimmed(r, countryCol)),
    });
  }
  return { rows, errors, truncated };
}
