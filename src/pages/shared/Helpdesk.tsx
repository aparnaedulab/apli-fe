import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { CATEGORY, helpdeskApi, ref, STATUS_LABEL, when, type QuickAnswer, type SupportCategory, type SupportPriority, type Targets, type Ticket, type TicketRow } from '../../api/helpdesk';
import './Grievances.css';
import './helpdesk.css';

/**
 * Your own requests to the Apli.ai helpdesk: the list, a form to ask, and a
 * request's conversation at /helpdesk/:id.
 */

const fail = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const TONE = { OPEN: '', WAITING: 'is-warn', RESOLVED: 'is-good' } as const;

export function Thread({ ticket }: { ticket: Ticket }) {
  return (
    <ol className="hd-thread">
      {ticket.messages.map((m) => (
        <li key={m.id} className={m.fromDesk ? 'is-desk' : ''}>
          <p className="hd-who">
            <b>{m.fromDesk ? `${m.author?.fullName ?? 'Apli.ai'} · Apli.ai helpdesk` : (m.author?.fullName ?? 'Them')}</b>
            <span className="gv-muted">{when(m.createdAt)}</span>
          </p>
          <p className="hd-body">{m.body}</p>
        </li>
      ))}
    </ol>
  );
}

function Ask({ targets, onDone, initial = '' }: { targets: Targets | null; onDone: (t: Ticket) => void; initial?: string }) {
  const [category, setCategory] = useState<SupportCategory | ''>('');
  const [priority, setPriority] = useState<SupportPriority>('NORMAL');
  const [subject, setSubject] = useState(initial.slice(0, 160));
  const [body, setBody] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // The page they came from, when they came from the menu.
  const from = (useLocation().state as { from?: string } | null)?.from;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!category) return setError('Pick what it is about.');
    setBusy(true);
    setError('');
    try {
      onDone(await helpdeskApi.raise({ category, priority, subject, body, page: from }));
    } catch (err) {
      setError(fail(err, 'Could not send it. Try again.'));
      setBusy(false);
    }
  }

  return (
    <form className="hd-ask" onSubmit={submit}>
      <h2>Ask for help</h2>
      {error && <p className="gv-error">{error}</p>}
      <label>
        <span>What is it about?</span>
        <select value={category} onChange={(e) => setCategory(e.target.value as SupportCategory)}>
          <option value="">Choose…</option>
          {(Object.keys(CATEGORY) as SupportCategory[]).map((c) => (
            <option key={c} value={c}>
              {CATEGORY[c]}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>In a line</span>
        <input value={subject} maxLength={160} onChange={(e) => setSubject(e.target.value)} placeholder="The test page stays blank" />
      </label>
      <label>
        <span>What happened? What did you expect?</span>
        <textarea rows={5} value={body} maxLength={5000} onChange={(e) => setBody(e.target.value)} />
      </label>
      <fieldset className="hd-urgency">
        <legend>How soon?</legend>
        <label>
          <input type="radio" name="priority" checked={priority === 'NORMAL'} onChange={() => setPriority('NORMAL')} />
          Normal{targets ? `: a reply within ${targets.NORMAL.respond} hours` : ''}
        </label>
        <label>
          <input type="radio" name="priority" checked={priority === 'URGENT'} onChange={() => setPriority('URGENT')} />
          Urgent, it stops me today{targets ? `: within ${targets.URGENT.respond} hours` : ''}
        </label>
      </fieldset>
      <p className="gv-muted">Never write a password here. The helpdesk will never ask for one.</p>
      <div>
        <button type="submit" className="gv-btn is-primary" disabled={busy || subject.trim().length < 4 || body.trim().length < 2}>
          {busy ? 'Sending…' : 'Send to the helpdesk'}
        </button>
      </div>
    </form>
  );
}

/** A question in plain words, answered from the help answers before anyone raises a request. */
function Quick({ onStuck }: { onStuck: (question: string) => void }) {
  const [q, setQ] = useState('');
  const [asked, setAsked] = useState('');
  const [reply, setReply] = useState<QuickAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (q.trim().length < 3 || busy) return;
    setBusy(true);
    setError('');
    try {
      setReply(await helpdeskApi.ask(q));
      setAsked(q);
    } catch (err) {
      setError(fail(err, 'Could not answer that just now.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="hd-quick">
      <form onSubmit={submit}>
        <label>
          <span>Quick answer</span>
          <div className="hd-quick-row">
            <input value={q} maxLength={300} onChange={(e) => setQ(e.target.value)} placeholder="Ask in your own words, for example: how do I add my colleagues?" />
            <button type="submit" className="gv-btn is-primary" disabled={busy || q.trim().length < 3}>
              {busy ? 'Looking…' : 'Ask'}
            </button>
          </div>
        </label>
      </form>
      {error && <p className="gv-error">{error}</p>}
      {reply && (
        <div className="hd-quick-reply" aria-live="polite">
          {reply.answer ? (
            <>
              <p className="hd-body">{reply.answer}</p>
              <p className="gv-muted hd-quick-note">
                {reply.source === 'ai' ? 'Written from the help answers below.' : 'From the help answers.'}
              </p>
              {reply.related.length > (reply.source === 'faq' ? 1 : 0) && (
                <details>
                  <summary>{reply.source === 'faq' ? 'Other answers that may help' : 'The help answers it used'}</summary>
                  <ul>
                    {reply.related.slice(reply.source === 'faq' ? 1 : 0).map((r) => (
                      <li key={r.question}>
                        <b>{r.question}</b>
                        <span>{r.answer}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          ) : (
            <p className="hd-body">I could not find that in the help answers.</p>
          )}
          <p className="hd-quick-stuck">
            {reply.answer ? 'Not what you needed?' : 'The Apli.ai team can help.'}{' '}
            <button type="button" className="gv-link" onClick={() => onStuck(asked)}>
              Ask the helpdesk
            </button>
          </p>
        </div>
      )}
    </section>
  );
}

function One({ id }: { id: string }) {
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    helpdeskApi.get(id).then(setTicket).catch((e) => setError(fail(e, 'Could not load it.')));
  }, [id]);
  const act = async (fn: () => Promise<Ticket>) => {
    setBusy(true);
    setError('');
    try {
      setTicket(await fn());
      setText('');
    } catch (e) {
      setError(fail(e, 'Could not send it.'));
    } finally {
      setBusy(false);
    }
  };
  if (!ticket) return error ? <p className="gv-error">{error}</p> : <p className="gv-muted">Loading…</p>;
  return (
    <section className="hd-one">
      <Link to="/helpdesk" className="gv-link">
        ← All your requests
      </Link>
      <div className="hd-one-head">
        <h2>
          {ref(ticket.number)} · {ticket.subject}
        </h2>
        <span className={`gv-pill ${TONE[ticket.status]}`}>{STATUS_LABEL[ticket.status]}</span>
      </div>
      <p className="gv-muted">
        {CATEGORY[ticket.category]} · {ticket.priority === 'URGENT' ? 'Urgent' : 'Normal'} · asked {when(ticket.createdAt)}
        {!ticket.firstResponseAt && ticket.status === 'OPEN' ? ` · a first reply is due by ${when(ticket.respondBy)}` : ''}
      </p>
      <Thread ticket={ticket} />
      {error && <p className="gv-error">{error}</p>}
      <form
        className="hd-reply"
        onSubmit={(e) => {
          e.preventDefault();
          void act(() => helpdeskApi.reply(ticket.id, text));
        }}
      >
        <label>
          <span>{ticket.status === 'RESOLVED' ? 'Not sorted after all? Reply and it opens again.' : 'Add to it'}</span>
          <textarea rows={3} value={text} maxLength={5000} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="hd-actions">
          <button type="submit" className="gv-btn is-primary" disabled={busy || text.trim().length < 2}>
            Send
          </button>
          {ticket.status !== 'RESOLVED' && (
            <button type="button" className="gv-btn" disabled={busy} onClick={() => void act(() => helpdeskApi.resolve(ticket.id))}>
              It is sorted
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

export default function MyHelpdesk() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [rows, setRows] = useState<TicketRow[] | null>(null);
  const [targets, setTargets] = useState<Targets | null>(null);
  const [asking, setAsking] = useState(false);
  const [initial, setInitial] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (id) return;
    helpdeskApi
      .mine()
      .then((r) => {
        setRows(r.tickets);
        setTargets(r.targets);
      })
      .catch((e) => setError(fail(e, 'Could not load your requests.')));
  }, [id]);

  if (id) return <One id={id} />;
  return (
    <div className="hd">
      {error && <p className="gv-error">{error}</p>}
      {!asking && (
        <Quick
          onStuck={(question) => {
            setInitial(question);
            setAsking(true);
          }}
        />
      )}
      {asking ? (
        <Ask key={initial} initial={initial} targets={targets} onDone={(t) => navigate(`/helpdesk/${t.id}`)} />
      ) : (
        <div>
          <button type="button" className="gv-btn" onClick={() => setAsking(true)}>
            Ask the helpdesk
          </button>
        </div>
      )}
      {rows && rows.length > 0 && (
        <section>
          <h2 className="hd-h2">Your requests</h2>
          <ul className="hd-list">
            {rows.map((t) => (
              <li key={t.id}>
                <Link to={`/helpdesk/${t.id}`}>
                  <span className="hd-ref">{ref(t.number)}</span>
                  <b>{t.subject}</b>
                  <span className={`gv-pill ${TONE[t.status]}`}>{STATUS_LABEL[t.status]}</span>
                  <span className="gv-muted">{when(t.updatedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
