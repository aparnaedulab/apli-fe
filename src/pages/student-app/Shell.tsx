import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import ApliLogo from '../../components/ApliLogo';
import NotificationBell from '../../components/NotificationBell';
import AppGuide from '../../components/guide/AppGuide';
import { inSection, markNotificationsRead, useNotifications } from '../../components/useNotifications';
import TwoFactorDialog from '../../components/TwoFactorDialog';
import { useAuth } from '../../auth/AuthContext';
import type { SimulationCard } from '../../api/studentApp';
import { LEVEL_LABEL } from '../../api/studentApp';
import './student-app.css';
import { useCollegeWord } from '../../lib/collegeWord';

/**
 * The frame every student screen sits in, drawn in the landing page's
 * language: the same header, the same blue, the same tiles and cards, so
 * signing in feels like walking further into the same place.
 */
export interface NavItem {
  to: string;
  label: string;
  end?: boolean;
  badge?: number;
  /** Other places this tab stands for: it is lit, and counts what is new, in any of them. */
  also?: string[];
}

/** Whether an address belongs to a tab. */
const inTab = (link: string | null, n: NavItem) => inSection(link, n.to, n.end) || Boolean(n.also?.some((a) => inSection(link, a)));
const tabProps = (pathname: string, n: NavItem) =>
  inTab(pathname, n) ? { className: 'active', 'aria-current': 'page' as const } : {};

const STUDENT_NAV: NavItem[] = [
  { to: '/student', label: 'Dashboard', end: true },
  { to: '/student/simulations', label: 'Simulations' },
  { to: '/student/learn', label: 'Learn' },
  { to: '/student/mock-tests', label: 'Mock tests' },
  { to: '/student/prepare', label: 'Prepare', also: ['/student/live'] },
  { to: '/student/certificates', label: 'Certificates' },
  // Tests a company sends are a step towards its interviews.
  { to: '/student/interviews', label: 'Interviews', also: ['/student/assessments'] },
  { to: '/student/jobs', label: 'Jobs' },
  { to: '/student/internships', label: 'Internships' },
];

/** The student app's frame. */
/** Kept in the person's menu: not visited every day. */
const STUDENT_MENU: NavItem[] = [{ to: '/student/grievances', label: 'Grievances' }];

export default function Shell({ children }: { children: ReactNode }) {
  return (
    <AppFrame nav={STUDENT_NAV} home="/student" profile="/student/profile" menu={STUDENT_MENU}>
      {children}
    </AppFrame>
  );
}

/**
 * The frame both apps sit in - students and companies - so they are one
 * product: the logo, a few places to go, and the person's own menu.
 */
export interface FrameProps {
  nav: NavItem[];
  home: string;
  /** Where "Your profile" goes in the menu, when there is one. */
  profile?: string;
  /** Places that are not visited every day - set-up, people, settings - kept in the person's menu. */
  menu?: NavItem[];
  /** Beside the person's menu: a bell, the institution being looked after. */
  extra?: ReactNode;
  /**
   * Many places to go: as many as fit sit across the top, the rest wait in
   * a "More" menu at the end - however wide the screen.
   */
  more?: boolean;
}

export function AppFrame({
  className = '',
  children,
  ...header
}: FrameProps & {
  /** On the frame's root, for an app that adds its own styles. */
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`sa ${className}`}>
      <AppHeader {...header} />
      <main className="sa-main">{children}</main>
    </div>
  );
}

/**
 * The header on its own: the logo, a few places to go, and the person's
 * menu. AppFrame wraps a page in it; the platform console, whose pages draw
 * their own body, places just this.
 */
export function AppHeader({ nav, home, profile, menu: menuLinks = [], extra, more = false }: FrameProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [security, setSecurity] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const { items } = useNotifications();
  const { pathname } = useLocation();

  // What is new in each section: its unread notifications.
  const unreadIn = (n: NavItem) => items.filter((x) => !x.readAt && inTab(x.link, n));

  // Opening a section counts as seeing what is new there: after a moment its
  // count clears (the bell's count too).
  useEffect(() => {
    const here = [...nav, ...menuLinks]
      .filter((n) => inTab(pathname, n))
      .sort((a, b) => b.to.length - a.to.length)[0];
    if (!here) return;
    // Only what is new on this page, when the tab stands for several.
    const at = here.also?.find((a) => inSection(pathname, a)) ?? here.to;
    const ids = unreadIn(here)
      .filter((x) => inSection(x.link, at, here.end))
      .map((x) => x.id);
    if (!ids.length) return;
    const t = window.setTimeout(() => void markNotificationsRead(ids), 1500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, items]);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  // How many places fit across the top; the rest go under "More".
  const navRef = useRef<HTMLElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(nav.length);
  const [moreOpen, setMoreOpen] = useState(false);
  const navKey = nav.map((n) => n.label).join('|');
  useLayoutEffect(() => {
    if (!more) return;
    const box = navRef.current;
    const ruler = measureRef.current;
    if (!box || !ruler) return;
    const measure = () => {
      const widths = [...ruler.children].map((c) => (c as HTMLElement).offsetWidth);
      const moreWidth = widths.pop() ?? 0;
      const gap = parseFloat(getComputedStyle(box).columnGap) || 0;
      const room = box.clientWidth - 4;
      let used = 0;
      let k = 0;
      for (; k < widths.length; k++) {
        const next = used + (k ? gap : 0) + widths[k]!;
        const tail = k < widths.length - 1 ? gap + moreWidth : 0;
        if (next + tail > room) break;
        used = next;
      }
      setFit(k);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [more, navKey]);
  const shown = more ? nav.slice(0, fit) : nav;
  const hidden = more ? nav.slice(fit) : [];
  const hiddenHere = hidden.some((n) => inTab(pathname, n));
  const hiddenNew = hidden.reduce((s, n) => s + (n.badge ?? 0) + unreadIn(n).length, 0);

  useEffect(() => setMoreOpen(false), [pathname]);
  useEffect(() => {
    if (!moreOpen) return;
    const away = (e: MouseEvent) => {
      if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMoreOpen(false);
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [moreOpen]);

  // The header gains a shadow once the page moves, as on the landing page.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const name = user?.fullName ?? '';
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '?';

  return (
    <header className={`sa-top ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="sa-wrap sa-top-in">
        <Link to={home} className="sa-logo" aria-label="Apli.ai, home">
          <ApliLogo />
        </Link>
        <nav className={`sa-nav ${more ? 'has-more' : ''}`} aria-label="Main" ref={navRef}>
          {more && (
            // An invisible copy of every tab, to know how wide each one is.
            <div className="sa-nav-ruler" ref={measureRef} aria-hidden="true">
              {nav.map((n) => (
                <a key={n.to}>
                  {n.label}
                  {n.badge ? <span className="sa-nav-badge">9</span> : null}
                </a>
              ))}
              <a>More ▾</a>
            </div>
          )}
          {shown.map((n) => {
            // Waiting work the page counts itself, plus anything new here.
            const count = (n.badge ?? 0) + unreadIn(n).length;
            return (
              <Link key={n.to} to={n.to} {...tabProps(pathname, n)}>
                {n.label}
                {count ? (
                  <span className="sa-nav-badge" aria-label={`${count} new`}>
                    {count > 9 ? '9+' : count}
                  </span>
                ) : null}
              </Link>
            );
          })}
          {hidden.length > 0 && (
            <div className="sa-more" ref={moreRef}>
              <button
                type="button"
                className={`sa-more-btn ${hiddenHere ? 'active' : ''}`}
                aria-haspopup="menu"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((v) => !v)}
              >
                More <span aria-hidden="true">▾</span>
                {hiddenNew ? <span className="sa-nav-badge">{hiddenNew > 9 ? '9+' : hiddenNew}</span> : null}
              </button>
              {moreOpen && (
                <div className="sa-menu sa-more-menu" role="menu">
                  {hidden.map((n) => {
                    const count = (n.badge ?? 0) + unreadIn(n).length;
                    return (
                      <Link key={n.to} to={n.to} role="menuitem" className={`sa-menu-item ${inTab(pathname, n) ? 'active' : ''}`}>
                        {n.label}
                        {count ? <span className="sa-nav-badge">{count > 9 ? '9+' : count}</span> : null}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </nav>
        {/* What the page adds, then the bell: every app tells its people what happened. */}
        <div className="sa-extra">
          {extra}
          <AppGuide />
          <span className="sa-bell">
            <NotificationBell />
          </span>
        </div>
        <div className="sa-me has-extra" ref={menu}>
          <button
            type="button"
            className="sa-me-btn"
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label="Your account"
            onClick={() => setOpen((v) => !v)}
          >
            <span className="sa-avatar">{initials}</span>
            <span className="sa-me-name">{name.split(/\s+/)[0]}</span>
            <span className="sa-caret" aria-hidden="true">
              ▾
            </span>
          </button>
          {open && (
            <div className="sa-menu" role="menu">
              <p className="sa-menu-who">
                <b>{name}</b>
                <span>{user?.email}</span>
              </p>
              {profile && (
                <Link to={profile} role="menuitem" className="sa-menu-item" onClick={() => setOpen(false)}>
                  Your profile
                </Link>
              )}
              {menuLinks.map((m) => (
                <NavLink
                  key={m.to}
                  to={m.to}
                  end={m.end}
                  role="menuitem"
                  className="sa-menu-item"
                  onClick={() => setOpen(false)}
                >
                  {m.label}
                </NavLink>
              ))}
              {menuLinks.length > 0 && <hr className="sa-menu-rule" />}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  setSecurity(true);
                }}
              >
                Two-factor sign-in
              </button>
              {!user?.isPlatform && (
                <Link to="/helpdesk" state={{ from: pathname }} role="menuitem" className="sa-menu-item" onClick={() => setOpen(false)}>
                  Get help
                </Link>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={async () => {
                  await logout();
                  navigate('/login', { replace: true });
                }}
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
      {security && <TwoFactorDialog onClose={() => setSecurity(false)} />}
    </header>
  );
}

const TONES = ['blue', 'green', 'orange', 'violet'] as const;

/** The landing page's four tones, one per company, always the same for it. */
export function toneOf(name: string): (typeof TONES)[number] {
  const h = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  return TONES[h % TONES.length]!;
}

/** A company's logo, or its initials on its tone - the landing page's tile. */
export function CompanyTile({ company, big }: { company: SimulationCard['company']; big?: boolean }) {
  return (
    <span className={`sa-tile is-${toneOf(company.name)} ${big ? 'is-big' : ''}`} aria-hidden="true">
      {company.logoUrl ? (
        <img src={company.logoUrl} alt="" />
      ) : (
        company.name
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0])
          .join('')
      )}
    </span>
  );
}

/** "Data · 4 hrs · 3 tasks" */
export function metaLine(i: SimulationCard): string {
  return `${i.field} · ${i.hours} hrs · ${i.tasks} task${i.tasks === 1 ? '' : 's'}`;
}

/** Lets a card's soft light follow the pointer. */
export function trackPointer(e: PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
}

/** One simulation as a card, the way the landing page's catalogue draws it. */
/** A student's own place on a simulation, in two or three words. */
export const MY_STATUS: Record<string, { label: string; tone: string }> = {
  ACTIVE: { label: 'In progress', tone: 'violet' },
  IN_REVIEW: { label: 'In review', tone: 'blue' },
  NEEDS_WORK: { label: 'Changes asked', tone: 'orange' },
  COMPLETED: { label: 'Verified', tone: 'green' },
  LEFT: { label: 'Paused', tone: 'grey' },
};

/** The cover: the company's picture, or its tone with its initials, drawn. */
export function Cover({ sim, tall }: { sim: SimulationCard; tall?: boolean }) {
  const tone = toneOf(sim.company.name);
  return (
    <span className={`sa-cover is-${tone} ${tall ? 'is-tall' : ''}`} aria-hidden="true">
      {sim.coverUrl ? (
        <img src={sim.coverUrl} alt="" loading="lazy" />
      ) : (
        <span className="sa-cover-art">
          <i />
          <i />
          <i />
          <b>{sim.field}</b>
        </span>
      )}
    </span>
  );
}

/**
 * One simulation as a card: its cover with the company on it, where the
 * student stands, what it is and how long it takes.
 */
export function SimulationTile({ i, onHide, index = 0 }: { i: SimulationCard; onHide?: () => void; index?: number }) {
  const { word } = useCollegeWord();
  const mine = i.myStatus ? MY_STATUS[i.myStatus] : null;
  return (
    <article className="sa-sim" onPointerMove={trackPointer} style={{ '--d': index } as CSSProperties}>
      <Link to={`/student/simulations/${i.slug}`} className="sa-sim-link">
        <span className="sa-sim-cover">
          <Cover sim={i} />
          <span className="sa-sim-badge">
            <CompanyTile company={i.company} />
          </span>
          {mine ? (
            <span className={`sa-sim-state is-${mine.tone}`}>{mine.label}</span>
          ) : i.isNew ? (
            <span className="sa-sim-state is-new">New</span>
          ) : null}
        </span>
        <span className="sa-sim-body">
          <span className="sa-sim-co">{i.company.name}</span>
          <b className="sa-sim-title">{i.title}</b>
          <span className="sa-sim-summary">{i.summary}</span>
          <span className="sa-sim-facts">
            <span>{i.field}</span>
            <span>{LEVEL_LABEL[i.level]}</span>
            <span>~{i.hours} hrs</span>
            <span>
              {i.tasks} task{i.tasks === 1 ? '' : 's'}
            </span>
          </span>
          {i.fromCollege > 0 && (
            <span className="sa-peers">
              <span aria-hidden="true">●</span> {i.fromCollege} from your {word} finished this
            </span>
          )}
          <span className="sa-sim-go">
            {mine ? 'Open' : 'Have a look'} <span aria-hidden="true">→</span>
          </span>
        </span>
      </Link>
      {onHide && (
        <button type="button" className="sa-sim-hide" onClick={onHide} aria-label={`Not for me: ${i.title}`} title="Not for me">
          ×
        </button>
      )}
    </article>
  );
}
