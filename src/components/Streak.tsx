import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { candidateApi, type Streak } from '../api/candidate';

/**
 * The student's own practice streak: days in a row, this week against their
 * own goal. Private: no points, no ranking, nobody else sees it.
 */
export function StreakPanel({ compact = false }: { compact?: boolean }) {
  const [s, setS] = useState<Streak | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    candidateApi.streak().then(setS, () => setS(null));
  }, []);

  if (!s) return null;

  async function goal(days: number | null) {
    setS(await candidateApi.setStreakGoal(days));
    setEditing(false);
  }

  const line = s.practisedToday
    ? 'You practised today.'
    : s.keepGoing
      ? 'Practise today to keep it going.'
      : s.totalDays
        ? 'Answer a few questions to start a new run.'
        : 'Answer a few questions, finish a lesson or a simulation task to start.';
  const met = s.goal !== null && s.weekDone >= s.goal;

  return (
    <section className={`sa-panel is-white stk ${compact ? 'is-compact' : ''}`}>
      <div className="stk-head">
        <h2>Your practice</h2>
        <span className="stk-private">Only you see this</span>
      </div>
      <p className="stk-count">
        <b>{s.current}</b> day{s.current === 1 ? '' : 's'} in a row
      </p>
      <p className="stk-line">{line}</p>

      <ol className="stk-week" aria-label="This week">
        {s.week.map((d) => (
          <li
            key={d.date}
            className={d.practised ? 'is-on' : d.future ? 'is-future' : ''}
            title={`${d.label}: ${d.practised ? 'practised' : d.future ? 'still to come' : 'no practice'}`}
          >
            <span aria-hidden="true">{d.practised ? '✓' : ''}</span>
            <small>{d.label.slice(0, 2)}</small>
          </li>
        ))}
      </ol>

      {editing ? (
        <div className="stk-goal-pick">
          <span>Days a week:</span>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <button key={n} type="button" className={s.goal === n ? 'is-on' : ''} onClick={() => void goal(n)}>
              {n}
            </button>
          ))}
          <button type="button" className="sa-quiet" onClick={() => void goal(null)}>
            No goal
          </button>
        </div>
      ) : (
        <p className="stk-goal">
          {s.goal === null ? (
            <>{s.weekDone} day{s.weekDone === 1 ? '' : 's'} this week. </>
          ) : (
            <>
              {s.weekDone} of {s.goal} days this week{met ? ': goal met.' : '.'}{' '}
            </>
          )}
          <button type="button" className="sa-quiet" onClick={() => setEditing(true)}>
            {s.goal === null ? 'Set a weekly goal' : 'Change goal'}
          </button>
        </p>
      )}

      {!compact && s.longest > 1 && (
        <p className="stk-note">
          Longest run: {s.longest} days · {s.totalDays} day{s.totalDays === 1 ? '' : 's'} practised in all
        </p>
      )}
      {compact && !s.practisedToday && (
        <Link to="/student/prepare" className="stk-go">
          Practise now →
        </Link>
      )}
    </section>
  );
}
