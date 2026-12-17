import { api } from './client';
import type { AuthUser } from '../auth/AuthContext';
import type { CompanySize, CompanyStatus } from './company';

/**
 * The only endpoints that work without a session. Everything else on the
 * platform arrives by invitation; a company is the one party that can turn up
 * uninvited, because nobody at the university knows they exist yet.
 */

export const ID_FIELDS = ['gstin', 'cin', 'llpin', 'pan', 'udyam', 'registrationNo', 'foreignRegNo'] as const;
export type IdField = (typeof ID_FIELDS)[number];
export type IdLevel = 'required' | 'oneOf' | 'optional' | 'hidden';

/** One number a company may be asked for, as the super admin set it up. */
export interface IdFieldRule {
  label: string;
  help: string;
  /** How the number is built, in words - never a full example number. */
  shape: string;
  /** The format, when the admin has the format check on. */
  pattern: string | null;
  checkDigit?: boolean;
  formatCheck: boolean;
  unique: boolean;
}

export interface BusinessTypeOption {
  key: string;
  name: string;
  help: string;
  fields: Record<IdField, IdLevel>;
}

export interface PublicRegistrationRules {
  blockFreeMail: boolean;
  /** The sign-up form, field by field, in order; each has the step it is on. */
  form: import('../lib/signupForm').FormField[];
  fields: Record<IdField, IdFieldRule>;
  businessTypes: BusinessTypeOption[];
}

export interface RegisterOptions {
  industries: { id: string; name: string }[];
  /** Which numbers each kind of business gives, from the super admin's rules. */
  registration: PublicRegistrationRules;
}

export interface CompanyRegistration {
  company: {
    name: string;
    legalName?: string;
    industryId?: string;
    /** Only when the industry list has nothing that fits. */
    industryOther?: string;
    sizeBand?: CompanySize | '';
    foundedYear?: number;
    businessType?: string;
    gstin?: string;
    cin?: string;
    llpin?: string;
    pan?: string;
    udyam?: string;
    registrationNo?: string;
    foreignRegNo?: string;
    website?: string;
    careersUrl?: string;
    linkedinUrl?: string;
    about?: string;
    city?: string;
    state?: string;
    address?: string;
    pincode?: string;
  };
  contact: { fullName: string; email: string; password: string };
  /** Answers to questions the super admin added to the form, by key. */
  answers?: Record<string, string | number | boolean | null>;
}

export const registrationApi = {
  options: () => api.get<RegisterOptions>('/auth/register/options'),

  /** No session comes back: the account waits for the company to be verified. */
  registerCompany: (data: CompanyRegistration) =>
    api.post<{ company: { id: string; name: string; status: CompanyStatus } }>(
      '/auth/register/company',
      data,
    ),
};

/** One step in the conversation about a company's sign-up. */
export interface SignupReviewEntry {
  at: string;
  kind: 'decision' | 'resubmitted';
  byName: string;
  status?: CompanyStatus;
  message?: string | null;
  changed?: string[];
}

export interface SignupReview {
  status: CompanyStatus;
  /** What Apli.ai said with its last decision. */
  message: string | null;
  log: SignupReviewEntry[];
  values: Record<string, string | number | null>;
  answers: Record<string, string | number | boolean | null>;
  registration: PublicRegistrationRules;
  industries: { id: string; name: string }[];
}

/** A company's own sign-up, while Apli.ai reviews it; sent again from on hold. */
export const signupReviewApi = {
  get: () => api.get<SignupReview>('/company-app/signup-review'),
  resend: (data: Omit<CompanyRegistration, 'contact'> & { note?: string }) =>
    api.put<{ status: CompanyStatus; changed: string[] }>('/company-app/signup-review', data),
};
