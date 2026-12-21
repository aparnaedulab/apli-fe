import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import type { Schedule, ScheduleApi, ScheduleDetail, ScheduleOptions } from '../api/mis';
import '../pages/admin/Mis.css';
import '../pages/shared/Grievances.css';

/**
 * Tests set for batches, with a window to take them in: the university's MIS
 * and a college's placement cell use the same screen, each with its own api.
 */

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const pct = (n: number | null) => (n === null ? '—' : `${n}%`);
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/* --- scheduled tests -------------------------------------------------------- */

const STATE: Record<Schedule['state'], { label: string; tone: string }> = {
  UPCOMING: { label: 'Upcoming', tone: 'is-warn' },
  OPEN: { label: 'Open', tone: 'is-good' },
  CLOSED: { label: 'Closed', tone: '' },
};

export function ScheduledTests({
  api,
  options,
  canSet,
  canExport,
  resultsPath,
  viewer,
}: {
  /** Who is looking, for saying who set each test. */
  viewer: 'university' | 'college';
  api: ScheduleApi;
  options: ScheduleOptions;
  canSet: boolean;
  canExport: boolean;
  /** Where one schedule's results are. */
  resultsPath: (id: string) => string;
}) {
  const [rows, setRows] = useState<Schedule[] | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    api.list().then(setRows).catch((e) => setError(message(e, 'Could not load the schedules.')));
  }, []);

  async function remove(id: string) {
    try {
      await api.remove(id);
      setRows((r) => r?.filter((x) => x.id !== id) ?? null);
    } catch (e) {
      setError(message(e, 'Could not remove it.'));
    }
  }

  return (
    <>
      <div className="au-filters">
        {canSet && (
          <button type="button" className="gv-btn is-primary" onClick={() => setAdding(!adding)}>
            {adding ? 'Close' : 'Set a test for batches'}
          </button>
        )}
        {canExport && api.file && (
          <button type="button" className="gv-btn" onClick={() => api.file!().catch((e) => setError(message(e, 'Could not download it.')))}>
            Download Excel
          </button>
        )}
      </div>
      {adding && <ScheduleForm api={api} options={options} onDone={(r) => { setRows(r); setAdding(false); }} />}
      {error && <p className="gv-error">{error}</p>}
      {!rows && !error && <p className="gv-muted">Loading…</p>}
      {rows && rows.length === 0 && <div className="gv-empty">No test has been set for a batch yet.</div>}
      {rows && rows.length > 0 && (
        <div className="table-wrap">
          <table className="data-table mis-table">
            <thead>
              <tr>
                <th>Test</th>
                <th>Batch</th>
                <th>Window</th>
                <th className="num">Students</th>
                <th className="num">In time</th>
                <th className="num">Late</th>
                <th className="num">Started</th>
                <th className="num">Not started</th>
                <th className="num">Average</th>
                {canSet && <th />}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link to={resultsPath(r.id)} className="sa-link mis-link">
                      {r.test.title}
                    </Link>
                    <div className="gv-muted">
                      {r.test.stream} · {r.test.minutes} min
                      {r.setBy === 'COLLEGE' && viewer === 'university' ? ' · set by the placement cell' : ''}
                      {r.setBy === 'UNIVERSITY' && viewer === 'college' ? ' · set by the university' : ''}
                    </div>
                  </td>
                  <td>
                    {r.batch.name}
                    {r.batch.college && <div className="gv-muted">{r.batch.college}</div>}
                  </td>
                  <td>
                    <span className={`gv-pill ${STATE[r.state].tone}`}>{STATE[r.state].label}</span>
                    <div className="gv-muted">{day(r.opensAt)} – {day(r.closesAt)}</div>
                  </td>
                  <td className="num">{r.students}</td>
                  <td className="num"><b>{r.onTime}</b></td>
                  <td className="num">{r.late}</td>
                  <td className="num">{r.started}</td>
                  <td className="num">{r.notStarted}</td>
                  <td className="num">{pct(r.averagePercent)}</td>
                  {canSet && (
                    <td>
                      {r.mine !== false && (
                        <button type="button" className="sa-link mis-link" onClick={() => remove(r.id)}>Remove</button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

const inputDate = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function ScheduleForm({ api, options, onDone }: { api: ScheduleApi; options: ScheduleOptions; onDone: (rows: Schedule[]) => void }) {
  const [testId, setTestId] = useState(options.tests[0]?.id ?? '');
  const [collegeId, setCollegeId] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [opensAt, setOpensAt] = useState(() => inputDate(new Date()));
  const [closesAt, setClosesAt] = useState(() => inputDate(new Date(Date.now() + 7 * 86400_000)));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const batches = useMemo(() => options.batches.filter((b) => !collegeId || b.collegeId === collegeId), [options.batches, collegeId]);
  const students = options.batches.filter((b) => picked.has(b.id)).reduce((n, b) => n + b.students, 0);

  async function save() {
    setBusy(true);
    setError('');
    try {
      onDone(
        await api.set({
          testId,
          batchIds: [...picked],
          opensAt: new Date(opensAt).toISOString(),
          closesAt: new Date(closesAt).toISOString(),
          note: note.trim() || undefined,
        }),
      );
    } catch (e) {
      setError(message(e, 'Could not set it.'));
    } finally {
      setBusy(false);
    }
  }

  if (options.tests.length === 0) return <div className="gv-empty">There is no live mock test to set yet.</div>;

  return (
    <div className="mis-form">
      <label>
        Test
        <select value={testId} onChange={(e) => setTestId(e.target.value)}>
          {options.tests.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title} ({t.stream}, {t.minutes} min{t.proctored ? ', proctored' : ''})
            </option>
          ))}
        </select>
      </label>
      <div className="mis-row">
        <label>
          Opens
          <input type="datetime-local" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} />
        </label>
        <label>
          Closes
          <input type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
        </label>
      </div>
      <fieldset>
        <legend>
          Batches
          {options.colleges.length > 1 && (
          <select value={collegeId} onChange={(e) => setCollegeId(e.target.value)} aria-label="Show batches of">
            <option value="">All colleges</option>
            {options.colleges.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          )}
          <button type="button" className="sa-link mis-link" onClick={() => setPicked(new Set([...picked, ...batches.map((b) => b.id)]))}>Pick all shown</button>
          {picked.size > 0 && <button type="button" className="sa-link mis-link" onClick={() => setPicked(new Set())}>Clear</button>}
        </legend>
        {options.colleges
          .filter((c) => batches.some((b) => b.collegeId === c.id))
          .map((c) => (
            <div key={c.id} className="mis-college">
              {!collegeId && options.colleges.length > 1 && <p className="mis-college-name">{c.name}</p>}
        <div className="mis-batches">
          {batches.filter((b) => b.collegeId === c.id).map((b) => (
            <label key={b.id} className="mis-batch">
              <input
                type="checkbox"
                checked={picked.has(b.id)}
                onChange={(e) => {
                  const next = new Set(picked);
                  if (e.target.checked) next.add(b.id);
                  else next.delete(b.id);
                  setPicked(next);
                }}
              />
              {b.name} <span className="gv-muted">{b.students}</span>
            </label>
          ))}
        </div>
            </div>
          ))}
      </fieldset>
      <label>
        Note to students (optional)
        <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Ahead of the December drives" />
      </label>
      {error && <p className="gv-error">{error}</p>}
      <div>
        <button type="button" className="gv-btn is-primary" disabled={busy || picked.size === 0 || !testId} onClick={save}>
          {busy ? 'Setting…' : `Set for ${picked.size} batch${picked.size === 1 ? '' : 'es'} (${students} students)`}
        </button>
        <span className="gv-muted mis-note"> Each student is notified.</span>
      </div>
    </div>
  );
}


const STATUS: Record<ScheduleDetail['students'][number]['status'], { label: string; tone: string }> = {
  ON_TIME: { label: 'In time', tone: 'is-good' },
  LATE: { label: 'After it closed', tone: 'is-warn' },
  STARTED: { label: 'Started, not finished', tone: 'is-warn' },
  NOT_STARTED: { label: 'Not started', tone: '' },
};

/** One batch's results: what to teach next, then each student. */
export function ScheduleResults({ load, back, backLabel }: { load: () => Promise<ScheduleDetail>; back: string; backLabel: string }) {
  const [d, setD] = useState<ScheduleDetail | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    load().then(setD, (e) => setError(message(e, 'Could not load the results.')));
  }, [load]);

  return (
    <div className="mis-results">
      <Link to={back} className="sa-link mis-link">
        ← {backLabel}
      </Link>
      {error && <p className="gv-error">{error}</p>}
      {!d && !error && <p className="gv-muted">Loading…</p>}
      {d && (
        <>
          <header className="mis-results-head">
            <h1>{d.test.title}</h1>
            <p className="gv-muted">
              {d.batch.name} · {day(d.opensAt)} – {day(d.closesAt)} · {d.test.questions} questions, {d.test.minutes} min
            </p>
          </header>
          <div className="mis-results-grid">
            <section className="mis-card">
              <h2>Average in time</h2>
              <p className="mis-big">{pct(d.averagePercent)}</p>
              <p className="gv-muted">
                {d.students.filter((s) => s.status === 'ON_TIME').length} of {d.students.length} took it in time
              </p>
            </section>
            <section className="mis-card">
              <h2>By section, weakest first</h2>
              {d.sections.length === 0 ? (
                <p className="gv-muted">Nobody has finished it yet.</p>
              ) : (
                <ul className="mis-bars">
                  {d.sections.map((s) => (
                    <li key={s.name}>
                      <span>{s.name}</span>
                      <span className="mis-bar">
                        <i style={{ width: `${s.percent ?? 0}%` }} />
                      </span>
                      <b>{pct(s.percent)}</b>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          {d.hardest.length > 0 && (
            <section className="mis-card">
              <h2>Questions most got wrong</h2>
              <ol className="mis-hard">
                {d.hardest.map((q) => (
                  <li key={q.id}>
                    <span>{q.stem}</span>
                    <small className="gv-muted">
                      {q.section} · {q.right} of {q.answered} right ({pct(q.percent)})
                    </small>
                  </li>
                ))}
              </ol>
            </section>
          )}
          <div className="table-wrap">
            <table className="data-table mis-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Roll no.</th>
                  <th>Status</th>
                  <th className="num">Score</th>
                </tr>
              </thead>
              <tbody>
                {d.students.map((s) => (
                  <tr key={s.candidateId}>
                    <td>{s.name}</td>
                    <td>{s.rollNo ?? '—'}</td>
                    <td>
                      <span className={`gv-pill ${STATUS[s.status].tone}`}>{STATUS[s.status].label}</span>
                    </td>
                    <td className="num">{pct(s.percent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
