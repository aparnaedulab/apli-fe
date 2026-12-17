import { useEffect, useState } from 'react';
import type { ApplicantRow } from '../../api/applications';
import { jobApi, type JobDetail, type JobPulse as Pulse } from '../../api/jobs';
import { COUNTED_FROM, daysSince, fewWentOn } from './people';

const people = (n: number) => `${n} ${n === 1 ? 'student' : 'students'}`;

/** What stands out, most useful first. Each is worked out from counts, and says the counts. */
function notesOf(p: Pulse, rows: ApplicantRow[], open: boolean): string[] {
  const out: string[] = [];
  const fresh = rows.filter((r) => r.status === 'APPLIED' || r.status === 'UNDER_REVIEW');
  const oldest = fresh.length ? Math.max(...fresh.map((r) => daysSince(r.appliedAt))) : 0;
  if (oldest >= 3) out.push(`${fresh.length === 1 ? 'The new applicant has' : `${fresh.length} new applicants are waiting. The first has`} waited ${oldest} days for an answer.`);
  if (open && fewWentOn(p.opened, p.applied)) out.push(`Only ${p.applied} of the ${p.opened} who opened it applied. Check the pay, the description and who can apply.`);
  if (open && p.narrowest && p.narrowest.cut > 0) out.push(`Your biggest limit is ${p.narrowest.label}: it leaves out ${people(p.narrowest.cut)}.`);
  // A share means little among one or two people.
  if (p.applied >= 3 && p.scarceSkill && p.scarceSkill.count / p.applied >= 0.5) out.push(`${p.scarceSkill.count} of ${p.applied} applicants do not list ${p.scarceSkill.name}, which you asked for.`);
  if (p.applied >= 3 && p.topCollege && p.topCollege.count / p.applied >= 0.5 && p.topCollege.count < p.applied) out.push(`${p.topCollege.count} of ${p.applied} applicants are from ${p.topCollege.name}.`);
  return out.slice(0, 3);
}

/** One job's interest at a glance: who could apply, who looked, who did, and what stands out. */
export default function JobPulse({ job, rows }: { job: JobDetail; rows: ApplicantRow[] }) {
  const [p, setP] = useState<Pulse | null>(null);
  useEffect(() => {
    // Helpful beside the applicants, never in their way.
    jobApi.pulse(job.id).then(setP).catch(() => setP(null));
  }, [job.id]);
  if (!p) return null;

  const open = job.status === 'PUBLISHED';
  const notes = notesOf(p, rows, open);
  const steps: [string, number, string?][] = [
    ...(p.qualify !== null ? [['Qualify to apply', p.qualify] as [string, number]] : []),
    ['Opened the job', p.opened, open && p.openedThisWeek ? `${p.openedThisWeek} new this week` : undefined],
    ['Applied', p.applied, p.opened ? `${Math.round((p.applied / p.opened) * 100)}% of those who opened it` : undefined],
  ];
  return (
    <section className="jp-box" aria-label="How this job is doing">
      <dl>
        {steps.map(([label, count, more]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {count}
              {more && <span>{more}</span>}
            </dd>
          </div>
        ))}
      </dl>
      {(notes.length > 0 || (job.publishedAt && job.publishedAt < COUNTED_FROM)) && (
        <ul>
          {notes.map((t) => (
            <li key={t}>{t}</li>
          ))}
          {job.publishedAt && job.publishedAt < COUNTED_FROM && <li className="is-quiet">Students who opened it are counted from 14 December 2026, so earlier ones are missing.</li>}
        </ul>
      )}
    </section>
  );
}
