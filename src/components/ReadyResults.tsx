import type { Band, DriveReadiness } from '../api/mis';
import '../pages/admin/Mis.css';
import '../pages/shared/Grievances.css';

/** Who is ready for a drive or a company: counts for everyone, names for those who chose to share. */

export const BAND: Record<Band, { label: string; tone: string }> = {
  READY: { label: 'Ready', tone: 'is-good' },
  NEARLY: { label: 'Nearly', tone: 'is-warn' },
  NOT_YET: { label: 'Not yet', tone: 'is-bad' },
  NOT_MEASURED: { label: 'Not measured', tone: '' },
};

export const ROUND: Record<string, string> = {
  MCQ_TEST: 'Online test',
  ASSIGNMENT: 'Assignment',
  WORK_SIMULATION: 'Work simulation',
  VIDEO_INTERVIEW: 'Recorded interview',
  LIVE_INTERVIEW: 'Live interview',
  GROUP_DISCUSSION: 'Group discussion',
  RESUME_SCREEN: 'Resume screen',
};

const pct = (n: number | null) => (n === null ? '—' : `${n}%`);

export type ReadyData = Omit<DriveReadiness, 'drive'>;

export function ReadyResults({ data, band, what }: { data: ReadyData; band: Band | ''; what: 'drive' | 'company' }) {
  const shown = data.students.filter((s) => !band || s.band === band);
  return (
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
              `Readiness here is for what ${what === 'drive' ? 'this drive tests' : 'its roles test'}${data.tests.length ? `: ${data.tests.map((t) => ROUND[t] ?? t).join(', ')}` : ''}${data.skills.length ? `, and the skills its roles ask for` : ''}. Eligible means clearing at least one role's criteria.`}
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
                    <th className="num">{what === 'drive' ? 'For this drive' : 'For this company'}</th>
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
