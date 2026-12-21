import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { companyAdminApi } from '../../api/admin';
import { reviewApi } from '../../api/studentApp';
import { simulationCheckApi } from '../../api/companyApp';
import { AppHeader } from '../student-app/Shell';
import './console-app.css';

/**
 * The platform console's header: the same one the student, company and
 * admin apps wear, with the console's own places to go.
 *
 * Companies and Reviews carry the number waiting on the platform team,
 * because a company nobody has verified cannot reach a single student, and
 * a simulation nobody has checked never goes live.
 */
/** The university's own set-up, kept in the person's menu: not visited every day. */
const ADMIN_MENU = [
  { to: '/admin/colleges', label: 'Colleges', needs: 'college:read' },
  { to: '/admin/batches', label: 'Batches', needs: 'batch:read' },
  { to: '/admin/mis', label: 'MIS reports', needs: 'report:read' },
  { to: '/admin/users', label: 'Users', needs: 'login:manage' },
  { to: '/admin/logins', label: 'Logins', needs: 'login:manage' },
  { to: '/admin/invites', label: 'Invitations', needs: 'login:manage' },
  { to: '/admin/roles', label: 'Role management', needs: 'role:manage' },
  { to: '/admin/send-email', label: 'Send email', needs: 'mail:send' },
  { to: '/admin/audit', label: 'Audit trail', needs: 'audit:read' },
  { to: '/admin/settings', label: 'Settings', needs: 'settings:write' },
] as const;

export default function ConsoleHeader() {
  const { user, can } = useAuth();
  const [companies, setCompanies] = useState(0);
  const [reviews, setReviews] = useState(0);
  // A content author's console is the Tests screen and nothing else.
  const author = user?.isContentAuthor === true;

  useEffect(() => {
    if (author) return;
    companyAdminApi
      .list('PENDING')
      .then((r) => setCompanies((r.counts.PENDING ?? 0) + (r.changes ?? 0)))
      .catch(() => undefined);
    Promise.all([reviewApi.queue().catch(() => null), simulationCheckApi.queue().catch(() => null)]).then(
      ([work, sims]) => setReviews((work?.reviews.length ?? 0) + (sims?.length ?? 0)),
    );
  }, [author]);

  if (author) {
    return (
      <div className="sa sa-head-only">
        <AppHeader
          home="/platform/tests"
          nav={[
            { to: '/platform/tests', label: 'Tests' },
            { to: '/platform/learn', label: 'Learn' },
          ]}
        />
      </div>
    );
  }

  return (
    <div className="sa sa-head-only">
      <AppHeader
        home="/admin"
        nav={[
          { to: '/admin', label: 'Dashboard', end: true },
          { to: '/platform/students', label: 'Students' },
          { to: '/platform/companies', label: 'Companies', badge: companies },
          { to: '/platform/reviews', label: 'Reviews', badge: reviews },
          { to: '/platform/home', label: 'Home page' },
          { to: '/platform/tests', label: 'Tests' },
          { to: '/platform/learn', label: 'Learn' },
          { to: '/platform/requests', label: 'Partner requests' },
          { to: '/platform/helpdesk', label: 'Helpdesk' },
          { to: '/platform/system', label: 'System' },
          { to: '/platform/grievances', label: 'Apli.ai grievances' },
          { to: '/platform/data', label: 'Onboard data' },
          { to: '/platform/demo-logins', label: 'Demo logins' },
          ...ADMIN_MENU.filter((m) => can(m.needs)),
        ]}
        more
      />
    </div>
  );
}
