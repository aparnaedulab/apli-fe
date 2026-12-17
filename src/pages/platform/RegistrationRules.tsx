import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { companyAdminApi, type RegistrationRules } from '../../api/admin';
import { ID_FIELDS, registrationApi, type PublicRegistrationRules } from '../../api/registration';
import SignupFormEditor, { STEPS } from './SignupFormEditor';
import { useAuth } from '../../auth/AuthContext';
import ConsoleHeader from './ConsoleHeader';
import './Platform.css';

/**
 * Companies -> Registration: what a company is asked for when it signs up.
 *
 * The form is shown step by step, as companies see it. Every field carries
 * its own validation; the kinds of business and the registration numbers live
 * on the Registration step with the fields they belong to. Changes apply to
 * the next sign-up; companies already registered are not touched.
 */
export default function RegistrationRulesPage() {
  const { can } = useAuth();
  const mayEdit = can('settings:write');

  const [rules, setRules] = useState<RegistrationRules | null>(null);
  const [saved, setSaved] = useState('');
  const [formats, setFormats] = useState<Record<string, { shape: string; hasPattern: boolean }>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [industries, setIndustries] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    companyAdminApi
      .registrationRules()
      .then((r) => {
        setRules(r.rules);
        setSaved(JSON.stringify(r.rules));
        setFormats(r.formats);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the registration rules.'));
    registrationApi
      .options()
      .then((r) => setIndustries(r.industries))
      .catch(() => undefined);
  }, []);

  /** What the preview draws: these rules, as the sign-up form would receive them. */
  const previewRules: PublicRegistrationRules | null = rules
    ? {
        blockFreeMail: rules.blockFreeMail,
        form: rules.form,
        fields: Object.fromEntries(
          ID_FIELDS.map((f) => [f, { ...rules.fields[f], shape: formats[f]?.shape ?? '', pattern: null }]),
        ) as PublicRegistrationRules['fields'],
        // A number set the same for everyone overrides the kind of business.
        businessTypes: rules.businessTypes
          .filter((t) => t.active)
          .map((t) => ({
            ...t,
            fields: Object.fromEntries(
              ID_FIELDS.map((f) => {
                const ask = rules.fields[f].ask ?? 'byType';
                return [f, ask === 'byType' ? t.fields[f] : ask];
              }),
            ) as typeof t.fields,
          })),
      }
    : null;

  const dirty = rules !== null && JSON.stringify(rules) !== saved;

  const problems = useMemo(() => {
    if (!rules) return [];
    const out: string[] = [];
    if (!rules.businessTypes.some((t) => t.active)) out.push('At least one business type has to be open for sign-up.');
    for (const t of rules.businessTypes.filter((x) => x.active)) {
      const oneOf = ID_FIELDS.filter((f) => t.fields[f] === 'oneOf');
      if (oneOf.length === 1) out.push(`${t.name}: "One of" with a single number works like Required.`);
    }
    return out;
  }, [rules]);

  function update(fn: (r: RegistrationRules) => void) {
    setNotice(null);
    setRules((r) => {
      if (!r) return r;
      const next = structuredClone(r);
      fn(next);
      return next;
    });
  }

  async function save() {
    if (!rules) return;
    setBusy(true);
    setError(null);
    try {
      const r = await companyAdminApi.saveRegistrationRules(rules);
      setRules(r);
      setSaved(JSON.stringify(r));
      setNotice('Saved. The next company to sign up gets these rules.');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (!window.confirm('Go back to the recommended rules? Your changes here will be lost.')) return;
    setBusy(true);
    try {
      const r = await companyAdminApi.resetRegistrationRules();
      setRules(r.rules);
      setSaved(JSON.stringify(r.rules));
      setNotice('Back to the recommended rules.');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not reset.');
    } finally {
      setBusy(false);
    }
  }

  function go(to: number) {
    setStep(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="console">
      <ConsoleHeader />

      <main className="console-main rr">
        <section className="console-hero">
          <div>
            <p className="eyebrow">
              <Link to="/platform/companies">Companies</Link> / Registration
            </p>
            <h1>The company sign-up form.</h1>
            <p className="console-lede">
              For each field: its name, whether it is asked, and how it is checked. Add your own fields to any part. Changes
              apply to the next sign-up.
            </p>
          </div>
          {mayEdit && rules && (
            <div className="rr-actions">
              <button type="button" className="btn" disabled={busy} onClick={() => void reset()}>
                Reset to recommended
              </button>
              <button type="button" className="btn btn-primary" disabled={busy || !dirty} onClick={() => void save()}>
                {busy ? 'Saving…' : dirty ? 'Save changes' : 'All saved'}
              </button>
            </div>
          )}
        </section>

        {error && <p className="notice notice-stop">{error}</p>}
        {notice && <p className="notice notice-pass">{notice}</p>}
        {problems.map((p) => (
          <p key={p} className="notice notice-warn">
            {p}
          </p>
        ))}
        {!mayEdit && rules && <p className="notice">You can read these rules. Only a super admin can change them.</p>}
        {!rules && !error && <p className="muted">Loading…</p>}

        {rules && previewRules && (
          <>
            <nav className="sfe-tabs" aria-label="Steps of the sign-up form">
              {STEPS.map((title, k) => {
                const n = rules.form.filter((f) => f.step === k && !f.hidden).length;
                return (
                  <button
                    key={title}
                    type="button"
                    className={`sfe-tab ${step === k ? 'is-on' : ''}`}
                    aria-current={step === k ? 'step' : undefined}
                    onClick={() => setStep(k)}
                  >
                    <span className="sfe-tab-num">{k + 1}</span>
                    <span>
                      <b>{title}</b>
                      <small>
                        {n} field{n === 1 ? '' : 's'}
                        
                      </small>
                    </span>
                  </button>
                );
              })}
            </nav>

            <fieldset className="rr-sections" disabled={!mayEdit}>
              <SignupFormEditor
                step={step}
                rules={rules}
                formats={formats}
                update={update}
                preview={previewRules}
                industries={industries}
                disabled={!mayEdit}
              />
            </fieldset>

            <div className="sfe-stepnav">
              {step > 0 ? (
                <button type="button" className="btn" onClick={() => go(step - 1)}>
                  ← {STEPS[step - 1]}
                </button>
              ) : (
                <span />
              )}
              {step < STEPS.length - 1 && (
                <button type="button" className="btn" onClick={() => go(step + 1)}>
                  {STEPS[step + 1]} →
                </button>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
