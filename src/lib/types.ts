export type Visibility = 'public' | 'private' | 'unknown';
export type MemberCountType = 'exact' | 'approximate' | 'unknown';
export type ApprovalStatus =
  | 'verified_auto_approval'
  | 'likely_auto_approval'
  | 'not_auto_approval'
  | 'unknown';
export type ApprovalType = 'membership' | 'post';
export type Confidence = 'high' | 'medium' | 'low' | 'unknown';
export type RecordOrigin = 'import' | 'manual' | 'demo' | 'source';

export interface GroupRecord {
  id: string;
  /** Stable source group id when a provider supplies one; otherwise null. */
  sourceGroupId: string | null;
  canonicalUrl: string;
  originalUrl: string;
  name: string | null;
  description: string | null;
  visibility: Visibility;
  visibilityObservedAt: string | null;
  /** Nullable on purpose: unknown is never silently converted to 0. */
  memberCount: number | null;
  memberCountType: MemberCountType;
  memberCountObservedAt: string | null;
  language: string | null;
  countryOrRegion: string | null;
  category: string | null;
  firstDiscoveredAt: string;
  lastSeenAt: string | null;
  lastCheckedAt: string | null;
  origin: RecordOrigin;
  sourceKey: string;
  discoveredByQuery: string | null;
  /** Current derived approval states (latest evidence per type). */
  membershipApproval: ApprovalStatus;
  postApproval: ApprovalStatus;
  bookmarked: boolean;
  reviewed: boolean;
  tags: string[];
  notes: string;
  /** True only for visibly labeled synthetic demo fixtures. */
  demo: boolean;
}

export interface EvidenceRecord {
  id: string;
  groupId: string;
  approvalType: ApprovalType;
  status: ApprovalStatus;
  evidenceType: string;
  evidenceNote: string;
  evidenceSourceUrl: string | null;
  checkedAt: string;
  confidence: Confidence;
  expiresAt: string | null;
  verifierType: 'manual' | 'source' | 'admin';
  createdAt: string;
}

export interface Observation {
  id: string;
  groupId: string;
  fieldName: string;
  fieldValue: string | number | boolean | null;
  sourceKey: string;
  observedAt: string;
  confidence: Confidence;
  observationType: 'source' | 'manual';
  note: string | null;
}

export type JobStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'completed_with_warnings'
  | 'failed'
  | 'cancelled';

export type TaskStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface JobFilters {
  publicOnly: boolean;
  includeUnknownVisibility: boolean;
  minMembers: number | null;
  maxMembers: number | null;
  includeUnknownCounts: boolean;
  exactOnlyCounts: boolean;
  approvalStatus: 'any' | ApprovalStatus;
  activity: 'any' | 'recent' | 'stale';
  country: string;
  language: string;
}

export interface DiscoveryTask {
  id: string;
  jobId: string;
  providerKey: string;
  query: string;
  status: TaskStatus;
  attemptCount: number;
  resultCount: number;
  startedAt: string | null;
  finishedAt: string | null;
  safeErrorCode: string | null;
}

export interface DiscoveryJob {
  id: string;
  status: JobStatus;
  kind: 'import' | 'demo' | 'keyword';
  queryTerms: string[];
  filters: JobFilters;
  sourceKeys: string[];
  queriesPlanned: number;
  queriesAttempted: number;
  candidatesFound: number;
  uniqueGroupsFound: number;
  recordsEnriched: number;
  errors: number;
  warnings: string[];
  tasks: DiscoveryTask[];
  /** Import payload (CSV text) kept only while an import job is pending. */
  payload?: string | null;
  /** Canonical URLs already counted for this job (dedupe counter). */
  seenKeys?: string[];
  cancelRequested?: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  errorSummary: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SavedSearch {
  id: string;
  name: string;
  mode: 'keyword' | 'demo';
  queryTerms: string[];
  filters: JobFilters;
  createdAt: string;
}

export interface Collection {
  id: string;
  name: string;
  groupIds: string[];
  createdAt: string;
}

export interface SourceHealth {
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  lastErrorCode: string | null;
  /** Requests/tasks attempted today (UTC), tracked locally. */
  requestsToday: number;
  requestsTodayDate: string;
}

export interface StoreState {
  version: 1;
  groups: GroupRecord[];
  evidence: EvidenceRecord[];
  observations: Observation[];
  jobs: DiscoveryJob[];
  savedSearches: SavedSearch[];
  collections: Collection[];
  sourceHealth: Record<string, SourceHealth>;
  demoMode: boolean;
  /** ISO timestamp of the last successful demo/refill, if any. */
  demoSeededAt: string | null;
}

export const emptyStore = (): StoreState => ({
  version: 1,
  groups: [],
  evidence: [],
  observations: [],
  jobs: [],
  savedSearches: [],
  collections: [],
  sourceHealth: {},
  demoMode: false,
  demoSeededAt: null,
});

/** Filters applied to the saved-records database (results screen). */
export interface ResultFilters extends JobFilters {
  searchText: string;
  showDemo: boolean;
  bookmarkedOnly: boolean;
  reviewedOnly: boolean;
  tag: string;
  collectionId: string | null;
  dateFrom: string;
  dateTo: string;
}

export const defaultJobFilters = (): JobFilters => ({
  publicOnly: true,
  includeUnknownVisibility: false,
  minMembers: null,
  maxMembers: null,
  includeUnknownCounts: false,
  exactOnlyCounts: false,
  approvalStatus: 'any',
  activity: 'any',
  country: '',
  language: '',
});

export const defaultResultFilters = (): ResultFilters => ({
  ...defaultJobFilters(),
  searchText: '',
  showDemo: false,
  bookmarkedOnly: false,
  reviewedOnly: false,
  tag: '',
  collectionId: null,
  dateFrom: '',
  dateTo: '',
});

export type SortKey = 'name' | 'memberCount' | 'lastChecked' | 'firstDiscovered';
export type SortDir = 'asc' | 'desc';
