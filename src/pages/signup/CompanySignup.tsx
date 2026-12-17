import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { ID_FIELDS, registrationApi, type PublicRegistrationRules } from '../../api/registration';
import type { FormField } from '../../lib/signupForm';
import { checkField, companyPayload, type Errors } from './companyForm';
import { Done, SignupFrame, Steps, fieldErrors } from './parts';
import { OTHER, SignupField, type Values } from './SignupField';

/**
 * A company asking to partner with Apli.ai.
 *
 * Companies are the paying side, and every one is checked by the Apli.ai
 * team before it can reach a single student. So this creates the account
 * and the company as "waiting to be verified", asks for the details that
 * check needs, and says plainly what happens next.
 *
 * The fields, their order, their wording and the questions beyond the core
 * ones are the super admin's (Companies -> Registration rules); this page
 * draws whatever that says, three steps:
 *
 *   1  Your company        2  Registration        3  You
 */

const STEPS = ['Your company', 'Registration', 'You'] as const;


export default function CompanySignup() {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  const [industries, setIndustries] = useState<{ id: string; name: string }[]>([]);
  const [rules, setRules] = useState<PublicRegistrationRules | null>(null);
  const [loadError, setLoadError] = useState(false);

  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    registrationApi
      .options()
      .then((r) => {
        setIndustries(r.industries);
        setRules(r.registration);
      })
      .catch(() => setLoadError(true));
  }, []);

  const set = (key: string, value: string | boolean) => setValues((m) => ({ ...m, [key]: value }));
  const str = (k: string) => (typeof values[k] === 'string' ? (values[k] as string).trim() : '');
  const fieldsOn = (at: number): FormField[] => (rules?.form ?? []).filter((f) => f.step === at);

  function check(at: number): Errors {
    const e: Errors = {};
    for (const f of fieldsOn(at)) checkField(f, e, values, rules);
    return e;
  }

  function go(to: number) {
    setDir(to > step ? 'fwd' : 'back');
    setStep(to);
  }

  /** Which step a field is on, to take the person back to a problem. */
  function stepOf(key: string): number | null {
    const k = (ID_FIELDS as readonly string[]).includes(key) ? 'registrationNumbers' : key === 'industryOther' ? 'industryId' : key;
    const f = rules?.form.find((x) => x.key === k);
    return f ? f.step : null;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e = check(step);
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    if (step < STEPS.length - 1) {
      go(step + 1);
      return;
    }
    if (saving || !rules) return;

    const payload = companyPayload(values, rules);
    setSaving(true);
    setFormError(null);
    try {
      await registrationApi.registerCompany({
        company: payload.company,
        contact: { fullName: str('fullName'), email: str('email'), password: String(values.password ?? '') },
        answers: payload.answers,
      });
      setDone(true);
    } catch (err) {
      setSaving(false);
      if (err instanceof ApiError) {
        const f = fieldErrors(err.fields);
        const byField = (err.details as { fields?: Record<string, string> } | undefined)?.fields;
        if (byField) Object.assign(f, byField);
        else if (err.code === 'CONFLICT') {
          if (/email/i.test(err.message)) f.email = err.message;
          else f.name = err.message;
        }
        setErrors(f);
        const at = Object.keys(f)
          .map(stepOf)
          .filter((x): x is number => x !== null)
          .sort()[0];
        if (at !== undefined && at !== step) go(at);
        setFormError(Object.keys(f).length ? null : err.message);
      } else {
        setFormError('Could not send your request. Check your connection and try again.');
      }
    }
  }

  const name = str('name');
  const email = str('email');

  return (
    <SignupFrame
      side={<CompanySide />}
      topRight={
        <>
          Already a partner? <Link to="/login">Sign in</Link>
        </>
      }
    >
      {done ? (
        <Done
          title="Thank you. We have your request."
          body={
            <>
              Our team checks every company before it can reach students. When {name || 'your company'} is verified, we will
              write to {email} and build your first work simulation with you.
            </>
          }
        >
          <Link to="/" className="su-btn su-btn-primary su-btn-lg">
            Back to the home page
          </Link>
        </Done>
      ) : (
        <form className="su-form" onSubmit={submit} noValidate>
          <div className="su-head">
            <p className="su-eyebrow">For companies</p>
            <h1>Partner with Apli.ai</h1>
          </div>

          <Steps steps={STEPS} at={step} />

          {formError && (
            <p className="su-alert" role="alert">
              {formError}
            </p>
          )}
          {loadError && (
            <p className="su-alert" role="alert">
              The form could not load. Check your connection and refresh the page.
            </p>
          )}
          {!rules && !loadError && <p className="su-note">Loading…</p>}

          {rules && (
            <div className={`su-step is-${dir}`} key={step}>
              {step === 1 && <p className="su-note">Our team uses these to check your company is real before it goes live.</p>}
              {fieldsOn(step).map((f) => (
                <SignupField key={f.key} f={f} values={values} set={set} errors={errors} rules={rules} industries={industries} />
              ))}
            </div>
          )}

          <div className="su-actions">
            {step > 0 && (
              <button type="button" className="su-btn su-btn-ghost" onClick={() => go(step - 1)} disabled={saving}>
                Back
              </button>
            )}
            <button type="submit" className="su-btn su-btn-primary" disabled={saving || !rules}>
              {step < STEPS.length - 1 ? 'Continue' : saving ? 'Sending…' : 'Send request'}
            </button>
          </div>

          <p className="su-foot">
            A student? <Link to="/register/student">Join free</Link> · A university or college?{' '}
            <Link to="/register/institution">Partner with us</Link>
          </p>
        </form>
      )}
    </SignupFrame>
  );
}

/** The dark half: what a partner company gets, as its own dashboard would show it. */
function CompanySide() {
  return (
    <>
      <div className="su-scene">
        <div className="su-mini su-dash">
          <div>
            <b>Software Engineering</b>
            <i>Your simulation · sample</i>
          </div>
          <div className="su-dash-stats">
            {[
              ['128', 'started'],
              ['64', 'finished'],
              ['41', 'shared with you'],
            ].map(([n, l], i) => (
              <span key={l} style={{ '--i': i } as CSSProperties}>
                <b>{n}</b>
                <i>{l}</i>
              </span>
            ))}
          </div>
          {['B.E. Computer · 2026', 'B.Sc Data Science · 2027'].map((c, i) => (
            <span key={c} className="su-dash-row" style={{ '--i': i + 3 } as CSSProperties}>
              <span className="su-tile is-violet">{['AK', 'RP'][i]}</span>
              <span>
                <b>Sample Student</b>
                <i>{c}</i>
              </span>
              <em>Invite</em>
            </span>
          ))}
        </div>
      </div>
      <h2>Meet students who have already done the work</h2>
      <p>We build your simulation with you. You see who finished it and chose to share, and invite them to apply.</p>
      <p className="su-sample">Sample numbers from the demo.</p>
    </>
  );
}
