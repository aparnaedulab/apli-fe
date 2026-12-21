import { useParams } from 'react-router-dom';
import { hostLiveApi } from '../../api/liveSessions';
import { LiveDesk } from '../../components/LiveDesk';
import { LiveRoom } from '../../components/LiveRoom';
import AdminLayout from './AdminLayout';

const calls = hostLiveApi('admin').calls;

/** The university's live sessions for every student of its colleges and departments. */
export default function AdminLiveSessions() {
  return (
    <AdminLayout>
      <LiveDesk kind="admin" roomPath={(id) => `/admin/live-sessions/${id}`} />
    </AdminLayout>
  );
}

export function AdminLiveRoom() {
  const { id = '' } = useParams();
  return (
    <AdminLayout>
      <LiveRoom id={id} calls={calls} back="/admin/live-sessions" host />
    </AdminLayout>
  );
}
