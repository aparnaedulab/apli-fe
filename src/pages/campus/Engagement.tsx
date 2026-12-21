import { useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import { engagementApi, type EngagementGroup, type EngagementReport } from '../../api/mis';
import './engagement.css';

/**
 * Engagement against performance: how much the college's students practise,
 * beside how ready they are. Groups and counts for everyone; names only for
 * students who share their readiness, and only in the two groups to act on.
 */

const pct = (v: number | null) => (v === null ? '—' : `${v}%`);

export default function Engagement() {
  const [data, setData] = useState<EngagementReport | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    engagementApi
      .get()
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load it.'));
  }, []);
  if (error) return <p className="gv-error">{error}</p>;
  if (!data) return <p className="gv-muted">Loading…</p>;
  const t = data.total;
  const at = data.onTrackAt;

  const GROUP: Record<EngagementGroup, { title: string; what: string; tone: string }> = {
    ACTIVE_STRUGGLING: { title: 'Practising, not getting there', what: `Practise often, readiness under ${at}%. Help them practise differently.`, tone: 'is-act' },
    QUIET_BEHIND: { title: 'Quiet and behind', what: `Rarely practise, readiness under ${at}% or not measured. A nudge, or a conversation.`, tone: 'is-act' },
    ACTIVE_NEW: { title: 'Practising, not measured yet', what: 'Practise often but too little measured so far. Give it time.', tone: '' },
    QUIET_ON_TRACK: { title: 'Quiet but on track', what: `Readiness ${at}% or more without much practice lately. Keep them sharp.`, tone: '' },
    ACTIVE_ON_TRACK: { title: 'Practising and on track', what: `Practise often, readiness ${at}% or more.`, tone: 'is-good' },
  };
  const order: EngagementGroup[] = ['ACTIVE_STRUGGLING', 'QUIET_BEHIND', 'ACTIVE_NEW', 'QUIET_ON_TRACK', 'ACTIVE_ON_TRACK'];

  return (
    <>
      <p className="gv-muted mis-note">
        Practice is the days each student practised in the last {data.windowDays} days (questions, lessons, mock interviews, simulation
        work, tests). <b>Active</b> means {data.activeDays} days or more. Readiness is measured, never self-reported. No student’s own
        days are shown to anyone.
      </p>

      <div className="gv-stats">
        <div className="gv-stat">
          <b>{t.students}</b>
          <span>students</span>
        </div>
        <div className="gv-stat">
          <b>{pct(t.activePct)}</b>
          <span>active in the last {data.windowDays} days</span>
        </div>
        <div className="gv-stat">
          <b>{pct(t.readinessActive)}</b>
          <span>average readiness, active students</span>
        </div>
        <div className="gv-stat">
          <b>{pct(t.readinessQuiet)}</b>
          <span>average readiness, quiet students</span>
        </div>
      </div>

      <div className="eg-groups">
        {order.map((g) => {
          const names = data.named[g];
          return (
            <section key={g} className={`eg-group ${GROUP[g].tone}`}>
              <div className="eg-head">
                <h3>{GROUP[g].title}</h3>
                <b>{t.counts[g]}</b>
              </div>
              <p className="gv-muted">{GROUP[g].what}</p>
              {names && t.counts[g] > 0 && (
                <>
                  {names.length > 0 ? (
                    <ul className="eg-names">
                      {names.map((s) => (
                        <li key={s.candidateId}>
                          <span>{s.name}</span>
                          <span className="gv-muted">{s.readiness === null ? 'not measured' : `${s.readiness}%`}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {t.counts[g] > names.length && (
                    <p className="gv-muted eg-more">
                      {t.counts[g] - names.length} more who have not chosen to share their readiness.
                    </p>
                  )}
                </>
              )}
            </section>
          );
        })}
      </div>

      <h2 className="mis-h2">By batch</h2>
      {data.batches.length === 0 ? (
        <div className="gv-empty">No batches yet.</div>
      ) : (
        <div className="table-wrap">
          <table className="data-table mis-table">
            <thead>
              <tr>
                <th>Batch</th>
                <th className="num">Students</th>
                <th className="num">Active</th>
                <th className="num">Readiness, active</th>
                <th className="num">Readiness, quiet</th>
                <th className="num">Practising, not there</th>
                <th className="num">Quiet and behind</th>
              </tr>
            </thead>
            <tbody>
              {data.batches.map((b) => (
                <tr key={b.id}>
                  <td>
                    {b.name}
                    {b.graduationYear ? <span className="gv-muted"> · {b.graduationYear}</span> : null}
                  </td>
                  <td className="num">{b.students}</td>
                  <td className="num">{pct(b.activePct)}</td>
                  <td className="num">{pct(b.readinessActive)}</td>
                  <td className="num">{pct(b.readinessQuiet)}</td>
                  <td className="num">{b.counts.ACTIVE_STRUGGLING}</td>
                  <td className="num">{b.counts.QUIET_BEHIND}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
