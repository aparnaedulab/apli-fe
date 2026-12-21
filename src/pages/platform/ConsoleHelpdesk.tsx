import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ConsoleHeader from './ConsoleHeader';
import { ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { CATEGORY, deskApi, dueText, ref, when, type DeskFilter, type DeskStats, type Targets, type Ticket, type TicketRow } from '../../api/helpdesk';
import { Thread } from '../shared/Helpdesk';
import '../shared/Grievances.css';
import '../shared/helpdesk.css';
import './Platform.css';

/**
 * The Apli.ai helpdesk, for the platform team: every request, the soonest
 * due first, and how the desk is doing against its response targets.
 */

const fail = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const hrs = (h: number | null) => (h === null ? '-' : h < 1 ? `${Math.round(h * 60)} min` : `${h} h`);
const pc = (p: number | null) => (p === null ? '-' : `${p}%`);
const DESK_STATUS = { OPEN: 'Needs a reply', WAITING: 'Waiting on them', RESOLVED: 'Sorted' } as const;
const TONE = { OPEN: 'is-warn', WAITING: '', RESOLVED: 'is-good' } as const;

function Stats({ s, targets }: { s: DeskStats; targets: Targets }) {
  return (
    <>
      <div className="gv-stats">
        <div className="gv-stat">
          <b>{s.waitingOnDesk}</b>
          <span>need a reply now</span>
        </div>
        <div className="gv-stat">
          <b className={s.overdueNow ? 'hd-due is-late' : ''}>{s.overdueNow}</b>
          <span>past the first-reply target</span>
        </div>
        <div className="gv-stat">
          <b>{hrs(s.medianFirstReplyHours)}</b>
          <span>typical first reply</span>
        </div>
        <div className="gv-stat">
          <b>{pc(s.repliedOnTimePct)}</b>
          <span>first replies on time</span>
        </div>
        <div className="gv-stat">
          <b>{hrs(s.medianResolveHours)}</b>
          <span>typical time to sort</span>
        </div>
        <div className="gv-stat">
          <b>{pc(s.resolvedOnTimePct)}</b>
          <span>sorted on time</span>
        </div>
      </div>
      <p className="gv-muted">
        Requests raised in the last {s.days} days: {s.raised} ({s.urgent} urgent), {s.resolved} sorted. Targets: urgent, a first reply within{' '}
        {targets.URGENT.respond} h and sorted within {targets.URGENT.resolve} h; normal, {targets.NORMAL.respond} h and {targets.NORMAL.resolve} h. “Typical” is the
        median.
      </p>
    </>
  );
}

function Desk({ id, onChange }: { id: string; onChange: () => void }) {
  const { user } = useAuth();
  const [t, setT] = useState<Ticket | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setT(null);
    deskApi.get(id).then(setT).catch((e) => setError(fail(e, 'Could not load it.')));
  }, [id]);
  const act = async (fn: () => Promise<Ticket>) => {
    setBusy(true);
    setError('');
    try {
      setT(await fn());
      setText('');
      onChange();
    } catch (e) {
      setError(fail(e, 'Could not do that.'));
    } finally {
      setBusy(false);
    }
  };
  if (!t) return error ? <p className="gv-error">{error}</p> : <p className="gv-muted">Loading…</p>;
  const mine = t.takenById === user?.id;
  return (
    <section className="hd-one">
      <div className="hd-one-head">
        <h2>
          {ref(t.number)} · {t.subject}
        </h2>
        <span className={`gv-pill ${TONE[t.status]}`}>{DESK_STATUS[t.status]}</span>
      </div>
      <p className="gv-muted">
        {t.raisedBy?.fullName} ({t.raisedBy?.email}) · {t.roleAtRaise.toLowerCase()}
        {t.tenantName ? ` at ${t.tenantName}` : ''} · {CATEGORY[t.category]} · {t.priority === 'URGENT' ? 'Urgent' : 'Normal'}
        {t.page ? ` · came from ${t.page}` : ''}
      </p>
      <p className="gv-muted">
        Asked {when(t.createdAt)} ·{' '}
        {t.firstResponseAt ? (
          `first reply ${when(t.firstResponseAt)}${new Date(t.firstResponseAt) > new Date(t.respondBy) ? ' (late)' : ''}`
        ) : (
          <span className={new Date(t.respondBy).getTime() < Date.now() ? 'hd-due is-late' : ''}>first reply due {dueText(t.respondBy)}</span>
        )}
        {' · '}
        {t.takenBy ? `with ${mine ? 'you' : t.takenBy.fullName}` : 'nobody has taken it'}
      </p>
      <Thread ticket={t} />
      {error && <p className="gv-error">{error}</p>}
      <form
        className="hd-reply"
        onSubmit={(e) => {
          e.preventDefault();
          void act(() => deskApi.reply(t.id, text, false));
        }}
      >
        <label>
          <span>Reply</span>
          <textarea rows={4} value={text} maxLength={5000} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="hd-actions">
          <button type="submit" className="gv-btn is-primary" disabled={busy || text.trim().length < 2}>
            Send reply
          </button>
          <button type="button" className="gv-btn" disabled={busy || text.trim().length < 2} onClick={() => void act(() => deskApi.reply(t.id, text, true))}>
            Send and mark sorted
          </button>
          {t.status === 'RESOLVED' ? (
            <button type="button" className="gv-btn" disabled={busy} onClick={() => void act(() => deskApi.status(t.id, 'OPEN'))}>
              Open again
            </button>
          ) : (
            <button type="button" className="gv-btn" disabled={busy} onClick={() => void act(() => deskApi.status(t.id, 'RESOLVED'))}>
              Mark sorted
            </button>
          )}
          <button type="button" className="gv-btn" disabled={busy} onClick={() => void act(() => deskApi.take(t.id, !mine))}>
            {mine ? 'Give it back to the desk' : 'Take it'}
          </button>
        </div>
      </form>
    </section>
  );
}

export default function ConsoleHelpdesk() {
  const { id } = useParams();
  const [filter, setFilter] = useState<DeskFilter>('ACTIVE');
  const [mine, setMine] = useState(false);
  const [data, setData] = useState<{ tickets: TicketRow[]; stats: DeskStats; targets: Targets } | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    deskApi
      .list(filter, mine)
      .then(setData)
      .catch((e) => setError(fail(e, 'Could not load the helpdesk.')));
  }, [filter, mine]);
  useEffect(load, [load]);

  return (
    <div className="console">
      <ConsoleHeader />
      <main className="console-main">
        <section className="console-hero">
          <div>
            <p className="eyebrow">Helpdesk</p>
            <h1>Help requests.</h1>
            <p className="console-lede">From anyone signed in to Apli.ai. Your replies reach them in their bell. The soonest due is at the top.</p>
          </div>
        </section>
        {error && <p className="gv-error">{error}</p>}
        {data && <Stats s={data.stats} targets={data.targets} />}
        <div className="hd-filters">
          <select value={filter} onChange={(e) => setFilter(e.target.value as DeskFilter)} aria-label="Show">
            <option value="ACTIVE">Not sorted yet</option>
            <option value="OPEN">Needs a reply</option>
            <option value="WAITING">Waiting on them</option>
            <option value="RESOLVED">Sorted</option>
            <option value="ALL">All</option>
          </select>
          <label className="gv-muted">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only ones I have taken
          </label>
        </div>
        <div className="hd-desk">
          <div>
            {data && data.tickets.length === 0 && <p className="gv-muted">Nothing here.</p>}
            {data && data.tickets.length > 0 && (
              <ul className="hd-list">
                {data.tickets.map((t) => {
                  const late = t.status === 'OPEN' && !t.firstResponseAt && new Date(t.respondBy).getTime() < Date.now();
                  return (
                    <li key={t.id}>
                      <Link to={`/platform/helpdesk/${t.id}`} className={t.id === id ? 'is-on' : ''}>
                        <b>
                          <span className="hd-ref">{ref(t.number)}</span> {t.subject}
                        </b>
                        <span className={`gv-pill ${TONE[t.status]}`}>{t.priority === 'URGENT' ? 'Urgent' : DESK_STATUS[t.status]}</span>
                        <span className="gv-muted">
                          {t.raisedBy?.fullName} · {CATEGORY[t.category]}
                          {t.takenBy ? ` · ${t.takenBy.fullName}` : ''}
                        </span>
                        <span className={`gv-muted hd-due${late ? ' is-late' : ''}`}>
                          {t.status === 'OPEN' && !t.firstResponseAt ? `reply ${dueText(t.respondBy)}` : when(t.updatedAt)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {id ? <Desk id={id} onChange={load} /> : <p className="gv-muted">Pick a request to read and reply.</p>}
        </div>
      </main>
    </div>
  );
}
