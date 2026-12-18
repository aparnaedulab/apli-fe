import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import {
  interviewProcessApi,
  PROCESS_TYPE_LABELS,
  QUESTION_TYPE_LABELS,
  ROUND_TYPE_LABELS,
  ROUND_TYPE_HINTS,
  STATUS_LABELS,
  type CreateProcessInput,
  type InterviewProcess,
  type InterviewProcessSummary,
  type InterviewProcessStatus,
  type QuestionPack,
  type QuestionType,
  type RoundInput,
} from '../../api/companyInterviews';
import type { JobOption } from '../../api/jobs';
import { companyInviteApi, INVITE_STATUS, slotText, type CompanyInvite } from '../../api/interviewInvites';
import Frame from './Frame';
import { gdApi } from '../../api/groupDiscussions';
import { useAccess } from './access';
import RoundIcon from '../../components/RoundIcon';
import './interviews.css';
import { ChooseAll, Confirm, ManyBar, count, eachOf, tellBatch, useMany } from './Many';

const msg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const VIDEO = 'VIDEO_INTERVIEW';
const SIMULATION = 'WORK_SIMULATION';
const dayText = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

const roundOf = (v: CompanyInvite) => v.process.rounds.find((r) => r.order === v.currentRoundOrder);
const DAY = 86_400_000;
const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

const TABS: { key: string; label: string; has: (v: CompanyInvite) => boolean }[] = [
  { key: 'all', label: 'All', has: () => true },
  { key: 'reply', label: 'Waiting for a reply', has: (v) => v.status === 'PENDING' },
  { key: 'on', label: 'In progress', has: (v) => v.status === 'ACCEPTED' },
  { key: 'cleared', label: 'Cleared', has: (v) => v.status === 'OFFERED' },
  { key: 'closed', label: 'Closed', has: (v) => ['DECLINED', 'WITHDRAWN', 'REJECTED'].includes(v.status) },
];

const WHEN: Record<string, { label: string; has: (v: CompanyInvite) => boolean }> = {
  any: { label: 'Any time', has: () => true },
  unset: {
    label: 'No time set yet',
    has: (v) => {
      const r = roundOf(v);
      return v.status === 'ACCEPTED' && !!r && !r.ownTime && !r.slot;
    },
  },
  today: {
    label: 'Today',
    has: (v) => {
      const at = roundOf(v)?.slot?.startsAt;
      return v.status === 'ACCEPTED' && !!at && new Date(at).getTime() >= startOfDay() && new Date(at).getTime() < startOfDay() + DAY;
    },
  },
  week: {
    label: 'Next 7 days',
    has: (v) => {
      const at = roundOf(v)?.slot?.startsAt;
      return v.status === 'ACCEPTED' && !!at && new Date(at).getTime() >= startOfDay() && new Date(at).getTime() < startOfDay() + 7 * DAY;
    },
  },
};

/** The students a company has invited, with where each one is, cut by status, role, round and time, and acted on in bulk. */
function InvitedList({ invites, may, onChanged }: { invites: CompanyInvite[]; may: boolean; onChanged: () => void }) {
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [round, setRound] = useState('');
  const [when, setWhen] = useState('any');
  const [said, setSaid] = useState<string | null>(null);

  const needle = q.trim().toLowerCase();
  const narrowed = invites.filter(
    (v) =>
      (!needle || `${v.candidate.name} ${v.candidate.college ?? ''} ${v.role}`.toLowerCase().includes(needle)) &&
      (!role || v.role === role) &&
      (!round || (v.status === 'ACCEPTED' && roundOf(v)?.name === round)) &&
      WHEN[when]!.has(v),
  );
  const shown = narrowed.filter(TABS.find((t) => t.key === tab)!.has);
  const roles = [...new Set(invites.map((v) => v.role))].sort((a, b) => a.localeCompare(b));
  const rounds = [...new Set(invites.filter((v) => v.status === 'ACCEPTED').map((v) => roundOf(v)?.name).filter((x): x is string => !!x))];
  const many = useMany(shown, (v) => v.id);

  return (
    <>
      <div className="ja-bar">
        <div className="jb-seg" role="tablist" aria-label="Students you invited">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'is-on' : ''} onClick={() => setTab(t.key)}>
              {t.label} <span>{narrowed.filter(t.has).length}</span>
            </button>
          ))}
        </div>
        <div className="jl-find">
          <input className="jb-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a student, college or role" aria-label="Search interviews" />
        </div>
      </div>
      <div className="jl-find of-filters">
        {roles.length > 1 && (
          <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
            <option value="">Every role</option>
            {roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        )}
        {rounds.length > 0 && (
          <select value={round} onChange={(e) => setRound(e.target.value)} aria-label="Round they are in">
            <option value="">Any round</option>
            {rounds.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        )}
        <select value={when} onChange={(e) => setWhen(e.target.value)} aria-label="When">
          {Object.entries(WHEN).map(([k, w]) => (
            <option key={k} value={k}>
              {w.label}
            </option>
          ))}
        </select>
      </div>
      <p className={said ? 'jl-said' : ''} role="status">
        {said}
      </p>
      {may && many.chosen.length > 0 && (
        <InvitesBar
          chosen={many.chosen}
          onClear={many.clear}
          onDone={(text) => {
            setSaid(text);
            many.clear();
            onChanged();
          }}
        />
      )}
      {may && <ChooseAll total={shown.length} all={many.all} onToggle={many.toggleAll} />}
      {shown.length === 0 && <p className="ip-muted">No one matches that.</p>}
      <InviteRows invites={shown} pick={may ? many : null} />
    </>
  );
}

/** A result for each chosen student's current round, or the invites withdrawn. */
function InvitesBar({ chosen, onClear, onDone }: { chosen: CompanyInvite[]; onClear: () => void; onDone: (said: string) => void }) {
  const [open, setOpen] = useState<'result' | 'withdraw' | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<'PASSED' | 'FAILED'>('PASSED');
  const [score, setScore] = useState('');
  const [notes, setNotes] = useState('');
  const going = chosen.filter((v) => v.status === 'ACCEPTED');
  const openOnes = chosen.filter((v) => v.status === 'PENDING' || v.status === 'ACCEPTED');
  const sameRound = new Set(going.map((v) => roundOf(v)?.name)).size === 1 ? roundOf(going[0]!)?.name : null;
  const show = (o: 'result' | 'withdraw') => setOpen((cur) => (cur === o ? null : o));

  async function record() {
    setBusy(true);
    const r = await eachOf(going, (v) => v.candidate.name, (v) =>
      companyInviteApi.feedback(v.id, {
        roundOrder: v.currentRoundOrder,
        outcome,
        score: score ? Number(score) : undefined,
        notes: notes.trim() || undefined,
      }),
    );
    setBusy(false);
    setOpen(null);
    setScore('');
    setNotes('');
    onDone(tellBatch(r.done, 'result', 'recorded; each student was told what happens next', r.skipped));
  }

  async function withdraw() {
    setBusy(true);
    const r = await eachOf(openOnes, (v) => v.candidate.name, (v) => companyInviteApi.withdraw(v.id));
    setBusy(false);
    setOpen(null);
    onDone(tellBatch(r.done, 'invite', 'withdrawn', r.skipped));
  }

  return (
    <ManyBar
      label={`${count(chosen.length, 'student')} chosen`}
      onClear={onClear}
      actions={
        <>
          {going.length > 0 && (
            <button type="button" className={`sa-btn is-small is-ghost ${open === 'result' ? 'is-on' : ''}`} onClick={() => show('result')}>
              Record a result
            </button>
          )}
          {openOnes.length > 0 && (
            <button type="button" className={`sa-btn is-small is-ghost ${open === 'withdraw' ? 'is-on' : ''}`} onClick={() => show('withdraw')}>
              Withdraw invites
            </button>
          )}
        </>
      }
    >
      {open === 'result' && (
        <form
          className="bb-form"
          onSubmit={(e) => {
            e.preventDefault();
            void record();
          }}
        >
          <p>
            <b>
              One result for {count(going.length, 'student')}
              {sameRound ? ` in ${sameRound}` : ', each for the round they are in now'}.
            </b>{' '}
            Passing moves them to the next round, or clears the last one. Not passing an eliminating round ends their interview. Each student is
            told.{chosen.length > going.length && ` ${count(chosen.length - going.length, 'student')} not in a round now ${chosen.length - going.length === 1 ? 'is' : 'are'} left out.`}
          </p>
          <div className="bb-two">
            <label>
              <span>Result</span>
              <select value={outcome} onChange={(e) => setOutcome(e.target.value as 'PASSED' | 'FAILED')}>
                <option value="PASSED">Passed</option>
                <option value="FAILED">Not passed</option>
              </select>
            </label>
            <label>
              <span>Score out of 100 (optional)</span>
              <input type="number" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} />
            </label>
          </div>
          <input value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} placeholder="Notes for your team (optional)" />
          <Confirm busy={busy} yes={`Record for ${going.length}`} onCancel={() => setOpen(null)} />
        </form>
      )}
      {open === 'withdraw' && (
        <form
          className="bb-form"
          onSubmit={(e) => {
            e.preventDefault();
            void withdraw();
          }}
        >
          <p>
            <b>Withdraw {count(openOnes.length, 'invite')}?</b> Those students' interviews stop.
            {chosen.length > openOnes.length && ` ${count(chosen.length - openOnes.length, 'closed invite')} ${chosen.length - openOnes.length === 1 ? 'is' : 'are'} left as they are.`}
          </p>
          <Confirm busy={busy} yes={`Yes, withdraw ${openOnes.length}`} onCancel={() => setOpen(null)} />
        </form>
      )}
    </ManyBar>
  );
}

/** The students a company has invited, with where each one is. */
function InviteRows({ invites, pick = null }: { invites: CompanyInvite[]; pick?: ReturnType<typeof useMany<CompanyInvite>> | null }) {
  return (
    <ul className="ip-invites">
      {invites.map((v) => {
        const st = INVITE_STATUS[v.status];
        const round = roundOf(v);
        return (
          <li key={v.id} className={pick ? 'wd-pick' : ''}>
            {pick && <input type="checkbox" checked={pick.has(v)} onChange={() => pick.toggle(v)} aria-label={`Choose ${v.candidate.name}`} />}
            <Link to={`/company/interviews/invites/${v.id}`} className="ip-invite-row">
              <span>
                <b>{v.candidate.name}</b>
                <small>
                  {v.role} · {v.process.title}
                  {v.candidate.college ? ` · ${v.candidate.college}` : ''}
                </small>
              </span>
              <span className="ip-invite-where">
                {v.status === 'ACCEPTED' && round
                  ? `Round ${round.order} of ${v.process.rounds.length}: ${round.name}${round.slot ? ` · ${round.ownTime ? 'finish by ' : ''}${slotText(round.slot.startsAt)}` : ''}`
                  : `Invited ${dayText(v.createdAt)}`}
              </span>
              <span className={`sa-status ${st.tone}`}>{st.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/* ─── List ──────────────────────────────────────────────────────────────── */

export function CompanyInterviewList() {
  const may = useAccess().edits('interviews');
  const [rows, setRows] = useState<InterviewProcessSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [invites, setInvites] = useState<CompanyInvite[] | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    interviewProcessApi
      .list()
      .then(setRows)
      .catch((e) => setError(msg(e, 'Could not load interview processes.')));
    companyInviteApi
      .list()
      .then(setInvites)
      .catch(() => setInvites([]));
  }, []);

  async function remove(id: string, title: string) {
    if (!window.confirm(`Delete "${title}"? This cannot be undone.`)) return;
    setDeleting(id);
    try {
      await interviewProcessApi.remove(id);
      setRows((r) => r?.filter((p) => p.id !== id) ?? null);
    } catch (e) {
      setError(msg(e, 'Could not delete this process.'));
    } finally {
      setDeleting(null);
    }
  }

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap sa-ov-head">
          <div>
            <p className="sa-eyebrow">Interviews</p>
            <h1>
              Your <span className="sa-mark">interviews</span>
            </h1>
            <p className="sa-lede">
              Open a student to set a time, watch their recorded answers and give your verdict.
            </p>
          </div>
          {may && (
            <button type="button" className="sa-btn is-ghost" onClick={() => navigate('/company/interviews/new')}>
              New plan
            </button>
          )}
        </div>
      </section>

      <div className="sa-wrap sa-body">
        {error && <p className="sa-alert">{error}</p>}
        {!rows && !error && <p className="sa-loading">Loading…</p>}
        <GroupDiscussionsCard />

        <section className="ip-invited">
          <h2>Students you invited</h2>
          {invites === null && <p className="sa-loading">Loading…</p>}
          {invites && invites.length === 0 && (
            <p className="ip-muted">
              No one yet. Press Invite to interview beside a job's applicant, or on a student's page.
            </p>
          )}
          {invites && invites.length > 0 && (
            <InvitedList
              invites={invites}
              may={may}
              onChanged={() =>
                void companyInviteApi
                  .list()
                  .then(setInvites)
                  .catch(() => undefined)
              }
            />
          )}
        </section>

        {rows && (
          <div className="ip-plans-head">
            <h2>Interview plans</h2>
            <p>
              A job brings its own rounds: inviting an applicant uses them, and the plan appears here. Make a plan by hand only
              for students who did not apply for a job.
            </p>
          </div>
        )}

        {rows && rows.length === 0 && (
          <div className="ip-empty">
            <b>No plans yet</b>
            <span>
              Create your first process — decide on the rounds, their type, and whether each one
              eliminates candidates or is just for evaluation.
            </span>
            {may && (
              <button type="button" className="sa-btn" onClick={() => navigate('/company/interviews/new')}>
                Create your first process
              </button>
            )}
          </div>
        )}

        {rows && rows.length > 0 && (
          <ul className="ip-list">
            {rows.map((p) => (
              <li key={p.id} className="ip-card">
                <div className="ip-card-left">
                  <div className="ip-card-title">{p.title}</div>
                  <div className="ip-card-meta">
                    <span className={`ip-badge is-${p.status.toLowerCase()}`}>
                      {STATUS_LABELS[p.status]}
                    </span>
                    <span className="ip-meta-dot" />
                    <span>{PROCESS_TYPE_LABELS[p.processType]}</span>
                    <span className="ip-meta-dot" />
                    <span className="ip-rounds-pill">
                      {p.roundCount} round{p.roundCount === 1 ? '' : 's'}
                    </span>
                    {p.jobId && (
                      <>
                        <span className="ip-meta-dot" />
                        <Link to={`/company/jobs/${p.jobId}/applicants`}>From your job</Link>
                      </>
                    )}
                    {p.inviteCount > 0 && (
                      <>
                        <span className="ip-meta-dot" />
                        <span>
                          {p.inviteCount} student{p.inviteCount === 1 ? '' : 's'} invited
                        </span>
                      </>
                    )}
                    <span className="ip-meta-dot" />
                    <span>
                      Updated{' '}
                      {new Date(p.updatedAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                </div>
                <div className="ip-card-actions">
                  <Link to={`/company/interviews/${p.id}`} className="sa-btn is-ghost ip-card-edit-btn">
                    {may ? 'Edit' : 'Open'}
                  </Link>
                  {may && p.inviteCount === 0 && (
                    <button
                      type="button"
                      className="ip-card-del-btn"
                      disabled={deleting === p.id}
                      onClick={() => void remove(p.id, p.title)}
                    >
                      {deleting === p.id ? '…' : 'Delete'}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Frame>
  );
}

/* ─── Editor ────────────────────────────────────────────────────────────── */

let seq = 0;
const uid = () => `r${seq++}`;

interface QuestionDraft {
  _key: string;
  text: string;
  hint: string;
  type: QuestionType;
}

interface RoundDraft extends Omit<RoundInput, 'questions'> {
  _key: string;
  expanded: boolean;
  questions: QuestionDraft[];
}

const blankQuestion = (text = '', type: QuestionType = 'behavioural', hint = ''): QuestionDraft => ({
  _key: uid(),
  text,
  hint,
  type,
});

function blankRound(type: string, label: string, order: number): RoundDraft {
  return {
    _key: uid(),
    order,
    name: label,
    type,
    questions: type === VIDEO ? [blankQuestion()] : [],
    questionTimeSec: type === VIDEO ? 90 : undefined,
    prepTimeSec: type === VIDEO ? 30 : undefined,
    simulationId: undefined,
    isElimination: false,
    description: '',
    isOnline: type === 'MCQ_TEST' || type === 'VIDEO_INTERVIEW',
    durationMin: undefined,
    mode: undefined,
    shortlistCount: undefined,
    meetingLink: '',
    addressLine: '',
    expanded: true,
  };
}

/* ── Drag-and-drop round card ─────────────────────────────────────────── */
interface RoundCardProps {
  round: RoundDraft;
  index: number;
  total: number;
  types: JobOption[];
  modes: JobOption[];
  sims: { id: string; title: string }[];
  packs: QuestionPack[];
  onToggle: () => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
  onUpdate: (patch: Partial<RoundDraft>) => void;
  onDragStart: (key: string) => void;
  onDragOver: (key: string) => void;
  onDrop: () => void;
  isDragOver: boolean;
}

function RoundCard({
  round: r,
  index: i,
  total,
  types,
  modes,
  sims,
  packs,
  onToggle,
  onMove,
  onRemove,
  onUpdate,
  onDragStart,
  onDragOver,
  onDrop,
  isDragOver,
}: RoundCardProps) {
  const dragRef = useRef<HTMLLIElement>(null);
  const labelOf = (type: string) => types.find((t) => t.value === type)?.label ?? ROUND_TYPE_LABELS[type] ?? type;
  const setQuestion = (key: string, patch: Partial<QuestionDraft>) =>
    onUpdate({ questions: r.questions.map((q) => (q._key === key ? { ...q, ...patch } : q)) });
  const moveQuestion = (k: number, dir: -1 | 1) => {
    const list = [...r.questions];
    const j = k + dir;
    if (j < 0 || j >= list.length) return;
    [list[k], list[j]] = [list[j]!, list[k]!];
    onUpdate({ questions: list });
  };

  return (
    <li
      ref={dragRef}
      draggable
      onDragStart={() => onDragStart(r._key)}
      onDragOver={(e) => { e.preventDefault(); onDragOver(r._key); }}
      onDrop={(e) => { e.preventDefault(); onDrop(); }}
      className={`ip-round ${r.expanded ? 'is-expanded' : ''} ${isDragOver ? 'is-drag-over' : ''}`}
    >
      {/* Drag handle + number */}
      <div className="ip-round-left">
        <span className="ip-drag-handle" title="Drag to reorder">⠿</span>
        <span className="ip-round-num">{i + 1}</span>
      </div>

      <div className="ip-round-main">
        {/* Summary row */}
        <div className="ip-round-summary" onClick={onToggle}>
          <span className="ip-round-type-icon"><RoundIcon type={r.type} /></span>
          <div className="ip-round-summary-text">
            <b>{r.name || labelOf(r.type)}</b>
            <span>
              {labelOf(r.type)}
              {r.type === VIDEO ? ` · ${r.questions.length} question${r.questions.length === 1 ? '' : 's'}` : ''}
              {r.durationMin ? ` · ${r.durationMin} min` : ''}
              {r.isElimination ? ' · Eliminating' : ''}
              {r.isOnline ? ' · Online' : ' · In-person'}
            </span>
          </div>
          <span className="ip-round-chevron">{r.expanded ? '▲' : '▼'}</span>
        </div>

        {/* Expanded detail */}
        {r.expanded && (
          <div className="ip-round-detail">
            <div className="ip-round-row">
              <div className="ip-field">
                <label className="ip-label">Round name</label>
                <input
                  type="text"
                  value={r.name}
                  maxLength={80}
                  placeholder={labelOf(r.type)}
                  onChange={(e) => onUpdate({ name: e.target.value })}
                />
              </div>
              <div className="ip-field">
                <label className="ip-label">Round type</label>
                <select
                  value={r.type}
                  onChange={(e) => {
                    const type = e.target.value;
                    onUpdate({
                      type,
                      isOnline: type === 'MCQ_TEST' || type === VIDEO || type === SIMULATION || r.isOnline,
                      questions: type === VIDEO && !r.questions.length ? [blankQuestion()] : r.questions,
                      questionTimeSec: type === VIDEO ? (r.questionTimeSec ?? 90) : undefined,
                      prepTimeSec: type === VIDEO ? (r.prepTimeSec ?? 30) : undefined,
                    });
                  }}
                >
                  {types.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="ip-field">
              <label className="ip-label">What this round involves <i>optional</i></label>
              <textarea
                rows={2}
                placeholder={ROUND_TYPE_HINTS[r.type] ?? 'What happens in this round, and how to prepare.'}
                value={r.description}
                maxLength={400}
                onChange={(e) => onUpdate({ description: e.target.value })}
              />
            </div>

            <div className="ip-round-row ip-round-row-three">
              <div className="ip-field">
                <label className="ip-label">Duration <i>optional</i></label>
                <div className="ip-input-unit">
                  <input
                    type="number"
                    min={5}
                    max={480}
                    placeholder="e.g. 60"
                    value={r.durationMin ?? ''}
                    onChange={(e) => onUpdate({ durationMin: e.target.value ? Number(e.target.value) : undefined })}
                  />
                  <span>min</span>
                </div>
              </div>
              <div className="ip-field">
                <label className="ip-label">Shortlist count <i>optional</i></label>
                <input
                  type="number"
                  min={1}
                  placeholder="How many pass"
                  value={r.shortlistCount ?? ''}
                  onChange={(e) => onUpdate({ shortlistCount: e.target.value ? Number(e.target.value) : undefined })}
                />
              </div>
              <div className="ip-field">
                <label className="ip-label">Mode</label>
                <select value={r.mode ?? ''} onChange={(e) => onUpdate({ mode: e.target.value || undefined })}>
                  <option value="">Not specified</option>
                  {modes.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {r.type === SIMULATION && (
              <div className="ip-field ip-special">
                <label className="ip-label">Which simulation</label>
                {sims.length === 0 ? (
                  <p className="ip-muted">
                    You have no live simulation yet. <Link to="/company/simulations">Write one</Link> - once Apli.ai
                    approves it, you can use it as a round.
                  </p>
                ) : (
                  <select value={r.simulationId ?? ''} onChange={(e) => onUpdate({ simulationId: e.target.value || undefined })}>
                    <option value="">Choose one of your live simulations</option>
                    {sims.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                )}
                <span className="ip-muted">Students do it in the app; you see their work as for any simulation.</span>
              </div>
            )}

            {r.type === VIDEO && (
              <div className="ip-special ip-video">
                <div className="ip-round-row">
                  <div className="ip-field">
                    <label className="ip-label">Time to think, per question</label>
                    <select value={r.prepTimeSec ?? 30} onChange={(e) => onUpdate({ prepTimeSec: Number(e.target.value) })}>
                      {[0, 15, 30, 60, 120].map((v) => (
                        <option key={v} value={v}>
                          {v === 0 ? 'None - start recording at once' : `${v} seconds`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="ip-field">
                    <label className="ip-label">Time to answer, per question</label>
                    <select
                      value={r.questionTimeSec ?? 90}
                      onChange={(e) => onUpdate({ questionTimeSec: Number(e.target.value) })}
                    >
                      {[30, 60, 90, 120, 180, 300].map((v) => (
                        <option key={v} value={v}>
                          {v < 120 ? `${v} seconds` : `${v / 60} minutes`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="ip-q-head">
                  <span className="ip-label">Questions ({r.questions.length} of 10)</span>
                  {packs.length > 0 && (
                    <select
                      value=""
                      aria-label="Add questions from a pack"
                      onChange={(e) => {
                        const pack = packs.find((p) => p.id === e.target.value);
                        if (!pack) return;
                        const added = pack.questions.map((q) =>
                          blankQuestion(q.text, (q.type in QUESTION_TYPE_LABELS ? q.type : 'behavioural') as QuestionType, q.hint ?? ''),
                        );
                        const kept = r.questions.filter((q) => q.text.trim());
                        onUpdate({ questions: [...kept, ...added].slice(0, 10) });
                      }}
                    >
                      <option value="">＋ Add from a question pack…</option>
                      {packs.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title} ({p.questions.length})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <ol className="ip-questions">
                  {r.questions.map((q, k) => (
                    <li key={q._key}>
                      <span className="ip-q-num">{k + 1}</span>
                      <div className="ip-q-body">
                        <textarea
                          rows={2}
                          maxLength={600}
                          placeholder="e.g. Tell us about a time you had to learn something quickly."
                          value={q.text}
                          onChange={(e) => setQuestion(q._key, { text: e.target.value })}
                        />
                        <div className="ip-q-row">
                          <select
                            value={q.type}
                            aria-label="Kind of question"
                            onChange={(e) => setQuestion(q._key, { type: e.target.value as QuestionType })}
                          >
                            {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => (
                              <option key={t} value={t}>
                                {QUESTION_TYPE_LABELS[t]}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            maxLength={400}
                            placeholder="A hint the student sees before recording (optional)"
                            value={q.hint}
                            onChange={(e) => setQuestion(q._key, { hint: e.target.value })}
                          />
                        </div>
                      </div>
                      <div className="ip-q-tools">
                        <button type="button" className="ip-icon-btn" title="Move up" disabled={k === 0} onClick={() => moveQuestion(k, -1)}>
                          ↑
                        </button>
                        <button
                          type="button"
                          className="ip-icon-btn"
                          title="Move down"
                          disabled={k === r.questions.length - 1}
                          onClick={() => moveQuestion(k, 1)}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="ip-icon-btn is-danger"
                          title="Remove question"
                          disabled={r.questions.length === 1}
                          onClick={() => onUpdate({ questions: r.questions.filter((x) => x._key !== q._key) })}
                        >
                          ×
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
                {r.questions.length < 10 && (
                  <button
                    type="button"
                    className="sa-btn is-ghost is-small"
                    onClick={() => onUpdate({ questions: [...r.questions, blankQuestion()] })}
                  >
                    ＋ Add a question
                  </button>
                )}
                <span className="ip-muted">
                  Students see one question at a time, get the time to think, then record their answer in the app.
                </span>
              </div>
            )}

            {/* Location toggle */}
            <div className="ip-location-row">
              <div className="ip-location-toggle">
                <button
                  type="button"
                  className={`ip-loc-btn ${!r.isOnline ? 'is-on' : ''}`}
                  onClick={() => onUpdate({ isOnline: false })}
                >
                  In person
                </button>
                <button
                  type="button"
                  className={`ip-loc-btn ${r.isOnline ? 'is-on' : ''}`}
                  onClick={() => onUpdate({ isOnline: true })}
                >
                  Online
                </button>
              </div>
              <div className="ip-field ip-location-input">
                {r.isOnline ? (
                  <>
                    <label className="ip-label">Meeting link <i>optional</i></label>
                    <input
                      type="url"
                      placeholder="https://meet.google.com/…"
                      value={r.meetingLink}
                      onChange={(e) => onUpdate({ meetingLink: e.target.value })}
                    />
                  </>
                ) : (
                  <>
                    <label className="ip-label">Venue / address <i>optional</i></label>
                    <input
                      type="text"
                      placeholder="Room no., building, or address"
                      value={r.addressLine}
                      onChange={(e) => onUpdate({ addressLine: e.target.value })}
                    />
                  </>
                )}
              </div>
            </div>

            {/* Elimination toggle */}
            <button
              type="button"
              className={`ip-elim-toggle ${r.isElimination ? 'is-on' : ''}`}
              onClick={() => onUpdate({ isElimination: !r.isElimination })}
            >
              <span className="ip-elim-check">{r.isElimination ? '✓' : ''}</span>
              <div>
                <b>Eliminating round</b>
                <span>
                  {r.isElimination
                    ? 'Only candidates who pass this round continue.'
                    : 'All candidates continue — mark as eliminating to gate the next round.'}
                </span>
              </div>
            </button>
          </div>
        )}
      </div>

      {/* Arrow buttons + delete */}
      <div className="ip-round-tools">
        <button className="ip-icon-btn" title="Move up" disabled={i === 0} onClick={() => onMove(-1)}>↑</button>
        <button className="ip-icon-btn" title="Move down" disabled={i === total - 1} onClick={() => onMove(1)}>↓</button>
        <button className="ip-icon-btn is-danger" title="Remove" onClick={onRemove}>×</button>
      </div>
    </li>
  );
}

/* ── Main editor ──────────────────────────────────────────────────────── */

export function CompanyInterviewEditor() {
  const { edits } = useAccess();
  const may = edits('interviews');
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();

  const [process, setProcess] = useState<InterviewProcess | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [processType, setProcessType] = useState<'HIRING' | 'INTERNSHIP'>('HIRING');
  const [status, setStatus] = useState<InterviewProcessStatus>('DRAFT');
  const [rounds, setRounds] = useState<RoundDraft[]>([]);

  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showRoundPicker, setShowRoundPicker] = useState(false);
  const [types, setTypes] = useState<JobOption[]>([]);
  const [modes, setModes] = useState<JobOption[]>([]);
  const [sims, setSims] = useState<{ id: string; title: string }[]>([]);
  const [packs, setPacks] = useState<QuestionPack[]>([]);
  const [newType, setNewType] = useState('');
  const [addingType, setAddingType] = useState(false);
  const [invites, setInvites] = useState<CompanyInvite[]>([]);
  const [copying, setCopying] = useState(false);
  const locked = Boolean(process && !process.editable);

  useEffect(() => {
    interviewProcessApi
      .options()
      .then((o) => {
        setTypes(o.ROUND_TYPE ?? []);
        setModes(o.ROUND_MODE ?? []);
      })
      .catch(() => undefined);
    interviewProcessApi.simulations().then(setSims).catch(() => undefined);
    interviewProcessApi.packs().then(setPacks).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (isNew) return;
    companyInviteApi
      .list()
      .then((all) => setInvites(all.filter((v) => v.process.id === id)))
      .catch(() => undefined);
  }, [id, isNew]);

  async function addOwnType() {
    if (!newType.trim()) return;
    setAddingType(true);
    try {
      const opt = await interviewProcessApi.addRoundType(newType.trim());
      setTypes((t) => [...t.filter((x) => x.value !== opt.value), opt]);
      setNewType('');
      addRound(opt.value, opt.label);
    } catch (e) {
      setSaveError(msg(e, 'Could not add that kind of round.'));
    } finally {
      setAddingType(false);
    }
  }

  async function duplicate() {
    if (!id) return;
    setCopying(true);
    try {
      const copy = await interviewProcessApi.duplicate(id);
      navigate(`/company/interviews/${copy.id}`);
    } catch (e) {
      setSaveError(msg(e, 'Could not copy this process.'));
    } finally {
      setCopying(false);
    }
  }

  // drag state
  const dragKey = useRef<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  useEffect(() => {
    if (isNew) return;
    interviewProcessApi
      .get(id!)
      .then((p) => {
        setProcess(p);
        setTitle(p.title);
        setDescription(p.description ?? '');
        setProcessType(p.processType);
        setStatus(p.status);
        setRounds(
          p.rounds.map((r) => ({
            _key: uid(),
            order: r.order,
            name: r.name,
            type: r.type,
            isElimination: r.isElimination,
            questionTimeSec: r.questionTimeSec ?? undefined,
            prepTimeSec: r.prepTimeSec ?? undefined,
            simulationId: r.simulationId ?? undefined,
            questions: r.questions.map((q) => blankQuestion(q.text, q.type, q.hint ?? '')),
            description: r.description ?? '',
            isOnline: r.isOnline,
            durationMin: r.durationMin ?? undefined,
            mode: r.mode ?? undefined,
            shortlistCount: r.shortlistCount ?? undefined,
            meetingLink: r.meetingLink ?? '',
            addressLine: r.addressLine ?? '',
            expanded: false,
          })),
        );
      })
      .catch((e) => setLoadError(msg(e, 'Could not load this interview process.')));
  }, [id, isNew]);

  function markDirty() { setDirty(true); setSaved(false); }

  /* drag-and-drop */
  function handleDragStart(key: string) { dragKey.current = key; }
  function handleDragOver(key: string) { setDragOverKey(key); }
  function handleDrop() {
    const from = dragKey.current;
    const to = dragOverKey;
    if (!from || !to || from === to) { dragKey.current = null; setDragOverKey(null); return; }
    setRounds((rs) => {
      const list = [...rs];
      const fi = list.findIndex((r) => r._key === from);
      const ti = list.findIndex((r) => r._key === to);
      const [item] = list.splice(fi, 1);
      list.splice(ti, 0, item!);
      return list.map((r, i) => ({ ...r, order: i + 1 }));
    });
    dragKey.current = null;
    setDragOverKey(null);
    markDirty();
  }

  function addRound(type: string, label?: string) {
    const name = label ?? types.find((t) => t.value === type)?.label ?? ROUND_TYPE_LABELS[type] ?? type;
    setRounds((rs) => [...rs, blankRound(type, name, rs.length + 1)]);
    setShowRoundPicker(false);
    markDirty();
  }

  function removeRound(key: string) {
    setRounds((rs) => rs.filter((r) => r._key !== key).map((r, i) => ({ ...r, order: i + 1 })));
    markDirty();
  }

  function moveRound(key: string, dir: -1 | 1) {
    setRounds((rs) => {
      const list = [...rs];
      const i = list.findIndex((r) => r._key === key);
      const j = i + dir;
      if (j < 0 || j >= list.length) return list;
      [list[i], list[j]] = [list[j]!, list[i]!];
      return list.map((r, idx) => ({ ...r, order: idx + 1 }));
    });
    markDirty();
  }

  function toggleExpand(key: string) {
    setRounds((rs) => rs.map((r) => (r._key === key ? { ...r, expanded: !r.expanded } : r)));
  }

  function updateRound(key: string, patch: Partial<RoundDraft>) {
    setRounds((rs) => rs.map((r) => (r._key === key ? { ...r, ...patch } : r)));
    markDirty();
  }

  async function save() {
    if (!title.trim()) { setSaveError('Give this process a name.'); return; }
    setSaving(true);
    setSaveError(null);
    try {
      const payload: CreateProcessInput = {
        title: title.trim(),
        description: description.trim() || undefined,
        processType,
      };
      let saved_process: InterviewProcess;
      if (isNew) {
        saved_process = await interviewProcessApi.create(payload);
      } else {
        saved_process = await interviewProcessApi.update(id!, { ...payload, status });
      }
      const roundPayload: RoundInput[] = rounds.map(({ _key, expanded, questions, ...r }) => ({
        ...r,
        description: r.description || undefined,
        meetingLink: r.meetingLink || undefined,
        addressLine: r.addressLine || undefined,
        durationMin: r.durationMin || undefined,
        shortlistCount: r.shortlistCount || undefined,
        mode: r.mode || undefined,
        simulationId: r.type === SIMULATION ? r.simulationId || undefined : undefined,
        questions:
          r.type === VIDEO
            ? questions.filter((q) => q.text.trim()).map((q) => ({ text: q.text.trim(), hint: q.hint.trim() || undefined, type: q.type }))
            : [],
      }));
      // Students are in it: only the details and status can change.
      const updated = locked
        ? await interviewProcessApi.get(saved_process.id)
        : await interviewProcessApi.setRounds(saved_process.id, roundPayload);
      setProcess(updated);
      setDirty(false);
      setSaved(true);
      if (isNew) navigate(`/company/interviews/${updated.id}`, { replace: true });
    } catch (e) {
      setSaveError(msg(e, 'Could not save. Please try again.'));
    } finally {
      setSaving(false);
    }
  }

  if (loadError) {
    return (
      <Frame>
        <div className="sa-wrap sa-body">
          <p className="sa-alert">{loadError}</p>
          <Link to="/company/interviews" className="sa-back">← Back to Interviews</Link>
        </div>
      </Frame>
    );
  }

  if (!isNew && !process) {
    return (
      <Frame>
        <div className="sa-wrap sa-body"><p className="sa-loading">Loading…</p></div>
      </Frame>
    );
  }

  return (
    <Frame>
      <div className="sa-wrap sa-body">

        {/* ── Top bar ── */}
        <div className="ip-topbar">
          <div className="ip-topbar-left">
            <Link to="/company/interviews" className="sa-back">
              <span aria-hidden="true">←</span> Interviews
            </Link>
            <h1 className="ip-topbar-title">
              {isNew ? 'New interview process' : (title || 'Edit process')}
            </h1>
            {!isNew && (
              <div className="ip-topbar-meta">
                <span className={`ip-badge is-${status.toLowerCase()}`}>{STATUS_LABELS[status]}</span>
                <span className="ip-topbar-rounds">{rounds.length} round{rounds.length === 1 ? '' : 's'}</span>
              </div>
            )}
          </div>
          <div className="ip-topbar-actions">
            {!isNew && (
              <select
                value={status}
                className="ip-status-select"
                disabled={!may}
                onChange={(e) => { setStatus(e.target.value as InterviewProcessStatus); markDirty(); }}
              >
                <option value="DRAFT">Draft</option>
                <option value="ACTIVE">Active</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            )}
            {may && (
              <button
                type="button"
                className="sa-btn"
                onClick={() => void save()}
                disabled={saving || (!dirty && !isNew)}
              >
                {saving ? 'Saving…' : isNew ? 'Create & save' : 'Save changes'}
              </button>
            )}
          </div>
        </div>

        {saveError && <p className="sa-alert" style={{ marginBottom: 16 }}>{saveError}</p>}
        {may && locked && (
          <div className="ip-locked">
            <span>
              <b>Students are going through this process,</b> so its rounds are fixed - changing them would move
              people mid-interview. You can still rename it or archive it. To change the rounds, make a copy.
            </span>
            <button type="button" className="sa-btn is-ghost is-small" onClick={() => void duplicate()} disabled={copying}>
              {copying ? 'Copying…' : 'Duplicate to edit'}
            </button>
          </div>
        )}

        {/* ── Two-column layout ── */}
        <div className="ip-editor-grid">

          {/* ── LEFT: Process details ── */}
          <div className="ip-editor-left">
            <section className="ip-section">
              <div className="ip-section-head">
                <h2>Process details</h2>
                <p>Name this pipeline, describe its purpose, and choose the type of hire.</p>
              </div>
              <fieldset className="ip-section-body ip-plain-fieldset" disabled={!may}>

                <div className="ip-field">
                  <label className="ip-label" htmlFor="ip-title">
                    Process name <i>required</i>
                  </label>
                  <input
                    id="ip-title"
                    type="text"
                    placeholder="e.g. Software Engineer — Campus Hiring 2026"
                    value={title}
                    maxLength={120}
                    onChange={(e) => { setTitle(e.target.value); markDirty(); }}
                  />
                </div>

                <div className="ip-field">
                  <label className="ip-label" htmlFor="ip-desc">
                    Description <i>optional</i>
                  </label>
                  <textarea
                    id="ip-desc"
                    rows={4}
                    placeholder="What is this process used for? Who is it aimed at?"
                    value={description}
                    maxLength={600}
                    onChange={(e) => { setDescription(e.target.value); markDirty(); }}
                  />
                  <span className="ip-char-count">{description.length} / 600</span>
                </div>

                <div className="ip-field">
                  <span className="ip-label">Hiring type</span>
                  <div className="ip-type-grid">
                    {(
                      [
                        { key: 'HIRING' as const, label: 'Full-time / Lateral hire', hint: 'Permanent roles, contracts, or direct placements' },
                        { key: 'INTERNSHIP' as const, label: 'Internship', hint: 'Stipend-based or academic credit internships' },
                      ]
                    ).map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        className={`ip-type-card ${processType === t.key ? 'is-on' : ''}`}
                        onClick={() => { setProcessType(t.key); markDirty(); }}
                      >
                        <span>
                          <b>{t.label}</b>
                          <span>{t.hint}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

              </fieldset>
            </section>

            {/* Info card */}
            <div className="ip-info-card">
              
              <div>
                <b>How this works</b>
                <p>
                  Build a process once and reuse it across multiple job openings and campus drives.
                  Each round can be marked as eliminating — only candidates who pass will advance.
                </p>
              </div>
            </div>
          </div>

          {/* ── RIGHT: Rounds builder ── */}
          <div className="ip-editor-right">
            <section className="ip-section ip-rounds-section">
              <div className="ip-section-head">
                <div>
                  <h2>Interview rounds</h2>
                  <p>Drag to reorder · use ↑↓ buttons · click a round to edit it</p>
                </div>
                <span className="ip-rounds-count-badge">
                  {rounds.length} round{rounds.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="ip-section-body">
                {rounds.length === 0 && (
                  <div className="ip-rounds-empty">
                    
                    <p>No rounds yet. Add your first one below.</p>
                  </div>
                )}

                {rounds.length > 0 && (
                  <fieldset className="ip-rounds-fieldset" disabled={locked || !may}>
                  <ol className="ip-rounds">
                    {rounds.map((r, i) => (
                      <RoundCard
                        key={r._key}
                        round={r}
                        index={i}
                        total={rounds.length}
                        onToggle={() => toggleExpand(r._key)}
                        onMove={(dir) => moveRound(r._key, dir)}
                        onRemove={() => removeRound(r._key)}
                        onUpdate={(patch) => updateRound(r._key, patch)}
                        onDragStart={handleDragStart}
                        onDragOver={handleDragOver}
                        onDrop={handleDrop}
                        isDragOver={dragOverKey === r._key}
                        types={types}
                        modes={modes}
                        sims={sims}
                        packs={packs}
                      />
                    ))}
                  </ol>
                  </fieldset>
                )}

                {/* Add round picker */}
                {locked || !may ? null : showRoundPicker ? (
                  <div className="ip-add-round-picker">
                    <div className="ip-picker-header">
                      <span>Choose a round type</span>
                      <button type="button" className="ip-icon-btn" onClick={() => setShowRoundPicker(false)}>×</button>
                    </div>
                    <div className="ip-picker-grid">
                      {types.map((t) => (
                        <button
                          key={t.value}
                          type="button"
                          className="ip-picker-card"
                          onClick={() => addRound(t.value, t.label)}
                        >
                          <span className="ip-picker-icon"><RoundIcon type={t.value} size={22} /></span>
                          <b>{t.label}</b>
                          <span>{ROUND_TYPE_HINTS[t.value] ?? 'A kind of round you added'}</span>
                        </button>
                      ))}
                    </div>
                    {/* A new kind of round joins the shared list, which is kept with jobs. */}
                    {edits('jobs') && <div className="ip-own-type">
                      <input
                        type="text"
                        maxLength={60}
                        placeholder="Your own kind of round, e.g. Machine test"
                        value={newType}
                        onChange={(e) => setNewType(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void addOwnType();
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="sa-btn is-ghost is-small"
                        disabled={!newType.trim() || addingType}
                        onClick={() => void addOwnType()}
                      >
                        {addingType ? 'Adding…' : 'Add it'}
                      </button>
                    </div>}
                  </div>
                ) : (
                  <button
                    type="button"
                    className="ip-add-round-btn"
                    onClick={() => setShowRoundPicker(true)}
                  >
                    <span>＋</span> Add a round
                  </button>
                )}
              </div>
            </section>

            {!isNew && (
              <section className="ip-section">
                <div className="ip-section-head">
                  <div>
                    <h2>Students in this process</h2>
                    <p>Open one to watch their answers and give your verdict on each round.</p>
                  </div>
                </div>
                <div className="ip-section-body">
                  {invites.length === 0 ? (
                    <p className="ip-muted">
                      No one invited yet. Invite a student from their work - Students' work, Shared with you, or a
                      simulation's analytics.
                    </p>
                  ) : (
                    <InviteRows invites={invites} />
                  )}
                </div>
              </section>
            )}
          </div>

        </div>

        {/* ── Sticky save bar ── */}
        {may && <div className="ip-save-bar">
          <span className={`ip-save-hint ${dirty ? 'is-dirty' : saved ? 'is-saved' : ''}`}>
            {saving
              ? 'Saving…'
              : dirty
              ? '● Unsaved changes'
              : saved
              ? '✓ Saved successfully'
              : isNew
              ? 'Fill in the details above and save.'
              : 'No unsaved changes.'}
          </span>
          <div style={{ display: 'flex', gap: 10 }}>
            <Link to="/company/interviews" className="sa-btn is-ghost" style={{ fontSize: 13 }}>
              Cancel
            </Link>
            <button
              type="button"
              className="sa-btn"
              onClick={() => void save()}
              disabled={saving || (!dirty && !isNew)}
            >
              {saving ? 'Saving…' : isNew ? 'Create process' : 'Save changes'}
            </button>
          </div>
        </div>}

      </div>
    </Frame>
  );
}

/** Where group discussions are planned and marked: shown once a plan has such a round. */
function GroupDiscussionsCard() {
  const [n, setN] = useState<{ ready: number; toMark: number; upcoming: number; rounds: number } | null>(null);
  useEffect(() => {
    gdApi
      .list()
      .then((d) =>
        setN({
          rounds: d.rounds.length,
          ready: d.rounds.reduce((a, r) => a + r.ready.length, 0),
          toMark: d.discussions.filter((x) => !x.decidedAt && new Date(x.startsAt).getTime() <= Date.now()).length,
          upcoming: d.discussions.filter((x) => !x.decidedAt && new Date(x.startsAt).getTime() > Date.now()).length,
        }),
      )
      .catch(() => setN(null));
  }, []);
  if (!n || (n.rounds === 0 && n.toMark + n.upcoming === 0)) return null;
  const parts = [
    n.toMark && `${n.toMark} to mark`,
    n.upcoming && `${n.upcoming} coming up`,
    n.ready && `${n.ready} student${n.ready === 1 ? '' : 's'} ready for one`,
  ].filter(Boolean);
  return (
    <Link to="/company/interviews/group-discussions" className={`gd-card ${n.toMark || n.ready ? 'is-due' : ''}`}>
      <span>
        <b>Group discussions</b>
        <small>{parts.length ? parts.join(' · ') : 'Plan one when students reach a group discussion round.'}</small>
      </span>
      <span aria-hidden="true">→</span>
    </Link>
  );
}
