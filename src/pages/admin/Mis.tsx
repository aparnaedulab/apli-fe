import { useEffect, useMemo, useState } from 'react';
import AdminLayout from './AdminLayout';
import { ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { misApi, type AreaKey, type Band, type DriveReadiness, type MisOptions, type ReadinessGroup, type ReadinessReport, type Schedule } from '../../api/mis';
import '../shared/Grievances.css';
import './Mis.css';

/**
 * The MIS console: readiness by college and batch, tests set for a batch and
 * who took them, and who is ready for a campus drive - each downloadable.
 */

type Tab = 'readiness' | 'tests' | 'drive';
const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const pct = (n: number | null) => (n === null ? '—' : `${n}%`);
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Mis() {
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>('readiness');
  const [options, setOptions] = useState<MisOptions | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    misApi
      .options()
      .then(setOptions)
      .catch((e) => setError(message(e, 'Could not load the console.')));
  }, []);

  const tabs: { key: Tab; label: string }[] = [
    { key: 'readiness', label: 'Readiness' },
    { key: 'tests', label: 'Scheduled tests' },
    ...(can('student:read') ? [{ key: 'drive' as Tab, label: 'Ready for a drive' }] : []),
  ];

  return (
    <AdminLayout>
      <header className="page-head">
        <div>
          <p className="eyebrow">Reports</p>
          <h1>MIS console</h1>
          <p className="page-lede">
            How ready your students are, by college and batch; tests set for a batch and who took them; and who is ready
            for each campus drive. Readiness is measured from tests, practice and discussions - never self-reported.
          </p>
        </div>
      </header>
      <div className="gv">
        <div className="gv-tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'is-on' : ''} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        {error && <p className="gv-error">{error}</p>}
        {options && tab === 'readiness' && <Readiness options={options} canExport={can('report:export')} />}
        {options && tab === 'tests' && <Tests options={options} canSet={can('mocktest:write')} canExport={can('report:export')} />}
        {options && tab === 'drive' && <Drive options={options} canExport={can('report:export')} />}
      </div>
    </AdminLayout>
  );
}

/* --- readiness ------------------------------------------------------------- */

function Readiness({ options, canExport }: { options: MisOptions; canExport: boolean }) {
  const [collegeId, setCollegeId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [data, setData] = useState<ReadinessReport | null>(null);
  const [error, setError] = useState('');
  const batches = options.batches.filter((b) => !collegeId || b.collegeId === collegeId);

  useEffect(() => {
    setData(null);
    misApi
      .readiness({ collegeId, batchId })
      .then(setData)
      .catch((e) => setError(message(e, 'Could not load readiness.')));
  }, [collegeId, batchId]);

  const areas = data ? (Object.keys(data.areaLabels) as AreaKey[]) : [];

  return (
    <>
      <div className="au-filters">
        <select value={collegeId} onChange={(e) => { setCollegeId(e.target.value); setBatchId(''); }} aria-label="College">
          <option value="">All colleges</option>
          {options.colleges.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select value={batchId} onChange={(e) => setBatchId(e.target.value)} aria-label="Batch">
          <option value="">All batches</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        {canExport && (
          <button type="button" className="gv-btn" onClick={() => misApi.readinessFile({ collegeId, batchId }).catch((e) => setError(message(e, 'Could not download it.')))}>
            Download Excel
          </button>
        )}
      </div>
      {error && <p className="gv-error">{error}</p>}
      {!data && !error && <p className="gv-muted">Loading…</p>}
      {data && (
        <>
          <div className="gv-stats">
            <Stat label="Students" value={data.total.students} />
            <Stat label={`Ready (${data.readyAt}+)`} value={data.total.ready} />
            <Stat label={`Nearly (${data.nearlyAt}–${data.readyAt - 1})`} value={data.total.nearly} />
            <Stat label="Not yet" value={data.total.notYet} />
            <Stat label="Not measured yet" value={data.total.notMeasured} />
          </div>
          <p className="gv-muted mis-note">
            A student is measured once at least two areas have enough behind them. Average readiness:{' '}
            <b>{pct(data.total.average)}</b> across {data.total.measured} measured students.
          </p>
          {!batchId && data.colleges.length > 1 && (
            <GroupTable title="By college" first="College" rows={data.colleges.map((c) => ({ key: c.id, label: c.name, g: c }))} areas={areas} labels={data.areaLabels} />
          )}
          {!collegeId && data.colleges.length > 1 ? (
            <p className="gv-muted mis-note">Pick a college above to see its batches.</p>
          ) : (
          <GroupTable
            title="By batch"
            first="Batch"
            rows={data.batches.map((b) => ({ key: b.id, label: b.name, sub: [b.college, b.graduationYear ? `graduating ${b.graduationYear}` : null].filter(Boolean).join(' · '), g: b }))}
            areas={areas}
            labels={data.areaLabels}
          />
          )}
        </>
      )}
    </>
  );
}

function GroupTable({
  title,
  first,
  rows,
  areas,
  labels,
}: {
  title: string;
  first: string;
  rows: { key: string; label: string; sub?: string; g: ReadinessGroup }[];
  areas: AreaKey[];
  labels: Record<AreaKey, string>;
}) {
  if (rows.length === 0) return <div className="gv-empty">No batches here yet.</div>;
  return (
    <section>
      <h2 className="mis-h2">{title}</h2>
      <div className="table-wrap">
        <table className="data-table mis-table">
          <thead>
            <tr>
              <th>{first}</th>
              <th className="num">Students</th>
              <th className="num">Ready</th>
              <th className="num">Nearly</th>
              <th className="num">Not yet</th>
              <th className="num">Not measured</th>
              <th className="num">Average</th>
              {areas.map((a) => (
                <th key={a} className="num">{labels[a]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>
                  {r.label}
                  {r.sub && <div className="gv-muted">{r.sub}</div>}
                </td>
                <td className="num">{r.g.students}</td>
                <td className="num">{r.g.ready}</td>
                <td className="num">{r.g.nearly}</td>
                <td className="num">{r.g.notYet}</td>
                <td className="num">{r.g.notMeasured}</td>
                <td className="num"><b>{pct(r.g.average)}</b></td>
                {areas.map((a) => (
                  <td key={a} className="num" title={`${r.g.areas[a].measured} measured`}>{pct(r.g.areas[a].average)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* --- scheduled tests -------------------------------------------------------- */

const STATE: Record<Schedule['state'], { label: string; tone: string }> = {
  UPCOMING: { label: 'Upcoming', tone: 'is-warn' },
  OPEN: { label: 'Open', tone: 'is-good' },
  CLOSED: { label: 'Closed', tone: '' },
};

function Tests({ options, canSet, canExport }: { options: MisOptions; canSet: boolean; canExport: boolean }) {
  const [rows, setRows] = useState<Schedule[] | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    misApi.schedules().then(setRows).catch((e) => setError(message(e, 'Could not load the schedules.')));
  }, []);

  async function remove(id: string) {
    try {
      await misApi.unschedule(id);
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
        {canExport && (
          <button type="button" className="gv-btn" onClick={() => misApi.schedulesFile().catch((e) => setError(message(e, 'Could not download it.')))}>
            Download Excel
          </button>
        )}
      </div>
      {adding && <ScheduleForm options={options} onDone={(r) => { setRows(r); setAdding(false); }} />}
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
                    {r.test.title}
                    <div className="gv-muted">{r.test.stream} · {r.test.minutes} min</div>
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
                      <button type="button" className="sa-link mis-link" onClick={() => remove(r.id)}>Remove</button>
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

function ScheduleForm({ options, onDone }: { options: MisOptions; onDone: (rows: Schedule[]) => void }) {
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
        await misApi.schedule({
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
          <select value={collegeId} onChange={(e) => setCollegeId(e.target.value)} aria-label="Show batches of">
            <option value="">All colleges</option>
            {options.colleges.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <button type="button" className="sa-link mis-link" onClick={() => setPicked(new Set([...picked, ...batches.map((b) => b.id)]))}>Pick all shown</button>
          {picked.size > 0 && <button type="button" className="sa-link mis-link" onClick={() => setPicked(new Set())}>Clear</button>}
        </legend>
        {options.colleges
          .filter((c) => batches.some((b) => b.collegeId === c.id))
          .map((c) => (
            <div key={c.id} className="mis-college">
              {!collegeId && <p className="mis-college-name">{c.name}</p>}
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

/* --- ready for a drive --------------------------------------------------- */

const BAND: Record<Band, { label: string; tone: string }> = {
  READY: { label: 'Ready', tone: 'is-good' },
  NEARLY: { label: 'Nearly', tone: 'is-warn' },
  NOT_YET: { label: 'Not yet', tone: 'is-bad' },
  NOT_MEASURED: { label: 'Not measured', tone: '' },
};

const ROUND: Record<string, string> = {
  MCQ_TEST: 'Online test',
  ASSIGNMENT: 'Assignment',
  WORK_SIMULATION: 'Work simulation',
  VIDEO_INTERVIEW: 'Recorded interview',
  LIVE_INTERVIEW: 'Live interview',
  GROUP_DISCUSSION: 'Group discussion',
  RESUME_SCREEN: 'Resume screen',
};

function Drive({ options, canExport }: { options: MisOptions; canExport: boolean }) {
  const [id, setId] = useState(options.drives[0]?.id ?? '');
  const [band, setBand] = useState<Band | ''>('');
  const [data, setData] = useState<DriveReadiness | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    setData(null);
    setError('');
    misApi.drive(id).then(setData).catch((e) => setError(message(e, 'Could not load the drive.')));
  }, [id]);

  if (options.drives.length === 0) return <div className="gv-empty">No campus drive has been set up yet.</div>;
  const shown = data?.students.filter((s) => !band || s.band === band) ?? [];

  return (
    <>
      <div className="au-filters">
        <select value={id} onChange={(e) => setId(e.target.value)} aria-label="Drive">
          {options.drives.map((d) => (
            <option key={d.id} value={d.id}>
              {d.company} – {d.title} · {d.college}
              {d.scheduledAt ? ` · ${day(d.scheduledAt)}` : ''}
            </option>
          ))}
        </select>
        <select value={band} onChange={(e) => setBand(e.target.value as Band | '')} aria-label="Readiness">
          <option value="">Everyone eligible</option>
          {(Object.keys(BAND) as Band[]).map((b) => (
            <option key={b} value={b}>{BAND[b].label}</option>
          ))}
        </select>
        {canExport && id && (
          <button type="button" className="gv-btn" onClick={() => misApi.driveFile(id).catch((e) => setError(message(e, 'Could not download it.')))}>
            Download Excel
          </button>
        )}
      </div>
      {error && <p className="gv-error">{error}</p>}
      {!data && !error && <p className="gv-muted">Loading…</p>}
      {data && (
        <>
          <div className="gv-stats">
            <Stat label="In the season" value={data.inSeason} />
            <Stat label="Eligible" value={data.eligible} />
            <Stat label="Ready" value={data.ready} />
            <Stat label="Nearly" value={data.nearly} />
            <Stat label="Not yet / not measured" value={data.notYet + data.notMeasured} />
            <Stat label="Shared by name" value={data.shared} />
          </div>
          <p className="gv-muted mis-note">
            {data.note ??
              `Readiness here is for what this drive tests${data.tests.length ? `: ${data.tests.map((t) => ROUND[t] ?? t).join(', ')}` : ''}${data.skills.length ? `, and the skills its roles ask for` : ''}. Eligible means clearing at least one role's criteria.`}
          </p>
          {data.notShared > 0 && (
            <p className="gv-muted mis-note">
              {data.notShared} eligible student{data.notShared === 1 ? ' has' : 's have'} not chosen to share their readiness, so{' '}
              they are in the counts above but not named below. Students switch this on
              from their Prepare or Progress page.
            </p>
          )}
          {shown.length === 0 ? (
            <div className="gv-empty">{data.students.length === 0 && data.eligible > 0 ? 'No eligible student has shared their readiness yet.' : 'Nobody here.'}</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table mis-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Batch</th>
                    <th className="num">For this drive</th>
                    <th className="num">Overall</th>
                    <th>Not measured yet</th>
                    <th>Skills missing</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((s) => (
                    <tr key={s.candidateId}>
                      <td>
                        {s.name}
                        <div className="gv-muted">
                          {[s.rollNo, s.branch].filter(Boolean).join(' · ')}
                          {!s.verified && ' · record not verified'}
                        </div>
                      </td>
                      <td>{s.batch}</td>
                      <td className="num">
                        <span className={`gv-pill ${BAND[s.band].tone}`}>{s.score === null ? BAND[s.band].label : `${s.score}%`}</span>
                      </td>
                      <td className="num">{pct(s.overall)}</td>
                      <td className="gv-muted">{s.unmeasured.join(', ') || '—'}</td>
                      <td className="gv-muted">{s.missingSkills.join(', ') || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="gv-stat">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}
