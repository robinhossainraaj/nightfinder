import { useId, type ReactNode } from 'react';
import type { ApprovalStatus, GroupRecord, JobStatus } from '../lib/types';
import { APPROVAL_STATUS_LABELS, VISIBILITY_LABELS } from '../lib/evidence';

type IconProps = { size?: number };

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
});

export const IconOverview = ({ size = 19 }: IconProps) => (
  <svg {...base(size)}><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg>
);
export const IconSearch = ({ size = 19 }: IconProps) => (
  <svg {...base(size)}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.8-3.8" /></svg>
);
export const IconDatabase = ({ size = 19 }: IconProps) => (
  <svg {...base(size)}><ellipse cx="12" cy="5.5" rx="8" ry="3" /><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13" /><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></svg>
);
export const IconLayers = ({ size = 19 }: IconProps) => (
  <svg {...base(size)}><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></svg>
);
export const IconHistory = ({ size = 19 }: IconProps) => (
  <svg {...base(size)}><path d="M3.5 12a8.5 8.5 0 1 1 2.5 6" /><path d="M3.5 12H8" /><path d="M3.5 12 6 9.5" /><path d="M12 8v4l3 2" /></svg>
);
export const IconHealth = ({ size = 19 }: IconProps) => (
  <svg {...base(size)}><path d="M3 12h4l2.5-6 4 12L16 12h5" /></svg>
);
export const IconSettings = ({ size = 19 }: IconProps) => (
  <svg {...base(size)}><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.2 5.2l2.1 2.1M16.7 16.7l2.1 2.1M18.8 5.2l-2.1 2.1M7.3 16.7l-2.1 2.1" /></svg>
);
export const IconMenu = ({ size = 20 }: IconProps) => (
  <svg {...base(size)}><path d="M4 7h16M4 12h16M4 17h16" /></svg>
);
export const IconPlus = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}><path d="M12 5v14M5 12h14" /></svg>
);
export const IconDownload = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}><path d="M12 4v11M7.5 11 12 15.5 16.5 11" /><path d="M4 19.5h16" /></svg>
);
export const IconUpload = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 19.5h16" /></svg>
);
export const IconExternal = ({ size = 15 }: IconProps) => (
  <svg {...base(size)}><path d="M14 4h6v6" /><path d="M20 4 11 13" /><path d="M20 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5" /></svg>
);
export const IconCheck = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}><path d="m4.5 12.5 5 5 10-11" /></svg>
);
export const IconX = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}><path d="M5 5l14 14M19 5 5 19" /></svg>
);
export const IconCopy = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a1 1 0 0 1 1-1h9" /></svg>
);
export const IconAlert = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><path d="M12 3.5 22 20H2L12 3.5Z" /><path d="M12 10v4.5" /><path d="M12 17.3h.01" /></svg>
);
export const IconInfo = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 7.8h.01" /></svg>
);
export const IconMoon = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" /></svg>
);
export const IconSun = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19" /></svg>
);
export const IconRadar = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4.5" /><path d="M12 12 19 5" /><circle cx="16" cy="15.5" r="1" fill="currentColor" /></svg>
);
export const IconTrash = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}><path d="M4 7h16" /><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /><path d="M6 7v13a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7" /></svg>
);
export const IconRefresh = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}><path d="M20 12a8 8 0 1 1-2.5-5.8" /><path d="M20 3.5v4h-4" /></svg>
);
export const IconBookmark = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}><path d="M6 3.5h12V21l-6-4.2-6 4.2V3.5Z" /></svg>
);

/* ---------------- badges ---------------- */

export function ApprovalBadge({ status }: { status: ApprovalStatus }) {
  if (status === 'verified_auto_approval') {
    return (
      <span className="badge badge-success">
        <IconCheck /> {APPROVAL_STATUS_LABELS[status]}
      </span>
    );
  }
  if (status === 'likely_auto_approval') {
    return <span className="badge badge-warning">{APPROVAL_STATUS_LABELS[status]}</span>;
  }
  if (status === 'not_auto_approval') {
    return <span className="badge badge-danger">{APPROVAL_STATUS_LABELS[status]}</span>;
  }
  return <span className="badge">Unknown</span>;
}

export function VisibilityBadge({ visibility }: { visibility: GroupRecord['visibility'] }) {
  const cls = visibility === 'public' ? 'badge-info' : visibility === 'private' ? 'badge-warning' : '';
  return <span className={`badge ${cls}`}>{VISIBILITY_LABELS[visibility]}</span>;
}

export function DemoBadge() {
  return <span className="badge badge-demo">Demo</span>;
}

const JOB_LABELS: Record<JobStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  completed: 'Completed',
  completed_with_warnings: 'Completed with warnings',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const cls =
    status === 'completed'
      ? 'badge-success'
      : status === 'failed'
        ? 'badge-danger'
        : status === 'completed_with_warnings' || status === 'running'
          ? 'badge-warning'
          : '';
  return <span className={`badge ${cls}`}>{JOB_LABELS[status]}</span>;
}

/* ---------------- alerts & empty states ---------------- */

export function Alert({
  tone = 'info',
  title,
  children,
  icon,
}: {
  tone?: 'info' | 'warning' | 'danger' | 'success' | 'demo';
  title?: string;
  children: ReactNode;
  icon?: ReactNode;
}) {
  const cls = tone === 'warning' ? 'alert-warning' : tone === 'danger' ? 'alert-danger' : tone === 'success' ? 'alert-success' : tone === 'demo' ? 'alert-demo' : 'alert-info';
  return (
    <div className={`alert ${cls}`} role={tone === 'danger' ? 'alert' : 'status'}>
      {icon ?? (tone === 'info' || tone === 'success' ? <IconInfo /> : <IconAlert />)}
      <div>
        {title ? <strong>{title}</strong> : null}
        <div>{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <IconRadar size={30} />
      <h3>{title}</h3>
      {children ? <div>{children}</div> : null}
      {action}
    </div>
  );
}

/* ---------------- formatting ---------------- */

export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatMemberCount(group: Pick<GroupRecord, 'memberCount' | 'memberCountType'>): string {
  if (group.memberCount === null || group.memberCountType === 'unknown') return 'Unknown';
  return `${group.memberCount.toLocaleString()}${group.memberCountType === 'approximate' ? ' ≈' : ''}`;
}

/** Click-bar selector: replaces native dropdowns. Click an option to select it. */
export function ChipSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const labelId = useId();
  return (
    <div className="field" style={{ marginBottom: 0 }}>
      <span className="field-label" id={labelId}>
        {label}
      </span>
      <div className="chip-bar" role="group" aria-labelledby={labelId}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            className="chip-btn"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ConfirmModal({
  title,
  children,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="modal"
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <h2>{title}</h2>
        <div>{children}</div>
        <div className="row" style={{ marginTop: 18 }}>
          <button type="button" className="btn btn-danger" onClick={onConfirm}>
            {confirmLabel}
          </button>
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8'): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
