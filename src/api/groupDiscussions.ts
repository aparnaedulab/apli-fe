import { api } from './client';

/**
 * Group discussions: one sitting of a group discussion round - several
 * invited students, one time and place, marked side by side. Each result
 * becomes that round's verdict on the student's own invite.
 */

export interface Criterion {
  key: string;
  label: string;
  hint: string;
}

export interface GdRound {
  processId: string;
  process: string;
  roundOrder: number;
  round: string;
  ready: { inviteId: string; name: string; college: string | null; course: string | null; role: string }[];
}

export interface GdRow {
  id: string;
  topic: string;
  startsAt: string;
  durationMin: number;
  isOnline: boolean;
  place: string | null;
  process: string;
  round: string;
  seats: number;
  decidedAt: string | null;
}

export interface GdSeat {
  inviteId: string;
  candidateId: string;
  name: string;
  college: string | null;
  course: string | null;
  role: string;
  scores: Record<string, number>;
  notes: string | null;
  score: number | null;
  open: boolean;
  result: { outcome: string; score: number | null } | null;
}

export interface GdDetail extends Omit<GdRow, 'seats'> {
  note: string | null;
  processId: string;
  roundOrder: number;
  eliminating: boolean;
  criteria: Criterion[];
  seats: GdSeat[];
}

export interface Sitting {
  topic: string;
  startsAt: string;
  durationMin: number;
  isOnline: boolean;
  place?: string;
  note?: string;
}

export const gdApi = {
  list: () =>
    api.get<{ discussions: GdRow[]; rounds: GdRound[]; criteria: Criterion[]; minSeats: number; maxSeats: number }>('/company/group-discussions'),
  plan: (body: Sitting & { processId: string; roundOrder: number; inviteIds: string[] }) =>
    api.post<{ discussion: GdDetail }>('/company/group-discussions', body).then((r) => r.discussion),
  get: (id: string) => api.get<{ discussion: GdDetail }>(`/company/group-discussions/${id}`).then((r) => r.discussion),
  change: (id: string, body: Sitting) => api.put<{ discussion: GdDetail }>(`/company/group-discussions/${id}`, body).then((r) => r.discussion),
  marks: (id: string, marks: { inviteId: string; scores: Record<string, number>; notes?: string }[]) =>
    api.put<{ discussion: GdDetail }>(`/company/group-discussions/${id}/marks`, { marks }).then((r) => r.discussion),
  results: (id: string, results: { inviteId: string; outcome: 'PASSED' | 'FAILED' }[]) =>
    api.post<{ passed: number; notPassed: number; discussion: GdDetail }>(`/company/group-discussions/${id}/results`, { results }),
  cancel: (id: string) => api.delete<{ ok: boolean }>(`/company/group-discussions/${id}`),
};
