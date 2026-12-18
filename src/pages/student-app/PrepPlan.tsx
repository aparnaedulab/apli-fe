import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { planApi, type PlanView, type PrepPlan } from '../../api/practice';
import Shell from './Shell';
import './prepare.css';

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });

/**
 * /student/prepare/plan - the student's own 60 to 90-day plan, built from
 * their starting test. Week by week, each task linked to where it is done.
 * Nobody else sees it.
 */
export default function PrepPlanPage() {
  const [view, setView] = useState<PlanView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    planApi
      .get()
      .then(setView)
      .catch((e) => setError(message(e, 'Could not load your plan.')));
  }, []);

  async function run(p: Promise<PlanView>) {
    setBusy(true);
    setError(null);
    try {
      setView(await p);
    } catch (e) {
      setError(message(e, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  const plan = view?.plan ?? null;

  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <Link to="/student/prepare" className="sa-link is-small">
            ← Prepare
          </Link>
          <p className="sa-eyebrow">Your plan</p>
          <h1>
            {plan ? (
              <>
                Week <span className="sa-mark">{plan.currentWeek}</span> of {plan.weeks.length}
              </>
            ) : (
              <>
                A plan for the next <span className="sa-mark">60 to 90 days</span>
              </>
            )}
          </h1>
          <p className="sa-lede">
            {plan
              ? `Your ${plan.days}-day plan, ${day(plan.startedAt)} to ${day(plan.endsAt)}. ${plan.doneCount} of ${plan.taskCount} tasks done. Only you see this.`
              : 'Built from your starting test: first your weakest sections, then timed practice, then interviews and applying. A few tasks a week, and only you see it.'}
          </p>
        </div>
      </section>

      <div className="sa-wrap mt">
        {error && <p className="sa-alert">{error}</p>}
        {!view && !error && <p className="sa-empty">Loading…</p>}
        {view && !plan && <StartPlan startingTaken={view.startingTaken} busy={busy} onStart={(d) => void run(planApi.start(d))} />}
        {plan && (
          <PlanWeeks
            plan={plan}
            busy={busy}
            onTick={(key, done) => void run(planApi.tick(key, done))}
            onRestart={(d) => void run(planApi.start(d))}
            onStop={() => void run(planApi.stop())}
          />
        )}
      </div>
    </Shell>
  );
}

function StartPlan({ startingTaken, busy, onStart }: { startingTaken: boolean; busy: boolean; onStart: (days: number) => void }) {
  return (
    <section className="pp-panel">
      <h2>How long until your placements?</h2>
      {!startingTaken && (
        <p className="pp-note">
          You have not taken the starting test, so this plan covers all of aptitude evenly.{' '}
          <Link to="/student/start-test">Take the starting test</Link> first if it is open to you, and your plan starts with your
          weakest sections.
        </p>
      )}
      <div className="plan-lengths">
        {[
          { days: 60, text: 'Placements are about two months away. Foundations go quickly.' },
          { days: 75, text: 'A little over two months.' },
          { days: 90, text: 'Three months: the most time on your weakest sections.' },
        ].map((o) => (
          <button key={o.days} type="button" className="plan-length" disabled={busy} onClick={() => onStart(o.days)}>
            <b>{o.days} days</b>
            <small>{o.text}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

function PlanWeeks({
  plan,
  busy,
  onTick,
  onRestart,
  onStop,
}: {
  plan: PrepPlan;
  busy: boolean;
  onTick: (key: string, done: boolean) => void;
  onRestart: (days: number) => void;
  onStop: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const pct = plan.taskCount ? Math.round((100 * plan.doneCount) / plan.taskCount) : 0;
  const weak = plan.basis.sections.slice(0, 2);

  return (
    <>
      <section className="pp-panel">
        <div className="plan-progress" role="img" aria-label={`${pct}% of the plan done`}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <p className="pp-note">
          {weak.length
            ? `Built from your starting test${plan.basis.overall !== null ? ` (${plan.basis.overall}%)` : ''}: it starts with ${weak.map((s) => `${s.section} (${s.percent}%)`).join(' and ')}.`
            : 'Built without a starting test, so it covers all of aptitude evenly.'}
          {plan.over && ' Your plan has run its course. Start a new one if you have more time.'}
        </p>
      </section>

      <ol className="plan-weeks">
        {plan.weeks.map((w) => {
          const now = w.week === plan.currentWeek;
          const past = w.week < plan.currentWeek;
          const left = w.tasks.filter((t) => !t.done).length;
          if (!showAll && !now && !(past && left > 0) && w.week !== plan.currentWeek + 1) return null;
          const firstOfPhase = w.week === 1 || plan.weeks[w.week - 2]!.phase !== w.phase;
          return (
            <li key={w.week} className={`plan-week ${now ? 'is-now' : ''} ${past ? 'is-past' : ''}`}>
              {firstOfPhase && <p className="pp-eyebrow">{w.phaseLabel}</p>}
              <h3>
                Week {w.week}: {w.focus}
                {now && <span className="pp-badge">This week</span>}
                {past && left > 0 && <span className="pp-badge is-soon">{left} left</span>}
              </h3>
              <ul className="plan-tasks">
                {w.tasks.map((t) => (
                  <li key={t.key} className={t.done ? 'is-done' : ''}>
                    <input
                      type="checkbox"
                      id={t.key}
                      checked={t.done}
                      disabled={busy}
                      onChange={(e) => onTick(t.key, e.target.checked)}
                    />
                    <label htmlFor={t.key}>
                      <b>{t.title}</b>
                      <small>{t.why}</small>
                    </label>
                    <Link to={t.to} className="pp-link">
                      Go →
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>

      <div className="pp-row">
        <button type="button" className="sa-btn is-ghost is-small" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show this week and next' : `See all ${plan.weeks.length} weeks`}
        </button>
        {restarting ? (
          <>
            <span className="pp-note">Start again from today, and clear your ticks:</span>
            {[60, 75, 90].map((d) => (
              <button key={d} type="button" className="sa-btn is-small" disabled={busy} onClick={() => onRestart(d)}>
                {d} days
              </button>
            ))}
            <button type="button" className="sa-quiet" disabled={busy} onClick={onStop}>
              Stop the plan
            </button>
            <button type="button" className="sa-quiet" onClick={() => setRestarting(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" className="sa-quiet" onClick={() => setRestarting(true)}>
            Start again
          </button>
        )}
      </div>
    </>
  );
}
