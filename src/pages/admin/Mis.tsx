import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminLayout from './AdminLayout';
import { ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { ScheduledTests, ScheduleResults } from '../../components/ScheduledTests';
import { BAND, ReadyResults } from '../../components/ReadyResults';
import Compare from './MisCompare';
import Targets from './MisTargets';
import { useParams } from 'react-router-dom';
import { misApi, misScheduleApi, type AreaKey, type Band, type DriveReadiness, type MisOptions, type ReadinessGroup, type ReadinessDepartment, type ReadinessReport } from '../../api/mis';
import '../shared/Grievances.css';
import './Mis.css';

/**
 * The MIS console: readiness by college and batch, tests set for a batch and
 * who took them, and who is ready for a campus drive - each downloadable.
 */

type Tab = 'readiness' | 'compare' | 'targets' | 'tests' | 'drive';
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
    { key: 'compare', label: 'Compare colleges' },
    { key: 'targets', label: 'Targets' },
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
            How ready your students are, by college, department and batch; colleges side by side; tests set for a batch
            and who took them; and who is ready for each campus drive. Readiness is measured from tests, practice and discussions - never self-reported.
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
        {options && tab === 'compare' && <Compare options={options} />}
        {tab === 'targets' && <Targets canEdit={can('college:write')} />}
        {options && tab === 'readiness' && <Readiness options={options} canExport={can('report:export')} />}
        {options && tab === 'tests' && (
          <ScheduledTests viewer="university" api={misScheduleApi} options={options} canSet={can('mocktest:write')} canExport={can('report:export')} resultsPath={(id) => `/admin/mis/tests/${id}`} />
        )}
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
          <CollegeOptions colleges={options.colleges} />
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
            <>
              {data.colleges.some((c) => c.unit) && (
                <GroupTable
                  title="University departments"
                  first="Department"
                  rows={data.colleges.filter((c) => c.unit).map((c) => ({ key: c.id, label: c.name, g: c }))}
                  areas={areas}
                  labels={data.areaLabels}
                />
              )}
              <GroupTable
                title={data.colleges.some((c) => c.unit) ? 'Affiliated colleges' : 'By college'}
                first="College"
                rows={data.colleges.filter((c) => !c.unit).map((c) => ({ key: c.id, label: c.name, g: c }))}
                areas={areas}
                labels={data.areaLabels}
              />
            </>
          )}
          <GroupTable title="By course and branch" first="Course and branch" rows={departmentRows(data.departments)} areas={areas} labels={data.areaLabels} />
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

/** Department rows for a GroupTable: a course and its branch, as students filled them in. */
export function departmentRows(departments: ReadinessDepartment[]) {
  return departments.map((d) => ({
    key: `${d.course ?? ''}|${d.branch ?? ''}`,
    label: d.course ? [d.course, d.branch].filter(Boolean).join(' – ') : 'Course not filled in',
    g: d,
  }));
}

export function GroupTable({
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
  if (rows.length === 0) return <div className="gv-empty">Nobody here yet.</div>;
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

/* --- ready for a drive --------------------------------------------------- */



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
      {data && <ReadyResults data={data} band={band} what="drive" />}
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

/** One scheduled test's results for a batch, from the MIS console. */
export function MisTestResults() {
  const { id = '' } = useParams();
  const load = useCallback(() => misScheduleApi.detail(id), [id]);
  return (
    <AdminLayout>
      <ScheduleResults load={load} back="/admin/mis" backLabel="MIS console" />
    </AdminLayout>
  );
}

/** College choices, the university's own departments in a group of their own. */
export function CollegeOptions({ colleges }: { colleges: MisOptions['colleges'] }) {
  const units = colleges.filter((c) => c.unit);
  const opts = (list: MisOptions['colleges']) => list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>);
  if (units.length === 0) return <>{opts(colleges)}</>;
  return (
    <>
      <optgroup label="University departments">{opts(units)}</optgroup>
      <optgroup label="Affiliated colleges">{opts(colleges.filter((c) => !c.unit))}</optgroup>
    </>
  );
}
