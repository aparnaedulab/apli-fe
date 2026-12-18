import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { studentCallApi } from '../../api/calls';
import { studentPadApi } from '../../api/codePads';
import { CallRoom } from '../../components/CallRoom';
import { StudentPadScreen } from './CodePad';
import Shell from './Shell';

/** The student's room: the video, and the coding pad beside it once the interviewer opens one. */
export default function StudentInterviewRoom() {
  const { inviteId = '' } = useParams();
  return (
    <Shell>
      <div className="room-bar sa-wrap">
        <Link to="/student/interviews" className="sa-link">
          ← Interviews
        </Link>
      </div>
      <CallRoom
        inviteId={inviteId}
        calls={studentCallApi}
        joinLabel="Join the call"
        them="Then you wait in the lobby until your interviewer lets you in."
        side={(state) =>
          state.discussionId ? (
            <div className="room-note">
              <b>Group discussion</b>
              <p>The panel gives the topic when everyone is in. Speak in turn, build on what others say, and help the group reach a conclusion. Listening counts as much as speaking.</p>
            </div>
          ) : (
            <Pad inviteId={inviteId} />
          )
        }
      />
    </Shell>
  );
}

function Pad({ inviteId }: { inviteId: string }) {
  const [pad, setPad] = useState<string | null>(null);
  // The interviewer may open a pad at any point in the call.
  useEffect(() => {
    if (pad) return;
    const look = () =>
      studentPadApi
        .open()
        .then((l) => setPad(l.find((p) => p.inviteId === inviteId)?.id ?? null))
        .catch(() => undefined);
    void look();
    const t = setInterval(look, 10_000);
    return () => clearInterval(t);
  }, [inviteId, pad]);
  if (!pad) return <p className="iv-muted room-note">If your interviewer opens a coding pad, it appears here, beside the call.</p>;
  return <StudentPadScreen id={pad} bare />;
}
