import { describe, expect, it } from 'vitest';
import type { EvidenceRecord } from '../../src/lib/types';
import { deriveApprovalStates, isEvidenceStale, validateEvidenceInput } from '../../src/lib/evidence';

const today = new Date().toISOString().slice(0, 10);

describe('validateEvidenceInput', () => {
  it('accepts a properly documented likely observation', () => {
    expect(
      validateEvidenceInput({
        status: 'likely_auto_approval',
        evidenceType: 'observed_posts',
        evidenceNote: 'Saw three posts appear within minutes today.',
        confidence: 'medium',
        checkedAt: today,
      }),
    ).toBeNull();
  });

  it('verified requires direct observation, high confidence and a >=20 char note', () => {
    const base = {
      status: 'verified_auto_approval' as const,
      evidenceType: 'observed_setting',
      evidenceNote: 'Opened group settings and post approval was off.',
      confidence: 'high' as const,
      checkedAt: today,
    };
    expect(validateEvidenceInput(base)).toBeNull();
    expect(validateEvidenceInput({ ...base, evidenceType: 'observed_posts' })).not.toBeNull();
    expect(validateEvidenceInput({ ...base, confidence: 'medium' })).not.toBeNull();
    expect(validateEvidenceInput({ ...base, evidenceNote: 'Saw it. .........' })).not.toBeNull();
  });

  it('rejects short notes and future dates', () => {
    expect(
      validateEvidenceInput({
        status: 'unknown',
        evidenceType: 'other',
        evidenceNote: 'short',
        confidence: 'low',
        checkedAt: today,
      }),
    ).not.toBeNull();
    const future = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    expect(
      validateEvidenceInput({
        status: 'unknown',
        evidenceType: 'other',
        evidenceNote: 'A sufficiently long explanatory note.',
        confidence: 'low',
        checkedAt: future,
      }),
    ).not.toBeNull();
  });
});

const ev = (partial: Partial<EvidenceRecord>): EvidenceRecord => ({
  id: Math.random().toString(36).slice(2),
  groupId: 'g1',
  approvalType: 'post',
  status: 'unknown',
  evidenceType: 'other',
  evidenceNote: 'note',
  evidenceSourceUrl: null,
  checkedAt: '2026-01-01T00:00:00.000Z',
  confidence: 'medium',
  expiresAt: null,
  verifierType: 'manual',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...partial,
});

describe('deriveApprovalStates', () => {
  it('keeps membership and post approval separate, latest wins per type', () => {
    const list = [
      ev({ approvalType: 'post', status: 'likely_auto_approval', checkedAt: '2026-01-01T00:00:00.000Z' }),
      ev({ approvalType: 'post', status: 'verified_auto_approval', checkedAt: '2026-02-01T00:00:00.000Z' }),
      ev({ approvalType: 'membership', status: 'not_auto_approval', checkedAt: '2026-01-15T00:00:00.000Z' }),
    ];
    expect(deriveApprovalStates(list, 'g1')).toEqual({
      membershipApproval: 'not_auto_approval',
      postApproval: 'verified_auto_approval',
    });
    expect(deriveApprovalStates([], 'g1')).toEqual({ membershipApproval: 'unknown', postApproval: 'unknown' });
  });
});

describe('isEvidenceStale', () => {
  const now = new Date('2026-03-01T00:00:00.000Z');
  it('flags expired and >90 day evidence, not fresh evidence', () => {
    expect(isEvidenceStale(ev({ checkedAt: '2026-02-20T00:00:00.000Z' }), now)).toBe(false);
    expect(isEvidenceStale(ev({ checkedAt: '2025-10-01T00:00:00.000Z' }), now)).toBe(true);
    expect(
      isEvidenceStale(ev({ checkedAt: '2026-02-20T00:00:00.000Z', expiresAt: '2026-02-25T00:00:00.000Z' }), now),
    ).toBe(true);
  });
});
