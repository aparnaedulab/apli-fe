import { useEffect, useState } from 'react';
import AdminLayout from './AdminLayout';
import { ApiError } from '../../api/client';
import { mailOutApi, type Audience, type AudienceKind, type MailCampaign, type MailPreview } from '../../api/mailOut';
import { misApi, type MisOptions } from '../../api/mis';
import { platformApi, type TenantCard } from '../../api/platform';
import { useAuth } from '../../auth/AuthContext';
import { CollegeOptions } from './Mis';
import '../shared/Grievances.css';
import './sendEmail.css';

/**
 * Email to a chosen list of people. Choose who, see how many and a few names,
 * write it, and send - with one last check, because it is real mail. Every
 * send is listed below with how many it reached.
 */

const KINDS: { key: AudienceKind; label: string; platformOnly?: boolean }[] = [
  { key: 'STUDENTS', label: 'Students' },
  { key: 'PLACEMENT_CELLS', label: 'Placement cells' },
  { key: 'UNIVERSITY_ADMINS', label: 'University admins' },
  { key: 'RECRUITERS', label: 'Company recruiters', platformOnly: true },
];
const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.key, k.label])) as Record<AudienceKind, string>;
const thisYear = new Date().getFullYear();
const YEARS = [thisYear, thisYear + 1, thisYear + 2, thisYear + 3];
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

export default function SendEmail() {
  const { user } = useAuth();
  const platform = Boolean(user?.isPlatform);
  const [kind, setKind] = useState<AudienceKind>('STUDENTS');
  const [tenantId, setTenantId] = useState('');
  const [collegeId, setCollegeId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [year, setYear] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [options, setOptions] = useState<MisOptions | null>(null);
  const [tenants, setTenants] = useState<TenantCard[]>([]);
  const [preview, setPreview] = useState<MailPreview | null>(null);
  const [campaigns, setCampaigns] = useState<MailCampaign[] | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  useEffect(() => {
    if (platform) platformApi.tenants().then((r) => setTenants(r.tenants)).catch(() => undefined);
    else misApi.options().then(setOptions).catch(() => undefined);
  }, [platform]);

  const audience: Audience = {
    kind,
    ...(platform && tenantId ? { tenantId } : {}),
    ...(collegeId && kind !== 'UNIVERSITY_ADMINS' && kind !== 'RECRUITERS' ? { collegeIds: [collegeId] } : {}),
    ...(kind === 'STUDENTS' && batchId ? { batchIds: [batchId] } : {}),
    ...(kind === 'STUDENTS' && year ? { graduationYears: [Number(year)] } : {}),
  };
  const key = JSON.stringify(audience);

  useEffect(() => {
    setConfirming(false);
    setPreview(null);
    if (platform && kind === 'UNIVERSITY_ADMINS' && !tenantId) return;
    const t = window.setTimeout(() => {
      mailOutApi
        .preview(JSON.parse(key) as Audience)
        .then(setPreview)
        .catch((e) => setError(message(e, 'Could not count who that reaches.')));
    }, 250);
    return () => window.clearTimeout(t);
  }, [key, platform, kind, tenantId]);

  const loadList = () =>
    mailOutApi
      .list()
      .then((r) => setCampaigns(r.campaigns))
      .catch(() => undefined);
  useEffect(() => {
    void loadList();
  }, []);
  // While something is going out, keep its counts moving.
  useEffect(() => {
    if (!campaigns?.some((c) => c.status === 'SENDING')) return;
    const t = window.setInterval(() => void loadList(), 3000);
    return () => window.clearInterval(t);
  }, [campaigns]);

  const ready = Boolean(preview && preview.count > 0 && !preview.tooMany && subject.trim().length >= 3 && body.trim().length >= 10);

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await mailOutApi.send({ audience, subject, body });
      setDone(`Sending to ${r.campaign.recipients} ${r.campaign.recipients === 1 ? 'person' : 'people'}. Progress is below.`);
      setSubject('');
      setBody('');
      setConfirming(false);
      void loadList();
    } catch (e) {
      setError(message(e, 'Could not send it.'));
    } finally {
      setBusy(false);
    }
  };

  const batches = options?.batches.filter((b) => !collegeId || b.collegeId === collegeId) ?? [];

  return (
    <AdminLayout>
      <header className="page-head">
        <div>
          <p className="eyebrow">Email</p>
          <h1>Send email</h1>
          <p className="page-lede">
            Write to a group of people at once: choose who it goes to, check how many it reaches, then send. It goes only to
            active accounts{platform ? '' : ' at your university'}, signed with {platform ? 'the Apli.ai team' : 'your university’s name'}.
          </p>
        </div>
      </header>

      <div className="gv se">
        {error && <p className="gv-error">{error}</p>}
        {done && <p className="se-done">{done}</p>}

        <section className="se-card">
          <h2>Who it goes to</h2>
          <div className="se-kinds" role="radiogroup" aria-label="Who it goes to">
            {KINDS.filter((k) => platform || !k.platformOnly).map((k) => (
              <button key={k.key} type="button" role="radio" aria-checked={kind === k.key} className={kind === k.key ? 'is-on' : ''} onClick={() => setKind(k.key)}>
                {k.label}
              </button>
            ))}
          </div>
          <div className="au-filters">
            {platform && kind !== 'RECRUITERS' && (
              <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} aria-label="University">
                <option value="">{kind === 'UNIVERSITY_ADMINS' ? 'Choose a university…' : 'Every university'}</option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
            {!platform && options && (kind === 'STUDENTS' || kind === 'PLACEMENT_CELLS') && (
              <select
                value={collegeId}
                onChange={(e) => {
                  setCollegeId(e.target.value);
                  setBatchId('');
                }}
                aria-label="College"
              >
                <option value="">Every college</option>
                <CollegeOptions colleges={options.colleges} />
              </select>
            )}
            {!platform && kind === 'STUDENTS' && batches.length > 0 && (
              <select value={batchId} onChange={(e) => setBatchId(e.target.value)} aria-label="Batch">
                <option value="">Every batch</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
            {kind === 'STUDENTS' && (
              <select value={year} onChange={(e) => setYear(e.target.value)} aria-label="Graduating">
                <option value="">Any graduating year</option>
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    Graduating {y}
                  </option>
                ))}
              </select>
            )}
          </div>
          <p className="se-reach" aria-live="polite">
            {!preview ? (
              platform && kind === 'UNIVERSITY_ADMINS' && !tenantId ? 'Choose a university.' : 'Counting…'
            ) : preview.count === 0 ? (
              'Nobody matches these choices.'
            ) : (
              <>
                Reaches <b>{preview.count}</b> {preview.count === 1 ? 'person' : 'people'}
                {preview.sample.length > 0 && (
                  <span className="gv-muted">
                    {' '}
                    · {preview.sample.join(', ')}
                    {preview.count > preview.sample.length ? ' and others' : ''}
                  </span>
                )}
              </>
            )}
          </p>
          {preview?.tooMany && <p className="gv-error">That is more than {preview.max} people. Narrow it down and send in parts.</p>}
          {preview && !preview.mailReady && <p className="gv-error">No mail server is set up on this portal, so nothing would go out.</p>}
        </section>

        <section className="se-card">
          <h2>The message</h2>
          <label className="se-field">
            <span>Subject</span>
            <input value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} placeholder="Aptitude week starts on Monday" />
          </label>
          <label className="se-field">
            <span>Message</span>
            <textarea rows={9} value={body} maxLength={10000} onChange={(e) => setBody(e.target.value)} placeholder="Leave a blank line between paragraphs." />
          </label>
          <p className="gv-muted">A line at the end says who sent it through Apli.ai and why they got it.</p>
          {!confirming ? (
            <button type="button" className="gv-btn is-primary" disabled={!ready} onClick={() => setConfirming(true)}>
              Send to {preview?.count ?? 0} {preview?.count === 1 ? 'person' : 'people'}…
            </button>
          ) : (
            <div className="se-confirm" role="alert">
              <p>
                This sends real email to <b>{preview?.count}</b> {preview?.count === 1 ? 'person' : 'people'} ({KIND_LABEL[kind].toLowerCase()}). It cannot be
                taken back.
              </p>
              <div className="se-confirm-actions">
                <button type="button" className="gv-btn is-primary" disabled={busy} onClick={() => void send()}>
                  {busy ? 'Sending…' : 'Yes, send it'}
                </button>
                <button type="button" className="gv-btn" disabled={busy} onClick={() => setConfirming(false)}>
                  Not yet
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="se-card">
          <h2>Sent</h2>
          {!campaigns ? (
            <p className="gv-muted">Loading…</p>
          ) : campaigns.length === 0 ? (
            <p className="gv-muted">Nothing sent from here yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>To</th>
                    <th className="num">Sent</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map((c) => (
                    <tr key={c.id}>
                      <td>
                        {c.subject}
                        <div className="gv-muted">{c.sentBy ? `by ${c.sentBy}` : ''}</div>
                      </td>
                      <td>{KIND_LABEL[c.audience.kind] ?? c.audience.kind}</td>
                      <td className="num">
                        {c.status === 'SENDING' ? `${c.sent + c.failed} of ${c.recipients}…` : `${c.sent} of ${c.recipients}`}
                        {c.failed > 0 && (
                          <div className="gv-error se-failed" title={c.lastError ?? undefined}>
                            {c.failed} did not go
                          </div>
                        )}
                      </td>
                      <td>{when(c.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
