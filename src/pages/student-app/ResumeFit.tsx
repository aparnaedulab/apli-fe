import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { candidateApi, studentJobsApi, type JobCard, type ResumeBuild, type ResumeFit } from '../../api/candidate';

/**
 * Tune this version of the resume for one role: pick a role open to you,
 * and see which of its skills and words this version carries, which of your
 * entries fit it best, and whether hiring software can read it. Checked again
 * as you change the version below.
 *
 * Missing words are things to add only if they are true of you.
 */
export function RoleFit({ build, onApply }: { build: ResumeBuild; onApply: (s: ResumeFit['suggested']) => void }) {
  const [params, setParams] = useSearchParams();
  const [jobs, setJobs] = useState<JobCard[] | null>(null);
  const jobId = params.get('job') ?? '';
  const [fit, setFit] = useState<ResumeFit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const key = JSON.stringify(build);

  useEffect(() => {
    studentJobsApi
      .list()
      .then((r) => setJobs(r.jobs))
      .catch(() => setJobs([]));
  }, []);

  // Read again a moment after each change, not on every keystroke.
  useEffect(() => {
    if (!jobId) {
      setFit(null);
      return;
    }
    const t = setTimeout(() => {
      candidateApi
        .resumeFit(jobId, JSON.parse(key) as ResumeBuild)
        .then((f) => {
          setFit(f);
          setError(null);
        })
        .catch((e: Error) => setError(e.message));
    }, 500);
    return () => clearTimeout(t);
  }, [jobId, key]);

  const pick = (id: string) => {
    setApplied(false);
    const next = new URLSearchParams(params);
    if (id) next.set('job', id);
    else next.delete('job');
    setParams(next, { replace: true });
  };

  const missingOnProfile = fit?.skills.filter((s) => !s.onResume && s.onProfile) ?? [];
  const missingAll = fit?.skills.filter((s) => !s.onResume && !s.onProfile) ?? [];

  return (
    <section className="pp-panel rf">
      <h2>Tune it for a role</h2>
      <label className="pp-field">
        <span>Role</span>
        <select value={jobId} onChange={(e) => pick(e.target.value)}>
          <option value="">Choose a role open to you…</option>
          {(jobs ?? []).map((j) => (
            <option key={j.id} value={j.id}>
              {j.companyName} - {j.title}
            </option>
          ))}
        </select>
        <small>See how this version reads to that company, and to the hiring software many companies use to sort resumes.</small>
      </label>

      {error && <p className="sa-alert">{error}</p>}

      {fit && (
        <div className="rf-body">
          <div className="rf-score">
            <b>{fit.score === null ? '–' : `${fit.score}%`}</b>
            <span>
              of {fit.role.company}'s skills and words for {fit.role.title} are on this version
              <small>Required skills count double.</small>
            </span>
            {!applied && (
              <button
                type="button"
                className="sa-btn is-small"
                onClick={() => {
                  onApply(fit.suggested);
                  setApplied(true);
                }}
              >
                Start this version for the role
              </button>
            )}
            {applied && <span className="pp-badge is-green">Headline, skills order and layout set below. Build it when ready.</span>}
          </div>

          {fit.skills.length > 0 && (
            <div>
              <h3>Skills the role lists</h3>
              <ul className="rf-chips">
                {fit.skills.map((s) => (
                  <li key={s.name} className={s.onResume ? 'is-ok' : 'is-no'}>
                    <span aria-hidden="true">{s.onResume ? '✓' : '✗'}</span> {s.name}
                    {s.required && <i> required</i>}
                  </li>
                ))}
              </ul>
              {missingOnProfile.length > 0 && (
                <p className="pp-note">
                  On your profile but not on this version: <b>{missingOnProfile.map((s) => s.name).join(', ')}</b>. Tick them under
                  Skills below, or start this version for the role.
                </p>
              )}
              {missingAll.length > 0 && (
                <p className="pp-note">
                  Not on your profile: <b>{missingAll.map((s) => s.name).join(', ')}</b>. If you have used them, add them to your
                  profile and say where in a project. If not, leave them off: an interview will ask.
                </p>
              )}
            </div>
          )}

          {fit.keywords.length > 0 && (
            <div>
              <h3>Words the role uses most</h3>
              <ul className="rf-chips">
                {fit.keywords.map((k) => (
                  <li key={k.word} className={k.onResume ? 'is-ok' : ''}>
                    {k.onResume && <span aria-hidden="true">✓ </span>}
                    {k.word}
                  </li>
                ))}
              </ul>
              <p className="pp-note">Where one is true of your work, use the same word in a project or internship line below.</p>
            </div>
          )}

          {fit.entries.length > 1 && (
            <div>
              <h3>Your entries, best fit first</h3>
              <ol className="rf-entries">
                {fit.entries.map((e) => (
                  <li key={e.id}>
                    <b>{e.title}</b>
                    <small>{e.matches.length ? `Carries: ${e.matches.join(', ')}` : 'Carries none of the role’s words'}</small>
                  </li>
                ))}
              </ol>
              <p className="pp-note">Put the best fits first in their wording; hide one that carries nothing if the page is full.</p>
            </div>
          )}

          <div>
            <h3>Readable by hiring software</h3>
            <ul className="rf-checks">
              {fit.checks.map((c) => (
                <li key={c.label} className={c.ok ? 'is-ok' : 'is-no'}>
                  <span aria-hidden="true">{c.ok ? '✓' : '!'}</span>
                  <span>
                    {c.label}
                    {c.fix && <small>{c.fix}</small>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
