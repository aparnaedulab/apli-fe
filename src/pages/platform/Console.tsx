import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { platformApi, type TenantCard, type TenantStatus } from '../../api/platform';
import { useAuth } from '../../auth/AuthContext';
import { lightTokens, monogram } from '../../lib/brand';
import ConsoleHeader from './ConsoleHeader';
import { STEPS } from './Onboarding';
import './Platform.css';

/** The wizard's own step list, so this count can never drift from it again. */
const STEP_TOTAL = STEPS.length;

const KIND_LABEL = { UNIVERSITY: 'University', COLLEGE: 'College', GROUP: 'Group' } as const;

/**
 * The console's home: the one university this deployment serves (SPPU).
 *
 * There is no list of institutions to choose from - the platform team is
 * always standing in this one, and every screen shows its data.
 */
export default function Console() {
  const { tenant: acting, actAs } = useAuth();
  const navigate = useNavigate();
  const [tenants, setTenants] = useState<TenantCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    platformApi
      .tenants()
      .then((r) => setTenants(r.tenants))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the university.'));
  }, []);

  const t = useMemo(
    () => tenants?.find((x) => x.id === acting?.id) ?? tenants?.find((x) => x.status === 'ACTIVE') ?? tenants?.[0] ?? null,
    [tenants, acting?.id],
  );

  /** Every /admin screen reads the university being acted on, so make sure it is this one first. */
  async function go(to: string) {
    if (t && acting?.id !== t.id) await actAs(t.id);
    navigate(to);
  }

  const tokens = t ? lightTokens(t.brandColor) : null;
  const done = t?.completedSteps.length ?? 0;

  return (
    <div className="console">
      <ConsoleHeader />

      <main className="console-main">
        {error && <p className="status-error">{error}</p>}
        {!tenants && !error && <p className="muted">Loading…</p>}

        {tenants && !t && (
          <div className="empty">
            <h2>The university is not set up yet.</h2>
            <Link to="/platform/new" className="btn btn-primary">
              Set it up
            </Link>
          </div>
        )}

        {t && (
          <section
            className={`tcard tcard-home is-${t.status.toLowerCase()}`}
            style={{ ['--t-brand' as string]: tokens?.brand ?? t.brandColor, ['--t-soft' as string]: tokens?.soft }}
          >
            <div className="tcard-top">
              <span className="tcard-logo">{t.logoUrl ? <img src={t.logoUrl} alt="" /> : monogram(t.name, t.shortName)}</span>
              <span className="tcard-title">
                <strong>{t.name}</strong>
                <small>
                  {KIND_LABEL[t.kind]}
                  {t.city ? ` · ${t.city}` : ''}
                </small>
              </span>
              <StatusPill status={t.status} />
            </div>

            {t.status === 'DRAFT' ? (
              <div className="tcard-progress">
                <Ring value={done / STEP_TOTAL} />
                <span>
                  <strong>
                    {done} of {STEP_TOTAL} set-up steps done
                  </strong>
                </span>
              </div>
            ) : (
              <dl className="tcard-stats">
                <div>
                  <dt>Colleges</dt>
                  <dd>{t.colleges}</dd>
                </div>
                <div>
                  <dt>Students</dt>
                  <dd>{t.students.toLocaleString('en-IN')}</dd>
                </div>
                <div>
                  <dt>Plan</dt>
                  <dd className="tcard-plan">{t.plan.toLowerCase()}</dd>
                </div>
              </dl>
            )}

            <div className="tcard-actions">
              {t.status === 'DRAFT' ? (
                <Link to={`/platform/tenants/${t.id}`} className="btn btn-primary">
                  Continue setup
                </Link>
              ) : (
                <>
                  <button type="button" className="btn btn-primary" onClick={() => go('/admin')}>
                    University dashboard
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => go('/admin/colleges')}>
                    Colleges
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => go('/admin/students')}>
                    Students
                  </button>
                </>
              )}
              <Link to={`/platform/tenants/${t.id}/review`} className="btn btn-ghost">
                {t.status === 'DRAFT' ? 'Checklist' : 'University settings'}
              </Link>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function StatusPill({ status }: { status: TenantStatus }) {
  if (status === 'ACTIVE') return <span className="pill pill-pass">Live</span>;
  if (status === 'SUSPENDED') return <span className="pill pill-stop">Suspended</span>;
  return <span className="pill pill-hold">Onboarding</span>;
}

/** A small progress ring, because "3 of 6" reads faster as a shape. */
function Ring({ value }: { value: number }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <svg className="ring" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r={r} className="ring-bg" />
      <circle cx="20" cy="20" r={r} className="ring-fg" strokeDasharray={c} strokeDashoffset={c * (1 - value)} />
    </svg>
  );
}
