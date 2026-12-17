import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import {
  companyAppApi,
  type CompanyDashboard,
  type CompanyOverview,
  type CompanySimRow,
  type HiringToday,
} from '../../api/companyApp';
import { jobApi, type JobSummary } from '../../api/jobs';
import { CompanyTile } from '../student-app/Shell';
import Frame from './Frame';
import { AREAS, useAccess } from './access';
import { useAuth } from '../../auth/AuthContext';
import type { Area } from '../../api/company';
import { GetStarted, STEPS, setupOpen } from './setup';
import { daysSince, fewWentOn } from './people';
import './people.css';
import './dashboard.css';

const PLACE: Record<Area, string> = {
  jobs: '/company/jobs',
  simulations: '/company/simulations',
  work: '/company/reviews',
  interviews: '/company/interviews',
  offers: '/company/offers',
  page: '/company/profile',
  team: '/company/team',
};

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const sum = (xs: number[]) => xs.reduce((t, x) => t + x, 0);
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/**
 * The company overview: everything on one screen. What needs doing, what is
 * coming up this week, how the last two months went and where every applicant
 * stands, then the few things worth a closer look.
 */
export default function Overview() {
  const [data, setData] = useState<CompanyOverview | null>(null);
  const [sims, setSims] = useState<CompanySimRow[] | null>(null);
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [today, setToday] = useState<HiringToday | null>(null);
  const [board, setBoard] = useState<CompanyDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { sees, edits } = useAccess();

  useEffect(() => {
    companyAppApi
      .overview()
      // Asked for only by somebody who can open them.
      .then((o) =>
        Promise.all([
          o,
          companyAppApi.today(),
          companyAppApi.dashboard(),
          o.access.simulations === 'none' ? [] : companyAppApi.simulations(),
          o.access.jobs === 'none' ? [] : jobApi.list().catch(() => []),
        ] as const),
      )
      .then(([o, t, b, s, j]) => {
        setData(o);
        setToday(t);
        setBoard(b);
        setSims(s);
        setJobs(j);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load your overview.'));
  }, []);

  const { user } = useAuth();
  const verified = data?.company.status === 'VERIFIED';
  const doesSetup = edits('page') && edits('simulations') && edits('jobs') && edits('team');
  const setup = data && doesSetup && setupOpen(data.setup, user?.id) ? data.setup : null;
  const ready = data && sims && today && board;
  const rows = ready ? needsYou(today, data, jobs) : [];
  // A company students have not reached yet: setting up is the whole page.
  const quiet = ready && board.applicants === 0 && data.students.working + data.students.toReview + data.students.verified === 0 && rows.length === 0;
  const mine = AREAS.filter((a) => sees(a.key)).map((a) => a.label);
  const oldest = Math.max(0, ...rows.map((r) => r.waited ?? 0));

  return (
    <Frame>
      <section className="sa-hero is-overview">
        <div className="sa-wrap sa-ov-head">
          <div className="ca-who">
            {data && <CompanyTile company={data.company} big />}
            <div>
              <p className="sa-eyebrow">Company</p>
              <h1>{data?.company.name ?? 'Your company'}</h1>
              <p className="sa-lede">
                {!ready
                  ? 'Loading…'
                  : setup && quiet
                    ? `Welcome to Apli.ai. ${setup.total} short steps get your company ready for students.`
                    : mine.length < AREAS.length && rows.length === 0
                      ? `Your company's Owner has given you: ${mine.join(', ') || 'nothing yet'}.`
                      : rows.length
                        ? `${n(rows.length, 'thing needs', 'things need')} you today${oldest >= 3 ? `, and the oldest has waited ${oldest} days` : ''}.`
                        : 'Nothing needs you today. Here is how hiring is going.'}
              </p>
            </div>
          </div>
          <div className="cs-actions">
            {setup && quiet && setup.next ? (
              <Link to={STEPS[setup.next].to} className="sa-btn">
                Continue: {STEPS[setup.next].title} <span aria-hidden="true">→</span>
              </Link>
            ) : (
              <>
                {edits('simulations') && (
                  <Link to="/company/simulations/new" className="sa-btn is-ghost">
                    New simulation
                  </Link>
                )}
                {edits('jobs') && (
                  <Link to="/company/jobs/new" className="sa-btn">
                    Post a job <span aria-hidden="true">→</span>
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
        {setup && !quiet && setup.next && (
          <div className="sa-wrap">
            <Link to={STEPS[setup.next].to} className="dbx-setup">
              <span className="dbx-setup-meter" aria-hidden="true">
                <i style={{ width: `${(setup.done / setup.total) * 100}%` }} />
              </span>
              <span>
                <b>Setup {setup.done} of {setup.total}</b> · Next: {STEPS[setup.next].title}
              </span>
              <span className="todo-go">
                Do it <span aria-hidden="true">→</span>
              </span>
            </Link>
          </div>
        )}
      </section>

      <div className="sa-wrap sa-body dbx">
        {error && <p className="sa-alert">{error}</p>}
        {!ready && !error && <p className="sa-loading">Loading…</p>}
        {ready && (
          <>
            {!verified && (
              <p className="ca-banner">
                <b>Your company is {data.company.status === 'PENDING' ? 'waiting to be verified' : data.company.status.toLowerCase().replace('_', ' ')}.</b>{' '}
                Apli.ai checks every company before students see its simulations and jobs; until then they are saved as drafts.
              </p>
            )}
            {setup && quiet && <GetStarted setup={setup} verified={verified} userId={user?.id} />}

            <Tiles data={data} today={today} board={board} jobs={jobs} />

            {/* Two columns that fill on their own: what to do and how it went, beside the week ahead and who is where. */}
            <div className="dbx-row is-wide-left">
              <div className="dbx-col">
                <NeedsYou rows={rows} />
                {(sees('jobs') || sees('work')) && <Activity weeks={board.weeks} jobs={sees('jobs')} work={sees('work')} opened={board.openedThisWeek} />}
              </div>
              <div className="dbx-col">
                <ComingUp items={board.comingUp} />
                {board.stages && <Stages stages={board.stages} total={board.applicants} />}
              </div>
            </div>

            <div className="dbx-row">
              <WorthALook jobs={jobs} sims={sims} />
              {sees('simulations') && <SimGlance sims={sims} canWrite={edits('simulations')} />}
            </div>

            {!sees('simulations') && !sees('jobs') && (
              <section className="dbx-card">
                <h2>Where you can go</h2>
                <ul className="ca-places">
                  {AREAS.filter((a) => sees(a.key)).map((a) => (
                    <li key={a.key}>
                      <Link to={PLACE[a.key]}>
                        <b>{a.label}</b>
                        <span>{edits(a.key) ? a.hint : 'View only'}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </Frame>
  );
}

/* ── Numbers at the top ─────────────────────────────────────────────────── */

function Tiles({ data, today, board, jobs }: { data: CompanyOverview; today: HiringToday; board: CompanyDashboard; jobs: JobSummary[] }) {
  const { sees } = useAccess();
  const fresh = today.applicants.reduce((t, a) => t + a.count, 0);
  const last = board.weeks[board.weeks.length - 1]!;
  const nextTalk = board.comingUp.find((c) => c.kind === 'interview');
  const live = jobs.filter((j) => j.status === 'PUBLISHED').length;
  return (
    <ul className="dbx-tiles">
      {sees('jobs') && (
        <Tile tone="blue" n={fresh} label="New applicants" to="/company/jobs" spark={board.weeks.map((w) => w.applied)}>
          {last.applied ? `${last.applied} applied this week` : `${n(live, 'job')} open`}
        </Tile>
      )}
      {sees('work') && (
        <Tile tone="orange" n={data.students.toReview} label="Work to review" to="/company/reviews" spark={board.weeks.map((w) => w.handedIn)}>
          {last.handedIn ? `${last.handedIn} handed in this week` : `${data.students.working} working on it now`}
        </Tile>
      )}
      {sees('interviews') && (
        <Tile tone="violet" n={today.interviewing} label="In interviews" to="/company/interviews">
          {nextTalk ? `Next: ${dayTime(nextTalk.at)}` : today.invited ? `${today.invited} invited, not answered yet` : 'No interviews this week'}
        </Tile>
      )}
      {sees('offers') && (
        <Tile tone="green" n={today.offersWaiting} label="Offers waiting" to="/company/offers">
          {today.offersAccepted ? `${today.offersAccepted} accepted so far` : 'For a student to answer'}
        </Tile>
      )}
    </ul>
  );
}

function Tile({ tone, n: count, label, to, spark, children }: { tone: string; n: number; label: string; to: string; spark?: number[]; children: React.ReactNode }) {
  const top = Math.max(1, ...(spark ?? []));
  return (
    <li className={`dbx-tile is-${tone}`}>
      <Link to={to}>
        <span className="dbx-tile-top">
          <span className="dbx-tile-label">{label}</span>
          {spark && sum(spark) > 0 && (
            <span className="dbx-spark" title="Last 8 weeks" aria-hidden="true">
              {spark.map((v, i) => (
                <i key={i} style={{ height: `${Math.max(8, (v / top) * 100)}%` }} className={v ? '' : 'is-zero'} />
              ))}
            </span>
          )}
        </span>
        <b>{count}</b>
        <span className="dbx-tile-hint">{children}</span>
      </Link>
    </li>
  );
}

/* ── What needs doing ───────────────────────────────────────────────────── */

interface Row {
  key: string;
  kind: string;
  tone: 'blue' | 'orange' | 'violet' | 'green';
  who: string;
  /** A person gets their initials; a job or a simulation a symbol. */
  person: boolean;
  more: string;
  waited?: number;
  to: string;
  go: string;
  /** For the row that stands for several jobs. */
  chips?: { label: string; to: string }[];
}

function needsYou(today: HiringToday, data: CompanyOverview, jobs: JobSummary[]): Row[] {
  const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  const first: Row[] = today.interviewsToday.map((i) => ({
    key: `i${i.inviteId}`,
    kind: `Today ${time(i.startsAt)}`,
    tone: 'violet',
    who: i.student,
    person: true,
    more: `${i.round} · ${i.role}`,
    to: `/company/interviews/invites/${i.inviteId}`,
    go: 'Open',
  }));
  const rest: Row[] = [
    ...today.cleared.map((c): Row => ({ key: `c${c.inviteId}`, kind: 'Decide', tone: 'green', who: c.student, person: true, more: `Cleared every round for ${c.role}`, to: `/company/interviews/invites/${c.inviteId}`, go: 'Make an offer' })),
    ...today.verdicts.map((v): Row => ({ key: `v${v.inviteId}`, kind: 'Verdict', tone: 'violet', who: v.student, person: true, more: `${v.round} · ${v.role}`, to: `/company/interviews/invites/${v.inviteId}`, go: 'Give verdict' })),
    ...today.toSchedule.map((s): Row => ({ key: `t${s.inviteId}`, kind: 'Set a time', tone: 'violet', who: s.student, person: true, more: `${s.round} · ${s.role}`, to: `/company/interviews/invites/${s.inviteId}`, go: 'Set the date' })),
    ...data.waiting.map((w): Row => ({
      key: `w${w.runId}`,
      kind: 'Review',
      tone: 'orange',
      who: w.student,
      person: true,
      more: `Handed in “${w.simulation}”`,
      waited: w.submittedAt ? daysSince(w.submittedAt) : undefined,
      to: `/company/reviews?work=${w.runId}`,
      go: 'Review work',
    })),
    ...today.simulations.map((s): Row => ({ key: `s${s.id}`, kind: 'Simulation', tone: 'orange', who: s.title, person: false, more: 'Apli.ai asked for changes before it goes live', to: `/company/simulations/${s.id}`, go: 'Fix it' })),
  ];

  // New applicants: one row, however many jobs they are spread over.
  if (today.applicants.length) {
    const since = (id: string) => jobs.find((j) => j.id === id)?.waitingSince ?? null;
    const byAge = [...today.applicants].sort((a, b) => (since(a.jobId) ?? '9').localeCompare(since(b.jobId) ?? '9'));
    const count = sum(byAge.map((a) => a.count));
    const oldest = since(byAge[0]!.jobId);
    rest.push({
      key: 'apply',
      kind: 'Applicants',
      tone: 'blue',
      who: `${n(count, 'new applicant')}${byAge.length > 1 ? ` across ${byAge.length} jobs` : ''}`,
      person: false,
      more: byAge.length === 1 ? byAge[0]!.title : '',
      chips: byAge.length > 1 ? byAge.map((a) => ({ label: `${a.title} · ${a.count}`, to: `/company/jobs/${a.jobId}/applicants?show=new` })) : undefined,
      waited: oldest ? daysSince(oldest) : undefined,
      to: `/company/jobs/${byAge[0]!.jobId}/applicants?show=new`,
      go: 'See them',
    });
  }

  const more = data.students.toReview - data.waiting.length;
  if (more > 0) rest.push({ key: 'more', kind: 'Review', tone: 'orange', who: `${more} more to review`, person: false, more: "In Students' work", to: '/company/reviews', go: 'See all' });

  // Whoever has waited longest first; a promise of a date and time before all of them.
  return [...first, ...rest.sort((a, b) => (b.waited ?? 0) - (a.waited ?? 0))];
}

function NeedsYou({ rows }: { rows: Row[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 6);
  return (
    <section className="dbx-card">
      <div className="dbx-head">
        <h2>Needs you</h2>
        {rows.length > 0 && <span className="dbx-count">{rows.length}</span>}
      </div>
      {rows.length === 0 ? (
        <div className="dbx-empty">
          <span className="dbx-empty-mark" aria-hidden="true">
            ✓
          </span>
          <p>
            <b>You are all caught up.</b>
            <span>New applicants, work handed in and interview rounds appear here.</span>
          </p>
        </div>
      ) : (
        <ul className="dbx-todo">
          {shown.map((r) => (
            <li key={r.key}>
              <span className={`dbx-av is-${r.tone}`} aria-hidden="true">
                {r.person ? initials(r.who) : r.kind === 'Applicants' ? '＋' : '◆'}
              </span>
              <span className="dbx-todo-what">
                <span className={`todo-kind is-${r.tone}`}>{r.kind}</span>
                <b>{r.who}</b>
                {r.more && <span>{r.more}</span>}
                {r.chips && (
                  <span className="dbx-chips">
                    {r.chips.map((c) => (
                      <Link key={c.to} to={c.to}>
                        {c.label}
                      </Link>
                    ))}
                  </span>
                )}
              </span>
              {r.waited !== undefined && r.waited >= 1 && (
                <span className={`dbx-wait ${r.waited >= 3 ? 'is-late' : ''}`}>{r.waited >= 3 ? `Waiting ${r.waited} days` : `${n(r.waited, 'day')}`}</span>
              )}
              <Link to={r.to} className="dbx-go">
                {r.go} <span aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 6 && (
        <button type="button" className="sa-link dbx-more" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
    </section>
  );
}

/* ── The week ahead ─────────────────────────────────────────────────────── */

const dayTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const KIND = { interview: { label: 'Interview', tone: 'violet' }, offer: { label: 'Offer', tone: 'green' }, deadline: { label: 'Job closes', tone: 'blue' } } as const;

function ComingUp({ items }: { items: CompanyDashboard['comingUp'] }) {
  return (
    <section className="dbx-card">
      <div className="dbx-head">
        <h2>Coming up</h2>
        <span className="dbx-sub">Next 7 days</span>
      </div>
      {items.length === 0 ? (
        <p className="dbx-quiet">No interviews, offer dates or job deadlines in the next seven days.</p>
      ) : (
        <ol className="dbx-agenda">
          {items.slice(0, 6).map((c, i) => {
            const d = new Date(c.at);
            const k = KIND[c.kind];
            return (
              <li key={i}>
                <Link to={c.to}>
                  <span className={`dbx-date is-${k.tone}`}>
                    <small>{d.toLocaleDateString('en-IN', { weekday: 'short' })}</small>
                    <b>{d.getDate()}</b>
                  </span>
                  <span className="dbx-agenda-what">
                    <b>{c.title}</b>
                    <span>
                      {k.label}
                      {c.kind === 'interview' && ` · ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })}`} · {c.line}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
          {items.length > 6 && <li className="dbx-quiet">And {items.length - 6} more</li>}
        </ol>
      )}
    </section>
  );
}

/* ── Eight weeks of activity ────────────────────────────────────────────── */

const W = 600;
const H = 190;
const PAD = { left: 30, right: 6, top: 12, bottom: 26 };

/** A bar with its top corners rounded, standing on the baseline. */
function bar(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

function Activity({ weeks, jobs, work, opened }: { weeks: CompanyDashboard['weeks']; jobs: boolean; work: boolean; opened: number }) {
  const [at, setAt] = useState<number | null>(null);
  const series = [
    ...(jobs ? [{ key: 'applied' as const, label: 'Applied for a job', color: '#2453ff' }] : []),
    ...(work ? [{ key: 'handedIn' as const, label: 'Handed in a simulation', color: '#0f9a6d' }] : []),
  ];
  const max = Math.max(...weeks.flatMap((w) => series.map((s) => w[s.key])));
  const top = Math.max(4, Math.ceil(max / 4) * 4);
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const group = plotW / weeks.length;
  const bw = Math.min(20, (group - 14) / series.length - 2);
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const label = (w: { from: string }, i: number) =>
    i === weeks.length - 1 ? 'This week' : new Date(w.from).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const total = (k: 'applied' | 'handedIn') => sum(weeks.map((w) => w[k]));

  return (
    <section className="dbx-card">
      <div className="dbx-head">
        <h2>Activity</h2>
        <span className="dbx-sub">Last 8 weeks</span>
      </div>
      <ul className="dbx-legend">
        {series.map((s) => (
          <li key={s.key}>
            <i style={{ background: s.color }} />
            {s.label} <b>{total(s.key)}</b>
          </li>
        ))}
        {opened > 0 && (
          <li className="is-plain">
            Opened your jobs or simulations this week <b>{opened}</b>
          </li>
        )}
      </ul>
      {max === 0 ? (
        <p className="dbx-quiet">No applications or hand-ins in the last eight weeks yet.</p>
      ) : (
        <div className="dbx-chart" onMouseLeave={() => setAt(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Each week: ${series.map((s) => `${s.label.toLowerCase()} ${weeks.map((w) => w[s.key]).join(', ')}`).join('; ')}`}>
            {[0, top / 2, top].map((v) => (
              <g key={v}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className={v === 0 ? 'is-base' : ''} />
                <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end">
                  {v}
                </text>
              </g>
            ))}
            {weeks.map((w, i) => {
              const x0 = PAD.left + group * i + (group - (bw + 2) * series.length + 2) / 2;
              return (
                <g key={w.from}>
                  {at === i && <rect x={PAD.left + group * i + 2} y={PAD.top} width={group - 4} height={plotH} rx={6} className="dbx-hover" />}
                  {series.map((s, k) =>
                    w[s.key] > 0 ? <path key={s.key} d={bar(x0 + k * (bw + 2), y(w[s.key]), bw, plotH + PAD.top - y(w[s.key]))} fill={s.color} /> : null,
                  )}
                  <text x={PAD.left + group * (i + 0.5)} y={H - 8} textAnchor="middle" className={i === weeks.length - 1 ? 'is-now' : ''}>
                    {label(w, i)}
                  </text>
                  {/* Bigger than the bars, so the week is easy to point at. */}
                  <rect x={PAD.left + group * i} y={0} width={group} height={H} fill="transparent" onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} tabIndex={0} />
                </g>
              );
            })}
          </svg>
          {at !== null && (
            <div className="dbx-tip" style={{ left: `${((PAD.left + group * (at + 0.5)) / W) * 100}%` }}>
              <b>{at === weeks.length - 1 ? 'The last 7 days' : `Week from ${label(weeks[at]!, at)}`}</b>
              {series.map((s) => (
                <span key={s.key}>
                  <i style={{ background: s.color }} />
                  {s.label}: {weeks[at]![s.key]}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ── Where every applicant stands ───────────────────────────────────────── */

const STAGE_LOOK = [
  { key: 'fresh', label: 'New', color: '#2453ff' },
  { key: 'shortlisted', label: 'Shortlisted', color: '#00a3bf' },
  { key: 'interviewing', label: 'In interviews', color: '#a77bff' },
  { key: 'offered', label: 'Offered', color: '#f2662b' },
  { key: 'joined', label: 'Accepted or joined', color: '#0f9a6d' },
  { key: 'out', label: 'Turned down or left', color: '#c5ccdb' },
] as const;

function Stages({ stages, total }: { stages: NonNullable<CompanyDashboard['stages']>; total: number }) {
  return (
    <section className="dbx-card">
      <div className="dbx-head">
        <h2>Your applicants</h2>
        <span className="dbx-sub">{n(total, 'application')} in all</span>
      </div>
      {total === 0 ? (
        <p className="dbx-quiet">No one has applied yet. Applicants show here as they move from new to joined.</p>
      ) : (
        <>
          <div className="dbx-stack" role="img" aria-label={STAGE_LOOK.map((s) => `${s.label} ${stages[s.key]}`).join(', ')}>
            {STAGE_LOOK.filter((s) => stages[s.key] > 0).map((s) => (
              <i key={s.key} style={{ flexGrow: stages[s.key], background: s.color }} title={`${s.label}: ${stages[s.key]}`} />
            ))}
          </div>
          <ul className="dbx-stages">
            {STAGE_LOOK.map((s) => (
              <li key={s.key} className={stages[s.key] ? '' : 'is-none'}>
                <i style={{ background: s.color }} />
                <span>{s.label}</span>
                <b>{stages[s.key]}</b>
                <small>{Math.round((stages[s.key] / total) * 100)}%</small>
              </li>
            ))}
          </ul>
          <Link to="/company/jobs" className="sa-link is-small">
            See them by job <span aria-hidden="true">→</span>
          </Link>
        </>
      )}
    </section>
  );
}

/* ── Worth a look ───────────────────────────────────────────────────────── */

interface Insight {
  key: string;
  figure: string;
  tone: 'blue' | 'orange' | 'green' | 'violet';
  text: string;
  to: string;
}

/** Plain rules over counts the company can check on the page they link to. */
function insights(jobs: JobSummary[], sims: CompanySimRow[]): Insight[] {
  const out: Insight[] = [];
  const live = jobs.filter((j) => j.status === 'PUBLISHED');
  const viewed = [...live].sort((a, b) => b.opened - a.opened)[0];
  if (viewed && viewed.opened >= 5) {
    out.push({ key: 'viewed', figure: String(viewed.opened), tone: 'blue', text: `students opened “${viewed.title}”, your most viewed job. ${viewed.applicationCount} applied.`, to: `/company/jobs/${viewed.id}/applicants` });
  }
  const few = live.find((j) => j !== viewed && fewWentOn(j.opened, j.applicationCount)) ?? (viewed && fewWentOn(viewed.opened, viewed.applicationCount) ? viewed : undefined);
  if (few) out.push({ key: 'few', figure: `${Math.round((few.applicationCount / few.opened) * 100)}%`, tone: 'orange', text: `of those who opened “${few.title}” applied. Check its pay, description and who can apply.`, to: `/company/jobs/${few.id}` });
  const hidden = live.filter((j) => !j.colleges.some((c) => c.status === 'ACCEPTED'));
  if (hidden.length) out.push({ key: 'hidden', figure: String(hidden.length), tone: 'orange', text: `${hidden.length === 1 ? 'job is' : 'jobs are'} published but no college has accepted ${hidden.length === 1 ? 'it' : 'them'}, so no student sees ${hidden.length === 1 ? 'it' : 'them'}.`, to: `/company/jobs/${hidden[0]!.id}?step=5` });

  const stop = [...sims].filter((s) => s.stoppedAt && s.stoppedAt.count >= 2).sort((a, b) => b.stoppedAt!.count - a.stoppedAt!.count)[0];
  if (stop) out.push({ key: 'stop', figure: String(stop.stoppedAt!.count), tone: 'orange', text: `students stopped at task ${stop.stoppedAt!.position} of “${stop.title}”. Its brief may be unclear.`, to: `/company/simulations/${stop.id}/analytics#tasks` });
  const popular = [...sims].filter((s) => s.status === 'LIVE' && s.started > 0).sort((a, b) => b.started - a.started)[0];
  if (popular) out.push({ key: 'popular', figure: String(popular.started), tone: 'green', text: `students started “${popular.title}”, your most taken simulation. ${popular.students.verified} approved.`, to: `/company/simulations/${popular.id}/analytics` });
  const rated = [...sims].filter((s) => s.rating !== null && s.ratings >= 3).sort((a, b) => b.rating! - a.rating!)[0];
  if (rated) out.push({ key: 'rated', figure: `${rated.rating}★`, tone: 'violet', text: `average from ${rated.ratings} students for “${rated.title}”.`, to: `/company/simulations/${rated.id}/analytics` });
  const drafts = sims.filter((s) => s.status === 'DRAFT').length;
  if (drafts) out.push({ key: 'drafts', figure: String(drafts), tone: 'blue', text: `${drafts === 1 ? 'simulation is a draft' : 'simulations are drafts'}. Students see ${drafts === 1 ? 'it' : 'them'} once Apli.ai has checked ${drafts === 1 ? 'it' : 'them'}.`, to: '/company/simulations' });
  return out.slice(0, 4);
}

function WorthALook({ jobs, sims }: { jobs: JobSummary[]; sims: CompanySimRow[] }) {
  const list = insights(jobs, sims);
  if (!list.length) return null;
  return (
    <section className="dbx-card">
      <div className="dbx-head">
        <h2>Worth a look</h2>
      </div>
      <ul className="dbx-insights">
        {list.map((x) => (
          <li key={x.key}>
            <Link to={x.to} className={`is-${x.tone}`}>
              <b>{x.figure}</b>
              <span>{x.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── Simulations at a glance ────────────────────────────────────────────── */

const SIM_LOOK = [
  { key: 'working', label: 'Working', color: '#2453ff' },
  { key: 'toReview', label: 'To review', color: '#f2662b' },
  { key: 'verified', label: 'Approved', color: '#0f9a6d' },
  { key: 'stopped', label: 'Stopped', color: '#c5ccdb' },
] as const;

function SimGlance({ sims, canWrite }: { sims: CompanySimRow[]; canWrite: boolean }) {
  const out = sims.filter((s) => s.status === 'LIVE' || (s.status === 'RETIRED' && s.students.toReview));
  const shown = [...out].sort((a, b) => b.students.toReview - a.students.toReview || b.started - a.started).slice(0, 5);
  const notLive = sims.length - out.length;
  const top = Math.max(1, ...shown.map((s) => s.started));
  return (
    <section className="dbx-card">
      <div className="dbx-head">
        <h2>Your simulations</h2>
        <Link to="/company/simulations" className="sa-link is-small">
          All {sims.length} <span aria-hidden="true">→</span>
        </Link>
      </div>
      {shown.length === 0 ? (
        <div className="dbx-quiet">
          {sims.length ? `None is live yet. ${n(notLive, 'simulation')} still with you or Apli.ai.` : 'Write a simulation: a few short tasks from a real week in the job.'}
          {canWrite && !sims.length && (
            <p>
              <Link to="/company/simulations/new" className="sa-btn is-small">
                Start writing
              </Link>
            </p>
          )}
        </div>
      ) : (
        <>
          <ul className="dbx-legend is-small">
            {SIM_LOOK.map((s) => (
              <li key={s.key}>
                <i style={{ background: s.color }} />
                {s.label}
              </li>
            ))}
          </ul>
          <ul className="dbx-sims">
            {shown.map((s) => (
              <li key={s.id}>
                <Link to={`/company/simulations/${s.id}/analytics`}>
                  <span className="dbx-sims-name">
                    <b>{s.title}</b>
                    <span>
                      {s.opened} opened · {s.started} started
                    </span>
                  </span>
                  {/* Scaled to the most started, so the simulations can be compared. */}
                  <span className="dbx-sims-bar" style={{ width: `${Math.max(8, (s.started / top) * 100)}%` }}>
                    {s.started === 0 ? (
                      <i className="is-empty" />
                    ) : (
                      SIM_LOOK.filter((k) => s.students[k.key] > 0).map((k) => (
                        <i key={k.key} style={{ flexGrow: s.students[k.key], background: k.color }} title={`${k.label}: ${s.students[k.key]}`} />
                      ))
                    )}
                  </span>
                  {s.students.toReview > 0 && <span className="dbx-wait is-late">{s.students.toReview} to review</span>}
                </Link>
              </li>
            ))}
          </ul>
          {notLive > 0 && <p className="dbx-quiet is-foot">{n(notLive, 'more is', 'more are')} not live yet.</p>}
        </>
      )}
    </section>
  );
}
