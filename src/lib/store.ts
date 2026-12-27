import type {
  ApprovalType,
  Collection,
  Confidence,
  DiscoveryJob,
  EvidenceRecord,
  GroupRecord,
  JobFilters,
  JobStatus,
  MemberCountType,
  Observation,
  SavedSearch,
  SourceHealth,
  StoreState,
  Visibility,
} from './types';
import { emptyStore } from './types';
import { LIMITS } from './config';
import { normalizeGroupUrl, isSafeHttpsUrl, parsePastedGroupUrls, urlErrorMessage } from './url';
import { buildPlannedQueries, normalizeTerms, validateMemberRange } from './query';
import { deriveApprovalStates, validateEvidenceInput } from './evidence';
import { parseImportCsv } from './csv';
import {
  PROVIDERS,
  type CandidateGroup,
  type DiscoveryProvider,
} from './providers';
import { DEMO_FIXTURES } from './demo-data';

export function newId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const clone = (s: StoreState): StoreState => structuredClone(s);
const todayUtc = () => new Date().toISOString().slice(0, 10);

/* ------------------------------------------------------------------ */
/* Job creation                                                        */
/* ------------------------------------------------------------------ */

function makeJob(
  kind: DiscoveryJob['kind'],
  queryTerms: string[],
  filters: JobFilters,
  sourceKeys: string[],
  tasks: DiscoveryJob['tasks'],
  payload?: string | null,
): DiscoveryJob {
  const now = new Date().toISOString();
  return {
    id: newId(),
    status: 'queued',
    kind,
    queryTerms,
    filters,
    sourceKeys,
    queriesPlanned: tasks.length,
    queriesAttempted: 0,
    candidatesFound: 0,
    uniqueGroupsFound: 0,
    recordsEnriched: 0,
    errors: 0,
    warnings: [],
    tasks,
    payload: payload ?? null,
    seenKeys: [],
    cancelRequested: false,
    startedAt: null,
    finishedAt: null,
    errorSummary: null,
    createdAt: now,
    updatedAt: now,
  };
}

const makeTask = (jobId: string, providerKey: string, query: string) => ({
  id: newId(),
  jobId,
  providerKey,
  query,
  status: 'queued' as const,
  attemptCount: 0,
  resultCount: 0,
  startedAt: null,
  finishedAt: null,
  safeErrorCode: null,
});

export function createImportJob(
  state: StoreState,
  pastedText: string,
  filters: JobFilters,
): { state: StoreState; job?: DiscoveryJob; error?: string } {
  if (pastedText.length > LIMITS.MAX_IMPORT_CHARS) {
    return { state, error: 'Pasted text is larger than the import limit (1 MB).' };
  }
  const { accepted, rejected } = parsePastedGroupUrls(pastedText);
  if (accepted.length === 0) {
    const first = rejected[0];
    return {
      state,
      error: first
        ? `No valid Facebook group URLs found. First problem: "${first.token}" — ${urlErrorMessage(first.error)}`
        : 'Paste at least one https://www.facebook.com/groups/… URL.',
    };
  }
  const next = clone(state);
  const jobId = newId();
  const payload = accepted.map((a) => a.original).join('\n');
  const job = makeJob('import', [], filters, ['import'], [makeTask(jobId, 'import', payload)], payload);
  job.id = jobId;
  next.jobs = [job, ...next.jobs];
  return { state: next, job };
}

export function createCsvImportJob(
  state: StoreState,
  csvText: string,
  filters: JobFilters,
): { state: StoreState; job?: DiscoveryJob; error?: string; parseErrors: string[] } {
  const parsed = parseImportCsv(csvText);
  const parseErrors = parsed.errors.map((e) => e.message);
  if (parsed.rows.length === 0) {
    return {
      state,
      job: undefined,
      error: parseErrors[0] ?? 'CSV contains no valid group rows.',
      parseErrors,
    };
  }
  const next = clone(state);
  const jobId = newId();
  const job = makeJob('import', [], filters, ['csv-import'], [makeTask(jobId, 'csv-import', '')], csvText);
  job.id = jobId;
  next.jobs = [job, ...next.jobs];
  return { state: next, job, parseErrors };
}

export function createDemoJob(
  state: StoreState,
  rawTerms: string,
  filters: JobFilters,
): { state: StoreState; job?: DiscoveryJob; error?: string; plannedQueries: string[] } {
  const { terms } = normalizeTerms(rawTerms);
  const queries = buildPlannedQueries(terms);
  const effective = queries.length > 0 ? queries : [''];
  const next = clone(state);
  const jobId = newId();
  const job = makeJob(
    'demo',
    terms,
    filters,
    ['demo'],
    effective.map((q) => makeTask(jobId, 'demo', q)),
  );
  job.id = jobId;
  next.jobs = [job, ...next.jobs];
  return { state: next, job, plannedQueries: queries };
}

export const KEYWORD_SOURCE_KEYS = ['google', 'serper'] as const;

export function createKeywordJob(
  state: StoreState,
  rawTerms: string,
  filters: JobFilters,
  sourceKeys: string[] = ['serper', 'google'],
): { state: StoreState; job?: DiscoveryJob; error?: string; plannedQueries: string[] } {
  const { terms } = normalizeTerms(rawTerms);
  if (terms.length === 0) return { state, error: 'Enter at least one keyword.', plannedQueries: [] };
  const sources = [...new Set(sourceKeys)].filter((k) =>
    (KEYWORD_SOURCE_KEYS as readonly string[]).includes(k),
  );
  if (sources.length === 0) {
    return { state, error: 'Select at least one search source (Google or Serper).', plannedQueries: [] };
  }
  const queries = buildPlannedQueries(terms);
  const next = clone(state);
  const jobId = newId();
  const tasks = queries.flatMap((q) => sources.map((s) => makeTask(jobId, s, q)));
  const job = makeJob('keyword', terms, filters, sources, tasks);
  job.id = jobId;
  next.jobs = [job, ...next.jobs];
  return { state: next, job, plannedQueries: queries };
}

/* ------------------------------------------------------------------ */
/* Job engine: one task per step so the UI can show progress/cancel    */
/* ------------------------------------------------------------------ */

function touchHealth(state: StoreState, key: string, ok: boolean, errorCode: string | null): void {
  const today = todayUtc();
  const prev: SourceHealth = state.sourceHealth[key] ?? {
    lastSuccessAt: null,
    lastAttemptAt: null,
    lastErrorCode: null,
    requestsToday: 0,
    requestsTodayDate: today,
  };
  const sameDay = prev.requestsTodayDate === today;
  state.sourceHealth = {
    ...state.sourceHealth,
    [key]: {
      lastSuccessAt: ok ? new Date().toISOString() : prev.lastSuccessAt,
      lastAttemptAt: new Date().toISOString(),
      lastErrorCode: ok ? null : errorCode ?? prev.lastErrorCode,
      requestsToday: sameDay ? prev.requestsToday + 1 : 1,
      requestsTodayDate: today,
    },
  };
}

function addObservation(
  state: StoreState,
  groupId: string,
  fieldName: string,
  fieldValue: string | number | boolean | null,
  sourceKey: string,
  observedAt: string,
  confidence: Confidence,
  observationType: 'source' | 'manual',
  note: string | null,
): void {
  const obs: Observation = {
    id: newId(),
    groupId,
    fieldName,
    fieldValue,
    sourceKey,
    observedAt,
    confidence,
    observationType,
    note,
  };
  state.observations = [...state.observations, obs];
}

/** Upsert one provider candidate. Returns 'created' | 'updated' | 'seen' | 'invalid'. */
function upsertCandidate(
  state: StoreState,
  candidate: CandidateGroup,
  query: string | null,
): 'created' | 'updated' | 'seen' | 'invalid' {
  const normalized = normalizeGroupUrl(candidate.url);
  if (!normalized.ok) return 'invalid';
  const observedAt = candidate.observedAt || new Date().toISOString();
  const existingIdx = state.groups.findIndex((g) => g.canonicalUrl === normalized.canonicalUrl);

  if (existingIdx < 0) {
    const group: GroupRecord = {
      id: newId(),
      sourceGroupId: candidate.sourceResultId ?? null,
      canonicalUrl: normalized.canonicalUrl,
      originalUrl: candidate.url.trim(),
      name: candidate.name?.trim() ? candidate.name.trim() : null,
      description: candidate.snippet?.trim() ? candidate.snippet.trim() : null,
      visibility: candidate.visibility ?? 'unknown',
      visibilityObservedAt: candidate.visibility ? observedAt : null,
      memberCount: candidate.memberCount ?? null,
      memberCountType: candidate.memberCount ? (candidate.memberCountType ?? 'approximate') : 'unknown',
      memberCountObservedAt: candidate.memberCount !== null && candidate.memberCount !== undefined ? observedAt : null,
      language: candidate.language ?? null,
      countryOrRegion: candidate.countryOrRegion ?? null,
      category: candidate.category ?? null,
      firstDiscoveredAt: observedAt,
      lastSeenAt: observedAt,
      lastCheckedAt: null,
      origin: candidate.demo ? 'demo' : candidate.sourceKey === 'import' || candidate.sourceKey === 'csv-import' ? 'import' : 'source',
      sourceKey: candidate.sourceKey,
      discoveredByQuery: query,
      membershipApproval: 'unknown',
      postApproval: 'unknown',
      bookmarked: false,
      reviewed: false,
      tags: [],
      notes: '',
      demo: candidate.demo === true,
    };
    state.groups = [...state.groups, group];
    addObservation(state, group.id, 'discovered', normalized.canonicalUrl, candidate.sourceKey, observedAt, 'unknown', 'source', query ? `Query: ${query}` : null);
    return 'created';
  }

  const existing = state.groups[existingIdx];
  if (!existing) return 'invalid';
  const updated: GroupRecord = { ...existing, lastSeenAt: observedAt };
  let changed = false;
  const fill = (
    key: keyof GroupRecord,
    value: string | number | null,
    fieldName: string,
  ) => {
    if ((updated[key] as unknown) === null && value !== null) {
      (updated as unknown as Record<string, unknown>)[key] = value;
      changed = true;
      addObservation(state, existing.id, fieldName, value, candidate.sourceKey, observedAt, 'unknown', 'source', null);
    }
  };
  fill('name', candidate.name?.trim() ? candidate.name.trim() : null, 'name');
  fill('description', candidate.snippet?.trim() ? candidate.snippet.trim() : null, 'description');
  fill('category', candidate.category ?? null, 'category');
  fill('language', candidate.language ?? null, 'language');
  fill('countryOrRegion', candidate.countryOrRegion ?? null, 'countryOrRegion');
  if (updated.visibility === 'unknown' && candidate.visibility && candidate.visibility !== 'unknown') {
    updated.visibility = candidate.visibility;
    updated.visibilityObservedAt = observedAt;
    changed = true;
    addObservation(state, existing.id, 'visibility', candidate.visibility, candidate.sourceKey, observedAt, 'unknown', 'source', null);
  }
  if (updated.memberCount === null && candidate.memberCount !== null && candidate.memberCount !== undefined) {
    updated.memberCount = candidate.memberCount;
    updated.memberCountType = candidate.memberCountType ?? 'approximate';
    updated.memberCountObservedAt = observedAt;
    changed = true;
    addObservation(state, existing.id, 'member_count', candidate.memberCount, candidate.sourceKey, observedAt, 'unknown', 'source', null);
  }
  state.groups = state.groups.map((g) => (g.id === existing.id ? updated : g));
  return changed ? 'updated' : 'seen';
}

function finalizeJob(job: DiscoveryJob, nowIso: string): void {
  job.finishedAt = nowIso;
  job.payload = null;
  const failed = job.tasks.filter((t) => t.status === 'failed').length;
  const cancelled = job.tasks.filter((t) => t.status === 'cancelled').length;
  if (job.cancelRequested || cancelled === job.tasks.length) {
    job.status = 'cancelled';
  } else if (failed > 0 && job.candidatesFound === 0 && job.tasks.every((t) => t.status === 'failed')) {
    job.status = 'failed';
    job.errorSummary = 'Every source task failed. See the task list for safe error codes, then retry.';
  } else if (failed > 0 || job.warnings.length > 0) {
    job.status = 'completed_with_warnings';
  } else {
    job.status = 'completed';
  }
}

export interface EngineDeps {
  providers?: Record<string, DiscoveryProvider>;
  now?: () => Date;
}

/** Process exactly one queued task of a job. Safe to call repeatedly. */
export async function stepJob(
  state: StoreState,
  jobId: string,
  deps: EngineDeps = {},
): Promise<StoreState> {
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job) return state;
  if (job.status === 'completed' || job.status === 'completed_with_warnings' || job.status === 'failed' || job.status === 'cancelled') {
    return state;
  }
  const next = clone(state);
  const now = (deps.now?.() ?? new Date()).toISOString();
  const target = next.jobs.find((j) => j.id === jobId);
  if (!target) return state;
  target.status = 'running';
  target.startedAt ??= now;
  target.updatedAt = now;

  const task = target.tasks.find((t) => t.status === 'queued');
  if (!task) {
    finalizeJob(target, now);
    return next;
  }
  task.status = 'running';
  task.startedAt ??= now;
  task.attemptCount += 1;

  const providers = deps.providers ?? PROVIDERS;
  const provider = providers[task.providerKey];

  if (!provider || !provider.isConfigured()) {
    task.status = 'failed';
    task.finishedAt = now;
    task.safeErrorCode = 'provider_not_configured';
    target.errors += 1;
    target.warnings = [...target.warnings, `${task.providerKey}: provider is not configured.`];
    touchHealth(next, task.providerKey, false, 'provider_not_configured');
  } else {
    try {
      const queryText = task.providerKey === 'csv-import' ? (target.payload ?? '') : task.query;
      const result = await provider.search({ query: queryText, limit: 500 });
      let enriched = 0;
      let invalid = 0;
      const seen = new Set(target.seenKeys ?? []);
      for (const candidate of result.candidates) {
        const outcome = upsertCandidate(next, candidate, task.query || null);
        if (outcome === 'invalid') {
          invalid++;
          continue;
        }
        if (outcome === 'created' || outcome === 'updated') enriched++;
        const n = normalizeGroupUrl(candidate.url);
        if (n.ok && !seen.has(n.canonicalUrl)) {
          seen.add(n.canonicalUrl);
          target.uniqueGroupsFound += 1;
        }
      }
      target.seenKeys = [...seen];
      target.candidatesFound += result.candidates.length;
      target.recordsEnriched += enriched;
      if (invalid > 0) {
        target.warnings = [...target.warnings, `${task.providerKey}: ${invalid} candidate(s) had invalid URLs and were skipped.`];
      }
      target.warnings = [...target.warnings, ...result.warnings];
      task.status = 'completed';
      task.resultCount = result.candidates.length;
      task.finishedAt = now;
      touchHealth(next, task.providerKey, true, null);
    } catch {
      task.status = 'failed';
      task.finishedAt = now;
      task.safeErrorCode = 'provider_error';
      target.errors += 1;
      target.warnings = [...target.warnings, `${task.providerKey}: provider request failed (details withheld).`];
      touchHealth(next, task.providerKey, false, 'provider_error');
    }
  }

  target.queriesAttempted = target.tasks.filter((t) => t.status !== 'queued').length;
  target.updatedAt = now;

  if (target.cancelRequested) {
    for (const t of target.tasks) {
      if (t.status === 'queued') {
        t.status = 'cancelled';
        t.finishedAt = now;
      }
    }
    finalizeJob(target, now);
  } else if (target.tasks.every((t) => t.status !== 'queued' && t.status !== 'running')) {
    finalizeJob(target, now);
  }
  return next;
}

/** Run a job to completion (used by tests and bulk actions). */
export async function runJobToCompletion(
  state: StoreState,
  jobId: string,
  deps: EngineDeps = {},
): Promise<StoreState> {
  let current = state;
  for (let guard = 0; guard < 10000; guard++) {
    const job = current.jobs.find((j) => j.id === jobId);
    if (!job) break;
    if (['completed', 'completed_with_warnings', 'failed', 'cancelled'].includes(job.status)) break;
    current = await stepJob(current, jobId, deps);
  }
  return current;
}

export function cancelJob(state: StoreState, jobId: string): StoreState {
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job || ['completed', 'completed_with_warnings', 'failed', 'cancelled'].includes(job.status)) return state;
  const next = clone(state);
  const target = next.jobs.find((j) => j.id === jobId);
  if (!target) return state;
  target.cancelRequested = true;
  const now = new Date().toISOString();
  const hasRunning = target.tasks.some((t) => t.status === 'running');
  for (const t of target.tasks) {
    if (t.status === 'queued') {
      t.status = 'cancelled';
      t.finishedAt = now;
    }
  }
  if (!hasRunning) finalizeJob(target, now);
  target.updatedAt = now;
  return next;
}

export function retryFailedTasks(state: StoreState, jobId: string): StoreState {
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job) return state;
  if (job.status === 'cancelled' || job.status === 'completed') return state;
  const next = clone(state);
  const target = next.jobs.find((j) => j.id === jobId);
  if (!target) return next;
  let any = false;
  for (const t of target.tasks) {
    if (t.status === 'failed' || t.status === 'cancelled') {
      t.status = 'queued';
      t.finishedAt = null;
      t.safeErrorCode = null;
      any = true;
    }
  }
  if (any) {
    target.status = 'queued';
    // CSV payload for retry: if the original payload was cleared on failure
    // finalize, a csv retry cannot recover its text and will report no rows.
    target.cancelRequested = false;
    target.updatedAt = new Date().toISOString();
  }
  return next;
}

/** On load, jobs left queued/running by a reload become failed-but-retryable. */
export function resumeInterruptedJobs(state: StoreState): StoreState {
  const needs = state.jobs.some((j) => j.status === 'queued' || j.status === 'running');
  if (!needs) return state;
  const next = clone(state);
  const now = new Date().toISOString();
  for (const job of next.jobs) {
    if (job.status !== 'queued' && job.status !== 'running') continue;
    for (const t of job.tasks) {
      if (t.status === 'queued' || t.status === 'running') {
        t.status = 'failed';
        t.safeErrorCode = 'interrupted_by_reload';
        t.finishedAt ??= now;
      }
    }
    job.status = 'failed';
    job.errorSummary = 'This job was interrupted (page reload or closed tab). Retry re-runs only the failed tasks.';
    job.finishedAt = now;
    job.updatedAt = now;
  }
  return next;
}

/* ------------------------------------------------------------------ */
/* Manual records & evidence                                           */
/* ------------------------------------------------------------------ */

export interface ManualGroupInput {
  url: string;
  name?: string;
  visibility?: Visibility;
  memberCount?: number | null;
  memberCountType?: MemberCountType;
  category?: string;
  language?: string;
  countryOrRegion?: string;
  notes?: string;
}

export function addManualGroup(
  state: StoreState,
  input: ManualGroupInput,
): { state: StoreState; group?: GroupRecord; error?: string } {
  const n = normalizeGroupUrl(input.url);
  if (!n.ok) return { state, error: `Invalid group URL: ${urlErrorMessage(n.error)}` };
  if (input.memberCount !== null && input.memberCount !== undefined) {
    const rangeError = validateMemberRange(input.memberCount, null);
    if (rangeError) return { state, error: rangeError };
  }
  const now = new Date().toISOString();
  const next = clone(state);
  const existing = next.groups.find((g) => g.canonicalUrl === n.canonicalUrl);
  if (existing) {
    const updated: GroupRecord = {
      ...existing,
      name: input.name?.trim() ? input.name.trim() : existing.name,
      visibility: input.visibility && input.visibility !== 'unknown' ? input.visibility : existing.visibility,
      visibilityObservedAt:
        input.visibility && input.visibility !== 'unknown' ? now : existing.visibilityObservedAt,
      memberCount: input.memberCount ?? existing.memberCount,
      memberCountType: input.memberCount ? (input.memberCountType ?? 'approximate') : existing.memberCountType,
      memberCountObservedAt: input.memberCount ? now : existing.memberCountObservedAt,
      category: input.category?.trim() ? input.category.trim() : existing.category,
      language: input.language?.trim() ? input.language.trim() : existing.language,
      countryOrRegion: input.countryOrRegion?.trim() ? input.countryOrRegion.trim() : existing.countryOrRegion,
      notes: input.notes?.trim() ? input.notes.trim() : existing.notes,
      lastSeenAt: now,
    };
    next.groups = next.groups.map((g) => (g.id === existing.id ? updated : g));
    addObservation(next, existing.id, 'manual_update', n.canonicalUrl, 'manual', now, 'medium', 'manual', null);
    return { state: next, group: updated };
  }
  const group: GroupRecord = {
    id: newId(),
    sourceGroupId: null,
    canonicalUrl: n.canonicalUrl,
    originalUrl: input.url.trim(),
    name: input.name?.trim() ? input.name.trim() : null,
    description: null,
    visibility: input.visibility ?? 'unknown',
    visibilityObservedAt: input.visibility && input.visibility !== 'unknown' ? now : null,
    memberCount: input.memberCount ?? null,
    memberCountType: input.memberCount ? (input.memberCountType ?? 'approximate') : 'unknown',
    memberCountObservedAt: input.memberCount ? now : null,
    language: input.language?.trim() ? input.language.trim() : null,
    countryOrRegion: input.countryOrRegion?.trim() ? input.countryOrRegion.trim() : null,
    category: input.category?.trim() ? input.category.trim() : null,
    firstDiscoveredAt: now,
    lastSeenAt: now,
    lastCheckedAt: null,
    origin: 'manual',
    sourceKey: 'manual',
    discoveredByQuery: null,
    membershipApproval: 'unknown',
    postApproval: 'unknown',
    bookmarked: false,
    reviewed: false,
    tags: [],
    notes: input.notes?.trim() ?? '',
    demo: false,
  };
  next.groups = [...next.groups, group];
  addObservation(next, group.id, 'discovered', n.canonicalUrl, 'manual', now, 'medium', 'manual', 'Manually added.');
  return { state: next, group };
}

export interface EvidenceInput {
  approvalType: ApprovalType;
  status: EvidenceRecord['status'];
  evidenceType: string;
  evidenceNote: string;
  evidenceSourceUrl?: string;
  checkedAt: string;
  confidence: Confidence;
  expiresAt?: string | null;
}

export function addEvidence(
  state: StoreState,
  groupId: string,
  input: EvidenceInput,
): { state: StoreState; error?: string } {
  const group = state.groups.find((g) => g.id === groupId);
  if (!group) return { state, error: 'Group not found.' };
  const validationError = validateEvidenceInput({
    status: input.status,
    evidenceType: input.evidenceType,
    evidenceNote: input.evidenceNote,
    confidence: input.confidence,
    checkedAt: input.checkedAt,
  });
  if (validationError) return { state, error: validationError };
  const sourceUrl = input.evidenceSourceUrl?.trim() ?? '';
  if (sourceUrl && !isSafeHttpsUrl(sourceUrl)) {
    return { state, error: 'Evidence source URL must be a valid https:// link without credentials.' };
  }
  const now = new Date().toISOString();
  const record: EvidenceRecord = {
    id: newId(),
    groupId,
    approvalType: input.approvalType,
    status: input.status,
    evidenceType: input.evidenceType,
    evidenceNote: input.evidenceNote.trim().slice(0, LIMITS.MAX_NOTE_LENGTH),
    evidenceSourceUrl: sourceUrl || null,
    checkedAt: new Date(input.checkedAt).toISOString(),
    confidence: input.confidence,
    expiresAt: input.expiresAt ? new Date(input.expiresAt).toISOString() : null,
    verifierType: 'manual',
    createdAt: now,
  };
  const next = clone(state);
  next.evidence = [...next.evidence, record];
  const derived = deriveApprovalStates(next.evidence, groupId);
  next.groups = next.groups.map((g) =>
    g.id === groupId ? { ...g, ...derived, lastCheckedAt: now } : g,
  );
  addObservation(next, groupId, `${input.approvalType}_approval`, input.status, 'manual', record.checkedAt, input.confidence, 'manual', input.evidenceNote.trim().slice(0, 200));
  return { state: next };
}

export function markGroupChecked(state: StoreState, groupId: string): StoreState {
  if (!state.groups.some((g) => g.id === groupId)) return state;
  const next = clone(state);
  const now = new Date().toISOString();
  next.groups = next.groups.map((g) => (g.id === groupId ? { ...g, lastCheckedAt: now } : g));
  addObservation(next, groupId, 'last_checked', now, 'manual', now, 'medium', 'manual', 'User marked this record as checked.');
  return next;
}

export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().replace(/\s+/g, ' ').slice(0, LIMITS.MAX_TAG_LENGTH);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= 20) break;
  }
  return out;
}

export interface GroupPatch {
  name?: string | null;
  description?: string | null;
  category?: string | null;
  language?: string | null;
  countryOrRegion?: string | null;
  notes?: string;
  tags?: string[];
  bookmarked?: boolean;
  reviewed?: boolean;
}

export function patchGroup(state: StoreState, groupId: string, patch: GroupPatch): StoreState {
  if (!state.groups.some((g) => g.id === groupId)) return state;
  const next = clone(state);
  next.groups = next.groups.map((g) => {
    if (g.id !== groupId) return g;
    return {
      ...g,
      name: patch.name !== undefined ? (patch.name?.trim() ? patch.name.trim() : null) : g.name,
      description: patch.description !== undefined ? (patch.description?.trim() ? patch.description.trim() : null) : g.description,
      category: patch.category !== undefined ? (patch.category?.trim() ? patch.category.trim() : null) : g.category,
      language: patch.language !== undefined ? (patch.language?.trim() ? patch.language.trim() : null) : g.language,
      countryOrRegion:
        patch.countryOrRegion !== undefined ? (patch.countryOrRegion?.trim() ? patch.countryOrRegion.trim() : null) : g.countryOrRegion,
      notes: patch.notes !== undefined ? patch.notes.slice(0, LIMITS.MAX_NOTE_LENGTH) : g.notes,
      tags: patch.tags !== undefined ? normalizeTags(patch.tags) : g.tags,
      bookmarked: patch.bookmarked ?? g.bookmarked,
      reviewed: patch.reviewed ?? g.reviewed,
    };
  });
  return next;
}

export function bulkPatchGroups(
  state: StoreState,
  ids: string[],
  patch: { bookmarked?: boolean; reviewed?: boolean; addTag?: string },
): StoreState {
  const next = clone(state);
  const idSet = new Set(ids);
  next.groups = next.groups.map((g) => {
    if (!idSet.has(g.id)) return g;
    return {
      ...g,
      bookmarked: patch.bookmarked ?? g.bookmarked,
      reviewed: patch.reviewed ?? g.reviewed,
      tags: patch.addTag ? normalizeTags([...g.tags, patch.addTag]) : g.tags,
    };
  });
  return next;
}

export function deleteGroups(state: StoreState, ids: string[]): StoreState {
  const idSet = new Set(ids);
  const next = clone(state);
  next.groups = next.groups.filter((g) => !idSet.has(g.id));
  next.evidence = next.evidence.filter((e) => !idSet.has(e.groupId));
  next.observations = next.observations.filter((o) => !idSet.has(o.groupId));
  next.collections = next.collections.map((c) => ({
    ...c,
    groupIds: c.groupIds.filter((id) => !idSet.has(id)),
  }));
  return next;
}

/* ------------------------------------------------------------------ */
/* Collections & saved searches                                        */
/* ------------------------------------------------------------------ */

export function createCollection(state: StoreState, name: string): { state: StoreState; collection?: Collection; error?: string } {
  const trimmed = name.trim();
  if (!trimmed) return { state, error: 'Collection name is required.' };
  if (state.collections.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
    return { state, error: 'A collection with that name already exists.' };
  }
  const collection: Collection = { id: newId(), name: trimmed, groupIds: [], createdAt: new Date().toISOString() };
  const next = clone(state);
  next.collections = [...next.collections, collection];
  return { state: next, collection };
}

export function deleteCollection(state: StoreState, id: string): StoreState {
  const next = clone(state);
  next.collections = next.collections.filter((c) => c.id !== id);
  return next;
}

export function setCollectionGroups(state: StoreState, collectionId: string, groupIds: string[]): StoreState {
  const next = clone(state);
  next.collections = next.collections.map((c) =>
    c.id === collectionId ? { ...c, groupIds: [...new Set(groupIds)].filter((id) => next.groups.some((g) => g.id === id)) } : c,
  );
  return next;
}

export function addGroupsToCollection(state: StoreState, collectionId: string, groupIds: string[]): StoreState {
  const col = state.collections.find((c) => c.id === collectionId);
  if (!col) return state;
  return setCollectionGroups(state, collectionId, [...col.groupIds, ...groupIds]);
}

export function saveSearch(
  state: StoreState,
  input: { name: string; mode: 'keyword' | 'demo'; queryTerms: string[]; filters: JobFilters },
): { state: StoreState; error?: string } {
  const name = input.name.trim();
  if (!name) return { state, error: 'Saved search needs a name.' };
  const saved: SavedSearch = {
    id: newId(),
    name,
    mode: input.mode,
    queryTerms: input.queryTerms,
    filters: structuredClone(input.filters),
    createdAt: new Date().toISOString(),
  };
  const next = clone(state);
  next.savedSearches = [saved, ...next.savedSearches];
  return { state: next };
}

export function deleteSavedSearch(state: StoreState, id: string): StoreState {
  const next = clone(state);
  next.savedSearches = next.savedSearches.filter((s) => s.id !== id);
  return next;
}

/* ------------------------------------------------------------------ */
/* Demo data                                                           */
/* ------------------------------------------------------------------ */

export function seedDemo(state: StoreState): StoreState {
  const next = clone(state);
  const now = new Date();
  for (const fixture of DEMO_FIXTURES) {
    upsertCandidate(
      next,
      {
        name: fixture.name,
        url: fixture.url,
        snippet: fixture.snippet,
        sourceKey: 'demo',
        observedAt: new Date(now.getTime() - fixture.daysAgo * 24 * 3600 * 1000).toISOString(),
        visibility: fixture.visibility,
        memberCount: fixture.memberCount,
        memberCountType: fixture.memberCountType,
        category: fixture.category,
        language: fixture.language,
        countryOrRegion: fixture.countryOrRegion,
        demo: true,
      },
      null,
    );
  }
  // One clearly synthetic evidence example so the detail drawer has an
  // evidence anatomy to show in demo mode.
  const gardeners = next.groups.find((g) => g.canonicalUrl.includes('demo-gardeners-exchange'));
  if (gardeners && !next.evidence.some((e) => e.groupId === gardeners.id)) {
    const record: EvidenceRecord = {
      id: newId(),
      groupId: gardeners.id,
      approvalType: 'post',
      status: 'likely_auto_approval',
      evidenceType: 'observed_posts',
      evidenceNote: 'DEMO fixture evidence (synthetic): recent posts appeared quickly. This is not a real observation of a real group.',
      evidenceSourceUrl: null,
      checkedAt: new Date(now.getTime() - 2 * 24 * 3600 * 1000).toISOString(),
      confidence: 'medium',
      expiresAt: null,
      verifierType: 'source',
      createdAt: now.toISOString(),
    };
    next.evidence = [...next.evidence, record];
    const derived = deriveApprovalStates(next.evidence, gardeners.id);
    next.groups = next.groups.map((g) => (g.id === gardeners.id ? { ...g, ...derived } : g));
  }
  next.demoSeededAt = now.toISOString();
  return next;
}

export function clearDemoData(state: StoreState): StoreState {
  const demoIds = state.groups.filter((g) => g.demo).map((g) => g.id);
  const next = deleteGroups(clone(state), demoIds);
  next.demoSeededAt = null;
  return next;
}

export function setDemoMode(state: StoreState, enabled: boolean): StoreState {
  const next = clone(state);
  next.demoMode = enabled;
  return next;
}

/* ------------------------------------------------------------------ */
/* Overview stats (derived only from stored records)                   */
/* ------------------------------------------------------------------ */

export interface OverviewStats {
  savedGroups: number;
  demoGroups: number;
  checkedRecently: number;
  verificationNeeded: number;
  unknownMemberCounts: number;
  unknownVisibility: number;
  availableSources: number;
}

export function computeOverview(state: StoreState): OverviewStats {
  const now = new Date();
  const real = state.groups.filter((g) => !g.demo);
  const checkedRecently = real.filter((g) => {
    const t = g.lastCheckedAt ?? g.lastSeenAt;
    if (!t) return false;
    return now.getTime() - new Date(t).getTime() <= 30 * 24 * 3600 * 1000;
  }).length;
  const availableSources = Object.values(PROVIDERS).filter((p) => p.isConfigured() && (p.key !== 'demo' || state.demoMode) && p.key !== 'csv-import').length;
  return {
    savedGroups: real.length,
    demoGroups: state.groups.length - real.length,
    checkedRecently,
    verificationNeeded: real.filter((g) => g.postApproval === 'unknown').length,
    unknownMemberCounts: real.filter((g) => g.memberCount === null).length,
    unknownVisibility: real.filter((g) => g.visibility === 'unknown').length,
    availableSources,
  };
}

/* ------------------------------------------------------------------ */
/* Persistence                                                         */
/* ------------------------------------------------------------------ */

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  persistent: boolean;
  label: string;
}

export class MemoryAdapter implements StorageAdapter {
  persistent = false;
  label = 'memory (browser storage unavailable)';
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

export function createStorageAdapter(): StorageAdapter {
  try {
    const ls = window.localStorage;
    const probe = '__nightfinder_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return {
      persistent: true,
      label: 'browser local storage',
      getItem: (k) => ls.getItem(k),
      setItem: (k, v) => ls.setItem(k, v),
      removeItem: (k) => ls.removeItem(k),
    };
  } catch {
    return new MemoryAdapter();
  }
}

export const STORE_KEY = 'nightfinder.store.v1';

export function saveState(adapter: StorageAdapter, state: StoreState): boolean {
  try {
    adapter.setItem(STORE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadState(adapter: StorageAdapter): StoreState {
  try {
    const raw = adapter.getItem(STORE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Partial<StoreState>;
    if (
      parsed.version !== 1 ||
      !Array.isArray(parsed.groups) ||
      !Array.isArray(parsed.jobs) ||
      !Array.isArray(parsed.evidence)
    ) {
      return emptyStore();
    }
    return {
      ...emptyStore(),
      ...parsed,
      observations: Array.isArray(parsed.observations) ? parsed.observations : [],
      savedSearches: Array.isArray(parsed.savedSearches) ? parsed.savedSearches : [],
      collections: Array.isArray(parsed.collections) ? parsed.collections : [],
      sourceHealth: parsed.sourceHealth && typeof parsed.sourceHealth === 'object' ? parsed.sourceHealth : {},
    };
  } catch {
    return emptyStore();
  }
}
