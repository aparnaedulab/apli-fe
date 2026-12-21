import { useParams } from 'react-router-dom';
import { hostLiveApi } from '../../api/liveSessions';
import { LiveDesk } from '../../components/LiveDesk';
import { LiveRoom } from '../../components/LiveRoom';
import CampusLayout from './CampusLayout';

const calls = hostLiveApi('campus').calls;

/** The placement cell's live sessions for its own students. */
export default function CampusLiveSessions() {
  return (
    <CampusLayout>
      <LiveDesk kind="campus" roomPath={(id) => `/campus/live-sessions/${id}`} />
    </CampusLayout>
  );
}

export function CampusLiveRoom() {
  const { id = '' } = useParams();
  return (
    <CampusLayout>
      <LiveRoom id={id} calls={calls} back="/campus/live-sessions" host />
    </CampusLayout>
  );
}
