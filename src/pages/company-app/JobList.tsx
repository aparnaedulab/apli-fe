import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { jobApi, type JobSummary } from '../../api/jobs';
import { payText } from '../student-app/Jobs';
import { useAccess } from './access';
import Frame from './Frame';
import { daysSince, fewWentOn, jobTypeText } from './people';
import { ChooseAll, Confirm, ManyBar, eachOf, tellBatch, useMany } from './Many';
import './jobs.css';
import './people.css';

/**
 * Every job the company has, answering what an owner opens it to ask: is
 * anybody waiting on me, is each one getting applicants, and what do I do
 * next. The jobs that need something come first.
 */

const DAY = 86_400_000;
const daysLeft = (j: JobSummary) => Math.ceil((new Date(j.deadline).getTime() - Date.now()) / DAY);
const dateText = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const msg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

const SORTS = { needs: 'Needs you first', opened: 'Most opened first', applied: 'Most applicants first', closing: 'Closing soonest first' };
type Sort = keyof typeof SORTS;

type Doing = 'extend' | 'close' | 'remove';

interface Next {
  text: string;
  /** Something to do, and not only something to know. */
  needs: boolean;
  go?: { label: string; to: string } | { label: string; does: Doing };
}

/** The one thing to do about a job, most pressing first. */
function nextFor(j: JobSummary): Next {
  const applicants = `/company/jobs/${j.id}/applicants`;
  const where = `/company/jobs/${j.id}?step=5`;
  const at = (s: string) => j.colleges.filter((c) => c.status === s).length;
  const left = daysLeft(j);

  if (j.status === 'DRAFT') {
    return {
      text: j.toFinish.length ? `${n(j.toFinish.length, 'thing')} left before you can publish it.` : 'Ready to publish.',
      needs: true,
      go: { label: j.toFinish.length ? 'Finish it' : 'Publish it', to: j.toFinish.length ? `/company/jobs/${j.id}` : where },
    };
  }
  if (j.stages.fresh) {
    const waited = j.waitingSince ? daysSince(j.waitingSince) : 0;
    return { text: `${n(j.stages.fresh, 'new applicant')} to look at.${waited >= 3 ? ` ${j.stages.fresh === 1 ? 'They have' : 'The first has'} waited ${waited} days.` : ''}`, needs: true, go: { label: 'Review applicants', to: `${applicants}?show=new` } };
  }
  const all = { label: 'See applicants', to: applicants };
  if (j.status === 'CLOSED') return { text: j.applicationCount ? `Closed after ${n(j.applicationCount, 'applicant')}.` : 'Closed with no applicants.', needs: false, go: j.applicationCount ? all : undefined };
  if (j.openings && j.stages.hired >= j.openings) {
    return { text: `${j.openings === 1 ? 'The opening is' : `All ${j.openings} openings are`} filled. Close it so no one else applies.`, needs: true, go: { label: 'Close this job', does: 'close' } };
  }
  if (!at('ACCEPTED')) {
    return at('PENDING')
      ? { text: `Students cannot see it yet: ${n(at('PENDING'), 'college has', 'colleges have')} not answered.`, needs: false, go: { label: 'Add more colleges', to: where } }
      : { text: 'No college has it, so no student can see it.', needs: true, go: { label: 'Choose colleges', to: where } };
  }
  if (left <= 0) return { text: 'Applications have ended. Keep it open longer, or close it.', needs: true, go: { label: 'Extend the date', does: 'extend' } };
  if (!j.applicationCount) {
    return left <= 7
      ? { text: `No one has applied, and it ends in ${n(left, 'day')}.`, needs: true, go: { label: 'Extend the date', does: 'extend' } }
      : { text: 'No one has applied yet.', needs: false, go: { label: 'Add more colleges', to: where } };
  }
  if (fewWentOn(j.opened, j.applicationCount)) {
    return { text: 'Many look, few apply. Check the pay, the description and who can apply.', needs: false, go: all };
  }
  if (j.stages.offered) return { text: `Waiting for ${n(j.stages.offered, 'answer')} to your offer${j.stages.offered === 1 ? '' : 's'}.`, needs: false, go: all };
  if (j.stages.interviewing) return { text: `${n(j.stages.interviewing, 'person', 'people')} in interviews.`, needs: false, go: all };
  return { text: 'Nothing waiting on you.', needs: false, go: all };
}

/** New applicants, then anything else to do, then the quiet ones, then closed. */
const order = (j: JobSummary) => (j.status === 'CLOSED' ? (j.stages.fresh ? 2 : 4) : j.status !== 'DRAFT' && j.stages.fresh ? 0 : nextFor(j).needs ? 1 : 3);

const FILTERS: { key: string; label: string; has: (j: JobSummary) => boolean }[] = [
  { key: 'ALL', label: 'All', has: () => true },
  { key: 'NEEDS', label: 'Needs you', has: (j) => nextFor(j).needs },
  { key: 'PUBLISHED', label: 'Open', has: (j) => j.status === 'PUBLISHED' },
  { key: 'DRAFT', label: 'Drafts', has: (j) => j.status === 'DRAFT' },
  { key: 'CLOSED', label: 'Closed', has: (j) => j.status === 'CLOSED' },
];

/** The narrower cuts beside the tabs. */
const MORE: { key: string; label: string; has: (j: JobSummary) => boolean }[] = [
  { key: 'all', label: 'Any job', has: () => true },
  { key: 'closing', label: 'Closing within 7 days', has: (j) => j.status === 'PUBLISHED' && daysLeft(j) > 0 && daysLeft(j) <= 7 },
  { key: 'waiting', label: 'Waiting for a college to answer', has: (j) => j.status === 'PUBLISHED' && j.colleges.some((c) => c.status === 'PENDING') },
  { key: 'none', label: 'No applicants yet', has: (j) => j.status === 'PUBLISHED' && j.applicationCount === 0 },
  { key: 'ended', label: 'Applications ended, still open', has: (j) => j.status === 'PUBLISHED' && daysLeft(j) <= 0 },
];

export function CompanyJobList() {
  const may = useAccess().edits('jobs');
  const [jobs, setJobs] = useState<JobSummary[] | null>(null);
  const [q, setQ] = useState('');
  const [only, setOnly] = useState('ALL');
  const [sort, setSort] = useState<Sort>('needs');
  const [more, setMore] = useState('all');
  const [kind, setKind] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  const load = useCallback(
    () =>
      jobApi
        .list()
        .then(setJobs)
        .catch((e) => setError(msg(e, 'Could not load your jobs.'))),
    [],
  );
  useEffect(() => void load(), [load]);

  const list = jobs ?? [];
  const needle = q.trim().toLowerCase();
  const shown = list
    .filter(FILTERS.find((f) => f.key === only)!.has)
    .filter((j) => !needle || `${j.title} ${j.location ?? ''}`.toLowerCase().includes(needle))
    .filter(MORE.find((m) => m.key === more)!.has)
    .filter((j) => !kind || j.jobType === kind)
    .sort((a, b) => {
      if (sort === 'opened' && a.opened !== b.opened) return b.opened - a.opened;
      if (sort === 'applied' && a.applicationCount !== b.applicationCount) return b.applicationCount - a.applicationCount;
      // Only an open job is closing.
      if (sort === 'closing' && a.status !== b.status) return Number(b.status === 'PUBLISHED') - Number(a.status === 'PUBLISHED');
      return (sort === 'closing' ? 0 : order(a) - order(b)) || a.deadline.localeCompare(b.deadline);
    });

  const open = list.filter((j) => j.status === 'PUBLISHED');
  const fresh = list.reduce((s, j) => s + (j.status === 'DRAFT' ? 0 : j.stages.fresh), 0);
  // One clear leader among the open jobs, or nobody is marked.
  const [first, second] = [...open].sort((a, b) => b.opened - a.opened);
  const favourite = first && second && first.opened > second.opened ? first.id : null;
  const closing = open.filter((j) => daysLeft(j) > 0 && daysLeft(j) <= 7).length;
  const kinds = [...new Set(list.map((j) => j.jobType))];
  const many = useMany(shown, (j) => j.id);

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap sa-ov-head">
          <div>
            <h1>Your jobs</h1>
            <p className="sa-lede">
              {jobs?.length
                ? [n(open.length, 'open job'), n(fresh, 'new applicant'), closing > 0 && `${closing} closing this week`].filter(Boolean).join(' · ')
                : 'Post a job to colleges and university departments, and follow everyone who applies.'}
            </p>
          </div>
          {may && (
            <Link to="/company/jobs/new" className="sa-btn">
              Post a job <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      </section>

      <div className="sa-wrap sa-body">
        {error && <p className="sa-alert">{error}</p>}
        <p className={said ? 'jl-said' : ''} role="status">
          {said}
        </p>
        {!jobs && !error && <p className="sa-loading">Loading…</p>}

        {jobs?.length === 0 && (
          <div className="jl-empty">
            <b>No jobs yet</b>
            <p>Say what the role is, who can apply and the rounds they go through. Each college or university department approves it, then its students can apply.</p>
            {may && (
              <Link to="/company/jobs/new" className="sa-btn">
                Post your first job
              </Link>
            )}
          </div>
        )}

        {list.length > 0 && (
          <div className="ja-bar">
            <div className="jb-seg" role="tablist" aria-label="Jobs">
              {FILTERS.map((f) => (
                <button key={f.key} type="button" role="tab" aria-selected={only === f.key} className={only === f.key ? 'is-on' : ''} onClick={() => setOnly(f.key)}>
                  {f.label} <span>{list.filter(f.has).length}</span>
                </button>
              ))}
            </div>
            <div className="jl-find">
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Order">
                {Object.entries(SORTS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <input className="jb-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a job or a city" aria-label="Search jobs" />
            </div>
            <div className="jl-find">
              <select value={more} onChange={(e) => setMore(e.target.value)} aria-label="Show">
                {MORE.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label} ({list.filter((j) => FILTERS.find((f) => f.key === only)!.has(j) && m.has(j)).length})
                  </option>
                ))}
              </select>
              {kinds.length > 1 && (
                <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type">
                  <option value="">Every type</option>
                  {kinds.map((k) => (
                    <option key={k} value={k}>
                      {jobTypeText(k)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        )}
        {may && many.chosen.length > 0 && (
          <JobsBar
            chosen={many.chosen}
            onClear={many.clear}
            onDone={(text) => {
              setSaid(text);
              many.clear();
              void load();
            }}
          />
        )}
        {may && shown.length > 1 && <ChooseAll total={shown.length} all={many.all} onToggle={many.toggleAll} />}
        {list.length > 0 && shown.length === 0 && (
          <p className="sa-empty">{only === 'NEEDS' && !needle ? 'Nothing needs you right now.' : 'No jobs match that.'}</p>
        )}

        <ul className="jl-grid">
          {shown.map((j) => (
            <JobCard
              key={j.id}
              job={j}
              may={may}
              picked={many.has(j)}
              onPick={() => many.toggle(j)}
              favourite={j.id === favourite}
              onDone={(text) => {
                setSaid(text);
                void load();
              }}
            />
          ))}
        </ul>
      </div>
    </Frame>
  );
}

function JobCard({
  job: j,
  may,
  favourite,
  picked,
  onPick,
  onDone,
}: {
  job: JobSummary;
  may: boolean;
  favourite: boolean;
  picked: boolean;
  onPick: () => void;
  onDone: (said: string) => void;
}) {
  const navigate = useNavigate();
  const [doing, setDoing] = useState<Doing | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = nextFor(j);
  const home = j.status === 'DRAFT' ? `/company/jobs/${j.id}` : `/company/jobs/${j.id}/applicants`;
  const left = daysLeft(j);

  async function run(call: () => Promise<unknown>, said?: string) {
    setBusy(true);
    setError(null);
    try {
      await call();
      setDoing(null);
      if (said) onDone(said);
    } catch (e) {
      setError(msg(e, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  const copy = () => run(() => jobApi.copy(j.id).then((made) => navigate(`/company/jobs/${made.id}`)));
  const open = j.status === 'PUBLISHED';
  const items: MenuItem[] = [
    { label: j.status === 'DRAFT' ? (may ? 'Edit the draft' : 'Open the draft') : 'Job details', act: () => navigate(`/company/jobs/${j.id}`) },
    ...(may
      ? [
          { label: 'Copy as a new job', act: () => void copy() },
          ...(open
            ? [
                { label: 'Extend the closing date', act: () => setDoing('extend') },
                { label: 'Choose more colleges', act: () => navigate(`/company/jobs/${j.id}?step=5`) },
                { label: 'Close this job', act: () => setDoing('close') },
              ]
            : []),
          ...(j.status === 'DRAFT' ? [{ label: 'Delete this draft', act: () => setDoing('remove') }] : []),
        ]
      : []),
  ];

  return (
    <li className={`${next.needs ? 'needs-you' : ''} ${picked ? 'is-picked' : ''}`}>
      <div className="jl-top">
        <p>
          {may && <input type="checkbox" className="jl-pick" checked={picked} onChange={onPick} aria-label={`Choose ${j.title}`} />}
          <span className={`jl-pill is-${j.status.toLowerCase()}`}>{open ? 'Open' : j.status === 'DRAFT' ? 'Draft' : 'Closed'}</span>
          {open && (
            <span className={left <= 7 ? 'is-soon' : ''}>
              {left <= 0 ? `Ended ${dateText(j.deadline)}` : left === 1 ? 'Last day to apply' : `${left} days left to apply`}
            </span>
          )}
        </p>
        <Menu label={`More for ${j.title}`} items={items} />
      </div>

      <div className="jl-what">
        <h2>
          <Link to={home}>{j.title}</Link>
        </h2>
        <p>{[jobTypeText(j.jobType), j.location, j.openings && n(j.openings, 'opening')].filter(Boolean).join(' · ')}</p>
        {(j.ctcMin || j.ctcMax || j.stipendPerMonth) && <p className="jl-pay">{payText(j)}</p>}
        {open && (
          <div className="jl-where">
            <Colleges list={j.colleges} />
          </div>
        )}
      </div>

      {j.status !== 'DRAFT' && (
        <p className="jl-interest">
          {j.opened ? (
            <>
              <b>{n(j.opened, 'student')}</b> opened it, <b>{j.applicationCount}</b> applied
              {open && j.openedThisWeek > 0 && j.openedThisWeek < j.opened && ` · ${j.openedThisWeek} new this week`}
            </>
          ) : (
            'No student has opened it yet'
          )}
          {favourite && ' '}
          {favourite && <span>Most opened</span>}
        </p>
      )}
      {j.status !== 'DRAFT' && (
        <ol className="jl-stages">
          {(
            [
              ['new', 'New', j.stages.fresh],
              ['interviewing', 'Interviewing', j.stages.interviewing],
              ['offered', 'Offered', j.stages.offered],
              ['hired', j.openings ? `Hired of ${j.openings}` : 'Hired', j.stages.hired],
            ] as [string, string, number][]
          ).map(([key, label, count]) => (
            <li key={key}>
              <Link to={`/company/jobs/${j.id}/applicants?show=${key}`} className={count ? `has-some is-${key}` : ''}>
                <b>{count}</b> {label}
              </Link>
            </li>
          ))}
        </ol>
      )}

      {error && <p className="sa-alert">{error}</p>}
      {doing === 'extend' ? (
        <Extend job={j} busy={busy} onCancel={() => setDoing(null)} onSave={(iso) => void run(() => jobApi.extend(j.id, iso), `${j.title} is open until ${dateText(iso)}. The colleges have been told.`)} />
      ) : doing ? (
        <div className="ja-close jl-ask" role="alertdialog" aria-label={doing === 'close' ? 'Close this job' : 'Delete this draft'}>
          <p>
            {doing === 'close' ? (
              <>
                <b>Close this job?</b> No one else can apply, and you cannot open it again. Everyone who applied stays here.
              </>
            ) : (
              <>
                <b>Delete this draft?</b> It cannot be brought back.
              </>
            )}
          </p>
          <div className="cst-actions">
            <button type="button" className="sa-quiet" disabled={busy} onClick={() => setDoing(null)}>
              Keep it
            </button>
            <button
              type="button"
              className="sa-btn is-small"
              disabled={busy}
              onClick={() => void (doing === 'close' ? run(() => jobApi.close(j.id), `${j.title} is closed.`) : run(() => jobApi.remove(j.id), `The draft ${j.title} is deleted.`))}
            >
              {busy ? 'One moment…' : doing === 'close' ? 'Yes, close it' : 'Yes, delete it'}
            </button>
          </div>
        </div>
      ) : (
        <div className="jl-next">
          <p>{next.text}</p>
          {next.go &&
            ('to' in next.go ? (
              <Link to={next.go.to} className={`sa-btn is-small ${next.needs ? '' : 'is-ghost'}`}>
                {may || j.status !== 'DRAFT' ? next.go.label : 'Open'}
              </Link>
            ) : (
              may && (
                <button type="button" className="sa-btn is-small" onClick={() => setDoing((next.go as { does: Doing }).does)}>
                  {next.go.label}
                </button>
              )
            ))}
        </div>
      )}
    </li>
  );
}

/** Where students can see it. One college is named; more are counted, with the names a press away. */
function Colleges({ list }: { list: JobSummary['colleges'] }) {
  if (!list.length) return <>Not sent to any college</>;
  const of = (s: string) => list.filter((c) => c.status === s);
  const [yes, wait, no] = [of('ACCEPTED'), of('PENDING'), of('DECLINED')];
  if (list.length === 1) {
    return <>{yes.length ? 'Live at ' : wait.length ? 'Waiting for ' : 'Declined by '}{list[0]!.name}</>;
  }
  return (
    <details className="jl-colleges">
      <summary>
        {[yes.length && `Live at ${n(yes.length, 'college')}`, wait.length && `${wait.length} still to answer`, no.length && `${no.length} declined`].filter(Boolean).join(', ')}
      </summary>
      <ul>
        {[...yes, ...wait, ...no].map((c) => (
          <li key={c.name}>
            {c.name}: {c.status === 'ACCEPTED' ? 'live' : c.status === 'PENDING' ? 'still to answer' : 'declined'}
          </li>
        ))}
      </ul>
    </details>
  );
}

function Extend({ job: j, busy, onCancel, onSave }: { job: JobSummary; busy: boolean; onCancel: () => void; onSave: (iso: string) => void }) {
  const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  const earliest = new Date(Math.max(new Date(j.deadline).getTime(), Date.now()) + DAY);
  const [day, setDay] = useState(local(new Date(earliest.getTime() + 13 * DAY)));
  return (
    <form
      className="ja-close jl-ask"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onSave(new Date(`${day}T23:59:00`).toISOString());
      }}
    >
      <label>
        <b>Keep it open until</b>
        <input type="date" required min={local(earliest)} max={local(new Date(Date.now() + 365 * DAY))} value={day} onChange={(e) => setDay(e.target.value)} autoFocus />
        <small>It is {dateText(j.deadline)} now. You can only make it later, and the colleges are told.</small>
      </label>
      <div className="cst-actions">
        <button type="button" className="sa-quiet" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="sa-btn is-small" disabled={busy || !day}>
          {busy ? 'Saving…' : 'Extend the date'}
        </button>
      </div>
    </form>
  );
}

interface MenuItem {
  label: string;
  act: () => void;
}

function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className="jl-more" ref={box}>
      <button type="button" className="jl-more-btn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div className="sa-menu" role="menu">
          {items.map((i) => (
            <button
              key={i.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                i.act();
              }}
            >
              {i.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * What can be done to several jobs at once: give them longer, close them, or
 * delete drafts. Each fits only some jobs; the bar says how many, and the
 * answer names any it could not do.
 */
function JobsBar({ chosen, onClear, onDone }: { chosen: JobSummary[]; onClear: () => void; onDone: (said: string) => void }) {
  const [open, setOpen] = useState<Doing | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = chosen.filter((j) => j.status === 'PUBLISHED');
  const drafts = chosen.filter((j) => j.status === 'DRAFT');
  const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  const latest = live.reduce((m, j) => Math.max(m, new Date(j.deadline).getTime()), Date.now());
  const earliest = new Date(latest + DAY);
  const [day, setDay] = useState(local(new Date(earliest.getTime() + 13 * DAY)));
  const show = (d: Doing) => {
    setError(null);
    setOpen((cur) => (cur === d ? null : d));
  };

  async function run(items: JobSummary[], call: (j: JobSummary) => Promise<unknown>, verb: string) {
    setBusy(true);
    setError(null);
    try {
      const r = await eachOf(items, (j) => j.title, call);
      setOpen(null);
      onDone(tellBatch(r.done, 'job', verb, r.skipped));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ManyBar
      label={n(chosen.length, 'job') + ' chosen'}
      error={error}
      onClear={onClear}
      actions={
        <>
          {live.length > 0 && (
            <button type="button" className={`sa-btn is-small is-ghost ${open === 'extend' ? 'is-on' : ''}`} onClick={() => show('extend')}>
              Extend the closing date
            </button>
          )}
          {live.length > 0 && (
            <button type="button" className={`sa-btn is-small is-ghost ${open === 'close' ? 'is-on' : ''}`} onClick={() => show('close')}>
              Close
            </button>
          )}
          {drafts.length > 0 && (
            <button type="button" className={`sa-btn is-small is-ghost ${open === 'remove' ? 'is-on' : ''}`} onClick={() => show('remove')}>
              Delete drafts
            </button>
          )}
        </>
      }
    >
      {open === 'extend' && (
        <form
          className="bb-form"
          onSubmit={(e) => {
            e.preventDefault();
            const iso = new Date(`${day}T23:59:00`).toISOString();
            void run(live, (j) => jobApi.extend(j.id, iso), `open until ${dateText(iso)}; their colleges have been told`);
          }}
        >
          <p>
            <b>Keep {n(live.length, 'open job')} open until</b> one date.{' '}
            {chosen.length > live.length && `${n(chosen.length - live.length, 'draft or closed job', 'drafts or closed jobs')} left as they are. `}
            A date can only be made later, and each job's colleges are told.
          </p>
          <input type="date" required min={local(earliest)} max={local(new Date(Date.now() + 365 * DAY))} value={day} onChange={(e) => setDay(e.target.value)} />
          <Confirm busy={busy} yes={`Extend ${live.length}`} onCancel={() => setOpen(null)} />
        </form>
      )}
      {open === 'close' && (
        <form
          className="bb-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(live, (j) => jobApi.close(j.id), 'closed');
          }}
        >
          <p>
            <b>Close {n(live.length, 'job')}?</b> No one else can apply, and you cannot open them again. Everyone who applied stays.
          </p>
          <Confirm busy={busy} yes={`Yes, close ${live.length}`} onCancel={() => setOpen(null)} />
        </form>
      )}
      {open === 'remove' && (
        <form
          className="bb-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(drafts, (j) => jobApi.remove(j.id), 'deleted');
          }}
        >
          <p>
            <b>Delete {n(drafts.length, 'draft')}?</b> They cannot be brought back. Open and closed jobs are left as they are.
          </p>
          <Confirm busy={busy} yes={`Yes, delete ${drafts.length}`} onCancel={() => setOpen(null)} />
        </form>
      )}
    </ManyBar>
  );
}
