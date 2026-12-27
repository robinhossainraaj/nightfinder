import type { DiscoveryJob, GroupRecord } from '../lib/types';
import type { OverviewStats } from '../lib/store';
import {
  Alert,
  ApprovalBadge,
  DemoBadge,
  EmptyState,
  IconPlus,
  JobStatusBadge,
  formatDateTime,
} from './ui';

interface Props {
  stats: OverviewStats;
  jobs: DiscoveryJob[];
  verificationNeeded: GroupRecord[];
  demoMode: boolean;
  onNewDiscovery: () => void;
  onOpenGroup: (group: GroupRecord, trigger?: HTMLElement | null) => void;
  onViewJob: (jobId: string) => void;
  onGoResults: () => void;
}

export default function Overview({
  stats,
  jobs,
  verificationNeeded,
  demoMode,
  onNewDiscovery,
  onOpenGroup,
  onViewJob,
  onGoResults,
}: Props) {
  const isEmpty = stats.savedGroups === 0 && stats.demoGroups === 0;

  return (
    <div>
      <div className="row-between">
        <div>
          <h2 className="page-title">Overview</h2>
          <p className="page-sub">
            Your saved group database at a glance. Every number is derived from records stored in this browser —
            nothing is estimated or invented.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onNewDiscovery}>
          <IconPlus /> New discovery
        </button>
      </div>

      {demoMode ? (
        <div style={{ marginTop: 16 }}>
          <Alert tone="demo" title="Demo mode is on">
            Synthetic demo records are badged and excluded from the counts below unless labeled. Turn demo mode off in
            Settings when you no longer need them.
          </Alert>
        </div>
      ) : null}

      {isEmpty ? (
        <div style={{ marginTop: 16 }}>
          <EmptyState
            title="No groups saved yet"
            action={
              <button type="button" className="btn btn-primary" onClick={onNewDiscovery}>
                Import your first group URL
              </button>
            }
          >
            Your workspace is ready. Connect a permitted discovery source under Sources &amp; Health, import group
            URLs, or enable demo mode to explore with synthetic data. Counts stay at zero until real records exist.
          </EmptyState>
        </div>
      ) : (
        <div className="grid grid-4" style={{ marginTop: 16 }}>
          <div className="card stat-card">
            <div className="stat-label">Saved groups</div>
            <div className="stat-value">{stats.savedGroups}</div>
            <div className="stat-hint">
              Real records stored locally{stats.demoGroups > 0 ? ` · +${stats.demoGroups} demo` : ''}
            </div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Checked in last 30 days</div>
            <div className="stat-value">{stats.checkedRecently}</div>
            <div className="stat-hint">Based on last-checked / last-seen dates</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Verification needed</div>
            <div className="stat-value">{stats.verificationNeeded}</div>
            <div className="stat-hint">Post approval still Unknown</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Sources available</div>
            <div className="stat-value">{stats.availableSources}</div>
            <div className="stat-hint">Configured providers in this build</div>
          </div>
        </div>
      )}

      <div className="grid grid-2" style={{ marginTop: 16 }}>
        <section className="card" aria-label="Recent discovery jobs">
          <div className="row-between">
            <h3 style={{ margin: 0 }}>Recent discovery jobs</h3>
          </div>
          {jobs.length === 0 ? (
            <p className="small" style={{ marginTop: 10 }}>
              No jobs yet. Import jobs and demo jobs will appear here with per-source counts and warnings.
            </p>
          ) : (
            <div style={{ marginTop: 10, display: 'grid', gap: 10 }}>
              {jobs.slice(0, 5).map((job) => (
                <div key={job.id} className="row-between" style={{ borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
                  <div>
                    <div className="row" style={{ gap: 8 }}>
                      <JobStatusBadge status={job.status} />
                      <span className="mono">{job.kind}</span>
                    </div>
                    <div className="small" style={{ marginTop: 4 }}>
                      {formatDateTime(job.createdAt)} · {job.uniqueGroupsFound} unique group(s) ·{' '}
                      {job.candidatesFound} candidate(s)
                      {job.queryTerms.length > 0 ? ` · “${job.queryTerms.slice(0, 2).join('”, “')}”` : ''}
                    </div>
                  </div>
                  <button type="button" className="btn btn-sm" onClick={() => onViewJob(job.id)}>
                    View job
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card" aria-label="Needs verification">
          <div className="row-between">
            <h3 style={{ margin: 0 }}>Verification needed</h3>
            {verificationNeeded.length > 0 ? (
              <button type="button" className="btn btn-sm btn-ghost" onClick={onGoResults}>
                Open database
              </button>
            ) : null}
          </div>
          {verificationNeeded.length === 0 ? (
            <p className="small" style={{ marginTop: 10 }}>
              {isEmpty
                ? 'Nothing to verify yet — records appear here after import.'
                : 'Every saved real record has post-approval evidence recorded. Unknown stays Unknown until evidence exists.'}
            </p>
          ) : (
            <div style={{ marginTop: 10, display: 'grid', gap: 10 }}>
              {verificationNeeded.slice(0, 5).map((g) => (
                <div key={g.id} className="row-between" style={{ borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
                  <div style={{ minWidth: 0 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '2px 4px', justifyContent: 'flex-start' }}
                      onClick={(e) => onOpenGroup(g, e.currentTarget)}
                    >
                      <strong>{g.name ?? 'Unnamed group'}</strong>
                    </button>
                    <div className="row" style={{ gap: 6, marginTop: 2 }}>
                      <ApprovalBadge status={g.postApproval} />
                      {g.demo ? <DemoBadge /> : null}
                    </div>
                  </div>
                  <span className="small muted">{formatDateTime(g.lastCheckedAt ?? g.lastSeenAt)}</span>
                </div>
              ))}
            </div>
          )}
          <p className="small" style={{ marginTop: 10 }}>
            {stats.unknownMemberCounts} record(s) have unknown member counts and {stats.unknownVisibility} have
            unknown visibility. Unknown is shown as-is, never as zero.
          </p>
        </section>
      </div>
    </div>
  );
}
