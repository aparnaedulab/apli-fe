import { useState } from 'react';
import {
  EVAL_AREAS,
  EVAL_LABELS,
  fmtDate,
  type EvalArea,
  type Evaluation,
  type HealthState,
  type Internship,
  type Milestone,
} from '../../api/internships';
import './Mentoring.css';

/**
 * The faculty mentor's side of an internship - live status, milestones,
 * evaluations, attendance - shared by the student, the faculty mentor and the
 * placement cell. Each passes only the actions it may take; without one, the
 * part is read-only.
 */

const HEALTH_TONE: Record<HealthState, string> = {
  on_track: 'is-good',
  completed: 'is-good',
  behind: 'is-warn',
  ended: 'is-warn',
  quiet: 'is-bad',
  not_started: 'is-idle',
  waiting: 'is-idle',
  closed: 'is-idle',
};

export function HealthBadge({ health }: { health: Internship['health'] }) {
  return (
    <span className={`mt-pill ${HEALTH_TONE[health.state]}`} title={health.detail}>
      {health.label}
    </span>
  );
}

export function LiveStatus({ i }: { i: Internship }) {
  const open = i.milestones.filter((m) => m.state !== 'accepted');
  const overdue = i.milestones.filter((m) => m.state === 'overdue').length;
  return (
    <dl className="mt-status">
      <div>
        <dt>Status</dt>
        <dd>
          <HealthBadge health={i.health} />
          <span className="mt-sub">{i.health.detail}</span>
        </dd>
      </div>
      <div>
        <dt>Attendance</dt>
        <dd>
          {i.attendance.weeks ? `${i.attendance.days} days in ${i.attendance.weeks} week${i.attendance.weeks === 1 ? '' : 's'}` : 'Not recorded yet'}
          {i.attendance.perWeek !== null && <span className="mt-sub">{i.attendance.perWeek} days a week on average</span>}
        </dd>
      </div>
      <div>
        <dt>Milestones</dt>
        <dd>
          {i.milestones.length ? `${i.milestones.length - open.length} of ${i.milestones.length} accepted` : 'None set'}
          {overdue > 0 && <span className="mt-sub is-bad">{overdue} overdue</span>}
        </dd>
      </div>
      <div>
        <dt>Faculty mentor</dt>
        <dd>
          {i.facultyMentor?.name ?? 'Not assigned'}
          {i.evaluationDue && <span className="mt-sub is-warn">Evaluation due</span>}
        </dd>
      </div>
    </dl>
  );
}

const MILESTONE_LABEL: Record<Milestone['state'], { label: string; tone: string }> = {
  open: { label: 'Open', tone: 'is-idle' },
  overdue: { label: 'Overdue', tone: 'is-bad' },
  submitted: { label: 'Handed in', tone: 'is-warn' },
  accepted: { label: 'Accepted', tone: 'is-good' },
};

export function Milestones({
  milestones,
  busy,
  onAdd,
  onRemove,
  onReview,
  onSubmit,
  emptyText = 'No milestones set yet.',
}: {
  milestones: Milestone[];
  busy?: boolean;
  /** College or faculty mentor: set a new one. */
  onAdd?: (data: { title: string; dueDate: string }) => void;
  onRemove?: (id: string) => void;
  /** Faculty mentor: accept, or send back with what to change. */
  onReview?: (id: string, accept: boolean, feedback?: string) => void;
  /** Student: hand it in. */
  onSubmit?: (id: string, note: string) => void;
  emptyText?: string;
}) {
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');

  return (
    <div className="mt-milestones">
      {milestones.length === 0 ? (
        <p className="mt-muted">{emptyText}</p>
      ) : (
        <ul className="mt-list">
          {milestones.map((m) => (
            <li key={m.id}>
              <div className="mt-row">
                <b>{m.title}</b>
                <span className="mt-muted">due {fmtDate(m.dueDate)}</span>
                <span className={`mt-pill ${MILESTONE_LABEL[m.state].tone}`}>{MILESTONE_LABEL[m.state].label}</span>
              </div>
              {m.submissionNote && m.submittedAt && (
                <p className="mt-quote">
                  Handed in {fmtDate(m.submittedAt)}: {m.submissionNote}
                </p>
              )}
              {m.feedback && <p className="mt-quote is-mentor">{m.acceptedAt ? 'Mentor: ' : 'Sent back: '}{m.feedback}</p>}
              <div className="mt-actions">
                {onSubmit && m.state !== 'accepted' && m.state !== 'submitted' && (
                  <HandIn busy={busy} onSubmit={(note) => onSubmit(m.id, note)} again={Boolean(m.feedback)} />
                )}
                {onReview && m.state === 'submitted' && <Review busy={busy} onReview={(a, f) => onReview(m.id, a, f)} />}
                {onRemove && (m.state === 'open' || m.state === 'overdue') && (
                  <button type="button" className="mt-link" disabled={busy} onClick={() => onRemove(m.id)}>
                    Remove
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {onAdd && (
        <form
          className="mt-add"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim().length < 3 || !due) return;
            onAdd({ title: title.trim(), dueDate: due });
            setTitle('');
            setDue('');
          }}
        >
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New milestone, e.g. Project plan" maxLength={200} aria-label="Milestone" />
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due on" />
          <button type="submit" className="mt-btn" disabled={busy || title.trim().length < 3 || !due}>
            Add
          </button>
        </form>
      )}
    </div>
  );
}

function HandIn({ onSubmit, busy, again }: { onSubmit: (note: string) => void; busy?: boolean; again: boolean }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  if (!open) {
    return (
      <button type="button" className="mt-btn" onClick={() => setOpen(true)}>
        {again ? 'Hand in again' : 'Hand in'}
      </button>
    );
  }
  return (
    <div className="mt-form">
      <textarea
        rows={2}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="What you are handing in - a line or two, and a link if there is one."
        maxLength={3000}
        autoFocus
      />
      <div className="mt-actions">
        <button type="button" className="mt-btn is-primary" disabled={busy || note.trim().length < 10} onClick={() => onSubmit(note.trim())}>
          Hand it in
        </button>
        <button type="button" className="mt-link" onClick={() => setOpen(false)}>
          Cancel
        </button>
        {note.trim().length < 10 && <span className="mt-muted">At least 10 characters.</span>}
      </div>
    </div>
  );
}

function Review({ onReview, busy }: { onReview: (accept: boolean, feedback?: string) => void; busy?: boolean }) {
  const [feedback, setFeedback] = useState('');
  return (
    <div className="mt-form">
      <input value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Feedback (needed to send it back)" maxLength={2000} />
      <div className="mt-actions">
        <button type="button" className="mt-btn is-primary" disabled={busy} onClick={() => onReview(true, feedback.trim() || undefined)}>
          Accept
        </button>
        <button type="button" className="mt-btn" disabled={busy || !feedback.trim()} onClick={() => onReview(false, feedback.trim())}>
          Send back
        </button>
      </div>
    </div>
  );
}

export function Evaluations({ evaluations, emptyText }: { evaluations: Evaluation[]; emptyText: string }) {
  if (!evaluations.length) return <p className="mt-muted">{emptyText}</p>;
  return (
    <ul className="mt-list">
      {[...evaluations].reverse().map((e) => (
        <li key={e.id}>
          <div className="mt-row">
            <b>{e.overall.toFixed(1)} / 5</b>
            <span className="mt-muted">
              {fmtDate(e.at)} · {e.by}
            </span>
          </div>
          <table className="mt-scores">
            <tbody>
              {EVAL_AREAS.map((a) => (
                <tr key={a}>
                  <th scope="row">{EVAL_LABELS[a]}</th>
                  <td>
                    <span className="mt-dots" aria-label={`${e.scores[a]} out of 5`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <i key={n} className={n <= e.scores[a] ? 'on' : ''} />
                      ))}
                    </span>
                  </td>
                  <td className="mt-num">{e.scores[a]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-quote is-mentor">{e.note}</p>
        </li>
      ))}
    </ul>
  );
}

const BLANK = Object.fromEntries(EVAL_AREAS.map((a) => [a, 0])) as Record<EvalArea, number>;

export function EvaluationForm({ busy, onSave }: { busy?: boolean; onSave: (data: { scores: Record<EvalArea, number>; note: string }) => Promise<boolean> }) {
  const [scores, setScores] = useState(BLANK);
  const [note, setNote] = useState('');
  const complete = EVAL_AREAS.every((a) => scores[a] >= 1);
  const ok = complete && note.trim().length >= 20;

  return (
    <form
      className="mt-eval"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ok) return;
        if (await onSave({ scores, note: note.trim() })) {
          setScores(BLANK);
          setNote('');
        }
      }}
    >
      {EVAL_AREAS.map((a) => (
        <fieldset key={a} className="mt-scale">
          <legend>{EVAL_LABELS[a]}</legend>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={scores[a] === n ? 'is-on' : ''}>
              <input type="radio" name={a} value={n} checked={scores[a] === n} onChange={() => setScores({ ...scores, [a]: n })} />
              {n}
            </label>
          ))}
        </fieldset>
      ))}
      <p className="mt-muted">1 is poor, 3 is as expected, 5 is outstanding.</p>
      <textarea
        rows={3}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="What went well, and what to work on. The student and the college read this."
        maxLength={3000}
      />
      <div className="mt-actions">
        <button type="submit" className="mt-btn is-primary" disabled={busy || !ok}>
          Save evaluation
        </button>
        {!complete ? (
          <span className="mt-muted">Rate all five areas.</span>
        ) : (
          note.trim().length < 20 && <span className="mt-muted">Write at least 20 characters.</span>
        )}
      </div>
    </form>
  );
}
