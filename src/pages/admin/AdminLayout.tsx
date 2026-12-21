import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { studentActivityApi } from '../../api/studentActivity';
import { useAuth } from '../../auth/AuthContext';
import { AppFrame, type NavItem as FrameItem } from '../student-app/Shell';
import './AdminLayout.css';
import './admin-app.css';

interface NavItem extends FrameItem {
  /**
   * The capability this screen needs. Without it the link is not drawn -
   * a menu item that leads to a refusal is worse than no menu item, because
   * it tells somebody they have a job they do not have.
   */
  needs?: string;
  /** Shown only where the institution has this feature switched on. */
  module?: string;
  /** Only for the platform team (true), or only for everybody else (false). */
  platform?: boolean;
}

/**
 * The admin portal, in the same frame as the student and company apps: one
 * header, the places visited every day across the top, and set-up and
 * people kept in the person's menu.
 *
 * Across the top is what students do in the student app, in the order they
 * do it.
 */
const MAIN: NavItem[] = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/students', label: 'Students', needs: 'student:read' },
  { to: '/admin/colleges', label: 'Colleges', needs: 'college:read' },
  { to: '/admin/departments', label: 'University departments', needs: 'college:read', platform: false },
  { to: '/platform/companies', label: 'Companies', platform: true },
  { to: '/admin/companies', label: 'Companies', needs: 'company:read', platform: false },
  { to: '/platform/reviews', label: 'Reviews', platform: true },
  { to: '/admin/simulations', label: 'Simulations', needs: 'student:read' },
  { to: '/admin/work', label: 'Student work', needs: 'student:read' },
  { to: '/admin/offers', label: 'Offers', needs: 'student:read' },
  { to: '/admin/interviews', label: 'Interviews', needs: 'student:read' },
  { to: '/admin/batches', label: 'Batches', needs: 'batch:read' },
  { to: '/admin/grievances', label: 'Grievances', needs: 'grievance:handle', module: 'compliance.grievances' },
  { to: '/admin/live-sessions', label: 'Live sessions', needs: 'student:read', platform: false },
  { to: '/platform/tests', label: 'Tests', platform: true },
  { to: '/admin/mock-tests', label: 'Mock tests', needs: 'mocktest:write' },
  { to: '/admin/learn', label: 'Learn', needs: 'mocktest:write' },
  { to: '/admin/mis', label: 'MIS reports', needs: 'report:read' },
  { to: '/admin/send-email', label: 'Send email', needs: 'mail:send' },
  { to: '/admin/logins', label: 'Logins', needs: 'login:manage' },
  { to: '/admin/roles', label: 'Role management', needs: 'role:manage' },
  { to: '/admin/audit', label: 'Audit trail', needs: 'audit:read' },
];

/** The platform console's own pages, for the super admin. */
const CONSOLE: NavItem[] = [
  { to: '/platform/companies', label: 'Companies (verify)' },
  { to: '/platform/reviews', label: 'Reviews' },
  { to: '/platform/students', label: 'All students' },
  { to: '/platform/tests', label: 'Tests' },
  { to: '/platform/learn', label: 'Learn library' },
  { to: '/platform/requests', label: 'Partner requests' },
  { to: '/platform/grievances', label: 'Apli.ai grievances' },
  { to: '/platform/data', label: 'Onboard data' },
  { to: '/platform/demo-logins', label: 'Demo logins' },
];

const MENU: NavItem[] = [
  { to: '/admin/mis', label: 'MIS console', needs: 'report:read' },
  { to: '/admin/colleges', label: 'Colleges', needs: 'college:read' },
  { to: '/admin/batches', label: 'Batches', needs: 'batch:read' },
  { to: '/admin/companies', label: 'Companies', needs: 'company:read' },
  { to: '/admin/grievances', label: 'Grievances', needs: 'grievance:handle', module: 'compliance.grievances' },
  { to: '/admin/setup', label: 'Set up', needs: 'college:write' },
  { to: '/admin/map-data', label: 'Map data', needs: 'college:read' },
  { to: '/admin/users', label: 'Users', needs: 'login:manage' },
  { to: '/admin/invites', label: 'Invitations', needs: 'login:manage' },
  { to: '/admin/logins', label: 'Logins', needs: 'login:manage' },
  { to: '/admin/roles', label: 'Role management', needs: 'role:manage' },
  { to: '/admin/send-email', label: 'Send email', needs: 'mail:send' },
  { to: '/admin/audit', label: 'Audit trail', needs: 'audit:read' },
  { to: '/admin/settings', label: 'Settings', needs: 'settings:write' },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, tenant, can, hasModule } = useAuth();

  const platform = Boolean(user?.isPlatform);
  const allowed = useCallback(
    (item: NavItem) =>
      (!item.needs || can(item.needs)) &&
      (!item.module || hasModule(item.module)) &&
      (item.platform === undefined || item.platform === platform),
    [can, hasModule, platform],
  );
  // What is waiting, counted on the menu: work handed in and not yet reviewed.
  const [inReview, setInReview] = useState(0);
  useEffect(() => {
    if (!tenant || !can('report:read')) return;
    studentActivityApi
      .adminStats()
      .then((s) => setInReview(s.simulations.inReview))
      .catch(() => undefined);
  }, [tenant, can]);

  // Every place to go is a tab: what fits sits across the top, the rest -
  // set-up, people, the console's own pages - waits under More. The person's
  // own menu keeps only signing out. Nothing twice.
  const nav = useMemo(() => {
    const seen = new Set<string>();
    // The super admin verifies companies on the console's Companies tab; the
    // university's own list would be a second "Companies".
    const menu = MENU.filter((m) => allowed(m) && !(platform && m.to === '/admin/companies'));
    return [...MAIN.filter(allowed), ...(platform ? CONSOLE : []), ...menu]
      .filter((n) => !seen.has(n.to) && seen.add(n.to))
      .map((n) => (n.to === '/admin/work' ? { ...n, badge: inReview } : n));
  }, [allowed, inReview, platform]);

  return (
    <AppFrame nav={nav} home="/admin" className="adm" more>
      <div className="sa-wrap adm-page">
        {/* The super admin is put inside the university on signing in; that takes a moment. */}
        {user?.isPlatform && !tenant ? <p className="muted">Loading…</p> : children}
      </div>
    </AppFrame>
  );
}
