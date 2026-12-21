import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { mockApi, type BaselineSitting, type Finished, type GivenAnswers, type MockCard, type MockDetail } from '../../api/baseline';
import Shell from './Shell';
import { Result, Sitting, savedKey, traceKey } from './StartTest';
import TestAnalysis from './TestAnalysis';
import { duration, type Trace } from '../../lib/testTrace';
import './start-test.css';
import './mock-tests.css';
import { useCollegeWord } from '../../lib/collegeWord';

/**
 * Mock tests: practice, in any field.
 *
 * A list of every published mock, the ones in the student's own streams
 * first, filterable by stream. Each can be taken as often as they like;
 * every go is kept, so they can watch the number move. Nothing is reviewed
 * and no certificate is issued - this is practice, and the score and the
 * answers are the whole of it.
 */

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const FOR_YOU = '__for_you__';
const ALL = '__all__';

/* --- every mock -------------------------------------------------------------- */

export function MockTestList() {
  const [data, setData] = useState<{ myStreams: string[]; streams: string[]; tests: MockCard[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    mockApi
      .list()
      .then((d) => {
        setData(d);
        // Start on "For you" when there is something in it.
        setFilter((f) => f ?? (d.tests.some((t) => t.forYou) ? FOR_YOU : ALL));
      })
      .catch((e) => setError(message(e, 'Could not load the mock tests.')));
  }, []);

  const shown = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLowerCase();
    return data.tests
      .filter((t) => (filter === FOR_YOU ? t.forYou : filter === ALL || filter === null ? true : t.stream === filter))
      .filter((t) => !needle || `${t.title} ${t.stream} ${t.sections.map((s) => s.section).join(' ')}`.toLowerCase().includes(needle))
      .sort(
        (a, b) =>
          Number(Boolean(b.scheduled && !b.scheduled.done)) - Number(Boolean(a.scheduled && !a.scheduled.done)) ||
          Number(b.mine.inProgress) - Number(a.mine.inProgress) ||
          Number(b.forYou) - Number(a.forYou),
      );
  }, [data, filter, q]);

  const chips = data
    ? [
        { key: FOR_YOU, label: 'For you', count: data.tests.filter((t) => t.forYou).length },
        { key: ALL, label: 'All', count: data.tests.length },
        ...data.streams.map((s) => ({ key: s, label: s, count: data.tests.filter((t) => t.stream === s).length })),
      ]
    : [];

  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">Practice</p>
          <h1>
            Mock <span className="sa-mark">tests</span>
          </h1>
          <p className="sa-lede">
            Timed practice tests in your field and beyond. Take one as often as you like. Every answer is explained
            afterwards.
          </p>
          {data && data.tests.some((t) => t.mine.taken > 0) && (
            <p>
              <Link to="/student/mock-tests/progress" className="sa-btn is-ghost is-small">
                See your performance →
              </Link>
            </p>
          )}
        </div>
      </section>

      <div className="sa-wrap mt">
        {error && <p className="sa-alert">{error}</p>}
        {!data && !error && <p className="sa-loading">Loading mock tests…</p>}

        {data && data.tests.length === 0 && (
          <p className="sa-empty">No mock tests yet. New ones will appear here as they are added.</p>
        )}

        {data && data.tests.length > 0 && (
          <>
            <div className="mt-bar">
              <div className="mt-chips" role="group" aria-label="Filter by stream">
                {chips
                  .filter((c) => c.key === ALL || c.count > 0)
                  .map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      className={`mt-chip ${filter === c.key ? 'is-on' : ''}`}
                      aria-pressed={filter === c.key}
                      onClick={() => setFilter(c.key)}
                    >
                      {c.label} <small>{c.count}</small>
                    </button>
                  ))}
              </div>
              <label className="mt-search">
                <span className="sr-only">Search mock tests</span>
                <input type="search" placeholder="Search tests or topics" value={q} onChange={(e) => setQ(e.target.value)} />
              </label>
            </div>

            {shown.length === 0 ? (
              <p className="sa-empty">No mock tests match. Try another stream or search.</p>
            ) : (
              <ul className="mt-grid">
                {shown.map((t) => (
                  <li key={t.id}>
                    <Card t={t} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </Shell>
  );
}

function Card({ t }: { t: MockCard }) {
  return (
    <article className="mt-card">
      <div className="mt-card-top">
        <span className="mt-stream">{t.stream}</span>
        {t.level && <span className="mt-level">{t.level}</span>}
        {t.fromInstitution && <span className="mt-level">{t.fromCollege ? 'From your placement cell' : 'From your institution'}</span>}
        {t.mine.inProgress && <span className="mt-live">In progress</span>}
      </div>
      {t.scheduled && <ScheduledNote s={t.scheduled} />}
      <h2>
        <Link to={`/student/mock-tests/${t.id}`}>{t.title}</Link>
      </h2>
      <p className="mt-meta">
        {t.questionCount} questions · {t.minutes} min
      </p>
      <p className="mt-sections">{t.sections.map((s) => s.section).join(' · ')}</p>
      <div className="mt-card-foot">
        {t.mine.taken > 0 ? (
          <p className="mt-score">
            Best <b>{t.mine.best ?? 0}%</b> · Last {t.mine.last ?? 0}% · {t.mine.taken} {t.mine.taken === 1 ? 'go' : 'goes'}
          </p>
        ) : (
          <p className="mt-score is-new">Not taken yet</p>
        )}
        <Link to={`/student/mock-tests/${t.id}`} className="sa-btn is-small">
          {t.mine.inProgress ? 'Carry on' : t.mine.taken > 0 ? 'Take again' : 'Start'}
        </Link>
      </div>
    </article>
  );
}

/** A test set for the student's batch: by when, and whether it is done. */
function ScheduledNote({ s }: { s: NonNullable<MockCard['scheduled']> }) {
  const by = new Date(s.closesAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const closed = new Date(s.closesAt).getTime() < Date.now();
  const notYet = new Date(s.opensAt).getTime() > Date.now();
  return (
    <p className={`mt-scheduled ${s.done ? 'is-done' : closed ? 'is-missed' : ''}`}>
      {s.done
        ? `✓ Set by your institution - done in time`
        : closed
          ? `Set by your institution - closed on ${by}`
          : notYet
            ? `Set by your institution - opens ${new Date(s.opensAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, take it by ${by}`
            : `Set by your institution - take it by ${by}`}
      {s.note && <span> · {s.note}</span>}
    </p>
  );
}

/* --- one mock ---------------------------------------------------------------- */

export function MockTestPage() {
  const { word } = useCollegeWord();
  const { id = '', number } = useParams();
  const navigate = useNavigate();
  const [test, setTest] = useState<MockDetail | null>(null);
  const [sitting, setSitting] = useState<BaselineSitting | null>(null);
  const [done, setDone] = useState<Finished | null>(null);
  const [past, setPast] = useState<(Finished & { title: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    mockApi
      .get(id)
      .then(setTest)
      .catch((e) => setError(message(e, 'Could not load this mock test.')));
  }, [id]);

  useEffect(load, [load]);

  // A past go, opened from the history.
  useEffect(() => {
    setPast(null);
    if (!number) return;
    mockApi
      .attempt(id, Number(number))
      .then(setPast)
      .catch((e) => setError(message(e, 'Could not load that attempt.')));
  }, [id, number]);

  async function start() {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setSitting(await mockApi.start(id));
      window.scrollTo(0, 0);
    } catch (e) {
      setError(message(e, 'Could not start the test.'));
    } finally {
      setBusy(false);
    }
  }

  const finish = useCallback(
    async (answers: GivenAnswers, testId: string, n: number, trace: Trace) => {
      setBusy(true);
      setError(null);
      try {
        const r = await mockApi.submit(id, answers, trace);
        sessionStorage.removeItem(savedKey(testId, n));
        sessionStorage.removeItem(traceKey(testId, n));
        setSitting(null);
        setDone(r);
        load();
        window.scrollTo(0, 0);
      } catch (e) {
        setError(message(e, 'Could not send your answers. Check your connection and try again.'));
      } finally {
        setBusy(false);
      }
    },
    [id, load],
  );

  const again = (
    <>
      <button type="button" className="sa-btn" onClick={start} disabled={busy}>
        Take it again
      </button>
      <Link to="/student/mock-tests" className="sa-btn is-ghost">
        All mock tests
      </Link>
    </>
  );

  let body: JSX.Element;
  if (sitting) body = <Sitting sitting={sitting} busy={busy} onFinish={finish} />;
  else if (done)
    body = (
      <Result
        result={done.result}
        review={done.review}
        analysis={done.analysis}
        previous={done.previous}
        eyebrow={`${test?.title ?? 'Mock test'} · go ${done.result.number}`}
        note={`Practice only: your answers and this analysis are yours. If you share your readiness, your ${word} sees only the overall scores.`}
        actions={again}
      />
    );
  else if (number && past)
    body = (
      <Result
        result={past.result}
        review={past.review}
        analysis={past.analysis}
        previous={past.previous}
        eyebrow={`${past.title} · go ${past.result.number}`}
        note="A past go, kept so you can see how far you have come."
        actions={
          <>
            <button type="button" className="sa-btn" onClick={() => navigate(`/student/mock-tests/${id}`)}>
              Back to the test
            </button>
          </>
        }
      />
    );
  else if (!test) body = <p className="sa-loading bt-pad">{error ? '' : 'Loading…'}</p>;
  else
    body = (
      <>
        <Overview test={test} busy={busy} onStart={start} />
        {test.attempts.length > 0 && <TestAnalysis id={test.id} title={test.title} taken={test.attempts.length} />}
      </>
    );

  return (
    <Shell>
      <div className="sa-wrap bt">
        {!sitting && (
          <Link to="/student/mock-tests" className="mt-back">
            ← Mock tests
          </Link>
        )}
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

function Overview({ test, busy, onStart }: { test: MockDetail; busy: boolean; onStart: () => void }) {
  const { word } = useCollegeWord();
  return (
    <div className="mt-overview">
      <section className="bt-intro">
        <p className="sa-eyebrow">
          {test.stream}
          {test.level ? ` · ${test.level}` : ''}
        </p>
        <h1>{test.title}</h1>
        {test.intro && <p className="bt-lede">{test.intro}</p>}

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
            <b>{test.mine.best === null ? '–' : `${test.mine.best}%`}</b>
            <span>your best</span>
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
          {test.proctored !== false && (
          <li>
            <b>Proctored:</b> it runs in full screen. Switching tab or app, leaving full screen and pasting are recorded,
            and you will see the record with your result. Nothing is recorded from your camera or microphone.
          </li>
        )}
          <li>Your answers are sent when time runs out. Every answer is explained afterwards.</li>
          <li>Practice only: take it as often as you like. Nobody marks your answers and no certificate is issued. Your {word} sees your readiness by name only if you choose to share it.</li>
        </ul>

        <div className="bt-actions">
          <button type="button" className="sa-btn" onClick={onStart} disabled={busy}>
            {test.mine.inProgress ? 'Carry on with your go' : test.mine.taken > 0 ? 'Take it again' : 'Start the test'}
          </button>
        </div>
      </section>

      {test.attempts.length > 0 && (
        <aside className="mt-history">
          <h2>Your goes</h2>
          <ol>
            {test.attempts.map((a) => (
              <li key={a.number}>
                <Link to={`/student/mock-tests/${test.id}/attempts/${a.number}`}>
                  <span>Go {a.number}</span>
                  <span className="mt-history-bar" aria-hidden="true">
                    <span style={{ width: `${a.percent ?? 0}%` }} />
                  </span>
                  <b>{a.percent ?? 0}%</b>
                  <small>
                    {a.finishedAt ? new Date(a.finishedAt).toLocaleDateString() : ''}
                    {a.totalMs !== null ? ` · ${duration(a.totalMs)}` : ''}
                  </small>
                </Link>
              </li>
            ))}
          </ol>
        </aside>
      )}
    </div>
  );
}
