import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { platformApi } from '../../api/platform';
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
    // The university's set-up steps, always one click away for the super admin.
    const setup: NavItem[] = platform
      ? [{ to: tenant ? `/platform/tenants/${tenant.id}` : '/platform/new', label: 'University set-up' }]
      : [];
    return [...MAIN.filter(allowed), ...setup, ...(platform ? CONSOLE : []), ...menu]
      .filter((n) => !seen.has(n.to) && seen.add(n.to))
      .map((n) => (n.to === '/admin/work' ? { ...n, badge: inReview } : n));
  }, [allowed, inReview, platform, tenant]);

  return (
    <AppFrame nav={nav} home="/admin" className="adm" more>
      <div className="sa-wrap adm-page">
        {/* The super admin is put inside the university on signing in; that takes a moment - unless there is none yet. */}
        {user?.isPlatform && !tenant ? <NoUniversityYet /> : children}
      </div>
    </AppFrame>
  );
}

/**
 * A super admin outside any university. Usually for a moment, while signing in
 * puts them inside it; on a fresh install there is no university to go into,
 * and every screen here is about one, so say where to start instead.
 */
function NoUniversityYet() {
  const { actAs } = useAuth();
  const [none, setNone] = useState(false);
  const [stuck, setStuck] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    platformApi
      .tenants()
      .then((r) => {
        if (!live) return;
        if (r.tenants.length === 0) return setNone(true);
        // Added since signing in, or still a draft: step into it now rather than waiting for the next sign-in.
        const home = r.tenants.find((t) => t.status === 'ACTIVE') ?? r.tenants[0]!;
        actAs(home.id).catch(() => live && setStuck(home.id));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [actAs]);
  if (stuck) {
    return (
      <section className="adm-none">
        <h1>Could not open the university</h1>
        <p>Its set-up is still open; carry on from there, or refresh this page to try again.</p>
        <Link to={`/platform/tenants/${stuck}`} className="btn btn-primary">
          Go to university set-up
        </Link>
      </section>
    );
  }
  if (!none) return <p className="muted">Loading…</p>;
  return (
    <section className="adm-none">
      <h1>No university set up yet</h1>
      <p>
        Everything here belongs to a university: its colleges, students and placements. Add the university first, then its
        colleges and their students. Companies can sign up meanwhile; verify them under Companies (verify).
      </p>
      <Link to="/platform/new" className="btn btn-primary">
        Add a university
      </Link>
    </section>
  );
}
