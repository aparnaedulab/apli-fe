import { api } from './client';
import type { CompanyReadiness } from './practice';
import type { Answers, StudentQuestion } from './taskPages';

/** A company the student can prepare for: one with roles open to them, or that they applied to. */
export interface PrepCompany {
  id: string;
  name: string;
  logoUrl: string | null;
  headline: string | null;
  roles: number;
  applied: boolean;
  /** Their readiness for the role they are most ready for; null until measured. */
  readiness: number | null;
  practiceSets: number;
  simulations: number;
}

export interface CompanyHub {
  company: { id: string; name: string; logoUrl: string | null; headline: string | null; about: string | null; website: string | null };
  process: { type: string; label: string; about: string | null; tests: string[]; practice: { label: string; to: string } | null }[];
  roles: {
    id: string;
    title: string;
    deadline: string;
    applied: boolean;
    rounds: { order: number; name: string; type: string }[];
    readiness: CompanyReadiness;
  }[];
  practice: { id: string; title: string; durationMin: number | null; questionCount: number; sharedAt: string }[];
  simulations: { slug: string; title: string }[];
  disclaimer: string;
}

export interface PracticeSet {
  id: string;
  title: string;
  company: string;
  durationMin: number | null;
  instructions: string | null;
  questions: StudentQuestion[];
}

export interface PracticeMarked {
  score: number;
  total: number;
  questions: Record<string, { correct: boolean | null; solution: number[]; explain: string | null }>;
}

export const companyPrepApi = {
  list: () => api.get<{ companies: PrepCompany[]; disclaimer: string }>('/candidate/companies'),
  hub: (id: string) => api.get<CompanyHub>(`/candidate/companies/${id}`),
  practice: (id: string, setId: string) => api.get<PracticeSet>(`/candidate/companies/${id}/practice/${setId}`),
  check: (id: string, setId: string, answers: Answers) =>
    api.post<PracticeMarked>(`/candidate/companies/${id}/practice/${setId}/check`, { answers }),
};
