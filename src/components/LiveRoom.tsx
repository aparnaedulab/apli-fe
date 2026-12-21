import { Link } from 'react-router-dom';
import type { CallCalls } from '../api/calls';
import { CallRoom } from './CallRoom';
import './live.css';

/** A live session's video room, for a host or a student. */
export function LiveRoom({ id, calls, back, host }: { id: string; calls: CallCalls; back: string; host: boolean }) {
  return (
    <div className="ls-vars">
      <div className="room-bar sa-wrap">
        <Link to={back} className="sa-link">
          ← Live sessions
        </Link>
      </div>
      <CallRoom
        inviteId={id}
        calls={calls}
        them={host ? 'You come in as the host and can let people in, mute and share your screen.' : 'You come in with your camera and microphone off; turn them on to ask a question.'}
        joinLabel={host ? 'Open the room' : 'Join the session'}
        side={(state) => (
          <div className="ls-side">
            <h2>{state.round}</h2>
            <p>{state.company}</p>
            {state.fallback && (
              <p>
                Video not working? <a href={state.fallback} target="_blank" rel="noreferrer">Use the meeting link</a>
              </p>
            )}
          </div>
        )}
      />
    </div>
  );
}
