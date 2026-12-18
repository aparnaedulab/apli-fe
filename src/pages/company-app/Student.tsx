import { IntroPlayer } from '../../components/IntroVideo';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { applicantApi, type ApplicantDetail } from '../../api/applications';
import { companyAppApi, type CompanyStudent, type StudentWork } from '../../api/companyApp';
import { INVITE_STATUS, slotText } from '../../api/interviewInvites';
import { dateText, OFFER_STATUS, offerLength, offerPay, placeText } from '../../api/offers';
import InviteToInterview from '../../components/InviteToInterview';
import Frame from './Frame';
import { useAccess } from './access';
import { OfferButton } from './Offers';
import { jobTypeText, STAGE, WORK_STATUS } from './people';
import { ReviewDecision, TestAnswers, WorkRead } from './Work';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const CLOSED = ['REJECTED', 'WITHDRAWN', 'DECLINED'];

/**
 * One student, whole: what they applied for, the work they did, their
 * interviews and any offer. Reached from their name on every other page, so
 * nobody has to be pieced together from five lists.
 */
export default function CompanyStudentPage() {
  const { candidateId = '' } = useParams();
  const navigate = useNavigate();
  const { sees, edits } = useAccess();
  const [data, setData] = useState<CompanyStudent | null>(null);
  const [record, setRecord] = useState<ApplicantDetail['candidate'] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    companyAppApi
      .student(candidateId)
      .then((d) => {
        setData(d);
        const a = d.applications[0];
        // The full record comes with an application; without one there is none to show.
        if (a) applicantApi.get(a.id).then((x) => setRecord(x.candidate)).catch(() => undefined);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load this student.'));
  }, [candidateId]);
  useEffect(load, [load]);

  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/company'));
  const s = data?.student;
  const open = data?.applications.find((a) => !CLOSED.includes(a.status));
  const interviewing = data?.interviews.some((i) => i.status === 'PENDING' || i.status === 'ACCEPTED');
  const offered = data?.offers.some((o) => o.status === 'SENT' || o.status === 'ACCEPTED');
  const deciding = edits('work') && data?.work.some((w) => w.status === 'IN_REVIEW' && w.item);
  const resume = data?.applications.find((a) => a.resumeUrl)?.resumeUrl;

  /** Inviting from here shortlists the application too, as it does from the job's own page. */
  async function shortlist() {
    if (!open || !edits('jobs') || !['APPLIED', 'UNDER_REVIEW'].includes(open.status)) return;
    await applicantApi.shortlist(open.id);
  }

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <button type="button" className="sa-link cst-back" onClick={back}>
            <span aria-hidden="true">←</span> Back
          </button>
          <div className="cst-head">
            <div>
              <h1>{s?.name ?? (error ? 'Student' : 'Loading…')}</h1>
              {s && (
                <>
                  <p className="sa-lede">{[s.college, s.course, s.batch].filter(Boolean).join(' · ') || 'Student'}</p>
                  <p className="ca-contact" style={{ marginTop: 8 }}>
                    <a href={`mailto:${s.email}`}>{s.email}</a>
                    {s.phone && <a href={`tel:${s.phone}`}>{s.phone}</a>}
                    {s.city && <span>{s.city}</span>}
                    {resume && (
                      <a href={resume} target="_blank" rel="noreferrer">
                        Resume ↗
                      </a>
                    )}
                  </p>
                </>
              )}
            </div>
            {data && s && (
              <div className="cst-actions">
                {!interviewing && (open || data.work.length > 0) && (
                  <InviteToInterview
                    candidateId={s.id}
                    candidateName={s.name}
                    job={open && { id: open.job.id, title: open.job.title }}
                    // Their work is waiting for a decision: that is the main button, not this.
                    quiet={deciding}
                    onSent={() => void shortlist().catch(() => undefined).then(load)}
                  />
                )}
                {!offered && (open || data.work.length > 0) && (
                  <OfferButton
                    candidateId={s.id}
                    runId={data.work.find((w) => !w.company)?.runId}
                    name={s.name}
                    job={open && { applicationId: open.id, title: open.job.title, jobType: open.job.jobType }}
                    quiet
                    onSent={load}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="sa-wrap sa-body">
        {error && <p className="sa-alert">{error}</p>}
        {s?.introVideo && <IntroPlayer video={s.introVideo} name={s.name} />}
        {data && s && (
          <div className="cst-page">
            {data.applications.length > 0 && (
              <Part title="Applied for">
                {data.applications.map((a) => (
                  <Card
                    key={a.id}
                    title={a.job.title}
                    line={`${jobTypeText(a.job.jobType)} · applied ${day(a.appliedAt)}`}
                    status={STAGE[a.status]}
                    to={`/company/jobs/${a.job.id}/applicants`}
                    go="All applicants"
                  />
                ))}
              </Part>
            )}

            <Progress data={data} />

            {sees('work') &&
              (data.work.length === 0 ? (
                <div>
                  <h2>Their work</h2>
                  <p className="sa-empty">They have not shown you any simulation work yet.</p>
                </div>
              ) : (
                <Part title="Their work">
                  {data.work.map((w) => (
                    <WorkCard key={w.runId} work={w} onDecided={load} />
                  ))}
                </Part>
              ))}

            <Background student={s} record={record} />
          </div>
        )}
      </div>
    </Frame>
  );
}

/** The interviews they are in and the offers they were made. */
export function Progress({ data }: { data: CompanyStudent }) {
  return (
    <>
      {data.interviews.length > 0 && (
        <Part title="Interviews">
          {data.interviews.map((i) => {
            const round = i.process.rounds.find((r) => r.order === i.currentRoundOrder);
            return (
              <Card
                key={i.id}
                title={i.role}
                line={
                  i.status === 'ACCEPTED' && round
                    ? `Round ${round.order} of ${i.process.rounds.length}: ${round.name}${round.slot ? ` · ${round.ownTime ? 'finish by ' : ''}${slotText(round.slot.startsAt)}` : ''}`
                    : `Invited ${day(i.createdAt)}`
                }
                status={INVITE_STATUS[i.status]}
                to={`/company/interviews/invites/${i.id}`}
                go="Open interview"
              />
            );
          })}
        </Part>
      )}

      {data.offers.length > 0 && (
        <Part title="Offers">
          {data.offers.map((o) => (
            <Card
              key={o.id}
              title={o.role}
              line={[
                o.kind === 'JOB' ? 'Job' : 'Internship',
                placeText(o),
                offerLength(o),
                offerPay(o),
                o.respondedAt ? `answered ${dateText(o.respondedAt)}` : `reply by ${dateText(o.respondBy)}`,
              ].join(' · ')}
              status={OFFER_STATUS[o.status]}
              to="/company/offers"
              go="All offers"
            />
          ))}
        </Part>
      )}
    </>
  );
}

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2>{title}</h2>
      <ul className="cst-cards">{children}</ul>
    </div>
  );
}

export function Card({ title, line, status, to, go }: { title: string; line: string; status: { label: string; tone: string }; to: string; go: string }) {
  return (
    <li className="cst-card">
      <div className="cst-card-head">
        <div>
          <h3>{title}</h3>
          <p>{line}</p>
        </div>
        <div className="cst-card-side">
          <span className={`sa-status ${status.tone}`}>{status.label}</span>
          <Link to={to} className="sa-link">
            {go} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </li>
  );
}

/** One simulation: where it stands, what they handed in, and the decision when it is waiting for one. */
export function WorkCard({ work: w, onDecided, closed = false }: { work: StudentWork; onDecided: () => void; closed?: boolean }) {
  const { edits } = useAccess();
  const waiting = w.status === 'IN_REVIEW' && w.item !== null && !w.company;
  const [shown, setShown] = useState(waiting && !closed);
  const st = WORK_STATUS[w.status];

  return (
    <li className="cst-card ca-review">
      <div className="cst-card-head">
        <div>
          <h3>{w.simulation}</h3>
          <p>
            {[
              w.company && `For ${w.company}`,
              w.total !== null && `Tests ${w.score} of ${w.total} right`,
              w.completedAt ? `Finished ${day(w.completedAt)}` : w.submittedAt && `Handed in ${day(w.submittedAt)}`,
              w.shared && 'Shared with you',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="cst-card-side">
          <span className={`sa-status ${st.tone}`}>{w.company ? 'Verified' : st.label}</span>
          {w.certificateCode && (
            <a href={`/certificates/${w.certificateCode}`} target="_blank" rel="noreferrer" className="sa-link">
              Certificate ↗
            </a>
          )}
        </div>
      </div>
      {w.status === 'NEEDS_WORK' && (
        <p className="cst-none">
          You asked for changes{w.reviewNote ? `: “${w.reviewNote}”` : '.'} Their new version appears here when they hand it in.
        </p>
      )}
      {(w.item !== null || w.tests.length > 0) && (
        <button type="button" className="sa-quiet cst-more" aria-expanded={shown} onClick={() => setShown((v) => !v)}>
          {shown ? 'Hide their work' : w.item ? 'See their work' : 'See their answers'}
        </button>
      )}
      {shown && (
        <>
          {w.item && <WorkRead item={w.item} />}
          {w.tests.map((t) => (
            <TestAnswers key={t.id} test={t} />
          ))}
          {waiting && edits('work') && <ReviewDecision runId={w.runId} onDone={onDecided} />}
        </>
      )}
    </li>
  );
}

const month = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
/** "Jun 2025 to Aug 2025", or "to now". */
const span = (from: string, to: string | null) => `${month(from)} to ${to ? month(to) : 'now'}`;

/** Marks, skills and projects. The full record only for somebody who applied. */
export function Background({ student, record: r }: { student: CompanyStudent['student']; record: ApplicantDetail['candidate'] | null }) {
  const pct = (v: string | null | undefined) => (v ? `${Number(v)}%` : null);
  const facts = (
    [
      ['CGPA', student.cgpa],
      ['10th', pct(r?.tenthPct)],
      ['12th', pct(r?.twelfthPct)],
      ['Diploma', pct(r?.diplomaPct)],
      ['Degree', pct(r?.degreePct)],
      ['Post-graduation', r?.pgCgpa ? `${Number(r.pgCgpa)} CGPA` : pct(r?.pgPct)],
      ['Backlogs now', r?.activeBacklogs],
      ['Gap years', r?.gapYears || null],
      ['Graduates', r?.graduationYear],
    ] as [string, string | number | null | undefined][]
  ).filter(([, v]) => v !== null && v !== undefined);
  if (!facts.length && !r?.skills.length && !r?.projects.length && !r?.experiences.length && !r?.educations.length && !r?.about) return null;

  return (
    <div>
      <h2>Background</h2>
      <div className="cst-card">
        {r?.about && <p>{r.about}</p>}
        {facts.length > 0 && (
          <dl className="sa-facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {r && r.skills.length > 0 && (
          <div className="cst-skills">
            {r.skills.map((k) => (
              <span key={k}>{k}</span>
            ))}
          </div>
        )}
        {r?.experiences.map((x) => (
          <div key={x.id} className="cst-card-head">
            <div>
              <h3>
                {x.title}, {x.organisation}
              </h3>
              <p>{[x.location, span(x.startDate, x.isCurrent ? null : x.endDate)].filter(Boolean).join(' · ')}</p>
              {x.description && <p>{x.description}</p>}
            </div>
          </div>
        ))}
        {r && r.educations.length > 0 && (
          <ul className="cst-edu">
            {r.educations.map((e) => (
              <li key={e.id}>
                <b>{e.degree}</b>, {e.institution}
                <span>
                  {[`${e.startYear}${e.endYear ? ` to ${e.endYear}` : ''}`, e.cgpa ? `${Number(e.cgpa)} CGPA` : pct(e.percentage)].filter(Boolean).join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        )}
        {r?.projects.map((p) => (
          <div key={p.id} className="cst-card-head">
            <div>
              <h3>{p.title}</h3>
              {p.description && <p>{p.description}</p>}
            </div>
            <div className="cst-card-side">
              {p.links.map((l) => (
                <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="sa-link">
                  {l.label || 'Open'} ↗
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
