import { useEffect, useState } from 'react';
import { api } from './client';

/** Grievance redressal: raised by students, companies and colleges; handled by the college, then the university. */

export type GrievanceCategory = 'POSTING' | 'APPLICATION' | 'EVALUATION' | 'CONDUCT' | 'OTHER';
export type GrievanceLevel = 'COLLEGE' | 'UNIVERSITY' | 'PLATFORM';
/** Who a grievance is about. */
export type GrievanceAbout = 'COLLEGE' | 'STUDENT' | 'UNIVERSITY' | 'PLATFORM';
export type GrievanceStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
export type GrievanceAction = 'reply' | 'acknowledge' | 'resolve' | 'escalate' | 'accept' | 'withdraw';
export type Desk = 'mine' | 'college' | 'university' | 'platform';

export const CATEGORIES: { key: GrievanceCategory; label: string }[] = [
  { key: 'POSTING', label: 'A job or internship posting' },
  { key: 'APPLICATION', label: 'An application or selection' },
  { key: 'EVALUATION', label: 'An evaluation or assessment' },
  { key: 'CONDUCT', label: 'Someone’s conduct' },
  { key: 'OTHER', label: 'Something else' },
];

export interface GrievanceMessage {
  id: string;
  by: 'RAISER' | 'COLLEGE' | 'UNIVERSITY' | 'SYSTEM';
  kind: string;
  body: string | null;
  at: string;
  author: string | null;
}

export interface Grievance {
  id: string;
  ref: string;
  side: 'STUDENT' | 'COMPANY' | 'COLLEGE';
  category: GrievanceCategory;
  categoryLabel: string;
  subject: string;
  description: string;
  reference: string | null;
  level: GrievanceLevel;
  status: GrievanceStatus;
  about: GrievanceAbout;
  /** Null when it is about the university or Apli.ai. */
  college: { id: string; name: string; code: string } | null;
  raisedBy: { name: string; email: string } | null;
  respondBy: string;
  resolveBy: string;
  acknowledgedAt: string | null;
  escalatedAt: string | null;
  escalationReason: string | null;
  resolvedAt: string | null;
  resolution: string | null;
  closedAt: string | null;
  createdAt: string;
  late: { reply: boolean; resolve: boolean };
  can: Record<GrievanceAction, boolean>;
  messages: GrievanceMessage[];
}

export interface GrievanceSummary {
  open: number;
  late: number;
  resolved: number;
  closed: number;
  averageDaysToResolve: number | null;
}

export interface RaiseInput {
  category: GrievanceCategory;
  subject: string;
  description: string;
  reference?: string;
  direct?: boolean;
  collegeId?: string;
  about?: GrievanceAbout;
  candidateId?: string;
}

export interface GrievanceFilter {
  state?: 'open' | 'late' | 'resolved' | 'closed' | 'all';
  level?: GrievanceLevel;
}

const qs = (f: GrievanceFilter = {}) => {
  const p = new URLSearchParams();
  if (f.state) p.set('state', f.state);
  if (f.level) p.set('level', f.level);
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const grievanceApi = {
  list: (desk: Desk, f?: GrievanceFilter) =>
    api.get<{ grievances: Grievance[]; summary?: GrievanceSummary }>(`/grievances/${desk}${qs(f)}`),
  one: (desk: Desk, id: string) => api.get<{ grievance: Grievance }>(`/grievances/${desk}/${id}`).then((r) => r.grievance),
  act: (desk: Desk, id: string, action: GrievanceAction, text?: string) =>
    api.post<{ grievance: Grievance }>(`/grievances/${desk}/${id}/${action}`, { text }).then((r) => r.grievance),
  raise: (data: RaiseInput) => api.post<{ grievance: Grievance }>('/grievances/mine', data).then((r) => r.grievance),
  /** Every college a company can choose; `yours` marks the ones it deals with. */
  colleges: () =>
    api
      .get<{ colleges: { id: string; name: string; code: string; city: string | null; yours: boolean; universityUnit: boolean }[] }>('/grievances/mine/colleges')
      .then((r) => r.colleges),
  /** The students a company may raise one about: its applicants and those who showed it work. */
  students: () =>
    api
      .get<{ students: { id: string; name: string; college: string; universityUnit: boolean; goesTo: 'COLLEGE' | 'UNIVERSITY' | 'PLATFORM' }[] }>('/grievances/mine/students')
      .then((r) => r.students),
  /** The turnaround a grievance runs on: that college's institution's, else your own. */
  rules: (collegeId?: string) =>
    api
      .get<{ rules: GrievanceRules }>(`/grievances/rules${collegeId ? `?collegeId=${encodeURIComponent(collegeId)}` : ''}`)
      .then((r) => r.rules),
  saveRules: (rules: GrievanceRules) =>
    api.put<{ rules: GrievanceRules; defaults: GrievanceRules }>('/grievances/university/rules', rules).then((r) => r.rules),
};

/** Days, set by each institution's grievance desk. */
export interface GrievanceRules {
  respondDays: number;
  collegeDays: number;
  universityDays: number;
  autoCloseDays: number;
}

export const DEFAULT_GRIEVANCE_RULES: GrievanceRules = { respondDays: 2, collegeDays: 7, universityDays: 15, autoCloseDays: 7 };

/** The rules for a college (or your own institution); the defaults until they load. */
export function useGrievanceRules(collegeId?: string) {
  const [rules, setRules] = useState<GrievanceRules>(DEFAULT_GRIEVANCE_RULES);
  useEffect(() => {
    let live = true;
    grievanceApi.rules(collegeId).then((r) => live && setRules(r)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [collegeId]);
  return [rules, setRules] as const;
}

export const daysText = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

export const STATUS_LABEL: Record<GrievanceStatus, string> = {
  OPEN: 'Waiting for a reply',
  IN_PROGRESS: 'Being looked into',
  RESOLVED: 'Resolved - your answer needed',
  CLOSED: 'Closed',
};
