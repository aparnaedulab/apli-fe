import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import TwoFactorDialog from '../../components/TwoFactorDialog';
import { useAuth } from '../../auth/AuthContext';
import NotificationBell from '../../components/NotificationBell';
import AppGuide from '../../components/guide/AppGuide';
import '../admin/AdminLayout.css';
import '../shared/Company.css';
import ApliLogo from '../../components/ApliLogo';
import { NAV_ICONS } from '../admin/navIcons';
import { departmentsApi } from '../../api/departments';
import '../admin/departments.css';

type Section = {
  to: string;
  label: string;
  end: boolean;
  icon: string;
  needs?: string;
  module?: string;
  /** Hidden from anyone who holds this: they have a fuller page for the same thing. */
  unless?: string;
};

/**
 * The placement cell's portal.
 *
 * It had twenty-three links in three groups - more than anybody reads at a
 * glance. The everyday ones are a short flat list now, in the order a
 * placement officer works; everything else is folded under "More tools",
 * which opens itself on any of its pages. Same shell and palette as the
 * recruiter portal (`.co`), so the two read as one product.
 */
const MAIN: Section[] = [
  { to: '/campus', label: 'Overview', end: true, icon: 'overview', needs: 'student:read' },
  { to: '/campus/mentees', label: 'My mentees', end: false, icon: 'students', needs: 'internship:mentor', module: 'compliance.internships', unless: 'student:verify' },
  { to: '/campus/requests', label: 'Job requests', end: false, icon: 'jobs', needs: 'posting:read' },
  { to: '/campus/drives', label: 'Placement seasons', end: false, icon: 'drives', needs: 'drive:read' },
  { to: '/campus/campus-drives', label: 'Campus drives', end: false, icon: 'companies', needs: 'drive:read' },
  { to: '/campus/programs', label: 'Students', end: false, icon: 'students', needs: 'batch:read' },
  { to: '/campus/batches', label: 'Batches', end: false, icon: 'batches', needs: 'batch:read' },
  { to: '/campus/offers', label: 'Offers', end: false, icon: 'applications', needs: 'application:read', module: 'trust.offerProtection' },
  { to: '/campus/reports', label: 'Reports', end: false, icon: 'audit', needs: 'report:read', module: 'compliance.reports' },
  { to: '/campus/grievances', label: 'Grievances', end: false, icon: 'audit', needs: 'grievance:handle', module: 'compliance.grievances' },
  { to: '/campus/team', label: 'Team', end: false, icon: 'users', needs: 'team:manage' },
  { to: '/campus/portal', label: 'Your portal', end: false, icon: 'users', needs: 'team:manage' },
];

const MORE: Section[] = [
  { to: '/campus/drive-day', label: 'Drive day', end: false, icon: 'drives', needs: 'drive:write', module: 'ops.driveDay' },
  { to: '/campus/flags', label: 'Flagged roles', end: false, icon: 'audit', needs: 'posting:read', module: 'trust.scamShield' },
  { to: '/campus/pools', label: 'Pooled drives', end: false, icon: 'batches', needs: 'drive:read', module: 'ops.pooledDrives' },
  { to: '/campus/events', label: 'Events', end: false, icon: 'invites', needs: 'drive:read', module: 'showcase.campusWeeks' },
  { to: '/campus/tests', label: 'Tests', end: false, icon: 'audit', needs: 'batch:read' },
  { to: '/campus/live-sessions', label: 'Live sessions', end: false, icon: 'invites', needs: 'drive:read' },
  { to: '/campus/employers', label: 'Employers', end: false, icon: 'companies', needs: 'drive:read', module: 'ops.employerCrm' },
  { to: '/campus/at-risk', label: 'Students to check on', end: false, icon: 'students', needs: 'student:read', module: 'ops.atRisk' },
  { to: '/campus/counselling', label: 'Counselling', end: false, icon: 'users', needs: 'student:read' },
  { to: '/campus/readiness', label: 'Readiness', end: false, icon: 'overview', needs: 'student:read', module: 'dev.readiness' },
  { to: '/campus/ready', label: 'Who is ready', end: false, icon: 'students', needs: 'student:read', module: 'dev.readiness' },
  { to: '/campus/internships', label: 'Internships', end: false, icon: 'jobs', needs: 'student:read', module: 'compliance.internships' },
  { to: '/campus/stories', label: 'Campus stories', end: false, icon: 'invites', needs: 'student:read', module: 'showcase.stories' },
  { to: '/campus/alumni', label: 'Alumni board', end: false, icon: 'users', needs: 'student:read', module: 'community.alumni' },
  { to: '/campus/consent', label: 'Student consent', end: false, icon: 'settings', needs: 'student:read', module: 'compliance.consent' },
  { to: '/campus/skills', label: 'Skill demand', end: false, icon: 'overview', needs: 'report:read', module: 'ops.skillHeatmap' },
  { to: '/campus/messages', label: 'WhatsApp messages', end: false, icon: 'invites', needs: 'report:read', module: 'channel.whatsapp' },
];

export default function CampusLayout({ children }: { children: ReactNode }) {
  const { user, logout, can, hasModule, refresh } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const [security, setSecurity] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const allowed = (s: Section) =>
    (!s.needs || can(s.needs)) && (!s.module || hasModule(s.module)) && !(s.unless && can(s.unless));
  const main = MAIN.filter(allowed);
  const more = MORE.filter(allowed);

  // "More tools" opens itself when one of its pages is the one being viewed.
  const [moreOpen, setMoreOpen] = useState(() => more.some((s) => pathname.startsWith(s.to)));

  // Back from a university department's placement cell to the university admin.
  async function onLeave() {
    setLeaving(true);
    try {
      await departmentsApi.leave();
      await refresh();
      navigate('/admin/departments', { replace: true });
    } finally {
      setLeaving(false);
    }
  }

  async function onSignOut() {
    await logout();
    navigate('/login', { replace: true });
  }

  const link = (s: Section) => {
    const Icon = NAV_ICONS[s.icon];
    return (
      <NavLink key={s.to} to={s.to} end={s.end} className={({ isActive }) => `admin-link ${isActive ? 'is-current' : ''}`}>
        {Icon && <Icon className="admin-link-icon" />}
        <span className="admin-link-text">{s.label}</span>
      </NavLink>
    );
  };

  return (
    <div className="admin co">
      <aside className="admin-nav">
        <Link to="/" className="admin-brand" aria-label="Apli.ai, home">
          <ApliLogo className="brand-logo" />
        </Link>
        <p className="co-portal">Placement cell</p>

        <nav aria-label="Campus sections" className="co-groups">
          {main.map(link)}

          {more.length > 0 && (
            <>
              <button
                type="button"
                className={`admin-link co-more ${moreOpen ? 'is-open' : ''}`}
                onClick={() => setMoreOpen((v) => !v)}
                aria-expanded={moreOpen}
              >
                <span className="co-more-dots" aria-hidden="true">
                  ⋯
                </span>
                <span className="admin-link-text">More tools</span>
                <span className="co-more-caret" aria-hidden="true" />
              </button>
              {moreOpen && <div className="co-more-list">{more.map(link)}</div>}
            </>
          )}
        </nav>

        <div className="admin-user">
          <p className="admin-user-name">{user?.fullName}</p>
          <p className="admin-user-email">{user?.email}</p>
          <Link to="/helpdesk" state={{ from: pathname }} className="admin-signout">
            Get help
          </Link>
          <button type="button" className="admin-signout" onClick={() => setSecurity(true)}>
            Two-factor sign-in
          </button>
          <button type="button" className="admin-signout" onClick={onSignOut}>
            Sign out
          </button>
        </div>
        {security && <TwoFactorDialog onClose={() => setSecurity(false)} />}
      </aside>

      <main className="admin-main">
        <div className="admin-topbar">
          <AppGuide area="campus" noTour={can('internship:mentor') && !can('student:read')} />
          <NotificationBell />
        </div>
        {user?.actingUnit && (
          <div className="dp-acting" role="status">
            <span>
              You are working in the placement cell of <b>{user.actingUnit.name}</b> from the university admin login
              {user.actingUnit.access === 'read' ? ', read only' : ''}.
            </span>
            <button type="button" className="btn btn-secondary" disabled={leaving} onClick={() => void onLeave()}>
              {leaving ? 'Going back…' : 'Back to university admin'}
            </button>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
