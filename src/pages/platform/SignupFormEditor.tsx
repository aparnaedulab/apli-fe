import { Fragment, useState, type ReactNode } from 'react';
import type { RegistrationRules } from '../../api/admin';
import { ID_FIELDS, type IdField, type IdLevel, type PublicRegistrationRules } from '../../api/registration';
import { CORE, FIELD_TYPES, PRESETS, PRESET_LABEL, TYPE_LABEL, type FieldType, type FormField, type Preset } from '../../lib/signupForm';
import { SignupField } from '../signup/SignupField';

export const STEPS = ['Your company', 'Registration', 'You'];

export const SHORT: Record<IdField, string> = {
  gstin: 'GSTIN',
  cin: 'CIN',
  llpin: 'LLPIN',
  pan: 'PAN',
  udyam: 'Udyam',
  registrationNo: 'Reg. no.',
  foreignRegNo: 'Foreign reg.',
};

const LEVELS: { value: IdLevel; label: string }[] = [
  { value: 'required', label: 'Required' },
  { value: 'oneOf', label: 'One of' },
  { value: 'optional', label: 'Optional' },
  { value: 'hidden', label: 'Off' },
];

/** What a built-in field checks, in a few words. */
const FIXED: Record<string, string> = {
  name: 'At least 2 characters, not already registered',
  industryId: 'From the industry list',
  sizeBand: 'From the size list',
  website: 'A web address',
  city: 'Up to 120 characters',
  legalName: 'At least 2 characters',
  foundedYear: 'A year, 1800 to now',
  address: 'At least 5 characters',
  fullName: 'At least 2 characters',
  password: 'At least 10 characters',
  terms: 'Must be ticked',
};

const slug = (s: string, keep = 36) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^([0-9])/, 't_$1')
    .slice(0, keep) || 'item';

const num = (v: string) => (v.trim() === '' || Number.isNaN(Number(v)) ? undefined : Number(v));

type Formats = Record<string, { shape: string; hasPattern: boolean }>;
type Update = (fn: (r: RegistrationRules) => void) => void;
type Ask = 'required' | 'optional' | 'hidden';

/**
 * One step of the sign-up form as a list: a row per field, and in each row
 * what it is called, whether it is asked, and how it is checked. "More" opens
 * the rest (help text, choices, ranges). The step as a company sees it is
 * drawn beside the list and follows every change.
 *
 * The registration numbers are rows of their own on the Registration step:
 * each one Required, Optional or Off for everyone, or set per kind of business.
 */
export default function SignupFormEditor({
  step,
  rules,
  formats,
  update,
  preview,
  industries,
  disabled,
}: {
  step: number;
  rules: RegistrationRules;
  formats: Formats;
  update: Update;
  preview: PublicRegistrationRules;
  industries: { id: string; name: string }[];
  disabled: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const form = rules.form;
  const fields = form.filter((f) => f.step === step);
  const setForm = (next: FormField[]) => update((r) => (r.form = next));
  const patch = (key: string, p: Partial<FormField>) => setForm(form.map((f) => (f.key === key ? { ...f, ...p } : f)));
  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));

  function move(key: string, dir: -1 | 1) {
    const i = form.findIndex((f) => f.key === key);
    let j = i + dir;
    while (j >= 0 && j < form.length && form[j]!.step !== step) j += dir;
    if (j < 0 || j >= form.length) return;
    const next = [...form];
    [next[i], next[j]] = [next[j]!, next[i]!];
    setForm(next);
  }

  function toStep(key: string, to: number) {
    const f = form.find((x) => x.key === key)!;
    const rest = form.filter((x) => x.key !== key);
    let at = 0;
    rest.forEach((x, i) => {
      if (x.step <= to) at = i + 1;
    });
    rest.splice(at, 0, { ...f, step: to });
    setOpen(null);
    setForm(rest);
  }

  function add() {
    let key = 'q_new_field';
    let n = 2;
    while (form.some((f) => f.key === key)) key = `q_new_field_${n++}`;
    let at = -1;
    form.forEach((f, i) => {
      if (f.step <= step) at = i;
    });
    const next = [...form];
    next.splice(at + 1, 0, { key, step, builtIn: false, label: 'New field', help: '', placeholder: '', required: false, hidden: false, type: 'text' });
    setForm(next);
    setOpen(`q-${fields.length}`);
  }

  /** A question's key follows its label, so answers read sensibly in the review. */
  function relabel(f: FormField, label: string) {
    if (f.builtIn) return patch(f.key, { label });
    let key = `q_${slug(label)}`;
    let n = 2;
    while (form.some((x) => x.key === key && x.key !== f.key)) key = `q_${slug(label, 33)}_${n++}`;
    setForm(form.map((x) => (x.key === f.key ? { ...x, label, key } : x)));
  }

  const askOf = (f: FormField): Ask => (f.hidden ? 'hidden' : f.required ? 'required' : 'optional');
  const setAsk = (f: FormField, a: Ask) => patch(f.key, { hidden: a === 'hidden', required: a === 'required' });

  /** The validation choice for a field, as one dropdown where there is a choice. */
  function validation(f: FormField): ReactNode {
    if (f.key === 'email')
      return (
        <select className="sfe-sel" aria-label="Email validation" value={rules.blockFreeMail ? 'work' : 'any'} onChange={(e) => update((r) => (r.blockFreeMail = e.target.value === 'work'))}>
          <option value="work">Work email only (no Gmail, Yahoo…)</option>
          <option value="any">Any valid email</option>
        </select>
      );
    if (f.key === 'businessType') {
      const on = rules.businessTypes.filter((t) => t.active).length;
      return <span className="sfe-fixed">{on} kinds offered</span>;
    }
    if (f.builtIn) return <span className="sfe-fixed">{FIXED[f.key] ?? ''}</span>;
    switch (f.type ?? 'text') {
      case 'text':
      case 'longText':
        return (
          <select className="sfe-sel" aria-label={`${f.label} validation`} value={f.preset ?? 'none'} onChange={(e) => patch(f.key, { preset: e.target.value as Preset })}>
            {PRESETS.map((p) => (
              <option key={p} value={p}>
                {PRESET_LABEL[p]}
              </option>
            ))}
          </select>
        );
      case 'number':
        return (
          <select className="sfe-sel" aria-label={`${f.label} validation`} value={f.wholeNumber ? 'whole' : 'any'} onChange={(e) => patch(f.key, { wholeNumber: e.target.value === 'whole' })}>
            <option value="any">Any number</option>
            <option value="whole">Whole numbers only</option>
          </select>
        );
      case 'date':
        return (
          <select className="sfe-sel" aria-label={`${f.label} validation`} value={f.notFuture ? 'past' : 'any'} onChange={(e) => patch(f.key, { notFuture: e.target.value === 'past' })}>
            <option value="any">Any date</option>
            <option value="past">Not in the future</option>
          </select>
        );
      case 'select':
        return <span className="sfe-fixed">One of {(f.options ?? []).length} choices</span>;
      case 'url':
        return <span className="sfe-fixed">A web address</span>;
      default:
        return <span className="sfe-fixed">Yes or No</span>;
    }
  }

  function numberValidation(n: IdField): ReactNode {
    const cfg = rules.fields[n];
    if (!formats[n]?.hasPattern) return <span className="sfe-fixed">Free text</span>;
    const value = !cfg.formatCheck ? 'none' : n === 'gstin' && cfg.checkDigit ? 'digit' : 'format';
    return (
      <select
        className="sfe-sel"
        aria-label={`${SHORT[n]} validation`}
        value={value}
        onChange={(e) =>
          update((r) => {
            r.fields[n].formatCheck = e.target.value !== 'none';
            if (n === 'gstin') r.fields[n].checkDigit = e.target.value === 'digit';
          })
        }
      >
        {n === 'gstin' && <option value="digit">GSTIN format + check digit</option>}
        <option value="format">{SHORT[n]} format{n === 'gstin' ? ' only' : ''}</option>
        <option value="none">No format check</option>
      </select>
    );
  }

  return (
    <div className="sfe-layout">
      <div className="sfe-list">
        <div className="sfe-head" aria-hidden="true">
          <span />
          <span>Field name</span>
          <span>Asked</span>
          <span>Validation</span>
          <span />
        </div>

        {fields.map((f, i) => {
          const id = f.builtIn ? f.key : `q-${i}`;
          const core = f.builtIn && CORE.has(f.key);
          const isOpen = open === id;
          const order = !disabled ? (
            <span className="sfe-order">
              <button type="button" aria-label={`Move ${f.label} up`} disabled={i === 0} onClick={() => move(f.key, -1)}>
                ↑
              </button>
              <button type="button" aria-label={`Move ${f.label} down`} disabled={i === fields.length - 1} onClick={() => move(f.key, 1)}>
                ↓
              </button>
            </span>
          ) : (
            <span />
          );

          if (f.key === 'registrationNumbers') {
            return (
              <div key={id} className="sfe-group">
                <div className="sfe-group-head">
                  {order}
                  <b>Registration numbers</b>
                  <small>“By kind” means it depends on the kind of business chosen above.</small>
                </div>
                {ID_FIELDS.map((n) => {
                  const cfg = rules.fields[n];
                  const nid = `n-${n}`;
                  const nOpen = open === nid;
                  const ask = cfg.ask ?? 'byType';
                  return (
                    <Fragment key={n}>
                      <div className={`sfe-row is-sub ${ask === 'hidden' ? 'is-off' : ''} ${nOpen ? 'is-open' : ''}`}>
                        <span className="sfe-tag">{SHORT[n]}</span>
                        <input className="sfe-name" aria-label={`${SHORT[n]} label`} value={cfg.label} maxLength={60} onChange={(e) => update((r) => (r.fields[n].label = e.target.value))} />
                        <Segmented
                          label={`${SHORT[n]} asked`}
                          value={ask}
                          options={[
                            ['required', 'Required'],
                            ['optional', 'Optional'],
                            ['hidden', 'Off'],
                            ['byType', 'By kind'],
                          ]}
                          onChange={(v) => {
                            update((r) => (r.fields[n].ask = v as typeof ask));
                            if (v === 'byType') setOpen(nid);
                          }}
                        />
                        {numberValidation(n)}
                        <button type="button" className="sfe-more" aria-expanded={nOpen} onClick={() => toggle(nid)}>
                          {nOpen ? 'Less' : 'More'}
                        </button>
                      </div>
                      {nOpen && (
                        <div className="sfe-panel">
                          <div className="sfe-grid">
                            <Field label="Help under it">
                              <input className="input" value={cfg.help} maxLength={300} onChange={(e) => update((r) => (r.fields[n].help = e.target.value))} />
                            </Field>
                            <div className="sfe-checks">
                              <Toggle on={cfg.unique} onChange={(v) => update((r) => (r.fields[n].unique = v))}>
                                Only one company may use a number
                              </Toggle>
                              {n === 'gstin' && (
                                <Toggle on={rules.matchPanAcrossGstins} onChange={(v) => update((r) => (r.matchPanAcrossGstins = v))}>
                                  Same PAN in another state’s GSTIN counts as taken
                                </Toggle>
                              )}
                            </div>
                          </div>
                          {formats[n]?.hasPattern && <p className="sfe-note">Format: {formats[n]!.shape}.</p>}
                          {ask === 'byType' ? (
                            <div className="sfe-bykind">
                              <p className="sfe-note">Asked for each kind of business. “One of” means at least one of the numbers marked so.</p>
                              <div className="sfe-bykind-grid">
                                {rules.businessTypes
                                  .filter((t) => t.active)
                                  .map((t) => {
                                    const k = rules.businessTypes.findIndex((x) => x.key === t.key);
                                    return (
                                      <label key={t.key} className="sfe-kindlevel">
                                        <span>{t.name}</span>
                                        <select
                                          className={`sfe-sel is-${t.fields[n]}`}
                                          value={t.fields[n]}
                                          onChange={(e) => update((r) => (r.businessTypes[k]!.fields[n] = e.target.value as IdLevel))}
                                        >
                                          {LEVELS.map((l) => (
                                            <option key={l.value} value={l.value}>
                                              {l.label}
                                            </option>
                                          ))}
                                        </select>
                                      </label>
                                    );
                                  })}
                              </div>
                            </div>
                          ) : (
                            <p className="sfe-note">The same for every kind of business. Choose “By kind” to set it per kind.</p>
                          )}
                        </div>
                      )}
                    </Fragment>
                  );
                })}
              </div>
            );
          }

          return (
            <Fragment key={id}>
              <div className={`sfe-row ${f.hidden ? 'is-off' : ''} ${isOpen ? 'is-open' : ''}`}>
                {order}
                <input className="sfe-name" aria-label="Field name" value={f.label} maxLength={200} onChange={(e) => relabel(f, e.target.value)} />
                {core ? (
                  <span className="sfe-locked" title="Sign-up needs this field">
                    Always required
                  </span>
                ) : (
                  <Segmented
                    label={`${f.label} asked`}
                    value={askOf(f)}
                    options={[
                      ['required', 'Required'],
                      ['optional', 'Optional'],
                      ['hidden', 'Off'],
                    ]}
                    onChange={(v) => setAsk(f, v as Ask)}
                  />
                )}
                {validation(f)}
                <button type="button" className="sfe-more" aria-expanded={isOpen} onClick={() => toggle(id)}>
                  {isOpen ? 'Less' : 'More'}
                </button>
              </div>

              {isOpen && (
                <div className="sfe-panel">
                  <div className="sfe-grid">
                    <Field label="Help under it">
                      <input className="input" value={f.help} maxLength={300} placeholder="None" onChange={(e) => patch(f.key, { help: e.target.value })} />
                    </Field>
                    {!['terms', 'industryId', 'sizeBand', 'businessType', 'password'].includes(f.key) && f.type !== 'select' && f.type !== 'yesNo' && (
                      <Field label="Placeholder">
                        <input className="input" value={f.placeholder} maxLength={80} placeholder="None" onChange={(e) => patch(f.key, { placeholder: e.target.value })} />
                      </Field>
                    )}
                  </div>

                  {!f.builtIn && (
                    <>
                      <div className="sfe-grid">
                        <Field label="Answer type">
                          <select className="input" value={f.type ?? 'text'} onChange={(e) => patch(f.key, { type: e.target.value as FieldType })}>
                            {FIELD_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {TYPE_LABEL[t]}
                              </option>
                            ))}
                          </select>
                        </Field>
                        <Field label="Part of the form">
                          <select className="input" value={f.step} onChange={(e) => toStep(f.key, Number(e.target.value))}>
                            {STEPS.map((s, k) => (
                              <option key={s} value={k}>
                                {k + 1}. {s}
                              </option>
                            ))}
                          </select>
                        </Field>
                      </div>
                      <MoreChecks f={f} onPatch={(p) => patch(f.key, p)} />
                      {!disabled && (
                        <button
                          type="button"
                          className="sfe-remove"
                          onClick={() => {
                            setOpen(null);
                            setForm(form.filter((x) => x.key !== f.key));
                          }}
                        >
                          Delete this field
                        </button>
                      )}
                    </>
                  )}

                  {f.key === 'businessType' && <Kinds rules={rules} update={update} />}
                  {core && <p className="sfe-note">Sign-up needs this field, so it is always asked. You can rename it.</p>}
                </div>
              )}
            </Fragment>
          );
        })}

        {!disabled && (
          <button type="button" className="sfe-add" onClick={add}>
            + Add a field to “{STEPS[step]}”
          </button>
        )}
      </div>

      <aside className="sfe-preview" aria-label="Preview">
        <p className="sfe-preview-title">
          What companies see · <b>{STEPS[step]}</b>
        </p>
        <div className="su sfe-su">
          {preview.form
            .filter((f) => f.step === step && !f.hidden)
            .map((f) =>
              f.key === 'registrationNumbers' ? (
                <NumbersPreview key={f.key} rules={preview} />
              ) : (
                <SignupField key={f.key} f={f} values={{}} set={() => undefined} errors={{}} rules={preview} industries={industries} preview />
              ),
            )}
        </div>
      </aside>
    </div>
  );
}

function Segmented({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="sfe-seg" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className={`is-${v} ${value === v ? 'is-on' : ''}`} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="sfe-in">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="sfe-toggle">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className="sfe-track" aria-hidden="true" />
      <span>{children}</span>
    </label>
  );
}

/** The rest of an added field's checks: lengths, ranges, choices. */
function MoreChecks({ f, onPatch }: { f: FormField; onPatch: (p: Partial<FormField>) => void }) {
  const [options, setOptions] = useState((f.options ?? []).join('\n'));
  const type = f.type ?? 'text';
  if (type === 'text' || type === 'longText')
    return (
      <div className="sfe-grid">
        <Field label="Shortest answer">
          <input className="input" inputMode="numeric" value={f.minLength ?? ''} placeholder="0" onChange={(e) => onPatch({ minLength: num(e.target.value) })} />
        </Field>
        <Field label="Longest answer">
          <input className="input" inputMode="numeric" value={f.maxLength ?? ''} placeholder={type === 'longText' ? '2000' : '200'} onChange={(e) => onPatch({ maxLength: num(e.target.value) })} />
        </Field>
      </div>
    );
  if (type === 'number')
    return (
      <div className="sfe-grid">
        <Field label="Smallest">
          <input className="input" value={f.min ?? ''} placeholder="Any" onChange={(e) => onPatch({ min: num(e.target.value) })} />
        </Field>
        <Field label="Largest">
          <input className="input" value={f.max ?? ''} placeholder="Any" onChange={(e) => onPatch({ max: num(e.target.value) })} />
        </Field>
      </div>
    );
  if (type === 'select')
    return (
      <Field label="Choices, one per line (at least two)">
        <textarea
          className="input"
          rows={3}
          value={options}
          onChange={(e) => {
            setOptions(e.target.value);
            onPatch({ options: e.target.value.split('\n').map((o) => o.trim()).filter(Boolean) });
          }}
        />
      </Field>
    );
  return null;
}

/** The registration numbers as a company of one kind would see them. */
function NumbersPreview({ rules }: { rules: PublicRegistrationRules }) {
  const [kind, setKind] = useState(rules.businessTypes[0]?.key ?? '');
  const f: FormField = { key: 'registrationNumbers', step: 1, builtIn: true, label: '', help: '', placeholder: '', required: true };
  return (
    <div className="sfe-numprev">
      <label className="sfe-as">
        <span>Numbers shown for</span>
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          {rules.businessTypes.map((t) => (
            <option key={t.key} value={t.key}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <div className="sfe-still">
        <SignupField f={f} values={{ businessType: kind }} set={() => undefined} errors={{}} rules={rules} industries={[]} />
      </div>
    </div>
  );
}

/** The kinds of business a company chooses from. */
function Kinds({ rules, update }: { rules: RegistrationRules; update: Update }) {
  const [name, setName] = useState('');
  function add() {
    const n = name.trim();
    if (n.length < 2) return;
    let key = slug(n, 40);
    let k = 2;
    while (rules.businessTypes.some((t) => t.key === key)) key = `${slug(n)}_${k++}`;
    update((r) =>
      r.businessTypes.push({
        key,
        name: n,
        help: '',
        active: true,
        fields: Object.fromEntries(ID_FIELDS.map((f) => [f, f === 'gstin' ? 'optional' : 'hidden'])) as Record<IdField, IdLevel>,
      }),
    );
    setName('');
  }
  return (
    <div className="sfe-kinds">
      <p className="sfe-note">Kinds in the list. Untick one to stop offering it; companies that chose it keep it.</p>
      {rules.businessTypes.map((t, i) => (
        <div key={t.key} className={`sfe-kind ${t.active ? '' : 'is-off'}`}>
          <input type="checkbox" aria-label={`Offer ${t.name}`} checked={t.active} onChange={(e) => update((r) => (r.businessTypes[i]!.active = e.target.checked))} />
          <input className="input" value={t.name} maxLength={80} aria-label="Name" onChange={(e) => update((r) => (r.businessTypes[i]!.name = e.target.value))} />
          <input
            className="input"
            value={t.help}
            maxLength={300}
            aria-label={`Help for ${t.name}`}
            placeholder="Help when chosen"
            onChange={(e) => update((r) => (r.businessTypes[i]!.help = e.target.value))}
          />
        </div>
      ))}
      <div className="sfe-kind is-new">
        <span />
        <input
          className="input"
          value={name}
          maxLength={80}
          placeholder="Add a kind, e.g. Co-operative society"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="btn" disabled={name.trim().length < 2} onClick={add}>
          Add
        </button>
      </div>
    </div>
  );
}
