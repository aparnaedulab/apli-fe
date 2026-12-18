import { IntroPlayer } from '../../components/IntroVideo';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { applicantApi, type ApplicantDetail, type ApplicantRow } from '../../api/applications';
import { companyAppApi, type CompanyStudent } from '../../api/companyApp';
import type { CompanyInvite } from '../../api/interviewInvites';
import type { JobDetail } from '../../api/jobs';
import InviteToInterview from '../../components/InviteToInterview';
import { useAccess } from './access';
import { OfferButton } from './Offers';
import { daysSince, useFromTop, Worth } from './people';
import { Background, Part, Progress, WorkCard } from './Student';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const msg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

interface Props {
  row: ApplicantRow;
  job: JobDetail | null;
  /** All who applied, to say how this one compares. */
  everyone: ApplicantRow[];
  invite?: CompanyInvite;
  state: { label: string; tone: string };
  /** Where they are in the list being read. */
  place: { index: number; total: number };
  onMove: (step: 1 | -1) => void;
  onBack: () => void;
  onDecided: (said: string) => void;
}

/** One applicant, read beside the list: what the job asked against what they have, then everything else. */
export default function Applicant({ row: r, job, everyone, invite, state, place, onMove, onBack, onDecided }: Props) {
  const { sees, edits } = useAccess();
  const [data, setData] = useState<CompanyStudent | null>(null);
  const [record, setRecord] = useState<ApplicantDetail | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    Promise.all([companyAppApi.student(r.candidateId), applicantApi.get(r.id)])
      .then(([student, application]) => {
        setData(student);
        setRecord(application);
      })
      .catch((e) => setError(msg(e, 'Could not load this applicant.')));
    // Read again when they move on, so their interviews and offers are current.
  }, [r.candidateId, r.id, r.status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load]);
  const top = useFromTop(data !== null);

  /** The invite and offer forms open at the foot of the page, which may be out of sight. */
  const foot = useRef<HTMLDivElement>(null);
  const showForm = () => setTimeout(() => foot.current?.querySelector('form')?.scrollIntoView({ block: 'nearest' }));

  async function act(call: () => Promise<unknown>, said: string) {
    setBusy(true);
    setError(null);
    try {
      await call();
      setRejecting(false);
      onDecided(said);
    } catch (e) {
      setError(msg(e, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  const s = data?.student;
  const fresh = r.status === 'APPLIED' || r.status === 'UNDER_REVIEW';
  const moving = ['SHORTLISTED', 'IN_ROUND', 'WAITLISTED'].includes(r.status);
  const running = invite && (invite.status === 'PENDING' || invite.status === 'ACCEPTED');
  const acting = edits('jobs') && (fresh || moving);

  return (
    <article className="ca-review ap" ref={top}>
      <div className="ap-nav">
        <button type="button" className="sa-link wd-back" onClick={onBack}>
          <span aria-hidden="true">←</span> All applicants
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
          <h2>{r.name}</h2>
          <p className="sa-panel-empty">{[r.collegeName, s?.course ?? r.course, s?.batch].filter(Boolean).join(' · ')}</p>
          <p className="ca-contact">
            <a href={`mailto:${r.email}`}>{r.email}</a>
            {s?.phone && <a href={`tel:${s.phone}`}>{s.phone}</a>}
            {s?.city && <span>{s.city}</span>}
            <span>Applied {day(r.appliedAt)}</span>
          </p>
        </div>
        <div className="ap-side">
          <span className={`sa-status ${state.tone}`}>{state.label}</span>
          {r.resumeUrl ? (
            <a href={r.resumeUrl} target="_blank" rel="noreferrer" className="sa-btn is-small is-ghost">
              Open resume ↗
            </a>
          ) : (
            <span className="cst-none">No resume sent</span>
          )}
        </div>
      </header>

      {error && <p className="sa-alert">{error}</p>}
      {!data && !error && <p className="sa-loading">Loading…</p>}
      {s?.introVideo && <IntroPlayer video={s.introVideo} name={s.name} />}

      {data && record && s && (
        <div className="cst-page">
          <Worth points={worthKnowing(r, everyone, data, record.candidate)} />
          {job && <Fit job={job} record={record.candidate} />}
          {record.candidate.headline && <p className="ap-headline">{record.candidate.headline}</p>}
          <Progress data={data} />
          {sees('work') &&
            (data.work.length > 0 ? (
              <Part title="Their work">
                {data.work.map((w) => (
                  <WorkCard key={w.runId} work={w} onDecided={load} closed />
                ))}
              </Part>
            ) : (
              <div>
                <h2>Their work</h2>
                <p className="cst-none">They have not shown you any simulation work yet.</p>
              </div>
            ))}
          <Background student={s} record={record.candidate} />
          <Link to={`/company/students/${r.candidateId}`} className="sa-link">
            Everything on one page <span aria-hidden="true">→</span>
          </Link>
        </div>
      )}

      {(acting || running) && (
        <div className="wd-decide" ref={foot} onClick={showForm}>
          {rejecting ? (
            <form
              className="ap-no"
              onSubmit={(e) => {
                e.preventDefault();
                void act(() => applicantApi.reject(r.id, { note: note.trim() || undefined }), `${r.name} was told you are not taking their application further.`);
              }}
            >
              <label>
                <b>Turn down {r.name}?</b>
                <span>They are told you are not taking this application further. You cannot undo it.</span>
                <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Why, for your team only (optional)" autoFocus />
              </label>
              <div className="cst-actions">
                <button type="button" className="sa-quiet" disabled={busy} onClick={() => setRejecting(false)}>
                  Cancel
                </button>
                <button type="submit" className="sa-btn is-small" disabled={busy}>
                  {busy ? 'Saving…' : 'Yes, turn them down'}
                </button>
              </div>
            </form>
          ) : (
            <div className="ap-acts">
              {acting && (
                <button type="button" className="sa-quiet" disabled={busy} onClick={() => setRejecting(true)}>
                  Not shortlisted
                </button>
              )}
              <div className="cst-actions">
                {acting && moving && (
                  <OfferButton
                    candidateId={r.candidateId}
                    runId={data?.work.find((w) => !w.company)?.runId}
                    name={r.name}
                    job={job ? { applicationId: r.id, title: job.title, jobType: job.jobType } : undefined}
                    quiet
                    onSent={() => onDecided(`Your offer is with ${r.name}.`)}
                  />
                )}
                {acting && fresh && (
                  <button
                    type="button"
                    className="sa-btn is-small is-ghost"
                    disabled={busy}
                    onClick={() => void act(() => applicantApi.shortlist(r.id), `${r.name} is shortlisted, and has been told.`)}
                  >
                    Shortlist
                  </button>
                )}
                {running
                  ? sees('interviews') && (
                      <Link to={`/company/interviews/invites/${invite.id}`} className="sa-btn is-small">
                        Open interview
                      </Link>
                    )
                  : acting && (
                      <InviteToInterview
                        candidateId={r.candidateId}
                        candidateName={r.name}
                        job={{ id: r.jobId, title: r.jobTitle }}
                        // Inviting somebody to interview is shortlisting them.
                        onSent={() => void act(() => (fresh ? applicantApi.shortlist(r.id) : Promise.resolve()), `${r.name} is invited to interview.`)}
                      />
                    )}
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

/** What would make an owner stop on this one, each a plain fact that can be checked below it. */
function worthKnowing(r: ApplicantRow, everyone: ApplicantRow[], data: CompanyStudent, c: ApplicantDetail['candidate']): string[] {
  const out: string[] = [];
  const marks = everyone.map((x) => Number(x.cgpa ?? 0));
  const mine = Number(r.cgpa ?? 0);
  if (everyone.length >= 3 && mine && mine === Math.max(...marks) && marks.filter((m) => m === mine).length === 1) {
    out.push(`Highest CGPA of the ${everyone.length} who applied`);
  }
  if (r.skillsAsked > 1 && r.skillsAskedHeld === r.skillsAsked) out.push('Lists every skill you asked for');

  for (const w of data.work) {
    const tests = w.total ? `, ${w.score} of ${w.total} test answers right` : '';
    if (w.status === 'COMPLETED') out.push(w.company ? `Finished ${w.company}'s simulation “${w.simulation}”` : `You approved their work on “${w.simulation}”${tests}`);
    else if (w.status === 'IN_REVIEW') out.push(`Their work on “${w.simulation}” is waiting for your review${tests}`);
  }
  if (c.experiences.length) {
    const x = c.experiences[0]!;
    out.push(c.experiences.length === 1 ? `Has worked at ${x.organisation}` : `Has worked in ${c.experiences.length} places, last at ${x.organisation}`);
  }
  const others = data.applications.filter((a) => a.job.id !== r.jobId).map((a) => a.job.title);
  if (others.length) out.push(`Also applied for ${others.slice(0, 2).join(' and ')}${others.length > 2 ? ` and ${others.length - 2} more` : ''}`);
  const waited = daysSince(r.appliedAt);
  if ((r.status === 'APPLIED' || r.status === 'UNDER_REVIEW') && waited >= 3) out.push(`Has waited ${waited} days for an answer`);
  return out;
}

interface Check {
  label: string;
  asked: string;
  theirs: string;
  /** Null when they never gave it: not a no, something to ask. */
  ok: boolean | null;
  /** Would be nice, and not a condition. */
  wish?: boolean;
}

const num = (v: string | null) => (v === null ? null : Number(v));

/** What the job asked for, line by line, beside what they have. Only what was asked. */
function checksOf(job: JobDetail, c: ApplicantDetail['candidate']): Check[] {
  const out: Check[] = [];
  /** A bar that may be met in either unit: CGPA or percent. */
  const marks = (label: string, barCgpa: string | null, barPct: string | null, cgpa: string | null, pct: string | null) => {
    const [bc, bp, hc, hp] = [num(barCgpa), num(barPct), num(cgpa), num(pct)];
    if (bc === null && bp === null) return;
    const met = (bc !== null && hc !== null && hc >= bc) || (bp !== null && hp !== null && hp >= bp);
    const comparable = (bc !== null && hc !== null) || (bp !== null && hp !== null);
    out.push({
      label,
      asked: [bc !== null && `${bc} CGPA`, bp !== null && `${bp}%`].filter(Boolean).join(' or ') + ' or more',
      theirs: [hc !== null && `${hc} CGPA`, hp !== null && `${hp}%`].filter(Boolean).join(', ') || 'Not given',
      ok: met ? true : comparable ? false : null,
    });
  };
  const most = (label: string, bar: number | null, has: number | null) => {
    if (bar === null) return;
    out.push({ label, asked: bar === 0 ? 'None' : `${bar} at most`, theirs: has === null ? 'Not given' : has === 0 ? 'None' : String(has), ok: has === null ? null : has <= bar });
  };

  marks('Degree marks', job.minCgpa, job.minDegreePct, c.cgpa, c.degreePct);
  marks('Post-graduation', job.minPgCgpa, job.minPgPct, c.pgCgpa, c.pgPct);
  marks('10th', null, job.minTenthPct, null, c.tenthPct);
  // Somebody who came through a diploma has no 12th to measure.
  if (c.isLateralEntry && job.minDiplomaPct) marks('Diploma', null, job.minDiplomaPct, null, c.diplomaPct);
  else if (!c.isLateralEntry) marks('12th', null, job.minTwelfthPct, null, c.twelfthPct);
  most('Backlogs now', job.maxActiveBacklogs, c.activeBacklogs);
  most('Backlogs ever', job.maxBacklogs, c.backlogs);
  most('Gap years', job.maxGapYears, c.gapYears);
  const asked = out.length;
  marks('Your preferred marks', job.preferredCgpa, job.preferredDegreePct, c.cgpa, c.degreePct);
  return out.map((x, i) => (i < asked ? x : { ...x, wish: true }));
}

function Fit({ job, record: c }: { job: JobDetail; record: ApplicantDetail['candidate'] }) {
  const checks = checksOf(job, c);
  const has = (name: string) => c.skills.some((k) => k.toLowerCase() === name.toLowerCase());
  const skills = [...job.skills].sort((a, b) => Number(b.isRequired) - Number(a.isRequired));
  const unlisted = skills.filter((k) => k.isRequired && !has(k.name)).length;
  if (!checks.length && !skills.length) {
    return <p className="cst-none">This job asks for no minimum marks or skills, so there is nothing to compare. Go by their work and background.</p>;
  }
  const asked = checks.filter((x) => !x.wish);

  return (
    <div className="ap-fit">
      <h2>Against what you asked for</h2>
      {checks.length > 0 && (
        <>
          {asked.length > 0 && (
            <p className="ap-sum">
              Meets {asked.filter((x) => x.ok).length} of {asked.length}
            </p>
          )}
          <ul>
            {checks.map((x) => (
              <li key={x.label} className={x.ok ? 'is-ok' : x.ok === false && !x.wish ? 'is-no' : ''}>
                <span className="ap-mark" aria-hidden="true">
                  {x.ok ? '✓' : x.ok === null ? '?' : x.wish ? '–' : '✗'}
                </span>
                <div>
                  <b>{x.label}</b>
                  <span>
                    {x.wish ? 'Good to have' : 'You asked'}: {x.asked}
                  </span>
                </div>
                <strong>
                  {x.theirs}
                  <span className="sr-only">{x.ok ? ', meets it' : x.ok === false ? ', does not meet it' : ''}</span>
                </strong>
              </li>
            ))}
          </ul>
        </>
      )}
      {skills.length > 0 && (
        <>
          <p className="ap-sum">
            Skills: {skills.filter((k) => has(k.name)).length} of {skills.length}
          </p>
          <div className="ap-skills">
            {skills.map((k) => (
              <span key={k.id} className={has(k.name) ? 'is-ok' : ''}>
                {has(k.name) ? '✓ ' : ''}
                {k.name}
                {!has(k.name) && (k.isRequired ? ' (asked for, not listed)' : ' (not listed)')}
              </span>
            ))}
          </div>
          {unlisted > 0 && <p className="cst-none">Not listed means it is missing from their profile. They may still have it, so check their work or ask.</p>}
        </>
      )}
    </div>
  );
}
