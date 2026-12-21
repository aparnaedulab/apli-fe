import { useEffect, useState } from 'react';
import CampusLayout from './CampusLayout';
import { ApiError } from '../../api/client';
import { campusReadyApi, type AreaKey, type Band, type CampusReadyOptions, type CollegeDepartments } from '../../api/mis';
import { departmentRows, GroupTable } from '../admin/Mis';
import { BAND, ReadyResults, type ReadyData } from '../../components/ReadyResults';
import Engagement from './Engagement';
import '../shared/Grievances.css';

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Who among the college's students is ready for a company or a drive: everyone
 * eligible counted by how ready they are, and named where they chose to share
 * their readiness with the college.
 */
export default function WhoIsReady() {
  const [options, setOptions] = useState<CampusReadyOptions | null>(null);
  const [by, setBy] = useState<'company' | 'drive' | 'department' | 'engagement'>('company');
  const [id, setId] = useState('');
  const [band, setBand] = useState<Band | ''>('');
  const [data, setData] = useState<(ReadyData & { roles?: string[] }) | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    campusReadyApi
      .options()
      .then((o) => {
        setOptions(o);
        if (o.companies.length === 0 && o.drives.length > 0) setBy('drive');
      })
      .catch((e) => setError(message(e, 'Could not load this page.')));
  }, []);

  const list = by === 'company' ? (options?.companies ?? []) : by === 'drive' ? (options?.drives ?? []) : [];
  useEffect(() => {
    setId(list[0]?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [by, options]);

  useEffect(() => {
    // Only an id from the list shown: switching tabs must not ask for a company as a drive.
    if (!id || !list.some((x) => x.id === id)) return;
    setData(null);
    setError('');
    if (by === 'department' || by === 'engagement') return;
    (by === 'company' ? campusReadyApi.company(id) : campusReadyApi.drive(id))
      .then(setData)
      .catch((e) => setError(message(e, 'Could not load it.')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [by, id]);

  return (
    <CampusLayout>
      <header className="page-head">
        <div>
          <p className="eyebrow">Readiness</p>
          <h1>Who is ready</h1>
          <p className="page-lede">
            Pick a company or a drive. Every student eligible for its roles is counted by how ready they are for what its rounds
            test, measured from tests, practice and discussions. You see names only for students who chose to share their readiness
            with you. By department shows the same measure for each course and branch, as counts and averages. Practice and readiness sets how much students practise beside how ready they are, to spot who needs help.
          </p>
        </div>
      </header>
      <div className="gv">
        <div className="gv-tabs" role="tablist">
          {(['company', 'drive', 'department', 'engagement'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={by === k}
              className={by === k ? 'is-on' : ''}
              onClick={() => {
                setData(null);
                setBy(k);
              }}
            >
              {k === 'company' ? 'For a company' : k === 'drive' ? 'For a drive' : k === 'department' ? 'By department' : 'Practice and readiness'}
            </button>
          ))}
        </div>
        {error && <p className="gv-error">{error}</p>}
        {by === 'department' && <Departments />}
        {by === 'engagement' && <Engagement />}
        {(by === 'company' || by === 'drive') && options && list.length === 0 && (
          <div className="gv-empty">
            {by === 'company' ? 'No company has roles open to your students yet.' : 'No campus drive has been set up yet.'}
          </div>
        )}
        {list.length > 0 && (
          <div className="au-filters">
            <select value={id} onChange={(e) => setId(e.target.value)} aria-label={by === 'company' ? 'Company' : 'Drive'}>
              {by === 'company'
                ? options!.companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.roles} role{c.roles === 1 ? '' : 's'}
                    </option>
                  ))
                : options!.drives.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.company} – {d.title}
                      {d.scheduledAt ? ` · ${day(d.scheduledAt)}` : ''}
                    </option>
                  ))}
            </select>
            <select value={band} onChange={(e) => setBand(e.target.value as Band | '')} aria-label="Readiness">
              <option value="">Everyone eligible</option>
              {(Object.keys(BAND) as Band[]).map((b) => (
                <option key={b} value={b}>
                  {BAND[b].label}
                </option>
              ))}
            </select>
          </div>
        )}
        {id && !data && !error && <p className="gv-muted">Loading…</p>}
        {(by === 'company' || by === 'drive') && data && (
          <>
            {data.roles && <p className="gv-muted mis-note">Roles: {data.roles.join(', ')}</p>}
            <ReadyResults data={data} band={band} what={by} />
          </>
        )}
      </div>
    </CampusLayout>
  );
}

/** Measured readiness for the college's students by course and branch, then by batch. Counts and averages only. */
function Departments() {
  const [data, setData] = useState<CollegeDepartments | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    campusReadyApi
      .departments()
      .then(setData)
      .catch((e) => setError(message(e, 'Could not load it.')));
  }, []);
  if (error) return <p className="gv-error">{error}</p>;
  if (!data) return <p className="gv-muted">Loading…</p>;
  const areas = Object.keys(data.areaLabels) as AreaKey[];
  return (
    <>
      <p className="gv-muted mis-note">
        {data.total.students} students, {data.total.measured} measured. Average readiness{' '}
        <b>{data.total.average === null ? '—' : `${data.total.average}%`}</b>. A student counts as measured once at least two areas
        have enough behind them. No student is named here.
      </p>
      <GroupTable title="By course and branch" first="Course and branch" rows={departmentRows(data.departments)} areas={areas} labels={data.areaLabels} />
      <GroupTable
        title="By batch"
        first="Batch"
        rows={data.batches.map((b) => ({ key: b.id, label: b.name, sub: b.graduationYear ? `graduating ${b.graduationYear}` : undefined, g: b }))}
        areas={areas}
        labels={data.areaLabels}
      />
    </>
  );
}
