import { useAccess } from '../pages/company-app/access';
import { useEffect, useState } from 'react';
import { ApiError } from '../api/client';
import { companyInviteApi } from '../api/interviewInvites';
import { interviewProcessApi, type InterviewProcessSummary } from '../api/companyInterviews';
import './InviteToInterview.css';

interface Props {
  candidateId: string;
  candidateName: string;
  /** Optional: pre-fill role name from simulation/job context */
  defaultRole?: string;
  /** The job they applied for: its own rounds are offered first. */
  job?: { id: string; title: string };
  /** Beside a more important button: drawn as the second choice. */
  quiet?: boolean;
  /** Called once the invite has gone, e.g. to shortlist the application too. */
  onSent?: () => void;
}

/** Stands for "the job's own rounds" in the list. */
const JOB = 'job';

/** Now, as a date-and-time box wants it. */
export const localNow = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

const msg = (e: unknown, fb: string) => (e instanceof ApiError ? e.message : fb);

/**
 * Drop-in button that opens an inline form to invite a student to an
 * interview: the rounds of the job they applied for, or one of the company's
 * own processes.
 */
export default function InviteToInterview({ candidateId, candidateName, defaultRole, job, quiet, onSent }: Props) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const { edits } = useAccess();

  // Inviting is part of running interviews, or of working a job's applicants.
  if (!edits('interviews') && !edits('jobs')) return null;

  if (sent) {
    return (
      <span className="iti-sent">
        <span aria-hidden="true">✓</span> Interview invite sent to {candidateName}.
      </span>
    );
  }

  return open ? (
    <InviteForm
      candidateId={candidateId}
      candidateName={candidateName}
      defaultRole={defaultRole}
      job={job}
      onCancel={() => setOpen(false)}
      onSent={() => {
        setSent(true);
        onSent?.();
      }}
    />
  ) : (
    <button type="button" className={`sa-btn is-small ${quiet ? 'is-ghost' : ''}`} onClick={() => setOpen(true)}>
      Invite to interview
    </button>
  );
}

function InviteForm({
  candidateId,
  candidateName,
  defaultRole,
  job,
  onCancel,
  onSent,
}: {
  candidateId: string;
  candidateName: string;
  defaultRole?: string;
  job?: Props['job'];
  onCancel: () => void;
  onSent: () => void;
}) {
  const [processes, setProcesses] = useState<InterviewProcessSummary[] | null>(null);
  const [processId, setProcessId] = useState(job ? JOB : '');
  const [role, setRole] = useState(job?.title ?? defaultRole ?? '');
  const [startsAt, setStartsAt] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    interviewProcessApi
      .list()
      .then((ps) => {
        const active = ps.filter(
          // The job's own rounds are already the first choice.
          (p) => p.status !== 'ARCHIVED' && p.roundCount > 0 && (!job || (p.jobId !== job.id && p.title !== job.title)),
        );
        setProcesses(active);
        if (!job && active.length === 1) setProcessId(active[0]!.id);
      })
      .catch(() => setProcesses([]));
  }, [job?.id, job?.title]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!processId) { setError('Choose an interview process.'); return; }
    if (!role.trim()) { setError('Enter the role name.'); return; }
    setBusy(true);
    setError(null);
    try {
      await companyInviteApi.send({
        candidateId,
        ...(processId === JOB && job ? { jobId: job.id } : { processId }),
        startsAt: startsAt ? new Date(startsAt).toISOString() : undefined,
        role: role.trim(),
        message: message.trim() || undefined,
      });
      onSent();
    } catch (e) {
      setError(msg(e, 'Could not send the invite.'));
      setBusy(false);
    }
  }

  return (
    <form className="iti-form" onSubmit={submit}>
      <h3 className="iti-title">Invite {candidateName} to interview</h3>

      <label className="iti-field">
        <span>Rounds</span>
        {processes === null ? (
          <span className="iti-loading">Loading your processes…</span>
        ) : processes.length === 0 && !job ? (
          <span className="iti-warn">
            No interview process with rounds yet.{' '}
            <a href="/company/interviews/new" target="_blank" rel="noreferrer">
              Build one first →
            </a>
          </span>
        ) : (
          <select value={processId} onChange={(e) => setProcessId(e.target.value)} required>
            {job ? <option value={JOB}>This job's own rounds</option> : <option value="">Choose an interview process</option>}
            {processes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.roundCount} round{p.roundCount === 1 ? '' : 's'})
              </option>
            ))}
          </select>
        )}
      </label>

      {!job && <label className="iti-field">
        <span>Role</span>
        <input
          type="text"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          placeholder="e.g. Software Engineer Intern"
          maxLength={120}
          required
        />
      </label>}

      <label className="iti-field">
        <span>First round, date and time <i>optional, you can set it later</i></span>
        <input type="datetime-local" value={startsAt} min={localNow()} onChange={(e) => setStartsAt(e.target.value)} />
      </label>

      <label className="iti-field">
        <span>Message <i>optional</i></span>
        <textarea
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="A short note to the candidate — what to expect, when, any preparation…"
          maxLength={1000}
        />
      </label>

      {error && <p className="iti-error">{error}</p>}

      <div className="iti-actions">
        <button type="submit" className="sa-btn" disabled={busy || !processId}>
          {busy ? 'Sending…' : 'Send invite'}
        </button>
        <button type="button" className="sa-quiet" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
