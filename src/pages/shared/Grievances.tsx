import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ApiError } from '../../api/client';
import {
  CATEGORIES,
  grievanceApi,
  type Desk,
  type Grievance,
  type GrievanceAction,
  type GrievanceCategory,
  type GrievanceFilter,
  type GrievanceAbout,
  type GrievanceSummary,
  daysText,
  useGrievanceRules,
} from '../../api/grievances';
import './Grievances.css';

/**
 * One grievance screen for everyone involved. `desk` says whose view it is:
 *   mine       - the person who raised them (student, company or college)
 *   college    - the placement cell
 *   university - the university's grievance desk
 *   platform   - the Apli.ai team, for grievances about Apli.ai itself
 * What each person may do to a grievance comes from the server (`can`), so
 * the buttons shown are exactly the ones that will work.
 */

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

const BY_LABEL = { RAISER: 'Raised by', COLLEGE: 'College', UNIVERSITY: 'University', PLATFORM: 'Apli.ai', SYSTEM: 'Apli.ai' } as const;

/** Whose desk it is on now. */
const withWhom = (g: Grievance) =>
  g.level === 'PLATFORM' ? 'With Apli.ai' : g.level === 'UNIVERSITY' ? 'With the university' : `With ${g.college?.code || g.college?.name || 'the college'}`;

const ABOUT_LABEL = { COLLEGE: 'A college', STUDENT: 'A student', UNIVERSITY: 'The university', PLATFORM: 'Apli.ai' } as const;

const KIND_LABEL: Record<string, string> = {
  RAISED: 'raised the grievance',
  MESSAGE: '',
  ACKNOWLEDGED: 'acknowledged it',
  RESOLVED: 'resolved it',
  ESCALATED: 'sent it to the university',
  CLOSED: 'closed it',
  WITHDRAWN: 'withdrew it',
};

function statusLabel(g: Grievance, desk: Desk) {
  if (g.status === 'OPEN') return desk === 'mine' ? 'Waiting for a reply' : 'New';
  if (g.status === 'IN_PROGRESS') return 'Being looked into';
  if (g.status === 'RESOLVED') return desk === 'mine' ? 'Resolved - your answer needed' : 'Resolved - with the raiser';
  return 'Closed';
}

function tone(g: Grievance) {
  if (g.late.reply || g.late.resolve) return 'is-bad';
  if (g.status === 'CLOSED') return 'is-idle';
  if (g.status === 'RESOLVED') return 'is-good';
  return 'is-warn';
}

type Tab = { key: string; label: string; filter: GrievanceFilter };

const TABS: Record<Desk, Tab[]> = {
  mine: [
    { key: 'open', label: 'Open', filter: { state: 'open' } },
    { key: 'resolved', label: 'Resolved', filter: { state: 'resolved' } },
    { key: 'closed', label: 'Closed', filter: { state: 'closed' } },
    { key: 'all', label: 'All', filter: { state: 'all' } },
  ],
  college: [
    { key: 'open', label: 'With you', filter: { state: 'open', level: 'COLLEGE' } },
    { key: 'late', label: 'Past a deadline', filter: { state: 'late', level: 'COLLEGE' } },
    { key: 'resolved', label: 'Resolved', filter: { state: 'resolved', level: 'COLLEGE' } },
    { key: 'up', label: 'At the university', filter: { level: 'UNIVERSITY' } },
    { key: 'closed', label: 'Closed', filter: { state: 'closed' } },
  ],
  university: [
    { key: 'open', label: 'To decide', filter: { state: 'open' } },
    { key: 'late', label: 'Past a deadline', filter: { state: 'late' } },
    { key: 'closed', label: 'Decided', filter: { state: 'closed' } },
    { key: 'all', label: 'All', filter: { state: 'all' } },
  ],
  platform: [
    { key: 'open', label: 'To answer', filter: { state: 'open' } },
    { key: 'late', label: 'Past a deadline', filter: { state: 'late' } },
    { key: 'closed', label: 'Answered', filter: { state: 'closed' } },
    { key: 'all', label: 'All', filter: { state: 'all' } },
  ],
};

export default function Grievances({
  desk,
  raiseAs,
}: {
  desk: Desk;
  /** Shows the "Raise a grievance" form, worded for who is raising it. */
  raiseAs?: 'STUDENT' | 'COMPANY' | 'COLLEGE';
}) {
  const tabs = TABS[desk];
  const [tab, setTab] = useState(tabs[0]!);
  const [rows, setRows] = useState<Grievance[] | null>(null);
  const [summary, setSummary] = useState<GrievanceSummary | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [raising, setRaising] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    grievanceApi
      .list(desk, tab.filter)
      .then((r) => {
        setRows(r.grievances);
        if (r.summary) setSummary(r.summary);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load grievances.'));
  }, [desk, tab]);
  useEffect(load, [load]);

  return (
    <div className="gv">
      {summary && (
        <div className="gv-stats">
          <Stat label={desk === 'university' ? 'Open at the university' : 'Open with you'} value={summary.open} />
          <Stat label="Past a deadline" value={summary.late} bad={summary.late > 0} />
          {desk !== 'university' && desk !== 'platform' && <Stat label="Resolved, waiting on the raiser" value={summary.resolved} />}
          <Stat label="Closed" value={summary.closed} />
          <Stat
            label="Average days to resolve"
            value={summary.averageDaysToResolve === null ? '—' : summary.averageDaysToResolve}
          />
        </div>
      )}

      <div className="gv-bar">
        <div className="gv-tabs" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab.key === t.key}
              className={tab.key === t.key ? 'is-on' : ''}
              onClick={() => {
                setTab(t);
                setOpen(null);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
        {raiseAs && !raising && (
          <button type="button" className="gv-btn is-primary" onClick={() => setRaising(true)}>
            Raise a grievance
          </button>
        )}
      </div>

      {raising && raiseAs && (
        <RaiseForm
          as={raiseAs}
          onCancel={() => setRaising(false)}
          onRaised={(g) => {
            setRaising(false);
            setTab(tabs[0]!);
            setOpen(g.id);
            load();
          }}
        />
      )}

      {error && <p className="gv-error">{error}</p>}

      <div className={`gv-split ${open ? 'has-panel' : ''}`}>
        <div>
          {rows === null && !error && <p className="gv-muted">Loading…</p>}
          {rows && rows.length === 0 && (
            <div className="gv-empty">
              {desk === 'mine'
                ? 'Nothing here. If something about a posting, an application, an evaluation or someone’s conduct is not right, raise a grievance - it is answered within set times.'
                : 'Nothing here.'}
            </div>
          )}
          {rows && rows.length > 0 && (
            <ul className="gv-list">
              {rows.map((g) => (
                <li key={g.id}>
                  <button type="button" className={`gv-item ${open === g.id ? 'is-open' : ''}`} onClick={() => setOpen(g.id)}>
                    <span className="gv-item-top">
                      <span className="gv-ref">{g.ref}</span>
                      <span className={`gv-pill ${tone(g)}`}>{g.late.reply || g.late.resolve ? 'Late' : statusLabel(g, desk)}</span>
                    </span>
                    <b>{g.subject}</b>
                    <span className="gv-muted">
                      {g.categoryLabel} · {withWhom(g)}
                      {g.raisedBy ? ` · ${g.raisedBy.name}` : ''} · {fmt(g.createdAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {open && <Detail key={open} desk={desk} id={open} onClose={() => setOpen(null)} onChanged={load} />}
      </div>
    </div>
  );
}

function Stat({ label, value, bad }: { label: string; value: number | string; bad?: boolean }) {
  return (
    <div className={`gv-stat ${bad ? 'is-bad' : ''}`}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

function Detail({ desk, id, onClose, onChanged }: { desk: Desk; id: string; onClose: () => void; onChanged: () => void }) {
  const [rules] = useGrievanceRules();
  const [g, setG] = useState<Grievance | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    grievanceApi
      .one(desk, id)
      .then(setG)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load this grievance.'));
  }, [desk, id]);

  async function run(action: GrievanceAction) {
    if (!g) return;
    setBusy(true);
    setError('');
    try {
      setG(await grievanceApi.act(desk, g.id, action, text.trim() || undefined));
      setText('');
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'That did not work.');
    } finally {
      setBusy(false);
    }
  }

  if (!g) {
    return <aside className="gv-panel">{error ? <p className="gv-error">{error}</p> : <p className="gv-muted">Loading…</p>}</aside>;
  }

  const t = text.trim();
  const anything = Object.values(g.can).some(Boolean);
  const handler = desk !== 'mine';

  return (
    <aside className="gv-panel" aria-label={`Grievance ${g.ref}`}>
      <div className="gv-panel-head">
        <div>
          <span className="gv-ref">{g.ref}</span>
          <h2>{g.subject}</h2>
        </div>
        <button type="button" className="gv-x" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>

      <div className="gv-pills">
        <span className={`gv-pill ${tone(g)}`}>{statusLabel(g, desk)}</span>
        <span className="gv-pill is-idle">{withWhom(g)}</span>
      </div>

      <dl className="gv-facts">
        <div>
          <dt>About</dt>
          <dd>{g.categoryLabel}</dd>
        </div>
        {g.about !== 'COLLEGE' && (
          <div>
            <dt>Who it is about</dt>
            <dd>{ABOUT_LABEL[g.about]}</dd>
          </div>
        )}
        {g.college && (
          <div>
            <dt>College</dt>
            <dd>{g.college.name}</dd>
          </div>
        )}
        {g.raisedBy && (
          <div>
            <dt>Raised by</dt>
            <dd>
              {g.raisedBy.name}
              <span className="gv-muted"> · {g.side === 'STUDENT' ? 'student' : g.side === 'COMPANY' ? 'company' : 'college'}</span>
            </dd>
          </div>
        )}
        {g.reference && (
          <div>
            <dt>Concerning</dt>
            <dd>{g.reference}</dd>
          </div>
        )}
        <div>
          <dt>Raised on</dt>
          <dd>{fmt(g.createdAt)}</dd>
        </div>
        {g.status !== 'CLOSED' && g.status !== 'RESOLVED' && (
          <>
            <div>
              <dt>Reply by</dt>
              <dd className={g.late.reply ? 'is-bad' : ''}>
                {g.acknowledgedAt ? `Replied ${fmt(g.acknowledgedAt)}` : fmt(g.respondBy)}
                {g.late.reply && ' - late'}
              </dd>
            </div>
            <div>
              <dt>Resolve by</dt>
              <dd className={g.late.resolve ? 'is-bad' : ''}>
                {fmt(g.resolveBy)}
                {g.late.resolve && ' - late'}
              </dd>
            </div>
          </>
        )}
      </dl>

      <p className="gv-desc">{g.description}</p>
      {g.escalationReason && <p className="gv-note">{g.level === 'PLATFORM' ? g.escalationReason : `Sent to the university: ${g.escalationReason}`}</p>}
      {g.resolution && (
        <p className="gv-note is-good">
          {g.level === 'PLATFORM'
            ? 'Apli.ai’s answer'
            : g.level === 'UNIVERSITY'
            ? g.status === 'CLOSED'
              ? 'The university’s decision'
              : 'The college’s answer, which did not settle it'
            : 'Resolution'}
          : {g.resolution}
        </p>
      )}

      <h3>Timeline</h3>
      <ol className="gv-timeline">
        {g.messages.map((m) => (
          <li key={m.id} className={`is-${m.by.toLowerCase()}`}>
            <span className="gv-muted">
              <b>{m.by === 'RAISER' && desk === 'mine' ? 'You' : m.author ?? BY_LABEL[m.by]}</b>
              {m.author && m.by !== 'RAISER' && ` (${BY_LABEL[m.by]})`}
              {KIND_LABEL[m.kind] ? ` ${KIND_LABEL[m.kind]}` : ''} · {fmt(m.at)}
            </span>
            {m.body && <p>{m.body}</p>}
          </li>
        ))}
      </ol>

      {error && <p className="gv-error">{error}</p>}

      {anything && (
        <div className="gv-act">
          {(g.can.reply || g.can.resolve || g.can.escalate) && (
            <textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={5000}
              placeholder={
                handler
                  ? 'A reply, how it was resolved, or why it should go to the university'
                  : g.can.escalate && g.status === 'RESOLVED'
                    ? 'A reply, or why the answer does not settle it'
                    : 'Add something to your grievance'
              }
            />
          )}
          <div className="gv-buttons">
            {g.can.reply && (
              <button type="button" className="gv-btn" disabled={busy || !t} onClick={() => run('reply')}>
                Send reply
              </button>
            )}
            {g.can.acknowledge && (
              <button type="button" className="gv-btn" disabled={busy} onClick={() => run('acknowledge')}>
                Acknowledge
              </button>
            )}
            {g.can.resolve && (
              <button
                type="button"
                className="gv-btn is-primary"
                disabled={busy || t.length < 20}
                title={t.length < 20 ? 'Write how it was resolved first (20 characters or more)' : undefined}
                onClick={() => run('resolve')}
              >
                {desk === 'university' ? 'Decide and close' : 'Mark resolved'}
              </button>
            )}
            {g.can.accept && (
              <button type="button" className="gv-btn is-primary" disabled={busy} onClick={() => run('accept')}>
                Accept and close
              </button>
            )}
            {g.can.escalate && (
              <button
                type="button"
                className="gv-btn"
                disabled={busy || t.length < 10}
                title={t.length < 10 ? 'Say why first (10 characters or more)' : undefined}
                onClick={() => run('escalate')}
              >
                Take it to the university
              </button>
            )}
            {g.can.withdraw && (
              <button type="button" className="gv-link" disabled={busy} onClick={() => run('withdraw')}>
                Withdraw
              </button>
            )}
          </div>
          {g.can.resolve && desk === 'university' && <p className="gv-muted">The university’s decision is final and closes the grievance.</p>}
          {g.can.escalate && !handler && g.status === 'RESOLVED' && (
            <p className="gv-muted">Not settled? Say why, and take it to the university. Left alone, it closes in {daysText(rules.autoCloseDays)}.</p>
          )}
        </div>
      )}
    </aside>
  );
}

type Option = { id: string; name: string; code: string; city: string | null; yours: boolean; universityUnit: boolean };

const ABOUT_CHOICES: { key: GrievanceAbout; label: string; hint: string }[] = [
  { key: 'COLLEGE', label: 'A college', hint: 'Or a university department: its placement cell, staff or process' },
  { key: 'STUDENT', label: 'A student', hint: 'Someone who applied or showed you work' },
  { key: 'UNIVERSITY', label: 'The university', hint: 'Its rules, decisions or office' },
  { key: 'PLATFORM', label: 'Apli.ai', hint: 'The website, your account or verification' },
];

function RaiseForm({ as, onCancel, onRaised }: { as: 'STUDENT' | 'COMPANY' | 'COLLEGE'; onCancel: () => void; onRaised: (g: Grievance) => void }) {
  const [category, setCategory] = useState<GrievanceCategory | ''>('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [reference, setReference] = useState('');
  const [direct, setDirect] = useState(false);
  const company = as === 'COMPANY';
  const [about, setAbout] = useState<GrievanceAbout>('COLLEGE');
  const [colleges, setColleges] = useState<Option[] | null>(null);
  const [students, setStudents] = useState<{ id: string; name: string; college: string; universityUnit: boolean; goesTo: 'COLLEGE' | 'UNIVERSITY' | 'PLATFORM' }[] | null>(null);
  const [collegeId, setCollegeId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [rules] = useGrievanceRules(about === 'COLLEGE' ? collegeId || undefined : undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!company) return;
    grievanceApi.colleges().then(setColleges).catch(() => setColleges([]));
    grievanceApi.students().then(setStudents).catch(() => setStudents([]));
  }, [company]);

  const student = students?.find((x) => x.id === studentId) ?? null;
  // A student with no college here goes to their university, or to Apli.ai.
  const lands = about === 'STUDENT' && student && student.goesTo !== 'COLLEGE' ? student.goesTo : null;
  const toCollege = (about === 'COLLEGE' || about === 'STUDENT') && !lands;

  const ok =
    category !== '' &&
    subject.trim().length >= 5 &&
    description.trim().length >= 30 &&
    (!company || (about === 'COLLEGE' ? collegeId !== '' : about === 'STUDENT' ? studentId !== '' : true));

  async function submit() {
    if (!ok || !category) return;
    setBusy(true);
    setError('');
    try {
      onRaised(
        await grievanceApi.raise({
          category,
          subject: subject.trim(),
          description: description.trim(),
          reference: reference.trim() || undefined,
          direct: as === 'COLLEGE' || !toCollege ? undefined : direct,
          about: company ? about : undefined,
          collegeId: company && about === 'COLLEGE' ? collegeId : undefined,
          candidateId: company && about === 'STUDENT' ? studentId : undefined,
        }),
      );
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not raise it.');
    } finally {
      setBusy(false);
    }
  }

  const where =
    as === 'COLLEGE'
      ? `It goes to the university’s grievance desk. A reply is due within ${daysText(rules.respondDays)} and a decision within ${daysText(rules.universityDays)}.`
      : about === 'PLATFORM' || lands === 'PLATFORM'
        ? `${lands ? 'This student is not linked to a college or university on Apli.ai, so it' : 'It'} goes to the Apli.ai team. A reply is due within 2 days and an answer within 7.`
        : lands === 'UNIVERSITY'
          ? `This student has no college on Apli.ai, so it goes straight to their university’s grievance desk. A reply is due within ${daysText(rules.respondDays)} and a decision within ${daysText(rules.universityDays)}.`
        : about === 'UNIVERSITY'
          ? `It goes straight to the university’s grievance desk. A reply is due within ${daysText(rules.respondDays)} and a decision within ${daysText(rules.universityDays)}. Its decision is final.`
          : `It goes to ${about === 'STUDENT' ? (student?.universityUnit ? 'the university department’s' : 'the student’s college') : 'the'} placement cell first. A reply is due within ${daysText(rules.respondDays)} and a resolution within ${daysText(rules.collegeDays)}. If they miss it, or you are not satisfied with the answer, it goes to the university.`;

  return (
    <section className="gv-raise">
      <h2>Raise a grievance</h2>

      {company && (
        <fieldset className="gv-field">
          <legend>Who is it about?</legend>
          <div className="gv-about">
            {ABOUT_CHOICES.map((c) => (
              <label key={c.key} className={about === c.key ? 'is-on' : ''}>
                <input type="radio" name="about" checked={about === c.key} onChange={() => setAbout(c.key)} />
                <b>{c.label}</b>
                <span>{c.hint}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <p className="gv-muted gv-route">{where}</p>

      {company && about === 'COLLEGE' && (
        <div className="gv-field">
          <span id="gv-college-label">Which college or university department?</span>
          {colleges === null ? (
            <span className="gv-muted">Loading the colleges…</span>
          ) : (
            <SearchPick
              labelledBy="gv-college-label"
              value={collegeId}
              onChange={setCollegeId}
              placeholder="Search by name, code or city"
              items={colleges.map((c) => ({
                id: c.id,
                label: c.name,
                more: [c.code, c.city].filter(Boolean).join(' · '),
                group: c.universityUnit
                  ? 'The university’s own departments'
                  : c.yours
                    ? 'Colleges you work with'
                    : colleges.some((x) => x.yours && !x.universityUnit)
                      ? 'All other colleges'
                      : 'Affiliated colleges',
              }))}
            />
          )}
        </div>
      )}

      {company && about === 'STUDENT' && (
        <div className="gv-field">
          <span id="gv-student-label">Which student?</span>
          {students === null ? (
            <span className="gv-muted">Loading…</span>
          ) : students.length === 0 ? (
            <span className="gv-muted">No student has applied to you or shown you their work yet.</span>
          ) : (
            <>
              <SearchPick
                labelledBy="gv-student-label"
                value={studentId}
                onChange={setStudentId}
                placeholder="Search by name or college"
                items={students.map((s) => ({ id: s.id, label: s.name, more: s.college || 'No college on Apli.ai' }))}
              />
              <small className="gv-muted">Only students who applied to your jobs or showed you their work. The student never sees the grievance.</small>
            </>
          )}
        </div>
      )}

      <fieldset className="gv-field">
        <legend>What is it about?</legend>
        <div className="gv-cats">
          {CATEGORIES.map((c) => (
            <label key={c.key} className={category === c.key ? 'is-on' : ''}>
              <input type="radio" name="category" checked={category === c.key} onChange={() => setCategory(c.key)} />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="gv-field">
        <span>A short title</span>
        <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} placeholder="e.g. Shortlist withdrawn without a reason" />
      </label>
      <label className="gv-field">
        <span>
          What it concerns <em>optional</em>
        </span>
        <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={200} placeholder="The role, the application, the person" />
      </label>
      <label className="gv-field">
        <span>What happened</span>
        <textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} placeholder="What happened, when, and what you would like done." />
        <small className="gv-muted">{description.trim().length < 30 ? `At least 30 characters (${description.trim().length} so far).` : ' '}</small>
      </label>

      {as !== 'COLLEGE' && toCollege && (
        <label className="gv-check">
          <input type="checkbox" checked={direct} onChange={(e) => setDirect(e.target.checked)} />
          Send it straight to the university instead of the college - for example, if it is about the college itself.
        </label>
      )}

      {error && <p className="gv-error">{error}</p>}
      <div className="gv-buttons">
        <button type="button" className="gv-btn is-primary" disabled={busy || !ok} onClick={submit}>
          Raise it
        </button>
        <button type="button" className="gv-link" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </section>
  );
}

interface PickItem {
  id: string;
  label: string;
  more?: string;
  /** Items are shown under their group's heading, in the order given. */
  group?: string;
}

/**
 * A dropdown you can type into: the list opens on focus, narrows as you type
 * (any word, in the label or the line under it), and is worked with the arrow
 * keys, Enter and Escape as well as the mouse.
 */
function SearchPick({ items, value, onChange, placeholder, labelledBy }: { items: PickItem[]; value: string; onChange: (id: string) => void; placeholder: string; labelledBy: string }) {
  const chosen = items.find((i) => i.id === value) ?? null;
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter((i) => words.every((w) => `${i.label} ${i.more ?? ''}`.toLowerCase().includes(w)));

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);
  // Keep the highlighted one in sight while moving with the keys.
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-at="${at}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [at, open]);

  const pick = (i: PickItem) => {
    onChange(i.id);
    setQ('');
    setOpen(false);
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setAt((a) => Math.max(0, Math.min(shown.length - 1, a + (e.key === 'ArrowDown' ? 1 : -1))));
    } else if (e.key === 'Enter' && open && shown[at]) {
      e.preventDefault();
      pick(shown[at]!);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  let lastGroup: string | undefined;
  return (
    <div className="gv-pick" ref={box}>
      <div className={`gv-pick-box ${open ? 'is-open' : ''}`}>
        <input
          role="combobox"
          aria-labelledby={labelledBy}
          aria-expanded={open}
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={open && shown[at] ? `${id}-${at}` : undefined}
          value={open ? q : chosen ? chosen.label : ''}
          placeholder={chosen ? chosen.label : placeholder}
          onFocus={() => {
            setOpen(true);
            setAt(Math.max(0, shown.findIndex((i) => i.id === value)));
          }}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setAt(0);
          }}
          onKeyDown={key}
        />
        {chosen && !open ? (
          <button type="button" className="gv-pick-clear" aria-label="Clear the choice" onClick={() => onChange('')}>
            ×
          </button>
        ) : (
          <span className="gv-pick-arrow" aria-hidden="true">
            ▾
          </span>
        )}
      </div>
      {chosen?.more && !open && <small className="gv-muted">{chosen.more}</small>}
      {open && (
        <ul className="gv-pick-list" role="listbox" id={id} ref={list}>
          {shown.length === 0 && <li className="gv-pick-none">Nothing matches “{q.trim()}”.</li>}
          {shown.map((i, n) => {
            const head = i.group && i.group !== lastGroup ? i.group : null;
            lastGroup = i.group;
            return (
              <li key={i.id} role="presentation">
                {head && <span className="gv-pick-group">{head}</span>}
                <button
                  type="button"
                  role="option"
                  id={`${id}-${n}`}
                  data-at={n}
                  aria-selected={i.id === value}
                  className={`${n === at ? 'is-at' : ''} ${i.id === value ? 'is-chosen' : ''}`}
                  onMouseEnter={() => setAt(n)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(i)}
                >
                  <b>{i.label}</b>
                  {i.more && <span>{i.more}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
