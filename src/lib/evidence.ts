import type {
  ApprovalStatus,
  ApprovalType,
  Confidence,
  EvidenceRecord,
  GroupRecord,
} from './types';
import { STALE_EVIDENCE_DAYS } from './config';

export const EVIDENCE_TYPES = [
  { value: 'observed_setting', label: 'Directly observed setting (I saw it on the group)' },
  { value: 'observed_posts', label: 'Observed recent posts appearing without review delay' },
  { value: 'admin_statement', label: 'Group admin statement about approval' },
  { value: 'member_report', label: 'Report from a group member (second-hand)' },
  { value: 'other', label: 'Other evidence (describe in the note)' },
] as const;

export type EvidenceTypeValue = (typeof EVIDENCE_TYPES)[number]['value'];

export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  verified_auto_approval: 'Verified auto-approval',
  likely_auto_approval: 'Likely auto-approval',
  not_auto_approval: 'Not auto-approved',
  unknown: 'Unknown',
};

export const VISIBILITY_LABELS: Record<GroupRecord['visibility'], string> = {
  public: 'Public',
  private: 'Private',
  unknown: 'Unknown',
};

/**
 * Rule enforced before evidence is saved: `verified_auto_approval` requires
 * direct observation of the setting, high confidence, and an explanatory note
 * of at least 20 characters. Anything weaker must be recorded as `likely` or
 * `unknown`. This keeps "verified" meaning something defensible.
 */
export function validateEvidenceInput(input: {
  status: ApprovalStatus;
  evidenceType: string;
  evidenceNote: string;
  confidence: Confidence;
  checkedAt: string;
}): string | null {
  if (input.evidenceNote.trim().length < 10) {
    return 'Evidence note must describe what was observed (at least 10 characters).';
  }
  if (!input.checkedAt) return 'Checked date is required.';
  const checked = new Date(input.checkedAt);
  if (Number.isNaN(checked.getTime())) return 'Checked date is invalid.';
  if (checked.getTime() > Date.now() + 24 * 3600 * 1000) {
    return 'Checked date cannot be in the future.';
  }
  if (input.status === 'verified_auto_approval') {
    if (input.evidenceType !== 'observed_setting') {
      return '"Verified" requires direct observation of the setting. Use "Likely" for anything else.';
    }
    if (input.confidence !== 'high') {
      return '"Verified" requires high confidence. Use "Likely" otherwise.';
    }
    if (input.evidenceNote.trim().length < 20) {
      return '"Verified" requires a note of at least 20 characters describing the observation.';
    }
  }
  return null;
}

const byCheckedDesc = (a: EvidenceRecord, b: EvidenceRecord) =>
  b.checkedAt.localeCompare(a.checkedAt) || b.createdAt.localeCompare(a.createdAt);

/** Latest evidence record for one approval type, or null. */
export function latestEvidence(
  evidence: EvidenceRecord[],
  groupId: string,
  type: ApprovalType,
): EvidenceRecord | null {
  const list = evidence
    .filter((e) => e.groupId === groupId && e.approvalType === type)
    .sort(byCheckedDesc);
  return list[0] ?? null;
}

/** Derive the group's current membership/post approval states from evidence. */
export function deriveApprovalStates(
  evidence: EvidenceRecord[],
  groupId: string,
): { membershipApproval: ApprovalStatus; postApproval: ApprovalStatus } {
  return {
    membershipApproval: latestEvidence(evidence, groupId, 'membership')?.status ?? 'unknown',
    postApproval: latestEvidence(evidence, groupId, 'post')?.status ?? 'unknown',
  };
}

export function isEvidenceStale(record: EvidenceRecord, now: Date = new Date()): boolean {
  if (record.expiresAt && now.getTime() > new Date(record.expiresAt).getTime()) return true;
  const ageMs = now.getTime() - new Date(record.checkedAt).getTime();
  return ageMs > STALE_EVIDENCE_DAYS * 24 * 3600 * 1000;
}

/** Days since an ISO timestamp, or null when missing/invalid. */
export function daysSince(iso: string | null, now: Date = new Date()): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.floor((now.getTime() - t) / (24 * 3600 * 1000));
}

export const evidenceForGroup = (evidence: EvidenceRecord[], groupId: string) =>
  evidence.filter((e) => e.groupId === groupId).sort(byCheckedDesc);
