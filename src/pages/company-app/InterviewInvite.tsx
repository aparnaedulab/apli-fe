import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import RoundIcon from '../../components/RoundIcon';
import { localNow } from '../../components/InviteToInterview';
import { companyInviteApi, INVITE_STATUS, slotText, type CompanyInvite } from '../../api/interviewInvites';
import Frame from './Frame';
import { companyPadApi } from '../../api/codePads';
import { companyCallApi, type CallState, type CallVisit } from '../../api/calls';
import { useAccess } from './access';
import { OfferButton } from './Offers';
import './interviews.css';
import './people.css';

const msg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

const OUTCOME: Record<string, { label: string; tone: string }> = {
  PASSED: { label: 'Passed', tone: 'is-verified' },
  FAILED: { label: 'Did not pass', tone: 'is-changes' },
  SKIPPED: { label: 'Skipped', tone: '' },
};

/**
 * One student going through one of the company's interview processes: every
 * round with where they are, their recorded answers, and the company's
 * verdict on the round they are in.
 */
export default function CompanyInterviewInvite() {
  const { edits } = useAccess();
  const { inviteId = '' } = useParams();
  const [inv, setInv] = useState<CompanyInvite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    companyInviteApi
      .get(inviteId)
      .then(setInv)
      .catch((e) => setError(msg(e, 'Could not load this invite.')));
  }, [inviteId]);

  async function withdraw() {
    if (!inv) return;
    setBusy(true);
    setError(null);
    try {
      await companyInviteApi.withdraw(inv.id);
      setInv(await companyInviteApi.get(inv.id));
    } catch (e) {
      setError(msg(e, 'Could not withdraw it.'));
    } finally {
      setBusy(false);
    }
  }

  if (!inv) {
    return (
      <Frame>
        <div className="sa-wrap sa-body">
          {error ? <p className="sa-alert">{error}</p> : <p className="sa-loading">Loading…</p>}
        </div>
      </Frame>
    );
  }

  const st = INVITE_STATUS[inv.status];
  const total = inv.process.rounds.length;
  const verdict = new Map(inv.roundFeedbacks.map((f) => [f.roundOrder, f]));

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">
            <Link to="/company/interviews" className="sa-link">
              Interviews
            </Link>{' '}
            · {inv.process.title}
          </p>
          <div className="iv-head">
            <h1>{inv.candidate.name}</h1>
            <span className={`sa-status ${st.tone}`}>{st.label}</span>
          </div>
          <p className="sa-lede">
            {inv.role}
            {inv.candidate.college ? ` · ${inv.candidate.college}` : ''}
            {inv.candidate.course ? ` · ${inv.candidate.course}` : ''}
          </p>
          <p className="ca-contact">
            <Link to={`/company/students/${inv.candidate.id}`}>Their application and work →</Link>
            <a href={`mailto:${inv.candidate.email}`}>{inv.candidate.email}</a>
            {inv.candidate.phone && <span>{inv.candidate.phone}</span>}
            <span>
              Invited {day(inv.createdAt)}
              {inv.sentBy ? ` by ${inv.sentBy}` : ''}
              {inv.respondedAt ? ` · answered ${day(inv.respondedAt)}` : ''}
            </span>
          </p>
        </div>
      </section>

      <div className="sa-wrap sa-body">
        {error && <p className="sa-alert">{error}</p>}
        {inv.status === 'PENDING' && (
          <p className="iv-note">Waiting for {inv.candidate.name} to accept. You can give verdicts once they do.</p>
        )}
        {inv.status === 'OFFERED' && (
          <div className="iv-note is-good">
            <span>
              <b>{inv.candidate.name} cleared every round.</b> Make them an offer when you are ready.
            </span>
            <OfferButton
              candidateId={inv.candidate.id}
              name={inv.candidate.name}
              defaultRole={inv.role}
              job={inv.application ? { applicationId: inv.application.id, title: inv.role, jobType: inv.application.jobType } : undefined}
            />
          </div>
        )}

        <ol className="iv-rounds">
          {inv.process.rounds.map((r) => {
            const v = verdict.get(r.order);
            const current = inv.status === 'ACCEPTED' && r.order === inv.currentRoundOrder;
            const state = v ? OUTCOME[v.outcome] : current ? { label: 'In this round', tone: 'is-working' } : null;
            return (
              <li key={r.order} className={`iv-round ${current ? 'is-current' : ''} ${v ? 'is-done' : ''}`}>
                <div className="iv-round-head">
                  <span className="iv-round-icon" aria-hidden="true">
                    <RoundIcon type={r.type} />
                  </span>
                  <div>
                    <h2>
                      Round {r.order} of {total}: {r.name}
                    </h2>
                    <p>
                      {r.typeLabel}
                      {r.durationMin ? ` · ${r.durationMin} min` : ''}
                      {r.isElimination ? ' · eliminating' : ''}
                    </p>
                  </div>
                  {state && <span className={`sa-status ${state.tone}`}>{state.label}</span>}
                </div>

                {r.questions.length > 0 && (inv.status !== 'PENDING' || v) && (
                  <ol className="iv-answers">
                    {r.questions.map((q, k) => (
                      <li key={q.id}>
                        <p>
                          <b>{k + 1}.</b> {q.text}
                        </p>
                        {q.answer ? (
                          <>
                            <video src={q.answer.fileUrl} controls preload="metadata" className="iv-video" />
                            <small>
                              {q.answer.seconds ? `${q.answer.seconds} s · ` : ''}recorded {day(q.answer.at)}
                            </small>
                          </>
                        ) : (
                          <small className="iv-muted">Not recorded yet.</small>
                        )}
                      </li>
                    ))}
                  </ol>
                )}

                {v && (v.score !== null || v.notes) && (
                  <p className="iv-verdict-note">
                    {v.score !== null && <b>Score {v.score}/100. </b>}
                    {v.notes}
                  </p>
                )}

                {(inv.status === 'PENDING' || inv.status === 'ACCEPTED') && !v && r.order >= inv.currentRoundOrder && (
                  <When inv={inv} round={r} may={edits('interviews')} onSaved={setInv} />
                )}

                <CallBits inv={inv} order={r.order} current={current} may={edits('interviews')} />
                <PadLink inv={inv} order={r.order} type={r.type} current={current} may={edits('interviews')} />
                {current && edits('interviews') && <Verdict inv={inv} round={r} onSaved={setInv} />}
              </li>
            );
          })}
        </ol>

        {edits('interviews') && (inv.status === 'PENDING' || inv.status === 'ACCEPTED') && (
          <button type="button" className="sa-quiet" disabled={busy} onClick={() => void withdraw()}>
            {busy ? 'Withdrawing…' : 'Withdraw the invite'}
          </button>
        )}
      </div>
    </Frame>
  );
}

/** When and where one round happens: what is set, and the form to set it. The student is told each time. */
function When({
  inv,
  round: r,
  may,
  onSaved,
}: {
  inv: CompanyInvite;
  round: CompanyInvite['process']['rounds'][number];
  may: boolean;
  onSaved: (i: CompanyInvite) => void;
}) {
  const local = (iso: string) => new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  const [open, setOpen] = useState(false);
  const [startsAt, setStartsAt] = useState(r.slot ? local(r.slot.startsAt) : '');
  const [isOnline, setIsOnline] = useState(r.slot?.isOnline ?? r.isOnline);
  const [place, setPlace] = useState(r.slot?.place ?? (r.isOnline ? r.meetingLink : r.addressLine) ?? '');
  const [note, setNote] = useState(r.slot?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onSaved(
        await companyInviteApi.schedule(inv.id, {
          roundOrder: r.order,
          startsAt: new Date(startsAt).toISOString(),
          isOnline: r.ownTime || isOnline,
          place: r.ownTime ? undefined : place.trim() || undefined,
          note: note.trim() || undefined,
        }),
      );
      setOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? (err.fields?.[0]?.message ?? err.message) : 'Could not save the time.');
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div className="iv-when">
        {r.slot ? (
          <>
            <b>{r.ownTime ? 'Finish by' : 'When'}:</b> {slotText(r.slot.startsAt)}
            {!r.ownTime && (
              <span>
                {r.slot.isOnline ? (
                  r.slot.place ? (
                    <a href={r.slot.place} target="_blank" rel="noreferrer">
                      Meeting link ↗
                    </a>
                  ) : (
                    'Online, no link yet'
                  )
                ) : (
                  r.slot.place || 'In person, no address yet'
                )}
              </span>
            )}
            {r.slot.note && <span>{r.slot.note}</span>}
          </>
        ) : (
          <span>{r.ownTime ? 'No date to finish by' : 'No date or time set'}</span>
        )}
        {may && (
          <button type="button" className="sa-quiet" onClick={() => setOpen(true)}>
            {r.slot ? 'Change' : r.ownTime ? 'Set a finish-by date' : 'Set the date and time'}
          </button>
        )}
      </div>
    );
  }

  return (
    <form className="iv-when-form" onSubmit={save}>
      <label>
        <span>{r.ownTime ? 'Finish by' : 'Date and time'}</span>
        <input type="datetime-local" required min={localNow()} value={startsAt} onChange={(e) => setStartsAt(e.target.value)} autoFocus />
      </label>
      {!r.ownTime && (
        <>
          <label>
            <span>Where</span>
            <select
              value={isOnline ? 'online' : 'person'}
              onChange={(e) => {
                setIsOnline(e.target.value === 'online');
                setPlace('');
              }}
            >
              <option value="online">Online</option>
              <option value="person">In person</option>
            </select>
          </label>
          <label className="is-wide">
            <span>
              {isOnline ? 'Meeting link' : 'Address'} <i>optional, add it later if you do not have it</i>
            </span>
            <input type={isOnline ? 'url' : 'text'} value={place} maxLength={1000} placeholder={isOnline ? 'https://' : 'Building, floor, city'} onChange={(e) => setPlace(e.target.value)} />
          </label>
        </>
      )}
      <label className="is-wide">
        <span>
          Note for {inv.candidate.name} <i>optional</i>
        </span>
        <input value={note} maxLength={500} placeholder="Who they will meet, or what to bring" onChange={(e) => setNote(e.target.value)} />
      </label>
      {error && <p className="sa-alert is-wide">{error}</p>}
      <div className="is-wide cst-actions">
        <button type="submit" className="sa-btn is-small" disabled={busy || !startsAt}>
          {busy ? 'Saving…' : `Save and tell ${inv.candidate.name}`}
        </button>
        <button type="button" className="sa-quiet" onClick={() => setOpen(false)} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** The company's verdict on the round the student is in. */
export function Verdict({
  inv,
  round,
  onSaved,
}: {
  inv: CompanyInvite;
  round: CompanyInvite['process']['rounds'][number];
  onSaved: (i: CompanyInvite) => void;
}) {
  const [outcome, setOutcome] = useState<'PASSED' | 'FAILED' | 'SKIPPED' | null>(null);
  const [score, setScore] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const last = round.order === inv.process.rounds.length;
  const waitingOnVideo = round.questions.length > 0 && round.questions.some((q) => !q.answer);

  async function save() {
    if (!outcome) return;
    setBusy(true);
    setError(null);
    try {
      onSaved(
        await companyInviteApi.feedback(inv.id, {
          roundOrder: round.order,
          outcome,
          score: score === '' ? undefined : Number(score),
          notes: notes.trim() || undefined,
        }),
      );
    } catch (e) {
      setError(msg(e, 'Could not save your verdict.'));
    } finally {
      setBusy(false);
    }
  }

  const next =
    outcome === 'FAILED'
      ? round.isElimination
        ? 'This round eliminates: the interview ends here for them.'
        : 'This round does not eliminate: they still go on to the next one.'
      : outcome
        ? last
          ? 'That was the last round: they will have cleared every round.'
          : `They move on to round ${round.order + 1}.`
        : null;

  return (
    <div className="iv-verdict">
      <h3>Your verdict on this round</h3>
      {waitingOnVideo && <p className="iv-muted">They have not recorded every answer yet. You can still decide.</p>}
      <div className="iv-outcomes" role="radiogroup" aria-label="Verdict">
        {(['PASSED', 'FAILED', 'SKIPPED'] as const).map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={outcome === o}
            className={`iv-outcome ${outcome === o ? 'is-on' : ''} is-${o.toLowerCase()}`}
            onClick={() => setOutcome(o)}
          >
            {o === 'PASSED' ? 'Passed' : o === 'FAILED' ? 'Did not pass' : 'Skip this round'}
          </button>
        ))}
      </div>
      <div className="iv-verdict-fields">
        <label>
          <span>
            Score <i>optional, out of 100</i>
          </span>
          <input type="number" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} />
        </label>
        <label className="is-wide">
          <span>
            Notes <i>only your team sees these</i>
          </span>
          <textarea rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </div>
      {next && <p className="iv-muted">{next} The student is told the verdict, not your score or notes.</p>}
      {error && <p className="sa-alert">{error}</p>}
      <button type="button" className="sa-btn" disabled={!outcome || busy} onClick={() => void save()}>
        {busy ? 'Saving…' : 'Save the verdict'}
      </button>
    </div>
  );
}

/** Rounds the student and interviewer sit together: where a coding pad can open. */
const NOT_LIVE = new Set(['VIDEO_INTERVIEW', 'WORK_SIMULATION', 'GROUP_DISCUSSION', 'RESUME_SCREEN', 'MCQ_TEST', 'ASSIGNMENT']);

/** Open the coding pad on the round the student is in, or read the code from an earlier one. */
function PadLink({ inv, order, type, current, may }: { inv: CompanyInvite; order: number; type: string; current: boolean; may: boolean }) {
  const go = useNavigate();
  const [pads, setPads] = useState<Awaited<ReturnType<typeof companyPadApi.ofInvite>> | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  useEffect(() => {
    companyPadApi.ofInvite(inv.id).then(setPads).catch(() => setPads([]));
  }, [inv.id]);
  const pad = pads?.find((p) => p.roundOrder === order);
  const canOpen = current && may && !NOT_LIVE.has(type);
  if (!pads || (!pad && !canOpen)) return null;
  async function open() {
    setFail(null);
    try {
      go(`/company/interviews/code-pads/${await companyPadApi.open(inv.id)}`);
    } catch (e) {
      setFail(e instanceof ApiError ? e.message : 'Could not open the coding pad.');
    }
  }
  return (
    <div className="pad-link">
      {pad ? (
        <Link to={`/company/interviews/code-pads/${pad.id}`} className="sa-btn is-ghost">
          {pad.closedAt ? 'See the code' : 'Back to the coding pad'}
        </Link>
      ) : (
        <button type="button" className="sa-btn is-ghost" onClick={() => void open()}>
          Open a coding pad
        </button>
      )}
      <small>
        {pad
          ? `${pad.lines} line${pad.lines === 1 ? '' : 's'} of code${pad.closedAt ? '' : ', still open'}`
          : 'A shared code editor for this interview. The student sees it on their interview page.'}
      </small>
      {fail && <small className="sa-alert">{fail}</small>}
    </div>
  );
}

/** The video call on a round: the way in on the round the student is in, and who was in it. */
function CallBits({ inv, order, current, may }: { inv: CompanyInvite; order: number; current: boolean; may: boolean }) {
  const [state, setState] = useState<CallState | null>(null);
  const [visits, setVisits] = useState<CallVisit[]>([]);
  useEffect(() => {
    if (current) companyCallApi.state(inv.id).then(setState).catch(() => setState(null));
    companyCallApi
      .attendance(inv.id)
      .then((v) => setVisits(v.filter((x) => x.roundOrder === order)))
      .catch(() => setVisits([]));
  }, [inv.id, order, current]);
  const showWay = current && may && state?.available;
  if (!showWay && visits.length === 0) return null;
  const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return (
    <div className="iv-call">
      {showWay && (
        <div className="pad-link">
          <Link
            to={state.discussionId ? `/company/interviews/group-discussions/${state.discussionId}/call` : `/company/interviews/invites/${inv.id}/call`}
            className={`sa-btn ${state.open ? '' : 'is-ghost'}`}
          >
            {state.open ? (state.discussionId ? 'Start the group discussion call' : 'Start the video call') : 'The video call'}
          </Link>
          <small>{state.open ? 'Open now. The student waits in the lobby until you let them in.' : state.opensAt ? `Opens ${slotText(state.opensAt)}.` : state.reason}</small>
        </div>
      )}
      {visits.length > 0 && (
        <ul className="iv-attend">
          {visits.map((v, k) => (
            <li key={k}>
              <b>{v.name}</b> {v.side === 'STUDENT' ? '(student)' : ''} · joined {time(v.joinedAt)}
              {v.inNow ? ' · in the call now' : ` · ${v.minutes} min`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
