import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../../../api/client';
import { platformApi } from '../../../api/platform';
import { useAuth } from '../../../auth/AuthContext';
import { STEPS, type StepProps } from '../Onboarding';

/**
 * The last look before a university goes live.
 *
 * The checklist is the server's, not recomputed here: the same function
 * decides whether "Launch" is allowed, so what this screen says is ready is
 * exactly what the server will accept. Items for screens that are not steps
 * of this flow (mapping, batches) are optional and left out.
 */
export default function ReviewStep({ state, catalogue, onSaved, goto }: StepProps) {
  const s = state!;
  const t = s.tenant;
  const name = t.shortName || t.name;
  const { actAs, can } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inFlow = new Set(STEPS.map((x) => x.key));
  const items = s.checklist.filter((c) => inFlow.has(c.step));
  const required = s.checklist.filter((c) => c.required);
  const left = required.filter((c) => !c.done);
  const ready = left.length === 0;
  const live = t.status === 'ACTIVE';
  const launched = Boolean(t.launchedAt);
  const extras = catalogue.modules.filter((m) => s.modules.includes(m.key) && !m.core);

  async function launch() {
    setBusy(true);
    setError(null);
    try {
      onSaved(await platformApi.launch(t.id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not launch. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(status: 'ACTIVE' | 'SUSPENDED') {
    setBusy(true);
    setError(null);
    try {
      onSaved(await platformApi.setStatus(t.id, status));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change that.');
    } finally {
      setBusy(false);
    }
  }

  async function enter() {
    await actAs(t.id);
    navigate('/admin');
  }

  return (
    <>
      <div className="sc-stack">
        {live && (
          <div className="launched ob-in">
            <div className="launched-glow" aria-hidden="true" />
            <p className="eyebrow">Live</p>
            <h2>{name} is open.</h2>
            <p>
              Its admins can sign in now, and its colleges can start adding students. The portal lives at <code>/t/{t.slug}</code>.
            </p>
            <div className="launched-actions">
              <button type="button" className="btn btn-primary" onClick={() => void enter()}>
                Step into their portal
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => navigate('/platform')}>
                Back to universities
              </button>
            </div>
          </div>
        )}

        {t.status === 'SUSPENDED' && (
          <div className="notice notice-stop">
            {name} is suspended: its people cannot sign in, and its data is kept.{' '}
            <button type="button" className="linkish" onClick={() => void setStatus('ACTIVE')}>
              Reactivate
            </button>
          </div>
        )}

        <section className="sc-card sc-list">
          <div className="sc-list-head">
            <h2 className="sc-h">
              {launched ? `What ${name} has` : ready ? `${name} is ready to launch` : `${left.length} left before ${name} can launch`}
            </h2>
            {!launched && <span className={`pill ${ready ? 'pill-pass' : 'pill-hold'}`}>{ready ? 'Ready' : 'Draft'}</span>}
          </div>
          <ul className="sc-tiles rv-tiles">
            {items.map((c) => {
              const n = STEPS.findIndex((x) => x.key === c.step) + 1;
              return (
                <li key={c.step} className={`sc-tile rv-tile ${c.done ? 'is-done' : c.required ? 'is-todo' : ''}`}>
                  <span className="rv-dot" aria-hidden="true">
                    {c.done ? '✓' : c.required ? '!' : n}
                  </span>
                  <span className="sc-tile-body">
                    <span className="sc-tile-name">
                      {STEPS[n - 1]?.title ?? c.label}
                      {!c.required && <span className="ft-tag">Optional</span>}
                    </span>
                    <span className="sc-tile-meta">{c.detail}</span>
                  </span>
                  <button type="button" className="linkish rv-go" onClick={() => goto(c.step)}>
                    {c.done ? 'Edit' : 'Fix'}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {extras.length > 0 && (
          <section className="sc-card sc-list">
            <div className="sc-list-head">
              <h2 className="sc-h">Switched on beyond the core · {extras.length}</h2>
              <button type="button" className="linkish" onClick={() => goto('features')}>
                Change
              </button>
            </div>
            <div className="sc-chips-row">
              {extras.map((m) => (
                <span key={m.key} className="sc-chip is-static" title={m.summary}>
                  {m.name}
                  {m.status === 'planned' && <b>coming</b>}
                </span>
              ))}
            </div>
          </section>
        )}
      </div>

      <div className="step-foot">
        {error && (
          <p className="step-error" role="alert">
            {error}
          </p>
        )}
        <div className="step-foot-row">
          <button type="button" className="btn btn-ghost" onClick={() => goto('people')}>
            ← Back
          </button>
          <span className="step-foot-note">
            {!launched && !ready && `Finish: ${left.map((c) => STEPS.find((x) => x.key === c.step)?.title ?? c.label).join(', ')}`}
            {!launched && ready && !can('settings:write') && 'Launching needs the settings:write permission.'}
            {!launched && ready && can('settings:write') && 'Students and colleges can use the portal once it is launched.'}
          </span>
          {!launched ? (
            <button type="button" className="btn btn-primary btn-launch" disabled={!ready || busy || !can('settings:write')} onClick={() => void launch()}>
              {busy ? 'Launching…' : `Launch ${name}`}
            </button>
          ) : live ? (
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void setStatus('SUSPENDED')}>
              Suspend
            </button>
          ) : (
            <span />
          )}
        </div>
      </div>
    </>
  );
}
