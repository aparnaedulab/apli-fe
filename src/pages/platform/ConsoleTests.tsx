import { createContext, useCallback, useContext, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import {
  LEVELS,
  QUESTION_KIND_LABELS,
  authorsApi,
  baselineAdminApi,
  type AuthorInvite,
  type BaselineQuestion,
  type BaselineQuestionInput,
  type BaselineTestDetail,
  type BaselineTestRow,
  type ContentAuthor,
  type Level,
  type LibraryOptions,
  type QuestionKind,
  type TestKind,
  type TestReport,
  type TestsApi,
} from '../../api/baseline';
import { duration } from '../../lib/testTrace';
import ConsoleHeader from './ConsoleHeader';
import './Platform.css';
import './console-tests.css';

/**
 * Tests, in two kinds and two libraries.
 *
 * The starting test is offered when a student signs in, and can be skipped;
 * one is live at a time. Mock tests are practice: any number can be live,
 * students take them as often as they like, and nothing is reviewed or
 * certified. Each test belongs to a stream, so every field can have its own.
 *
 * The platform's library is seen by every student; a college's own library,
 * written by its placement cell, only by its students. Content authors write
 * into the platform's library and send their tests for publishing.
 *
 * Once a student has begun a test its questions are fixed, so every result
 * was marked against what that student saw; to change the questions after
 * that, make a new test.
 */
export default function ConsoleTests() {
  const { user, can } = useAuth();
  const { id } = useParams();
  const author = user?.isContentAuthor === true;
  return (
    <div className="console">
      <ConsoleHeader />
      <main className="console-main">
        <section className="console-hero">
          <div>
            <p className="eyebrow">{author ? 'Content author' : 'Tests'}</p>
            <h1>{author ? 'Write mock tests for every student.' : 'Starting test and mock tests.'}</h1>
            <p className="console-lede">
              {author
                ? 'Make a mock test in your stream, add its questions, then send it for publishing. The platform team checks it and publishes it to students. Mock tests are practice: no review and no certificate.'
                : 'The starting test is offered when a student signs in and can be skipped. Mock tests are practice, in any stream: students take them as often as they like, with no review and no certificate.'}
            </p>
          </div>
        </section>
        <TestLibrary api={baselineAdminApi} base="/platform/tests" />
        {!id && user?.isPlatform && can('account:suspend') && <AuthorsPanel />}
      </main>
    </div>
  );
}

/** Which library a screen is working in, and what the person in front of it may do. */
interface Library {
  api: TestsApi;
  /** Where its screens live: /platform/tests or /campus/mock-tests. */
  base: string;
  canPublish: boolean;
  /** An institution's own library, rather than the platform's. */
  institution: boolean;
  streams: string[];
}

const LibraryContext = createContext<Library | null>(null);
const useLibrary = () => useContext(LibraryContext)!;

/**
 * A library of tests: the list, or one test. The same screens serve the
 * platform console and a college's portal; the server narrows every call
 * to the caller's own library.
 */
export function TestLibrary({ api, base }: { api: TestsApi; base: string }) {
  const { id } = useParams();
  const [options, setOptions] = useState<LibraryOptions | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .options()
      .then(setOptions)
      .catch((e) => setError(message(e, 'Could not load the tests.')));
  }, [api]);

  if (error) return <p className="notice notice-stop">{error}</p>;
  if (!options) return <p className="muted">Loading…</p>;

  const library: Library = {
    api,
    base,
    canPublish: options.canPublish,
    institution: options.library === 'INSTITUTION',
    streams: options.streams,
  };
  return (
    <LibraryContext.Provider value={library}>{id ? <Editor key={id} id={id} /> : <List />}</LibraryContext.Provider>
  );
}

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

const KIND_LABEL: Record<TestKind, string> = { STARTING: 'Starting test', MOCK: 'Mock test' };

/** Live, waiting for somebody to publish it, or neither. */
export function StatusPill({ t }: { t: Pick<BaselineTestRow, 'isActive' | 'submittedAt'> }) {
  if (t.isActive) return <span className="ct-pill is-live">Live</span>;
  if (t.submittedAt) return <span className="ct-pill is-wait">Waiting to publish</span>;
  return <span className="ct-pill">Draft</span>;
}

/** Sections the author has already used, offered as they type a new one. */
const COMMON_SECTIONS = ['Quantitative', 'Logical reasoning', 'Verbal ability', 'Technical'];

/* --- every test ------------------------------------------------------------ */

function List() {
  const lib = useLibrary();
  const navigate = useNavigate();
  const [tests, setTests] = useState<BaselineTestRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { streams } = lib;
  // The starting test is the platform's alone, set by somebody who can publish.
  const canMakeStarting = lib.canPublish && !lib.institution;
  const [kind, setKind] = useState<TestKind>('MOCK');
  const [title, setTitle] = useState('');
  const [stream, setStream] = useState('General');
  const [level, setLevel] = useState<Level | ''>('');
  const [minutes, setMinutes] = useState(20);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    lib.api
      .list()
      .then(setTests)
      .catch((e) => setError(message(e, 'Could not load the tests.')));
  }, [lib.api]);

  const waiting = tests?.filter((t) => t.submittedAt && !t.isActive).length ?? 0;

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const t = await lib.api.create({ kind, title, intro: null, stream, level: level || null, minutes });
      navigate(`${lib.base}/${t.id}`);
    } catch (err) {
      setError(message(err, 'Could not make the test.'));
      setBusy(false);
    }
  }

  return (
    <div className="ct">
      {error && <p className="notice notice-stop">{error}</p>}

      <section className="ct-panel">
        <h2>{lib.institution ? 'Make a mock test for this institution’s students' : 'Make a new test'}</h2>
        <form className="ct-row" onSubmit={create}>
          {canMakeStarting && (
            <label className="ct-field">
              <span>Type</span>
              <select className="ct-input" value={kind} onChange={(e) => setKind(e.target.value as TestKind)}>
                <option value="MOCK">Mock test (practice)</option>
                <option value="STARTING">Starting test (at sign-in)</option>
              </select>
            </label>
          )}
          <label className="ct-field ct-grow">
            <span>Title</span>
            <input
              className="ct-input"
              value={title}
              placeholder={kind === 'MOCK' ? 'e.g. Digital marketing basics' : 'e.g. Starting aptitude test'}
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={3}
              maxLength={120}
            />
          </label>
          <StreamFields streams={streams} stream={stream} setStream={setStream} level={level} setLevel={setLevel} />
          <label className="ct-field">
            <span>Minutes</span>
            <input
              className="ct-input ct-num"
              type="number"
              min={1}
              max={180}
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
              required
            />
          </label>
          <button className="btn btn-primary" disabled={busy}>
            Make test
          </button>
        </form>
      </section>

      {!tests && !error && <p className="muted">Loading…</p>}
      {tests && waiting > 0 && lib.canPublish && (
        <p className="notice notice-warn">
          {waiting === 1 ? 'One test is' : `${waiting} tests are`} waiting for you to check and publish.
        </p>
      )}
      {tests &&
        (lib.institution ? (['MOCK'] as const) : (['MOCK', 'STARTING'] as const)).map((k) => {
          const mine = tests.filter((t) => t.kind === k);
          return (
            <section key={k} className="ct-group">
              <h2>
                {k === 'MOCK' ? 'Mock tests' : 'Starting test'} <small>{mine.length}</small>
              </h2>
              {mine.length === 0 ? (
                <p className="ct-empty">
                  {k === 'STARTING'
                    ? 'No starting test yet. Make one above, add questions, then switch it on.'
                    : lib.canPublish
                      ? 'No mock tests yet. Make one above, add questions, then publish it.'
                      : 'No mock tests yet. Make one above, add questions, then send it for publishing.'}
                </p>
              ) : (
                <ul className="ct-list">
                  {mine.map((t) => (
                    <li key={t.id}>
                      <Link to={`${lib.base}/${t.id}`} className="ct-card">
                        <span className="ct-card-tags">
                          <StatusPill t={t} />
                          <span className="ct-tag">{t.stream}</span>
                          {t.level && <span className="ct-pill">{t.level}</span>}
                        </span>
                        <b>{t.title}</b>
                        <span className="ct-meta">
                          {t.questionCount} questions · {t.minutes} min{t.author ? ` · by ${t.author}` : ''}
                        </span>
                        <span className="ct-meta">
                          {t.kind === 'MOCK'
                            ? `${t.attempts.completed} goes by ${t.attempts.students} students · ${t.attempts.started} in progress`
                            : `${t.attempts.completed} taken · ${t.attempts.skipped} skipped · ${t.attempts.started} in progress`}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
    </div>
  );
}

/* --- one test -------------------------------------------------------------- */

function Editor({ id }: { id: string }) {
  const lib = useLibrary();
  const { api } = lib;
  const navigate = useNavigate();
  const [test, setTest] = useState<BaselineTestDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [perSection, setPerSection] = useState(5);

  // The details form, kept separately so typing is not undone by a reload.
  const { streams } = lib;
  const [title, setTitle] = useState('');
  const [intro, setIntro] = useState('');
  const [stream, setStream] = useState('General');
  const [level, setLevel] = useState<Level | ''>('');
  const [minutes, setMinutes] = useState(20);
  const [proctored, setProctored] = useState(true);

  const take = useCallback((t: BaselineTestDetail) => {
    setTest(t);
    setTitle(t.title);
    setIntro(t.intro ?? '');
    setStream(t.stream);
    setLevel(t.level ?? '');
    setMinutes(t.minutes);
    setProctored(t.proctored);
  }, []);

  useEffect(() => {
    api
      .get(id)
      .then(take)
      .catch((e) => setError(message(e, 'Could not load the test.')));
  }, [api, id, take]);

  async function run(action: () => Promise<BaselineTestDetail | void>, done?: string) {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const t = await action();
      if (t) take(t);
      if (done) setSaved(done);
      return true;
    } catch (e) {
      setError(message(e, 'That did not work.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!test) {
    return (
      <div className="ct">
        <Link to={lib.base} className="ct-back">
          ← All tests
        </Link>
        {error ? <p className="notice notice-stop">{error}</p> : <p className="muted">Loading…</p>}
      </div>
    );
  }

  const bySection = [...new Set(test.questions.map((q) => q.section))].map((s) => ({
    s,
    n: test.questions.filter((q) => q.section === s).length,
  }));
  const sectionSuggestions = [...new Set([...bySection.map((x) => x.s), ...(test.stream === 'General' ? COMMON_SECTIONS : [])])];
  const mock = test.kind === 'MOCK';
  // Questions change only while nobody has started the test, and only for
  // somebody allowed to change this test at all.
  const editable = test.canEdit && !test.locked;
  const when = (d: string) => new Date(d).toLocaleDateString();

  return (
    <div className="ct">
      <Link to={lib.base} className="ct-back">
        ← All tests
      </Link>
      {error && <p className="notice notice-stop">{error}</p>}
      {saved && <p className="notice ct-ok">{saved}</p>}

      {/* Live or not, and what students have done with it. */}
      <section className={`ct-live ${test.isActive ? 'is-live' : ''}`}>
        <div>
          <span className="ct-tag">{KIND_LABEL[test.kind]}</span>
          <StatusPill t={test} />
          <p>
            {test.isActive
              ? !mock
                ? 'Students are offered this test when they sign in.'
                : lib.institution
                  ? 'Published: this institution’s students find it under Mock tests, and can take it as often as they like.'
                  : 'Published: every student finds it under Mock tests, and can take it as often as they like.'
              : test.submittedAt
                ? lib.canPublish
                  ? `${test.author ?? 'An author'} sent this for publishing on ${when(test.submittedAt)}. Check the questions, then publish it.`
                  : 'Sent for publishing. It reaches students once it is published. Take it back if you want to change something first.'
                : lib.canPublish
                  ? mock
                    ? 'Not published. Students do not see it.'
                    : 'Students do not see this test. Switching it on replaces whichever starting test is live now.'
                  : 'A draft. When the questions are ready, send it for publishing.'}
            {test.isActive && !lib.canPublish && ' Only somebody who can publish can change it now.'}
          </p>
          {test.author && <p className="ct-meta">Written by {test.author}</p>}
        </div>
        {lib.canPublish ? (
          test.isActive ? (
            <button className="btn btn-secondary" disabled={busy} onClick={() => run(() => api.deactivate(id), 'Switched off.')}>
              {mock ? 'Unpublish' : 'Switch off'}
            </button>
          ) : (
            <button
              className="btn btn-primary"
              disabled={busy || test.questions.length === 0}
              title={test.questions.length === 0 ? 'Add a question first' : undefined}
              onClick={() =>
                run(
                  () => api.activate(id),
                  mock ? 'Published. Students can find it under Mock tests.' : 'Live. Students will be offered it when they sign in.',
                )
              }
            >
              {mock ? 'Publish to students' : 'Switch on for students'}
            </button>
          )
        ) : (
          !test.isActive &&
          test.canEdit &&
          (test.submittedAt ? (
            <button className="btn btn-secondary" disabled={busy} onClick={() => run(() => api.withdraw(id), 'Taken back. You can change it again.')}>
              Take back to edit
            </button>
          ) : (
            <button
              className="btn btn-primary"
              disabled={busy || test.questions.length === 0}
              title={test.questions.length === 0 ? 'Add a question first' : undefined}
              onClick={() => run(() => api.submit(id), 'Sent for publishing.')}
            >
              Send for publishing
            </button>
          ))
        )}
      </section>

      <ul className="ct-stats">
        <li>
          <b>{test.attempts.completed}</b>
          <span>{mock ? 'goes taken' : 'taken'}</span>
        </li>
        {mock ? (
          <li>
            <b>{test.attempts.students}</b>
            <span>students</span>
          </li>
        ) : (
          <li>
            <b>{test.attempts.skipped}</b>
            <span>skipped</span>
          </li>
        )}
        <li>
          <b>{test.attempts.started}</b>
          <span>in progress</span>
        </li>
        <li>
          <b>{test.averagePercent === null ? '–' : `${test.averagePercent}%`}</b>
          <span>average score</span>
        </li>
        {test.sectionAverages.map((s) => (
          <li key={s.section}>
            <b>{s.percent === null ? '–' : `${s.percent}%`}</b>
            <span>{s.section}</span>
          </li>
        ))}
      </ul>

      <section className="ct-panel">
        <h2>Details</h2>
        <form
          className="ct-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              () => api.update(id, { title, intro: intro.trim() || null, stream, level: level || null, minutes, proctored }),
              'Details saved.',
            );
          }}
        >
          <fieldset className="ct-fieldset" disabled={!test.canEdit}>
          <div className="ct-row">
            <label className="ct-field ct-grow">
              <span>Title</span>
              <input className="ct-input" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} maxLength={120} />
            </label>
            <StreamFields streams={streams} stream={stream} setStream={setStream} level={level} setLevel={setLevel} />
            <label className="ct-field">
              <span>Minutes</span>
              <input
                className="ct-input ct-num"
                type="number"
                min={1}
                max={180}
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
                required
              />
            </label>
          </div>
          <label className="ct-check">
            <input type="checkbox" checked={proctored} onChange={(e) => setProctored(e.target.checked)} />
            <span>
              <b>Proctored.</b> Students sit it in full screen; switching tab or app, leaving full screen and pasting are
              recorded, and answers arriving after the time limit are marked late. Students are told before they start.
            </span>
          </label>
          <label className="ct-field">
            <span>What students read before they start (optional)</span>
            <textarea className="ct-input" rows={3} maxLength={2000} value={intro} onChange={(e) => setIntro(e.target.value)} />
          </label>
          {test.canEdit && (
            <div>
              <button className="btn btn-primary" disabled={busy}>
                Save details
              </button>
            </div>
          )}
          </fieldset>
        </form>
      </section>

      <section className="ct-panel">
        <div className="ct-head">
          <div>
            <h2>Questions ({test.questions.length})</h2>
            {bySection.length > 0 && (
              <p className="ct-meta">{bySection.map((x) => `${x.s} ${x.n}`).join(' · ')}</p>
            )}
          </div>
          {editable && (
            <div className="ct-row">
              <label className="ct-field">
                <span>Per section</span>
                <input
                  className="ct-input ct-num"
                  type="number"
                  min={1}
                  max={25}
                  value={perSection}
                  onChange={(e) => setPerSection(Number(e.target.value))}
                />
              </label>
              <button
                className="btn btn-secondary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const r = await api.fromBank(id, perSection);
                    setSaved(`${r.added} questions added from the practice bank.`);
                    return r.test;
                  })
                }
              >
                Add from practice bank
              </button>
              <button className="btn btn-primary" disabled={busy || editing === 'new'} onClick={() => setEditing('new')}>
                Add a question
              </button>
            </div>
          )}
        </div>

        {test.locked && (
          <p className="notice notice-warn">
            Students have started this test, so its questions are fixed. To change them, make a new test and switch it on.
          </p>
        )}

        {editing === 'new' && (
          <QuestionForm
            busy={busy}
            suggestions={sectionSuggestions}
            onCancel={() => setEditing(null)}
            onSave={async (q) => {
              if (await run(() => api.addQuestion(id, q), 'Question added.')) setEditing(null);
            }}
          />
        )}

        {!test.canEdit && !test.locked && (
          <p className="ct-meta">
            {test.isActive ? 'This test is live, so it is read-only for you.' : 'Somebody else wrote this test, so it is read-only for you.'}
          </p>
        )}

        {test.questions.length === 0 && editing !== 'new' && (
          <p className="ct-empty">No questions yet. Add your own, or start from the practice bank and edit.</p>
        )}

        <ol className="ct-questions">
          {test.questions.map((q, i) =>
            editing === q.id ? (
              <li key={q.id}>
                <QuestionForm
                  initial={q}
                  busy={busy}
                  suggestions={sectionSuggestions}
                  onCancel={() => setEditing(null)}
                  onSave={async (next) => {
                    if (await run(() => api.updateQuestion(id, q.id, next), 'Question saved.')) setEditing(null);
                  }}
                />
              </li>
            ) : (
              <li key={q.id} className="ct-q">
                <div className="ct-q-head">
                  <span className="ct-q-no">{i + 1}</span>
                  <span className="ct-tag">{q.section}</span>
                  {editable && (
                    <span className="ct-q-actions">
                      <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setEditing(q.id)}>
                        Edit
                      </button>
                      <button
                        className="btn btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => run(() => api.deleteQuestion(id, q.id), 'Question removed.')}
                      >
                        Remove
                      </button>
                    </span>
                  )}
                </div>
                <p className="ct-q-stem">{q.stem}</p>
                <QuestionAnswer q={q} />
                {q.explanation && <p className="ct-meta">{q.explanation}</p>}
              </li>
            ),
          )}
        </ol>
      </section>

      {test.attempts.completed > 0 && <TestReportPanel id={id} completed={test.attempts.completed} />}

      {test.recent.length > 0 && (
        <section className="ct-panel">
          <h2>Results</h2>
          <div className="ct-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">College</th>
                  {mock && <th scope="col">Go</th>}
                  <th scope="col">Score</th>
                  <th scope="col">Taken</th>
                </tr>
              </thead>
              <tbody>
                {test.recent.map((r) => (
                  <tr key={r.id}>
                    <td>{r.name}</td>
                    <td>{r.college ?? 'Signed up on their own'}</td>
                    {mock && <td>{r.number}</td>}
                    <td>
                      {r.score}/{r.total} ({r.percent ?? 0}%)
                    </td>
                    <td>{r.finishedAt ? new Date(r.finishedAt).toLocaleDateString() : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {test.attempts.completed > test.recent.length && (
            <p className="ct-meta">Showing the latest {test.recent.length} of {test.attempts.completed}.</p>
          )}
        </section>
      )}

      {!lib.canPublish && test.attempts.completed > 0 && (
        <p className="ct-meta">Results are shown as totals above. Student names are seen only by whoever publishes the tests.</p>
      )}

      {test.canEdit && (
      <section className="ct-panel ct-danger">
        <h2>Delete this test</h2>
        {test.attempts.completed > 0 ? (
          <p className="ct-meta">Students have results on this test, so it cannot be deleted. Switch it off instead.</p>
        ) : confirmDelete ? (
          <div className="ct-row">
            <p>Delete “{test.title}” and its questions?</p>
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={async () => {
                if (await run(() => api.remove(id))) navigate(lib.base, { replace: true });
              }}
            >
              Yes, delete
            </button>
            <button className="btn btn-secondary" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="btn btn-secondary" onClick={() => setConfirmDelete(true)}>
            Delete test
          </button>
        )}
      </section>
      )}
    </div>
  );
}

/* --- how the test is going ---------------------------------------------- */

const pct = (n: number | null | undefined) => (n === null || n === undefined ? '–' : `${n}%`);

/**
 * Every go at this test, read together: who finished, gave up or ran out of
 * time, where the time goes, how each question does, and each college side
 * by side. Times come from goes whose screen noted them.
 */
function TestReportPanel({ id, completed }: { id: string; completed: number }) {
  const lib = useContext(LibraryContext)!;
  const [report, setReport] = useState<TestReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    lib.api
      .report(id)
      .then(setReport)
      .catch(() => setError('Could not load the analysis.'));
  }, [lib.api, id, completed]);

  if (error) return <p className="ct-meta">{error}</p>;
  if (!report) return null;
  const s = report.summary;
  const flagged = report.questions.filter((q) => q.flags.length > 0).length;

  return (
    <section className="ct-panel ct-report">
      <h2>How this test is going</h2>
      <ul className="ct-stats">
        <li>
          <b>{s.finished}</b>
          <span>
            goes finished · {s.students} student{s.students === 1 ? '' : 's'}
          </span>
        </li>
        <li>
          <b>{s.abandoned}</b>
          <span>given up · {s.inProgress} under way</span>
        </li>
        <li>
          <b>{pct(s.averagePercent)}</b>
          <span>average · middle {pct(s.medianPercent)}</span>
        </li>
        <li>
          <b>{duration(s.averageMs)}</b>
          <span>average time taken</span>
        </li>
        <li>
          <b>{pct(s.timedOutShare)}</b>
          <span>ran out of time</span>
        </li>
        <li>
          <b>{pct(s.leftPageShare)}</b>
          <span>left the page during a go</span>
        </li>
      </ul>
      {s.proctoring && (
        <p className="ct-meta">
          <b>Proctoring</b> ({s.proctoring.goes} proctored goes): {s.proctoring.forReview} marked for review ·{' '}
          {s.proctoring.leftTheTest} stepped out at least once · {s.proctoring.pasted} pasted · {s.proctoring.late} late ·{' '}
          {s.proctoring.notFullScreen} not in full screen. Counts only - no student is named.
        </p>
      )}
      {s.timed < s.finished && (
        <p className="ct-meta">
          Times and answering patterns come from {s.timed} of {s.finished} goes; earlier goes were taken before they were noted.
        </p>
      )}

      <h3>Question by question {flagged > 0 && <span className="ct-pill is-wait">{flagged} to look at</span>}</h3>
      <div className="ct-table">
        <table>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Question</th>
              <th scope="col">Right</th>
              <th scope="col">Blank</th>
              <th scope="col">Avg time</th>
              <th scope="col">Changed</th>
              <th scope="col">Most chosen wrong answer</th>
              <th scope="col" title="Share right among the stronger half of students, and the weaker half">
                Strong / weak
              </th>
            </tr>
          </thead>
          <tbody>
            {report.questions.map((q) => (
              <tr key={q.id} className={q.flags.length ? 'is-flagged' : ''}>
                <td>{q.n}</td>
                <td>
                  <span className="ct-tag">{q.section}</span> {q.stem.length > 80 ? `${q.stem.slice(0, 80)}…` : q.stem}
                  {q.kind !== 'one' && <small className="ct-meta"> · {QUESTION_KIND_LABELS[q.kind].label}</small>}
                  {q.flags.map((f) => (
                    <span key={f} className="ct-flag">
                      {f}
                    </span>
                  ))}
                </td>
                <td>{pct(q.rightShare)}</td>
                <td>{pct(q.blankShare)}</td>
                <td>{duration(q.averageMs)}</td>
                <td>{pct(q.changedShare)}</td>
                <td>{q.topWrong ? `${q.topWrong.option} (${pct(q.topWrong.share)})` : '–'}</td>
                <td>
                  {q.strongShare === null ? '–' : `${q.strongShare}% / ${q.weakShare}%`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {report.byCollege.length > 1 && (
        <>
          <h3>By college</h3>
          <div className="ct-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">College</th>
                  <th scope="col">Students</th>
                  <th scope="col">Goes</th>
                  <th scope="col">Average</th>
                </tr>
              </thead>
              <tbody>
                {report.byCollege.map((c) => (
                  <tr key={c.college}>
                    <td>{c.college}</td>
                    <td>{c.students}</td>
                    <td>{c.goes}</td>
                    <td>{pct(c.averagePercent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

/* --- a question's answer, as the author sees it -------------------------- */

const letter = (i: number) => String.fromCharCode(65 + i);

function QuestionAnswer({ q }: { q: BaselineQuestion }) {
  const kind = q.kind ?? 'one';
  const answer = q.answer ?? [];
  if (kind === 'sort') {
    const groups = q.groups ?? [];
    return (
      <>
        <p className="ct-meta">{QUESTION_KIND_LABELS.sort.label} · groups: {groups.join(', ')}</p>
        <ul className="ct-q-options">
          {q.options.map((o, k) => (
            <li key={k}>
              {o} <small>→ {groups[answer[k] ?? -1] ?? '?'}</small>
            </li>
          ))}
        </ul>
      </>
    );
  }
  if (kind === 'order') {
    return (
      <>
        <p className="ct-meta">{QUESTION_KIND_LABELS.order.label} · the right order, students see it shuffled</p>
        <ol className="ct-q-options is-numbered">
          {q.options.map((o, k) => (
            <li key={k}>
              {k + 1}. {o}
            </li>
          ))}
        </ol>
      </>
    );
  }
  const right = (k: number) => (kind === 'many' ? answer.includes(k) : k === q.answerIndex);
  return (
    <>
      {kind === 'many' && <p className="ct-meta">{QUESTION_KIND_LABELS.many.label}</p>}
      <ol className="ct-q-options">
        {q.options.map((o, k) => (
          <li key={k} className={right(k) ? 'is-right' : ''}>
            {letter(k)}. {o}
            {right(k) && <small> ✓ right answer</small>}
          </li>
        ))}
      </ol>
    </>
  );
}

/* --- writing a question ---------------------------------------------------- */

/** How many options or items each kind takes. */
const LIMITS: Record<QuestionKind, { min: number; max: number }> = {
  one: { min: 2, max: 6 },
  many: { min: 2, max: 6 },
  sort: { min: 2, max: 10 },
  order: { min: 3, max: 8 },
};

/**
 * Writing one question, in any of the kinds a simulation's quick check has.
 * Every kind is marked automatically, so mock tests stay instant practice.
 */
function QuestionForm({
  initial,
  busy,
  suggestions,
  onSave,
  onCancel,
}: {
  initial?: BaselineQuestion;
  busy: boolean;
  suggestions: string[];
  onSave: (q: BaselineQuestionInput) => void;
  onCancel: () => void;
}) {
  const [kind, setKind] = useState<QuestionKind>(initial?.kind ?? 'one');
  const [section, setSection] = useState(initial?.section ?? suggestions[0] ?? '');
  const [stem, setStem] = useState(initial?.stem ?? '');
  const [options, setOptions] = useState<string[]>(initial?.options ?? ['', '', '', '']);
  const [answerIndex, setAnswerIndex] = useState(initial?.answerIndex ?? 0);
  // Pick several: the right options. Sort: each item's group.
  const [ticked, setTicked] = useState<number[]>(initial?.kind === 'many' ? (initial.answer ?? []) : []);
  const [groups, setGroups] = useState<string[]>(initial?.groups ?? ['', '']);
  const [placed, setPlaced] = useState<number[]>(
    initial?.kind === 'sort' ? (initial.answer ?? []) : (initial?.options ?? ['', '', '', '']).map((_, i) => i % 2),
  );
  const [explanation, setExplanation] = useState(initial?.explanation ?? '');
  const [problem, setProblem] = useState<string | null>(null);

  const { min, max } = LIMITS[kind];

  function changeKind(k: QuestionKind) {
    setKind(k);
    setProblem(null);
    const { min: lo, max: hi } = LIMITS[k];
    const next = options.slice(0, hi);
    while (next.length < Math.max(lo, k === 'order' ? 4 : lo)) next.push('');
    setOptions(next);
    setTicked((t) => t.filter((i) => i < next.length));
    setPlaced(next.map((_, i) => placed[i] ?? i % 2));
    setAnswerIndex((a) => (a < next.length ? a : 0));
  }

  function setOption(i: number, v: string) {
    setOptions((o) => o.map((x, k) => (k === i ? v : x)));
  }

  function addOption() {
    setOptions((o) => [...o, '']);
    setPlaced((p) => [...p, 0]);
  }

  function removeOption(i: number) {
    setOptions((o) => o.filter((_, k) => k !== i));
    setAnswerIndex((a) => (a === i ? 0 : a > i ? a - 1 : a));
    setTicked((t) => t.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)));
    setPlaced((p) => p.filter((_, k) => k !== i));
  }

  function moveOption(i: number, by: -1 | 1) {
    setOptions((o) => {
      const next = [...o];
      const [it] = next.splice(i, 1);
      next.splice(i + by, 0, it!);
      return next;
    });
  }

  function removeGroup(g: number) {
    setGroups((x) => x.filter((_, k) => k !== g));
    setPlaced((p) => p.map((v) => (v === g ? 0 : v > g ? v - 1 : v)));
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (kind === 'many' && ticked.length === 0) {
      setProblem('Tick at least one right answer.');
      return;
    }
    setProblem(null);
    onSave({
      kind,
      section: section.trim(),
      stem: stem.trim(),
      options: options.map((o) => o.trim()),
      answerIndex: kind === 'one' ? answerIndex : 0,
      answer: kind === 'many' ? [...ticked].sort((a, b) => a - b) : kind === 'sort' ? placed.slice(0, options.length) : null,
      groups: kind === 'sort' ? groups.map((g) => g.trim()) : null,
      explanation: explanation.trim() || null,
    });
  }

  const optionsLegend = {
    one: 'Options - choose the right one',
    many: 'Options - tick every right one',
    sort: 'Items - and the group each belongs in',
    order: 'Items - in the right order (students see them shuffled)',
  }[kind];

  return (
    <form className="ct-qform" onSubmit={save}>
      <fieldset className="ct-kinds">
        <legend>Question type</legend>
        {(Object.keys(QUESTION_KIND_LABELS) as QuestionKind[]).map((k) => (
          <label key={k} className={`ct-kind ${kind === k ? 'is-on' : ''}`}>
            <input type="radio" name="kind" checked={kind === k} onChange={() => changeKind(k)} />
            <b>{QUESTION_KIND_LABELS[k].label}</b>
            <span>{QUESTION_KIND_LABELS[k].does}</span>
          </label>
        ))}
      </fieldset>

      <div className="ct-row">
        <label className="ct-field ct-grow">
          <span>Section (any name: Quantitative, SEO, Accounting…)</span>
          <input
            className="ct-input"
            list="ct-sections"
            value={section}
            required
            maxLength={80}
            onChange={(e) => setSection(e.target.value)}
          />
          <datalist id="ct-sections">
            {suggestions.map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
        </label>
      </div>
      <label className="ct-field">
        <span>Question</span>
        <textarea className="ct-input" rows={3} required minLength={3} maxLength={2000} value={stem} onChange={(e) => setStem(e.target.value)} />
      </label>

      {kind === 'sort' && (
        <fieldset className="ct-opts">
          <legend>Groups - the boxes students drag items into</legend>
          {groups.map((g, i) => (
            <div key={i} className="ct-opt">
              <span className="ct-opt-letter">{letter(i)}</span>
              <input
                className="ct-input ct-grow"
                value={g}
                required
                maxLength={80}
                aria-label={`Group ${letter(i)}`}
                placeholder={i === 0 ? 'e.g. Asset' : i === 1 ? 'e.g. Liability' : ''}
                onChange={(e) => setGroups((x) => x.map((y, k) => (k === i ? e.target.value : y)))}
              />
              {groups.length > 2 && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => removeGroup(i)}>
                  Remove
                </button>
              )}
            </div>
          ))}
          {groups.length < 6 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setGroups((x) => [...x, ''])}>
              Add a group
            </button>
          )}
        </fieldset>
      )}

      <fieldset className="ct-opts">
        <legend>{optionsLegend}</legend>
        {options.map((o, i) => (
          <div key={i} className="ct-opt">
            {kind === 'one' && (
              <input
                type="radio"
                name="right"
                aria-label={`Option ${letter(i)} is the right answer`}
                checked={answerIndex === i}
                onChange={() => setAnswerIndex(i)}
              />
            )}
            {kind === 'many' && (
              <input
                type="checkbox"
                aria-label={`Option ${letter(i)} is a right answer`}
                checked={ticked.includes(i)}
                onChange={() => setTicked((t) => (t.includes(i) ? t.filter((x) => x !== i) : [...t, i]))}
              />
            )}
            <span className="ct-opt-letter">{kind === 'order' || kind === 'sort' ? i + 1 : letter(i)}</span>
            <input
              className="ct-input ct-grow"
              value={o}
              required
              maxLength={300}
              aria-label={kind === 'sort' || kind === 'order' ? `Item ${i + 1}` : `Option ${letter(i)}`}
              onChange={(e) => setOption(i, e.target.value)}
            />
            {kind === 'sort' && (
              <select
                className="ct-input ct-opt-group"
                value={placed[i] ?? 0}
                aria-label={`Group for item ${i + 1}`}
                onChange={(e) => setPlaced((p) => p.map((v, k) => (k === i ? Number(e.target.value) : v)))}
              >
                {groups.map((g, gi) => (
                  <option key={gi} value={gi}>
                    {letter(gi)}
                    {g.trim() ? ` - ${g.trim()}` : ''}
                  </option>
                ))}
              </select>
            )}
            {kind === 'order' && (
              <>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => moveOption(i, -1)} disabled={i === 0} aria-label="Move up">
                  ↑
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => moveOption(i, 1)}
                  disabled={i === options.length - 1}
                  aria-label="Move down"
                >
                  ↓
                </button>
              </>
            )}
            {options.length > min && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => removeOption(i)}>
                Remove
              </button>
            )}
          </div>
        ))}
        {options.length < max && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={addOption}>
            {kind === 'sort' || kind === 'order' ? 'Add an item' : 'Add an option'}
          </button>
        )}
      </fieldset>

      <label className="ct-field">
        <span>Why that is the answer (optional, shown to the student afterwards)</span>
        <textarea className="ct-input" rows={2} maxLength={2000} value={explanation} onChange={(e) => setExplanation(e.target.value)} />
      </label>

      {problem && (
        <p className="ct-error" role="alert">
          {problem}
        </p>
      )}
      <div className="ct-row">
        <button className="btn btn-primary" disabled={busy}>
          {initial ? 'Save question' : 'Add question'}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/* --- stream and level ------------------------------------------------------ */

export function StreamFields({
  streams,
  stream,
  setStream,
  level,
  setLevel,
}: {
  streams: string[];
  stream: string;
  setStream: (s: string) => void;
  level: Level | '';
  setLevel: (l: Level | '') => void;
}) {
  // A stream no longer on the list stays selectable on a test that has it.
  const options = streams.includes(stream) ? streams : [stream, ...streams];
  return (
    <>
      <label className="ct-field">
        <span>Stream</span>
        <select className="ct-input" value={stream} onChange={(e) => setStream(e.target.value)}>
          {options.map((s) => (
            <option key={s} value={s}>
              {s === 'General' ? 'General (every student)' : s}
            </option>
          ))}
        </select>
      </label>
      <label className="ct-field">
        <span>Level</span>
        <select className="ct-input" value={level} onChange={(e) => setLevel(e.target.value as Level | '')}>
          <option value="">Any</option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

/* --- content authors ------------------------------------------------------- */

/**
 * The super admin's list of content authors, and the way to add one.
 *
 * An author gets a link and sets their own password, like every account.
 * Emailing the link is off unless ticked: sending is an outward act, and
 * the link can as well be handed over in person.
 */
function AuthorsPanel() {
  const [authors, setAuthors] = useState<ContentAuthor[] | null>(null);
  const [invites, setInvites] = useState<AuthorInvite[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [sendEmail, setSendEmail] = useState(false);
  const [made, setMade] = useState<{ email: string; link: string; emailed: string; reason?: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    authorsApi
      .list()
      .then((r) => {
        setAuthors(r.authors);
        setInvites(r.invites);
      })
      .catch((e) => setError(message(e, 'Could not load the content authors.')));
  }, []);

  useEffect(load, [load]);

  async function act(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      load();
    } catch (e) {
      setError(message(e, 'That did not work.'));
    } finally {
      setBusy(false);
    }
  }

  async function invite(e: FormEvent) {
    e.preventDefault();
    setCopied(false);
    await act(async () => {
      const r = await authorsApi.invite({ fullName, email, sendEmail });
      setMade({ email, link: r.link, emailed: r.emailed, reason: r.reason });
      setFullName('');
      setEmail('');
    });
  }

  return (
    <section className="ct-panel ct-authors">
      <h2>Content authors</h2>
      <p className="ct-meta">
        Subject experts who write mock tests for the library. They see only this Tests screen, change only their own
        drafts, and cannot publish: they send a test for publishing and you publish it. They see results as totals,
        never student names.
      </p>
      {error && <p className="notice notice-stop">{error}</p>}

      <form className="ct-row" onSubmit={invite}>
        <label className="ct-field ct-grow">
          <span>Name</span>
          <input className="ct-input" value={fullName} onChange={(e) => setFullName(e.target.value)} required minLength={2} maxLength={120} />
        </label>
        <label className="ct-field ct-grow">
          <span>Email</span>
          <input
            className="ct-input"
            type="email"
            value={email}
            placeholder="name@example.com"
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="ct-check">
          <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} />
          Email them the link
        </label>
        <button className="btn btn-primary" disabled={busy}>
          Invite author
        </button>
      </form>

      {made && (
        <div className="notice ct-ok">
          <p>
            Invitation made for {made.email}.{' '}
            {made.emailed === 'sent'
              ? 'The link has been emailed to them.'
              : made.emailed === 'failed'
                ? `The email could not be sent${made.reason ? ` (${made.reason})` : ''}. Hand them this link instead.`
                : 'Hand them this link: they open it and set their own password.'}
          </p>
          <div className="ct-row">
            <input className="ct-input ct-grow" readOnly value={made.link} onFocus={(e) => e.currentTarget.select()} />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void navigator.clipboard?.writeText(made.link).then(() => setCopied(true))}
            >
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
        </div>
      )}

      {authors && authors.length === 0 && invites.length === 0 && <p className="ct-empty">No content authors yet.</p>}

      {authors && authors.length > 0 && (
        <div className="ct-table">
          <table>
            <thead>
              <tr>
                <th scope="col">Author</th>
                <th scope="col">Tests written</th>
                <th scope="col">Last signed in</th>
                <th scope="col">Account</th>
              </tr>
            </thead>
            <tbody>
              {authors.map((a) => (
                <tr key={a.userId}>
                  <td>
                    {a.name}
                    <br />
                    <small className="muted">{a.email}</small>
                  </td>
                  <td>{a.tests}</td>
                  <td>{a.lastLoginAt ? new Date(a.lastLoginAt).toLocaleDateString() : 'Not yet'}</td>
                  <td>
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={busy}
                      onClick={() => act(() => authorsApi.setActive(a.userId, !a.isActive))}
                    >
                      {a.isActive ? 'Switch off' : 'Switch on'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {invites.length > 0 && (
        <>
          <h3 className="ct-sub">Invited, not joined yet</h3>
          <ul className="ct-invites">
            {invites.map((i) => (
              <li key={i.id}>
                <span>
                  {i.invitedName ?? i.email} <small className="muted">{i.email}</small>
                  {i.expired && <span className="ct-pill">Link expired</span>}
                </span>
                <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => act(() => authorsApi.revoke(i.id))}>
                  Cancel invitation
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
