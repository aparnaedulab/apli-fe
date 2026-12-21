import { api } from './client';

/** NEP internships: the student's record, the placement cell's queue, and the mentor's link. */

export type InternshipStatus = 'PROPOSED' | 'APPROVED' | 'ONGOING' | 'COMPLETED' | 'REJECTED' | 'WITHDRAWN';
export type Queue = 'to_approve' | 'ongoing' | 'to_evaluate' | 'completed' | 'closed';

export interface InternshipLog {
  id: string;
  weekStart: string;
  hours: number;
  summary: string;
  reviewedAt: string | null;
  reviewerNote: string | null;
  /** Days worked that week, 0-7; null on older weeks. */
  daysPresent: number | null;
}

export type HealthState = 'not_started' | 'on_track' | 'behind' | 'quiet' | 'ended' | 'completed' | 'closed' | 'waiting';

export interface Milestone {
  id: string;
  title: string;
  dueDate: string;
  submittedAt: string | null;
  submissionNote: string | null;
  acceptedAt: string | null;
  feedback: string | null;
  state: 'open' | 'overdue' | 'submitted' | 'accepted';
}

export const EVAL_AREAS = ['punctuality', 'quality', 'initiative', 'communication', 'learning'] as const;
export type EvalArea = (typeof EVAL_AREAS)[number];
export const EVAL_LABELS: Record<EvalArea, string> = {
  punctuality: 'Regular and on time',
  quality: 'Quality of work',
  initiative: 'Initiative',
  communication: 'Communication',
  learning: 'Learning and growth',
};

export interface Evaluation {
  id: string;
  at: string;
  by: string;
  /** 1.0-5.0 */
  overall: number;
  scores: Record<EvalArea, number>;
  note: string;
}

export interface Internship {
  id: string;
  organisation: string;
  role: string;
  mode: string | null;
  companyId: string | null;
  jobId: string | null;
  startDate: string;
  endDate: string;
  hoursPerWeek: number | null;
  credits: number | null;
  suggestedCredits: number | null;
  requiredHours: number | null;
  hoursLogged: number;
  status: InternshipStatus;
  decisionNote: string | null;
  mentorName: string | null;
  mentorEmail: string | null;
  evaluation: { score: number | null; note: string | null; at: string } | null;
  mentorLinkIssued: boolean;
  certificateUrl: string | null;
  abcSubmittedAt: string | null;
  /** The completion letter the college issued, with its public check code. */
  letter: { code: string; issuedAt: string } | null;
  hasEnded: boolean;
  logs: InternshipLog[];
  createdAt: string;

  /* the faculty mentor's side */
  facultyMentor: { id: string; name: string; email: string } | null;
  health: { state: HealthState; label: string; detail: string };
  evaluationDue: boolean;
  attendance: { days: number; weeks: number; perWeek: number | null };
  milestones: Milestone[];
  evaluations: Evaluation[];
}

export interface CollegeMentor {
  userId: string;
  name: string;
  email: string;
  role: string;
  isMentor: boolean;
  mentees: number;
}

export interface CollegeInternship extends Internship {
  queue: Queue;
  student: { id: string; name: string; email: string; prn: string | null; course: string | null };
}

export interface ImportableOffer {
  applicationId: string;
  jobId: string;
  organisation: string;
  role: string;
  startDate: string | null;
  months: number | null;
}

export interface ProposalInput {
  organisation: string;
  role: string;
  mode: string;
  startDate: string;
  endDate: string;
  hoursPerWeek?: number;
  mentorName: string;
  mentorEmail: string;
}

export interface CollegeSummary {
  to_approve: number;
  ongoing: number;
  to_evaluate: number;
  completed: number;
  closed: number;
  creditsAwarded: number;
  hoursLogged: number;
  logsToReview: number;
}

export interface MentorLink {
  link: string;
  emailed: 'sent' | 'failed' | 'no email';
}

export interface ReviewPreview {
  student: string;
  college: string | null;
  organisation: string;
  role: string;
  startDate: string;
  endDate: string;
  mentorName: string | null;
  weeksLogged: number;
  hoursLogged: number;
}

type Mine = { internships: Internship[]; importable: ImportableOffer[] };

export const internshipApi = {
  /* the student */
  mine: () => api.get<Mine>('/internships/mine'),
  propose: (data: ProposalInput) => api.post<{ internship: string }>('/internships/mine', data),
  importOffer: (applicationId: string) =>
    api.post<{ internship: string }>(`/internships/mine/import/${applicationId}`),
  editProposal: (id: string, data: ProposalInput) =>
    api.put<{ internships: Internship[] }>(`/internships/mine/${id}`, data),
  withdraw: (id: string) => api.post<{ internships: Internship[] }>(`/internships/mine/${id}/withdraw`),
  submitMilestone: (id: string, milestoneId: string, note: string) =>
    api.post<{ internships: Internship[] }>(`/internships/mine/${id}/milestones/${milestoneId}/submit`, { note }),
  addLog: (id: string, data: { weekOf: string; hours: number; summary: string; daysPresent?: number }) =>
    api.post<{ internships: Internship[] }>(`/internships/mine/${id}/logs`, data),
  editLog: (id: string, logId: string, data: { hours: number; summary: string; daysPresent?: number }) =>
    api.put<{ internships: Internship[] }>(`/internships/mine/${id}/logs/${logId}`, data),

  /* the placement cell */
  college: (queue?: Queue | 'all') =>
    api.get<{ internships: CollegeInternship[]; summary: CollegeSummary }>(
      `/internships/college${queue ? `?queue=${queue}` : ''}`,
    ),
  collegeOne: (id: string) =>
    api.get<{ internship: CollegeInternship }>(`/internships/college/${id}`).then((r) => r.internship),
  decide: (id: string, data: { approve: boolean; note?: string; credits?: number }) =>
    api.post<{ internship: CollegeInternship; mentor: MentorLink | null }>(`/internships/college/${id}/decision`, data),
  mentorLink: (id: string) => api.post<{ mentor: MentorLink }>(`/internships/college/${id}/mentor-link`),
  reviewLog: (id: string, logId: string, note?: string) =>
    api.post<{ internship: CollegeInternship }>(`/internships/college/${id}/logs/${logId}/review`, { note }),
  setCredits: (id: string, credits: number) =>
    api.put<{ internship: CollegeInternship }>(`/internships/college/${id}/credits`, { credits }),
  complete: (id: string, certificateUrl?: string) =>
    api.post<{ internship: CollegeInternship }>(`/internships/college/${id}/complete`, { certificateUrl }),
  issueLetter: (id: string) => api.post<{ internship: CollegeInternship }>(`/internships/college/${id}/letter`),
  collegeLetter: (id: string, name: string) => api.download(`/internships/college/${id}/letter.pdf`, `internship-letter-${name}.pdf`),
  myLetter: (id: string) => api.download(`/internships/mine/${id}/letter.pdf`, 'internship-completion-letter.pdf'),
  markAbc: (id: string, at?: string) =>
    api.post<{ internship: CollegeInternship }>(`/internships/college/${id}/abc`, { at }),
  mentors: () => api.get<{ mentors: CollegeMentor[] }>('/internships/college/mentors').then((r) => r.mentors),
  /** One faculty mentor for many internships at once; null clears them. */
  assignMentorMany: (internshipIds: string[], userId: string | null) =>
    api.put<{ changed: number }>('/internships/college/faculty-mentor', { internshipIds, userId }),
  assignMentor: (id: string, userId: string | null) =>
    api.put<{ internship: CollegeInternship }>(`/internships/college/${id}/faculty-mentor`, { userId }),
  addMilestone: (id: string, data: { title: string; dueDate: string }) =>
    api.post<{ internship: CollegeInternship }>(`/internships/college/${id}/milestones`, data),
  removeMilestone: (id: string, milestoneId: string) =>
    api.delete<{ internship: CollegeInternship }>(`/internships/college/${id}/milestones/${milestoneId}`),

  /* the faculty mentor (a college login) */
  mentees: () => api.get<{ internships: CollegeInternship[] }>('/internships/mentor').then((r) => r.internships),
  mentee: (id: string) => api.get<{ internship: CollegeInternship }>(`/internships/mentor/${id}`).then((r) => r.internship),
  mentorReviewLog: (id: string, logId: string, note?: string) =>
    api.post<{ internship: CollegeInternship }>(`/internships/mentor/${id}/logs/${logId}/review`, { note }),
  mentorAddMilestone: (id: string, data: { title: string; dueDate: string }) =>
    api.post<{ internship: CollegeInternship }>(`/internships/mentor/${id}/milestones`, data),
  mentorRemoveMilestone: (id: string, milestoneId: string) =>
    api.delete<{ internship: CollegeInternship }>(`/internships/mentor/${id}/milestones/${milestoneId}`),
  reviewMilestone: (id: string, milestoneId: string, data: { accept: boolean; feedback?: string }) =>
    api.post<{ internship: CollegeInternship }>(`/internships/mentor/${id}/milestones/${milestoneId}/review`, data),
  evaluate: (id: string, data: { scores: Record<EvalArea, number>; note: string }) =>
    api.post<{ internship: CollegeInternship }>(`/internships/mentor/${id}/evaluations`, data),

  /* the mentor (no login) */
  reviewPreview: (token: string) =>
    api.get<{ internship: ReviewPreview }>(`/internships/review/${token}`).then((r) => r.internship),
  submitReview: (token: string, data: { score: number; note: string }) =>
    api.post<{ ok: true }>(`/internships/review/${token}`, data),
};

/** Shared by the student and college screens. */
export const HOURS_PER_CREDIT = 30;

export function fmtDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
}

export function weeksBetween(start: string, end: string): number {
  const days = Math.floor((new Date(end).getTime() - new Date(start).getTime()) / 86_400_000) + 1;
  return Math.max(1, Math.ceil(days / 7));
}

/** The same suggestion the server makes, so the form can show it before anything is saved. */
export function suggestCredits(hoursPerWeek: number | undefined, start: string, end: string): number | null {
  if (!hoursPerWeek || !start || !end || end < start) return null;
  const hours = hoursPerWeek * weeksBetween(start, end);
  return Math.max(0.5, Math.round((hours / HOURS_PER_CREDIT) * 2) / 2);
}

/** Monday of the week a date falls in, as YYYY-MM-DD. */
export function mondayOf(d: Date): string {
  const day = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const offset = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() - offset * 86_400_000).toISOString().slice(0, 10);
}
