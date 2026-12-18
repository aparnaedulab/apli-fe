import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import {
  companyAssessmentApi,
  type AnswerLine,
  type AssignmentRow,
  type CompanyAssessment,
  type TestDraft,
  type TestDetail,
} from '../../api/assessments';
import Frame from './Frame';
import { useAccess } from './access';
import { QuestionsEditor, questionGaps } from './PagesEditor';
import './people.css';

/**
 * Tests a company sets for its applicants. Most are written here and taken
 * on Apli.ai: the questions are the same kinds as a simulation's quick check,
 * the student takes it against a clock, and it is marked the moment they
 * finish. A test on the company's own platform is still a link.
 *
 * A test is sent from a job's applicants: tick students, then Send a test.
 */

const MAX_QUESTIONS = 40;
const msg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** What a test is, in one line. */
function about(t: { hosted: boolean; questionCount: number; durationMin: number | null; passPct: number | null }) {
  return [
    t.hosted ? `${t.questionCount} question${t.questionCount === 1 ? '' : 's'} on Apli.ai` : 'On your own platform',
    t.durationMin ? `${t.durationMin} min` : 'No time limit',
    t.hosted && t.passPct ? `pass at ${t.passPct}%` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function CompanyTests() {
  const { edits } = useAccess();
  const may = edits('jobs');
  const [tests, setTests] = useState<CompanyAssessment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    companyAssessmentApi
      .list()
      .then(setTests)
      .catch((e) => setError(msg(e, 'Your tests could not load.')));
  }, []);

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap sa-ov-head">
          <div>
            <h1>Tests</h1>
            <p className="sa-lede">Write a test once, then send it to the applicants you choose. Apli.ai times it and marks it.</p>
          </div>
          {may && (
            <Link to="/company/tests/new" className="sa-btn">
              New test <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      </section>
      <div className="sa-wrap sa-body">
        {error && <p className="sa-alert">{error}</p>}
        {!tests && !error && <p className="sa-loading">Loading…</p>}
        {tests && tests.length === 0 && (
          <p className="sa-empty">
            No tests yet. {may ? 'Write one, then send it from a job’s applicants: tick students, then Send a test.' : ''}
          </p>
        )}
        {tests && tests.length > 0 && (
          <ul className="ts-list">
            {tests.map((t) => (
              <li key={t.id}>
                <Link to={`/company/tests/${t.id}`}>
                  <span>
                    <b>{t.title}</b>
                    <small>{about(t)}</small>
                  </span>
                  <span className="ts-counts">
                    <span>
                      Sent to <b>{t.assigned}</b>
                    </span>
                    <span>
                      Not taken yet <b>{t.outstanding}</b>
                    </span>
                    <span className={t.toDecide ? 'is-due' : ''}>
                      Waiting for you <b>{t.toDecide}</b>
                    </span>
                  </span>
                </Link>
                {t.hosted && may && (
                  <ShareAsPractice
                    test={t}
                    onChange={(shared) => setTests((xs) => xs && xs.map((x) => (x.id === t.id ? { ...x, practiceShared: shared } : x)))}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Frame>
  );
}

/**
 * Share a past test with students as practice. It shows in the company's
 * preparation hub, questions and answers, to students who can apply to its
 * roles. The company does not learn who practised.
 */
function ShareAsPractice({ test, onChange }: { test: CompanyAssessment; onChange: (shared: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function toggle(shared: boolean) {
    setBusy(true);
    setError(null);
    try {
      await companyAssessmentApi.sharePractice(test.id, shared);
      onChange(shared);
    } catch (e) {
      setError(msg(e, 'That did not save.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ts-share">
      <label>
        <input type="checkbox" checked={test.practiceShared} disabled={busy} onChange={(e) => void toggle(e.target.checked)} />
        <span>
          <b>Share as practice for students</b>
          <small>
            {test.practiceShared
              ? 'Students preparing for your roles can practise it, with the answers. You do not see who did.'
              : 'Students would see the questions and the answers, so share a test you no longer send.'}
          </small>
        </span>
      </label>
      {error && <small className="sa-alert">{error}</small>}
    </div>
  );
}

const BLANK: TestDraft = {
  title: '',
  instructions: '',
  url: '',
  questions: [],
  passPct: 60,
  durationMin: 30,
  supervised: false,
  retakes: 0,
};

/** One test: write it (or change it), and see the results of everyone it was sent to. */
export function CompanyTest() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const nav = useNavigate();
  const { edits } = useAccess();
  const may = edits('jobs');
  const [draft, setDraft] = useState<TestDraft | null>(isNew ? BLANK : null);
  const [detail, setDetail] = useState<TestDetail | null>(null);
  const [hosted, setHosted] = useState(true);
  const [tab, setTab] = useState<'questions' | 'results'>('questions');
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  useEffect(() => {
    if (isNew) return;
    companyAssessmentApi
      .get(id!)
      .then((t) => {
        setDetail(t);
        setHosted(t.questions.length > 0 || !t.url);
        setDraft({
          title: t.title,
          instructions: t.instructions ?? '',
          url: t.url ?? '',
          questions: t.questions,
          passPct: t.passPct,
          durationMin: t.durationMin,
          supervised: t.supervised,
          retakes: t.retakes,
        });
        if (t.assigned > 0) setTab('results');
      })
      .catch((e) => setError(msg(e, 'This test could not load.')));
  }, [id, isNew]);

  if (!draft) {
    return (
      <Frame>
        <div className="sa-wrap sa-body">{error ? <p className="sa-alert">{error}</p> : <p className="sa-loading">Loading…</p>}</div>
      </Frame>
    );
  }

  const set = (patch: Partial<TestDraft>) => {
    setSaid(null);
    setDraft({ ...draft, ...patch });
  };
  const fixed = (detail?.started ?? 0) > 0;
  const gaps = [
    draft.title.trim().length < 2 && 'a title',
    hosted && draft.questions.length === 0 && 'a question',
    ...(hosted ? questionGaps(draft.questions) : []),
    !hosted && !/^https?:\/\/\S+$/.test(draft.url.trim()) && 'the link where it is taken',
  ].filter(Boolean) as string[];
  const unique = [...new Set(gaps)];
  const written = draft.questions.some((q) => q.kind === 'text');

  async function save() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    const body: TestDraft = {
      ...draft,
      questions: hosted ? draft.questions : [],
      url: hosted ? '' : draft.url.trim(),
      passPct: hosted ? draft.passPct : null,
    };
    try {
      if (isNew) {
        const r = await companyAssessmentApi.create(body);
        nav(`/company/tests/${r.assessment.id}`, { replace: true });
      } else {
        await companyAssessmentApi.update(id!, body);
        setSaid('Saved.');
      }
    } catch (e) {
      setError(msg(e, 'The test could not be saved.'));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await companyAssessmentApi.remove(id!);
      nav('/company/tests', { replace: true });
    } catch (e) {
      setError(msg(e, 'The test could not be deleted.'));
      setBusy(false);
    }
  }

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <Link to="/company/tests" className="sa-link is-small">
            ← All tests
          </Link>
          <h1>{isNew ? 'New test' : draft.title || 'Test'}</h1>
          {detail && <p className="sa-lede">{about({ hosted, questionCount: draft.questions.length, durationMin: draft.durationMin, passPct: draft.passPct })}</p>}
        </div>
      </section>
      <div className="sa-wrap sa-body ts">
        {!isNew && (
          <div className="jb-seg" role="tablist" aria-label="Test">
            <button type="button" role="tab" aria-selected={tab === 'questions'} className={tab === 'questions' ? 'is-on' : ''} onClick={() => setTab('questions')}>
              The test
            </button>
            <button type="button" role="tab" aria-selected={tab === 'results'} className={tab === 'results' ? 'is-on' : ''} onClick={() => setTab('results')}>
              Results <span>{detail?.assigned ?? 0}</span>
            </button>
          </div>
        )}

        {tab === 'results' && detail ? (
          <Results testId={detail.id} may={may} />
        ) : (
          <fieldset className="ts-form" disabled={!may || busy}>
            <label className="ce-field">
              <span className="ce-label">Title</span>
              <input value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Accounts basics" maxLength={160} />
            </label>
            <label className="ce-field">
              <span className="ce-label">
                What students read before they start <i>optional</i>
              </span>
              <textarea
                rows={3}
                value={draft.instructions}
                onChange={(e) => set({ instructions: e.target.value })}
                placeholder="What it covers, and anything they should have to hand, such as a calculator."
              />
            </label>

            <div className="ce-field">
              <span className="ce-label">Where it is taken</span>
              <div className="ts-where">
                <label className={hosted ? 'is-on' : ''}>
                  <input type="radio" checked={hosted} onChange={() => setHosted(true)} disabled={fixed} />
                  <span>
                    <b>On Apli.ai</b>
                    <small>Write the questions here. Timed, and marked the moment they finish.</small>
                  </span>
                </label>
                <label className={!hosted ? 'is-on' : ''}>
                  <input type="radio" checked={!hosted} onChange={() => setHosted(false)} disabled={fixed} />
                  <span>
                    <b>On your own platform</b>
                    <small>Students follow your link, then you record each result.</small>
                  </span>
                </label>
              </div>
            </div>

            {!hosted && (
              <label className="ce-field">
                <span className="ce-label">Link to the test</span>
                <input type="url" value={draft.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://" />
              </label>
            )}

            <div className="ts-row">
              <label className="ce-field">
                <span className="ce-label">
                  Time limit, minutes <i>optional</i>
                </span>
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={draft.durationMin ?? ''}
                  onChange={(e) => set({ durationMin: e.target.value ? Number(e.target.value) : null })}
                />
              </label>
              {hosted && (
                <label className="ce-field">
                  <span className="ce-label">
                    Pass mark, % <i>optional</i>
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={draft.passPct ?? ''}
                    disabled={fixed}
                    onChange={(e) => set({ passPct: e.target.value ? Number(e.target.value) : null })}
                  />
                </label>
              )}
              <label className="ce-field">
                <span className="ce-label">Tries allowed</span>
                <select value={draft.retakes} onChange={(e) => set({ retakes: Number(e.target.value) })}>
                  {[0, 1, 2, 3].map((n) => (
                    <option key={n} value={n}>
                      {n === 0 ? 'One' : `${n + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="af-opt">
              <input type="checkbox" checked={draft.supervised} onChange={(e) => set({ supervised: e.target.checked })} />
              Taken with someone watching, such as in a college lab
            </label>

            {hosted && (
              <p className="ts-note">
                {written
                  ? 'Written answers are for you to read, so you decide each result once a student finishes. The other questions are marked for you.'
                  : draft.passPct
                    ? `Every question is marked here, so a student hears whether they cleared ${draft.passPct}% as soon as they finish.`
                    : 'Every question is marked here. With no pass mark, you decide each result from the score.'}{' '}
                Students never see the right answers.
              </p>
            )}

            {hosted && (
              <div className="ce-field">
                <span className="ce-label">
                  Questions <small>{draft.questions.length} / {MAX_QUESTIONS}</small>
                </span>
                {fixed ? (
                  <>
                    <p className="ts-note">
                      {detail!.started} student{detail!.started === 1 ? ' has' : 's have'} started this test, so its questions and pass mark stay as they
                      are and every score stays comparable. Make a new test for new questions.
                    </p>
                    <ol className="ts-fixed">
                      {draft.questions.map((q, i) => (
                        <li key={q.id ?? i}>{q.prompt}</li>
                      ))}
                    </ol>
                  </>
                ) : (
                  <div className="pe">
                    <QuestionsEditor questions={draft.questions} max={MAX_QUESTIONS} picking={picking || draft.questions.length === 0} onPicking={setPicking} onChange={(questions) => set({ questions })} />
                  </div>
                )}
              </div>
            )}

            {error && <p className="sa-alert">{error}</p>}
            {may && (
              <div className="ts-actions">
                {unique.length > 0 && <p className="pe-gaps">Still needs: {unique.join(', ')}.</p>}
                <button type="button" className="sa-btn" onClick={save} disabled={busy || unique.length > 0}>
                  {busy ? 'Saving…' : isNew ? 'Save the test' : 'Save changes'}
                </button>
                {said && (
                  <span className="jl-said" role="status">
                    {said}
                  </span>
                )}
                {!isNew && detail?.assigned === 0 && (
                  <button type="button" className="sa-quiet is-danger" onClick={remove} disabled={busy}>
                    Delete this test
                  </button>
                )}
              </div>
            )}
            {!isNew && (
              <p className="ts-note">To send it, open a job’s applicants, tick the students, and press Send a test.</p>
            )}
          </fieldset>
        )}
      </div>
    </Frame>
  );
}

const STATUS: Record<string, { label: string; tone: string }> = {
  ASSIGNED: { label: 'Not taken yet', tone: '' },
  SUBMITTED: { label: 'Waiting for you', tone: 'is-review' },
  PASSED: { label: 'Cleared', tone: 'is-verified' },
  FAILED: { label: 'Not cleared', tone: 'is-changes' },
  MISSED: { label: 'Missed the date', tone: '' },
};

/** Everyone the test went to, what they scored, and - for one handed in - their answers and a decision. */
function Results({ testId, may }: { testId: string; may: boolean }) {
  const [rows, setRows] = useState<AssignmentRow[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    companyAssessmentApi
      .assignments(testId)
      .then(setRows)
      .catch((e) => setError(msg(e, 'The results could not load.')));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [testId]);

  if (error) return <p className="sa-alert">{error}</p>;
  if (!rows) return <p className="sa-loading">Loading…</p>;
  if (rows.length === 0)
    return <p className="sa-empty">Not sent to anyone yet. Open a job’s applicants, tick the students, and press Send a test.</p>;

  return (
    <div className="jtb-wrap">
      <table className="jtb ts-results">
        <thead>
          <tr>
            <th>Student</th>
            <th>Job</th>
            <th>Try</th>
            <th>Score</th>
            <th>Result</th>
            <th>Handed in</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const st = r.status === 'ASSIGNED' && r.startedAt ? { label: 'Taking it now', tone: 'is-working' } : (STATUS[r.status] ?? STATUS.ASSIGNED!);
            const scored = r.score !== null && r.maxScore !== null;
            return [
              <tr key={r.id} className={open === r.id ? 'is-picked' : ''}>
                <td>
                  {r.submittedAt && r.assessment.hosted ? (
                    <button type="button" className="jtb-name" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
                      {r.candidate.name}
                    </button>
                  ) : (
                    r.candidate.name
                  )}
                </td>
                <td>{r.application?.jobTitle ?? '—'}</td>
                <td>{r.attempt}</td>
                <td>{scored ? `${Number(r.score)} of ${Number(r.maxScore)}` : '—'}</td>
                <td>
                  <span className={`sa-status ${st.tone}`}>{st.label}</span>
                </td>
                <td>{r.submittedAt ? day(r.submittedAt) : r.dueAt ? `Due ${day(r.dueAt)}` : '—'}</td>
              </tr>,
              open === r.id && (
                <tr key={`${r.id}-open`} className="ts-open">
                  <td colSpan={6}>
                    <Answers row={r} may={may} onDecided={() => void load()} />
                  </td>
                </tr>
              ),
            ];
          })}
        </tbody>
      </table>
    </div>
  );
}

function Answers({ row, may, onDecided }: { row: AssignmentRow; may: boolean; onDecided: () => void }) {
  const [lines, setLines] = useState<AnswerLine[] | null>(null);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    companyAssessmentApi
      .answers(row.id)
      .then(setLines)
      .catch((e) => setError(msg(e, 'The answers could not load.')));
  }, [row.id]);

  async function decide(status: 'PASSED' | 'FAILED') {
    setBusy(true);
    setError(null);
    try {
      await companyAssessmentApi.record(row.id, {
        status,
        score: row.score === null ? undefined : Number(row.score),
        maxScore: row.maxScore === null ? undefined : Number(row.maxScore),
        feedback,
      });
      onDecided();
    } catch (e) {
      setError(msg(e, 'The result could not be saved.'));
      setBusy(false);
    }
  }

  if (error) return <p className="sa-alert">{error}</p>;
  if (!lines) return <p className="sa-loading">Loading…</p>;
  return (
    <div className="ts-answers">
      <ol>
        {lines.map((l, i) => (
          <li key={i} className={l.correct === null ? 'is-written' : l.correct ? 'is-right' : 'is-wrong'}>
            <p>
              <b>{l.prompt}</b>
              <span>{l.correct === null ? 'Written: for you to read' : l.correct ? 'Right' : 'Not right'}</span>
            </p>
            {l.kind === 'text' ? (
              <blockquote>{l.answer[0] || 'No answer written.'}</blockquote>
            ) : (
              <>
                <p className="ts-line">Answered: {l.answer.length ? l.answer.join(l.kind === 'order' ? ' → ' : ', ') : 'nothing'}</p>
                {!l.correct && <p className="ts-line">Right answer: {l.right.join(l.kind === 'order' ? ' → ' : ', ')}</p>}
              </>
            )}
          </li>
        ))}
      </ol>
      {may && row.status === 'SUBMITTED' && (
        <div className="ts-decide">
          <input value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="A note the student sees with the result (optional)" maxLength={2000} />
          <button type="button" className="sa-btn is-small" onClick={() => decide('PASSED')} disabled={busy}>
            Cleared
          </button>
          <button type="button" className="sa-btn is-small is-ghost" onClick={() => decide('FAILED')} disabled={busy}>
            Not cleared
          </button>
        </div>
      )}
    </div>
  );
}
