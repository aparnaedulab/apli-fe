import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { applicantApi, type ApplicantRow } from '../../api/applications';
import { companyAppApi, type StudentWorkLine } from '../../api/companyApp';
import { companyInviteApi, INVITE_STATUS, type CompanyInvite } from '../../api/interviewInvites';
import { jobApi, type JobDetail } from '../../api/jobs';
import Frame from './Frame';
import { useAccess } from './access';
import Applicant from './Applicant';
import JobPulse from './JobPulse';
import { jobTypeText, STAGE } from './people';

const msg = (e: unknown, fb: string) => (e instanceof ApiError ? e.message : fb);
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** The stages the list of jobs counts, by the same rule, so a number there opens as many people here. */
const IN = {
  new: ['APPLIED', 'UNDER_REVIEW'],
  interviewing: ['SHORTLISTED', 'IN_ROUND', 'WAITLISTED'],
  offered: ['OFFERED'],
  hired: ['ACCEPTED', 'HIRED'],
  closed: ['REJECTED', 'WITHDRAWN', 'DECLINED'],
};
type Filter = 'all' | 'work' | keyof typeof IN;
const FILTERS: Filter[] = ['all', 'new', 'work', 'interviewing', 'offered', 'hired', 'closed'];

const SORTS = { match: 'Best match first', cgpa: 'Highest marks first', newest: 'Newest first', oldest: 'Applied first' };
type Sort = keyof typeof SORTS;

/**
 * Everyone who applied for one job, the best match first, and beside them
 * the one being read: how they measure up to what the job asked, the work
 * they did, their background, and what to do about them. Deciding on one
 * opens the next.
 */
export default function JobApplicants() {
  const { sees, edits } = useAccess();
  const { id = '' } = useParams();
  const [rows, setRows] = useState<ApplicantRow[] | null>(null);
  const [invites, setInvites] = useState<CompanyInvite[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // The stage lives in the address, so the list of jobs can link to one.
  const [params, setParams] = useSearchParams();
  const show = params.get('show') as Filter | null;
  const filter: Filter = show && FILTERS.includes(show) ? show : 'all';
  const setFilter = (f: Filter) => setParams(f === 'all' ? {} : { show: f }, { replace: true });
  const who = params.get('who');
  const [sort, setSort] = useState<Sort>('match');
  /** What the last decision did. Gone once they look at somebody else. */
  const [said, setSaid] = useState<string | null>(null);
  const pick = (rowId: string | null) => {
    setSaid(null);
    setParams({ ...(filter === 'all' ? {} : { show: filter }), ...(rowId ? { who: rowId } : {}) }, { replace: true });
  };
  const [q, setQ] = useState('');
  const [job, setJob] = useState<JobDetail | null>(null);
  const [work, setWork] = useState<StudentWorkLine[]>([]);
  const [closing, setClosing] = useState(false);
  const seesWork = sees('work');

  const load = useCallback(() => {
    applicantApi
      .list({ jobId: id, sort: 'match' })
      .then(setRows)
      .catch((e) => setError(msg(e, 'Could not load the applicants.')));
    companyInviteApi
      .list()
      .then(setInvites)
      .catch(() => setInvites([]));
  }, [id]);

  useEffect(load, [load]);

  useEffect(() => {
    jobApi
      .get(id)
      .then((r) => setJob(r.job))
      .catch(() => setJob(null));
    if (seesWork) companyAppApi.studentWork().then(setWork).catch(() => setWork([]));
  }, [id, seesWork]);

  async function closeJob() {
    setBusy('job');
    setError(null);
    try {
      await jobApi.close(id);
      setJob((j) => j && { ...j, status: 'CLOSED' });
      setClosing(false);
    } catch (e) {
      setError(msg(e, 'Could not close this job.'));
    } finally {
      setBusy(null);
    }
  }

  const title = job?.title ?? rows?.[0]?.jobTitle ?? 'Applicants';
  const workOf = (r: ApplicantRow) => work.filter((w) => w.candidateId === r.candidateId);
  const inviteOf = (r: ApplicantRow) =>
    invites.find((v) => v.candidate.id === r.candidateId && v.role === r.jobTitle && v.status !== 'WITHDRAWN');

  /** Where they stand: the interview says more than the application while one is running. */
  const stateOf = (r: ApplicantRow) => {
    const inv = inviteOf(r);
    return inv && IN.interviewing.includes(r.status) ? INVITE_STATUS[inv.status] : STAGE[r.status];
  };
  const inFilter = (r: ApplicantRow, f: Filter) => (f === 'all' ? true : f === 'work' ? workOf(r).length > 0 : IN[f].includes(r.status));
  const count = (f: Filter) => (rows ?? []).filter((r) => inFilter(r, f)).length;

  const sorted = [...(rows ?? [])].sort((a, b) =>
    sort === 'cgpa'
      ? Number(b.cgpa ?? -1) - Number(a.cgpa ?? -1)
      : sort === 'match'
        ? 0 // The server's order: skills asked for, your preferred mark, then marks.
        : (sort === 'newest' ? -1 : 1) * a.appliedAt.localeCompare(b.appliedAt),
  );
  const shown = sorted.filter((r) => {
    if (q.trim() && !`${r.name} ${r.collegeName ?? ''} ${r.email}`.toLowerCase().includes(q.trim().toLowerCase())) return false;
    return inFilter(r, filter);
  });

  // Whoever was decided on may have left this list: the one who took their place is next.
  const at = useRef(0);
  const found = shown.findIndex((r) => r.id === who);
  if (found >= 0) at.current = found;
  const index = found >= 0 ? found : who ? Math.min(at.current, shown.length - 1) : 0;
  const item = shown[index];

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <Link to="/company/jobs" className="sa-link is-small">
            <span aria-hidden="true">←</span> All jobs
          </Link>
          <div className="cst-head">
            <div>
              <h1>{title}</h1>
              {job && (
                <p className="sa-lede">
                  {[
                    job.status === 'PUBLISHED' ? 'Published' : job.status === 'CLOSED' ? 'Closed' : 'Draft',
                    jobTypeText(job.jobType),
                    job.location,
                    job.status === 'PUBLISHED' && `open until ${day(job.deadline)}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
            <div className="cst-actions">
              <Link to={`/company/jobs/${id}`} className="sa-btn is-ghost is-small">
                {job?.status === 'DRAFT' ? 'Edit the job' : 'Job details'}
              </Link>
              {job?.status === 'PUBLISHED' && edits('jobs') && !closing && (
                <button type="button" className="sa-btn is-ghost is-small" onClick={() => setClosing(true)}>
                  Close this job
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="sa-wrap sa-body">
        {error && <p className="sa-alert">{error}</p>}
        {closing && (
          <div className="ja-close" role="alertdialog" aria-label="Close this job">
            <p>
              <b>Close this job?</b> No one else can apply, and you cannot open it again. Students who already applied stay
              here.
            </p>
            <div className="cst-actions">
              <button type="button" className="sa-quiet" disabled={busy === 'job'} onClick={() => setClosing(false)}>
                Keep it open
              </button>
              <button type="button" className="sa-btn" disabled={busy === 'job'} onClick={() => void closeJob()}>
                {busy === 'job' ? 'Closing…' : 'Yes, close it'}
              </button>
            </div>
          </div>
        )}
        {!rows && !error && <p className="sa-loading">Loading…</p>}

        {rows && job && job.status !== 'DRAFT' && <JobPulse job={job} rows={rows} />}
        {rows && (
          <>
            <div className="ja-bar">
              <div className="jb-seg" role="tablist" aria-label="Applicants">
                {(
                  [
                    ['all', 'All'],
                    ['new', 'New'],
                    ...(seesWork ? [['work', 'Did your simulation']] : []),
                    ['interviewing', 'Interviewing'],
                    ['offered', 'Offered'],
                    ['hired', 'Hired'],
                    ['closed', 'Not shortlisted'],
                  ] as [Filter, string][]
                ).map(([k, label]) => (
                  <button key={k} type="button" role="tab" aria-selected={filter === k} className={filter === k ? 'is-on' : ''} onClick={() => setFilter(k)}>
                    {label} <span>{count(k)}</span>
                  </button>
                ))}
              </div>
            </div>

            <p className={said ? 'jl-said' : ''} role="status">
              {said}
            </p>

            {shown.length === 0 && !q.trim() ? (
              <p className="sa-empty">
                {rows.length === 0
                  ? 'No one has applied yet. Applications appear here as students apply.'
                  : filter === 'new'
                    ? 'You have decided on everyone who applied.'
                    : 'No one in this list.'}
              </p>
            ) : (
              <div className={`wd ${who && item ? 'is-reading' : ''}`}>
                <div className="wd-side">
                  <input className="jb-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a name or college" aria-label="Search applicants" />
                  <select className="wd-sim" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Order">
                    {Object.entries(SORTS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                  {shown.length === 0 && <p className="wd-count">No one matches that.</p>}
                  <ul className="wd-list">
                    {shown.map((r) => {
                      const st = stateOf(r);
                      const done = workOf(r).find((w) => w.total !== null) ?? workOf(r)[0];
                      return (
                        <li key={r.id}>
                          <button type="button" aria-pressed={item?.id === r.id} className={item?.id === r.id ? 'is-on' : ''} onClick={() => pick(r.id)}>
                            <span className="ap-top">
                              <b>{r.name}</b>
                              {filter !== 'new' && <span className={`sa-status ${st.tone}`}>{st.label}</span>}
                            </span>
                            <span>{[r.course && `${r.course}${r.specialisation ? ` ${r.specialisation}` : ''}`, r.collegeName].filter(Boolean).join(' · ') || 'College not given'}</span>
                            <span className="ap-why">
                              {r.cgpa && <i className={r.beatsPreferred ? 'is-good' : ''}>{Number(r.cgpa).toFixed(2)} CGPA</i>}
                              {r.skillsAsked > 0 && (
                                <i className={r.skillsAskedHeld === r.skillsAsked ? 'is-good' : ''}>
                                  {r.skillsAskedHeld} of {r.skillsAsked} skills
                                </i>
                              )}
                              {done && <i>{done.total !== null ? `Simulation ${done.score}/${done.total}` : 'Did a simulation'}</i>}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <section className="wd-pane" aria-label="The applicant">
                  {item && (
                    <Applicant
                      key={item.id}
                      row={item}
                      job={job}
                      everyone={rows}
                      invite={inviteOf(item)}
                      state={stateOf(item)}
                      place={{ index, total: shown.length }}
                      onMove={(step) => pick(shown[index + step]?.id ?? null)}
                      onBack={() => pick(null)}
                      onDecided={(text) => {
                        // Held in the address, so the next one opens even if this one leaves the list.
                        pick(item.id);
                        setSaid(text);
                        load();
                      }}
                    />
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </div>
    </Frame>
  );
}
