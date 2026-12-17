import { Fragment, useEffect, useState } from 'react';
import AdminLayout from './AdminLayout';
import { api, ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import '../shared/Grievances.css';

/**
 * The audit trail: every change, sign-in, download and refused request at
 * this institution, newest first. Read-only - nothing here can change it.
 */

type Kind = 'CHANGE' | 'SIGN_IN' | 'SIGN_IN_FAILED' | 'SIGN_OUT' | 'EXPORT' | 'DENIED';

interface Entry {
  id: string;
  at: string;
  kind: Kind;
  what: string;
  actor: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  method: string;
  path: string;
  params: Record<string, string>;
  fields: string[];
  status: number;
  ok: boolean;
  ip: string | null;
  userAgent: string | null;
  durationMs: number | null;
}

interface Page {
  entries: Entry[];
  total: number;
  page: number;
  pageSize: number;
  lastDay: Partial<Record<Kind, number>>;
}

const KINDS: { key: Kind | ''; label: string }[] = [
  { key: '', label: 'Everything' },
  { key: 'CHANGE', label: 'Changes' },
  { key: 'SIGN_IN', label: 'Sign-ins' },
  { key: 'SIGN_IN_FAILED', label: 'Failed sign-ins' },
  { key: 'SIGN_OUT', label: 'Sign-outs' },
  { key: 'EXPORT', label: 'Downloads' },
  { key: 'DENIED', label: 'Refused' },
];

const ROLE: Record<string, string> = { CANDIDATE: 'Student', CAMPUS: 'College', COMPANY: 'Company', ADMIN: 'Admin' };

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

export default function AuditTrail() {
  const { user } = useAuth();
  const [kind, setKind] = useState<Kind | ''>('');
  const [q, setQ] = useState('');
  const [outcome, setOutcome] = useState<'' | 'ok' | 'failed'>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [platform, setPlatform] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const params = () => {
    const p = new URLSearchParams();
    if (kind) p.set('kind', kind);
    if (q.trim()) p.set('q', q.trim());
    if (outcome) p.set('outcome', outcome);
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    if (platform) p.set('scope', 'platform');
    return p;
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      const p = params();
      p.set('page', String(page));
      api
        .get<Page>(`/audit?${p}`)
        .then((d) => {
          setData(d);
          setError('');
        })
        .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the audit trail.'));
    }, 250);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, q, outcome, from, to, platform, page]);

  // Any filter change starts from the first page.
  useEffect(() => setPage(1), [kind, q, outcome, from, to, platform]);

  async function download() {
    try {
      await api.download(`/audit/export?${params()}`, `audit-trail-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not download it.');
    }
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const day = data?.lastDay ?? {};

  return (
    <AdminLayout>
      <header className="page-head">
        <div>
          <p className="eyebrow">Security</p>
          <h1>Audit trail</h1>
          <p className="page-lede">
            Every change, sign-in, download and refused request, by anyone, newest first. It records which fields were
            sent but never their values, so no password or personal detail is copied here. Nothing can edit or delete it.
          </p>
        </div>
      </header>

      <div className="gv">
        <div className="gv-stats">
          <Stat label="Changes in the last 24 h" value={day.CHANGE ?? 0} />
          <Stat label="Sign-ins" value={day.SIGN_IN ?? 0} />
          <Stat label="Failed sign-ins" value={day.SIGN_IN_FAILED ?? 0} bad={(day.SIGN_IN_FAILED ?? 0) > 0} />
          <Stat label="Downloads" value={day.EXPORT ?? 0} />
          <Stat label="Refused" value={day.DENIED ?? 0} bad={(day.DENIED ?? 0) > 0} />
        </div>

        <div className="au-filters">
          <select value={kind} onChange={(e) => setKind(e.target.value as Kind | '')} aria-label="What">
            {KINDS.map((k) => (
              <option key={k.key} value={k.key}>
                {k.label}
              </option>
            ))}
          </select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email, path or IP" aria-label="Search" />
          <select value={outcome} onChange={(e) => setOutcome(e.target.value as '' | 'ok' | 'failed')} aria-label="Outcome">
            <option value="">Any outcome</option>
            <option value="ok">Succeeded</option>
            <option value="failed">Failed or refused</option>
          </select>
          <label>
            From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          {user?.isPlatform && (
            <label className="au-check">
              <input type="checkbox" checked={platform} onChange={(e) => setPlatform(e.target.checked)} /> Whole platform
            </label>
          )}
          <button type="button" className="gv-btn" onClick={download}>
            Download CSV
          </button>
        </div>

        {error && <p className="gv-error">{error}</p>}
        {!data && !error && <p className="gv-muted">Loading…</p>}
        {data && data.entries.length === 0 && <div className="gv-empty">Nothing recorded for these filters.</div>}
        {data && data.entries.length > 0 && (
          <div className="table-wrap">
            <table className="data-table au-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>What</th>
                  <th>Outcome</th>
                  <th>IP</th>
                </tr>
              </thead>
              <tbody>
                {data.entries.map((e) => (
                  <Fragment key={e.id}>
                    <tr className="au-row" onClick={() => setOpen(open === e.id ? null : e.id)} tabIndex={0} onKeyDown={(k) => k.key === 'Enter' && setOpen(open === e.id ? null : e.id)}>
                      <td className="au-when">{when(e.at)}</td>
                      <td>
                        {e.actor ?? <span className="gv-muted">Unknown</span>}
                        <div className="gv-muted">
                          {e.actorRole ? ROLE[e.actorRole] ?? e.actorRole : ''}
                          {e.actorEmail && e.actorEmail !== e.actor ? ` · ${e.actorEmail}` : ''}
                        </div>
                      </td>
                      <td>{e.what}</td>
                      <td>
                        <span className={`gv-pill ${e.ok ? 'is-good' : e.status === 403 || e.kind === 'SIGN_IN_FAILED' ? 'is-bad' : 'is-warn'}`}>
                          {e.ok ? 'OK' : e.status === 403 ? 'Refused' : `Failed ${e.status}`}
                        </span>
                      </td>
                      <td className="gv-muted">{e.ip ?? '—'}</td>
                    </tr>
                    {open === e.id && (
                      <tr className="au-detail">
                        <td colSpan={5}>
                          <dl>
                            <dt>Request</dt>
                            <dd>
                              <code>
                                {e.method} {e.path}
                              </code>
                            </dd>
                            {Object.keys(e.params).length > 0 && (
                              <>
                                <dt>Records touched</dt>
                                <dd>
                                  {Object.entries(e.params).map(([k, v]) => (
                                    <code key={k}>
                                      {k}: {v}{' '}
                                    </code>
                                  ))}
                                </dd>
                              </>
                            )}
                            {e.fields.length > 0 && (
                              <>
                                <dt>Fields sent</dt>
                                <dd>{e.fields.join(', ')}</dd>
                              </>
                            )}
                            <dt>Browser</dt>
                            <dd>{e.userAgent ?? '—'}</dd>
                            <dt>Took</dt>
                            <dd>{e.durationMs === null ? '—' : `${e.durationMs} ms`}</dd>
                          </dl>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.total > data.pageSize && (
          <div className="gv-buttons">
            <button type="button" className="gv-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Newer
            </button>
            <span className="gv-muted">
              Page {page} of {pages} · {data.total.toLocaleString('en-IN')} entries
            </span>
            <button type="button" className="gv-btn" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              Older
            </button>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

function Stat({ label, value, bad }: { label: string; value: number; bad?: boolean }) {
  return (
    <div className={`gv-stat ${bad ? 'is-bad' : ''}`}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}
