import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { companyAppApi, STATUS_LABEL, type CompanySimRow } from '../../api/companyApp';
import { LEVEL_LABEL } from '../../api/studentApp';
import Frame from './Frame';
import { useAccess } from './access';
import { daysSince, fewWentOn } from './people';
import './jobs.css';

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

interface Next {
  text: string;
  /** Something to do, and not only something to know. */
  needs: boolean;
  go: { label: string; to: string };
}

/** The one thing to do about a simulation, following its life: write, check, live, review, retire. */
function nextFor(s: CompanySimRow): Next {
  const page = `/company/simulations/${s.id}`;
  if (s.students.toReview) {
    const waited = s.waitingSince ? daysSince(s.waitingSince) : 0;
    return {
      text: `${n(s.students.toReview, 'student is', 'students are')} waiting for your review.${waited >= 3 ? ` The first has waited ${waited} days.` : ''}`,
      needs: true,
      go: { label: 'Review their work', to: `/company/reviews?sim=${s.id}` },
    };
  }
  if (s.status === 'DRAFT') return { text: 'Not sent to Apli.ai yet, so no student can see it.', needs: true, go: { label: 'Finish it', to: page } };
  if (s.status === 'CHANGES_ASKED') {
    return { text: `Apli.ai asked for changes${s.reviewNote ? `: “${s.reviewNote}”` : '.'}`, needs: true, go: { label: 'Make the changes', to: page } };
  }
  if (s.status === 'SUBMITTED') {
    return { text: `Apli.ai is checking it.${s.submittedAt ? ` You sent it on ${when(s.submittedAt)}.` : ''}`, needs: false, go: { label: 'View it', to: page } };
  }

  const how = { label: 'See how it is going', to: `${page}/analytics` };
  if (s.status === 'RETIRED') return { text: `Closed to new students. You approved ${n(s.students.verified, 'student')}.`, needs: false, go: how };
  const asStudent = { label: 'See what students see', to: page };
  if (fewWentOn(s.opened, s.started)) return { text: 'Many look, few start. Read its title, summary and hours as a student would.', needs: false, go: asStudent };
  if (!s.started) return { text: 'No one has started it yet.', needs: false, go: asStudent };
  if (s.stoppedAt && s.stoppedAt.count >= 2) {
    return {
      text: `${s.stoppedAt.count} students stopped at task ${s.stoppedAt.position}, “${s.stoppedAt.title}”.`,
      needs: false,
      go: { label: 'See where they stop', to: `${page}/analytics#tasks` },
    };
  }
  return { text: 'Nothing waiting on you.', needs: false, go: how };
}

/** Work to review, then anything else to do, then the quiet ones, then retired. */
const order = (s: CompanySimRow) => (s.students.toReview ? 0 : nextFor(s).needs ? 1 : s.status === 'RETIRED' ? 3 : 2);
const SORTS: Record<string, { label: string; by: (a: CompanySimRow, b: CompanySimRow) => number }> = {
  needs: { label: 'Needs you first', by: (a, b) => order(a) - order(b) || (a.waitingSince ?? '').localeCompare(b.waitingSince ?? '') },
  opened: { label: 'Most opened first', by: (a, b) => b.opened - a.opened },
  started: { label: 'Most started first', by: (a, b) => b.started - a.started },
  rated: { label: 'Best rated first', by: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) },
};

type Only = 'ALL' | 'NEEDS' | 'LIVE' | 'DRAFT' | 'CHECK' | 'RETIRED';
const GROUPS: { key: Only; label: string; has: (s: CompanySimRow) => boolean }[] = [
  { key: 'ALL', label: 'All', has: () => true },
  { key: 'NEEDS', label: 'Needs you', has: (s) => nextFor(s).needs },
  { key: 'LIVE', label: 'Live', has: (s) => s.status === 'LIVE' },
  { key: 'DRAFT', label: 'To finish', has: (s) => s.status === 'DRAFT' || s.status === 'CHANGES_ASKED' },
  { key: 'CHECK', label: 'With Apli.ai', has: (s) => s.status === 'SUBMITTED' },
  { key: 'RETIRED', label: 'Retired', has: (s) => s.status === 'RETIRED' },
];

/** Every simulation the company has written, each with how students take to it and the next thing to do. */
export function CompanySimulationList() {
  const { edits } = useAccess();
  const [rows, setRows] = useState<CompanySimRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [only, setOnly] = useState<Only>('ALL');
  const [sort, setSort] = useState('needs');
  const list = rows ?? [];
  const of = (k: Only) => list.filter(GROUPS.find((g) => g.key === k)!.has);
  const needle = q.trim().toLowerCase();
  const shown = of(only)
    .filter((r) => !needle || `${r.title} ${r.field}`.toLowerCase().includes(needle))
    .sort((a, b) => SORTS[sort]!.by(a, b) || b.updatedAt.localeCompare(a.updatedAt));

  useEffect(() => {
    companyAppApi
      .simulations()
      .then(setRows)
      .catch((e) => setError(message(e, 'Could not load your simulations.')));
  }, []);

  const live = of('LIVE');
  // One clear leader among the live ones, or nobody is marked.
  const [first, second] = [...live].sort((a, b) => b.opened - a.opened);
  const favourite = first && second && first.opened > second.opened ? first.id : null;
  const started = list.reduce((t, s) => t + s.started, 0);
  const toReview = list.reduce((t, s) => t + s.students.toReview, 0);

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap sa-ov-head">
          <div>
            <h1>Your simulations</h1>
            <p className="sa-lede">
              {list.length
                ? [`${live.length} live`, `started ${n(started, 'time')}`, toReview > 0 && `${toReview} to review`].filter(Boolean).join(' · ')
                : 'Write one here, send it to Apli.ai to check, and students can start once it is live.'}
            </p>
          </div>
          {edits('simulations') && (
            <Link to="/company/simulations/new" className="sa-btn">
              New simulation <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      </section>

      <div className="sa-wrap sa-body">
        {error && <p className="sa-alert">{error}</p>}
        {!rows && !error && <p className="sa-loading">Loading…</p>}
        {rows && rows.length === 0 && (
          <div className="sa-empty ca-start">
            <b>No simulations yet</b>
            <span>Think of a real problem from a week in the job, and split it into two to six tasks.</span>
            {edits('simulations') && (
              <Link to="/company/simulations/new" className="sa-btn">
                Write the first one
              </Link>
            )}
          </div>
        )}
        {list.length > 0 && (
          <div className="ja-bar">
            <div className="jb-seg" role="tablist" aria-label="Simulations">
              {GROUPS.map((g) => (
                <button key={g.key} type="button" role="tab" aria-selected={only === g.key} className={only === g.key ? 'is-on' : ''} onClick={() => setOnly(g.key)}>
                  {g.label} <span>{of(g.key).length}</span>
                </button>
              ))}
            </div>
            <div className="jl-find">
              <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Order">
                {Object.entries(SORTS).map(([k, s]) => (
                  <option key={k} value={k}>
                    {s.label}
                  </option>
                ))}
              </select>
              <input className="jb-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a title or field" aria-label="Search simulations" />
            </div>
          </div>
        )}
        {list.length > 0 && shown.length === 0 && (
          <p className="sa-empty">{only === 'NEEDS' && !needle ? 'Nothing needs you right now.' : 'No simulations match that.'}</p>
        )}
        <ul className="jl-grid">
          {shown.map((s) => (
            <SimCard key={s.id} sim={s} favourite={s.id === favourite} />
          ))}
        </ul>
      </div>
    </Frame>
  );
}

function SimCard({ sim: s, favourite }: { sim: CompanySimRow; favourite: boolean }) {
  const { sees, edits } = useAccess();
  const next = nextFor(s);
  const page = `/company/simulations/${s.id}`;
  // Work can still come in on a retired one: those part way through may finish.
  const out = s.status === 'LIVE' || s.status === 'RETIRED';
  const analytics = `${page}/analytics`;
  const workOf = (show: string) => (sees('work') ? `/company/reviews?${show}sim=${s.id}` : analytics);
  // Reviewing needs Students' work; finishing one needs to be allowed to change simulations.
  const go = next.go.to.startsWith('/company/reviews') && !sees('work') ? null : !out && !edits('simulations') ? { label: 'View it', to: page } : next.go;

  const stages: [string, string, number, string][] = [
    ['working', 'Working', s.students.working, analytics],
    ['new', 'To review', s.students.toReview, workOf('')],
    ['hired', 'Approved', s.students.verified, workOf('show=approved&')],
    ['stopped', 'Stopped', s.students.stopped, `${analytics}#tasks`],
  ];

  return (
    <li className={next.needs ? 'needs-you' : ''}>
      <div className="jl-top">
        <p>
          <span className={`ca-chip is-${s.status.toLowerCase()}`}>{STATUS_LABEL[s.status]}</span>
          {s.rating !== null && (
            <span>
              Rated {s.rating} of 5 by {n(s.ratings, 'student')}
            </span>
          )}
        </p>
        {out && !next.go.to.includes('/analytics') && (
          <Link to={analytics} className="sa-link is-small">
            Analytics
          </Link>
        )}
      </div>

      <div className="jl-what">
        <h2>
          <Link to={page}>{s.title}</Link>
        </h2>
        <p>{[s.field, LEVEL_LABEL[s.level], n(s.tasks, 'task'), n(s.hours, 'hour')].join(' · ')}</p>
      </div>

      {out && (
        <>
          <p className="jl-interest">
            {s.opened ? (
              <>
                <b>{n(s.opened, 'student')}</b> opened it, <b>{s.started}</b> started
                {s.openedThisWeek > 0 && s.openedThisWeek < s.opened && ` · ${s.openedThisWeek} new this week`}
              </>
            ) : (
              'No student has opened it yet'
            )}
            {favourite && ' '}
            {favourite && <span>Most opened</span>}
          </p>
          <ol className="jl-stages">
            {stages.map(([key, label, count, to]) => (
              <li key={key}>
                <Link to={to} className={count ? `has-some is-${key}` : ''}>
                  <b>{count}</b> {label}
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}

      <div className="jl-next">
        <p>{next.text}</p>
        {go && (
          <Link to={go.to} className={`sa-btn is-small ${next.needs ? '' : 'is-ghost'}`}>
            {go.label}
          </Link>
        )}
      </div>
    </li>
  );
}
