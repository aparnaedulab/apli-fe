import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../../api/client';
import {
  baselineApi,
  type BaselineResult,
  type BaselineReviewItem,
  type BaselineSitting,
  type BaselineStatus,
  type GivenAnswers,
  type SittingQuestion,
  type Given,
} from '../../api/baseline';
import { Choice, Order, Sort } from './QuestionInputs';
import { duration, useTestTrace, type Trace } from '../../lib/testTrace';
import type { GoAnalysis, Finished, ProctorSummary } from '../../api/baseline';
import Shell from './Shell';
import './start-test.css';

/**
 * The starting test: a short general aptitude test, offered once when a
 * student signs in.
 *
 * Three screens. First what the test is, with a plain choice - take it now
 * or skip it. Then the test itself, against a clock, with every question one
 * click away. Then the result: a score, how each section went, and every
 * question with its answer, so the test teaches as well as measures.
 */

/** Set when the dashboard has sent a student here, so it does so once a session. */
export const OFFERED_KEY = 'apli.baseline.offered';

/** Answers kept in the tab for one go at one test, so a refresh does not lose them. */
export const savedKey = (testId: string, number = 1) => `apli.baseline.answers.${testId}.${number}`;
/** Where the screen's notes on a go are kept in the tab, beside its answers. */
export const traceKey = (testId: string, number = 1) => `apli.baseline.trace.${testId}.${number}`;

export default function StartTest() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<BaselineStatus | null>(null);
  const [sitting, setSitting] = useState<BaselineSitting | null>(null);
  const [done, setDone] = useState<Finished | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = (e: unknown, fallback: string) => setError(e instanceof ApiError ? e.message : fallback);

  useEffect(() => {
    sessionStorage.setItem(OFFERED_KEY, '1');
    baselineApi
      .status()
      .then(setStatus)
      .catch((e) => fail(e, 'Could not load the test.'));
  }, []);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      setSitting(await baselineApi.start());
    } catch (e) {
      fail(e, 'Could not start the test.');
    } finally {
      setBusy(false);
    }
  }

  async function skip() {
    setBusy(true);
    setError(null);
    try {
      await baselineApi.skip();
      navigate('/student', { replace: true });
    } catch (e) {
      fail(e, 'Could not skip the test.');
      setBusy(false);
    }
  }

  const finish = useCallback(async (answers: GivenAnswers, testId: string, number: number, trace: Trace) => {
    setBusy(true);
    setError(null);
    try {
      const r = await baselineApi.submit(answers, trace);
      sessionStorage.removeItem(savedKey(testId, number));
      sessionStorage.removeItem(traceKey(testId, number));
      setSitting(null);
      setDone(r);
    } catch (e) {
      fail(e, 'Could not send your answers. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }, []);

  let body: JSX.Element;
  if (done) body = <Result result={done.result} review={done.review} analysis={done.analysis} previous={done.previous} />;
  else if (sitting) body = <Sitting sitting={sitting} busy={busy} onFinish={finish} />;
  else if (!status) body = <p className="sa-loading bt-pad">{error ? '' : 'Loading the test…'}</p>;
  else if (!status.test) body = <Nothing />;
  else if (status.attempt?.status === 'COMPLETED' && status.attempt.result)
    body = <Result result={status.attempt.result} review={null} />;
  else body = <Intro status={status} busy={busy} onStart={start} onSkip={skip} />;

  return (
    <Shell>
      <div className="sa-wrap bt">
        {error && (
          <p className="sa-alert" role="alert">
            {error}
          </p>
        )}
        {body}
      </div>
    </Shell>
  );
}

/* --- before ---------------------------------------------------------------- */

function Intro({
  status,
  busy,
  onStart,
  onSkip,
}: {
  status: BaselineStatus;
  busy: boolean;
  onStart: () => void;
  onSkip: () => void;
}) {
  const test = status.test!;
  const resuming = status.attempt?.status === 'STARTED';
  const skipped = status.attempt?.status === 'SKIPPED';

  return (
    <section className="bt-intro">
      <p className="sa-eyebrow">Your starting point</p>
      <h1>{test.title}</h1>
      <p className="bt-lede">
        {test.intro ||
          'A short general aptitude test. It shows where you stand today, section by section, so you know what to practise first.'}
      </p>

      <ul className="bt-facts">
        <li>
          <b>{test.questionCount}</b>
          <span>questions</span>
        </li>
        <li>
          <b>{test.minutes}</b>
          <span>minutes</span>
        </li>
        <li>
          <b>{test.sections.length}</b>
          <span>{test.sections.length === 1 ? 'section' : 'sections'}</span>
        </li>
      </ul>

      <ul className="bt-sections">
        {test.sections.map((s) => (
          <li key={s.section}>
            {s.section} <small>{s.count}</small>
          </li>
        ))}
      </ul>

      <ul className="bt-rules">
        <li>The clock starts when you press start, and keeps running if you leave the page.</li>
        <li>Your answers are sent when time runs out, so answer what you can.</li>
        {test.proctored !== false && (
          <li>
            <b>Proctored:</b> it runs in full screen. Switching tab or app, leaving full screen and pasting are recorded,
            and you will see the record with your result. Nothing is recorded from your camera or microphone.
          </li>
        )}
        <li>You take it once. Your result is yours: it is not shown to recruiters.</li>
      </ul>

      <div className="bt-actions">
        <button type="button" className="sa-btn" onClick={onStart} disabled={busy}>
          {resuming ? 'Carry on with the test' : 'Start the test'}
        </button>
        {!resuming && (
          <button type="button" className="sa-btn is-ghost" onClick={onSkip} disabled={busy}>
            {skipped ? 'Not now' : 'Skip for now'}
          </button>
        )}
      </div>
      {!resuming && (
        <p className="bt-note">Skipping is fine. You can take the test later from your dashboard.</p>
      )}
    </section>
  );
}

function Nothing() {
  return (
    <section className="bt-intro">
      <p className="sa-eyebrow">Starting test</p>
      <h1>There is no test to take right now.</h1>
      <p className="bt-lede">When one is set, you will find it on your dashboard.</p>
      <div className="bt-actions">
        <Link to="/student" className="sa-btn">
          Go to your dashboard
        </Link>
      </div>
    </section>
  );
}

/* --- during ---------------------------------------------------------------- */

/** The test itself, against the clock - shared by the starting test and mock tests. */
export function Sitting({
  sitting,
  busy,
  onFinish,
}: {
  sitting: BaselineSitting;
  busy: boolean;
  onFinish: (answers: GivenAnswers, testId: string, number: number, trace: Trace) => void;
}) {
  const { questions, testId, number } = sitting;
  const [answers, setAnswers] = useState<GivenAnswers>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(savedKey(testId, number)) || '{}') as GivenAnswers;
    } catch {
      return {};
    }
  });
  const [at, setAt] = useState(0);
  // What the screen notes as they go: time on each question, changes, skips, time away.
  const proctored = Boolean(sitting.proctored);
  const trace = useTestTrace({ paged: true, storageKey: traceKey(testId, number), proctored });
  const proctor = useProctoring(proctored);
  useEffect(() => {
    const id = questions[at]?.id;
    if (id) trace.focus(id);
  }, [at, questions, trace]);
  const [confirming, setConfirming] = useState(false);
  const [left, setLeft] = useState(() => secondsLeft(sitting.endsAt));
  const sent = useRef(false);

  // Kept in the tab, so a refresh does not lose what has been answered.
  useEffect(() => {
    sessionStorage.setItem(savedKey(testId, number), JSON.stringify(answers));
  }, [answers, testId, number]);

  const answersRef = useRef(answers);
  answersRef.current = answers;

  const send = useCallback(
    (endedBy: Trace['endedBy'] = 'SUBMIT') => {
      if (sent.current) return;
      sent.current = true;
      const snap = trace.snapshot(endedBy);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      onFinish(answersRef.current, testId, number, snap);
    },
    [onFinish, testId, number, trace],
  );

  // If sending failed, allow another go.
  useEffect(() => {
    if (!busy && sent.current) sent.current = false;
  }, [busy]);

  useEffect(() => {
    const t = setInterval(() => {
      const s = secondsLeft(sitting.endsAt);
      setLeft(s);
      if (s <= 0) {
        clearInterval(t);
        send('TIMEOUT');
      }
    }, 1000);
    return () => clearInterval(t);
  }, [sitting.endsAt, send]);

  const q = questions[at]!;
  const answered = questions.filter((x) => isAnswered(answers[x.id])).length;
  const unanswered = questions.length - answered;
  const low = left <= 60;

  return (
    <section className="bt-sit">
      {proctor.gate && (
        <div className="bt-gate" role="dialog" aria-modal="true" aria-labelledby="bt-gate-title">
          <div>
            <h2 id="bt-gate-title">{proctor.entered ? 'Back to full screen to carry on' : 'This test is proctored'}</h2>
            <p>
              {proctor.entered
                ? 'The questions stay hidden outside full screen. The clock is still running.'
                : 'It runs in full screen. Switching tab or app, leaving full screen and pasting are recorded with the time they happened. Nothing is recorded from your camera or microphone.'}
            </p>
            <button type="button" className="sa-btn" onClick={proctor.enter}>
              {proctor.entered ? 'Return to full screen' : 'Enter full screen and begin'}
            </button>
            <p className="bt-gate-clock">{clock(left)} left</p>
          </div>
        </div>
      )}
      {proctor.warning > 0 && !proctor.gate && (
        <p className="bt-proctor-warn" role="alert">
          You stepped out of the test{proctor.warning > 1 ? ` (${proctor.warning} times)` : ''}. It has been recorded.
          <button type="button" className="sa-link" onClick={proctor.dismiss}>
            OK
          </button>
        </p>
      )}
      <header className="bt-bar">
        <div>
          <p className="sa-eyebrow">{sitting.title}</p>
          <p className="bt-count">
            Question {at + 1} of {questions.length} · {answered} answered
          </p>
        </div>
        <p className={`bt-clock ${low ? 'is-low' : ''}`} role="timer" aria-live={low ? 'polite' : 'off'}>
          {clock(left)}
          <small>left</small>
        </p>
      </header>

      <div className="bt-grid">
        <article className="bt-q">
          <p className="bt-q-section">{q.section}</p>
          <h2 className="bt-q-stem">{q.stem}</h2>
          <AnswerInput
            key={q.id}
            q={q}
            given={answers[q.id]}
            onChange={(v) => {
              trace.answer(q.id, v, isAnswered(v));
              setAnswers((a) => ({ ...a, [q.id]: v }));
            }}
          />

          <div className="bt-step">
            <button type="button" className="sa-btn is-ghost is-small" onClick={() => setAt(at - 1)} disabled={at === 0}>
              ← Previous
            </button>
            {isAnswered(answers[q.id]) && (
              <button
                type="button"
                className="sa-link bt-clear"
                onClick={() => {
                  trace.answer(q.id, undefined, false);
                  setAnswers((a) => {
                    const next = { ...a };
                    delete next[q.id];
                    return next;
                  });
                }}
              >
                Clear answer
              </button>
            )}
            {at < questions.length - 1 ? (
              <button type="button" className="sa-btn is-small" onClick={() => setAt(at + 1)}>
                Next →
              </button>
            ) : (
              <button type="button" className="sa-btn is-small" onClick={() => setConfirming(true)} disabled={busy}>
                Finish
              </button>
            )}
          </div>
        </article>

        <aside className="bt-nav" aria-label="Questions">
          <p className="bt-nav-title">Questions</p>
          <ol className="bt-nav-grid">
            {questions.map((x, i) => (
              <li key={x.id}>
                <button
                  type="button"
                  className={`bt-dot ${isAnswered(answers[x.id]) ? 'is-done' : ''} ${i === at ? 'is-here' : ''}`}
                  onClick={() => setAt(i)}
                  aria-label={`Question ${i + 1}${isAnswered(answers[x.id]) ? ', answered' : ''}`}
                  aria-current={i === at ? 'step' : undefined}
                >
                  {i + 1}
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className="sa-btn is-wide" onClick={() => setConfirming(true)} disabled={busy}>
            Finish the test
          </button>

          {confirming && (
            <div className="bt-confirm" role="group" aria-label="Confirm finishing">
              <p>
                {unanswered > 0
                  ? `${unanswered} ${unanswered === 1 ? 'question is' : 'questions are'} not answered yet. Finish anyway?`
                  : 'Send your answers? You cannot change them after this.'}
              </p>
              <div className="bt-actions">
                <button type="button" className="sa-btn is-small" onClick={() => send()} disabled={busy}>
                  {busy ? 'Sending…' : 'Yes, finish'}
                </button>
                <button type="button" className="sa-btn is-ghost is-small" onClick={() => setConfirming(false)}>
                  Keep going
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

const HOW: Record<SittingQuestion['kind'], string> = {
  one: 'Choose one answer.',
  many: 'Tick every right answer.',
  sort: 'Drag each item into the right group, or tap an item and then its group.',
  order: 'Drag the items into the right order, or use the arrows.',
};

/**
 * One question's answer, in the way its kind asks: the same inputs as a
 * simulation's quick check, so a student who has done one knows the other.
 */
function AnswerInput({ q, given, onChange }: { q: SittingQuestion; given: Given | undefined; onChange: (v: Given) => void }) {
  const list = Array.isArray(given) ? given : undefined;
  return (
    <>
      <p className="bt-how">{HOW[q.kind]}</p>
      {q.kind === 'one' ? (
        <fieldset className="bt-options">
          <legend className="sr-only">Choose one answer</legend>
          {q.options.map((opt, i) => (
            <label key={i} className={`bt-option ${given === i ? 'is-on' : ''}`}>
              <input type="radio" name={`q-${q.id}`} checked={given === i} onChange={() => onChange(i)} />
              <span className="bt-letter" aria-hidden="true">
                {String.fromCharCode(65 + i)}
              </span>
              <span>{opt}</span>
            </label>
          ))}
        </fieldset>
      ) : q.kind === 'many' ? (
        <Choice q={{ id: q.id, kind: 'choice', prompt: q.stem, options: q.options, multiple: true }} given={list ?? []} locked={false} onChange={onChange} />
      ) : q.kind === 'sort' ? (
        <Sort
          q={{ id: q.id, kind: 'sort', prompt: q.stem, groups: q.groups ?? [], items: q.options }}
          given={list}
          locked={false}
          onChange={onChange}
        />
      ) : (
        <Order
          q={{ id: q.id, kind: 'order', prompt: q.stem, items: q.options }}
          given={list && list.length === q.options.length ? list : q.options.map((_, i) => i)}
          locked={false}
          onChange={onChange}
        />
      )}
    </>
  );
}

/** Whether a question has an answer: an empty tick list, or a sort with nothing placed, is none. */
const isAnswered = (v: Given | undefined) => (Array.isArray(v) ? v.some((x) => x >= 0) : v !== undefined);

/**
 * Proctoring on screen: keep a proctored test in full screen, and say so when
 * the student steps out. What happened is recorded by the trace; this is only
 * what the student sees. Where the browser has no full screen (some phones),
 * the gate never shows and the go is noted as not in full screen.
 */
function useProctoring(on: boolean) {
  const supported = typeof document !== 'undefined' && document.fullscreenEnabled;
  const [full, setFull] = useState(() => Boolean(document.fullscreenElement));
  const [entered, setEntered] = useState(false);
  const [warning, setWarning] = useState(0);
  // The browser said no to full screen: carry on without it rather than lock the student out. The go records it.
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    if (!on) return;
    const onFull = () => {
      const now = Boolean(document.fullscreenElement);
      setFull(now);
      if (now) setEntered(true);
    };
    const back = () => setWarning((n) => n + 1);
    // A tab switch blurs the window too: count it once, as a tab switch.
    let blurred = false;
    let hid = false;
    const onVisibility = () => {
      if (document.hidden) hid = true;
      else back();
    };
    const onBlur = () => {
      blurred = true;
      hid = false;
    };
    const onFocus = () => {
      if (blurred && !hid) back();
      blurred = false;
    };
    document.addEventListener('fullscreenchange', onFull);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('fullscreenchange', onFull);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [on]);

  const enter = useCallback(() => {
    const asked = document.documentElement.requestFullscreen?.();
    if (!asked) return setRefused(true);
    void asked.catch(() => setRefused(true));
  }, []);

  return {
    gate: on && supported && !full && !refused,
    entered,
    warning,
    enter,
    dismiss: () => setWarning(0),
  };
}

function secondsLeft(endsAt: string) {
  return Math.max(0, Math.round((Date.parse(endsAt) - Date.now()) / 1000));
}

function clock(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/* --- after ----------------------------------------------------------------- */

/** A finished go: the score, each section, and every question with its answer. */
export function Result({
  result,
  review,
  eyebrow = 'Your starting point',
  note = 'This is a starting point, not a grade: it is yours, and it is not shown to recruiters.',
  actions,
  analysis,
  previous,
}: {
  result: BaselineResult;
  review: (BaselineReviewItem & { ms?: number | null })[] | null;
  analysis?: GoAnalysis | null;
  previous?: Finished['previous'];
  eyebrow?: string;
  note?: string;
  actions?: JSX.Element;
}) {
  return (
    <section className="bt-result">
      <p className="sa-eyebrow">{eyebrow}</p>
      <h1>
        You scored <span className="sa-mark">{result.percent ?? 0}%</span>
      </h1>
      <p className="bt-lede">
        {result.score} of {result.total} right.
        {result.weakest && result.sections.length > 1
          ? ` ${result.weakest} is the section to practise first.`
          : ''}{' '}
        {note}
      </p>

      <ul className="bt-bars">
        {result.sections.map((s) => (
          <li key={s.section} className={s.section === result.weakest && result.sections.length > 1 ? 'is-weak' : ''}>
            <span className="bt-bar-label">{s.section}</span>
            <span className="bt-bar-track" aria-hidden="true">
              <span style={{ width: `${s.percent ?? 0}%` }} />
            </span>
            <span className="bt-bar-value">
              {s.correct}/{s.total}
            </span>
          </li>
        ))}
      </ul>

      {analysis && <GoPanel a={analysis} percentNow={result.percent} previous={previous ?? null} />}

      <div className="bt-actions">
        {actions ?? (
          <Link to="/student" className="sa-btn">
            Go to your dashboard
          </Link>
        )}
      </div>

      {review && (
        <details className="bt-review">
          <summary>See every question and its answer</summary>
          <ol>
            {review.map((q) => {
              const right = q.right;
              const single = q.kind === 'one';
              return (
                <li key={q.id} className={right ? 'is-right' : 'is-wrong'}>
                  <p className="bt-q-section">
                    {q.section} · {q.chosen === null ? 'Not answered' : right ? 'Right' : 'Wrong'}
                    {q.ms ? ` · ${duration(q.ms)}` : ''}
                  </p>
                  <p className="bt-review-stem">{q.stem}</p>
                  {single ? (
                    <p>
                      Answer: <b>{q.answerText[0]}</b>
                      {q.chosenText && !right && <> · You chose: {q.chosenText[0]}</>}
                    </p>
                  ) : (
                    <div className="bt-review-lists">
                      <div>
                        <p className="bt-review-label">{q.kind === 'order' ? 'Right order' : 'Answer'}</p>
                        <ReviewList kind={q.kind} items={q.answerText} />
                      </div>
                      {q.chosenText && !right && (
                        <div>
                          <p className="bt-review-label">Yours</p>
                          <ReviewList kind={q.kind} items={q.chosenText} />
                        </div>
                      )}
                    </div>
                  )}
                  {q.explanation && <p className="bt-review-why">{q.explanation}</p>}
                </li>
              );
            })}
          </ol>
        </details>
      )}
    </section>
  );
}

function ReviewList({ kind, items }: { kind: SittingQuestion['kind']; items: string[] }) {
  return kind === 'order' ? (
    <ol>
      {items.map((t, i) => (
        <li key={i}>{t}</li>
      ))}
    </ol>
  ) : (
    <ul>
      {items.map((t, i) => (
        <li key={i}>{t}</li>
      ))}
    </ul>
  );
}

/**
 * How a go went, beyond the score: where the time went, pace against
 * accuracy, what changing answers did, and what was left - with "since
 * last time" when there was a last time.
 */
function GoPanel({ a, percentNow, previous }: { a: GoAnalysis; percentNow: number | null; previous: Finished['previous'] }) {
  const tips: string[] = [];
  if (a.pace.quickWrong > 0 && a.pace.quickWrong >= a.pace.slowWrong)
    tips.push(`${a.pace.quickWrong} wrong answer${a.pace.quickWrong === 1 ? ' was' : 's were'} given quickly - slow down and read each option.`);
  if (a.changes.rightToWrong > a.changes.wrongToRight)
    tips.push('Changing answers cost you more than it gained - your first answer was often right.');
  if (a.endedBy === 'TIMEOUT') tips.push('The clock ran out - practise keeping an eye on the time per question.');
  const heavy = [...a.sections].sort((x, y) => y.ms - x.ms)[0];
  const total = a.sections.reduce((n, s) => n + s.ms, 0);
  if (heavy && a.sections.length > 1 && total > 0 && heavy.total > 0 && heavy.correct / heavy.total < 0.5)
    tips.push(`${heavy.section} took ${Math.round((100 * heavy.ms) / total)}% of your time and is where you lost most marks.`);

  return (
    <section className="bt-go" aria-label="How your go went">
      <h2>How your go went</h2>
      {a.proctor && <ProctorNote p={a.proctor} />}
      <ul className="bt-go-stats">
        <li>
          <b>{duration(a.totalMs)}</b>
          <span>time taken{a.endedBy === 'TIMEOUT' ? ' · clock ran out' : ''}</span>
        </li>
        <li>
          <b>{a.unanswered}</b>
          <span>left blank</span>
        </li>
        <li>
          <b>{a.changes.questions}</b>
          <span>
            answers changed
            {a.changes.wrongToRight + a.changes.rightToWrong > 0 &&
              ` · ${a.changes.wrongToRight} to right, ${a.changes.rightToWrong} to wrong`}
          </span>
        </li>
        <li>
          <b>{a.cameBack}</b>
          <span>skipped, then answered</span>
        </li>
        {previous && (
          <li>
            <b>
              {percentNow !== null && previous.percent !== null
                ? `${percentNow - previous.percent >= 0 ? '+' : ''}${percentNow - previous.percent}%`
                : '–'}
            </b>
            <span>
              since go {previous.number}
              {previous.totalMs !== null && ` · ${duration(Math.abs(a.totalMs - previous.totalMs))} ${a.totalMs <= previous.totalMs ? 'faster' : 'slower'}`}
            </span>
          </li>
        )}
      </ul>

      <div className="bt-go-grid">
        <div>
          <h3>Time by section</h3>
          <ul className="bt-go-sections">
            {a.sections.map((s) => (
              <li key={s.section}>
                <span>{s.section}</span>
                <span>{duration(s.ms)}</span>
                <span>
                  {s.correct}/{s.total} right
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Pace and accuracy</h3>
          <p className="bt-go-note">Quick means under your own middle time of {duration(a.pace.thresholdMs)}.</p>
          <table className="bt-go-pace">
            <thead>
              <tr>
                <th scope="col" />
                <th scope="col">Right</th>
                <th scope="col">Wrong</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Quick</th>
                <td>{a.pace.quickRight}</td>
                <td className={a.pace.quickWrong ? 'is-warn' : ''}>{a.pace.quickWrong}</td>
              </tr>
              <tr>
                <th scope="row">Slow</th>
                <td>{a.pace.slowRight}</td>
                <td>{a.pace.slowWrong}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {a.slowest.length > 0 && (
        <p className="bt-go-note">
          Longest on:{' '}
          {a.slowest.map((q, i) => (
            <span key={q.n}>
              {i > 0 && ', '}Q{q.n} ({q.section}, {duration(q.ms)}
              {q.right === null ? '' : q.right ? ', right' : ', wrong'})
            </span>
          ))}
          {a.awayCount > 0 && ` · You left the page ${a.awayCount} time${a.awayCount === 1 ? '' : 's'}.`}
        </p>
      )}

      {tips.length > 0 && (
        <ul className="bt-go-tips">
          {tips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** What proctoring noted on this go, told to the student plainly. */
function ProctorNote({ p }: { p: ProctorSummary }) {
  const leaves = p.tabSwitches + p.windowLeaves + p.fullscreenExits;
  const times = (n: number) => (n === 1 ? 'once' : `${n} times`);
  const facts = [
    p.fullscreen ? (p.fullscreenExits ? `left full screen ${times(p.fullscreenExits)}` : 'stayed in full screen') : 'not in full screen',
    p.tabSwitches ? `switched tab ${times(p.tabSwitches)}` : null,
    p.windowLeaves ? `switched app ${times(p.windowLeaves)}` : null,
    p.pastes ? `pasted ${times(p.pastes)}` : null,
    p.overtimeSec ? `answers arrived ${Math.ceil(p.overtimeSec / 60)} min late` : 'on time',
  ].filter(Boolean);
  return (
    <p className={`bt-proctor ${p.review ? 'is-review' : ''}`}>
      <b>Proctoring:</b> {facts.join(' · ')}.
      {p.review
        ? ' This go is marked for review.'
        : leaves === 0 && !p.pastes
          ? ' Nothing to note.'
          : ''}
    </p>
  );
}
