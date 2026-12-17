/**
 * The company sign-up form as the super admin laid it out, and the checks the
 * form runs as the person types. The server makes the same checks and is the
 * authority; these are so a mistake shows before "Continue", not after.
 */

export const FIELD_TYPES = ['text', 'longText', 'number', 'select', 'yesNo', 'url', 'date'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
export const PRESETS = ['none', 'letters', 'digits', 'alphanumeric', 'pincode'] as const;
export type Preset = (typeof PRESETS)[number];

export const TYPE_LABEL: Record<FieldType, string> = {
  text: 'Short text',
  longText: 'Long text',
  number: 'Number',
  select: 'Dropdown',
  yesNo: 'Yes / No',
  url: 'Web link',
  date: 'Date',
};

export const PRESET_LABEL: Record<Preset, string> = {
  none: 'Anything',
  letters: 'Letters only',
  digits: 'Digits only',
  alphanumeric: 'Letters and digits',
  pincode: 'PIN code (6 digits)',
};

export interface FormField {
  key: string;
  step: number;
  builtIn: boolean;
  label: string;
  help: string;
  placeholder: string;
  required: boolean;
  hidden?: boolean;
  type?: FieldType;
  options?: string[];
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  wholeNumber?: boolean;
  preset?: Preset;
  notFuture?: boolean;
}

/** Built-in fields the form cannot work without: reworded, never removed. */
export const CORE = new Set(['name', 'legalName', 'businessType', 'registrationNumbers', 'fullName', 'email', 'password', 'terms']);

/** What kind of input each built-in field is, for the admin's list. */
export const BUILT_IN_KIND: Record<string, string> = {
  name: 'Short text',
  industryId: 'Dropdown (industry list)',
  sizeBand: 'Dropdown (size bands)',
  website: 'Web link',
  city: 'Short text',
  legalName: 'Short text',
  businessType: 'Dropdown (kinds of business)',
  foundedYear: 'Year',
  registrationNumbers: 'Depends on the kind of business',
  address: 'Long text',
  fullName: 'Short text',
  email: 'Email',
  password: 'Password',
  terms: 'Tick box',
};

const PRESET_RULE: Record<Exclude<Preset, 'none'>, { re: RegExp; says: string }> = {
  letters: { re: /^[\p{L} .'-]+$/u, says: 'Use letters only.' },
  digits: { re: /^[0-9]+$/, says: 'Use digits only.' },
  alphanumeric: { re: /^[A-Za-z0-9 ]+$/, says: 'Use letters and digits only.' },
  pincode: { re: /^[1-9][0-9]{5}$/, says: 'Enter a six-digit PIN code.' },
};

const blank = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

/** One answer to an added question: what is wrong with it, if anything. */
export function answerError(f: FormField, raw: unknown): string | null {
  if (blank(raw)) return f.required ? `Answer "${f.label}".` : null;
  const v = String(raw).trim();
  switch (f.type) {
    case 'number': {
      const n = Number(v);
      if (!Number.isFinite(n)) return `"${f.label}" takes a number.`;
      if (f.wholeNumber && !Number.isInteger(n)) return `"${f.label}" takes a whole number.`;
      if (f.min !== undefined && n < f.min) return `"${f.label}" is at least ${f.min}.`;
      if (f.max !== undefined && n > f.max) return `"${f.label}" is at most ${f.max}.`;
      return null;
    }
    case 'yesNo':
      return v === 'yes' || v === 'no' ? null : `Answer "${f.label}" with yes or no.`;
    case 'select':
      return (f.options ?? []).includes(v) ? null : `Choose one of the options for "${f.label}".`;
    case 'url':
      return /^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(v) ? null : `"${f.label}" takes a web address.`;
    case 'date': {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return `"${f.label}" takes a date.`;
      if (f.notFuture && new Date(`${v}T00:00:00Z`).getTime() > Date.now()) return `"${f.label}" cannot be in the future.`;
      return null;
    }
    default: {
      const max = f.maxLength ?? (f.type === 'longText' ? 2000 : 200);
      if (f.minLength !== undefined && v.length < f.minLength) return `"${f.label}" needs at least ${f.minLength} characters.`;
      if (v.length > max) return `Keep "${f.label}" to ${max} characters.`;
      const preset = f.preset && f.preset !== 'none' ? PRESET_RULE[f.preset] : null;
      if (preset && !preset.re.test(v)) return `"${f.label}": ${preset.says}`;
      return null;
    }
  }
}

/** The validation on a field, in a few words, for the admin's list. */
export function validationSummary(f: FormField): string {
  if (f.builtIn) {
    const fixed: Record<string, string> = {
      name: 'At least 2 characters; must not already be registered',
      email: 'A valid email; personal mailboxes refused if that check is on',
      password: 'At least 10 characters',
      terms: 'Must be ticked',
      foundedYear: 'A year between 1800 and this year',
      address: 'At least 5 characters',
      website: 'A web address',
      registrationNumbers: 'Formats and checks set under "Registration numbers"',
      businessType: 'One of the open kinds of business',
    };
    return fixed[f.key] ?? '';
  }
  const parts: string[] = [];
  if (f.type === 'number') {
    if (f.wholeNumber) parts.push('whole number');
    if (f.min !== undefined) parts.push(`at least ${f.min}`);
    if (f.max !== undefined) parts.push(`at most ${f.max}`);
  }
  if (f.type === 'text' || f.type === 'longText') {
    if (f.preset && f.preset !== 'none') parts.push(PRESET_LABEL[f.preset].toLowerCase());
    if (f.minLength) parts.push(`${f.minLength}+ characters`);
    parts.push(`up to ${f.maxLength ?? (f.type === 'longText' ? 2000 : 200)} characters`);
  }
  if (f.type === 'select') parts.push(`${(f.options ?? []).length} choices`);
  if (f.type === 'date' && f.notFuture) parts.push('not in the future');
  if (f.type === 'url') parts.push('a web address');
  return parts.join(', ');
}
