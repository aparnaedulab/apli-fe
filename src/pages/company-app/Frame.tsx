import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { companyAppApi } from '../../api/companyApp';
import { useAuth } from '../../auth/AuthContext';
import { AREAS, areaOf, isNewPage, useAccess } from './access';
import { inSection } from '../../components/useNotifications';
import { AppFrame, type NavItem } from '../student-app/Shell';
import './company-app.css';

/** The places to go. Three of them hold several pages, shown as a second row once you are there. */
const JOBS = [
  { to: '/company/jobs', label: 'Jobs' },
  { to: '/company/tests', label: 'Tests' },
];
const CANDIDATES = [
  { to: '/company/reviews', label: "Students' work" },
  { to: '/company/shared', label: 'Shared with you' },
  { to: '/company/offers', label: 'Offers' },
];
const COMPANY = [
  { to: '/company/profile', label: 'Company page' },
  { to: '/company/live-sessions', label: 'Live sessions' },
  { to: '/company/team', label: 'Team' },
  { to: '/company/grievances', label: 'Grievances' },
];

/**
 * The company app's frame: the same header as the student app, with the
 * company's own places to go. Candidates carries a count of the work waiting
 * for the company, because that is the one thing that should not wait.
 */
/** `toReview` is for the page that decides on work: it knows the count before the next page load does. */
export default function Frame({ children, toReview }: { children: ReactNode; toReview?: number }) {
  const [counted, setWaiting] = useState(0);
  const waiting = toReview ?? counted;
  const { pathname } = useLocation();
  const { refresh } = useAuth();
  const { access, sees, edits } = useAccess();
  const held = JSON.stringify(access);

  // Read again on every page, so the count is right after a decision.
  useEffect(() => {
    companyAppApi
      .overview()
      .then((o) => {
        setWaiting(o.students.toReview);
        // The Owner changed what this person may use while they were signed in.
        if (o.access && AREAS.some((a) => o.access[a.key] !== access[a.key])) void refresh();
      })
      .catch(() => undefined);
    // `held` stands for `access`, which is a new object on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, held, refresh]);

  const open = (n: { to: string }) => {
    const a = areaOf(n.to);
    return a === null || sees(a);
  };
  /** One tab for several pages: it opens the first this person may see. */
  const group = (label: string, pages: typeof CANDIDATES, more: Partial<NavItem> = {}): NavItem[] => {
    const seen = pages.filter(open);
    return seen.length ? [{ to: seen[0]!.to, label, ...more, also: [...seen.slice(1).map((p) => p.to), ...(more.also ?? [])] }] : [];
  };
  const tabs = [JOBS, CANDIDATES, COMPANY].map((g) => g.filter(open)).find((g) => g.length > 1 && g.some((p) => inSection(pathname, p.to)));

  const area = areaOf(pathname);
  const label = AREAS.find((a) => a.key === area)?.label;
  const closed = area !== null && (!sees(area) || (isNewPage(pathname) && !edits(area)));
  const lookOnly = area !== null && !closed && !edits(area);

  return (
    <AppFrame
      home="/company"
      className="ca-app"
      nav={[
        { to: '/company', label: 'Overview', end: true },
        ...group('Jobs', JOBS),
        ...[{ to: '/company/simulations', label: 'Simulations' }].filter(open),
        ...group('Candidates', CANDIDATES, { badge: sees('work') ? waiting : 0, also: ['/company/students'] }),
        ...[
          { to: '/company/interviews', label: 'Interviews' },
          { to: '/company/reports', label: 'Reports' },
        ].filter(open),
        ...group('Company', COMPANY),
      ]}
      // Few enough to sit in the header; a narrow screen puts the last ones under More.
      more
    >
      {tabs && (
        <nav className="ca-tabs" aria-label="In this section">
          <div className="sa-wrap">
            {tabs.map((p) => (
              <NavLink key={p.to} to={p.to}>
                {p.label}
                {p.to === '/company/reviews' && waiting > 0 && <span className="sa-nav-badge">{waiting > 9 ? '9+' : waiting}</span>}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
      {lookOnly && (
        <div className="ca-viewonly" role="status">
          <div className="sa-wrap">
            <b>View only.</b> You can look at {label}, but not change anything. Your company&apos;s Owner can give you full access.
          </div>
        </div>
      )}
      {closed ? (
        <div className="sa-wrap sa-body">
          <div className="sa-empty ca-start">
            <b>{area && sees(area) ? `You can only look at ${label}` : `You do not have access to ${label}`}</b>
            <span>Your company&apos;s Owner decides what each person can use. Ask them to change it on the Team page.</span>
            <Link to="/company" className="sa-btn">
              Back to the overview
            </Link>
          </div>
        </div>
      ) : (
        children
      )}
    </AppFrame>
  );
}
