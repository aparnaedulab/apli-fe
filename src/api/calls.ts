import { api } from './client';

/** Live video in an interview: whether the call is open, coming in, and attendance. */

export interface CallState {
  inviteId: string | null;
  /** A group discussion's call: the sitting, whose room it is. */
  discussionId: string | null;
  roundOrder: number;
  round: string;
  role: string;
  company: string;
  student: string;
  startsAt: string | null;
  durationMin: number | null;
  /** The meeting link set on the round, as a way in if the video fails. */
  fallback: string | null;
  /** Whether this round has a video call at all, open or not. */
  available: boolean;
  open: boolean;
  opensAt: string | null;
  closesAt: string | null;
  /** Why it is not open, when it is not. */
  reason: string | null;
}

export interface CallJoin {
  domain: string;
  room: string;
  /** The signed pass; null on a server that takes none. */
  pass: string | null;
  name: string;
  moderator: boolean;
  visitId: string;
  state: CallState;
}

export interface CallVisit {
  roundOrder: number;
  side: 'COMPANY' | 'STUDENT';
  name: string;
  joinedAt: string;
  leftAt: string | null;
  inNow: boolean;
  minutes: number;
}

/** `of` is what the call belongs to: an interview (invites) or a group discussion sitting (discussions). */
const make = (base: string, of: 'invites' | 'discussions' = 'invites') => ({
  state: (id: string) => api.get<CallState>(`${base}/${of}/${id}`),
  join: (id: string) => api.post<CallJoin>(`${base}/${of}/${id}/join`),
  beat: (visitId: string, left = false) => api.post<{ ok: boolean }>(`${base}/visits/${visitId}`, { left }),
  /** On leaving the page: sent even as it closes. */
  leave: (visitId: string) =>
    fetch(`${import.meta.env.VITE_API_URL ?? '/api'}${base}/visits/${visitId}`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ left: true }),
    }).catch(() => undefined),
});

export const companyCallApi = {
  ...make('/company/calls'),
  attendance: (inviteId: string) => api.get<{ visits: CallVisit[] }>(`/company/calls/invites/${inviteId}/attendance`).then((r) => r.visits),
};
export const studentCallApi = make('/candidate/calls');
export type CallCalls = ReturnType<typeof make>;

/** A group discussion sitting's call, for the company: one room for the panel and every student. */
export const companyGdCallApi = {
  ...make('/company/calls', 'discussions'),
  attendance: (id: string) => api.get<{ visits: CallVisit[]; absent: string[] }>(`/company/calls/discussions/${id}/attendance`),
};
