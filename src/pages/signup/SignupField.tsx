import { COMPANY_SIZES } from '../../components/CompanyFields';
import { ID_FIELDS, type IdLevel, type PublicRegistrationRules } from '../../api/registration';
import type { FormField } from '../../lib/signupForm';
import { Field, PasswordInput } from './parts';
import CityInput from './CityInput';

export const OTHER = '__other__';
const ORDER: Record<IdLevel, number> = { required: 0, oneOf: 1, optional: 2, hidden: 3 };

/** The numbers a kind of business is asked for, required ones first. */
export function asked(rules: PublicRegistrationRules | null, typeKey: string) {
  const type = rules?.businessTypes.find((t) => t.key === typeKey);
  if (!rules || !type) return [];
  return ID_FIELDS.filter((f) => type.fields[f] !== 'hidden')
    .sort((a, b) => ORDER[type.fields[a]] - ORDER[type.fields[b]])
    .map((f) => ({ key: f, level: type.fields[f], ...rules.fields[f] }));
}

export type Values = Record<string, string | boolean | undefined>;

/**
 * One field of the company sign-up form, drawn the way the person sees it.
 *
 * Used by the form itself and by the super admin's layout screen, so the two
 * cannot drift: what the admin arranges is what a company gets.
 */
export function SignupField({
  f,
  values,
  set,
  errors,
  rules,
  industries,
  preview,
}: {
  f: FormField;
  values: Values;
  set: (key: string, value: string | boolean) => void;
  errors: Record<string, string | undefined>;
  rules: PublicRegistrationRules | null;
  industries: { id: string; name: string }[];
  /** The admin's preview: drawn, not filled in. */
  preview?: boolean;
}) {
  const id = `co-${f.key}`;
  const v = (k: string) => (typeof values[k] === 'string' ? (values[k] as string) : '');
  const optional = !f.required && f.key !== 'terms';
  const common = { id, label: f.label, error: errors[f.key], hint: f.help || undefined, optional };
  const text = (props: Record<string, unknown> = {}) => (
    <input id={id} value={v(f.key)} placeholder={f.placeholder || undefined} disabled={preview} onChange={(e) => set(f.key, e.target.value)} {...props} />
  );

  if (f.builtIn) {
    switch (f.key) {
      case 'industryId':
        return (
          <>
            <Field {...common}>
              <select id={id} value={v('industryId')} disabled={preview} onChange={(e) => set('industryId', e.target.value)}>
                <option value="">Choose one</option>
                {industries.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
                <option value={OTHER}>Something else</option>
              </select>
            </Field>
            {v('industryId') === OTHER && (
              <Field id="co-industry-other" label="Your industry" error={errors.industryOther}>
                <input id="co-industry-other" value={v('industryOther')} onChange={(e) => set('industryOther', e.target.value)} />
              </Field>
            )}
          </>
        );
      case 'sizeBand':
        return (
          <Field {...common}>
            <select id={id} value={v('sizeBand')} disabled={preview} onChange={(e) => set('sizeBand', e.target.value)}>
              <option value="">Choose one</option>
              {COMPANY_SIZES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
        );
      case 'businessType':
        return (
          <Field {...common} hint={rules?.businessTypes.find((t) => t.key === v('businessType'))?.help || f.help || undefined}>
            <select id={id} value={v('businessType')} disabled={preview} onChange={(e) => set('businessType', e.target.value)}>
              <option value="">Choose one</option>
              {rules?.businessTypes.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
        );
      case 'city':
        return (
          <Field {...common}>
            <CityInput id={id} value={v('city')} disabled={preview} placeholder={f.placeholder || undefined} onChange={(x) => set('city', x)} />
          </Field>
        );
      case 'foundedYear':
        return <Field {...common}>{text({ inputMode: 'numeric', maxLength: 4 })}</Field>;
      case 'address':
        return (
          <Field {...common}>
            <textarea id={id} className="su-textarea" rows={2} value={v('address')} disabled={preview} placeholder={f.placeholder || undefined} onChange={(e) => set('address', e.target.value)} />
          </Field>
        );
      case 'email':
        return <Field {...common}>{text({ type: 'email', autoComplete: 'email' })}</Field>;
      case 'password':
        return (
          <Field {...common}>
            {preview ? <input id={id} type="password" disabled /> : <PasswordInput id={id} value={v('password')} onChange={(x) => set('password', x)} />}
          </Field>
        );
      case 'terms':
        return (
          <>
            <label className={`su-check ${errors.terms ? 'has-error' : ''}`} htmlFor={id}>
              <input id={id} type="checkbox" checked={values.terms === true} disabled={preview} onChange={(e) => set('terms', e.target.checked)} />
              <span>{f.label}</span>
            </label>
            {errors.terms && <p className="su-error">{errors.terms}</p>}
            {f.help && !errors.terms && <p className="su-hint">{f.help}</p>}
          </>
        );
      case 'registrationNumbers': {
        if (preview) {
          return (
            <div className="su-note su-note-dashed">
              <b>{f.label}</b>
              <br />
              {f.help || 'The numbers asked for depend on the kind of business chosen above.'}
            </div>
          );
        }
        const type = v('businessType');
        if (!type) return null;
        const fields = asked(rules, type);
        const oneOf = fields.filter((x) => x.level === 'oneOf');
        if (fields.length === 0)
          return <p className="su-note">No registration number is needed for this kind of business. The Apli.ai team will check your details with you.</p>;
        return (
          <>
            {oneOf.length > 1 && <p className="su-note">Give at least one of: {oneOf.map((x) => x.label).join(' or ')}.</p>}
            {fields.map((x) => (
              <Field key={x.key} id={`co-${x.key}`} label={x.label} error={errors[x.key]} optional={x.level === 'optional'} hint={`${x.help} It has ${x.shape}.`}>
                <input
                  id={`co-${x.key}`}
                  value={v(x.key)}
                  maxLength={80}
                  onChange={(e) => set(x.key, x.pattern ? e.target.value.toUpperCase() : e.target.value)}
                />
              </Field>
            ))}
          </>
        );
      }
      default:
        return <Field {...common}>{text()}</Field>;
    }
  }

  // A question the super admin added.
  switch (f.type) {
    case 'longText':
      return (
        <Field {...common}>
          <textarea id={id} className="su-textarea" rows={3} value={v(f.key)} disabled={preview} placeholder={f.placeholder || undefined} onChange={(e) => set(f.key, e.target.value)} />
        </Field>
      );
    case 'number':
      return <Field {...common}>{text({ inputMode: f.wholeNumber ? 'numeric' : 'decimal' })}</Field>;
    case 'select':
      return (
        <Field {...common}>
          <select id={id} value={v(f.key)} disabled={preview} onChange={(e) => set(f.key, e.target.value)}>
            <option value="">Choose one</option>
            {(f.options ?? []).map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </Field>
      );
    case 'yesNo':
      return (
        <Field {...common}>
          <div className="su-yesno" role="radiogroup" aria-label={f.label}>
            {['yes', 'no'].map((o) => (
              <label key={o}>
                <input type="radio" name={id} value={o} checked={v(f.key) === o} disabled={preview} onChange={() => set(f.key, o)} />
                {o === 'yes' ? 'Yes' : 'No'}
              </label>
            ))}
          </div>
        </Field>
      );
    case 'date':
      return <Field {...common}>{text({ type: 'date' })}</Field>;
    case 'url':
      return <Field {...common}>{text({ inputMode: 'url' })}</Field>;
    default:
      return <Field {...common}>{text()}</Field>;
  }
}
