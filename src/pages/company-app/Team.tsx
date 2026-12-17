import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { companyApi, type Access, type AccessLevel, type Given, type TeamInvite, type TeamMember } from '../../api/company';
import { AccessPicker, AREAS, atLeast, accessName, accessSummary, NOTHING, PICKS, type Pick } from './access';
import Frame from './Frame';
import './company-settings.css';

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** Whether one level is no more than another. */
const within = (theirs: AccessLevel, mine: AccessLevel) => atLeast(mine, theirs);

/** A new person starts as an interviewer: enough to be useful, little enough to be safe. */
const START: Pick = { owner: false, access: PICKS.find((p) => p.name === 'Interviewer')!.access };

/**
 * The people who work the company account, and what each may use.
 *
 * An Owner has everything unless limited here, and one with full access
 * decides the rest, person by person. Somebody
 * given the team may invite and change people too, but never beyond what they
 * hold themselves. Invitations are links to copy and send; nothing is emailed.
 */
export default function CompanyTeam() {
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [invites, setInvites] = useState<TeamInvite[]>([]);
  const [ownerRole, setOwnerRole] = useState<string | null>(null);
  const [mine, setMine] = useState<Access>(NOTHING);
  const [iAmOwner, setIAmOwner] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  // Whose access is being changed, and to what.
  const [editing, setEditing] = useState<{ id: string; pick: Pick } | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  // The invite form.
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [pick, setPick] = useState<Pick>(START);
  const [formError, setFormError] = useState<string | null>(null);
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const manages = mine.team === 'full';

  async function load() {
    try {
      const t = await companyApi.team();
      setMembers(t.members);
      setInvites(t.invites);
      setOwnerRole(t.roles.find((r) => r.key === 'company.owner')?.id ?? null);
      setMine(t.myAccess ?? NOTHING);
      setIAmOwner(t.iAmOwner);
      // Never start the form on more than this person can give.
      if (!t.iAmOwner) {
        setPick((p) => (AREAS.every((a) => within(p.access[a.key], t.myAccess?.[a.key] ?? 'none')) ? p : { owner: false, access: NOTHING }));
      }
    } catch (e) {
      setError(message(e, 'Could not load your team.'));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const given = (p: Pick): Given | null => (!p.owner ? { access: p.access } : ownerRole ? { roleId: ownerRole, access: p.access } : null);
  const nothing = (p: Pick) => AREAS.every((a) => p.access[a.key] === 'none');

  async function invite(e: FormEvent) {
    e.preventDefault();
    const g = given(pick);
    if (!g) return setFormError('Could not find the Owner role. Reload the page and try again.');
    setFormError(null);
    setBusy('invite');
    try {
      const r = await companyApi.invite({ email: email.trim(), invitedName: name.trim() || undefined, ...g });
      setLink({ email: email.trim(), url: r.link });
      setCopied(false);
      setEmail('');
      setName('');
      await load();
    } catch (err) {
      setFormError(message(err, 'Could not create the invitation.'));
    } finally {
      setBusy(null);
    }
  }

  async function saveAccess(m: TeamMember) {
    if (!editing) return;
    const g = given(editing.pick);
    if (!g) return setEditError('Could not find the Owner role. Reload the page and try again.');
    setEditError(null);
    setBusy(`access-${m.id}`);
    try {
      await companyApi.setMemberAccess(m.id, g);
      setEditing(null);
      setSaved(`${m.user.fullName}'s access is changed. It applies straight away.`);
      await load();
    } catch (e) {
      setEditError(message(e, 'Could not change their access.'));
    } finally {
      setBusy(null);
    }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function act(key: string, run: () => Promise<unknown>, fallback: string) {
    setBusy(key);
    setError(null);
    setSaved(null);
    try {
      await run();
      await load();
    } catch (e) {
      setError(message(e, fallback));
    } finally {
      setBusy(null);
    }
  }

  /** The server refuses the rest; this keeps the buttons honest. */
  const mayChange = (m: TeamMember) =>
    manages && !m.isMe && (iAmOwner || (!m.isOwner && AREAS.every((a) => within(m.access[a.key], mine[a.key]))));

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap sa-ov-head">
          <div>
            <p className="sa-eyebrow">Team</p>
            <h1>
              Who works <span className="sa-mark">this account</span>
            </h1>
            <p className="sa-lede">
              Everyone signs in with their own login. Choose what each person can use; they only see the tabs you give them.
            </p>
          </div>
        </div>
      </section>

      <div className="sa-wrap sa-body cs">
        {error && <p className="sa-alert">{error}</p>}
        {saved && (
          <p className="cs-notice" role="status">
            {saved}
          </p>
        )}
        {!members && !error && <p className="sa-loading">Loading…</p>}

        {members && (
          <div className="cs-grid is-team">
            <div className="cs-main">
              <section className="cs-card">
                <h3>
                  People <i>{members.length}</i>
                </h3>
                <ul className="cs-people cs-team">
                  {members.map((m) => {
                    const open = editing?.id === m.id;
                    return (
                      <li key={m.id}>
                        <div className="cs-team-row">
                          <div className="cs-person">
                            <b>
                              {m.user.fullName}
                              {m.isMe && <span className="cs-tag">You</span>}
                              {!m.user.isActive && <span className="cs-tag is-off">Switched off</span>}
                            </b>
                            <small>{m.user.email}</small>
                          </div>
                          <span className="cs-role">{accessName(m.access, m.isOwner)}</span>
                          {mayChange(m) && !open && (
                            <>
                              <button
                                type="button"
                                className="sa-btn is-ghost is-small"
                                disabled={busy !== null}
                                onClick={() => {
                                  setSaved(null);
                                  setEditError(null);
                                  setEditing({ id: m.id, pick: { owner: m.isOwner, access: m.access } });
                                }}
                              >
                                Change access
                              </button>
                              <button
                                type="button"
                                className="sa-quiet"
                                disabled={busy !== null}
                                onClick={() => {
                                  if (window.confirm(`Remove ${m.user.fullName} from the team? They will no longer be able to open this account.`)) {
                                    void act(`rm-${m.id}`, () => companyApi.removeMember(m.id), 'Could not remove them.');
                                  }
                                }}
                              >
                                Remove
                              </button>
                            </>
                          )}
                        </div>
                        <p className="cs-team-sum">{accessSummary(m.access, m.isOwner)}</p>

                        {open && (
                          <div className="cs-team-edit">
                            <AccessPicker
                              value={editing.pick}
                              onChange={(p) => setEditing({ id: m.id, pick: p })}
                              mine={mine}
                              iAmOwner={iAmOwner}
                              disabled={busy !== null}
                            />
                            {editError && <p className="sa-alert">{editError}</p>}
                            <div className="cs-actions">
                              <button type="button" className="sa-btn" disabled={busy !== null || nothing(editing.pick)} onClick={() => void saveAccess(m)}>
                                {busy === `access-${m.id}` ? 'Saving…' : 'Save access'}
                              </button>
                              <button type="button" className="sa-quiet" disabled={busy !== null} onClick={() => setEditing(null)}>
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>

              {invites.length > 0 && (
                <section className="cs-card">
                  <h3>
                    Invited, not joined yet <i>{invites.length}</i>
                  </h3>
                  <ul className="cs-people cs-team">
                    {invites.map((i) => (
                      <li key={i.id}>
                        <div className="cs-team-row">
                          <div className="cs-person">
                            <b>{i.invitedName || i.email}</b>
                            <small>
                              {i.invitedName ? `${i.email} · ` : ''}link works until {day(i.expiresAt)}
                            </small>
                          </div>
                          <span className="cs-role">{accessName(i.access, i.isOwner)}</span>
                          {manages && (
                            <button
                              type="button"
                              className="sa-quiet"
                              disabled={busy !== null}
                              onClick={() => void act(`inv-${i.id}`, () => companyApi.cancelInvite(i.id), 'Could not cancel it.')}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                        <p className="cs-team-sum">{accessSummary(i.access, i.isOwner)}</p>
                      </li>
                    ))}
                  </ul>
                  {manages && (
                    <p className="cs-hint">
                      Lost the link, or want different access? Invite the same email again - the old link stops working and you get a new one.
                    </p>
                  )}
                </section>
              )}
            </div>

            <aside className="cs-side">
              {manages ? (
                <form className="cs-card" onSubmit={(e) => void invite(e)}>
                  <h3>Invite someone</h3>
                  <label className="cs-field">
                    <span>Work email</span>
                    <input type="email" required value={email} placeholder="name@yourcompany.com" onChange={(e) => setEmail(e.target.value)} />
                  </label>
                  <label className="cs-field">
                    <span>
                      Name <i>optional</i>
                    </span>
                    <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
                  </label>
                  <div className="cs-field">
                    <span>What can they use?</span>
                    <small>Start from a quick pick, then change any row.</small>
                  </div>
                  <AccessPicker value={pick} onChange={setPick} mine={mine} iAmOwner={iAmOwner} disabled={busy === 'invite'} />
                  {formError && <p className="sa-alert">{formError}</p>}
                  <button type="submit" className="sa-btn" disabled={busy !== null || !email.trim() || nothing(pick)}>
                    {busy === 'invite' ? 'Creating…' : 'Create invitation link'}
                  </button>
                  {nothing(pick) && <p className="cs-hint">Choose at least one thing they can use.</p>}

                  {link && (
                    <div className="cs-link" role="status">
                      <b>Invitation ready for {link.email}</b>
                      <p>Send them this link yourself, by email or chat. It is the only way in - we don't email it.</p>
                      <div className="cs-link-row">
                        <input readOnly value={link.url} onFocus={(e) => e.target.select()} aria-label="Invitation link" />
                        <button type="button" className="sa-btn is-ghost" onClick={() => void copy()}>
                          {copied ? 'Copied ✓' : 'Copy'}
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              ) : (
                <div className="cs-card">
                  <h3>Need someone added?</h3>
                  <p className="cs-hint">An Owner can invite people and change what each person can use. Ask them to do it from this page.</p>
                </div>
              )}
            </aside>
          </div>
        )}
      </div>
    </Frame>
  );
}
