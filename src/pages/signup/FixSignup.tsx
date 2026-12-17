import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { signupReviewApi, type SignupReview } from '../../api/registration';
import { useAuth } from '../../auth/AuthContext';
import { Done, Field, SignupFrame, fieldErrors } from './parts';
import { OTHER, SignupField, type Values } from './SignupField';
import { checkField, companyPayload, type Errors } from './companyForm';

/**
 * Apli.ai put this company on hold: it needs something fixed before it can
 * be verified. This is the only page the company can reach until it sends
 * its sign-up again. It shows what Apli.ai asked, the company's details as
 * they were sent - the same fields the sign-up form asks for today - and a
 * line back to the reviewer.
 */
export default function FixSignup() {
  const { user, refresh, logout } = useAuth();
  const navigate = useNavigate();
  const [review, setReview] = useState<SignupReview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Errors>({});
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState<string[] | null>(null);

  useEffect(() => {
    signupReviewApi
      .get()
      .then((r) => {
        setReview(r);
        setValues(toValues(r));
      })
      .catch((e) => setLoadError(e instanceof ApiError ? e.message : 'Could not load your sign-up.'));
  }, []);

  const set = (key: string, value: string | boolean) => setValues((m) => ({ ...m, [key]: value }));
  const rules = review?.registration ?? null;
  // The company and registration steps; the account step (name, email,
  // password) is not part of the review.
  const fields = (rules?.form ?? []).filter((f) => f.step < 2);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!rules || saving) return;
    const e: Errors = {};
    for (const f of fields) checkField(f, e, values, rules);
    setErrors(e);
    if (Object.keys(e).length) {
      setFormError('Some details need fixing. They are marked below.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const out = await signupReviewApi.resend({ ...companyPayload(values, rules), note: note.trim() || undefined });
      setSent(out.changed);
      await refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        const f = fieldErrors(err.fields);
        const byField = (err.details as { fields?: Record<string, string> } | undefined)?.fields;
        if (byField) Object.assign(f, byField);
        setErrors(f);
        setFormError(err.message);
      } else {
        setFormError('Could not send it. Check your connection and try again.');
      }
    } finally {
      setSaving(false);
    }
  }

  const topRight = (
    <>
      Signed in as {user?.email}.{' '}
      <button type="button" className="link-btn" onClick={() => void logout().then(() => navigate('/login'))}>
        Sign out
      </button>
    </>
  );

  if (sent) {
    return (
      <SignupFrame side={<Side />} topRight={topRight}>
        <Done
          title="Sent. Apli.ai will look at it again."
          body={
            <>
              {sent.length ? `You changed: ${sent.join(', ')}. ` : ''}
              Your sign-up is back in the review queue. We will email everyone at your company when it is decided.
              Until then you cannot sign in.
            </>
          }
        >
          <button type="button" className="su-btn su-btn-primary su-btn-lg" onClick={() => void logout().then(() => navigate('/login'))}>
            Done
          </button>
        </Done>
      </SignupFrame>
    );
  }

  return (
    <SignupFrame side={<Side />} topRight={topRight}>
      <form className="su-form" onSubmit={submit} noValidate>
        <div className="su-head">
          <p className="su-eyebrow">Your sign-up is on hold</p>
          <h1>Fix your sign-up</h1>
        </div>

        {loadError && (
          <p className="su-alert" role="alert">
            {loadError}
          </p>
        )}
        {!review && !loadError && <p className="su-note">Loading…</p>}

        {review && review.status !== 'ON_HOLD' && (
          <p className="su-note">Your sign-up is not on hold any more, so there is nothing to fix here.</p>
        )}

        {review && review.status === 'ON_HOLD' && rules && (
          <>
            <section className="fx-message" aria-label="Message from Apli.ai">
              <p className="fx-from">Apli.ai asked:</p>
              <p className="fx-text">{review.message ?? 'Check your details and send them again.'}</p>
              <p className="fx-hint">Change what it asks for below, then send it back. Everything else can stay as it is.</p>
            </section>

            {formError && (
              <p className="su-alert" role="alert">
                {formError}
              </p>
            )}

            <h2 className="fx-h">Your company</h2>
            {fields
              .filter((f) => f.step === 0)
              .map((f) => (
                <SignupField key={f.key} f={f} values={values} set={set} errors={errors} rules={rules} industries={review.industries} />
              ))}

            <h2 className="fx-h">Registration</h2>
            {fields
              .filter((f) => f.step === 1)
              .map((f) => (
                <SignupField key={f.key} f={f} values={values} set={set} errors={errors} rules={rules} industries={review.industries} />
              ))}

            <Field id="fx-note" label="A note to Apli.ai" optional hint="What you changed, or anything the reviewer should know.">
              <textarea id="fx-note" className="su-textarea" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>

            {review.log.length > 0 && (
              <details className="fx-history">
                <summary>History ({review.log.length})</summary>
                <ol>
                  {[...review.log].reverse().map((e, i) => (
                    <li key={`${e.at}-${i}`}>
                      <strong>
                        {e.kind === 'resubmitted'
                          ? 'You sent it again'
                          : e.status === 'ON_HOLD'
                            ? 'Put on hold'
                            : e.status === 'VERIFIED'
                              ? 'Verified'
                              : e.status === 'REJECTED'
                                ? 'Not approved'
                                : 'Suspended'}
                      </strong>{' '}
                      <span className="su-note">{new Date(e.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                      {e.message && <p>“{e.message}”</p>}
                    </li>
                  ))}
                </ol>
              </details>
            )}

            <div className="su-actions">
              <button type="submit" className="su-btn su-btn-primary" disabled={saving}>
                {saving ? 'Sending…' : 'Send for review again'}
              </button>
            </div>
          </>
        )}
      </form>
    </SignupFrame>
  );
}

/** The stored details, as the form's text values. */
function toValues(r: SignupReview): Values {
  const out: Values = {};
  for (const [k, v] of Object.entries(r.values)) if (v !== null && v !== undefined) out[k] = String(v);
  if (!r.values.industryId && r.values.industryOther) out.industryId = OTHER;
  for (const [k, v] of Object.entries(r.answers)) {
    if (v === null || v === undefined) continue;
    out[k] = typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v);
  }
  return out;
}

function Side() {
  return (
    <div className="fx-side">
      <h2>Almost there</h2>
      <ol>
        <li>Read what Apli.ai asked.</li>
        <li>Fix those details.</li>
        <li>Send it back. A reviewer looks again, and everyone at your company gets an email with the answer.</li>
      </ol>
    </div>
  );
}
