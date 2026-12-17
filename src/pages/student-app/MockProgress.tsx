import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { mockApi, type MyProgress } from '../../api/baseline';
import { duration } from '../../lib/testTrace';
import Shell from './Shell';
import ShareReadiness from './ShareReadiness';
import './mock-progress.css';

/**
 * How a student is doing at mock tests, every go taken together: is the
 * score going up, which sections are strong and which need work, how each
 * test went, and the habits behind the marks. Theirs alone.
 */
export default function MockProgress() {
  const [data, setData] = useState<MyProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    mockApi
      .progress()
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load your progress.'));
  }, []);

  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">
            <Link to="/student/mock-tests">← Mock tests</Link>
          </p>
          <h1>
            Your <span className="sa-mark">performance</span>
          </h1>
          <p className="sa-lede">
            Every test you have taken, together: your mock tests in full, then your starting test, Learn checks and
            simulation quick checks. What is improving, and what to practise next. Only you see this in full.
          </p>
        </div>
      </section>

      <div className="sa-wrap mt">
        <ShareReadiness />
        {error && <p className="sa-alert">{error}</p>}
        {!data && !error && <p className="sa-loading">Loading your progress…</p>}
        {data && data.summary.goes === 0 && (
          <p className="sa-empty">
            Take a mock test and your progress will show here. <Link to="/student/mock-tests">Find one →</Link>
          </p>
        )}
        {data && data.summary.goes > 0 && <Progress p={data} />}
      </div>
    </Shell>
  );
}

const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;

function Progress({ p }: { p: MyProgress }) {
  const s = p.summary;
  const moved = s.firstPercent !== null && s.latestPercent !== null ? s.latestPercent - s.firstPercent : null;
  const focus = p.sections.filter((x) => (x.percent ?? 0) < 60).slice(0, 2);
  const strong = [...p.sections].reverse().filter((x) => (x.percent ?? 0) >= 70).slice(0, 2);
  const h = p.habits;

  const tips: string[] = [];
  if (focus.length) tips.push(`Practise ${focus.map((x) => x.section).join(' and ')} next - ${focus.length === 1 ? 'it is' : 'they are'} where you lose most marks.`);
  if (h.quickWrongShare !== null && h.quickWrongShare >= 25)
    tips.push(`${h.quickWrongShare}% of your answers were quick and wrong - slow down and read every option.`);
  if (h.rightToWrong > h.wrongToRight) tips.push('Changing answers has cost you more than it gained - your first answer is often right.');
  if (h.timeouts > 0) tips.push(`The clock ran out in ${h.timeouts} go${h.timeouts === 1 ? '' : 's'} - keep an eye on time per question.`);
  if (strong.length) tips.push(`${strong.map((x) => x.section).join(' and ')} ${strong.length === 1 ? 'is' : 'are'} your strength - keep it up.`);

  return (
    <>
      <ul className="mp-tiles">
        <li>
          <b>{s.averagePercent ?? 0}%</b>
          <span>average score · best {s.bestPercent ?? 0}%</span>
        </li>
        <li>
          <b>{moved === null ? '–' : `${signed(moved)} pts`}</b>
          <span>
            {moved === null
              ? 'take another go to see your trend'
              : s.trendWindow === 1
                ? 'latest go against your first'
                : `latest ${s.trendWindow} goes against your first ${s.trendWindow}`}
          </span>
        </li>
        <li>
          <b>{s.goes}</b>
          <span>
            goes at {s.tests} test{s.tests === 1 ? '' : 's'} · {s.thisWeek} this week
          </span>
        </li>
        <li>
          <b>{h.traced ? duration(s.practisedMs) : '–'}</b>
          <span>{h.traced ? 'spent practising' : 'time is noted from your next go'}</span>
        </li>
      </ul>

      {tips.length > 0 && (
        <section className="mp-panel mp-next">
          <h2>What to do next</h2>
          <ul>
            {tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="mp-panel">
        <h2>Your score over time</h2>
        <ScoreChart timeline={p.timeline} starting={s.startingPercent} />
      </section>

      {p.sections.length > 0 && (
        <section className="mp-panel">
          <h2>By section</h2>
          <p className="mp-note">Weakest first. The arrow compares your later goes with your earlier ones.</p>
          <ul className="mp-sections">
            {p.sections.map((x) => {
              const change = x.earlier !== null && x.recent !== null ? x.recent - x.earlier : null;
              return (
                <li key={x.section}>
                  <span className="mp-sec-name">{x.section}</span>
                  <span className="mp-sec-track" aria-hidden="true">
                    <span style={{ width: `${Math.max(x.percent ?? 0, 1)}%` }} />
                  </span>
                  <span className="mp-sec-value">{x.percent ?? 0}%</span>
                  <span className="mp-sec-meta">
                    {change === null ? '' : change === 0 ? '→ steady' : `${change > 0 ? '▲ up' : '▼ down'} ${Math.abs(change)} pts`}
                    {x.msPerQuestion !== null && ` · ${duration(x.msPerQuestion)} a question`}
                    {` · ${x.questions} question${x.questions === 1 ? '' : 's'}`}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mp-panel">
        <h2>Each test</h2>
        <p className="mp-note">Open a test for its own analysis: section by section, and the questions you keep missing.</p>
        <div className="mp-table">
          <table>
            <thead>
              <tr>
                <th scope="col">Test</th>
                <th scope="col">Goes</th>
                <th scope="col">First</th>
                <th scope="col">Best</th>
                <th scope="col">Latest</th>
                <th scope="col">Last taken</th>
              </tr>
            </thead>
            <tbody>
              {p.tests.map((t) => (
                <tr key={t.id}>
                  <td>
                    <Link to={`/student/mock-tests/${t.id}#analysis`}>{t.title}</Link> <small>{t.stream}</small>
                  </td>
                  <td>{t.goes}</td>
                  <td>{t.first}%</td>
                  <td>{t.best}%</td>
                  <td>
                    {t.last}%{t.goes > 1 && t.last !== t.first && <small> ({signed(t.last - t.first)})</small>}
                  </td>
                  <td>{t.lastAt ? new Date(t.lastAt).toLocaleDateString() : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mp-panel">
        <h2>Your other tests</h2>
        <ul className="mp-tiles is-small">
          <li>
            <b>{s.startingPercent === null ? '–' : `${s.startingPercent}%`}</b>
            <span>starting test</span>
          </li>
          <li>
            <b>{p.others.learn.latestPercent === null ? '–' : `${p.others.learn.latestPercent}%`}</b>
            <span>
              Learn checks, latest · {p.others.learn.checks} check{p.others.learn.checks === 1 ? '' : 's'}, {p.others.learn.tries} tr
              {p.others.learn.tries === 1 ? 'y' : 'ies'}
              {p.others.learn.bestPercent !== null && ` · best ${p.others.learn.bestPercent}%`}
            </span>
          </li>
          <li>
            <b>{p.others.simulations.percent === null ? '–' : `${p.others.simulations.percent}%`}</b>
            <span>
              simulation quick checks · {p.others.simulations.checks} check{p.others.simulations.checks === 1 ? '' : 's'},{' '}
              {p.others.simulations.tries} tr{p.others.simulations.tries === 1 ? 'y' : 'ies'}
            </span>
          </li>
        </ul>
      </section>

      {h.traced > 0 && (
        <section className="mp-panel">
          <h2>How you answer</h2>
          <p className="mp-note">From your {h.traced} most recent timed go{h.traced === 1 ? '' : 's'}.</p>
          <ul className="mp-tiles is-small">
            <li>
              <b>{duration(h.msPerQuestion)}</b>
              <span>on a question, on average</span>
            </li>
            <li>
              <b>{h.quickWrongShare ?? 0}%</b>
              <span>answers quick and wrong</span>
            </li>
            <li>
              <b>
                {h.wrongToRight} / {h.rightToWrong}
              </b>
              <span>changed answers: to right / to wrong</span>
            </li>
            <li>
              <b>{h.blanksPerGo ?? 0}</b>
              <span>left blank in a go</span>
            </li>
            <li>
              <b>{h.timeouts}</b>
              <span>goes where the clock ran out</span>
            </li>
          </ul>
        </section>
      )}
    </>
  );
}

/**
 * One series: the score of every go, in order. A dashed line marks the
 * starting test, when taken. Hover or focus a point for the go; the same
 * figures are in the table below it.
 */
export function ScoreChart({ timeline, starting }: { timeline: MyProgress['timeline']; starting: number | null }) {
  const [at, setAt] = useState<number | null>(null);
  // Drawn at its real width, so text and marks keep their size on any screen.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 240;
  const pad = { l: 40, r: 16, t: 14, b: 28 };
  const n = timeline.length;
  const x = (i: number) => pad.l + (n === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (n - 1));
  const y = (v: number) => pad.t + ((100 - v) * (H - pad.t - pad.b)) / 100;
  const path = timeline.map((g, i) => `${i ? 'L' : 'M'}${x(i)},${y(g.percent)}`).join(' ');
  const g = at === null ? null : timeline[at]!;

  return (
    <div className="mp-chart">
      <div className="mp-chart-box" ref={box}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Score over ${n} goes, from ${timeline[0]!.percent}% to ${timeline[n - 1]!.percent}%`}>
          {[0, 50, 100].map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="mp-grid" />
              <text x={pad.l - 8} y={y(v) + 4} className="mp-axis" textAnchor="end">
                {v}%
              </text>
            </g>
          ))}
          {starting !== null && (
            <g>
              <line x1={pad.l} x2={W - pad.r} y1={y(starting)} y2={y(starting)} className="mp-ref" />
              <text x={W - pad.r} y={y(starting) - 6} className="mp-axis" textAnchor="end">
                Starting test {starting}%
              </text>
            </g>
          )}
          <text x={pad.l} y={H - 8} className="mp-axis">
            First go
          </text>
          <text x={W - pad.r} y={H - 8} className="mp-axis" textAnchor="end">
            Latest
          </text>
          {n > 1 && <path d={path} className="mp-line" />}
          {at !== null && <line x1={x(at)} x2={x(at)} y1={pad.t} y2={H - pad.b} className="mp-cross" />}
          {timeline.map((p, i) => (
            <g key={i}>
              <circle cx={x(i)} cy={y(p.percent)} r={at === i ? 6 : 4} className="mp-dot" />
              <circle
                cx={x(i)}
                cy={y(p.percent)}
                r={14}
                className="mp-hit"
                tabIndex={0}
                aria-label={`${p.title}, go ${p.number}: ${p.percent}%`}
                onMouseEnter={() => setAt(i)}
                onMouseLeave={() => setAt(null)}
                onFocus={() => setAt(i)}
                onBlur={() => setAt(null)}
              />
            </g>
          ))}
        </svg>
        {g && (
          <div
            className="mp-tip"
            style={{ left: `${(100 * x(at!)) / W}%`, top: `${(100 * y(g.percent)) / H}%` }}
            role="status"
          >
            <b>{g.percent}%</b>
            <span>
              {g.title} · go {g.number}
            </span>
            <span>
              {g.finishedAt ? new Date(g.finishedAt).toLocaleDateString() : ''}
              {g.totalMs !== null ? ` · ${duration(g.totalMs)}` : ''}
            </span>
          </div>
        )}
      </div>
      <details className="mp-as-table">
        <summary>See as a table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Test</th>
              <th scope="col">Go</th>
              <th scope="col">Score</th>
              <th scope="col">Time</th>
            </tr>
          </thead>
          <tbody>
            {timeline.map((p, i) => (
              <tr key={i}>
                <td>{p.finishedAt ? new Date(p.finishedAt).toLocaleDateString() : ''}</td>
                <td>{p.title}</td>
                <td>{p.number}</td>
                <td>{p.percent}%</td>
                <td>{duration(p.totalMs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
