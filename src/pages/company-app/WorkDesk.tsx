import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { applicantApi, type ApplicantDetail } from '../../api/applications';
import { companyAppApi, type CompanyStudent, type HandedIn } from '../../api/companyApp';
import InviteToInterview from '../../components/InviteToInterview';
import Frame from './Frame';
import { useAccess } from './access';
import { OfferButton } from './Offers';
import { daysSince, jobTypeText, STAGE, useFromTop, WORK_STATUS, Worth } from './people';
import { Background, Card, Part, Progress, WorkCard } from './Student';
import { ReviewDecision, WorkRead } from './Work';
import { ChooseAll, Confirm, ManyBar, count, eachOf, tellBatch, useMany } from './Many';

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const daysText = (n: number) => (n < 1 ? 'Same day' : `${n} ${n === 1 ? 'day' : 'days'}`);

const SHOW = {
  waiting: { label: 'To review', status: 'IN_REVIEW', none: 'Nothing is waiting for you. When students hand in work on your simulations, it appears here.' },
  back: { label: 'Sent back', status: 'NEEDS_WORK', none: 'No one is making changes right now.' },
  approved: { label: 'Approved', status: 'COMPLETED', none: 'You have not approved any work yet.' },
} as const;
type Show = keyof typeof SHOW;

const share = (t: HandedIn['tests']) => (t ? t.score / t.total : -1);
const SORTS: Record<string, { label: string; by: (a: HandedIn, b: HandedIn) => number }> = {
  oldest: { label: 'Waiting longest first', by: (a, b) => a.submittedAt.localeCompare(b.submittedAt) },
  newest: { label: 'Newest first', by: (a, b) => b.submittedAt.localeCompare(a.submittedAt) },
  tests: { label: 'Best tests first', by: (a, b) => share(b.tests) - share(a.tests) || share(b.firstTry) - share(a.firstTry) },
};

/**
 * Students' work on the company's simulations: who handed in on the left, and
 * on the right the one being read - how they did, the work itself against
 * what each task asked for, and who they are. Deciding opens the next one.
 */
export default function WorkDesk() {
  const [items, setItems] = useState<HandedIn[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('oldest');
  /** What the last decision did. Gone once they look at somebody else. */
  const [said, setSaid] = useState<string | null>(null);
  const [college, setCollege] = useState('');
  const [minTests, setMinTests] = useState('');
  const [within, setWithin] = useState('');
  const mayDecide = useAccess().edits('work');

  useEffect(() => {
    companyAppApi
      .reviews()
      .then(setItems)
      .catch((e) => setError(message(e, 'Could not load the work.')));
  }, []);

  // What is shown lives in the address, so a simulation's card can link to its own work.
  const asked = params.get('show') as Show | null;
  const show: Show = asked && asked in SHOW ? asked : 'waiting';
  const sim = params.get('sim') ?? '';
  const who = params.get('work');
  const go = (next: { show?: Show; sim?: string; work?: string | null }) => {
    const to = { show, sim, work: null, ...next };
    setSaid(null);
    setParams({ ...(to.show === 'waiting' ? {} : { show: to.show }), ...(to.sim ? { sim: to.sim } : {}), ...(to.work ? { work: to.work } : {}) }, { replace: true });
  };

  const all = items ?? [];
  const sims = [...new Map(all.map((r) => [r.simulation.id, r.simulation.title]))].sort((a, b) => a[1].localeCompare(b[1]));
  const mine = all.filter((r) => !sim || r.simulation.id === sim);
  const needle = q.trim().toLowerCase();
  const colleges = [...new Set(all.map((r) => r.student.college ?? ''))].sort((a, b) => a.localeCompare(b));
  const shown = mine
    .filter((r) => r.status === SHOW[show].status && (!needle || `${r.student.name} ${r.student.college ?? ''}`.toLowerCase().includes(needle)))
    .filter((r) => !college || (r.student.college ?? '') === college)
    .filter((r) => !minTests || (r.tests !== null && (r.tests.score / r.tests.total) * 100 >= Number(minTests)))
    .filter((r) => !within || Date.now() - new Date(r.submittedAt).getTime() <= Number(within) * 86_400_000)
    .sort(SORTS[sort]!.by);
  const many = useMany(shown, (r) => r.runId);
  const picking = mayDecide && show === 'waiting';

  const elsewhere = sim ? all.filter((r) => r.status === SHOW[show].status && r.simulation.id !== sim).length : 0;

  // Whoever was decided on leaves this list: the one who took their place is next.
  const at = useRef(0);
  const found = shown.findIndex((r) => r.runId === who);
  if (found >= 0) at.current = found;
  const index = found >= 0 ? found : who ? Math.min(at.current, shown.length - 1) : 0;
  const item = shown[index];

  return (
    <Frame toReview={items?.filter((r) => r.status === 'IN_REVIEW').length}>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <h1>Students' work</h1>
          <p className="sa-lede">Read what they handed in, then approve it for a verified certificate or send it back with a note.</p>
        </div>
      </section>
      <div className="sa-wrap sa-body">
        {error && <p className="sa-alert">{error}</p>}
        {!items && !error && <p className="sa-loading">Loading…</p>}
        {items && (
          <>
            <div className="ja-bar">
              <div className="jb-seg" role="tablist" aria-label="Work">
                {(Object.keys(SHOW) as Show[]).map((k) => (
                  <button key={k} type="button" role="tab" aria-selected={show === k} className={show === k ? 'is-on' : ''} onClick={() => go({ show: k })}>
                    {SHOW[k].label} <span>{mine.filter((r) => r.status === SHOW[k].status).length}</span>
                  </button>
                ))}
              </div>
              {(sims.length > 1 || sim) && (
                <div className="jl-find">
                  <select value={sim} onChange={(e) => go({ sim: e.target.value })} aria-label="Simulation">
                    <option value="">All simulations</option>
                    {/* Linked to from a simulation nobody has handed in yet. */}
                    {sim && !sims.some(([id]) => id === sim) && <option value={sim}>This simulation</option>}
                    {sims.map(([id, title]) => (
                      <option key={id} value={id}>
                        {title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div className="jl-find of-filters">
              {colleges.length > 1 && (
                <select value={college} onChange={(e) => setCollege(e.target.value)} aria-label="College or department">
                  <option value="">Every college or department</option>
                  {colleges.map((c) => (
                    <option key={c || '-'} value={c}>
                      {c || 'College not given'}
                    </option>
                  ))}
                </select>
              )}
              <select value={minTests} onChange={(e) => setMinTests(e.target.value)} aria-label="Test score">
                <option value="">Any test score</option>
                <option value="100">All test answers right</option>
                <option value="80">Tests 80% or more</option>
                <option value="60">Tests 60% or more</option>
              </select>
              <select value={within} onChange={(e) => setWithin(e.target.value)} aria-label="Handed in">
                <option value="">Handed in any time</option>
                <option value="7">In the last 7 days</option>
                <option value="30">In the last 30 days</option>
              </select>
            </div>
            <p className={said ? 'jl-said' : ''} role="status">
              {said}
            </p>
            {picking && many.chosen.length > 0 && (
              <ApproveBar
                chosen={many.chosen}
                onClear={many.clear}
                onDone={(text, next) => {
                  setSaid(text);
                  many.clear();
                  if (next) setItems(next);
                }}
              />
            )}
            {shown.length === 0 && !needle && !college && !minTests && !within ? (
              <div className="sa-empty">
                {elsewhere > 0 ? (
                  <>
                    <p>{show === 'waiting' ? 'Nothing is waiting on this simulation.' : 'Nothing here for this simulation.'}</p>
                    <button type="button" className="sa-btn is-small is-ghost" onClick={() => go({ sim: '' })}>
                      {show === 'waiting' ? `Review the ${elsewhere} on your other simulations` : `See the ${elsewhere} on your other simulations`}
                    </button>
                  </>
                ) : (
                  SHOW[show].none
                )}
              </div>
            ) : (
              <div className={`wd ${who && item ? 'is-reading' : ''}`}>
                <div className="wd-side">
                  <input className="jb-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a name or college" aria-label="Search the work" />
                  <select className="wd-sim" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Order">
                    {Object.entries(SORTS).map(([k, s]) => (
                      <option key={k} value={k}>
                        {k === 'oldest' && show !== 'waiting' ? 'Oldest first' : s.label}
                      </option>
                    ))}
                  </select>
                  {shown.length === 0 && <p className="wd-count">No one matches that.</p>}
                  {picking && <ChooseAll total={shown.length} all={many.all} onToggle={many.toggleAll} />}
                  <ul className="wd-list">
                    {shown.map((r) => (
                      <li key={r.runId} className={picking ? 'wd-pick' : ''}>
                        {picking && <input type="checkbox" checked={many.has(r)} onChange={() => many.toggle(r)} aria-label={`Choose ${r.student.name}'s work`} />}
                        <button type="button" aria-pressed={item?.runId === r.runId} className={item?.runId === r.runId ? 'is-on' : ''} onClick={() => go({ work: r.runId })}>
                          <b>{r.student.name}</b>
                          <span>{r.simulation.title}</span>
                          <span className="ap-why">
                            {r.tests && (
                              <i className={r.tests.score === r.tests.total ? 'is-good' : ''}>
                                Tests {r.tests.score}/{r.tests.total}
                              </i>
                            )}
                            {show === 'waiting' && r.reviewNote && <i>New version</i>}
                            <i>{dateLine(r)}</i>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                <section className="wd-pane" aria-label="Their work">
                  {item && (
                    <Reading
                      key={item.runId}
                      item={item}
                      place={{ index, total: shown.length }}
                      onMove={(step) => go({ work: shown[index + step]?.runId })}
                      onBack={() => go({ work: null })}
                      onDecided={(next, text) => {
                        // Held in the address, so the next one opens though this one leaves the list.
                        go({ work: item.runId });
                        setSaid(text);
                        setItems(next);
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

/**
 * Approving several pieces of work at once, for the clear passes. Work with
 * answers the same as another student's is never approved in a batch: it is
 * left out, to be read one at a time.
 */
function ApproveBar({ chosen, onClear, onDone }: { chosen: HandedIn[]; onClear: () => void; onDone: (said: string, next?: HandedIn[]) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const flagged = chosen.filter((r) => r.sameAsAnother.length > 0);
  const clear = chosen.filter((r) => r.sameAsAnother.length === 0 && r.status === 'IN_REVIEW');

  async function approve() {
    setBusy(true);
    let latest: HandedIn[] | undefined;
    const r = await eachOf(clear, (x) => x.student.name, async (x) => {
      latest = await companyAppApi.decide(x.runId, 'approve', note.trim() || undefined);
    });
    setBusy(false);
    setOpen(false);
    setNote('');
    const left = flagged.map((x) => ({ name: x.student.name, reason: 'answers the same as another student; read it yourself' }));
    onDone(tellBatch(r.done, 'piece of work', 'approved; each student has their certificate', [...left, ...r.skipped]), latest);
  }

  return (
    <ManyBar
      label={`${count(chosen.length, 'piece of work', 'pieces of work')} chosen`}
      onClear={onClear}
      actions={
        <button type="button" className={`sa-btn is-small is-ghost ${open ? 'is-on' : ''}`} onClick={() => setOpen((o) => !o)}>
          Approve
        </button>
      }
    >
      {open && (
        <form
          className="bb-form"
          onSubmit={(e) => {
            e.preventDefault();
            void approve();
          }}
        >
          <p>
            <b>Approve {count(clear.length, 'piece of work', 'pieces of work')}?</b> Each student gets a verified certificate and is told.
            {flagged.length > 0 &&
              ` ${count(flagged.length, 'piece', 'pieces')} with answers the same as another student's ${flagged.length === 1 ? 'is' : 'are'} left out, to read one at a time.`}
          </p>
          <input value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="A note each student sees (optional)" />
          <Confirm busy={busy} disabled={clear.length === 0} yes={`Yes, approve ${clear.length}`} onCancel={() => setOpen(false)} />
        </form>
      )}
    </ManyBar>
  );
}

function dateLine(r: HandedIn) {
  if (r.status === 'COMPLETED' && r.completedAt) return `Approved ${when(r.completedAt)}`;
  const waited = daysSince(r.submittedAt);
  return r.status === 'IN_REVIEW' && waited >= 3 ? `Waiting ${waited} days` : `Handed in ${when(r.submittedAt)}`;
}

interface ReadingProps {
  item: HandedIn;
  place: { index: number; total: number };
  onMove: (step: 1 | -1) => void;
  onBack: () => void;
  onDecided: (next: HandedIn[], said: string) => void;
}

function Reading({ item: r, place, onMove, onBack, onDecided }: ReadingProps) {
  const { sees, edits } = useAccess();
  const seesJobs = sees('jobs');
  const [data, setData] = useState<CompanyStudent | null>(null);
  const [record, setRecord] = useState<ApplicantDetail['candidate'] | null>(null);

  const load = useCallback(() => {
    // Their work is already here; who they are fills in under it.
    companyAppApi
      .student(r.student.id)
      .then((d) => {
        setData(d);
        const a = d.applications[0];
        // The full record comes with an application; without one there is none to show.
        if (a && seesJobs) applicantApi.get(a.id).then((x) => setRecord(x.candidate)).catch(() => undefined);
      })
      .catch(() => undefined);
  }, [r.student.id, seesJobs]);
  useEffect(load, [load]);
  const top = useFromTop();

  const s = data?.student;
  const st = WORK_STATUS[r.status];
  const waiting = r.status === 'IN_REVIEW';
  const elsewhere = data?.work.filter((w) => w.runId !== r.runId) ?? [];
  const interviewing = data?.interviews.some((i) => i.status === 'PENDING' || i.status === 'ACCEPTED');
  const offered = data?.offers.some((o) => o.status === 'SENT' || o.status === 'ACCEPTED');

  /** The note, invite and offer forms open at the foot of the page, which may be out of sight. */
  const foot = useRef<HTMLDivElement>(null);
  const showForm = () => setTimeout(() => foot.current?.querySelector('form, .ca-review-ask-box')?.scrollIntoView({ block: 'nearest' }));
  const canInvite = edits('interviews') && !interviewing;
  const canOffer = edits('offers') && !offered;
  const also = data && r.status !== 'NEEDS_WORK' && (canInvite || canOffer) && (
    <>
      {canInvite && <InviteToInterview candidateId={r.student.id} candidateName={r.student.name} quiet={waiting} onSent={load} />}
      {canOffer && <OfferButton candidateId={r.student.id} runId={r.runId} name={r.student.name} quiet onSent={load} />}
    </>
  );

  return (
    <article className="ca-review ap" ref={top}>
      <div className="ap-nav">
        <button type="button" className="sa-link wd-back" onClick={onBack}>
          <span aria-hidden="true">←</span> Everyone
        </button>
        <span>
          {place.index + 1} of {place.total}
        </span>
        <button type="button" className="sa-quiet" disabled={place.index === 0} onClick={() => onMove(-1)}>
          Previous
        </button>
        <button type="button" className="sa-quiet" disabled={place.index >= place.total - 1} onClick={() => onMove(1)}>
          Next
        </button>
      </div>

      <header>
        <div>
          <h2>{r.student.name}</h2>
          <p className="sa-panel-empty">{[r.student.college, s?.course, s?.batch].filter(Boolean).join(' · ') || 'Student'}</p>
          <p className="ca-contact">
            <a href={`mailto:${r.student.email}`}>{r.student.email}</a>
            {s?.phone && <a href={`tel:${s.phone}`}>{s.phone}</a>}
            {s?.city && <span>{s.city}</span>}
          </p>
        </div>
        <div className="ap-side">
          <span className={`sa-status ${st.tone}`}>{st.label}</span>
          {r.certificateCode && (
            <a href={`/certificates/${r.certificateCode}`} target="_blank" rel="noreferrer" className="sa-link is-small">
              Certificate ↗
            </a>
          )}
        </div>
      </header>

      <div className="cst-page">
        {r.reviewNote && r.status !== 'COMPLETED' && (
          <p className="wk-asked">
            <b>You asked for changes:</b> “{r.reviewNote}”{' '}
            {waiting ? 'This is their new version.' : 'Their new version appears under To review when they hand it in.'}
          </p>
        )}

        <div>
          <h2>How they did on “{r.simulation.title}”</h2>
          <dl className="sa-facts">
            {r.tests && <Fact name="Tests" value={`${r.tests.score} of ${r.tests.total} right`} />}
            {r.firstTry && <Fact name="On the first try" value={`${r.firstTry.score} of ${r.firstTry.total} right`} />}
            {r.tests && <Fact name="Looked at the answers" value={r.sawAnswers ? `In ${r.sawAnswers} of ${r.testsTaken} tests` : 'Never'} />}
            <Fact name="Time to hand in" value={daysText(r.days)} more={r.usualDays !== null ? `Others usually: ${daysText(r.usualDays).toLowerCase()}` : undefined} />
            <Fact name="Handed in" value={when(r.submittedAt)} />
          </dl>
        </div>

        <Worth points={worthKnowing(r, data)} />

        {r.work ? (
          <div className="wk-work">
            <h2>What they handed in</h2>
            <WorkRead item={r.work} />
          </div>
        ) : (
          <p className="cst-none">They are changing their work, so the earlier version is not shown.</p>
        )}

        {data && (
          <>
            {data.applications.length > 0 && (
              <Part title="Applied for">
                {data.applications.map((a) => (
                  <Card
                    key={a.id}
                    title={a.job.title}
                    line={`${jobTypeText(a.job.jobType)} · applied ${when(a.appliedAt)}`}
                    status={STAGE[a.status]}
                    to={`/company/jobs/${a.job.id}/applicants?who=${a.id}`}
                    go="Open application"
                  />
                ))}
              </Part>
            )}
            <Progress data={data} />
            {elsewhere.length > 0 && (
              <Part title="Their other work">
                {elsewhere.map((w) => (
                  <WorkCard key={w.runId} work={w} onDecided={load} closed />
                ))}
              </Part>
            )}
            <Background student={data.student} record={record} />
            <Link to={`/company/students/${r.student.id}`} className="sa-link">
              Everything on one page <span aria-hidden="true">→</span>
            </Link>
          </>
        )}
      </div>

      {((waiting && edits('work')) || also) && (
        <div className="wd-decide" ref={foot} onClick={showForm}>
          {waiting && edits('work') ? (
            <ReviewDecision
              runId={r.runId}
              onDone={(next, decision) =>
                onDecided(
                  next,
                  decision === 'approve'
                    ? `You approved ${r.student.name}'s work. They have been told, and their certificate is ready.`
                    : `Your note is with ${r.student.name}. Their work comes back here when they hand it in again.`,
                )
              }
            >
              {also}
            </ReviewDecision>
          ) : (
            <div className="cst-actions">{also}</div>
          )}
        </div>
      )}
    </article>
  );
}

function Fact({ name, value, more }: { name: string; value: string; more?: string }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>
        {value}
        {more && <small>{more}</small>}
      </dd>
    </div>
  );
}

/** What should make an owner look twice, for good or for care. Plain facts, each checkable on the page. */
function worthKnowing(r: HandedIn, data: CompanyStudent | null): string[] {
  const out: string[] = [];
  const same = r.sameAsAnother.map((t) => `“${t}”`);
  if (same.length) {
    out.push(`Their ${same.length === 1 ? 'answer' : 'answers'} to ${same.join(' and ')} ${same.length === 1 ? 'is' : 'are'} word for word the same as another student's. Ask them about it before you decide`);
  }
  if (r.firstTry && r.firstTry.total >= 2 && r.firstTry.score === r.firstTry.total) out.push('Every test answer right on the first try');
  else if (r.sawAnswers && r.tests && r.tests.score === r.tests.total) out.push('All test answers are right now, but they looked at answers along the way. The first try says more');
  if (r.status === 'IN_REVIEW' && daysSince(r.submittedAt) >= 3) out.push(`Has waited ${daysSince(r.submittedAt)} days for your answer`);
  if (data) {
    const jobs = data.applications.map((a) => a.job.title);
    if (jobs.length) out.push(`Also applied for ${jobs.slice(0, 2).join(' and ')}${jobs.length > 2 ? ` and ${jobs.length - 2} more` : ''}`);
    const done = data.work.filter((w) => w.runId !== r.runId && w.status === 'COMPLETED').length;
    if (done) out.push(`Has ${done} other approved simulation${done === 1 ? '' : 's'}`);
  }
  return out;
}
