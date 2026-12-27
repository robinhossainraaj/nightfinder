import type { DiscoveryJob, TaskStatus } from '../lib/types';
import {
  Alert,
  EmptyState,
  IconRefresh,
  JobStatusBadge,
  formatDateTime,
} from './ui';

interface Props {
  jobs: DiscoveryJob[];
  selectedJobId: string | null;
  onSelectJob: (jobId: string) => void;
  onCancel: (jobId: string) => void;
  onRetry: (jobId: string) => void;
  onViewResults: (job: DiscoveryJob) => void;
  onGoDiscover: () => void;
}

const TASK_LABELS: Record<TaskStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

const TERMINAL = new Set(['completed', 'completed_with_warnings', 'failed', 'cancelled']);

export default function History({
  jobs,
  selectedJobId,
  onSelectJob,
  onCancel,
  onRetry,
  onViewResults,
  onGoDiscover,
}: Props) {
  const selected = jobs.find((j) => j.id === selectedJobId) ?? jobs[0] ?? null;

  if (jobs.length === 0) {
    return (
      <EmptyState
        title="No jobs yet"
        action={<button type="button" className="btn btn-primary" onClick={onGoDiscover}>Import groups</button>}
      >
        Import jobs and demo runs appear here.
      </EmptyState>
    );
  }

  if (!selected) return null;

  const progressPct =
    selected.queriesPlanned > 0
      ? Math.round((selected.queriesAttempted / selected.queriesPlanned) * 100)
      : selected.status === 'completed' || selected.status === 'completed_with_warnings'
        ? 100
        : 0;

  return (
    <div>
      <div className="sr-only" role="status" aria-live="polite">
        {`Job ${selected.kind} is ${selected.status}. ${selected.queriesAttempted} of ${selected.queriesPlanned} queries attempted.`}
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(240px, 320px) minmax(0, 1fr)' }}>
        <section className="card" aria-label="Jobs list">
          <h3 style={{ marginTop: 0 }}>Jobs</h3>
          <div style={{ display: 'grid', gap: 8 }}>
            {jobs.map((job) => (
              <button
                key={job.id}
                type="button"
                className="btn btn-ghost"
                style={{
                  justifyContent: 'flex-start',
                  textAlign: 'left',
                  borderColor: selected && job.id === selected.id ? 'var(--accent-cyan)' : 'var(--border)',
                  height: 'auto',
                  padding: '10px 12px',
                }}
                aria-current={selected && job.id === selected.id ? 'true' : undefined}
                onClick={() => onSelectJob(job.id)}
              >
                <span>
                  <span className="row" style={{ gap: 8 }}>
                    <JobStatusBadge status={job.status} />
                    <span className="mono">{job.kind}</span>
                  </span>
                  <span className="small" style={{ display: 'block', marginTop: 4 }}>
                    {formatDateTime(job.createdAt)} · {job.uniqueGroupsFound} group(s)
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="card" aria-label="Job detail">
          <div className="row-between">
            <h3 style={{ margin: 0 }}>
              {selected.kind === 'import' ? 'Import job' : selected.kind === 'demo' ? 'Demo job' : 'Job'}
            </h3>
            <JobStatusBadge status={selected.status} />
          </div>

          <div style={{ marginTop: 14 }}>
            <div className="progress-track" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100} aria-label="Job progress">
              <div className="progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
            <p className="small" style={{ marginTop: 8 }}>
              {selected.queriesAttempted}/{selected.queriesPlanned} queries · {selected.uniqueGroupsFound} group(s) ·{' '}
              {selected.errors} error(s)
            </p>
          </div>

          <dl className="kv" style={{ marginTop: 8 }}>
            <div><dt>Created</dt><dd>{formatDateTime(selected.createdAt)}</dd></div>
            {selected.finishedAt ? <div><dt>Finished</dt><dd>{formatDateTime(selected.finishedAt)}</dd></div> : null}
            <div><dt>Sources</dt><dd className="mono">{selected.sourceKeys.join(', ')}</dd></div>
            {selected.queryTerms.length > 0 ? (
              <div><dt>Terms</dt><dd>{selected.queryTerms.join(' · ')}</dd></div>
            ) : null}
          </dl>

          {selected.errorSummary ? (
            <div style={{ marginTop: 12 }}>
              <Alert tone="danger" title="Job failed">
                {selected.errorSummary}
              </Alert>
            </div>
          ) : null}

          {selected.warnings.length > 0 ? (
            <div style={{ marginTop: 12 }}>
              <Alert tone="warning" title="Warnings">
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {selected.warnings.slice(0, 12).map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
                {selected.warnings.length > 12 ? <div>…and {selected.warnings.length - 12} more.</div> : null}
              </Alert>
            </div>
          ) : null}

          <h4 style={{ marginBottom: 8, marginTop: 16 }}>Tasks</h4>
          <div className="table-wrap">
            <table className="data" style={{ minWidth: 620 }}>
              <thead>
                <tr>
                  <th scope="col">Source</th>
                  <th scope="col">Query</th>
                  <th scope="col">Status</th>
                  <th scope="col">Attempts</th>
                  <th scope="col">Results</th>
                  <th scope="col">Error</th>
                </tr>
              </thead>
              <tbody>
                {selected.tasks.map((t) => (
                  <tr key={t.id}>
                    <td><span className="mono">{t.providerKey}</span></td>
                    <td className="group-url-cell" style={{ maxWidth: 320 }}>{t.query ? t.query.slice(0, 140) : '—'}</td>
                    <td>
                      <span className={`badge ${t.status === 'completed' ? 'badge-success' : t.status === 'failed' ? 'badge-danger' : t.status === 'running' ? 'badge-warning' : ''}`}>
                        {TASK_LABELS[t.status]}
                      </span>
                    </td>
                    <td>{t.attemptCount}</td>
                    <td>{t.resultCount}</td>
                    <td><span className="mono">{t.safeErrorCode ?? '—'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="row" style={{ marginTop: 16 }}>
            {!TERMINAL.has(selected.status) ? (
              <button type="button" className="btn btn-danger" onClick={() => onCancel(selected.id)}>
                Cancel job
              </button>
            ) : null}
            {(selected.status === 'failed' || selected.status === 'completed_with_warnings') &&
            selected.tasks.some((t) => t.status === 'failed') ? (
              <button type="button" className="btn" onClick={() => onRetry(selected.id)}>
                <IconRefresh /> Retry failed tasks
              </button>
            ) : null}
            {TERMINAL.has(selected.status) && selected.uniqueGroupsFound > 0 ? (
              <button type="button" className="btn btn-primary" onClick={() => onViewResults(selected)}>
                View results
              </button>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
