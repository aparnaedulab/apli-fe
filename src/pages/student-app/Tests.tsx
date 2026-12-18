import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { assessmentApi, type AssessmentRow } from '../../api/assessments';
import type { Answers, StudentQuestion } from '../../api/taskPages';
import { Choice, Order, Sort, Written } from './QuestionInputs';
import { KINDS, kindOf } from './TestIntro';
import Shell from './Shell';

/**
 * Tests companies have sent the student. One taken on Apli.ai is started
 * here, against a clock that keeps running if the page is closed; answers
 * are saved as they go, and it is marked the moment it is handed in. One on
 * a company's own platform is a link, then a reference sent back.
 */

const msg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const RESULT: Record<string, { label: string; tone: string }> = {
  ASSIGNED: { label: 'To take', tone: 'is-review' },
  SUBMITTED: { label: 'Handed in, waiting for the company', tone: 'is-working' },
  PASSED: { label: 'Cleared', tone: 'is-verified' },
  FAILED: { label: 'Not cleared', tone: 'is-changes' },
  MISSED: { label: 'The date went by', tone: '' },
};

function about(a: AssessmentRow['assessment']) {
  return [
    a.hosted ? `${a.questionCount} question${a.questionCount === 1 ? '' : 's'}` : 'On the company’s own site',
    a.durationMin ? `${a.durationMin} minutes` : 'No time limit',
    a.supervised ? 'Taken with someone watching' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export default function StudentTests() {
  const [rows, setRows] = useState<AssessmentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      assessmentApi
        .mine()
        .then(setRows)
        .catch((e) => setError(msg(e, 'Your tests could not load.'))),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const toTake = rows?.filter((r) => r.status === 'ASSIGNED') ?? [];
  /** Only the latest try of a test can lead to another. */
  const isLatest = (r: AssessmentRow) => !rows?.some((x) => x.assessment.id === r.assessment.id && x.attempt > r.attempt);
  const done = rows?.filter((r) => r.status !== 'ASSIGNED') ?? [];

  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">Tests</p>
          <h1>
            Tests from <span className="sa-mark">companies</span>
          </h1>
          <p className="sa-lede">
            {toTake.length
              ? `${toTake.length} test${toTake.length === 1 ? '' : 's'} to take.`
              : 'When a company you applied to sends you a test, it shows up here.'}
          </p>
        </div>
      </section>
      <div className="sa-wrap sa-body st">
        {error && <p className="sa-alert">{error}</p>}
        {!rows && !error && <p className="sa-loading">Loading…</p>}
        {rows && rows.length === 0 && (
          <section className="sa-panel sa-soon">
            <h2>No tests yet</h2>
            <p>Companies send tests to students they have shortlisted. Keep applying.</p>
            <Link to="/student/jobs" className="sa-btn">
              See jobs <span aria-hidden="true">→</span>
            </Link>
          </section>
        )}
        {toTake.length > 0 && (
          <section>
            <h2 className="st-h">To take</h2>
            <ul className="st-list">
              {toTake.map((r) => (
                <TestCard key={r.id} row={r} latest={isLatest(r)} onChange={load} />
              ))}
            </ul>
          </section>
        )}
        {done.length > 0 && (
          <section>
            <h2 className="st-h">Done</h2>
            <ul className="st-list">
              {done.map((r) => (
                <TestCard key={r.id} row={r} latest={isLatest(r)} onChange={load} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </Shell>
  );
}

function TestCard({ row, latest, onChange }: { row: AssessmentRow; latest: boolean; onChange: () => void }) {
  const a = row.assessment;
  const nav = useNavigate();
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const st = RESULT[row.status] ?? RESULT.ASSIGNED!;
  const scored = row.score !== null && row.maxScore !== null && Number(row.maxScore) > 0;
  // Another try is there while tries are left, and the test was not cleared.
  const canRetry = latest && (row.status === 'FAILED' || row.status === 'MISSED') && row.attempt <= a.retakes;

  async function act(f: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await f();
      onChange();
    } catch (e) {
      setError(msg(e, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="st-card">
      <div className="st-top">
        <div>
          <b>{a.title}</b>
          <span>
            {a.setBy}
            {row.application ? ` · for ${row.application.jobTitle}` : ''}
          </span>
          <small>{about(a)}</small>
        </div>
        <span className={`sa-status ${row.status === 'ASSIGNED' && row.startedAt ? 'is-working' : st.tone}`}>
          {row.status === 'ASSIGNED' && row.startedAt ? 'Started' : st.label}
        </span>
      </div>

      {row.status === 'ASSIGNED' && row.dueAt && <p className="st-due">Take it by {day(row.dueAt)}.</p>}
      {scored && row.status !== 'ASSIGNED' && (
        <p className="st-score">
          You had <b>{Number(row.score)}</b> of {Number(row.maxScore)} right
          {a.hosted && a.questionCount > Number(row.maxScore) ? ', and the company reads your written answers' : ''}.
        </p>
      )}
      {row.feedback && <blockquote className="st-feedback">{row.feedback}</blockquote>}
      {row.attempt > 1 && <p className="st-due">Try {row.attempt}</p>}
      {error && <p className="sa-alert">{error}</p>}

      <div className="st-acts">
        {row.status === 'ASSIGNED' && a.hosted && (
          <button type="button" className="sa-btn" onClick={() => nav(`/student/assessments/${row.id}`)}>
            {row.startedAt ? 'Carry on' : 'See the test'} <span aria-hidden="true">→</span>
          </button>
        )}
        {row.status === 'ASSIGNED' && !a.hosted && (
          <>
            {a.url && (
              <a className="sa-btn is-ghost" href={a.url} target="_blank" rel="noreferrer noopener">
                Open the test
              </a>
            )}
            <input className="st-ref" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Reference or score slip it gave you" maxLength={191} />
            <button type="button" className="sa-btn" disabled={busy || !ref.trim()} onClick={() => act(() => assessmentApi.submit(row.id, ref.trim()))}>
              I have taken it
            </button>
          </>
        )}
        {canRetry && (
          <button type="button" className="sa-btn is-ghost" disabled={busy} onClick={() => act(() => assessmentApi.retake(row.id))}>
            Try again ({a.retakes + 1 - row.attempt} left)
          </button>
        )}
      </div>
    </li>
  );
}

/* ── Taking one ─────────────────────────────────────────────────────────── */

type Phase = 'intro' | 'taking' | 'done';

const orderOf = (q: Extract<StudentQuestion, { kind: 'order' }>, answers: Answers) => {
  const a = answers[q.id];
  return Array.isArray(a) && a.length === q.items.length ? a : q.items.map((_, i) => i);
};

function answered(q: StudentQuestion, answers: Answers) {
  const a = answers[q.id];
  if (q.kind === 'text') return typeof a === 'string' && a.trim().length > 0;
  // Left as shown it still counts when handed in, but it is not yet an answer they gave.
  if (q.kind === 'order') return Array.isArray(a);
  if (q.kind === 'sort') return Array.isArray(a) && a.length === q.items.length && a.every((g) => g >= 0);
  return Array.isArray(a) && a.length > 0;
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

export function TakeTest() {
  const { id } = useParams();
  const [row, setRow] = useState<AssessmentRow | null>(null);
  const [questions, setQuestions] = useState<StudentQuestion[]>([]);
  const [answers, setAnswers] = useState<Answers>({});
  const [phase, setPhase] = useState<Phase>('intro');
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<'saved' | 'saving' | 'failed' | null>(null);
  const [now, setNow] = useState(Date.now());
  /** Server time minus this device's, so the clock agrees with the one that counts. */
  const skew = useRef(0);
  const dirty = useRef(false);
  const latest = useRef<Answers>({});
  const finishing = useRef(false);

  useEffect(() => {
    assessmentApi
      .mine()
      .then((rows) => {
        const r = rows.find((x) => x.id === id);
        if (!r) throw new Error('missing');
        setRow(r);
        if (r.status !== 'ASSIGNED') setPhase('done');
        else if (r.startedAt) void begin();
      })
      .catch((e) => setError(msg(e, 'This test could not be found.')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function begin() {
    setBusy(true);
    setError(null);
    try {
      const r = await assessmentApi.start(id!);
      skew.current = new Date(r.now).getTime() - Date.now();
      setRow(r.assessment);
      setQuestions(r.questions);
      setAnswers(r.answers);
      latest.current = r.answers;
      setPhase('taking');
    } catch (e) {
      setError(msg(e, 'The test could not start. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  const hand = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    setBusy(true);
    setError(null);
    // An order question left as shown is still an answer.
    const full: Answers = { ...latest.current };
    for (const q of questions) if (q.kind === 'order' && !full[q.id]) full[q.id] = orderOf(q, full);
    try {
      setRow(await assessmentApi.finish(id!, full));
      setPhase('done');
    } catch (e) {
      finishing.current = false;
      setError(msg(e, 'It could not be handed in. Check your connection and try again.'));
    } finally {
      setBusy(false);
    }
  }, [id, questions]);

  // The clock, and saving as they go.
  useEffect(() => {
    if (phase !== 'taking') return;
    const tick = setInterval(() => setNow(Date.now()), 500);
    const save = setInterval(() => {
      if (!dirty.current) return;
      dirty.current = false;
      setSaved('saving');
      assessmentApi
        .save(id!, latest.current)
        .then(() => setSaved('saved'))
        .catch(() => {
          dirty.current = true;
          setSaved('failed');
        });
    }, 3000);
    return () => {
      clearInterval(tick);
      clearInterval(save);
    };
  }, [phase, id]);

  const ends = row?.endsAt ? new Date(row.endsAt).getTime() : null;
  const left = ends === null ? null : ends - (now + skew.current);

  // At zero it hands itself in.
  useEffect(() => {
    if (phase === 'taking' && left !== null && left <= 0) void hand();
  }, [phase, left, hand]);

  const set = (qid: string, v: number[] | string) => {
    const next = { ...latest.current, [qid]: v };
    latest.current = next;
    dirty.current = true;
    setAnswers(next);
  };

  if (error && !row) {
    return (
      <Shell>
        <div className="sa-wrap sa-body">
          <p className="sa-alert">{error}</p>
          <Link to="/student/assessments" className="sa-link">
            ← Your tests
          </Link>
        </div>
      </Shell>
    );
  }
  if (!row) {
    return (
      <Shell>
        <div className="sa-wrap sa-body">
          <p className="sa-loading">Loading…</p>
        </div>
      </Shell>
    );
  }
  const a = row.assessment;

  if (phase === 'intro') {
    return (
      <Shell>
        <section className="sa-hero is-short">
          <div className="sa-wrap">
            <Link to="/student/assessments" className="sa-link is-small">
              ← Your tests
            </Link>
            <h1>{a.title}</h1>
            <p className="sa-lede">
              {a.setBy}
              {row.application ? ` · for ${row.application.jobTitle}` : ''}
            </p>
          </div>
        </section>
        <div className="sa-wrap sa-body">
          <section className="sa-panel st-intro">
            <ul className="st-facts">
              <li>
                <b>{a.questionCount}</b> question{a.questionCount === 1 ? '' : 's'}
              </li>
              <li>
                <b>{a.durationMin ? `${a.durationMin} minutes` : 'No time limit'}</b>
              </li>
              <li>
                <b>{a.retakes ? `${a.retakes + 1} tries` : 'One try'}</b>
              </li>
            </ul>
            {a.instructions && <p className="st-instructions">{a.instructions}</p>}
            <ul className="st-rules">
              {a.durationMin ? (
                <li>The clock starts when you press Start and keeps running if you close the page. At zero, your answers are handed in.</li>
              ) : (
                <li>There is no time limit. Hand it in when you are done.</li>
              )}
              <li>Your answers are saved as you go, so a dropped connection loses nothing. Open the test again to carry on.</li>
              <li>You can move between questions and change any answer until you hand it in.</li>
              <li>Only {a.setBy} sees your answers. The right answers are not shown.</li>
            </ul>
            {error && <p className="sa-alert">{error}</p>}
            <button type="button" className="sa-btn" onClick={begin} disabled={busy}>
              {busy ? 'Starting…' : 'Start the test'} <span aria-hidden="true">→</span>
            </button>
          </section>
        </div>
      </Shell>
    );
  }

  if (phase === 'done') {
    const st = RESULT[row.status] ?? RESULT.SUBMITTED!;
    const scored = row.score !== null && row.maxScore !== null && Number(row.maxScore) > 0;
    return (
      <Shell>
        <div className="sa-wrap sa-body">
          <section className="sa-panel st-intro">
            <p className="sa-eyebrow">Handed in</p>
            <h1>{a.title}</h1>
            <span className={`sa-status ${st.tone}`}>{st.label}</span>
            {scored && (
              <p className="st-score">
                You had <b>{Number(row.score)}</b> of {Number(row.maxScore)} right.
              </p>
            )}
            <p className="st-instructions">
              {row.status === 'SUBMITTED'
                ? `${a.setBy} reads your answers and decides. You will be told here and by notification.`
                : row.status === 'PASSED'
                  ? `${a.setBy} can see you cleared it.`
                  : `${a.setBy} can see your result.`}
            </p>
            <Link to="/student/assessments" className="sa-btn">
              Back to your tests
            </Link>
          </section>
        </div>
      </Shell>
    );
  }

  const q = questions[at]!;
  const total = questions.length;
  const count = questions.filter((x) => answered(x, answers)).length;
  const kind = KINDS.find((k) => k.key === kindOf(q));
  const nums = (v: number[] | string | undefined) => (Array.isArray(v) ? v : undefined);
  const low = left !== null && left < 60_000;

  return (
    <Shell>
      <div className="st-bar">
        <div className="sa-wrap">
          <b>{a.title}</b>
          <span className="st-saved" role="status">
            {saved === 'saving' ? 'Saving…' : saved === 'failed' ? 'Not saved, retrying' : saved === 'saved' ? 'Saved' : ''}
          </span>
          {left !== null && (
            <span className={`st-clock ${low ? 'is-low' : ''}`} aria-live={low ? 'polite' : 'off'}>
              {clock(left)} left
            </span>
          )}
        </div>
      </div>
      <div className="sa-wrap sa-body">
        <section className="qc is-wide st-take">
          <aside className="qc-nav" aria-label="Questions">
            <div className="qc-nav-head">
              <b>
                {count} of {total} answered
              </b>
              <div className="tp-bar">
                <span style={{ width: `${Math.round((count / Math.max(1, total)) * 100)}%` }} />
              </div>
            </div>
            <ol className="qc-nav-list">
              {questions.map((x, i) => (
                <li key={x.id}>
                  <button type="button" className={`${i === at ? 'is-on' : ''} ${answered(x, answers) ? 'is-answered' : ''}`} onClick={() => setAt(i)}>
                    <span className="qc-nav-n">{answered(x, answers) ? '✓' : i + 1}</span>
                    <span className="qc-nav-text">
                      <b>Question {i + 1}</b>
                      <span>{x.prompt}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </aside>

          <div className="qc-stage">
            <header className="qc-head">
              <div>
                <p className="qc-count">
                  Question {at + 1} of {total}
                </p>
              </div>
            </header>
            <div className="qc-card" key={q.id}>
              {kind && (
                <span className="qc-hint">
                  {kind.picture}
                  {kind.title}
                  {q.kind === 'choice' && q.multiple ? ' - more than one can be right' : ''}
                </span>
              )}
              <p className="qc-prompt">{q.prompt}</p>
              {q.kind === 'text' && <Written q={q} given={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : ''} locked={false} onChange={(v) => set(q.id, v)} />}
              {q.kind === 'choice' && <Choice q={q} given={nums(answers[q.id]) ?? []} locked={false} onChange={(v) => set(q.id, v)} />}
              {q.kind === 'sort' && <Sort q={q} given={nums(answers[q.id])} locked={false} onChange={(v) => set(q.id, v)} />}
              {q.kind === 'order' && <Order q={q} given={orderOf(q, answers)} locked={false} onChange={(v) => set(q.id, v)} />}
            </div>
            {error && <p className="sa-alert">{error}</p>}
            <footer className="qc-foot">
              <button type="button" className="sa-quiet" onClick={() => setAt(at - 1)} disabled={at === 0}>
                <span aria-hidden="true">←</span> Previous
              </button>
              <span className="qc-foot-mid">
                {count} of {total} answered
              </span>
              {at < total - 1 ? (
                <button type="button" className="sa-btn" onClick={() => setAt(at + 1)}>
                  Next question <span aria-hidden="true">→</span>
                </button>
              ) : (
                <button type="button" className="sa-btn" onClick={hand} disabled={busy}>
                  {busy ? 'Handing in…' : count < total ? `Hand in (${total - count} unanswered)` : 'Hand in'}
                </button>
              )}
            </footer>
          </div>
        </section>
      </div>
    </Shell>
  );
}
