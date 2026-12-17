import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from './AdminLayout';
import { ApiError } from '../../api/client';
import {
  adminDashboardApi,
  studentActivityApi,
  type AdminDashboard as Dash,
  type AdminStats,
  type AuditEntry,
} from '../../api/studentActivity';
import { platformApi, type TenantCard } from '../../api/platform';
import { useAuth } from '../../auth/AuthContext';
import { SETUP_STEPS, stepsDone } from '../super/steps';
import './Dashboard.css';

/**
 * The admin dashboard - what a super admin (or a university admin) sees on
 * signing in.
 *
 * Top to bottom, in the order an admin's day goes: what is waiting on them,
 * the headline numbers, the last eight weeks, how students move from signing
 * in to a certificate and from applying to an offer, the state of companies,
 * simulations and support, each college side by side, and what changed lately.
 */
export default function AdminDashboard() {
  const { user, tenant, can } = useAuth();
  const [d, setD] = useState<Dash | null>(null);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [changes, setChanges] = useState<AuditEntry[] | null>(null);
  const [setup, setSetup] = useState<TenantCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const platform = Boolean(user?.isPlatform);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, st] = await Promise.all([adminDashboardApi.get(), studentActivityApi.adminStats()]);
      setD(dash);
      setStats(st);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load the dashboard.');
    } finally {
      setLoading(false);
    }
    // The rest is extra: the page stands without it.
    if (can('audit:read')) {
      adminDashboardApi
        .recentChanges()
        // Sign-ins and sign-outs drown everything else; changes are what matter here.
        .then((r) => setChanges(r.entries.filter((e) => !/^Signed (in|out)/i.test(e.what)).slice(0, 8)))
        .catch(() => setChanges(null));
    }
    if (platform) {
      platformApi
        .tenants()
        .then((r) => setSetup(r.tenants.find((t) => t.id === tenant?.id) ?? r.tenants[0] ?? null))
        .catch(() => setSetup(null));
    }
  }, [can, platform, tenant?.id]);

  useEffect(() => {
    if (tenant) void load();
  }, [load, tenant]);

  const first = (user?.fullName ?? '').split(/\s+/)[0] ?? '';
  const hello = useMemo(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }, []);

  return (
    <AdminLayout>
      <header className="page-head ud-head">
        <div>
          <p className="eyebrow">Dashboard</p>
          <h1>
            {hello}
            {first ? `, ${first}` : ''}
          </h1>
          <p className="page-lede">
            {tenant?.name ?? 'Your university'}
            {d && ` · figures as of ${new Date(d.generatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`}
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => void load()} disabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>

      {error && <p className="alert alert-error">{error}</p>}
      {!d && !error && <Skeleton />}

      {d && stats && (
        <div className="ud">
          <Todo d={d} stats={stats} platform={platform} />

          <section className="ud-kpis" aria-label="Headline figures">
            <Kpi
              label="Students"
              value={d.students.total}
              note={`${pct(d.students.signedIn, d.students.total)} have signed in · ${fmt(d.students.verified)} verified`}
              to="/admin/students"
            />
            <Kpi
              label="Active this week"
              value={d.students.active7}
              note={`${pct(d.students.active7, d.students.total)} of students · ${d.students.new30} joined in 30 days`}
            />
            <Kpi label="Colleges" value={d.colleges.total} note={`${d.colleges.withStudents} with students on Apli.ai`} to="/admin/colleges" />
            <Kpi
              label="Verified companies"
              value={d.companies.verified}
              note={`${d.companies.pending} waiting · ${d.companies.new30} signed up in 30 days`}
              to={platform ? '/platform/companies' : '/admin/companies'}
            />
            <Kpi
              label="Live simulations"
              value={d.simulations.live}
              note={`${d.simulations.draft} in draft · ${d.simulations.toCheck} to check`}
              to="/admin/simulations"
            />
            <Kpi
              label="Certificates"
              value={d.simulations.certificates}
              note={`from ${d.simulations.runs} simulation start${d.simulations.runs === 1 ? '' : 's'}`}
              to="/admin/work"
            />
            <Kpi label="Job applications" value={d.hiring.applications} note={`${d.hiring.jobsOpen} jobs open now`} />
            <Kpi
              label="Offers accepted"
              value={d.hiring.funnel.accepted + d.hiring.internshipAccepted}
              note={`${d.hiring.funnel.offered + d.hiring.internshipOffers} offers made`}
              to="/admin/offers"
            />
          </section>

          <Card title="The last 8 weeks" sub="One bar per week, Monday to Sunday. Hover a bar for its number.">
            <div className="ud-trends">
              <Trend title="Students joined" weeks={d.trend.weeks} values={d.trend.signups} />
              <Trend title="Simulations started" weeks={d.trend.weeks} values={d.trend.simulationsStarted} />
              <Trend title="Certificates earned" weeks={d.trend.weeks} values={d.trend.certificates} />
              <Trend title="Job applications" weeks={d.trend.weeks} values={d.trend.applications} />
            </div>
          </Card>

          <div className="ud-two">
            <Card title="Student journey" sub="How far students have got, out of everyone on the roster.">
              <Funnel
                steps={[
                  { label: 'On the roster', value: d.students.total },
                  { label: 'Signed in', value: d.students.signedIn },
                  { label: 'Active this week', value: d.students.active7 },
                  { label: 'Simulations started', value: d.simulations.runs },
                  { label: 'Certificates', value: d.simulations.certificates },
                ]}
              />
            </Card>
            <Card title="Hiring" sub="Every job application from this university’s students.">
              <Funnel
                steps={[
                  { label: 'Applied', value: d.hiring.funnel.applied },
                  { label: 'Shortlisted', value: d.hiring.funnel.shortlisted },
                  { label: 'Offered', value: d.hiring.funnel.offered },
                  { label: 'Accepted', value: d.hiring.funnel.accepted },
                ]}
                empty="No job applications yet."
              />
                  <p className="ud-foot ud-foot-gap">
                Offers: <b>{d.hiring.internshipOffers}</b> sent · <b>{d.hiring.internshipAccepted}</b> accepted ·{' '}
                <b>{stats.offers.open}</b> waiting on a student’s answer
              </p>
            </Card>
          </div>

          <div className="ud-three">
            <Card title="Companies" sub="A verified company reaches every college.">
              <Split
                rows={[
                  { label: 'Verified', value: d.companies.verified, tone: 'good' },
                  { label: 'Waiting to be checked', value: d.companies.pending, tone: 'warn' },
                  { label: 'On hold', value: d.companies.onHold, tone: 'warn' },
                  { label: 'Suspended', value: d.companies.suspended, tone: 'stop' },
                  { label: 'Rejected', value: d.companies.rejected, tone: 'muted' },
                ]}
              />
            </Card>
            <Card title="Simulations" sub="What students are doing right now.">
              <Split
                rows={[
                  { label: 'In progress', value: d.simulations.inProgress, tone: 'info' },
                  { label: 'With a reviewer', value: d.simulations.inReview, tone: 'warn' },
                  { label: 'Asked to make changes', value: stats.simulations.needsWork, tone: 'warn' },
                  { label: 'Completed', value: d.simulations.certificates, tone: 'good' },
                  { label: 'Left part-way', value: d.simulations.left, tone: 'muted' },
                ]}
              />
            </Card>
            <Card title="Learning and support" sub="Practice done, and people who need an answer.">
              <Split
                rows={[
                  { label: 'Tests completed', value: d.learning.testsCompleted, tone: 'info' },
                  { label: 'Lessons completed', value: d.learning.lessonsCompleted, tone: 'info' },
                  { label: 'Open grievances', value: d.support.grievancesOpen, tone: 'warn' },
                  { label: 'Overdue grievances', value: d.support.grievancesOverdue, tone: 'stop' },
                ]}
              />
              <p className="ud-foot">
                Staff signed in this week: <b>{d.staffActive7.university}</b> university · <b>{d.staffActive7.college}</b> college ·{' '}
                <b>{d.staffActive7.company}</b> company
              </p>
            </Card>
          </div>

          <Card
            title="Colleges side by side"
            sub="Largest first. The bar is the share of students who have signed in; orange means under a quarter."
            action={<Link to="/admin/colleges">All colleges →</Link>}
          >
            <Colleges rows={d.collegeRows} />
          </Card>

          <div className="ud-two">
            <Card title="Most popular simulations" sub="By how many students started them." action={<Link to="/admin/simulations">All simulations →</Link>}>
              {d.simulations.popular.length === 0 ? (
                <p className="muted">No student has started a simulation yet.</p>
              ) : (
                <table className="ud-table">
                  <thead>
                    <tr>
                      <th>Simulation</th>
                      <th className="num">Started</th>
                      <th className="num">Completed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.simulations.popular.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <b>{p.title}</b>
                          <small>{p.company}</small>
                        </td>
                        <td className="num">{p.started}</td>
                        <td className="num">{p.completed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
            <Card title="Fields students are trying" sub="Simulations started and finished, by field.">
              {stats.fields.length === 0 ? (
                <p className="muted">Nothing started yet.</p>
              ) : (
                <table className="ud-table">
                  <thead>
                    <tr>
                      <th>Field</th>
                      <th className="num">Started</th>
                      <th className="num">Certified</th>
                      <th className="num">Finish rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.fields.map((f) => (
                      <tr key={f.field}>
                        <td>{f.field}</td>
                        <td className="num">{f.started}</td>
                        <td className="num">{f.certified}</td>
                        <td className="num">{pct(f.certified, f.started)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>

          <div className="ud-two">
            {changes && (
              <Card title="What changed lately" sub="The latest entries in the audit trail." action={<Link to="/admin/audit">Audit trail →</Link>}>
                {changes.length === 0 ? (
                  <p className="muted">Nothing recorded yet.</p>
                ) : (
                  <ul className="ud-feed">
                    {changes.map((c) => (
                      <li key={c.id} className={c.ok ? '' : 'is-failed'}>
                        <span className="ud-feed-what">{c.what}</span>
                        <span className="ud-feed-meta">
                          {c.actor ?? 'System'} · {ago(c.at)}
                          {!c.ok && ' · failed'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}
            <Card title="Shortcuts" sub="The things an admin does most.">
              <div className="ud-quick">
                {can('college:write') && <Link to="/admin/colleges">Add a college</Link>}
                {can('login:manage') && <Link to="/admin/logins">Create a login</Link>}
                {can('login:manage') && <Link to="/admin/invites">Invitations ({stats.pendingInvites} open)</Link>}
                {platform && <Link to="/platform/reviews">Check simulations</Link>}
                {platform && <Link to="/platform/companies">Verify companies</Link>}
                {can('role:manage') && <Link to="/admin/roles">Role management</Link>}
                {can('report:read') && <Link to="/admin/mis">MIS reports</Link>}
                {can('batch:read') && <Link to="/admin/batches">Batches ({stats.batches})</Link>}
              </div>
              {setup && <Setup t={setup} />}
            </Card>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

/* ---------- Pieces ------------------------------------------------------- */

const fmt = (n: number) => n.toLocaleString('en-IN');
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '0%');

function ago(at: string): string {
  const m = Math.round((Date.now() - new Date(at).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr${h === 1 ? '' : 's'} ago`;
  return new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function Todo({ d, stats, platform }: { d: Dash; stats: AdminStats; platform: boolean }) {
  const items = [
    { n: d.todo.companiesToVerify, label: 'companies to verify', to: platform ? '/platform/companies' : '/admin/companies' },
    { n: platform ? d.todo.simulationsToCheck : 0, label: 'simulations to check', to: '/platform/reviews' },
    { n: d.todo.workToReview, label: 'student work to review', to: platform ? '/platform/reviews?tab=work' : '/admin/work?status=IN_REVIEW' },
    { n: platform ? d.todo.partnerRequests : 0, label: 'new partner requests', to: '/platform/requests' },
    { n: d.todo.grievancesOverdue, label: 'grievances overdue', to: '/admin/grievances' },
    { n: stats.pendingInvites, label: 'invitations not yet accepted', to: '/admin/invites' },
  ];
  const waiting = items.filter((i) => i.n > 0);
  if (!waiting.length) {
    return (
      <p className="ud-clear">
        <span aria-hidden="true">✓</span>Nothing is waiting on you: companies, simulations, student work, grievances and invitations are all
        handled.
      </p>
    );
  }
  return (
    <section className="ud-todo" aria-label="Waiting on you">
      <p className="ud-todo-title">Waiting on you</p>
      {waiting.map((i) => (
        <Link key={i.label} to={i.to} className="ud-todo-item">
          <b>{i.n}</b> {i.label} <span aria-hidden="true">→</span>
        </Link>
      ))}
    </section>
  );
}

function Kpi({ label, value, note, to }: { label: string; value: number; note: string; to?: string }) {
  const body = (
    <>
      <span className="ud-kpi-label">{label}</span>
      <b className="ud-kpi-value">{fmt(value)}</b>
      <span className="ud-kpi-note">{note}</span>
    </>
  );
  return to ? (
    <Link to={to} className="ud-kpi is-link">
      {body}
    </Link>
  ) : (
    <div className="ud-kpi">{body}</div>
  );
}

function Card({ title, sub, action, children }: { title: string; sub?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="ud-card">
      <header>
        <div>
          <h2>{title}</h2>
          {sub && <p>{sub}</p>}
        </div>
        {action && <span className="ud-card-action">{action}</span>}
      </header>
      {children}
    </section>
  );
}

/** One week per bar, one measure per chart: small multiples, never two scales on one axis. */
function Trend({ title, weeks, values }: { title: string; weeks: string[]; values: number[] }) {
  const max = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  const label = (w: string) => new Date(`${w}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return (
    <figure className="ud-trend">
      <figcaption>
        <span>{title}</span>
        <b>{fmt(total)}</b>
      </figcaption>
      <div className="ud-bars" role="img" aria-label={`${title}: ${values.map((v, i) => `week of ${label(weeks[i]!)} ${v}`).join(', ')}`}>
        {values.map((v, i) => (
          <span key={weeks[i]} className="ud-bar" title={`Week of ${label(weeks[i]!)}: ${v}`}>
            <span style={{ height: `${v ? Math.max(6, (v / max) * 100) : 0}%` }} />
          </span>
        ))}
      </div>
      <div className="ud-axis" aria-hidden="true">
        <span>{label(weeks[0]!)}</span>
        <span>This week</span>
      </div>
    </figure>
  );
}

function Funnel({ steps, empty }: { steps: { label: string; value: number }[]; empty?: string }) {
  const top = steps[0]?.value ?? 0;
  if (!top && empty) return <p className="muted">{empty}</p>;
  return (
    <ol className="ud-funnel">
      {steps.map((s) => (
        <li key={s.label}>
          <span className="ud-funnel-label">{s.label}</span>
          <span className="ud-funnel-track">
            <span style={{ width: `${top ? Math.max(s.value ? 2 : 0, (s.value / top) * 100) : 0}%` }} />
          </span>
          <span className="ud-funnel-num">
            <b>{fmt(s.value)}</b>
            <small>{pct(s.value, top)}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}

function Split({ rows }: { rows: { label: string; value: number; tone: 'good' | 'warn' | 'stop' | 'info' | 'muted' }[] }) {
  return (
    <ul className="ud-split">
      {rows.map((r) => (
        <li key={r.label}>
          <span className={`ud-dot is-${r.tone}`} aria-hidden="true" />
          <span>{r.label}</span>
          <b>{fmt(r.value)}</b>
        </li>
      ))}
    </ul>
  );
}

function Colleges({ rows }: { rows: Dash['collegeRows'] }) {
  if (!rows.length) return <p className="muted">No colleges yet.</p>;
  return (
    <div className="ud-table-wrap">
      <table className="ud-table">
        <thead>
          <tr>
            <th>College</th>
            <th className="num">Students</th>
            <th>Signed in</th>
            <th className="num">Simulations</th>
            <th className="num">Certificates</th>
            <th className="num">Applications</th>
            <th className="num">Placed</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => {
            const share = c.students ? c.signedIn / c.students : 0;
            return (
              <tr key={c.id}>
                <td title={c.fullName}>
                  <b>{c.name}</b>
                  <small>{c.fullName}</small>
                </td>
                <td className="num">{fmt(c.students)}</td>
                <td>
                  <span className="ud-meter" title={`${c.signedIn} of ${c.students}`}>
                    <span style={{ width: `${share * 100}%` }} className={share < 0.25 ? 'is-low' : ''} />
                  </span>
                  <small className="ud-meter-num">{pct(c.signedIn, c.students)}</small>
                </td>
                <td className="num">{fmt(c.simulationsStarted)}</td>
                <td className="num">{fmt(c.certificates)}</td>
                <td className="num">{fmt(c.applications)}</td>
                <td className="num">{fmt(c.placed)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** How far the university's own set-up got - for the platform team. */
function Setup({ t }: { t: TenantCard }) {
  const done = stepsDone(t);
  const next = SETUP_STEPS.find((s) => !done.has(s.key));
  return (
    <div className="ud-setup">
      <p>
        <b>University set-up</b> · {done.size} of {SETUP_STEPS.length} done
      </p>
      <ol className="ud-steps" aria-label="Set-up">
        {SETUP_STEPS.map((s) => (
          <li key={s.key} className={done.has(s.key) ? 'is-done' : ''} title={s.label}>
            {s.short}
          </li>
        ))}
      </ol>
      <Link to={`/platform/tenants/${t.id}`}>{next ? `Continue: ${next.label} →` : 'Review set-up →'}</Link>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="ud-kpis" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="ud-kpi ud-skel" />
      ))}
    </div>
  );
}
