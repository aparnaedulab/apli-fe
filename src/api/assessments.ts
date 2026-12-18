import { api } from './client';
import type { Answers, QuestionDraft, StudentQuestion } from './taskPages';

/**
 * Assessments: a test somebody is asked to sit.
 *
 * Assigned, never requested. Apli does not host the questions yet, so an
 * assessment points at whatever platform the company already uses; what the
 * portal holds is who was asked, by when, and what came back.
 */

export type AssessmentStatus = 'ASSIGNED' | 'SUBMITTED' | 'PASSED' | 'FAILED' | 'MISSED';

export interface AssessmentRow {
  id: string;
  /** What it is now, with a passed due date already counted as missed. */
  status: AssessmentStatus;
  /**
   * The column as stored.
   *
   * Kept beside `status` so a screen can tell a missed test from a failed
   * one: the first is something that happened to them, the second a verdict
   * on their work, and saying "failed" for a deadline is a lie.
   */
  recordedStatus: AssessmentStatus;
  attempt: number;
  dueAt: string | null;
  submittedRef: string | null;
  submittedAt: string | null;
  startedAt: string | null;
  /** When the clock runs out, on a timed test taken on Apli.ai that has started. */
  endsAt: string | null;
  score: string | null;
  maxScore: string | null;
  feedback: string | null;
  reviewedAt: string | null;
  assessment: {
    id: string;
    title: string;
    instructions: string | null;
    url: string | null;
    durationMin: number | null;
    /** Whether somebody watched. The label, not proctoring. */
    supervised: boolean;
    retakes: number;
    /** Taken here on Apli.ai, rather than at `url`. */
    hosted: boolean;
    questionCount: number;
    passPct: number | null;
    /** Who set it, and therefore who reads the result. */
    setBy: string;
    setByKind: 'company' | 'college';
  };
  application: {
    id: string;
    status: string;
    jobId: string;
    jobTitle: string;
  } | null;
}

export const assessmentApi = {
  mine: () =>
    api.get<{ assessments: AssessmentRow[] }>('/candidate/assessments').then((r) => r.assessments),

  /** Say it has been sat, with whatever the platform gave back. */
  submit: (id: string, ref: string) =>
    api
      .post<{ assessment: AssessmentRow }>(`/candidate/assessments/${id}/submit`, { ref })
      .then((r) => r.assessment),

  /** Start the clock (the first time) and get the questions, without their answers. */
  start: (id: string) =>
    api.post<{ assessment: AssessmentRow; questions: StudentQuestion[]; answers: Answers; now: string }>(`/candidate/assessments/${id}/start`),

  /** Saved as the student goes, so a dropped connection loses nothing. */
  save: (id: string, answers: Answers) => api.put<{ saved: boolean }>(`/candidate/assessments/${id}/answers`, { answers }),

  /** Hand it in and have it marked. */
  finish: (id: string, answers: Answers) =>
    api.post<{ assessment: AssessmentRow }>(`/candidate/assessments/${id}/finish`, { answers }).then((r) => r.assessment),

  /** Sit it again, where the assessment allows it. */
  retake: (id: string) =>
    api
      .post<{ assessment: AssessmentRow }>(`/candidate/assessments/${id}/retake`)
      .then((r) => r.assessment),
};

/* --- the company's side ---------------------------------------------------- */

export interface CompanyAssessment {
  id: string;
  title: string;
  instructions: string | null;
  url: string | null;
  durationMin: number | null;
  supervised: boolean;
  retakes: number;
  createdAt: string;
  assigned: number;
  /** How many are still owed, so what is outstanding is visible from the list. */
  outstanding: number;
  /** Handed in and waiting for the company to decide. */
  toDecide: number;
  hosted: boolean;
  questionCount: number;
  passPct: number | null;
  /** Shared, questions and answers, as practice in the company's preparation hub for students. */
  practiceShared: boolean;
}

/** What a company writes: the test's details, and its questions with the answers. */
export interface TestDraft {
  title: string;
  instructions: string;
  url: string;
  questions: QuestionDraft[];
  passPct: number | null;
  durationMin: number | null;
  supervised: boolean;
  retakes: number;
}

/** One test as the company edits it. */
export interface TestDetail extends Omit<TestDraft, 'instructions' | 'url'> {
  id: string;
  instructions: string | null;
  url: string | null;
  /** How many have started or handed it in: its questions are fixed once one has. */
  started: number;
  assigned: number;
}

/** One question of a handed-in test, as the company reads it. */
export interface AnswerLine {
  prompt: string;
  kind: 'text' | 'choice' | 'sort' | 'order';
  answer: string[];
  right: string[];
  correct: boolean | null;
}

export interface AssignmentRow extends AssessmentRow {
  candidate: { id: string; name: string; email: string };
}

export const companyAssessmentApi = {
  list: () =>
    api.get<{ assessments: CompanyAssessment[] }>('/company/assessments').then((r) => r.assessments),

  create: (body: Partial<TestDraft> & { title: string }) => api.post<{ assessment: { id: string } }>('/company/assessments', body),

  get: (id: string) => api.get<{ assessment: TestDetail }>(`/company/assessments/${id}`).then((r) => r.assessment),

  update: (id: string, body: TestDraft) => api.put<{ assessment: { id: string } }>(`/company/assessments/${id}`, body),

  remove: (id: string) => api.delete<{ ok: boolean }>(`/company/assessments/${id}`),

  /** Share a past test as practice in the company's preparation hub, or stop sharing it. */
  sharePractice: (id: string, shared: boolean) => api.put<{ assessment: { id: string } }>(`/company/assessments/${id}/practice`, { shared }),

  /** One student's handed-in test, question by question. */
  answers: (assignmentId: string) =>
    api.get<{ questions: AnswerLine[] }>(`/company/assessments/assignments/${assignmentId}/answers`).then((r) => r.questions),

  assign: (id: string, applicationIds: string[], dueAt?: string) =>
    api.post<{ assigned: number; alreadyHad: number }>(`/company/assessments/${id}/assign`, {
      applicationIds,
      dueAt,
    }),

  assignments: (id: string) =>
    api
      .get<{ assignments: AssignmentRow[] }>(`/company/assessments/${id}/assignments`)
      .then((r) => r.assignments),

  record: (
    assignmentId: string,
    body: { status: 'PASSED' | 'FAILED' | 'SUBMITTED'; score?: number; maxScore?: number; feedback?: string },
  ) =>
    api.patch<{ assignment: AssignmentRow }>(
      `/company/assessments/assignments/${assignmentId}`,
      body,
    ),
};
