import { useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { departmentsApi } from '../api/departments';
import { homeFor, useAuth, type Role } from './AuthContext';

interface RequireAuthProps {
  children: ReactNode;
  /** Omit to allow any signed-in user. */
  roles?: Role[];
  /** The platform console: operations accounts with no institution of their own. */
  platform?: boolean;
  /** Also open to content authors - only the Tests screen is. */
  authors?: boolean;
}

/**
 * Route guard. Mirrors the server: signed out is a redirect to sign in, and
 * the wrong role is a refusal rather than a redirect - silently bouncing
 * someone to their own dashboard hides the fact that they lack access.
 */
export default function RequireAuth({ children, roles, platform, authors }: RequireAuthProps) {
  const { user, loading, refresh } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);

  if (loading) {
    return (
      <div className="auth-pending" role="status" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <span className="sr-only">Checking your session</span>
      </div>
    );
  }

  if (!user) {
    // Remember where they were headed so login can send them back.
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  const platformOk = user.isPlatform || (authors && user.isContentAuthor);
  if ((roles && !roles.includes(user.role)) || (platform && !platformOk)) {
    return (
      <main className="status-page">
        <p className="eyebrow">Not allowed</p>
        <h1>This area is for a different role.</h1>
        <p className="status-lede">
          You are signed in as {user.fullName}. This part of the platform is not open to your
          account.
        </p>
        {user.actingUnit && roles?.includes('ADMIN') ? (
          <>
            <p className="status-lede">
              You are working in the placement cell of {user.actingUnit.name}. Go back to the university admin to open
              this page.
            </p>
            <p className="status-back">
              <button
                type="button"
                className="btn btn-primary"
                disabled={leaving}
                onClick={async () => {
                  setLeaving(true);
                  try {
                    await departmentsApi.leave();
                    await refresh();
                    navigate(location.pathname, { replace: true });
                  } finally {
                    setLeaving(false);
                  }
                }}
              >
                {leaving ? 'Going back…' : 'Back to university admin'}
              </button>{' '}
              <Link to={homeFor(user)}>Stay in the placement cell</Link>
            </p>
          </>
        ) : (
          <p className="status-back">
            <Link to={homeFor(user)}>← Go to your dashboard</Link>
          </p>
        )}
      </main>
    );
  }

  // Apli.ai put this company on hold: until it sends its sign-up again, the
  // fix page is the only place to be.
  if (user.role === 'COMPANY' && user.companyStatus === 'ON_HOLD' && location.pathname !== '/company/signup-review') {
    return <Navigate to="/company/signup-review" replace />;
  }

  return <>{children}</>;
}
