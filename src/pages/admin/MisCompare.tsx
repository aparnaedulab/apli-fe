import { useEffect, useState, type ReactNode } from 'react';
import { ApiError } from '../../api/client';
import { misApi, type Comparison, type MisOptions } from '../../api/mis';
import { CollegeOptions } from './Mis';

const MAX = 4;
const pct = (n: number | null) => (n === null ? '—' : `${n}%`);
const share = (part: number, whole: number) => (whole === 0 ? '—' : `${Math.round((part / whole) * 100)}%`);
const lakh = (n: number | null) => (n === null ? '—' : `₹${(n / 100000).toFixed(n >= 1000000 ? 0 : 1)} L`);

type Col = Pick<Comparison['colleges'][number], 'readiness' | 'placement' | 'interviews'> & { gaps?: Comparison['colleges'][number]['gaps'] };

/**
 * Colleges side by side: pick up to four and read them against the university
 * as a whole - measured readiness by area, placement results, interviews, and
 * the skills their roles ask for that fewest students have.
 */
export default function Compare({ options }: { options: MisOptions }) {
  const [picked, setPicked] = useState<string[]>(() => options.colleges.slice(0, 2).map((c) => c.id));
  const [data, setData] = useState<Comparison | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (picked.length === 0) return setData(null);
    setError('');
    misApi
      .compare(picked)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not compare them.'));
  }, [picked]);

  if (options.colleges.length < 2) return <div className="gv-empty">There is only one college here, so there is nothing to compare it with.</div>;
  const left = options.colleges.filter((c) => !picked.includes(c.id));
  const name = (id: string) => options.colleges.find((c) => c.id === id)?.name ?? '';
  const cols: { key: string; label: string; v: Col }[] = data
    ? [...data.colleges.map((c) => ({ key: c.id, label: c.name, v: c as Col })), { key: 'uni', label: 'Whole university', v: data.university }]
    : [];

  const row = (label: string, cell: (v: Col) => ReactNode, sub?: string) => (
    <tr key={label}>
      <th scope="row">
        {label}
        {sub && <div className="gv-muted">{sub}</div>}
      </th>
      {cols.map((c) => (
        <td key={c.key} className={`num${c.key === 'uni' ? ' cmp-uni' : ''}`}>
          {cell(c.v)}
        </td>
      ))}
    </tr>
  );
  const group = (title: string) => (
    <tr key={title} className="cmp-group">
      <th colSpan={cols.length + 1}>{title}</th>
    </tr>
  );

  return (
    <>
      <div className="au-filters cmp-pick">
        {picked.map((id) => (
          <span key={id} className="cmp-chip">
            {name(id)}
            <button type="button" aria-label={`Remove ${name(id)}`} onClick={() => setPicked((p) => p.filter((x) => x !== id))}>
              ×
            </button>
          </span>
        ))}
        {picked.length < MAX && left.length > 0 && (
          <select
            value=""
            aria-label="Add a college"
            onChange={(e) => e.target.value && setPicked((p) => [...p, e.target.value])}
          >
            <option value="">Add a college…</option>
            <CollegeOptions colleges={left} />
          </select>
        )}
        {picked.length >= MAX && <span className="gv-muted">Up to {MAX} at a time.</span>}
      </div>
      {error && <p className="gv-error">{error}</p>}
      {picked.length === 0 && <div className="gv-empty">Add a college to start.</div>}
      {picked.length > 0 && !data && !error && <p className="gv-muted">Loading…</p>}
      {data && (
        <div className="table-wrap">
          <table className="data-table mis-table cmp-table">
            <thead>
              <tr>
                <th />
                {cols.map((c) => (
                  <th key={c.key} className={`num${c.key === 'uni' ? ' cmp-uni' : ''}`}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {group('Readiness, measured')}
              {row('Students', (v) => v.readiness.students)}
              {row('Average readiness', (v) => pct(v.readiness.average), 'of students measured')}
              {row(`Ready (${data.readyAt}+)`, (v) => share(v.readiness.ready, v.readiness.students), 'of all students')}
              {row('Not measured yet', (v) => share(v.readiness.notMeasured, v.readiness.students))}
              {Object.entries(data.areaLabels).map(([k, label]) =>
                row(label, (v) => {
                  const a = v.readiness.areas[k as keyof typeof v.readiness.areas];
                  return a ? (
                    <>
                      {pct(a.average)}
                      <div className="gv-muted">{a.measured} measured</div>
                    </>
                  ) : (
                    '—'
                  );
                }),
              )}
              {group('Placement')}
              {row('Placed', (v) => pct(v.placement.placedPct), 'final placements, of the pool')}
              {row('In the pool', (v) => v.placement.pool)}
              {row('Median CTC', (v) => lakh(v.placement.medianCtc))}
              {row('Recruiters', (v) => v.placement.recruiters)}
              {row('Internships', (v) => v.placement.internships)}
              {group('Interviews')}
              {row('Interview rounds decided', (v) => v.interviews.sat)}
              {row('Cleared', (v) => pct(v.interviews.clearedPct), 'of interview rounds decided')}
              {row('Practised mock interviews', (v) => pct(v.interviews.practisedPct), 'students, at least one')}
              {group('Skills their roles ask for that fewest students have')}
              <tr>
                <th scope="row">Biggest gaps</th>
                {cols.map((c) => (
                  <td key={c.key} className={c.key === 'uni' ? 'cmp-uni' : ''}>
                    {c.v.gaps && c.v.gaps.length > 0 ? (
                      <ul className="cmp-gaps">
                        {c.v.gaps.map((g) => (
                          <li key={g.skill}>
                            <b>{g.skill}</b>
                            <span className="gv-muted">
                              {' '}
                              asked by {g.demandPct}%, has {pct(g.coveragePct)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="gv-muted">No roles to read yet</span>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="gv-muted mis-note">
        Counts and averages only - no student is named here. Readiness counts members of each college’s batches; placement
        follows the same pool as the Placement report.
      </p>
    </>
  );
}
