import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  practiceApi,
  SECTION_LABEL,
  type AptitudeOverview,
  type PracticeSession,
  type Section,
  type SessionMode,
} from '../../api/practice';
import Shell from './Shell';
import './mock-progress.css';
import './prepare.css';

type Start = { mode: SessionMode; section?: Section; topic?: string };

/**
 * /student/practice - aptitude practice. Topic sets, a timed mixed test, and
 * a review of the questions they got wrong. Each answer is marked at once,
 * with the explanation.
 */
export default function Practice() {
  const { hasModule } = useAuth();
  const [params, setParams] = useSearchParams();
  const [overview, setOverview] = useState<AptitudeOverview | null>(null);
  const [session, setSession] = useState<PracticeSession | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const load = useCallback(() => {
    practiceApi
      .aptitude()
      .then(setOverview)
      .catch((e: Error) => setError(e.message));
  }, []);

  const start = useCallback(async (input: Start) => {
    setBusy(true);
    setError('');
    try {
      const s = await practiceApi.start(input);
      if (s.questions.length === 0) setError(input.mode === 'REVIEW' ? 'Nothing to review - you have no wrong answers waiting.' : 'No questions here yet.');
      else setSession(s);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);

  const on = hasModule('dev.aptitude');

  useEffect(() => {
    if (!on) return;
    load();
    // Opened from a plan step: start what the link asked for, once.
    const mode = params.get('mode');
    if (!started.current && (mode === 'REVIEW' || mode === 'MIXED')) {
      started.current = true;
      void start({ mode });
    }
  }, [on, load, start, params]);

  const focus = params.get('section') as Section | null;

  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">
            <Link to="/student/prepare">← Prepare</Link>
          </p>
          <h1>
            <span className="sa-mark">Practice</span>
          </h1>
          <p className="sa-lede">
            Quantitative, reasoning, verbal and technical questions. Each answer is marked straight away and explained.
            Questions you get wrong come back in your review.
          </p>
        </div>
      </section>

      <div className="sa-wrap mt">
        {!on && <p className="sa-empty">Practice is not switched on for your university yet.</p>}
        {error && <p className="sa-alert">{error}</p>}
        {on && session && (
          <Runner
            session={session}
            onEnd={() => {
              setSession(null);
              setParams({}, { replace: true });
              load();
            }}
          />
        )}
        {on && !session && !overview && !error && <p className="sa-loading">Loading…</p>}
        {on && !session && overview && <Overview o={overview} busy={busy} focus={focus} onStart={start} />}
      </div>
    </Shell>
  );
}

function Overview({
  o,
  busy,
  focus,
  onStart,
}: {
  o: AptitudeOverview;
  busy: boolean;
  focus: Section | null;
  onStart: (s: Start) => void;
}) {
  const sections = focus ? [...o.sections].sort((a) => (a.section === focus ? -1 : 0)) : o.sections;
  return (
    <>
      <ul className="mp-tiles">
        <li>
          <b>{o.totals.attempts}</b>
          <span>questions answered</span>
        </li>
        <li>
          <b>{o.totals.accuracy === null ? '–' : `${o.totals.accuracy}%`}</b>
          <span>answered right</span>
        </li>
        <li>
          <b>{o.toRetry}</b>
          <span>waiting in your review</span>
        </li>
      </ul>

      <section className="pp-panel">
        <h2>Start</h2>
        <div className="pp-row">
          <button type="button" className="sa-btn" disabled={busy} onClick={() => onStart({ mode: 'MIXED' })}>
            Timed test: 20 questions in 20 minutes
          </button>
          <button
            type="button"
            className="sa-btn is-ghost"
            disabled={busy || o.toRetry === 0}
            onClick={() => onStart({ mode: 'REVIEW' })}
          >
            Review my mistakes ({o.toRetry})
          </button>
        </div>
        <p className="pp-note pp-adapt">
          Practice adapts to you: each topic has three levels. Get four of five right and the next set is harder; get
          fewer than half and it eases off. Your level is yours alone.
        </p>
      </section>

      {o.weakTopics.length > 0 && (
        <section className="pp-panel">
          <h2>Your weakest topics</h2>
          <ul className="pp-tasks">
            {o.weakTopics.map((w) => (
              <li key={w.section + w.topic}>
                <span>
                  {w.topic}
                  <small>
                    {SECTION_LABEL[w.section]} · {w.accuracy}% right over {w.attempts} questions
                  </small>
                </span>
                <button
                  type="button"
                  className="pp-link"
                  disabled={busy}
                  onClick={() => onStart({ mode: 'TOPIC', section: w.section, topic: w.topic })}
                >
                  Practise →
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sections.map((s) => (
        <section key={s.section} className="pp-panel">
          <h2>{SECTION_LABEL[s.section]}</h2>
          <table className="pp-table">
            <thead>
              <tr>
                <th scope="col">Topic</th>
                <th scope="col">Questions</th>
                <th scope="col">You answered</th>
                <th scope="col">Right</th>
                <th scope="col">Your level</th>
                <th scope="col">
                  <span className="sr-only">Start</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {s.topics.map((t) => (
                <tr key={t.topic}>
                  <td>{t.topic}</td>
                  <td>{t.questions}</td>
                  <td>{t.attempts}</td>
                  <td>{t.accuracy === null ? '–' : `${t.accuracy}%`}</td>
                  <td>
                    <LevelDots level={t.level} />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="pp-link"
                      disabled={busy}
                      onClick={() => onStart({ mode: 'TOPIC', section: s.section, topic: t.topic })}
                    >
                      Practise →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </>
  );
}

type Marked = { chosen: number; correct: boolean; answerIndex: number; explanation: string | null; level: 1 | 2 | 3; levelBefore: 1 | 2 | 3 };

const LEVEL_WORDS = { 1: 'Level 1 of 3: the basics', 2: 'Level 2 of 3: exam standard', 3: 'Level 3 of 3: the hardest' } as const;

/** Three dots, filled up to the level, with the level in words for screen readers. */
function LevelDots({ level }: { level: 1 | 2 | 3 }) {
  return (
    <span className="pp-level" title={LEVEL_WORDS[level]}>
      <span aria-hidden="true">{[1, 2, 3].map((n) => (n <= level ? '●' : '○')).join('')}</span>
      <span className="sr-only">{LEVEL_WORDS[level]}</span>
    </span>
  );
}

function Runner({ session, onEnd }: { session: PracticeSession; onEnd: () => void }) {
  const [at, setAt] = useState(0);
  const [marked, setMarked] = useState<Record<string, Marked>>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const shownAt = useRef(Date.now());
  const endsAt = useRef(session.timeLimitSec ? Date.now() + session.timeLimitSec * 1000 : null);
  const [left, setLeft] = useState(session.timeLimitSec);

  useEffect(() => {
    if (!endsAt.current || done) return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((endsAt.current! - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) setDone(true);
    }, 500);
    return () => clearInterval(t);
  }, [done]);

  const q = session.questions[at]!;
  const m = marked[q.id];
  const right = Object.values(marked).filter((x) => x.correct).length;

  const choose = async (i: number) => {
    if (m || sending) return;
    setSending(true);
    setError('');
    try {
      const r = await practiceApi.answer(q.id, i, Date.now() - shownAt.current);
      setMarked((x) => ({ ...x, [q.id]: { chosen: i, ...r } }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  const next = () => {
    if (at + 1 >= session.questions.length) setDone(true);
    else {
      setAt(at + 1);
      shownAt.current = Date.now();
    }
  };

  if (done) {
    const answered = Object.keys(marked).length;
    return (
      <section className="pp-panel pp-q">
        <h2>
          {right} of {answered} right
        </h2>
        <p className="pp-note">
          {answered < session.questions.length &&
            `${session.questions.length - answered} not answered${left === 0 ? ' - the time ran out' : ''}. `}
          Wrong answers go into your review, so they come back until you get them.
        </p>
        <button type="button" className="sa-btn" onClick={onEnd}>
          Back to practice
        </button>
      </section>
    );
  }

  const mins = left === null ? '' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return (
    <section className="pp-panel pp-q" aria-live="polite">
      <div className="pp-q-head">
        <span>
          Question {at + 1} of {session.questions.length} · {SECTION_LABEL[q.section]}, {q.topic}
          {session.level && (
            <>
              {' '}
              · <LevelDots level={session.level} /> Level {session.level}
            </>
          )}
        </span>
        {left !== null && (
          <span className={`pp-timer${left < 60 ? ' is-low' : ''}`} aria-label={`${mins} left`}>
            {mins}
          </span>
        )}
      </div>
      <p className="pp-q-stem">{q.stem}</p>
      <ul className="pp-options">
        {q.options.map((o, i) => {
          let cls = '';
          if (m && i === m.answerIndex) cls = 'is-right';
          else if (m && i === m.chosen) cls = 'is-wrong';
          return (
            <li key={o}>
              <button type="button" className={cls} disabled={Boolean(m) || sending} onClick={() => choose(i)}>
                {String.fromCharCode(65 + i)}. {o}
                {m && i === m.answerIndex && ' ✓'}
                {m && i === m.chosen && !m.correct && ' ✗'}
              </button>
            </li>
          );
        })}
      </ul>
      {error && <p className="sa-alert">{error}</p>}
      {m && (
        <p className="pp-explain">
          <b>{m.correct ? 'Right.' : 'Not quite.'}</b> {m.explanation}
        </p>
      )}
      {m && m.level !== m.levelBefore && (
        <p className={`pp-levelup ${m.level > m.levelBefore ? 'is-up' : ''}`}>
          {m.level > m.levelBefore
            ? `Up to level ${m.level} in ${q.topic}. Your next set here will be harder.`
            : `Back to level ${m.level} in ${q.topic} for now. Your next set here will rebuild the basics.`}
        </p>
      )}
      <div className="pp-row">
        {m && (
          <button type="button" className="sa-btn" onClick={next}>
            {at + 1 >= session.questions.length ? 'Finish' : 'Next question'}
          </button>
        )}
        <button type="button" className="pp-link" onClick={() => setDone(true)}>
          End now
        </button>
      </div>
    </section>
  );
}
