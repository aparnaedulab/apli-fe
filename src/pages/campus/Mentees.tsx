import { useCallback, useEffect, useState } from 'react';
import CampusLayout from './CampusLayout';
import { ApiError } from '../../api/client';
import { fmtDate, internshipApi, type CollegeInternship } from '../../api/internships';
import { useAuth } from '../../auth/AuthContext';
import { Evaluations, EvaluationForm, HealthBadge, LiveStatus, Milestones } from '../shared/Mentoring';
import { LogReview } from './Internships';
import '../shared/Internships.css';

/**
 * The faculty mentor's desk: only the students the college assigned to them.
 * What needs them is counted first - weeks to read, milestones handed in,
 * evaluations due - then each mentee's live status.
 */
export default function Mentees() {
  const { hasModule } = useAuth();
  const [rows, setRows] = useState<CollegeInternship[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<'running' | 'all'>('running');

  const load = useCallback(() => {
    internshipApi
      .mentees()
      .then(setRows)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load your mentees.'));
  }, []);
  useEffect(load, [load]);

  if (!hasModule('compliance.internships')) {
    return (
      <CampusLayout>
        <header className="page-head">
          <div>
            <p className="eyebrow">Faculty mentor</p>
            <h1>My mentees</h1>
            <p className="page-lede">Your institution has not switched internship management on.</p>
          </div>
        </header>
      </CampusLayout>
    );
  }

  const running = (rows ?? []).filter((r) => r.status === 'APPROVED' || r.status === 'ONGOING');
  const shown = filter === 'running' ? running : rows ?? [];
  const toRead = running.reduce((n, r) => n + r.logs.filter((l) => !l.reviewedAt).length, 0);
  const handedIn = running.reduce((n, r) => n + r.milestones.filter((m) => m.state === 'submitted').length, 0);
  const due = running.filter((r) => r.evaluationDue).length;
  const attention = running.filter((r) => r.health.state === 'behind' || r.health.state === 'quiet').length;

  return (
    <CampusLayout>
      <header className="page-head">
        <div>
          <p className="eyebrow">Faculty mentor</p>
          <h1>My mentees</h1>
          <p className="page-lede">
            The students your college asked you to mentor on their internships. Read each week, check milestones, and
            evaluate every four weeks - the college closes an internship only after your evaluation.
          </p>
        </div>
      </header>

      {error && <p className="alert alert-error">{error}</p>}

      {rows && (
        <div className="stat-row">
          <Stat label="Mentees on internship" value={running.length} />
          <Stat label="Weeks to read" value={toRead} />
          <Stat label="Milestones handed in" value={handedIn} />
          <Stat label="Evaluations due" value={due} />
          <Stat label="Behind or gone quiet" value={attention} />
        </div>
      )}

      <div className="tabs" role="tablist">
        {(
          [
            ['running', 'On internship'],
            ['all', 'All, including closed'],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={filter === k} className={`tab ${filter === k ? 'is-current' : ''}`} onClick={() => setFilter(k)}>
            {label}
          </button>
        ))}
      </div>

      <div className={`int-split ${open ? 'has-panel' : ''}`}>
        <div>
          {rows === null && !error && <p className="muted">Loading…</p>}
          {rows && shown.length === 0 && (
            <div className="empty">
              <p>
                {rows.length === 0
                  ? 'No students are assigned to you yet. Your placement cell assigns mentees from its Internships page.'
                  : 'None of your mentees is on an internship right now.'}
              </p>
            </div>
          )}
          {shown.length > 0 && (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Internship</th>
                    <th>Status</th>
                    <th>Needs you</th>
                    <th className="num">Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const unread = r.logs.filter((l) => !l.reviewedAt).length;
                    const needs = [
                      unread && `${unread} week${unread === 1 ? '' : 's'} to read`,
                      r.milestones.filter((m) => m.state === 'submitted').length && 'Milestone handed in',
                      r.evaluationDue && 'Evaluation due',
                    ].filter(Boolean);
                    return (
                      <tr
                        key={r.id}
                        className={`int-row ${open === r.id ? 'is-open' : ''}`}
                        onClick={() => setOpen(r.id)}
                        tabIndex={0}
                        onKeyDown={(e) => e.key === 'Enter' && setOpen(r.id)}
                      >
                        <td>
                          <b>{r.student.name}</b>
                          <div className="muted">{r.student.course ?? r.student.prn ?? ''}</div>
                        </td>
                        <td>
                          {r.role}
                          <div className="muted">
                            {r.organisation} · {fmtDate(r.startDate)} – {fmtDate(r.endDate)}
                          </div>
                        </td>
                        <td>
                          <HealthBadge health={r.health} />
                        </td>
                        <td className="muted">{needs.length ? needs.join(' · ') : 'Nothing'}</td>
                        <td className="num">
                          {r.hoursLogged}
                          {r.requiredHours ? ` / ${r.requiredHours}` : ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {open && <MenteePanel key={open} id={open} onClose={() => setOpen(null)} onChanged={load} />}
      </div>
    </CampusLayout>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat">
      <p className="stat-value">{value}</p>
      <p className="stat-label">{label}</p>
    </div>
  );
}

function MenteePanel({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const [i, setI] = useState<CollegeInternship | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    internshipApi
      .mentee(id)
      .then(setI)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load this internship.'));
  }, [id]);

  async function act(fn: () => Promise<{ internship: CollegeInternship }>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      setI((await fn()).internship);
      onChanged();
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'That did not work.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!i) {
    return (
      <aside className="int-panel">
        <p className="muted">{error ?? 'Loading…'}</p>
      </aside>
    );
  }

  const running = i.status === 'APPROVED' || i.status === 'ONGOING';
  const started = new Date(i.startDate).getTime() <= Date.now();

  return (
    <aside className="int-panel" aria-label={`${i.student.name}'s internship`}>
      <div className="int-panel-head">
        <div>
          <h2>{i.student.name}</h2>
          <p className="muted">
            {i.role} · {i.organisation} · {fmtDate(i.startDate)} – {fmtDate(i.endDate)}
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>

      {error && <p className="alert alert-error">{error}</p>}

      <section className="int-block">
        <h3>Live status</h3>
        <LiveStatus i={i} />
        <p className="muted" style={{ marginTop: 10 }}>
          {i.hoursLogged} h logged{i.requiredHours ? ` of ${i.requiredHours} needed` : ''} · {i.logs.length} week
          {i.logs.length === 1 ? '' : 's'} · credits {i.credits ?? '—'}
          {i.mentorName ? ` · mentor at ${i.organisation}: ${i.mentorName}` : ''}
        </p>
      </section>

      {running && (
        <section className="int-block">
          <h3>Evaluate</h3>
          {!started ? (
            <p className="muted">The internship has not started yet.</p>
          ) : (
            <>
              <p className="muted">
                {i.evaluationDue
                  ? 'An evaluation is due. Rate each area and write a few sentences.'
                  : 'Not due yet - you evaluate every four weeks and once at the end. You can add one at any time.'}
              </p>
              <EvaluationForm busy={busy} onSave={(d) => act(() => internshipApi.evaluate(i.id, d))} />
            </>
          )}
        </section>
      )}

      <section className="int-block">
        <h3>Your evaluations</h3>
        <Evaluations evaluations={i.evaluations} emptyText="None yet." />
      </section>

      <section className="int-block">
        <h3>Milestones</h3>
        <Milestones
          milestones={i.milestones}
          busy={busy}
          onAdd={running ? (d) => act(() => internshipApi.mentorAddMilestone(i.id, d)) : undefined}
          onRemove={running ? (mid) => act(() => internshipApi.mentorRemoveMilestone(i.id, mid)) : undefined}
          onReview={(mid, accept, feedback) => act(() => internshipApi.reviewMilestone(i.id, mid, { accept, feedback }))}
          emptyText="No milestones yet. Set the pieces of work you expect, with dates."
        />
      </section>

      <section className="int-block">
        <h3>Weekly logs</h3>
        {i.logs.length === 0 ? (
          <p className="muted">No weeks logged yet.</p>
        ) : (
          <ul className="int-log-list">
            {[...i.logs].reverse().map((l) => (
              <li key={l.id}>
                <div className="int-log-head">
                  <b>Week of {fmtDate(l.weekStart)}</b>
                  <span className="muted">
                    {l.hours} h{l.daysPresent !== null ? ` · ${l.daysPresent} day${l.daysPresent === 1 ? '' : 's'}` : ''}
                  </span>
                  {l.reviewedAt ? (
                    <span className="pill pill-pass">Read</span>
                  ) : (
                    <LogReview onReview={(n) => void act(() => internshipApi.mentorReviewLog(i.id, l.id, n))} />
                  )}
                </div>
                <p>{l.summary}</p>
                {l.reviewerNote && <p className="int-note">Note: {l.reviewerNote}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}
