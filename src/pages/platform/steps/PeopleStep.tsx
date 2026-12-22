import { useState, type FormEvent } from 'react';
import { ApiError } from '../../../api/client';
import { platformApi } from '../../../api/platform';
import type { StepProps } from '../Onboarding';
import { fieldErrors } from '../ui';
import { CopyLink } from './CollegesStep';

/**
 * Who runs the university's portal.
 *
 * Invitations rather than accounts: the person sets their own password from
 * the link, the same way every other account on the platform is born. The
 * link is shown here once, so a mail server that is down costs a
 * copy-and-paste, never an account.
 */
export default function PeopleStep({ state, catalogue, onSaved, goto }: StepProps) {
  const t = state!.tenant;
  const roles = catalogue.adminRoles;
  const defaultRole = roles.find((r) => r.key === 'admin.super') ?? roles[0];
  const name = t.shortName || t.name;

  const [form, setForm] = useState({ fullName: '', email: '', phone: '', roleId: defaultRole?.id ?? '', sendEmail: true });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [last, setLast] = useState<{ email: string; link: string; emailed: string } | null>(null);

  const role = roles.find((r) => r.id === form.roleId);
  const admins = state!.admins;
  const live = admins.filter((a) => a.kind === 'member' || !a.expired);
  const officers = state!.colleges.filter((c) => c.officer).length;
  const contactFree = t.contactEmail && !admins.some((a) => a.email === t.contactEmail);

  async function invite(e: FormEvent) {
    e.preventDefault();
    setBusy('invite');
    setError(null);
    setErrors({});
    try {
      const res = await platformApi.inviteAdmin(t.id, form);
      onSaved(res);
      setLast({ email: form.email, link: res.result.link, emailed: res.result.emailed });
      setForm((f) => ({ ...f, fullName: '', email: '', phone: '' }));
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(err instanceof ApiError ? err.message : 'Could not send the invitation.');
    } finally {
      setBusy(null);
    }
  }

  async function revoke(inviteId: string) {
    setBusy(inviteId);
    setError(null);
    try {
      onSaved(await platformApi.revokeInvite(t.id, inviteId));
      setLast(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not cancel that invitation.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="sc-stack">
        <section className="sc-card sc-add">
          <div className="sc-add-head">
            <h2 className="sc-h">{live.length ? 'Invite another admin' : 'Invite the first admin'}</h2>
            <span className="f-hint">They run {name}’s portal - colleges, students, reports and staff logins - and never see another university.</span>
          </div>
          <form onSubmit={invite} noValidate>
            <div className="sc-row pp-row">
              <label className="sc-field is-name">
                <span>Name</span>
                <input className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Full name" />
                {errors.fullName && <small className="f-error">{errors.fullName}</small>}
              </label>
              <label className="sc-field is-name">
                <span>Email</span>
                <input
                  className="input"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="name@university.example"
                />
                {errors.email && <small className="f-error">{errors.email}</small>}
              </label>
              <label className="sc-field is-city">
                <span>Role</span>
                <select className="input" value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })}>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sc-field is-city">
                <span>Phone (optional)</span>
                <input className="input" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </label>
              <button type="submit" className="btn btn-primary sc-submit" disabled={busy !== null || !form.email}>
                {busy === 'invite' ? 'Inviting…' : 'Invite'}
              </button>
            </div>
            <div className="sc-under pp-under" aria-live="polite">
              <label className="check">
                <input type="checkbox" checked={form.sendEmail} onChange={(e) => setForm({ ...form, sendEmail: e.target.checked })} />
                Email the invitation
              </label>
              {contactFree && !form.email && (
                <button type="button" className="linkish" onClick={() => setForm({ ...form, email: t.contactEmail!, fullName: t.contactName ?? '' })}>
                  Use the contact person, {t.contactName || t.contactEmail}
                </button>
              )}
              {role?.description && <span className="f-hint">{role.name}: {role.description}</span>}
            </div>
          </form>
          {last && (
            <div className="sc-under" role="status">
              {last.emailed === 'sent' ? (
                <span className="f-ok">✓ Invitation emailed to {last.email}.</span>
              ) : (
                <span className="f-hint">
                  {last.emailed === 'failed' ? 'The email could not be sent' : 'No email sent'} - share this link with {last.email} yourself:{' '}
                  <CopyLink link={last.link} />
                </span>
              )}
            </div>
          )}
        </section>

        <section className="sc-card sc-list">
          <div className="sc-list-head">
            <h2 className="sc-h">
              {live.length ? `${live.length} admin${live.length === 1 ? '' : 's'}` : 'Admins'}
            </h2>
          </div>
          {admins.length === 0 ? (
            <div className="sc-empty">
              <strong>Nobody yet</strong>
              <span>Invite at least one person above. {name} cannot launch without an admin.</span>
            </div>
          ) : (
            <ul className="sc-tiles">
              {admins.map((a) => (
                <li key={`${a.kind}-${a.id}`} className="sc-tile">
                  <span className="pp-avatar" aria-hidden="true">
                    {(a.fullName || a.email)[0]!.toUpperCase()}
                  </span>
                  <span className="sc-tile-body">
                    <span className="sc-tile-name">{a.fullName || a.email}</span>
                    <span className="sc-tile-meta">
                      {a.email}
                      {a.roleName ? ` · ${a.roleName}` : ''}
                    </span>
                    <span className="sc-tile-meta">
                      {a.kind === 'member' ? (
                        <>
                          <span className="sc-dot is-ok" /> {a.lastLoginAt ? 'Active' : 'Joined'}
                        </>
                      ) : a.expired ? (
                        <>
                          <span className="sc-dot is-none" /> Invitation expired - invite again
                        </>
                      ) : (
                        <>
                          <span className="sc-dot is-wait" /> Invited, not joined yet
                        </>
                      )}
                    </span>
                  </span>
                  {a.kind === 'invite' && (
                    <span className="sc-tile-tools">
                      <button type="button" className="sc-x" disabled={busy === a.id} onClick={() => void revoke(a.id)} aria-label={`Cancel the invitation for ${a.email}`} title="Cancel the invitation">
                        ×
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="f-hint pp-officers">
            Placement officers: {officers} of {state!.colleges.length} colleges have one.{' '}
            {officers < state!.colleges.length && (
              <button type="button" className="linkish" onClick={() => goto('colleges')}>
                Add them on Colleges
              </button>
            )}
            {officers < state!.colleges.length && ' - or the university’s admins invite them later.'}
          </p>
        </section>
      </div>

      <div className="step-foot">
        {error && (
          <p className="step-error" role="alert">
            {error}
          </p>
        )}
        <div className="step-foot-row">
          <button type="button" className="btn btn-ghost" onClick={() => goto('help')}>
            ← Back
          </button>
          <span className="step-foot-note">{live.length ? `${live.length} admin${live.length === 1 ? '' : 's'}` : 'Invite one admin to continue'}</span>
          <button type="button" className="btn btn-primary" onClick={() => goto('review')} disabled={live.length === 0}>
            Continue to launch
          </button>
        </div>
      </div>
    </>
  );
}
