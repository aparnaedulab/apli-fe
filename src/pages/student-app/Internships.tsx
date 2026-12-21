import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  fmtDate,
  internshipApi,
  mondayOf,
  suggestCredits,
  type ImportableOffer,
  type Internship,
  type InternshipStatus,
  type ProposalInput,
} from '../../api/internships';
import Shell from './Shell';
import { Evaluations, LiveStatus, Milestones } from '../shared/Mentoring';
import './prepare.css';
import { useCollegeWord } from '../../lib/collegeWord';

const STATUS: Record<InternshipStatus, { label: string; tone: string }> = {
  PROPOSED: { label: 'Waiting for your college', tone: '' },
  APPROVED: { label: 'Approved', tone: 'is-green' },
  ONGOING: { label: 'Ongoing', tone: 'is-green' },
  COMPLETED: { label: 'Completed', tone: 'is-green' },
  REJECTED: { label: 'Not approved', tone: 'is-red' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'is-off' },
};

const EMPTY: ProposalInput = {
  organisation: '',
  role: '',
  mode: 'On-site',
  startDate: '',
  endDate: '',
  hoursPerWeek: undefined,
  mentorName: '',
  mentorEmail: '',
};

/**
 * /student/internships - the NEP internship record: propose one (or bring in
 * an offer from here), log each week's hours once the college approves it,
 * and see the mentor's evaluation, credits and certificate at the end.
 */
export default function Internships() {
  const { word } = useCollegeWord();
  const { hasModule } = useAuth();
  const on = hasModule('compliance.internships');
  const [list, setList] = useState<Internship[] | null>(null);
  const [importable, setImportable] = useState<ImportableOffer[]>([]);
  const [form, setForm] = useState<ProposalInput | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    internshipApi
      .mine()
      .then((r) => {
        setList(r.internships);
        setImportable(r.importable);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    if (on) load();
  }, [on, load]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      load();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!form) return;
    const ok = await run(() => (editing ? internshipApi.editProposal(editing, form) : internshipApi.propose(form)));
    if (ok) {
      setForm(null);
      setEditing(null);
    }
  };

  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">Internships</p>
          <h1>
            Your <span className="sa-mark">internships</span>
          </h1>
          <p className="sa-lede">
            Internships that count for credit under NEP. Add one, your {word} approves it, you log your hours each
            week, and your mentor evaluates you at the end. The credits then go to your ABC account.
          </p>
        </div>
      </section>

      <div className="sa-wrap mt">
        {!on && <p className="sa-empty">Internship records are not switched on for your university yet.</p>}
        {error && <p className="sa-alert">{error}</p>}

        {on && !form && (
          <div className="pp-row" style={{ marginBottom: 18 }}>
            <button type="button" className="sa-btn" onClick={() => setForm({ ...EMPTY })}>
              Add an internship
            </button>
          </div>
        )}

        {on && importable.length > 0 && !form && (
          <section className="pp-panel">
            <h2>From your offers here</h2>
            <p className="pp-note">You accepted these on Apli. Add one and the details are filled in for you.</p>
            <ul className="pp-tasks">
              {importable.map((o) => (
                <li key={o.applicationId}>
                  <span>
                    {o.role} · {o.organisation}
                    <small>
                      {o.startDate ? `From ${fmtDate(o.startDate)}` : 'Start date not set'}
                      {o.months ? ` · ${o.months} months` : ''}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="pp-link"
                    disabled={busy}
                    onClick={() => run(() => internshipApi.importOffer(o.applicationId))}
                  >
                    Add →
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {on && form && (
          <ProposalForm
            form={form}
            editing={Boolean(editing)}
            busy={busy}
            onChange={setForm}
            onSave={save}
            onCancel={() => {
              setForm(null);
              setEditing(null);
            }}
          />
        )}

        {on && list === null && !error && <p className="sa-loading">Loading…</p>}
        {on && list?.length === 0 && !form && (
          <p className="sa-empty">No internships yet. Add one to start the record your {word} needs for credits.</p>
        )}
        {on &&
          list?.map((i) => (
            <InternshipCard
              key={i.id}
              i={i}
              busy={busy}
              onRun={run}
              onEdit={() => {
                setEditing(i.id);
                setForm({
                  organisation: i.organisation,
                  role: i.role,
                  mode: i.mode ?? 'On-site',
                  startDate: i.startDate.slice(0, 10),
                  endDate: i.endDate.slice(0, 10),
                  hoursPerWeek: i.hoursPerWeek ?? undefined,
                  mentorName: i.mentorName ?? '',
                  mentorEmail: i.mentorEmail ?? '',
                });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ))}
      </div>
    </Shell>
  );
}

function ProposalForm({
  form,
  editing,
  busy,
  onChange,
  onSave,
  onCancel,
}: {
  form: ProposalInput;
  editing: boolean;
  busy: boolean;
  onChange: (f: ProposalInput) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const { word } = useCollegeWord();
  const set = <K extends keyof ProposalInput>(k: K, v: ProposalInput[K]) => onChange({ ...form, [k]: v });
  const credits = suggestCredits(form.hoursPerWeek, form.startDate, form.endDate);
  const ready =
    form.organisation.trim() && form.role.trim() && form.startDate && form.endDate && form.endDate >= form.startDate;

  return (
    <section className="pp-panel">
      <h2>{editing ? 'Change your internship' : 'Add an internship'}</h2>
      <div className="pp-two">
        <label className="pp-field">
          <span>Organisation</span>
          <input value={form.organisation} maxLength={200} onChange={(e) => set('organisation', e.target.value)} />
        </label>
        <label className="pp-field">
          <span>Role</span>
          <input value={form.role} maxLength={200} onChange={(e) => set('role', e.target.value)} />
        </label>
        <label className="pp-field">
          <span>Where</span>
          <select value={form.mode} onChange={(e) => set('mode', e.target.value)}>
            <option>On-site</option>
            <option>Remote</option>
            <option>Hybrid</option>
          </select>
        </label>
        <label className="pp-field">
          <span>Hours a week</span>
          <input
            type="number"
            min={1}
            max={60}
            value={form.hoursPerWeek ?? ''}
            onChange={(e) => set('hoursPerWeek', e.target.value ? Number(e.target.value) : undefined)}
          />
        </label>
        <label className="pp-field">
          <span>Starts</span>
          <input type="date" value={form.startDate} onChange={(e) => set('startDate', e.target.value)} />
        </label>
        <label className="pp-field">
          <span>Ends</span>
          <input type="date" value={form.endDate} min={form.startDate} onChange={(e) => set('endDate', e.target.value)} />
        </label>
        <label className="pp-field">
          <span>Mentor's name</span>
          <input value={form.mentorName} maxLength={120} onChange={(e) => set('mentorName', e.target.value)} />
        </label>
        <label className="pp-field">
          <span>Mentor's email</span>
          <input type="email" value={form.mentorEmail} maxLength={200} onChange={(e) => set('mentorEmail', e.target.value)} />
          <small>Your mentor gets a link to evaluate you at the end. No account needed. You can add them later.</small>
        </label>
      </div>
      {credits !== null && <p className="pp-note">About {credits} credits, at 30 hours a credit. Your college sets the final number.</p>}
      <div className="pp-row">
        <button type="button" className="sa-btn" disabled={busy || !ready} onClick={onSave}>
          {busy ? 'Saving…' : editing ? 'Save changes' : `Send to my ${word}`}
        </button>
        <button type="button" className="pp-link" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </section>
  );
}

function InternshipCard({
  i,
  busy,
  onRun,
  onEdit,
}: {
  i: Internship;
  busy: boolean;
  onRun: (fn: () => Promise<unknown>) => Promise<boolean>;
  onEdit: () => void;
}) {
  const { word } = useCollegeWord();
  const [week, setWeek] = useState(mondayOf(new Date()));
  const [hours, setHours] = useState('');
  const [days, setDays] = useState('');
  const [summary, setSummary] = useState('');
  const s = STATUS[i.status] && { ...STATUS[i.status], label: STATUS[i.status].label.replace('your college', `your ${word}`) };
  const running = i.status === 'APPROVED' || i.status === 'ONGOING';
  const need = i.requiredHours;
  const pct = need ? Math.min(100, Math.round((100 * i.hoursLogged) / need)) : null;

  const log = async () => {
    const ok = await onRun(() =>
      internshipApi.addLog(i.id, {
        weekOf: week,
        hours: Number(hours),
        summary: summary.trim(),
        daysPresent: days === '' ? undefined : Number(days),
      }),
    );
    if (ok) {
      setHours('');
      setDays('');
      setSummary('');
    }
  };

  return (
    <section className="pp-panel">
      <div className="pp-row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>
          {i.role} · {i.organisation}
        </h2>
        <span className={`pp-badge ${s.tone}`}>{s.label}</span>
      </div>
      <p className="pp-note">
        {fmtDate(i.startDate)} to {fmtDate(i.endDate)}
        {i.mode && ` · ${i.mode}`}
        {i.hoursPerWeek && ` · ${i.hoursPerWeek} hours a week`}
        {i.mentorName && ` · Company mentor: ${i.mentorName}`}
      </p>
      {i.decisionNote && <p className="pp-explain">Your college: {i.decisionNote}</p>}

      {(running || i.status === 'COMPLETED') && (
        <div style={{ margin: '14px 0' }}>
          <LiveStatus i={i} />
        </div>
      )}

      {(running || i.status === 'COMPLETED') && (
        <ul className="pp-bars" style={{ marginBottom: 12 }}>
          <li>
            <span>Hours logged</span>
            <span className="pp-track" aria-hidden="true">
              <span style={{ width: `${pct ?? 0}%` }} />
            </span>
            <b>
              {i.hoursLogged}
              {need ? `/${need}` : ''}
            </b>
          </li>
        </ul>
      )}

      <div className="pp-row" style={{ gap: 18, fontSize: 14 }}>
        {(i.credits ?? i.suggestedCredits) !== null && (
          <span>
            Credits: <b>{i.credits ?? i.suggestedCredits}</b>
            {i.credits === null && ' (suggested)'}
          </span>
        )}
        {i.evaluation && (
          <span>
            Company mentor's evaluation: <b>{i.evaluation.score}/5</b>
          </span>
        )}
        {i.abcSubmittedAt && <span className="pp-badge is-green">Credits sent to ABC on {fmtDate(i.abcSubmittedAt)}</span>}
        {i.certificateUrl && (
          <a href={i.certificateUrl} target="_blank" rel="noreferrer">
            Certificate →
          </a>
        )}
        {i.letter && (
          <button type="button" className="sa-btn is-small" onClick={() => void internshipApi.myLetter(i.id).catch(() => undefined)}>
            Download completion letter
          </button>
        )}
      </div>
      {i.evaluation?.note && <p className="pp-explain" style={{ marginTop: 10 }}>"{i.evaluation.note}"</p>}

      {i.status === 'PROPOSED' && (
        <div className="pp-row" style={{ marginTop: 12 }}>
          <button type="button" className="pp-link" disabled={busy} onClick={onEdit}>
            Change details
          </button>
          <button type="button" className="pp-link" disabled={busy} onClick={() => onRun(() => internshipApi.withdraw(i.id))}>
            Withdraw
          </button>
        </div>
      )}

      {(running || i.milestones.length > 0) && (
        <>
          <h3>Milestones</h3>
          <Milestones
            milestones={i.milestones}
            busy={busy}
            onSubmit={running ? (mid, note) => void onRun(() => internshipApi.submitMilestone(i.id, mid, note)) : undefined}
            emptyText={
              i.facultyMentor
                ? `None set yet. ${i.facultyMentor.name} or your ${word} will set the work expected, with dates.`
                : `None set yet. Your ${word} will set the work expected, with dates.`
            }
          />
        </>
      )}

      {(i.facultyMentor || i.evaluations.length > 0) && (
        <>
          <h3>Your faculty mentor's evaluations</h3>
          <Evaluations
            evaluations={i.evaluations}
            emptyText={`None yet. ${i.facultyMentor?.name ?? 'Your faculty mentor'} evaluates you every four weeks and once at the end.`}
          />
        </>
      )}

      {running && (
        <>
          <h3>Log a week</h3>
          <div className="pp-two" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
            <label className="pp-field">
              <span>Week starting</span>
              <input type="date" value={week} onChange={(e) => setWeek(e.target.value)} />
            </label>
            <label className="pp-field">
              <span>Hours</span>
              <input type="number" min={1} max={80} value={hours} onChange={(e) => setHours(e.target.value)} />
            </label>
            <label className="pp-field">
              <span>Days you worked</span>
              <input type="number" min={0} max={7} value={days} onChange={(e) => setDays(e.target.value)} />
            </label>
          </div>
          <label className="pp-field">
            <span>What you did</span>
            <textarea rows={3} maxLength={3000} value={summary} onChange={(e) => setSummary(e.target.value)} />
            <small>Two or three sentences - your {word} reads these.</small>
          </label>
          <button
            type="button"
            className="sa-btn"
            disabled={busy || !hours || Number(hours) <= 0 || summary.trim().length < 20 || (days !== '' && (Number(days) < 0 || Number(days) > 7))}
            onClick={log}
          >
            Log this week
          </button>
        </>
      )}

      {i.logs.length > 0 && (
        <>
          <h3>Your weeks</h3>
          <table className="pp-table">
            <thead>
              <tr>
                <th scope="col">Week of</th>
                <th scope="col">Hours</th>
                <th scope="col">Days</th>
                <th scope="col">What you did</th>
                <th scope="col">Read by your {word}</th>
              </tr>
            </thead>
            <tbody>
              {i.logs.map((l) => (
                <tr key={l.id}>
                  <td>{fmtDate(l.weekStart)}</td>
                  <td>{l.hours}</td>
                  <td>{l.daysPresent ?? '–'}</td>
                  <td>{l.summary}</td>
                  <td>{l.reviewedAt ? (l.reviewerNote ? `Seen: ${l.reviewerNote}` : 'Seen') : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {i.status === 'COMPLETED' && !i.certificateUrl && (
        <p className="pp-note" style={{ marginTop: 10 }}>
          Your {word} will add your certificate. <Link to="/student/certificates">Your certificates →</Link>
        </p>
      )}
    </section>
  );
}
