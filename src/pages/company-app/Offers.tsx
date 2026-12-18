import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import {
  dateText,
  OFFER_STATUS,
  offerLength,
  offerPay,
  offersApi,
  placeText,
  WORK_MODE_LABEL,
  type CompanyOffer,
  type OfferKind,
  type WorkMode,
} from '../../api/offers';
import Frame from './Frame';
import { useAccess } from './access';
import { StudentLink } from './people';
import { ChooseAll, Confirm, ManyBar, count, eachOf, tellBatch, useMany } from './Many';

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

/**
 * "Make an offer" to one student - a job or an internship - opening into a
 * short form in place. When it answers an application, the application moves
 * to "offered" with it.
 */
export function OfferButton({
  candidateId,
  runId,
  name,
  defaultRole,
  job,
  quiet,
  onSent,
}: {
  candidateId: string;
  runId?: string | null;
  name: string;
  defaultRole?: string;
  /** The application it answers. */
  job?: OfferFor;
  /** Beside a more important button: drawn as the second choice. */
  quiet?: boolean;
  onSent?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const { edits } = useAccess();
  if (!edits('offers')) return null;
  if (sent) {
    return (
      <p className="of-sent">
        <span aria-hidden="true">✓</span> Offer sent to {name}. Track it under <Link to="/company/offers">Offers</Link>.
      </p>
    );
  }
  return open ? (
    <OfferForm
      candidateId={candidateId}
      runId={runId}
      name={name}
      defaultRole={defaultRole}
      job={job}
      onCancel={() => setOpen(false)}
      onSent={() => {
        setSent(true);
        onSent?.();
      }}
    />
  ) : (
    <button type="button" className={`sa-btn is-small ${quiet ? 'is-ghost' : ''}`} onClick={() => setOpen(true)}>
      Make an offer
    </button>
  );
}

interface OfferFor {
  applicationId: string;
  title: string;
  jobType: string;
}

function OfferForm({
  candidateId,
  runId,
  name,
  defaultRole,
  job,
  onCancel,
  onSent,
}: {
  candidateId: string;
  runId?: string | null;
  name: string;
  defaultRole?: string;
  job?: OfferFor;
  onCancel: () => void;
  onSent: () => void;
}) {
  const [kind, setKind] = useState<OfferKind>(job && job.jobType !== 'INTERNSHIP' ? 'JOB' : 'INTERNSHIP');
  const isJob = kind === 'JOB';
  // A contract is usually paid by the month and ends; a permanent job is neither.
  const [byMonth, setByMonth] = useState(job?.jobType === 'CONTRACT');
  const [ends, setEnds] = useState(job?.jobType === 'CONTRACT');
  const [ctc, setCtc] = useState('');
  const [fixedCtc, setFixedCtc] = useState('');
  const [conditions, setConditions] = useState('');
  const [role, setRole] = useState(job?.title ?? defaultRole ?? '');
  const [about, setAbout] = useState('');
  const [workMode, setWorkMode] = useState<WorkMode>('HYBRID');
  const [city, setCity] = useState('');
  const [months, setMonths] = useState('3');
  const [startsOn, setStartsOn] = useState('');
  const [paid, setPaid] = useState(true);
  const [stipend, setStipend] = useState('');
  const [respondBy, setRespondBy] = useState(inDays(7));
  const [noFee, setNoFee] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await offersApi.send({
        candidateId,
        runId: runId ?? null,
        applicationId: job?.applicationId ?? null,
        kind,
        role,
        about,
        workMode,
        city: city || null,
        months: !isJob || ends ? Number(months) : null,
        startsOn: startsOn || null,
        stipend: (isJob ? byMonth : paid) ? Number(stipend || 0) : null,
        ctc: isJob && !byMonth && ctc ? Number(ctc) : null,
        fixedCtc: isJob && !byMonth && fixedCtc ? Number(fixedCtc) : null,
        conditions: conditions.trim() || null,
        respondBy,
        noFee,
      });
      onSent();
    } catch (err) {
      if (err instanceof ApiError && err.fields?.length) setFields(Object.fromEntries(err.fields.map((f) => [f.path, f.message])));
      else setError(message(err, 'Could not send the offer.'));
    } finally {
      setBusy(false);
    }
  }

  const err = (k: string) => (fields[k] ? <em>{fields[k]}</em> : null);

  return (
    <form className="of-form" onSubmit={submit}>
      <h3>Make {name} an offer</h3>
      <fieldset className="of-modes">
        <legend>What you are offering</legend>
        {(
          [
            ['JOB', 'A job'],
            ['INTERNSHIP', 'An internship'],
          ] as [OfferKind, string][]
        ).map(([k, label]) => (
          <label key={k} className={kind === k ? 'is-on' : ''}>
            <input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} />
            {label}
          </label>
        ))}
      </fieldset>
      <label className="of-wide">
        <span>Role</span>
        <input value={role} onChange={(e) => setRole(e.target.value)} placeholder={isJob ? 'e.g. Junior accountant' : 'e.g. Finance intern'} maxLength={120} />
        {err('role')}
      </label>
      <label className="of-wide">
        <span>What they will do</span>
        <textarea
          rows={4}
          value={about}
          onChange={(e) => setAbout(e.target.value)}
          placeholder="The work, who they will work with, and what they will learn."
          maxLength={4000}
        />
        {err('about')}
      </label>
      <fieldset className="of-modes">
        <legend>Where</legend>
        {(Object.keys(WORK_MODE_LABEL) as WorkMode[]).map((m) => (
          <label key={m} className={workMode === m ? 'is-on' : ''}>
            <input type="radio" name="workMode" checked={workMode === m} onChange={() => setWorkMode(m)} />
            {WORK_MODE_LABEL[m]}
          </label>
        ))}
      </fieldset>
      <label>
        <span>City {workMode === 'REMOTE' && <i>optional</i>}</span>
        <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Pune" maxLength={80} />
        {err('city')}
      </label>
      {isJob && (
        <label className="of-check of-wide">
          <input type="checkbox" checked={ends} onChange={(e) => setEnds(e.target.checked)} />
          It is for a fixed time, not permanent
        </label>
      )}
      {(!isJob || ends) && <label>
        <span>How long</span>
        <select value={months} onChange={(e) => setMonths(e.target.value)}>
          {Array.from({ length: isJob ? 36 : 12 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n} month{n === 1 ? '' : 's'}
            </option>
          ))}
        </select>
        {err('months')}
      </label>}
      <label>
        <span>
          {isJob ? 'Joining date' : <>Starts on <i>optional</i></>}
        </span>
        <input type="date" value={startsOn} min={respondBy} onChange={(e) => setStartsOn(e.target.value)} />
        {err('startsOn')}
      </label>
      <label>
        <span>Reply by</span>
        <input type="date" value={respondBy} min={inDays(0)} onChange={(e) => setRespondBy(e.target.value)} />
        {err('respondBy')}
      </label>
      {isJob && (
        <div className="of-pay is-job">
          <label>
            <span>Paid</span>
            <select value={byMonth ? 'm' : 'y'} onChange={(e) => setByMonth(e.target.value === 'm')}>
              <option value="y">By the year</option>
              <option value="m">By the month</option>
            </select>
          </label>
          {byMonth ? (
            <label>
              <span>Pay, ₹ a month</span>
              <input type="number" inputMode="numeric" min={1} value={stipend} onChange={(e) => setStipend(e.target.value)} placeholder="e.g. 30000" />
              {err('stipend')}
              {err('ctc')}
            </label>
          ) : (
            <>
              <label>
                <span>Total pay (CTC), ₹ a year</span>
                <input type="number" inputMode="numeric" min={1} value={ctc} onChange={(e) => setCtc(e.target.value)} placeholder="e.g. 600000" />
                {err('ctc')}
              </label>
              <label>
                <span>
                  Fixed part, ₹ a year <i>optional</i>
                </span>
                <input type="number" inputMode="numeric" min={1} value={fixedCtc} onChange={(e) => setFixedCtc(e.target.value)} placeholder="e.g. 540000" />
                {err('fixedCtc')}
              </label>
            </>
          )}
        </div>
      )}
      {!isJob && <div className="of-pay">
        <label className="of-check">
          <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
          It is paid
        </label>
        {paid && (
          <label>
            <span>Stipend, ₹ a month</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={stipend}
              onChange={(e) => setStipend(e.target.value)}
              placeholder="e.g. 15000"
            />
            {err('stipend')}
          </label>
        )}
      </div>}
      <label className="of-wide">
        <span>
          Conditions <i>optional</i>
        </span>
        <textarea
          rows={2}
          value={conditions}
          onChange={(e) => setConditions(e.target.value)}
          placeholder="Anything that has to be true first, such as passing the final exams, or a probation period."
          maxLength={1000}
        />
        {err('conditions')}
      </label>
      <label className="of-check of-wide of-promise">
        <input type="checkbox" checked={noFee} onChange={(e) => setNoFee(e.target.checked)} />
        <span>
          <b>We will not charge {name} any fee</b> - for training, a deposit, a certificate or anything else - to take
          this {isJob ? 'job' : 'internship'}.
        </span>
      </label>
      {err('noFee')}
      {error && <p className="sa-alert of-wide">{error}</p>}
      <div className="of-actions of-wide">
        <button type="submit" className="sa-btn" disabled={busy || !noFee}>
          {busy ? 'Sending…' : 'Send the offer'}
        </button>
        <button type="button" className="sa-quiet" onClick={onCancel}>
          Cancel
        </button>
        <small>{name} sees it in their app and can accept or decline. You can withdraw it until they answer.</small>
      </div>
    </form>
  );
}

const TABS: { key: string; label: string; has: (o: CompanyOffer) => boolean }[] = [
  { key: 'all', label: 'All', has: () => true },
  { key: 'waiting', label: 'Waiting', has: (o) => o.status === 'SENT' },
  { key: 'accepted', label: 'Accepted', has: (o) => o.status === 'ACCEPTED' },
  { key: 'declined', label: 'Declined', has: (o) => o.status === 'DECLINED' },
  { key: 'ended', label: 'Withdrawn or lapsed', has: (o) => o.status === 'WITHDRAWN' || o.status === 'LAPSED' },
];
const DAY = 86_400_000;
const monthOf = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

/** Every offer the company has made, and where each stands. */
export function CompanyOffers() {
  const { edits } = useAccess();
  const [offers, setOffers] = useState<CompanyOffer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [role, setRole] = useState('');
  const [joining, setJoining] = useState('');
  const [dueSoon, setDueSoon] = useState(false);

  useEffect(() => {
    offersApi
      .company()
      .then(setOffers)
      .catch((e) => setError(message(e, 'Could not load your offers.')));
  }, []);

  async function withdraw(id: string) {
    setBusy(id);
    setError(null);
    try {
      setOffers(await offersApi.withdraw(id));
    } catch (e) {
      setError(message(e, 'Could not withdraw it.'));
    } finally {
      setBusy(null);
    }
  }

  const all = offers ?? [];
  const needle = q.trim().toLowerCase();
  const narrowed = all.filter(
    (o) =>
      (!needle || `${o.student.name} ${o.student.college ?? ''} ${o.role}`.toLowerCase().includes(needle)) &&
      (!kind || o.kind === kind) &&
      (!role || o.role === role) &&
      (!joining || (o.startsOn && monthOf(o.startsOn) === joining)) &&
      (!dueSoon || (o.status === 'SENT' && new Date(o.respondBy).getTime() - Date.now() <= 7 * DAY)),
  );
  const shown = narrowed.filter(TABS.find((t) => t.key === tab)!.has);
  const roles = [...new Set(all.map((o) => o.role))].sort((a, b) => a.localeCompare(b));
  const months = [...new Set(all.filter((o) => o.startsOn).map((o) => monthOf(o.startsOn!)))];
  const many = useMany(shown, (o) => o.id);
  const may = edits('offers');

  const counts = offers
    ? {
        waiting: offers.filter((o) => o.status === 'SENT').length,
        accepted: offers.filter((o) => o.status === 'ACCEPTED').length,
      }
    : null;

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">Offers</p>
          <h1>
            Offers you <span className="sa-mark">made</span>
          </h1>
          <p className="sa-lede">
            Make one from a student's page, or when they clear their last interview.
            {counts ? ` ${counts.waiting} waiting for an answer, ${counts.accepted} accepted.` : ''}
          </p>
        </div>
      </section>
      <div className="sa-wrap sa-body">
        {error && <p className="sa-alert">{error}</p>}
        {!offers && !error && <p className="sa-loading">Loading…</p>}
        {offers && offers.length === 0 && (
          <p className="sa-empty">
            No offers yet. Open a student you like and press Make an offer.
          </p>
        )}
        <p className={said ? 'jl-said' : ''} role="status">
          {said}
        </p>
        {offers && offers.length > 0 && (
          <>
            <div className="ja-bar">
              <div className="jb-seg" role="tablist" aria-label="Offers">
                {TABS.map((t) => (
                  <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'is-on' : ''} onClick={() => setTab(t.key)}>
                    {t.label} <span>{narrowed.filter(t.has).length}</span>
                  </button>
                ))}
              </div>
              <div className="jl-find">
                <input className="jb-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a student, college or role" aria-label="Search offers" />
              </div>
            </div>
            <div className="jl-find of-filters">
              <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Job or internship">
                <option value="">Jobs and internships</option>
                <option value="JOB">Jobs</option>
                <option value="INTERNSHIP">Internships</option>
              </select>
              {roles.length > 1 && (
                <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
                  <option value="">Every role</option>
                  {roles.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              )}
              {months.length > 0 && (
                <select value={joining} onChange={(e) => setJoining(e.target.value)} aria-label="Joining month">
                  <option value="">Any joining month</option>
                  {months.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              )}
              <label className="af-opt">
                <input type="checkbox" checked={dueSoon} onChange={(e) => setDueSoon(e.target.checked)} /> Reply due within 7 days
              </label>
            </div>
            {many.chosen.length > 0 && (
              <OffersBar
                chosen={many.chosen}
                may={may}
                onClear={many.clear}
                onDone={(text, next) => {
                  setSaid(text);
                  many.clear();
                  if (next) setOffers(next);
                  else offersApi.company().then(setOffers).catch(() => undefined);
                }}
              />
            )}
            <ChooseAll total={shown.length} all={many.all} onToggle={many.toggleAll} />
            {shown.length === 0 && <p className="sa-empty">No offers match that.</p>}
          <ul className="of-list">
            {shown.map((o) => {
              const st = OFFER_STATUS[o.status];
              return (
                <li key={o.id} className={many.has(o) ? 'is-picked' : ''}>
                  <div className="of-list-head">
                    <input type="checkbox" className="jl-pick" checked={many.has(o)} onChange={() => many.toggle(o)} aria-label={`Choose the offer to ${o.student.name}`} />
                    <div>
                      <h2>{o.role}</h2>
                      <p>
                        {o.kind === 'JOB' ? 'Job' : 'Internship'} for{' '}
                        <b>
                          <StudentLink id={o.student.id} name={o.student.name} />
                        </b>
                        {o.student.college ? ` · ${o.student.college}` : ''}
                        {o.simulation ? ` · from their work on ${o.simulation.title}` : ''}
                      </p>
                    </div>
                    <span className={`sa-status ${st.tone}`}>{st.label}</span>
                  </div>
                  <dl className="sa-facts">
                    <div>
                      <dt>Where</dt>
                      <dd>{placeText(o)}</dd>
                    </div>
                    <div>
                      <dt>How long</dt>
                      <dd>{offerLength(o)}</dd>
                    </div>
                    <div>
                      <dt>Pay</dt>
                      <dd>{offerPay(o)}</dd>
                    </div>
                    <div>
                      <dt>{o.respondedAt ? 'Answered' : 'Reply by'}</dt>
                      <dd>{dateText(o.respondedAt ?? o.respondBy)}</dd>
                    </div>
                  </dl>
                  {o.conditions && <p className="of-note">Conditions: {o.conditions}</p>}
                  {o.studentNote && <p className="of-note">“{o.studentNote}”</p>}
                  <p className="ca-contact">
                    <a href={`mailto:${o.student.email}`}>{o.student.email}</a>
                    {o.student.phone && <span>{o.student.phone}</span>}
                    <span>
                      Sent by {o.sentBy} on {dateText(o.createdAt)}
                    </span>
                  </p>
                  {o.status === 'SENT' && edits('offers') && (
                    <button type="button" className="sa-quiet" disabled={busy === o.id} onClick={() => withdraw(o.id)}>
                      {busy === o.id ? 'Withdrawing…' : 'Withdraw the offer'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          </>
        )}
      </div>
    </Frame>
  );
}

/** Several offers at once: more time to answer, withdraw, or download. */
function OffersBar({
  chosen,
  may,
  onClear,
  onDone,
}: {
  chosen: CompanyOffer[];
  may: boolean;
  onClear: () => void;
  onDone: (said: string, offers?: CompanyOffer[]) => void;
}) {
  const [open, setOpen] = useState<'extend' | 'withdraw' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const waiting = chosen.filter((o) => o.status === 'SENT');
  const latest = waiting.reduce((m, o) => (o.respondBy > m ? o.respondBy : m), inDays(0));
  const [day, setDay] = useState(new Date(new Date(latest).getTime() + 7 * DAY).toISOString().slice(0, 10));
  const left = chosen.length - waiting.length;
  const show = (o: 'extend' | 'withdraw') => {
    setError(null);
    setOpen((cur) => (cur === o ? null : o));
  };

  async function extend() {
    setBusy(true);
    setError(null);
    try {
      const r = await offersApi.extend(
        waiting.map((o) => o.id),
        day,
      );
      setOpen(null);
      onDone(tellBatch(r.done, 'offer', `can now be answered until ${dateText(day)}; each student was told`, r.skipped), r.offers);
    } catch (e) {
      setError(message(e, 'Could not give them more time.'));
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    setBusy(true);
    const r = await eachOf(waiting, (o) => o.student.name, (o) => offersApi.withdraw(o.id));
    setBusy(false);
    setOpen(null);
    onDone(tellBatch(r.done, 'offer', 'withdrawn', r.skipped));
  }

  async function download() {
    setBusy(true);
    setError(null);
    try {
      await offersApi.download(chosen.map((o) => o.id));
    } catch (e) {
      setError(message(e, 'Could not download the list.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ManyBar
      label={`${count(chosen.length, 'offer')} chosen`}
      error={error}
      onClear={onClear}
      actions={
        <>
          {may && waiting.length > 0 && (
            <button type="button" className={`sa-btn is-small is-ghost ${open === 'extend' ? 'is-on' : ''}`} onClick={() => show('extend')}>
              Give more time to answer
            </button>
          )}
          {may && waiting.length > 0 && (
            <button type="button" className={`sa-btn is-small is-ghost ${open === 'withdraw' ? 'is-on' : ''}`} onClick={() => show('withdraw')}>
              Withdraw
            </button>
          )}
          <button type="button" className="sa-btn is-small is-ghost" disabled={busy} onClick={() => void download()}>
            Download (Excel)
          </button>
        </>
      }
    >
      {open === 'extend' && (
        <form
          className="bb-form"
          onSubmit={(e) => {
            e.preventDefault();
            void extend();
          }}
        >
          <p>
            <b>Let {count(waiting.length, 'student')} answer until</b> one date. Each one is told. It can only be made later, and never past
            a joining date.{left > 0 && ` ${count(left, 'offer')} already answered or ended ${left === 1 ? 'is' : 'are'} left as they are.`}
          </p>
          <input type="date" required min={inDays(1)} value={day} onChange={(e) => setDay(e.target.value)} />
          <Confirm busy={busy} yes={`Give ${waiting.length} more time`} onCancel={() => setOpen(null)} />
        </form>
      )}
      {open === 'withdraw' && (
        <form
          className="bb-form"
          onSubmit={(e) => {
            e.preventDefault();
            void withdraw();
          }}
        >
          <p>
            <b>Withdraw {count(waiting.length, 'offer')}?</b> The students can no longer accept, and their applications go back to the
            interview rounds.{left > 0 && ` ${count(left, 'offer')} already answered or ended ${left === 1 ? 'is' : 'are'} left as they are.`}
          </p>
          <Confirm busy={busy} yes={`Yes, withdraw ${waiting.length}`} onCancel={() => setOpen(null)} />
        </form>
      )}
    </ManyBar>
  );
}
