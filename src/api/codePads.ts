import { api } from './client';

/**
 * The coding pad in a live interview: a shared code editor. Both sides ask
 * for changes about once a second; whoever is typing holds the pen, and a
 * change made against an older version is refused with the newer code.
 */

export const LANGUAGES: { key: string; label: string; indent: number }[] = [
  { key: 'python', label: 'Python', indent: 4 },
  { key: 'java', label: 'Java', indent: 4 },
  { key: 'cpp', label: 'C++', indent: 4 },
  { key: 'c', label: 'C', indent: 4 },
  { key: 'javascript', label: 'JavaScript', indent: 2 },
  { key: 'typescript', label: 'TypeScript', indent: 2 },
  { key: 'sql', label: 'SQL', indent: 2 },
  { key: 'csharp', label: 'C#', indent: 4 },
  { key: 'go', label: 'Go', indent: 4 },
  { key: 'text', label: 'Plain text', indent: 2 },
];
export const languageLabel = (k: string) => LANGUAGES.find((l) => l.key === k)?.label ?? k;

export interface Pad {
  id: string;
  inviteId: string;
  roundOrder: number;
  round: string;
  role: string;
  company: string;
  student: string;
  question: string | null;
  language: string;
  code: string;
  version: number;
  /** Who is typing now: this person, the other side, or nobody. */
  pen: 'you' | 'them' | null;
  closedAt: string | null;
}

export type PadPoll = Pad | { unchanged: true; version: number; pen: Pad['pen']; closedAt: string | null };
export interface PadWrite {
  saved: boolean;
  pad: Pad;
}

export interface CodeQuestion {
  id: string;
  title: string;
  prompt: string;
  starter: string | null;
  language: string | null;
}

/** The calls a pad needs, for whichever side is using it. */
export interface PadCalls {
  read: (id: string, since?: number) => Promise<PadPoll>;
  write: (id: string, code: string, baseVersion: number, language?: string) => Promise<PadWrite>;
}

const q = (since?: number) => (since === undefined ? '' : `?since=${since}`);

export const companyPadApi: PadCalls & {
  ofInvite: (inviteId: string) => Promise<{ id: string; roundOrder: number; language: string; closedAt: string | null; lines: number }[]>;
  open: (inviteId: string) => Promise<string>;
  setQuestion: (id: string, question: string, starter?: string, language?: string) => Promise<Pad>;
  close: (id: string) => Promise<Pad>;
  questions: () => Promise<CodeQuestion[]>;
  addQuestion: (q: { title: string; prompt: string; starter?: string; language?: string }) => Promise<CodeQuestion>;
  removeQuestion: (id: string) => Promise<unknown>;
} = {
  read: (id, since) => api.get<PadPoll>(`/company/code-pads/${id}${q(since)}`),
  write: (id, code, baseVersion, language) => api.put<PadWrite>(`/company/code-pads/${id}`, { code, baseVersion, language }),
  ofInvite: (inviteId) => api.get<{ pads: Awaited<ReturnType<typeof companyPadApi.ofInvite>> }>(`/company/code-pads/invites/${inviteId}`).then((r) => r.pads),
  open: (inviteId) => api.post<{ id: string }>(`/company/code-pads/invites/${inviteId}`).then((r) => r.id),
  setQuestion: (id, question, starter, language) => api.put<Pad>(`/company/code-pads/${id}/question`, { question, starter, language }),
  close: (id) => api.post<Pad>(`/company/code-pads/${id}/close`),
  questions: () => api.get<{ questions: CodeQuestion[] }>('/company/code-pads/questions').then((r) => r.questions),
  addQuestion: (body) => api.post<{ question: CodeQuestion }>('/company/code-pads/questions', body).then((r) => r.question),
  removeQuestion: (id) => api.delete(`/company/code-pads/questions/${id}`),
};

export const studentPadApi: PadCalls & { open: () => Promise<{ id: string; inviteId: string; roundOrder: number }[]> } = {
  read: (id, since) => api.get<PadPoll>(`/candidate/code-pads/${id}${q(since)}`),
  write: (id, code, baseVersion) => api.put<PadWrite>(`/candidate/code-pads/${id}`, { code, baseVersion }),
  open: () => api.get<{ pads: { id: string; inviteId: string; roundOrder: number }[] }>('/candidate/code-pads').then((r) => r.pads),
};
