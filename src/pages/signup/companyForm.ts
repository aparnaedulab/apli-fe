import type { CompanySize } from '../../api/company';
import type { PublicRegistrationRules } from '../../api/registration';
import { gstinChecksumOk, isFreeMail } from '../../lib/companyIds';
import { answerError, type FormField } from '../../lib/signupForm';
import { OTHER, asked, type Values } from './SignupField';

/**
 * The company sign-up form's checks and the payload it sends, shared by the
 * sign-up page and the page where a company on hold fixes its details - so
 * the two can never ask for, or accept, different things.
 */

export type Errors = Record<string, string | undefined>;

/** Adds this field's problems, if any, to `e`. */
export function checkField(f: FormField, e: Errors, values: Values, rules: PublicRegistrationRules | null) {
const str = (k: string) => (typeof values[k] === 'string' ? (values[k] as string).trim() : '');
  if (!f.builtIn) {
    const err = answerError(f, values[f.key]);
    if (err) e[f.key] = err;
    return;
  }
  const need = f.required;
  switch (f.key) {
    case 'name':
      if (str('name').length < 2) e.name = 'Enter the company name.';
      break;
    case 'industryId':
      if (str('industryId') === OTHER && str('industryOther').length < 2) e.industryOther = 'Tell us your industry.';
      else if (need && !str('industryId')) e.industryId = 'Choose an industry.';
      break;
    case 'sizeBand':
      if (need && !str('sizeBand')) e.sizeBand = 'Choose a size.';
      break;
    case 'website':
      if (str('website') && !/^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(str('website'))) e.website = 'Enter a web address, like yourcompany.com';
      else if (need && !str('website')) e.website = 'Enter your website.';
      break;
    case 'city':
      if (need && !str('city')) e.city = 'Enter the city.';
      break;
    case 'legalName':
      if (str('legalName').length < 2) e.legalName = 'Enter the registered name.';
      break;
    case 'businessType':
      if (!str('businessType')) e.businessType = 'Choose what kind of business you are.';
      break;
    case 'foundedYear': {
      const y = Number(str('foundedYear'));
      if (str('foundedYear') && (!y || y < 1800 || y > new Date().getFullYear())) e.foundedYear = 'Enter the year the company was founded.';
      else if (need && !str('foundedYear')) e.foundedYear = 'Enter the year the company was founded.';
      break;
    }
    case 'address':
      if (str('address') && str('address').length < 5) e.address = 'Enter the full head office address.';
      else if (need && !str('address')) e.address = 'Enter the head office address.';
      break;
    case 'registrationNumbers': {
      const fields = asked(rules, str('businessType'));
      for (const x of fields) {
        const raw = str(x.key).replace(/\s+/g, x.pattern ? '' : ' ').toUpperCase();
        if (!raw) {
          if (x.level === 'required') e[x.key] = `Enter your ${x.label}.`;
          continue;
        }
        const tidy = x.key === 'llpin' && /^[A-Z]{3}[0-9]{4}$/.test(raw) ? `${raw.slice(0, 3)}-${raw.slice(3)}` : raw;
        if (x.pattern && !new RegExp(x.pattern).test(tidy)) e[x.key] = `That does not look like a ${x.label}. It has ${x.shape}.`;
        else if (x.key === 'gstin' && x.checkDigit && !gstinChecksumOk(tidy))
          e[x.key] = 'That GSTIN is not valid - one of the characters is wrong. Check it against your GST certificate.';
      }
      const oneOf = fields.filter((x) => x.level === 'oneOf');
      if (oneOf.length && !oneOf.some((x) => str(x.key)) && !oneOf.some((x) => e[x.key])) {
        for (const x of oneOf) e[x.key] = `Enter at least one of: ${oneOf.map((y) => y.label).join(', ')}.`;
      }
      break;
    }
    case 'fullName':
      if (str('fullName').length < 2) e.fullName = 'Enter your full name.';
      break;
    case 'email':
      if (!/^\S+@\S+\.\S+$/.test(str('email'))) e.email = 'Enter a valid work email address.';
      else if (rules?.blockFreeMail !== false && isFreeMail(str('email'))) e.email = 'Use your company email address, not Gmail, Yahoo, Outlook or similar.';
      break;
    case 'password':
      if (String(values.password ?? '').length < 10) e.password = 'Use at least 10 characters.';
      break;
    case 'terms':
      if (values.terms !== true) e.terms = 'Agree to the terms to continue.';
      break;
  }
}

/** The company part of the sign-up, as the server takes it, and the answers to added questions. */
export function companyPayload(values: Values, rules: PublicRegistrationRules) {
  const str = (k: string) => (typeof values[k] === 'string' ? (values[k] as string).trim() : '');
  const shown = new Set(rules.form.map((f) => f.key));
  const opt = (k: string) => (shown.has(k) && str(k) ? str(k) : undefined);
  const website = opt('website');
  return {
    company: {
      name: str('name'),
      legalName: str('legalName'),
      industryId: str('industryId') === OTHER ? '' : opt('industryId'),
      ...(str('industryId') === OTHER ? { industryOther: str('industryOther') } : {}),
      sizeBand: (opt('sizeBand') ?? '') as CompanySize | '',
      ...(opt('foundedYear') ? { foundedYear: Number(str('foundedYear')) } : {}),
      businessType: str('businessType'),
      // Only the numbers this kind of business was asked for.
      ...Object.fromEntries(asked(rules, str('businessType')).map((x) => [x.key, str(x.key)]).filter(([, x]) => x)),
      website: website ? (/^https?:\/\//i.test(website) ? website : `https://${website}`) : undefined,
      city: opt('city'),
      address: opt('address'),
    },
    answers: Object.fromEntries(
      rules.form
        .filter((f) => !f.builtIn)
        .map((f) => [f.key, f.type === 'yesNo' ? (values[f.key] === 'yes' ? true : values[f.key] === 'no' ? false : null) : str(f.key) || null]),
    ),
  };
}
