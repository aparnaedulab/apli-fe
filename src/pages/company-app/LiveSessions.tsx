import { useParams } from 'react-router-dom';
import { hostLiveApi } from '../../api/liveSessions';
import { LiveDesk } from '../../components/LiveDesk';
import { LiveRoom } from '../../components/LiveRoom';
import Frame from './Frame';

const calls = hostLiveApi('company').calls;

/** A company's talks and Q&A for students. */
export default function CompanyLiveSessions() {
  return (
    <Frame>
      <LiveDesk kind="company" roomPath={(id) => `/company/live-sessions/${id}`} />
    </Frame>
  );
}

export function CompanyLiveRoom() {
  const { id = '' } = useParams();
  return (
    <Frame>
      <LiveRoom id={id} calls={calls} back="/company/live-sessions" host />
    </Frame>
  );
}
