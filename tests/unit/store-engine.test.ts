import { describe, expect, it } from 'vitest';
import { emptyStore, defaultJobFilters } from '../../src/lib/types';
import {
  MemoryAdapter,
  addEvidence,
  addManualGroup,
  cancelJob,
  clearDemoData,
  createCsvImportJob,
  createDemoJob,
  createImportJob,
  createKeywordJob,
  deleteGroups,
  loadState,
  retryFailedTasks,
  runJobToCompletion,
  saveState,
  seedDemo,
} from '../../src/lib/store';
import { PROVIDERS, type DiscoveryProvider } from '../../src/lib/providers';
import { applyFilters } from '../../src/lib/filters';
import { defaultResultFilters } from '../../src/lib/types';

const filters = defaultJobFilters();

describe('import jobs', () => {
  it('imports, deduplicates across jobs, and never creates duplicate records', async () => {
    const first = createImportJob(
      emptyStore(),
      'https://www.facebook.com/groups/alpha/\nhttps://facebook.com/groups/ALPHA/?ref=x\nhttps://www.facebook.com/groups/beta/',
      filters,
    );
    expect(first.job).toBeTruthy();
    let state = await runJobToCompletion(first.state, first.job!.id);
    expect(state.groups).toHaveLength(2);
    expect(state.jobs[0]?.status).toBe('completed');
    expect(state.jobs[0]?.uniqueGroupsFound).toBe(2);
    // Imported records honestly start with Unknown metadata.
    expect(state.groups.every((g) => g.memberCount === null && g.memberCountType === 'unknown')).toBe(true);
    expect(state.groups.every((g) => g.visibility === 'unknown' && g.postApproval === 'unknown')).toBe(true);

    const second = createImportJob(state, 'https://www.facebook.com/groups/alpha/', filters);
    state = await runJobToCompletion(second.state, second.job!.id);
    expect(state.groups).toHaveLength(2);
    expect(state.jobs[0]?.uniqueGroupsFound).toBe(1);
  });

  it('rejects an import with no valid URLs and creates no job', () => {
    const result = createImportJob(emptyStore(), 'not a url\nhttps://example.com/groups/x/', filters);
    expect(result.error).toBeTruthy();
    expect(result.job).toBeUndefined();
    expect(result.state.groups).toHaveLength(0);
  });

  it('imports CSV rows with typed metadata and warns about bad rows', async () => {
    const csv = [
      'url,name,member_count,visibility,category',
      'https://www.facebook.com/groups/alpha/,Alpha,12000,public,Gardening',
      'bad-url,Broken,5,public,None',
    ].join('\n');
    const created = createCsvImportJob(emptyStore(), csv, filters);
    expect(created.job).toBeTruthy();
    const state = await runJobToCompletion(created.state, created.job!.id);
    expect(state.groups).toHaveLength(1);
    expect(state.groups[0]).toMatchObject({
      name: 'Alpha',
      memberCount: 12000,
      memberCountType: 'approximate',
      visibility: 'public',
      category: 'Gardening',
    });
    expect(state.jobs[0]?.status).toBe('completed_with_warnings');
  });
});

describe('demo and keyword jobs stay honest', () => {
  it('demo discovery creates badged synthetic records only', async () => {
    const created = createDemoJob(emptyStore(), 'baking', filters);
    const state = await runJobToCompletion(created.state, created.job!.id);
    expect(state.groups.length).toBeGreaterThan(0);
    expect(state.groups.every((g) => g.demo)).toBe(true);
    // Hidden by default filters; visible when showDemo is on.
    expect(applyFilters(state.groups, { ...defaultResultFilters(), publicOnly: false })).toHaveLength(0);
    expect(applyFilters(state.groups, { ...defaultResultFilters(), publicOnly: false, showDemo: true }).length).toBe(state.groups.length);
  });

  it('unconfigured keyword provider fails visibly and invents nothing', async () => {
    const before = emptyStore();
    const created = createKeywordJob(before, 'gardening', filters);
    const state = await runJobToCompletion(created.state, created.job!.id);
    expect(state.groups).toHaveLength(0);
    expect(state.jobs[0]?.status).toBe('failed');
    expect(state.jobs[0]?.errors).toBeGreaterThan(0);
    expect(state.jobs[0]?.tasks.every((t) => t.safeErrorCode === 'provider_not_configured')).toBe(true);
  });

  it('cancelled queued jobs create no records', async () => {
    const created = createDemoJob(emptyStore(), 'baking\ngardening', filters);
    const cancelled = cancelJob(created.state, created.job!.id);
    const state = await runJobToCompletion(cancelled, created.job!.id);
    expect(state.jobs[0]?.status).toBe('cancelled');
    expect(state.groups).toHaveLength(0);
  });
});

describe('retry only failed tasks', () => {
  it('recovers a transient provider failure without duplicating records', async () => {
    let attempts = 0;
    const flaky: DiscoveryProvider = {
      key: 'demo',
      displayName: 'Flaky demo',
      description: 'test',
      termsNote: 'test',
      isConfigured: () => true,
      async search() {
        attempts += 1;
        if (attempts === 1) throw new Error('boom');
        return {
          candidates: [
            {
              name: 'Recovered Group',
              url: 'https://www.facebook.com/groups/recovered/',
              sourceKey: 'demo',
              observedAt: new Date().toISOString(),
              demo: true,
            },
          ],
          warnings: [],
        };
      },
    };
    const created = createDemoJob(emptyStore(), 'recovered', filters);
    // Two planned queries -> two tasks. The first throws, the second succeeds,
    // so the job finishes with warnings and the record is already saved once.
    let state = await runJobToCompletion(created.state, created.job!.id, {
      providers: { ...PROVIDERS, demo: flaky },
    });
    expect(state.groups).toHaveLength(1);
    expect(state.jobs[0]?.status).toBe('completed_with_warnings');
    expect(state.jobs[0]?.tasks.some((t) => t.status === 'failed')).toBe(true);

    // Retrying re-runs ONLY the failed task; its candidate dedupes into the
    // existing record instead of creating a duplicate.
    state = retryFailedTasks(state, created.job!.id);
    state = await runJobToCompletion(state, created.job!.id, {
      providers: { ...PROVIDERS, demo: flaky },
    });
    expect(state.groups).toHaveLength(1);
    expect(state.groups[0]?.name).toBe('Recovered Group');
    // Historical warnings remain on the job, so it stays completed_with_warnings.
    expect(state.jobs[0]?.status).toBe('completed_with_warnings');
    expect(state.jobs[0]?.tasks.every((t) => t.status === 'completed')).toBe(true);
  });
});

describe('manual records and evidence', () => {
  it('manual group with blank count stays Unknown (never 0)', () => {
    const result = addManualGroup(emptyStore(), { url: 'https://www.facebook.com/groups/manual-one/' });
    expect(result.error).toBeUndefined();
    expect(result.group?.memberCount).toBeNull();
    expect(result.group?.memberCountType).toBe('unknown');
    expect(result.group?.postApproval).toBe('unknown');
  });

  it('evidence updates only its own approval type and enforces verified rules', () => {
    const added = addManualGroup(emptyStore(), { url: 'https://www.facebook.com/groups/manual-two/', name: 'Two' });
    const base = added.state;
    const groupId = added.group!.id;
    const today = new Date().toISOString().slice(0, 10);

    const weakVerified = addEvidence(base, groupId, {
      approvalType: 'post',
      status: 'verified_auto_approval',
      evidenceType: 'observed_posts',
      evidenceNote: 'Posts seem to appear instantly based on recent activity.',
      checkedAt: today,
      confidence: 'high',
    });
    expect(weakVerified.error).toBeTruthy();

    const likely = addEvidence(base, groupId, {
      approvalType: 'post',
      status: 'likely_auto_approval',
      evidenceType: 'observed_posts',
      evidenceNote: 'Three posts today appeared within minutes, no review delay seen.',
      checkedAt: today,
      confidence: 'medium',
    });
    expect(likely.error).toBeUndefined();
    const group = likely.state.groups.find((g) => g.id === groupId);
    expect(group?.postApproval).toBe('likely_auto_approval');
    expect(group?.membershipApproval).toBe('unknown');
  });

  it('deleting a group cascades its evidence', () => {
    const added = addManualGroup(emptyStore(), { url: 'https://www.facebook.com/groups/manual-three/' });
    const groupId = added.group!.id;
    const withEvidence = addEvidence(added.state, groupId, {
      approvalType: 'membership',
      status: 'not_auto_approval',
      evidenceType: 'observed_setting',
      evidenceNote: 'Joining required answering membership questions and approval.',
      checkedAt: new Date().toISOString().slice(0, 10),
      confidence: 'high',
    });
    expect(withEvidence.state.evidence).toHaveLength(1);
    const deleted = deleteGroups(withEvidence.state, [groupId]);
    expect(deleted.groups).toHaveLength(0);
    expect(deleted.evidence).toHaveLength(0);
    expect(deleted.observations).toHaveLength(0);
  });
});

describe('demo dataset lifecycle', () => {
  it('seeds labeled fixtures + synthetic evidence, and clears only demo data', () => {
    let state = seedDemo(emptyStore());
    const manual = addManualGroup(state, { url: 'https://www.facebook.com/groups/real-manual/' });
    state = manual.state;
    expect(state.groups.filter((g) => g.demo)).toHaveLength(8);
    const gardeners = state.groups.find((g) => g.canonicalUrl.includes('demo-gardeners-exchange'));
    expect(gardeners?.postApproval).toBe('likely_auto_approval');

    state = clearDemoData(state);
    expect(state.groups.filter((g) => g.demo)).toHaveLength(0);
    expect(state.groups).toHaveLength(1);
  });
});

describe('persistence', () => {
  it('round-trips through the storage adapter and tolerates corruption', () => {
    const adapter = new MemoryAdapter();
    const { state } = addManualGroup(emptyStore(), { url: 'https://www.facebook.com/groups/persisted/' });
    expect(saveState(adapter, state)).toBe(true);
    expect(loadState(adapter).groups).toHaveLength(1);

    adapter.setItem('nightfinder.store.v1', '{broken json');
    expect(loadState(adapter).groups).toHaveLength(0);
  });
});
