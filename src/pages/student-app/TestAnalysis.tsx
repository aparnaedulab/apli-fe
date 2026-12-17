import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { mockApi, type MyTestProgress } from '../../api/baseline';
import { duration } from '../../lib/testTrace';
import { ScoreChart } from './MockProgress';

/**
 * A student's analysis of one mock test, across every go they have had:
 * the score go by go, each section's first, best and latest, the questions
 * they keep missing and the ones they now get right, and - once enough
 * students have taken it - how others do, as an average only.
 */
export default function TestAnalysis({ id, title, taken }: { id: string; title: string; taken: number }) {
  const [a, setA] = useState<MyTestProgress | null>(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    mockApi
      .testProgress(id)
      .then(setA)
      .catch(() => setA(null));
  }, [id, taken]);

  // Opened from the performance page: bring the analysis into view once it is drawn.
  useEffect(() => {
    if (a && window.location.hash === '#analysis') document.getElementById('analysis')?.scrollIntoView();
  }, [a]);

  if (!a || a.goes.length === 0) return null;
  const missing = a.questions.filter((q) => q.keepsMissing);
  const fixed = a.questions.filter((q) => q.nowRight);
  const never = a.goes.length >= 2 ? a.questions.filter((q) => q.right === 0 && !q.keepsMissing) : [];
  const first = a.goes[0]!;
  const last = a.goes[a.goes.length - 1]!;
  const best = Math.max(...a.goes.map((g) => g.percent));
  const short = (t: string) => (t.length > 90 ? `${t.slice(0, 90)}…` : t);

  return (
    <section className="mp-panel ta" id="analysis" aria-label={`Your analysis of ${title}`}>
      <h2>Your analysis of this test</h2>
      <ul className="mp-tiles is-small">
        <li>
          <b>{last.percent}%</b>
          <span>latest · go {last.number}</span>
        </li>
        <li>
          <b>{best}%</b>
          <span>your best</span>
        </li>
        <li>
          <b>{a.goes.length > 1 ? `${last.percent - first.percent >= 0 ? '+' : ''}${last.percent - first.percent} pts` : '–'}</b>
          <span>{a.goes.length > 1 ? 'since your first go' : 'take it again to see your change'}</span>
        </li>
        {a.others && (
          <li>
            <b>{a.others.averageBest}%</b>
            <span>
              other students' average best
              {a.others.beaten !== null && ` · you are ahead of ${a.others.beaten}%`}
            </span>
          </li>
        )}
      </ul>

      {a.goes.length > 1 && (
        <>
          <h3>Go by go</h3>
          <ScoreChart
            starting={null}
            timeline={a.goes.map((g) => ({ testId: id, title, number: g.number, percent: g.percent, totalMs: g.totalMs, finishedAt: g.finishedAt }))}
          />
        </>
      )}

      <h3>By section</h3>
      <div className="mp-table">
        <table>
          <thead>
            <tr>
              <th scope="col">Section</th>
              <th scope="col">First go</th>
              <th scope="col">Best</th>
              <th scope="col">Latest</th>
              <th scope="col">Time a question</th>
            </tr>
          </thead>
          <tbody>
            {a.sections.map((s) => (
              <tr key={s.section}>
                <td>{s.section}</td>
                <td>{s.first === null ? '–' : `${s.first}%`}</td>
                <td>{s.best === null ? '–' : `${s.best}%`}</td>
                <td>
                  {s.latest === null ? '–' : `${s.latest}%`}
                  {s.first !== null && s.latest !== null && s.latest !== s.first && (
                    <small> ({s.latest > s.first ? '▲' : '▼'} {Math.abs(s.latest - s.first)})</small>
                  )}
                </td>
                <td>{duration(s.msPerQuestion)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="ta-lists">
        {missing.length > 0 && (
          <div>
            <h3>You keep missing</h3>
            <p className="mp-note">Wrong on each of your last two goes - read the explanations again.</p>
            <ul>
              {missing.map((q) => (
                <li key={q.id}>
                  <b>Q{q.n}</b> {short(q.stem)} <small>· {q.section}</small>
                </li>
              ))}
            </ul>
          </div>
        )}
        {never.length > 0 && (
          <div>
            <h3>Not right yet</h3>
            <ul>
              {never.map((q) => (
                <li key={q.id}>
                  <b>Q{q.n}</b> {short(q.stem)} <small>· {q.section}</small>
                </li>
              ))}
            </ul>
          </div>
        )}
        {fixed.length > 0 && (
          <div>
            <h3>Now getting right</h3>
            <p className="mp-note">Wrong on your first go, right on your latest.</p>
            <ul>
              {fixed.map((q) => (
                <li key={q.id}>
                  <b>Q{q.n}</b> {short(q.stem)} <small>· {q.section}</small>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <details className="mp-as-table" open={all} onToggle={(e) => setAll((e.target as HTMLDetailsElement).open)}>
        <summary>Every question, across your goes</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Question</th>
              <th scope="col">Right</th>
              <th scope="col">Latest go</th>
              <th scope="col">Avg time</th>
            </tr>
          </thead>
          <tbody>
            {a.questions.map((q) => (
              <tr key={q.id}>
                <td>{q.n}</td>
                <td>
                  {short(q.stem)} <small>· {q.section}</small>
                </td>
                <td>
                  {q.right} of {q.goes}
                </td>
                <td>{q.latestRight === null ? '–' : q.latestRight ? 'Right' : 'Wrong'}</td>
                <td>{duration(q.averageMs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      <p className="mp-note ta-foot">
        <Link to="/student/mock-tests/progress">Your performance across every test →</Link>
      </p>
    </section>
  );
}
