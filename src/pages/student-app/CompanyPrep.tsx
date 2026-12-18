import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { companyPrepApi, type CompanyHub, type PracticeMarked, type PracticeSet, type PrepCompany } from '../../api/companyPrep';
import type { Answers, StudentQuestion } from '../../api/taskPages';
import Shell, { CompanyTile } from './Shell';
import { Choice, Order, Sort } from './QuestionInputs';
import './prepare.css';

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** /student/companies - every company the student can prepare for. */
export function CompanyPrepList() {
  const [list, setList] = useState<PrepCompany[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    companyPrepApi
      .list()
      .then((r) => setList(r.companies))
      .catch((e) => setError(message(e, 'Could not load companies.')));
  }, []);

  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <Link to="/student/prepare" className="sa-link is-small">
            ← Prepare
          </Link>
          <p className="sa-eyebrow">Company preparation</p>
          <h1>
            Prepare for <span className="sa-mark">each company</span>
          </h1>
          <p className="sa-lede">
            Every company with roles open to you: how it hires, what each round tests, how ready you are, and practice
            from its own past tests where it has shared them.
          </p>
        </div>
      </section>
      <div className="sa-wrap mt">
        {error && <p className="sa-alert">{error}</p>}
        {!list && !error && <p className="sa-empty">Loading…</p>}
        {list && list.length === 0 && (
          <p className="sa-empty">
            No companies have roles open to you yet. <Link to="/student/jobs">See jobs</Link>
          </p>
        )}
        {list && list.length > 0 && (
          <ul className="cp-hubs">
            {list.map((c) => (
              <li key={c.id}>
                <Link to={`/student/companies/${c.id}`} className="cp-hub-card">
                  <span className="cp-hub-top">
                    <CompanyTile company={c} />
                    <span>
                      <b>{c.name}</b>
                      {c.headline && <small>{c.headline}</small>}
                    </span>
                    {c.applied && <span className="pp-badge">Applied</span>}
                  </span>
                  <span className="cp-hub-facts">
                    <span>
                      {c.roles} role{c.roles === 1 ? '' : 's'}
                    </span>
                    {c.practiceSets > 0 && (
                      <span>
                        {c.practiceSets} practice set{c.practiceSets === 1 ? '' : 's'}
                      </span>
                    )}
                    {c.simulations > 0 && (
                      <span>
                        {c.simulations} simulation{c.simulations === 1 ? '' : 's'}
                      </span>
                    )}
                    {c.readiness !== null && (
                      <span>
                        Your readiness <b>{c.readiness}</b>/100
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Shell>
  );
}

/** /student/companies/:id - one company's preparation hub. */
export function CompanyHubPage() {
  const { id } = useParams();
  const [hub, setHub] = useState<CompanyHub | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    companyPrepApi
      .hub(id!)
      .then(setHub)
      .catch((e) => setError(message(e, 'Could not load this company.')));
  }, [id]);

  const c = hub?.company;
  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <Link to="/student/companies" className="sa-link is-small">
            ← All companies
          </Link>
          <p className="sa-eyebrow">Prepare for</p>
          {c ? (
            <div className="cp-hub-head">
              <CompanyTile company={c} big />
              <div>
                <h1>{c.name}</h1>
                {c.headline && <p className="sa-lede">{c.headline}</p>}
              </div>
            </div>
          ) : (
            <h1>{error ? 'Not available' : 'Loading…'}</h1>
          )}
        </div>
      </section>

      <div className="sa-wrap mt">
        {error && <p className="sa-alert">{error}</p>}
        {hub && (
          <>
            {hub.process.length > 0 && (
              <section className="pp-panel">
                <h2>How {hub.company.name} hires</h2>
                <p className="pp-note">The kinds of round across its roles open to you, and how to get ready for each.</p>
                <ul className="cp-process">
                  {hub.process.map((p) => (
                    <li key={p.type}>
                      <b>{p.label}</b>
                      {p.about && <span>{p.about}</span>}
                      {p.tests.length > 0 && <small>Tests: {p.tests.join(', ')}</small>}
                      {p.practice && (
                        <Link to={p.practice.to} className="pp-link">
                          {p.practice.label} →
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="pp-panel">
              <h2>Practise with {hub.company.name}'s own questions</h2>
              {hub.practice.length === 0 ? (
                <p className="pp-note">
                  {hub.company.name} has not shared any past tests yet. Practise aptitude and your subject meanwhile.
                </p>
              ) : (
                <>
                  <p className="pp-note">
                    Questions from tests {hub.company.name} set before, shared by the company for practice. Only you see
                    how you do.
                  </p>
                  <ul className="pp-tasks">
                    {hub.practice.map((s) => (
                      <li key={s.id}>
                        <span>
                          {s.title}
                          <small>
                            {s.questionCount} question{s.questionCount === 1 ? '' : 's'}
                            {s.durationMin ? ` · set as ${s.durationMin} minutes` : ''} · shared {day(s.sharedAt)}
                          </small>
                        </span>
                        <Link to={`/student/companies/${hub.company.id}/practice/${s.id}`} className="sa-btn is-small">
                          Practise
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <section className="pp-panel">
              <h2>Its roles open to you</h2>
              <ul className="pp-companies">
                {hub.roles.map((r) => (
                  <li key={r.id}>
                    <div className="pp-company-head">
                      <span>
                        <b>{r.title}</b> {r.applied && <span className="pp-badge">Applied</span>}
                      </span>
                      <b className="pp-company-score">
                        {r.readiness.score === null ? 'Not measured yet' : `${r.readiness.score} / 100`}
                      </b>
                    </div>
                    {r.rounds.length > 0 && (
                      <p className="pp-note">{r.rounds.map((x) => `${x.order}. ${x.name} (${x.type})`).join(' → ')}</p>
                    )}
                    {r.readiness.missingSkills.length > 0 && (
                      <p className="pp-note">Skills it asks for that your profile does not show: {r.readiness.missingSkills.join(', ')}.</p>
                    )}
                    <div className="pp-row">
                      <Link className="pp-link" to={r.readiness.next.to}>
                        Next: {r.readiness.next.title} →
                      </Link>
                      <Link className="pp-link" to={`/student/jobs/${r.id}`}>
                        See the role · apply by {day(r.deadline)}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="pp-disclaimer" role="note">
                <span aria-hidden="true">ⓘ</span> {hub.disclaimer}
              </p>
            </section>

            {hub.simulations.length > 0 && (
              <section className="pp-panel">
                <h2>Do {hub.company.name}'s work</h2>
                <p className="pp-note">Simulations written by {hub.company.name}: real tasks, and a certificate when you finish.</p>
                <ul className="pp-tasks">
                  {hub.simulations.map((s) => (
                    <li key={s.slug}>
                      <span>{s.title}</span>
                      <Link to={`/student/simulations/${s.slug}`} className="pp-link">
                        Open →
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {hub.company.about && (
              <section className="pp-panel">
                <h2>About {hub.company.name}</h2>
                <p className="cp-about">{hub.company.about}</p>
                {hub.company.website && (
                  <a href={hub.company.website} target="_blank" rel="noreferrer" className="pp-link">
                    Their website ↗
                  </a>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </Shell>
  );
}

const nums = (a: number[] | string | undefined): number[] | undefined => (Array.isArray(a) ? a : undefined);

/**
 * /student/companies/:id/practice/:setId - a company's past test, for
 * practice. All the questions on one page, marked together, with the answers
 * and the company's explanations. Nothing is kept: the company never sees it.
 */
export function CompanyPracticePage() {
  const { id, setId } = useParams();
  const [set, setSet] = useState<PracticeSet | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [marked, setMarked] = useState<PracticeMarked | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    companyPrepApi
      .practice(id!, setId!)
      .then(setSet)
      .catch((e) => setError(message(e, 'This practice set is not available.')));
  }, [id, setId]);

  async function check() {
    setBusy(true);
    setError(null);
    try {
      setMarked(await companyPrepApi.check(id!, setId!, answers));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(message(e, 'Could not mark your answers.'));
    } finally {
      setBusy(false);
    }
  }

  function again() {
    setMarked(null);
    setAnswers({});
  }

  const set_ = (qid: string, v: number[]) => setAnswers((a) => ({ ...a, [qid]: v }));
  const input = (q: StudentQuestion) => {
    const r = marked?.questions[q.id];
    const solution = r?.solution.length ? r.solution : undefined;
    const locked = Boolean(marked);
    if (q.kind === 'choice') return <Choice q={q} given={nums(answers[q.id]) ?? []} solution={solution} locked={locked} onChange={(v) => set_(q.id, v)} />;
    if (q.kind === 'sort') return <Sort q={q} given={nums(answers[q.id])} solution={solution} locked={locked} onChange={(v) => set_(q.id, v)} />;
    if (q.kind === 'order')
      return <Order q={q} given={nums(answers[q.id]) ?? q.items.map((_, i) => i)} solution={solution} locked={locked} onChange={(v) => set_(q.id, v)} />;
    return null;
  };

  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <Link to={`/student/companies/${id}`} className="sa-link is-small">
            ← {set?.company ?? 'The company'}
          </Link>
          <p className="sa-eyebrow">Practice · {set?.company}</p>
          <h1>{set?.title ?? (error ? 'Not available' : 'Loading…')}</h1>
          {set && (
            <p className="sa-lede">
              {set.questions.length} question{set.questions.length === 1 ? '' : 's'}
              {set.durationMin ? `. ${set.company} set it as a ${set.durationMin}-minute test; here there is no clock.` : '.'} Only you see how you do.
            </p>
          )}
        </div>
      </section>

      <div className="sa-wrap mt cp-practice">
        {error && <p className="sa-alert">{error}</p>}
        {marked && (
          <section className="pp-panel pp-next">
            <h2>
              {marked.score} of {marked.total} right
            </h2>
            <p className="pp-note">The right answers are marked below, with {set?.company}'s explanations where it gave them.</p>
            <div className="pp-row">
              <button type="button" className="sa-btn" onClick={again}>
                Try again
              </button>
              <Link to={`/student/companies/${id}`} className="pp-link">
                Back to {set?.company}
              </Link>
            </div>
          </section>
        )}
        {set?.instructions && !marked && <p className="pp-note">{set.instructions}</p>}
        {set && (
          <ol className="cp-questions">
            {set.questions.map((q, i) => {
              const r = marked?.questions[q.id];
              return (
                <li key={q.id} className={`pp-panel ${r ? (r.correct ? 'is-right' : 'is-wrong') : ''}`}>
                  <p className="cp-q-head">
                    Question {i + 1}
                    {r && <b>{r.correct ? ' · Right' : ' · Not quite'}</b>}
                  </p>
                  <p className="pp-q-stem">{q.prompt}</p>
                  {input(q)}
                  {r?.explain && <p className="pp-explain">{r.explain}</p>}
                </li>
              );
            })}
          </ol>
        )}
        {set && !marked && (
          <button type="button" className="sa-btn" disabled={busy} onClick={() => void check()}>
            {busy ? 'Marking…' : 'Check my answers'}
          </button>
        )}
      </div>
    </Shell>
  );
}
