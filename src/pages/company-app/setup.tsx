import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { CompanySetup, SetupKey } from '../../api/companyApp';

/**
 * A new company's first steps, in order: its page, a simulation, a job, its
 * team. The overview shows them first and big; every other company page
 * carries a slim bar saying which step is next, until they are done.
 */

interface StepCopy {
  title: string;
  /** Why this step, in a sentence or two. */
  why: (verified: boolean) => string;
  cta: string;
  to: string;
}

export const STEPS: Record<SetupKey, StepCopy> = {
  profile: {
    title: 'Set up your company page',
    why: () => 'Students read it before they do your simulations or apply to your jobs. Add your logo and a few lines on what you do and how you hire.',
    cta: 'Set up your company page',
    to: '/company/profile',
  },
  simulation: {
    title: 'Write your first simulation',
    why: () =>
      'A few short tasks from a real week in the job. Apli.ai checks it, then students can start it. It is how you find people who can actually do the work.',
    cta: 'Write a simulation',
    to: '/company/simulations/new',
  },
  job: {
    title: 'Post your first job',
    why: (verified) =>
      verified
        ? 'Describe the role, the pay and the rounds, and send it to colleges or university departments. Each approves it before its students see it.'
        : 'Describe the role, the pay and the rounds now. It is saved as a draft, and you can publish it as soon as Apli.ai has verified your company.',
    cta: 'Create a job',
    to: '/company/jobs/new',
  },
  team: {
    title: 'Invite your team',
    why: () => 'Add the recruiters and interviewers who will review students’ work and run interviews. You can do this any time.',
    cta: 'Invite your team',
    to: '/company/team',
  },
};

const MISSING: Record<string, string> = {
  logo: 'Your logo',
  about: 'What your company does (a few sentences, at least 80 characters)',
};

/** Sent by a page that may have finished a step, so the bar reads it again. */
export const SETUP_CHANGED = 'company-setup-changed';

/** Remembers that this person skipped the optional last step. */
export const skipKey = (userId: string) => `company.setup.skipped.${userId}`;

export function setupSkipped(userId: string | undefined): boolean {
  if (!userId) return false;
  try {
    return window.localStorage.getItem(skipKey(userId)) === '1';
  } catch {
    return false;
  }
}

/** Whether the guide should still be shown: something left that is not skipped. */
export function setupOpen(setup: CompanySetup | undefined, userId: string | undefined): boolean {
  if (!setup?.next) return false;
  const step = setup.steps.find((s) => s.key === setup.next);
  return !(step?.optional && setupSkipped(userId));
}

/** The overview's "Get started": every step, the next one open and highlighted. */
export function GetStarted({ setup, verified, userId }: { setup: CompanySetup; verified: boolean; userId?: string }) {
  const [picked, setPicked] = useState<SetupKey | null>(null);
  const [, redraw] = useState(0);
  const shown = picked ?? setup.next ?? 'profile';
  const step = setup.steps.find((s) => s.key === shown)!;
  const copy = STEPS[shown];
  const at = setup.steps.findIndex((s) => s.key === shown) + 1;

  function skip() {
    if (!userId) return;
    try {
      window.localStorage.setItem(skipKey(userId), '1');
    } catch {
      /* the step shows again next time */
    }
    redraw((n) => n + 1);
  }

  return (
    <section className="ca-setup" aria-labelledby="ca-setup-h">
      <div className="ca-setup-head">
        <div>
          <p className="ca-setup-eyebrow">Get started · {setup.done} of {setup.total} done</p>
          <h2 id="ca-setup-h">Get your company ready for students</h2>
        </div>
        <div className="ca-setup-bar" aria-hidden="true">
          <span style={{ width: `${(setup.done / setup.total) * 100}%` }} />
        </div>
      </div>

      <ol className="ca-setup-steps">
        {setup.steps.map((s, i) => (
          <li key={s.key}>
            <button
              type="button"
              className={`ca-setup-step ${s.done ? 'is-done' : ''} ${s.key === setup.next ? 'is-next' : ''} ${s.key === shown ? 'is-shown' : ''}`}
              aria-current={s.key === shown ? 'step' : undefined}
              onClick={() => setPicked(s.key)}
            >
              <span className="ca-setup-num" aria-hidden="true">
                {s.done ? '✓' : i + 1}
              </span>
              <span className="ca-setup-label">
                <b>{STEPS[s.key].title}</b>
                <small>{s.done ? 'Done' : s.key === setup.next ? 'Do this next' : s.optional ? 'Optional' : 'Not yet'}</small>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className={`ca-setup-now ${step.done ? 'is-done' : ''}`}>
        <div>
          <p className="ca-setup-stepno">
            Step {at} of {setup.total}
            {step.optional ? ' · optional' : ''}
            {step.done ? ' · done' : ''}
          </p>
          <h3>{copy.title}</h3>
          <p>{copy.why(verified)}</p>
          {!step.done && step.missing && step.missing.length > 0 && (
            <ul className="ca-setup-missing">
              {step.missing.map((m) => (
                <li key={m}>{MISSING[m] ?? m}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="ca-setup-go">
          <Link to={copy.to} className={`sa-btn ${step.done ? 'is-ghost' : ''}`}>
            {step.done ? 'Open it again' : copy.cta} <span aria-hidden="true">→</span>
          </Link>
          {!step.done && step.optional && userId && (
            <button type="button" className="ca-setup-skip" onClick={skip}>
              Skip for now
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
