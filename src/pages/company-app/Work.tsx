import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import FileLink from '../../components/media/FileLink';
import { ApiError } from '../../api/client';
import { companyAppApi, type HandedIn, type SentTest, type SharedWork } from '../../api/companyApp';
import type { ReviewItem } from '../../api/studentApp';
import Frame from './Frame';
import { useAccess } from './access';
import { StudentLink } from './people';

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** What a student handed in, task by task, and how they explain it. */
export function WorkRead({ item: r }: { item: ReviewItem }) {
  return (
    <>
      <ol className="ca-review-tasks">
        {r.tasks.map((t) => (
          <li key={t.id}>
            <h3>
              {t.position}. {t.title}
            </h3>
            {t.handIn && <p className="ca-review-ask">Asked for: {t.handIn}</p>}
            {t.checks.length > 0 && (
              <p className="ca-review-ask">
                Quick checks:{' '}
                {t.checks.map((c) => `${c.title} ${c.score === null ? 'not answered' : c.total ? `${c.score}/${c.total}` : 'written'}`).join(' · ')}
              </p>
            )}
            {t.checks.flatMap((c) => c.written).filter((w) => w.answer).map((w, i) => (
              <div key={i} className="ca-written">
                <b>{w.prompt}</b>
                <p>{w.answer}</p>
              </div>
            ))}
            {t.answer && <p className="ca-review-answer">{t.answer}</p>}
            {t.link && (
              <a href={t.link} target="_blank" rel="noreferrer" className="sa-link is-small">
                {t.link} ↗
              </a>
            )}
            {t.fileUrl && (
              <FileLink url={t.fileUrl} name={t.fileName} className="sa-link is-small" />
            )}
          </li>
        ))}
      </ol>

      <div className="ca-review-explain">
        <h3>How they went about it</h3>
        <p>{r.explainHow}</p>
        <h3>What they would do differently</h3>
        <p>{r.explainChange}</p>
      </div>
    </>
  );
}

/** Approve it, or send it back with a note. Anything else to do about the student sits to the left. */
export function ReviewDecision({
  runId,
  onDone,
  children,
}: {
  runId: string;
  onDone: (next: HandedIn[], decision: 'approve' | 'changes') => void;
  children?: ReactNode;
}) {
  const { edits } = useAccess();
  const [note, setNote] = useState('');
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: 'approve' | 'changes') {
    setBusy(true);
    setError(null);
    try {
      onDone(await companyAppApi.decide(runId, decision, note.trim() || undefined), decision);
    } catch (e) {
      setError(message(e, 'Could not save the decision.'));
      setBusy(false);
    }
  }

  return (
    <>
      {error && <p className="sa-alert">{error}</p>}
      {asking ? (
        <div className="ca-review-ask-box">
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What needs changing, and in which task. The student sees this exactly."
            autoFocus
          />
          <div className="ca-review-actions">
            <button type="button" className="sa-btn is-ghost" onClick={() => setAsking(false)} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="sa-btn" onClick={() => decide('changes')} disabled={busy || !note.trim()}>
              Send back to the student
            </button>
          </div>
        </div>
      ) : (
        <div className="ca-review-actions">
          {children && <div className="cst-actions">{children}</div>}
          {edits('work') && (
            <>
              <button type="button" className="sa-btn is-ghost" onClick={() => setAsking(true)} disabled={busy}>
                Ask for changes
              </button>
              <button type="button" className="sa-btn" onClick={() => decide('approve')} disabled={busy}>
                {busy ? 'Saving…' : 'Approve and issue certificate'}
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}

/** One student and everything they have shown: finished simulations they shared, and tests they sent. */
interface Person {
  student: SentTest['student'];
  finished: SharedWork[];
  tests: SentTest[];
}

/**
 * Students who chose to show the company their work, one row for each: what
 * they shared and how their tests went. The work itself is on their own page.
 */
export function CompanyShared() {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    Promise.all([companyAppApi.shared(), companyAppApi.tests()])
      .then(([shared, tests]) => {
        const by = new Map<string, Person>();
        const of = (s: Person['student']) => {
          if (!by.has(s.id)) by.set(s.id, { student: s, finished: [], tests: [] });
          return by.get(s.id)!;
        };
        // Finished, approved work first; then whoever has sent a test.
        shared.forEach((w) => of(w.student).finished.push(w));
        tests.forEach((t) => of(t.student).tests.push(t));
        setPeople([...by.values()]);
      })
      .catch((e) => setError(message(e, 'Could not load the shared work.')));
  }, []);

  const needle = q.trim().toLowerCase();
  const shown = people?.filter(
    ({ student: s }) => !needle || [s.name, s.college, s.course, s.city].some((v) => v?.toLowerCase().includes(needle)),
  );

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">Shared with you</p>
          <h1>
            Students who <span className="sa-mark">chose you</span>
          </h1>
          <p className="sa-lede">
            They finished a simulation and shared it, or sent you a test. They can take shared work back at any time, so reach
            out while it is here.
          </p>
        </div>
      </section>
      <div className="sa-wrap sa-body">
        {error && <p className="sa-alert">{error}</p>}
        {!people && !error && <p className="sa-loading">Loading…</p>}
        {people?.length === 0 && (
          <p className="sa-empty">
            No one has shared work with you yet. Students choose to, company by company, once a simulation is approved.
          </p>
        )}
        {people && people.length > 5 && (
          <div className="ja-bar">
            <input
              className="jb-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search a name, college or city"
              aria-label="Search students"
            />
          </div>
        )}
        {people && people.length > 0 && shown?.length === 0 && <p className="sa-empty">No one matches that.</p>}
        {shown && shown.length > 0 && (
          <ul className="cst-rows">
            {shown.map(({ student: s, finished, tests }) => {
              const right = tests.reduce((n, t) => n + t.score, 0);
              const total = tests.reduce((n, t) => n + t.total, 0);
              const from = [...new Set(tests.map((t) => t.simulation))];
              return (
                <li key={s.id}>
                  <div>
                    <h2>
                      <StudentLink id={s.id} name={s.name} />
                    </h2>
                    <p>{[s.college, s.course].filter(Boolean).join(' · ') || 'Student'}</p>
                    <p>{s.email}</p>
                  </div>
                  <div className="cst-shared">
                    {finished.map((w) => (
                      <p key={w.runId}>
                        <span className="sa-status is-verified">Finished</span> {w.simulation.title}
                      </p>
                    ))}
                    {tests.length > 0 && (
                      <p>
                        <span className="sa-status is-review">
                          {tests.length} test{tests.length === 1 ? '' : 's'}
                        </span>{' '}
                        {total > 0 ? `${right} of ${total} right` : 'Written answers'} · {from.join(', ')}
                      </p>
                    )}
                  </div>
                  <Link to={`/company/students/${s.id}`} className="sa-btn is-small is-ghost">
                    See their work
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Frame>
  );
}

/** A test they sent: the score, which try it was, and every answer beside the right one. */
export function TestAnswers({ test: t }: { test: SentTest }) {
  return (
    <div className="cst-test">
      <div className="cst-card-head">
        <div>
          <h3>Test: {t.test}</h3>
          <p>
            {t.task} · try {t.attempt} of {t.tries} · sent {when(t.sentAt)}
          </p>
        </div>
        <span className={`ca-test-score ${t.total > 0 && t.score === t.total ? 'is-full' : ''}`}>
          {t.total > 0 ? `${t.score} of ${t.total} right` : 'Written answers'}
        </span>
      </div>
      <ol className="ca-test-answers">
        {t.questions.map((q, i) => (
          <li
            key={i}
            className={q.correct === null ? 'is-written' : q.correct ? 'is-right' : 'is-wrong'}
          >
            <p className="ca-test-q">
              <b>{i + 1}.</b> {q.prompt}
              <span>{q.correct === null ? 'For you to judge' : q.correct ? 'Right' : 'Not right'}</span>
            </p>
            {q.kind === 'text' ? (
              <p className="ca-test-written">{q.answer[0] || 'No answer.'}</p>
            ) : (
              <div className="ca-test-cols">
                <div>
                  <h4>Their answer</h4>
                  <AnswerList kind={q.kind} items={q.answer} />
                </div>
                {!q.correct && (
                  <div>
                    <h4>Right answer</h4>
                    <AnswerList kind={q.kind} items={q.right} />
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** An order is numbered; anything else is a plain list. */
export function AnswerList({ kind, items }: { kind: SentTest['questions'][number]['kind']; items: string[] }) {
  if (!items.length) return <p className="ca-test-none">Nothing given.</p>;
  return kind === 'order' ? (
    <ol>
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ol>
  ) : (
    <ul>
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );
}
