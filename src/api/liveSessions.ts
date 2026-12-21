import { api } from './client';
import type { CallCalls, CallJoin, CallState } from './calls';

/** Live talks, workshops and Q&A on the video server. */

export interface HostedSession {
  id: string;
  title: string;
  about: string;
  speaker: string | null;
  startsAt: string;
  endsAt: string;
  durationMin: number;
  seats: number | null;
  onlyApplicants: boolean;
  link: string | null;
  cancelledAt: string | null;
  seatsTaken: number;
  came: number;
  over: boolean;
}

export interface SessionInput {
  title: string;
  about: string;
  speaker?: string | null;
  startsAt: string;
  durationMin: number;
  seats?: number | null;
  onlyApplicants?: boolean;
  link?: string | null;
}

export interface StudentSession {
  id: string;
  host: string;
  hostKind: 'COLLEGE' | 'COMPANY' | 'UNIVERSITY';
  title: string;
  about: string;
  speaker: string | null;
  startsAt: string;
  durationMin: number;
  seatsLeft: number | null;
  cancelled: boolean;
  mine: boolean;
  open: boolean;
  opensAt: string;
}

/** The call for a live session, in the shape the call room already knows. */
function callsAt(base: string): CallCalls {
  return {
    state: (id: string) => api.get<CallState>(`${base}/${id}/call`),
    join: (id: string) => api.post<CallJoin>(`${base}/${id}/join`),
    beat: (visitId: string, left = false) => api.post<{ ok: boolean }>(`${base}/visits/${visitId}`, { left }),
    leave: (visitId: string) =>
      fetch(`${import.meta.env.VITE_API_URL ?? '/api'}${base}/visits/${visitId}`, {
        method: 'POST',
        credentials: 'include',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ left: true }),
      }).catch(() => undefined),
  } as CallCalls;
}

export type HostKind = 'campus' | 'company' | 'admin';
const HOST_BASE: Record<HostKind, string> = {
  campus: '/campus/live-sessions',
  company: '/company/live-sessions',
  admin: '/admin/live-sessions',
};

export function hostLiveApi(kind: HostKind) {
  const base = HOST_BASE[kind];
  return {
    list: () => api.get<{ sessions: HostedSession[] }>(base).then((r) => r.sessions),
    create: (data: SessionInput) => api.post<{ sessions: HostedSession[] }>(base, data).then((r) => r.sessions),
    cancel: (id: string) => api.post<{ sessions: HostedSession[] }>(`${base}/${id}/cancel`).then((r) => r.sessions),
    calls: callsAt(base),
  };
}

const STUDENT = '/candidate/live-sessions';
export const studentLiveApi = {
  list: () => api.get<{ sessions: StudentSession[] }>(STUDENT).then((r) => r.sessions),
  take: (id: string) => api.put<{ sessions: StudentSession[] }>(`${STUDENT}/${id}/seat`).then((r) => r.sessions),
  giveUp: (id: string) => api.delete<{ sessions: StudentSession[] }>(`${STUDENT}/${id}/seat`).then((r) => r.sessions),
  calls: callsAt(STUDENT),
};

export function whenText(iso: string, minutes: number) {
  const d = new Date(iso);
  const day = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return `${day}, ${time} · ${minutes} min`;
}
