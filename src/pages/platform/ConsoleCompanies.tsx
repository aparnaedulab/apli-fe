import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import {
  companyAdminApi,
  industryAdminApi,
  type IndustryRow,
  type CompanyDetail,
  type CompanyStatus,
  type CompanySummary,
  type ReviewEntry,
} from '../../api/admin';
import { useAuth } from '../../auth/AuthContext';
import ConsoleHeader from './ConsoleHeader';
import './Platform.css';

const TABS: { key: CompanyStatus | 'ALL'; label: string }[] = [
  { key: 'PENDING', label: 'Waiting for review' },
  { key: 'ON_HOLD', label: 'On hold' },
  { key: 'VERIFIED', label: 'Verified' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'SUSPENDED', label: 'Suspended' },
  { key: 'ALL', label: 'All' },
];

const SIZE: Record<string, string> = {
  STARTUP: '1–50',
  SMALL: '51–200',
  MID: '201–1,000',
  LARGE: '1,001–5,000',
  ENTERPRISE: '5,000+',
};

const date = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

/**
 * Companies, for the platform team.
 *
 * A company is verified once and then hires at every institution, so this is
 * a platform decision, made here rather than from inside any one institution.
 * The queue opens on the companies waiting for review, oldest question first,
 * and each one shows the facts to check it against before a decision.
 */
export default function ConsoleCompanies() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('status') as CompanyStatus | 'ALL' | null) ?? 'PENDING';
  const selectedId = params.get('id');

  const [list, setList] = useState<CompanySummary[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<CompanyStatus, number>>>({});
  const [changes, setChanges] = useState(0);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    companyAdminApi
      .list(tab === 'ALL' ? undefined : tab)
      .then((r) => {
        setList(r.companies);
        setCounts(r.counts);
        setChanges(r.changes ?? 0);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load companies.'));
  }, [tab]);

  useEffect(() => {
    setList(null);
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (list ?? []).filter(
      (c) => !q || c.name.toLowerCase().includes(q) || (c.city ?? '').toLowerCase().includes(q) || (c.industry ?? '').toLowerCase().includes(q),
    );
  }, [list, query]);

  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);

  function select(id: string | null) {
    const next = new URLSearchParams(params);
    if (id) next.set('id', id);
    else next.delete('id');
    setParams(next, { replace: true });
  }

  function setTab(key: CompanyStatus | 'ALL') {
    const next = new URLSearchParams();
    next.set('status', key);
    setParams(next, { replace: true });
  }

  return (
    <div className="console">
      <ConsoleHeader />

      <main className="console-main co-page">
        <div className="co-left">
        <section className="console-hero">
          <div>
            <p className="eyebrow">Companies</p>
            <h1>Who may hire here.</h1>
            <p className="console-lede">
              {counts.PENDING || changes
                ? `${[counts.PENDING ? `${counts.PENDING} waiting for review` : '', changes ? `${changes} asking to change their details` : ''].filter(Boolean).join(' · ')} · ${counts.VERIFIED ?? 0} verified · ${total} in all`
                : `Nothing waiting · ${counts.VERIFIED ?? 0} verified · ${total} in all`}
            </p>
          </div>
        </section>

        <div className="console-bar">
          <div className="seg" role="radiogroup" aria-label="Filter by status">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="radio"
                aria-checked={tab === t.key}
                className={`seg-opt ${tab === t.key ? 'is-on' : ''}`}
                onClick={() => setTab(t.key)}
              >
                {t.label}
                <span className="seg-count">
                  {t.key === 'ALL' ? total : (counts[t.key] ?? 0) + (t.key === 'PENDING' ? changes : 0)}
                </span>
              </button>
            ))}
          </div>
          <div className="search">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="m20 20-4.2-4.2" />
            </svg>
            <input
              className="input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, city or industry"
              aria-label="Search companies"
            />
          </div>
        </div>

        {error && <p className="status-error">{error}</p>}

        <div className="co-split">
          <ul className="co-list">
            {list === null && <li className="co-empty">Loading…</li>}
            {list && shown.length === 0 && (
              <li className="co-empty">
                {tab === 'PENDING'
                  ? 'Nobody is waiting. New sign-ups appear here.'
                  : tab === 'ON_HOLD'
                    ? 'Nobody is on hold. Companies you ask to fix something wait here until they send it again.'
                    : 'No companies here.'}
              </li>
            )}
            {shown.map((c) => (
              <li key={c.id}>
                <button type="button" className={`co-row ${selectedId === c.id ? 'is-on' : ''}`} onClick={() => select(c.id)}>
                  <span className="co-mono" aria-hidden="true">
                    {c.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="co-main">
                    <strong>{c.name}</strong>
                    <small>{[c.industry, c.city].filter(Boolean).join(' · ') || 'No details yet'}</small>
                  </span>
                  <span className="co-meta">
                    <StatusPill status={c.status} />
                    {c.resent && c.status === 'PENDING' && <small className="co-change-flag">Sent again</small>}
                    {c.changeRequested && <small className="co-change-flag">Change asked</small>}
                    <small>{c.appliedAt ? `Applied ${date(c.appliedAt)}` : `Added ${date(c.createdAt)}`}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>

        </div>
        </div>

        <div className="co-right">
          {selectedId ? (
            <CompanyPanel
              key={selectedId}
              id={selectedId}
              onClose={() => select(null)}
              onDecided={() => {
                load();
              }}
            />
          ) : (
            <GuidePanel counts={counts} onTab={setTab} />
          )}
        </div>
      </main>
    </div>
  );
}

function StatusPill({ status }: { status: CompanyStatus }) {
  const map: Record<CompanyStatus, [string, string]> = {
    PENDING: ['pill-hold', 'Waiting'],
    VERIFIED: ['pill-pass', 'Verified'],
    REJECTED: ['pill-stop', 'Rejected'],
    ON_HOLD: ['pill-hold', 'On hold'],
    SUSPENDED: ['pill-stop', 'Suspended'],
  };
  const [cls, label] = map[status];
  return <span className={`pill ${cls}`}>{label}</span>;
}

/* -------------------------------------------------------------------------- */
/* One company, and the decision                                               */
/* -------------------------------------------------------------------------- */

/**
 * The right side with nothing selected: how this tab works, and the rules
 * that decide what a company is asked when it signs up.
 */
function GuidePanel({ counts, onTab }: { counts: Partial<Record<CompanyStatus, number>>; onTab: (t: CompanyStatus) => void }) {
  const { can } = useAuth();
  return (
    <aside className="co-panel co-guide" aria-label="How to use this tab">
      <section className="co-guide-card">
        <h3>Registration rules</h3>
        <p className="muted">Which numbers each kind of business must give, which fields the sign-up form shows, and any questions you add to it.</p>
        <Link to="/platform/companies/registration" className="btn btn-secondary btn-sm">
          Open registration rules
        </Link>
      </section>

      <h2>How to use this tab</h2>
      <ol className="co-guide-steps">
        <li>
          <strong>Pick a company on the left.</strong>
          <span>Start with <button type="button" className="link-btn" onClick={() => onTab('PENDING')}>Waiting for review</button>{counts.PENDING ? ` (${counts.PENDING})` : ''}. Its details open here.</span>
        </li>
        <li>
          <strong>Read the checks.</strong>
          <span>They catch typos, made-up numbers and copies of another company. Use the links to look the numbers up on the government sites.</span>
        </li>
        <li>
          <strong>Decide, at the bottom.</strong>
          <span>
            <b>Verify</b> lets them post roles. <b>Put on hold</b> asks them to fix something: they can sign in only to correct their sign-up and send it again.{' '}
            <b>Reject</b> is final. Hold and reject need a message.
          </span>
        </li>
        <li>
          <strong>The company is told.</strong>
          <span>Everyone at the company gets your message by email and in the app. The history keeps every decision and reply.</span>
        </li>
        <li>
          <strong>Sent again?</strong>
          <span>A company that fixed its details comes back to Waiting for review, marked <em>Sent again</em>, with what it changed.</span>
        </li>
      </ol>


      {!can('company:verify') && <p className="co-note">Your role can see companies but not decide on them.</p>}
    </aside>
  );
}

type Action = { status: CompanyStatus; label: string; needs: boolean; hint: string; danger?: boolean };

/** What each decision is called from where the company stands, and whether it needs a message. */
function actionFor(to: CompanyStatus, from: CompanyStatus): Action {
  switch (to) {
    case 'VERIFIED':
      return {
        status: to,
        label: from === 'SUSPENDED' ? 'Reinstate' : from === 'REJECTED' ? 'Verify after all' : 'Verify',
        needs: false,
        hint: 'Optional: a welcome note, or anything they should know.',
      };
    case 'ON_HOLD':
      return { status: to, label: 'Put on hold', needs: true, hint: 'Say exactly what to fix or send, e.g. “Your registered name does not match your CIN.”' };
    case 'REJECTED':
      return { status: to, label: 'Reject', needs: true, hint: 'Say why. This is final, so be clear.', danger: true };
    case 'SUSPENDED':
      return { status: to, label: 'Suspend', needs: false, hint: 'Optional: why, and what would bring them back.', danger: true };
    default:
      return { status: to, label: to, needs: false, hint: '' };
  }
}

const FALLBACK_NEXT: Record<CompanyStatus, CompanyStatus[]> = {
  PENDING: ['VERIFIED', 'ON_HOLD', 'REJECTED'],
  ON_HOLD: ['VERIFIED', 'REJECTED'],
  REJECTED: ['VERIFIED'],
  VERIFIED: ['SUSPENDED'],
  SUSPENDED: ['VERIFIED'],
};

function CompanyPanel({ id, onClose, onDecided }: { id: string; onClose: () => void; onDecided: () => void }) {
  const { can } = useAuth();
  const [c, setC] = useState<CompanyDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState<string | null>(null);

  const load = useCallback(() => {
    companyAdminApi
      .get(id)
      .then(setC)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load this company.'));
  }, [id]);

  useEffect(load, [load]);

  async function decide() {
    if (!action) return;
    setBusy(true);
    setError(null);
    try {
      await companyAdminApi.decide(id, action.status, message.trim() || undefined);
      setC(await companyAdminApi.get(id));
      setSaved(`${action.label} saved. The company has been told.`);
      setAction(null);
      setMessage('');
      onDecided();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save that decision.');
    } finally {
      setBusy(false);
    }
  }

  if (!c) {
    return (
      <aside className="co-panel">
        <p className="muted">{error ?? 'Loading…'}</p>
      </aside>
    );
  }

  const mayDecide = can('company:verify');
  const checks = c.checks ?? [];
  const log = c.reviewLog ?? [];
  const last = log.at(-1);
  const resent = c.status === 'PENDING' && last?.kind === 'resubmitted' ? last : null;
  const actions = (c.nextStatuses ?? FALLBACK_NEXT[c.status]).map((s) => actionFor(s, c.status));
  const reach = c.members.filter((m) => m.user.isActive).length;

  return (
    <aside className="co-panel co-panel-full ob-in" aria-label={`${c.name} details`}>
      <div className="co-panel-scroll">
        <div className="co-panel-head">
          <div>
            <h2>{c.name}</h2>
            <p className="muted">
              {c.legalName && c.legalName !== c.name ? `${c.legalName} · ` : ''}
              {c.industry?.name ?? (c.industryOther ? `${c.industryOther} — not on the list yet` : 'Industry not given')}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close and show how to use this tab">
            ×
          </button>
        </div>

        <div className="co-status">
          <StatusPill status={c.status} />
          <span className="muted">
            {c.appliedAt ? `Applied ${date(c.appliedAt)}` : 'Added by the platform team'}
            {c.reviewedAt ? ` · reviewed ${date(c.reviewedAt)}` : ''}
          </span>
        </div>

        {saved && <p className="notice notice-pass" role="status">{saved}</p>}

        {c.rejectionReason && c.status !== 'VERIFIED' && c.status !== 'PENDING' && (
          <p className={`notice ${c.status === 'ON_HOLD' ? 'co-held' : 'notice-stop'}`}>
            <strong>{c.status === 'ON_HOLD' ? 'Waiting on them. You asked: ' : c.status === 'REJECTED' ? 'Rejected: ' : 'Suspended: '}</strong>
            {c.rejectionReason}
          </p>
        )}

        {resent && (
          <section className="co-resent">
            <h3 className="co-h">They sent it again</h3>
            <p>
              <span className="muted">{resent.byName}, {date(resent.at)}</span>
              {resent.message ? <> · “{resent.message}”</> : null}
            </p>
            <p>
              {resent.changed?.length ? (
                <>Changed: <strong>{resent.changed.join(', ')}</strong></>
              ) : (
                <span className="muted">Nothing on the form changed.</span>
              )}
            </p>
          </section>
        )}

        {c.registrationChange && (
          <ChangeRequest
            company={c}
            mayDecide={mayDecide}
            onDone={() => {
              load();
              onDecided();
            }}
          />
        )}

        {c.industryOther && mayDecide && <IndustrySuggestion company={c} onDone={load} />}

        <h3 className="co-h">Checks</h3>
        <p className="co-checks-note">
          Worked out automatically. They catch typos, invented numbers and copies of another company, but nobody has
          confirmed these with the government yet - use the links to look them up before you verify.
        </p>
        <ul className="co-checks">
          {checks.map((k) => (
            <li key={k.key} className={`is-${k.level}`}>
              <span aria-hidden="true">{k.level === 'ok' ? '✓' : k.level === 'stop' ? '✕' : '!'}</span>
              <span>
                <strong>
                  {k.label}
                  <em className="co-check-level">{k.level === 'ok' ? 'Looks right' : k.level === 'stop' ? 'Problem' : 'Check this'}</em>
                </strong>
                <small>{k.text}</small>
                {k.lookup && (
                  <a href={k.lookup.url} target="_blank" rel="noreferrer noopener" className="co-check-link">
                    {k.lookup.label} ↗
                  </a>
                )}
              </span>
            </li>
          ))}
        </ul>

        <h3 className="co-h">Profile</h3>
        <dl className="co-facts">
          <Fact label="Website" value={c.website ? <a href={c.website} target="_blank" rel="noreferrer noopener">{c.website}</a> : null} />
          <Fact label="Careers page" value={c.careersUrl ? <a href={c.careersUrl} target="_blank" rel="noreferrer noopener">{c.careersUrl}</a> : null} />
          <Fact label="LinkedIn" value={c.linkedinUrl ? <a href={c.linkedinUrl} target="_blank" rel="noreferrer noopener">{c.linkedinUrl}</a> : null} />
          <Fact label="Size" value={c.sizeBand ? `${SIZE[c.sizeBand]} people` : null} />
          <Fact label="Founded" value={c.foundedYear} />
          <Fact label="Kind of business" value={c.businessTypeName ?? c.businessType} />
          <Fact label="Head office" value={[c.address, c.city, c.state, c.pincode].filter(Boolean).join(', ') || null} />
          <Fact label="Simulations" value={c._count.workSimulations} />
        </dl>
        {c.about && <p className="co-about">{c.about}</p>}

        {c.answers && c.answers.length > 0 && (
          <>
            <h3 className="co-h">Answers at sign-up</h3>
            <dl className="co-facts">
              {c.answers.map((x) => (
                <Fact key={x.key} label={x.label} value={x.value} />
              ))}
            </dl>
          </>
        )}

        <h3 className="co-h">People</h3>
        {c.members.length === 0 && c.invites.length === 0 ? (
          <p className="muted">No one yet.</p>
        ) : (
          <ul className="co-people">
            {c.members.map((m) => (
              <li key={m.id}>
                <strong>{m.user.fullName}</strong>
                <small>
                  {m.user.email} · {m.roleName.toLowerCase()}
                </small>
              </li>
            ))}
            {c.invites.map((i) => (
              <li key={i.id}>
                <strong>{i.invitedName || i.email}</strong>
                <small>invited · {i.email}</small>
              </li>
            ))}
          </ul>
        )}

        <h3 className="co-h">History</h3>
        <History log={log} />
      </div>

      {mayDecide ? (
        <div className="co-decide">
          {error && <p className="step-error">{error}</p>}
          {action ? (
            <div className="co-reject ob-in">
              <label className="f">
                <span className="f-label">
                  Message to {c.name}
                  {!action.needs && <span className="f-optional">optional</span>}
                </span>
                <textarea
                  className="input"
                  rows={4}
                  maxLength={2000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={action.hint}
                  autoFocus
                />
              </label>
              <p className="co-note">
                Emailed to {reach === 1 ? 'the 1 person' : `all ${reach} people`} at the company and shown in their app
                {action.status === 'ON_HOLD' ? '. They can sign in only to fix their sign-up and send it again.' : '.'}
              </p>
              <div className="new-course-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setAction(null); setError(null); }}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={`btn btn-primary btn-sm ${action.danger ? 'co-danger' : ''}`}
                  disabled={busy || (action.needs && !message.trim())}
                  onClick={() => void decide()}
                >
                  {busy ? 'Saving…' : `${action.label} and send`}
                </button>
              </div>
            </div>
          ) : (
            <div className="co-decide-row">
              {actions.map((a, i) => (
                <button
                  key={a.status}
                  type="button"
                  className={`btn ${i === 0 && a.status === 'VERIFIED' ? 'btn-primary' : 'btn-secondary'} ${a.danger ? 'co-btn-danger' : ''}`}
                  disabled={busy}
                  onClick={() => { setAction(a); setSaved(null); setError(null); }}
                >
                  {a.label}
                </button>
              ))}
              <p className="co-note">
                {c.status === 'PENDING'
                  ? 'Verifying lets them post roles; each college still approves every role. Hold asks them to fix something.'
                  : c.status === 'ON_HOLD'
                    ? 'Waiting for them to fix their sign-up. You can still verify or reject now.'
                    : c.status === 'VERIFIED'
                      ? 'Suspending stops them posting anywhere. Their roles and applications stay on record.'
                      : ''}
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="co-decide">
          <p className="co-note">Your role can see companies but not verify them.</p>
        </div>
      )}
    </aside>
  );
}

const LOG_LABEL: Record<CompanyStatus, string> = {
  VERIFIED: 'Verified',
  ON_HOLD: 'Put on hold',
  REJECTED: 'Rejected',
  SUSPENDED: 'Suspended',
  PENDING: 'Back to review',
};

/** Every decision and every time the company sent its details again, newest first. */
function History({ log }: { log: ReviewEntry[] }) {
  if (log.length === 0) return <p className="muted">No decisions yet.</p>;
  return (
    <ol className="co-history">
      {[...log].reverse().map((e, i) => (
        <li key={`${e.at}-${i}`} className={`is-${e.kind === 'resubmitted' ? 'them' : (e.status ?? '').toLowerCase()}`}>
          <strong>{e.kind === 'resubmitted' ? 'Sent again by the company' : LOG_LABEL[e.status ?? 'PENDING']}</strong>
          <small className="muted">
            {e.byName} · {new Date(e.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
          </small>
          {e.message && <p>“{e.message}”</p>}
          {e.changed && e.changed.length > 0 && <small>Changed: {e.changed.join(', ')}</small>}
        </li>
      ))}
    </ol>
  );
}

/** The company asked to change what was verified: old beside new, its reason, and the decision. */
function ChangeRequest({ company, mayDecide, onDone }: { company: CompanyDetail; mayDecide: boolean; onDone: () => void }) {
  const change = company.registrationChange!;
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rows: [string, string | null, string | undefined][] = [
    ['Name students see', company.name, change.name],
    ['Registered name', company.legalName, change.legalName],
    ['Kind of business', company.businessTypeName ?? company.businessType, change.businessType],
    ['GSTIN', company.gstin, change.gstin],
    ['CIN', company.cin, change.cin],
    ['LLPIN', company.llpin, change.llpin],
    ['PAN', company.pan, change.pan],
    ['Udyam number', company.udyam, change.udyam],
    ['Registration number', company.registrationNo, change.registrationNo],
    ['Foreign registration', company.foreignRegNo, change.foreignRegNo],
  ];

  async function decide(approve: boolean) {
    setBusy(true);
    setError(null);
    try {
      await companyAdminApi.decideChange(company.id, approve, note.trim() || undefined);
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save that decision.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="co-change">
      <h3 className="co-h">They asked to change their registration details</h3>
      <dl className="co-facts">
        {rows
          .filter(([, , next]) => next)
          .map(([label, now, next]) => (
            <Fact key={label} label={label} value={<><s className="muted">{now || 'none'}</s> → <strong>{next}</strong></>} />
          ))}
      </dl>
      <p>
        <span className="muted">
          {change.requestedBy}, {date(change.requestedAt)}:
        </span>{' '}
        “{change.reason}”
      </p>
      {mayDecide && (
        <>
          <textarea
            className="input"
            rows={2}
            value={note}
            placeholder="Note to the company (needed to decline, e.g. what to send instead)"
            onChange={(e) => setNote(e.target.value)}
          />
          {error && <p className="notice notice-stop">{error}</p>}
          <div className="co-change-actions">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void decide(true)}>
              Accept the change
            </button>
            <button type="button" className="btn" disabled={busy || !note.trim()} onClick={() => void decide(false)}>
              Decline
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value === null || value === undefined || value === '' ? <span className="muted">—</span> : value}</dd>
    </div>
  );
}

/**
 * The company could not find its industry on the shared list and typed it
 * instead. Settling it here, while the company is being verified, is the one
 * moment somebody is already reading the whole profile.
 */
function IndustrySuggestion({ company, onDone }: { company: CompanyDetail; onDone: () => void }) {
  const [industries, setIndustries] = useState<IndustryRow[] | null>(null);
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    industryAdminApi
      .list()
      .then(setIndustries)
      .catch(() => setIndustries([]));
  }, []);

  async function resolve(industryId?: string) {
    setBusy(true);
    setError(null);
    try {
      await industryAdminApi.resolve(company.id, industryId);
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save that.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="notice co-industry">
      <p>
        <strong>Industry not on the list.</strong> They said: &ldquo;{company.industryOther}&rdquo;
      </p>
      {error && <p className="alert alert-error">{error}</p>}
      <button type="button" className="btn btn-primary btn-sm" onClick={() => resolve()} disabled={busy}>
        Add “{company.industryOther}” to the list
      </button>
      <div className="co-industry-or">
        <label htmlFor={`industry-${company.id}`}>Or use one we already have</label>
        <div className="co-industry-pick">
          <select
            id={`industry-${company.id}`}
            className="input co-select"
            value={chosen}
            onChange={(e) => setChosen(e.target.value)}
            disabled={busy || !industries}
          >
            <option value="">{industries ? 'Choose an industry…' : 'Loading…'}</option>
            {(industries ?? []).map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => resolve(chosen)} disabled={busy || !chosen}>
            Use that one
          </button>
        </div>
      </div>
    </div>
  );
}
