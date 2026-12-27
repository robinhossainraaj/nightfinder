import type { DiscoveryJob, GroupRecord } from '../lib/types';
import type { OverviewStats } from '../lib/store';
import {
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
  onNewDiscovery,
  onOpenGroup,
  onViewJob,
  onGoResults,
}: Props) {
  const isEmpty = stats.savedGroups === 0 && stats.demoGroups === 0;

  return (
    <div>
      {isEmpty ? (
        <EmptyState
          title="No groups saved yet"
          action={
            <button type="button" className="btn btn-primary" onClick={onNewDiscovery}>
              <IconPlus /> Find groups
            </button>
          }
        >
          Search on Google in Discover and import the group links, or turn on demo mode to explore.
        </EmptyState>
      ) : (
        <div className="grid grid-4">
          <div className="card stat-card">
            <div className="stat-label">Saved groups</div>
            <div className="stat-value">{stats.savedGroups}</div>
            <div className="stat-hint">
              Real records{stats.demoGroups > 0 ? ` · +${stats.demoGroups} demo` : ''}
            </div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Checked recently</div>
            <div className="stat-value">{stats.checkedRecently}</div>
            <div className="stat-hint">Last 30 days</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Needs verification</div>
            <div className="stat-value">{stats.verificationNeeded}</div>
            <div className="stat-hint">Post approval Unknown</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Sources</div>
            <div className="stat-value">{stats.availableSources}</div>
            <div className="stat-hint">Available now</div>
          </div>
        </div>
      )}

      <div className="grid grid-2" style={{ marginTop: 16 }}>
        <section className="card" aria-label="Recent discovery jobs">
          <h3 style={{ marginTop: 0 }}>Recent jobs</h3>
          {jobs.length === 0 ? (
            <p className="small" style={{ margin: 0 }}>
              No jobs yet.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {jobs.slice(0, 5).map((job) => (
                <div key={job.id} className="row-between" style={{ borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
                  <div>
                    <div className="row" style={{ gap: 8 }}>
                      <JobStatusBadge status={job.status} />
                      <span className="mono">{job.kind}</span>
                    </div>
                    <div className="small" style={{ marginTop: 4 }}>
                      {formatDateTime(job.createdAt)} · {job.uniqueGroupsFound} group(s)
                    </div>
                  </div>
                  <button type="button" className="btn btn-sm" onClick={() => onViewJob(job.id)}>
                    View
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card" aria-label="Needs verification">
          <div className="row-between">
            <h3 style={{ margin: 0 }}>Needs verification</h3>
            {verificationNeeded.length > 0 ? (
              <button type="button" className="btn btn-sm btn-ghost" onClick={onGoResults}>
                Open database
              </button>
            ) : null}
          </div>
          {verificationNeeded.length === 0 ? (
            <p className="small" style={{ marginTop: 10, marginBottom: 0 }}>
              {isEmpty ? 'Nothing to verify yet.' : 'Every real record has post-approval evidence.'}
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
          <p className="small" style={{ marginTop: 10, marginBottom: 0 }}>
            {stats.unknownMemberCounts} unknown member count(s) · {stats.unknownVisibility} unknown visibility
          </p>
        </section>
      </div>
    </div>
  );
}
