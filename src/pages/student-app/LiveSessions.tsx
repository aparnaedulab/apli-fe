import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { studentLiveApi, whenText, type StudentSession } from '../../api/liveSessions';
import { LiveRoom } from '../../components/LiveRoom';
import { useCollegeWord } from '../../lib/collegeWord';
import Shell from './Shell';
import '../../components/live.css';

const KIND: Record<StudentSession['hostKind'], string> = { COLLEGE: 'Placement cell', COMPANY: 'Company', UNIVERSITY: 'University' };

/** Live talks, workshops and Q&A from the student's placement cell, the university and companies. */
export default function LiveSessions() {
  const { word } = useCollegeWord();
  const [list, setList] = useState<StudentSession[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const read = () => studentLiveApi.list().then(setList, (e) => setError(e instanceof ApiError ? e.message : 'Could not load the sessions.'));
    void read();
    // The Join button appears when the room opens.
    const t = setInterval(read, 60_000);
    return () => clearInterval(t);
  }, []);

  async function act(s: StudentSession, fn: (id: string) => Promise<StudentSession[]>) {
    setBusy(s.id);
    setError(null);
    try {
      setList(await fn(s.id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(null);
    }
  }

  const mine = (list ?? []).filter((s) => s.mine);
  const rest = (list ?? []).filter((s) => !s.mine);

  const card = (s: StudentSession) => (
    <li key={s.id} className={`ls-card ${s.cancelled ? 'is-cancelled is-past' : ''}`}>
      <div>
        <span className="ls-host">
          {KIND[s.hostKind]} · {s.host}
        </span>
        <b>{s.title}</b>
        <small>
          {whenText(s.startsAt, s.durationMin)}
          {s.speaker ? ` · ${s.speaker}` : ''}
          {s.seatsLeft !== null && !s.mine && !s.cancelled ? ` · ${s.seatsLeft} seat${s.seatsLeft === 1 ? '' : 's'} left` : ''}
        </small>
        <p className="ls-about">{s.about}</p>
      </div>
      <div className="ls-card-actions">
        {s.cancelled ? (
          <small>Cancelled</small>
        ) : s.mine ? (
          <>
            {s.open ? (
              <Link to={`/student/live/${s.id}`} className="sa-btn is-small">
                Join now
              </Link>
            ) : (
              <small>Seat saved. Join opens 10 minutes before.</small>
            )}
            <button type="button" className="sa-quiet" disabled={busy === s.id} onClick={() => void act(s, studentLiveApi.giveUp)}>
              Give up my seat
            </button>
          </>
        ) : (
          <button
            type="button"
            className="sa-btn is-small"
            disabled={busy === s.id || s.seatsLeft === 0}
            onClick={() => void act(s, studentLiveApi.take)}
          >
            {s.seatsLeft === 0 ? 'Full' : 'Save a seat'}
          </button>
        )}
      </div>
    </li>
  );

  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">Live sessions</p>
          <h1>
            Talks and <span className="sa-mark">Q&amp;A</span>, live
          </h1>
          <p className="sa-lede">
            From your {word}’s placement cell, the university and companies. Save a seat, then join on video at the time. Hosts see
            only how many came, not who.
          </p>
        </div>
      </section>
      <div className="sa-wrap sa-body">
        {error && <p className="sa-alert">{error}</p>}
        {list === null && !error && <p className="sa-loading">Loading…</p>}
        {list && list.length === 0 && <p className="ls-empty">No live sessions are coming up. New ones show here as soon as they are planned.</p>}
        {mine.length > 0 && (
          <section>
            <h2 className="ls-h2">Your seats</h2>
            <ul className="ls-list">{mine.map(card)}</ul>
          </section>
        )}
        {rest.length > 0 && (
          <section style={{ marginTop: 20 }}>
            <h2 className="ls-h2">Coming up</h2>
            <ul className="ls-list">{rest.map(card)}</ul>
          </section>
        )}
      </div>
    </Shell>
  );
}

export function StudentLiveRoom() {
  const { id = '' } = useParams();
  return (
    <Shell>
      <LiveRoom id={id} calls={studentLiveApi.calls} back="/student/live" host={false} />
    </Shell>
  );
}
