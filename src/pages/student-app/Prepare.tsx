import { StreakPanel } from '../../components/Streak';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { planApi, practiceApi, type PlanView, type ReadinessView } from '../../api/practice';
import Shell from './Shell';
import ShareReadiness from './ShareReadiness';
import './prepare.css';
import { useCollegeWord } from '../../lib/collegeWord';

interface Tool {
  to: string;
  title: string;
  text: string;
  /** The feature the university must have on; null when always there. */
  module: string | null;
  soon?: boolean;
}

const TOOLS: Tool[] = [
  {
    to: '/student/companies',
    title: 'Company preparation',
    text: 'For each company with roles open to you: how it hires, how ready you are for its rounds, and practice from its own past tests.',
    module: null,
  },
  {
    to: '/student/live',
    title: 'Live sessions',
    text: 'Talks, workshops and Q&A on video from your placement cell, the university and companies. Save a seat and join at the time.',
    module: null,
  },
  {
    to: '/student/practice',
    title: 'Practice',
    text: 'Quantitative, reasoning, verbal and technical questions, explained as you go. The ones you get wrong come back until you get them right.',
    module: 'dev.aptitude',
  },
  {
    to: '/student/mock-tests',
    title: 'Mock tests',
    text: 'Timed tests, with an analysis of every go: sections, time, and what you keep missing.',
    module: null,
  },
  {
    to: '/student/gd',
    title: 'Group discussion',
    text: 'Practise a GD with four other voices, then see how you took part: when you came in, how much you said, whether you summed up.',
    module: 'dev.gd',
  },
  {
    to: '/student/interview',
    title: 'AI mock interview',
    text: 'Answer interview questions out loud and get feedback on what you said and how.',
    module: null,
    soon: true,
  },
  {
    to: '/student/resume',
    title: 'Resume',
    text: 'Build a resume from your profile in three layouts, or upload your own. Keep several and choose which one to send.',
    module: null,
  },
  {
    to: '/student/learn',
    title: 'Learn',
    text: 'Short lessons on soft skills and work skills, each with a quick check.',
    module: null,
  },
];

/**
 * /student/prepare - everything that gets a student ready, in one place:
 * their readiness and plan, the rounds coming up, and the tools to practise with.
 */
export default function Prepare() {
  const { word } = useCollegeWord();
  const { hasModule } = useAuth();
  const readinessOn = hasModule('dev.readiness');

  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">Prepare</p>
          <h1>
            Get <span className="sa-mark">ready</span>
          </h1>
          <p className="sa-lede">
            See where you stand, follow a plan for the weeks ahead, and practise for tests, group discussions and
            interviews. Your {word} sees your readiness by name only if you choose to share it below.
          </p>
        </div>
      </section>

      <div className="sa-wrap mt">
        <StreakPanel />
        {readinessOn && <PlanBanner />}
        {readinessOn && <ShareReadiness />}
        {readinessOn && <Readiness />}

        <h2 className="pp-section-title">Practise</h2>
        <div className="pp-grid">
          {TOOLS.map((t) => {
            const off = t.module !== null && !hasModule(t.module);
            const body = (
              <>
                {t.soon && <span className="pp-badge is-soon">Coming soon</span>}
                {off && <span className="pp-badge is-off">Not switched on for your university</span>}
                <h3>{t.title}</h3>
                <p>{t.text}</p>
                {!off && <span className="pp-go">{t.soon ? 'See what is coming →' : 'Open →'}</span>}
              </>
            );
            return off ? (
              <div key={t.to} className="pp-card is-off">
                {body}
              </div>
            ) : (
              <Link key={t.to} to={t.to} className="pp-card">
                {body}
              </Link>
            );
          })}
        </div>
      </div>
    </Shell>
  );
}

/**
 * Readiness from results: the measured score and what it rests on, the one
 * thing to do next, readiness for each company, the rounds coming up, and -
 * apart, and not in the score - how the student rates themselves.
 */
function Readiness() {
  const [view, setView] = useState<ReadinessView | null>(null);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    practiceApi
      .readiness()
      .then(setView)
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <p className="sa-alert">{error}</p>;
  if (!view) return <p className="sa-loading">Loading your readiness…</p>;

  const m = view.measured;
  return (
    <>
      <section className="pp-panel">
        <h2>
          Your readiness:{' '}
          {m.overall === null ? <span className="pp-muted">not measured yet</span> : <>{m.overall} / 100</>}
        </h2>
        <p className="pp-note">
          {m.measuredCount === 0
            ? 'Take a test or some practice and your first measured score appears here.'
            : m.overall === null
              ? `${m.measuredCount} of ${m.areas.length} areas measured so far. One more and you get an overall score.`
              : `From your results in ${m.measuredCount} of ${m.areas.length} areas.`}
        </p>
        <ul className="pp-bars is-measured">
          {m.areas.map((a) => (
            <li key={a.key}>
              <span>{a.label}</span>
              <span className="pp-track" aria-hidden="true">
                <span style={{ width: `${a.score ?? 0}%` }} />
              </span>
              <b>{a.score ?? '–'}</b>
              <small>
                {a.basis}
                {a.score === null && a.key !== 'interview' && (
                  <>
                    {' · '}
                    <Link to={a.step.to}>{a.step.title} →</Link>
                  </>
                )}
              </small>
            </li>
          ))}
        </ul>
        <p className="pp-disclaimer" role="note">
          <span aria-hidden="true">ⓘ</span> {m.disclaimer}
        </p>
      </section>

      <section className="pp-panel pp-next">
        <p className="pp-eyebrow">What to do next</p>
        <div className="pp-row" style={{ justifyContent: 'space-between' }}>
          <span>
            <b>{m.next.title}</b>
            <small>{m.next.why}</small>
          </span>
          <Link className="sa-btn" to={m.next.to}>
            {m.next.action}
          </Link>
        </div>
      </section>

      {m.companies.length > 0 && (
        <section className="pp-panel">
          <h2>Readiness for each company</h2>
          <p className="pp-note">
            Worked out from what each company's rounds test, and the skills it asks for. Companies you have applied to
            come first, then open roles you can apply for.
          </p>
          <ul className="pp-companies">
            {m.companies.map((c) => (
              <li key={c.jobId}>
                <div className="pp-company-head">
                  <span>
                    <b>{c.company}</b> · {c.role} {c.applied && <span className="pp-badge">Applied</span>}
                  </span>
                  <b className="pp-company-score">{c.score === null ? 'Not measured yet' : `${c.score} / 100`}</b>
                </div>
                <div className="pp-chips">
                  {c.parts.map((p) => (
                    <span key={p.label} className={p.score === null ? 'is-none' : ''}>
                      {p.label}: {p.score === null ? 'not measured' : p.score}
                    </span>
                  ))}
                </div>
                {c.missingSkills.length > 0 && (
                  <p className="pp-note">Skills they ask for that your profile does not show: {c.missingSkills.join(', ')}.</p>
                )}
                <div className="pp-row">
                  <Link className="pp-link" to={c.next.to}>
                    Next: {c.next.title} →
                  </Link>
                  <Link className="pp-link" to={`/student/jobs/${c.jobId}`}>
                    See the role
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          <p className="pp-disclaimer" role="note">
            <span aria-hidden="true">ⓘ</span> {m.disclaimer}
          </p>
        </section>
      )}

      {view.upcoming.length > 0 && (
        <section className="pp-panel" id="rounds">
          <h2>Rounds coming up</h2>
          {view.upcoming.map((u) => (
            <div key={u.applicationId}>
              <h3>
                {u.round.name} · {u.company}, {u.role}{' '}
                <span className="pp-badge">{u.daysUntil <= 0 ? 'Today' : `In ${u.daysUntil} day${u.daysUntil === 1 ? '' : 's'}`}</span>
              </h3>
              <ul className="pp-tasks">
                {u.steps.map((s) => (
                  <li key={s.when + s.task}>
                    <span>
                      {s.task}
                      <small>{s.when}</small>
                    </span>
                    <Link className="pp-link" to={s.to}>
                      Start →
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {checking ? (
        <ReadinessCheck
          view={view}
          first={!view.latest}
          onDone={(v) => {
            setView(v);
            setChecking(false);
          }}
          onCancel={() => setChecking(false)}
        />
      ) : (
        <section className="pp-panel">
          <h2>Your own view</h2>
          <p className="pp-note">
            Separate from your score: how you rate yourself, in a two-minute check. Comparing it with your results shows
            where you may be over- or under-confident.
          </p>
          {view.latest && (
            <ul className="pp-bars" style={{ marginBottom: 12 }}>
              {view.areas.map((a) => (
                <li key={a.key}>
                  <span>{a.label}</span>
                  <span className="pp-track is-soft" aria-hidden="true">
                    <span style={{ width: `${view.latest!.scores[a.key]}%` }} />
                  </span>
                  <b>{view.latest!.scores[a.key]}</b>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="sa-btn is-ghost" onClick={() => setChecking(true)}>
            {view.latest ? 'Rate yourself again' : 'Rate yourself'}
          </button>
        </section>
      )}
    </>
  );
}

const SCALE = ['Not yet', 'A little', 'Somewhat', 'Mostly', 'Fully'];

function ReadinessCheck({
  view,
  first,
  onDone,
  onCancel,
}: {
  view: ReadinessView;
  first: boolean;
  onDone: (v: ReadinessView) => void;
  onCancel?: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const left = view.questions.length - Object.keys(answers).length;

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      onDone(await practiceApi.submitCheck(answers));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="pp-panel">
      <h2>Rate yourself</h2>
      <p className="pp-note">
        How true is each of these for you today? It is not part of your readiness score, and nobody else sees it.
      </p>
      {view.areas.map((a) => (
        <div key={a.key}>
          <h3>{a.label}</h3>
          {view.questions
            .filter((q) => q.area === a.key)
            .map((q) => (
              <fieldset key={q.key} className="pp-scale">
                <legend>{q.text}</legend>
                <div className="pp-scale-options">
                  {SCALE.map((label, i) => (
                    <label key={label}>
                      <input
                        type="radio"
                        name={q.key}
                        checked={answers[q.key] === i + 1}
                        onChange={() => setAnswers((x) => ({ ...x, [q.key]: i + 1 }))}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
        </div>
      ))}
      {error && <p className="sa-alert">{error}</p>}
      <div className="pp-row" style={{ marginTop: 18 }}>
        <button type="button" className="sa-btn" disabled={busy || left > 0} onClick={submit}>
          {busy ? 'Saving…' : left > 0 ? `${left} still to answer` : 'See my readiness'}
        </button>
        {onCancel && (
          <button type="button" className="pp-link" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </section>
  );
}

/** The 60 to 90-day plan: where they are in it, or an offer to make one. */
function PlanBanner() {
  const [view, setView] = useState<PlanView | null>(null);
  useEffect(() => {
    planApi.get().then(setView, () => setView(null));
  }, []);
  if (!view) return null;
  const p = view.plan;
  const week = p?.weeks[p.currentWeek - 1];
  const left = week ? week.tasks.filter((t) => !t.done).length : 0;
  return (
    <Link to="/student/prepare/plan" className="pp-panel pp-next plan-banner">
      <span>
        <p className="pp-eyebrow">Your plan</p>
        {p && week ? (
          <>
            <b>
              Week {p.currentWeek} of {p.weeks.length}: {week.focus}
            </b>
            <small>{left === 0 ? 'This week is done.' : `${left} task${left === 1 ? '' : 's'} left this week · ${p.doneCount} of ${p.taskCount} done in all`}</small>
          </>
        ) : (
          <>
            <b>Make a 60 to 90-day plan</b>
            <small>Built from your starting test: a few tasks a week, from your weakest sections to your interviews.</small>
          </>
        )}
      </span>
      <span className="pp-go" aria-hidden="true">
        →
      </span>
    </Link>
  );
}
