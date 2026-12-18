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
import ApplicantFilters, { chipsOf, courseOf, NO_FILTERS, passes, type Filters } from './ApplicantFilters';
import BulkBar from './BulkBar';
import { ChooseAll } from './Many';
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

const SORTS = { match: 'Best match first', cgpa: 'Highest marks first', newest: 'Newest first', oldest: 'Applied first', name: 'By name' };

/** Three ways to see the same people: one at a time beside the list, by stage, or as a table. */
type View = 'list' | 'board' | 'table';
const VIEWS: [View, string][] = [
  ['list', 'List'],
  ['board', 'Board'],
  ['table', 'Table'],
];

/** The board's columns: where each applicant stands, left to right. */
const COLUMNS: { key: string; label: string; has: string[] }[] = [
  { key: 'new', label: 'New', has: ['APPLIED', 'UNDER_REVIEW'] },
  { key: 'short', label: 'Shortlisted', has: ['SHORTLISTED', 'WAITLISTED'] },
  { key: 'rounds', label: 'In rounds', has: ['IN_ROUND'] },
  { key: 'offered', label: 'Offered', has: ['OFFERED'] },
  { key: 'hired', label: 'Hired', has: ['ACCEPTED', 'HIRED'] },
  { key: 'closed', label: 'Closed', has: ['REJECTED', 'WITHDRAWN', 'DECLINED'] },
];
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
  /** Changes some of what the address holds and keeps the rest. */
  const put = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    setParams(p, { replace: true });
  };
  const setFilter = (f: Filter) => put({ show: f === 'all' ? null : f, who: null });
  const asked = params.get('view') as View | null;
  const view: View = asked && VIEWS.some(([v]) => v === asked) ? asked : 'list';
  const setView = (v: View) => put({ view: v === 'list' ? null : v, who: null });
  const who = params.get('who');
  const [sort, setSort] = useState<Sort>('match');
  /** What the last decision did. Gone once they look at somebody else. */
  const [said, setSaid] = useState<string | null>(null);
  const pick = (rowId: string | null) => {
    setSaid(null);
    put({ who: rowId });
  };
  /** From the board or the table: read this one beside the list. */
  const open = (rowId: string) => {
    setSaid(null);
    put({ view: null, show: null, who: rowId });
  };
  const [q, setQ] = useState('');
  const [job, setJob] = useState<JobDetail | null>(null);
  const [work, setWork] = useState<StudentWorkLine[]>([]);
  const [closing, setClosing] = useState(false);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  /** Who is ticked for a bulk action. Only the ticked ones still in view are acted on. */
  const [picked, setPicked] = useState<Set<string>>(new Set());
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
  /** This company's own simulations only, for the simulation filters. */
  const ownWorkOf = (r: ApplicantRow) => workOf(r).filter((w) => w.company === null);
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
        : sort === 'name'
          ? a.name.localeCompare(b.name)
          : (sort === 'newest' ? -1 : 1) * a.appliedAt.localeCompare(b.appliedAt),
  );
  const found = (r: ApplicantRow) =>
    (!q.trim() || `${r.name} ${r.collegeName ?? ''} ${r.email}`.toLowerCase().includes(q.trim().toLowerCase())) && passes(r, filters, ownWorkOf(r));
  // The board lays every stage side by side, so it ignores the stage tabs.
  const shown = sorted.filter((r) => found(r) && (view === 'board' || inFilter(r, filter)));
  const chips = chipsOf(filters);
  const chosen = shown.filter((r) => picked.has(r.id));
  const allPicked = shown.length > 0 && chosen.length === shown.length;
  const tick = (rowId: string) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  const tickAll = () => setPicked(allPicked ? new Set() : new Set(shown.map((r) => r.id)));

  // Whoever was decided on may have left this list: the one who took their place is next.
  const at = useRef(0);
  const reading = shown.findIndex((r) => r.id === who);
  if (reading >= 0) at.current = reading;
  const index = reading >= 0 ? reading : who ? Math.min(at.current, shown.length - 1) : 0;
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
              {view !== 'board' && (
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
              )}
              <div className="jb-seg ja-views" role="group" aria-label="View">
                {VIEWS.map(([v, label]) => (
                  <button key={v} type="button" aria-pressed={view === v} className={view === v ? 'is-on' : ''} onClick={() => setView(v)}>
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={`sa-btn is-small is-ghost af-toggle ${filtersOpen ? 'is-on' : ''}`}
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen((o) => !o)}
              >
                Filters{chips.length > 0 && <span>{chips.length}</span>}
              </button>
            </div>

            {filtersOpen && <ApplicantFilters rows={rows} value={filters} onChange={setFilters} seesWork={seesWork} />}
            {chips.length > 0 && (
              <div className="af-chips">
                <span>
                  Showing {shown.length} of {rows.filter((r) => inFilter(r, filter)).length}
                </span>
                {chips.map((c) => (
                  <button key={c.key} type="button" onClick={() => setFilters({ ...filters, ...c.clear })} aria-label={`Remove filter ${c.label}`}>
                    {c.label} <span aria-hidden="true">×</span>
                  </button>
                ))}
                <button type="button" className="sa-quiet" onClick={() => setFilters(NO_FILTERS)}>
                  Clear all
                </button>
              </div>
            )}

            {chosen.length > 0 && (
              <BulkBar
                jobId={id}
                jobTitle={title}
                chosen={chosen}
                onClear={() => setPicked(new Set())}
                onDone={(text, reload) => {
                  setSaid(text);
                  setPicked(new Set());
                  if (reload) load();
                }}
              />
            )}

            <p className={said ? 'jl-said' : ''} role="status">
              {said}
            </p>

            {view !== 'list' && rows.length > 0 && (
              <div className="ja-tools">
                <input className="jb-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a name or college" aria-label="Search applicants" />
                {view === 'table' && (
                  <select className="wd-sim" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Order">
                    {Object.entries(SORTS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                )}
                <ChooseAll total={shown.length} all={allPicked} onToggle={tickAll} />
              </div>
            )}

            {view === 'board' && rows.length > 0 ? (
              <Board rows={shown} picked={picked} onTick={tick} onOpen={open} workOf={workOf} />
            ) : view === 'table' && rows.length > 0 ? (
              shown.length === 0 ? (
                <p className="sa-empty">No one matches that.</p>
              ) : (
                <ApplicantTable rows={shown} picked={picked} onTick={tick} onOpen={open} stateOf={stateOf} workOf={workOf} sort={sort} onSort={setSort} />
              )
            ) : shown.length === 0 && !q.trim() && chips.length === 0 ? (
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
                  {shown.length > 0 && (
                    <label className="wd-all">
                      <input type="checkbox" checked={allPicked} onChange={tickAll} />
                      {allPicked ? `All ${shown.length} chosen` : `Choose all ${shown.length}`}
                    </label>
                  )}
                  <ul className="wd-list">
                    {shown.map((r) => {
                      const st = stateOf(r);
                      const done = workOf(r).find((w) => w.total !== null) ?? workOf(r)[0];
                      return (
                        <li key={r.id} className="wd-pick">
                          <input type="checkbox" checked={picked.has(r.id)} onChange={() => tick(r.id)} aria-label={`Choose ${r.name}`} />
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

/** One small card for the board and the table: the facts a recruiter scans. */
function facts(r: ApplicantRow, work: StudentWorkLine[]) {
  const done = work.find((w) => w.total !== null) ?? work[0];
  return [
    r.cgpa && `${Number(r.cgpa).toFixed(2)} CGPA`,
    r.skillsAsked > 0 && `${r.skillsAskedHeld} of ${r.skillsAsked} skills`,
    done && (done.total !== null ? `Simulation ${done.score}/${done.total}` : 'Did a simulation'),
  ].filter(Boolean) as string[];
}

/**
 * Everyone who applied, one column per stage. Read-only on purpose: a stage
 * changes by a decision that tells the student, made beside their record,
 * never by dragging a card. Opening a card goes to that.
 */
function Board({
  rows,
  picked,
  onTick,
  onOpen,
  workOf,
}: {
  rows: ApplicantRow[];
  picked: Set<string>;
  onTick: (id: string) => void;
  onOpen: (id: string) => void;
  workOf: (r: ApplicantRow) => StudentWorkLine[];
}) {
  return (
    <div className="jbd" role="list" aria-label="Applicants by stage">
      {COLUMNS.map((c) => {
        const here = rows.filter((r) => c.has.includes(r.status));
        return (
          <section key={c.key} className={`jbd-col is-${c.key}`} role="listitem" aria-label={`${c.label}: ${here.length}`}>
            <h3>
              {c.label} <span>{here.length}</span>
            </h3>
            {here.length === 0 && <p className="jbd-none">No one</p>}
            <ul>
              {here.map((r) => (
                <li key={r.id} className={picked.has(r.id) ? 'is-picked' : ''}>
                  <input type="checkbox" checked={picked.has(r.id)} onChange={() => onTick(r.id)} aria-label={`Choose ${r.name}`} />
                  <button type="button" onClick={() => onOpen(r.id)}>
                    <b>{r.name}</b>
                    <span>{[courseOf(r), r.collegeName].filter(Boolean).join(' · ') || 'College not given'}</span>
                    {facts(r, workOf(r)).length > 0 && (
                      <span className="ap-why">
                        {facts(r, workOf(r)).map((f) => (
                          <i key={f}>{f}</i>
                        ))}
                      </span>
                    )}
                    {r.status === 'IN_ROUND' && r.currentRound && <small>{r.currentRound.name}</small>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const day2 = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' });

/** The same people as rows, for scanning and comparing a long list. A heading orders by it. */
function ApplicantTable({
  rows,
  picked,
  onTick,
  onOpen,
  stateOf,
  workOf,
  sort,
  onSort,
}: {
  rows: ApplicantRow[];
  picked: Set<string>;
  onTick: (id: string) => void;
  onOpen: (id: string) => void;
  stateOf: (r: ApplicantRow) => { label: string; tone: string };
  workOf: (r: ApplicantRow) => StudentWorkLine[];
  sort: Sort;
  onSort: (s: Sort) => void;
}) {
  const head = (label: string, by?: Sort) =>
    by ? (
      <th aria-sort={sort === by ? 'descending' : 'none'}>
        <button type="button" className={sort === by ? 'is-on' : ''} onClick={() => onSort(by)}>
          {label}
          {sort === by && <span aria-hidden="true"> ↓</span>}
        </button>
      </th>
    ) : (
      <th>{label}</th>
    );
  return (
    <div className="jtb-wrap">
      <table className="jtb">
        <thead>
          <tr>
            <th aria-label="Choose" />
            {head('Name', 'name')}
            {head('College or department')}
            {head('Course')}
            {head('Graduating')}
            {head('CGPA', 'cgpa')}
            {head('Skills asked')}
            {head('Simulation')}
            {head('Stage')}
            {head('Applied', 'newest')}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const st = stateOf(r);
            const w = workOf(r);
            const done = w.find((x) => x.total !== null) ?? w[0];
            return (
              <tr key={r.id} className={picked.has(r.id) ? 'is-picked' : ''}>
                <td>
                  <input type="checkbox" checked={picked.has(r.id)} onChange={() => onTick(r.id)} aria-label={`Choose ${r.name}`} />
                </td>
                <td>
                  <button type="button" className="jtb-name" onClick={() => onOpen(r.id)}>
                    {r.name}
                  </button>
                </td>
                <td>
                  {r.collegeName ?? '—'}
                  {r.universityUnit && <span className="jf-unit">University</span>}
                </td>
                <td>{courseOf(r) || '—'}</td>
                <td>{r.graduationYear ?? '—'}</td>
                <td className={r.beatsPreferred ? 'is-good' : ''}>{r.cgpa ? Number(r.cgpa).toFixed(2) : '—'}</td>
                <td className={r.skillsAsked > 0 && r.skillsAskedHeld === r.skillsAsked ? 'is-good' : ''}>
                  {r.skillsAsked > 0 ? `${r.skillsAskedHeld} of ${r.skillsAsked}` : '—'}
                </td>
                <td>{done ? (done.total !== null ? `${done.score}/${done.total}` : 'Done') : '—'}</td>
                <td>
                  <span className={`sa-status ${st.tone}`}>{st.label}</span>
                </td>
                <td>{day2(r.appliedAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
