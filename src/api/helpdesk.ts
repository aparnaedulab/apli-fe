import { api } from './client';

/** The Apli.ai helpdesk: /api/helpdesk (your own) and /api/platform/helpdesk (the platform team). */
export type SupportCategory = 'SIGN_IN' | 'ACCOUNT' | 'NOT_WORKING' | 'HOW_TO' | 'DATA' | 'OTHER';
export type SupportPriority = 'NORMAL' | 'URGENT';
export type SupportStatus = 'OPEN' | 'WAITING' | 'RESOLVED';
export type Targets = Record<SupportPriority, { respond: number; resolve: number }>;

export const CATEGORY: Record<SupportCategory, string> = {
  SIGN_IN: 'Signing in',
  ACCOUNT: 'My account',
  NOT_WORKING: 'Something is not working',
  HOW_TO: 'How do I…',
  DATA: 'Wrong or missing information',
  OTHER: 'Something else',
};

export interface TicketRow {
  id: string;
  number: number;
  subject: string;
  category: SupportCategory;
  priority: SupportPriority;
  status: SupportStatus;
  createdAt: string;
  updatedAt: string;
  respondBy: string;
  resolveBy?: string;
  firstResponseAt: string | null;
  raisedBy?: { fullName: string };
  takenBy?: { id: string; fullName: string } | null;
}
export interface Ticket extends TicketRow {
  page: string | null;
  resolvedAt: string | null;
  takenById: string | null;
  roleAtRaise: string;
  messages: { id: string; body: string; fromDesk: boolean; createdAt: string; author: { fullName: string } | null }[];
  raisedBy?: { fullName: string; email?: string };
  tenantName?: string | null;
}
export interface DeskStats {
  days: number;
  raised: number;
  urgent: number;
  medianFirstReplyHours: number | null;
  repliedOnTimePct: number | null;
  resolved: number;
  medianResolveHours: number | null;
  resolvedOnTimePct: number | null;
  openNow: number;
  waitingOnDesk: number;
  overdueNow: number;
  byCategory: Partial<Record<SupportCategory, number>>;
}

export interface QuickAnswer {
  answer: string | null;
  source: 'ai' | 'faq' | 'none';
  related: { question: string; answer: string }[];
}

export const helpdeskApi = {
  ask: (question: string) => api.post<QuickAnswer>('/help/ask', { question }),
  mine: () => api.get<{ tickets: TicketRow[]; targets: Targets }>('/helpdesk'),
  raise: (t: { category: SupportCategory; priority: SupportPriority; subject: string; body: string; page?: string }) => api.post<Ticket>('/helpdesk', t),
  get: (id: string) => api.get<Ticket>(`/helpdesk/${id}`),
  reply: (id: string, body: string) => api.post<Ticket>(`/helpdesk/${id}/messages`, { body }),
  resolve: (id: string) => api.post<Ticket>(`/helpdesk/${id}/resolve`),
};

export type DeskFilter = 'ACTIVE' | 'OPEN' | 'WAITING' | 'RESOLVED' | 'ALL';
export const deskApi = {
  list: (status: DeskFilter, mine: boolean) =>
    api.get<{ tickets: TicketRow[]; stats: DeskStats; targets: Targets }>(`/platform/helpdesk?status=${status}${mine ? '&mine=1' : ''}`),
  get: (id: string) => api.get<Ticket>(`/platform/helpdesk/${id}`),
  reply: (id: string, body: string, resolve: boolean) => api.post<Ticket>(`/platform/helpdesk/${id}/messages`, { body, resolve }),
  status: (id: string, status: 'OPEN' | 'RESOLVED') => api.post<Ticket>(`/platform/helpdesk/${id}/status`, { status }),
  take: (id: string, take: boolean) => api.post<Ticket>(`/platform/helpdesk/${id}/take`, { take }),
};

export const ref = (n: number) => `HD-${n}`;
export const STATUS_LABEL: Record<SupportStatus, string> = { OPEN: 'With the helpdesk', WAITING: 'Waiting on you', RESOLVED: 'Sorted' };
export const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
/** "in 3 h" / "2 h late" from now. */
export function dueText(iso: string, now = Date.now()) {
  const h = (new Date(iso).getTime() - now) / 3_600_000;
  const abs = Math.abs(h);
  const span = abs < 1 ? `${Math.max(1, Math.round(abs * 60))} min` : abs < 48 ? `${Math.round(abs)} h` : `${Math.round(abs / 24)} days`;
  return h >= 0 ? `in ${span}` : `${span} late`;
}
