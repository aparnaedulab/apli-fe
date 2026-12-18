import { useEffect, useState, type ReactNode } from 'react';
import { ApiError } from '../api/client';
import type { CallCalls, CallJoin, CallState } from '../api/calls';
import { slotText } from '../api/interviewInvites';
import JitsiCall from './JitsiCall';
import './room.css';

const inWords = (ms: number) => {
  const m = Math.ceil(ms / 60_000);
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'}`;
  const h = Math.floor(m / 60);
  return `${h} hour${h === 1 ? '' : 's'}${m % 60 ? ` ${m % 60} min` : ''}`;
};

/**
 * An interview room, for either side: before the call, when it opens and a
 * button to come in; in the call, the video with `side` beside it (the
 * coding pad, the verdict); after, a way back in.
 */
export function CallRoom({
  inviteId,
  calls,
  them,
  side,
  joinLabel,
  wide = false,
}: {
  /** The interview's id, or the group discussion sitting's, as `calls` expects. */
  inviteId: string;
  /** A wider side panel, for the marks grid of a group discussion. */
  wide?: boolean;
  calls: CallCalls;
  /** Who is on the other side, for the words. */
  them: string;
  side: (state: CallState) => ReactNode;
  joinLabel: string;
}) {
  const [state, setState] = useState<CallState | null>(null);
  const [join, setJoin] = useState<CallJoin | null>(null);
  const [left, setLeft] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());

  // Before the call: the state again every half minute, so the button appears on time.
  useEffect(() => {
    if (join) return;
    const read = () => calls.state(inviteId).then(setState).catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the call.'));
    void read();
    const t = setInterval(() => {
      setNow(Date.now());
      void read();
    }, 30_000);
    return () => clearInterval(t);
  }, [inviteId, calls, join]);

  async function come() {
    setBusy(true);
    setError(null);
    try {
      setJoin(await calls.join(inviteId));
      setLeft(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not join the call.');
    } finally {
      setBusy(false);
    }
  }

  if (join && !left) {
    return (
      <div className={`room ${wide ? 'is-wide' : ''}`}>
        <JitsiCall join={join} calls={calls} onLeft={() => setLeft(true)} />
        <aside className="room-side">{side(join.state)}</aside>
      </div>
    );
  }

  const opens = state?.opensAt ? new Date(state.opensAt).getTime() : null;
  return (
    <div className="room-wait">
      {error && <p className="sa-alert">{error}</p>}
      {!state && !error && <p className="sa-loading">Loading…</p>}
      {state && (
        <section className="sa-panel">
          <h2>{left ? 'You left the call' : state.open ? 'The call is open' : opens && opens > now ? `The call opens in ${inWords(opens - now)}` : 'No call right now'}</h2>
          <p>
            {state.round}
            {state.startsAt ? ` · ${slotText(state.startsAt)}` : ''}
            {state.durationMin ? ` · ${state.durationMin} min` : ''}
          </p>
          {!state.open && state.reason && !(opens && opens > now) && <p className="iv-muted">{state.reason}</p>}
          {state.open ? (
            <>
              <button type="button" className="sa-btn" disabled={busy} onClick={() => void come()}>
                {busy ? 'Joining…' : left ? 'Join again' : joinLabel}
              </button>
              <p className="iv-muted">You check your camera and microphone first. {them}</p>
            </>
          ) : null}
          {state.fallback && (
            <p className="room-fallback">
              Video not working? <a href={state.fallback} target="_blank" rel="noreferrer">Use the meeting link instead</a>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
