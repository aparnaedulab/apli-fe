import { api } from './client';

/** Readiness check and aptitude practice (dev.readiness, dev.aptitude). */

export type AreaKey = 'aptitude' | 'technical' | 'communication' | 'interview' | 'presence' | 'clarity';
export type AreaScores = Record<AreaKey, number>;
export type Section = 'QUANT' | 'REASONING' | 'VERBAL' | 'TECHNICAL';
export type SessionMode = 'TOPIC' | 'MIXED' | 'REVIEW';

export interface PlanTask {
  title: string;
  why: string;
  to: string;
  action: string;
}

export interface UpcomingRound {
  applicationId: string;
  jobId: string;
  company: string;
  role: string;
  round: { name: string; type: string; description: string | null; at: string; isOnline: boolean };
  daysUntil: number;
  steps: { when: string; task: string; to: string }[];
}

export interface ReadinessView {
  areas: { key: AreaKey; label: string }[];
  questions: { key: string; area: AreaKey; text: string }[];
  latest: { at: string; composite: number; scores: AreaScores } | null;
  history: { at: string; composite: number }[];
  plan: { focus: { area: AreaKey; label: string; score: number }[]; tasks: PlanTask[] } | null;
  practice: { attempts: number; accuracy: number | null };
  upcoming: UpcomingRound[];
  /** Readiness from results: practice, tests, discussions and checks - not the self-rating. */
  measured: MeasuredReadiness;
}

export interface ReadinessStep {
  title: string;
  why: string;
  to: string;
  action: string;
}

export interface MeasuredArea {
  key: 'aptitude' | 'subject' | 'communication' | 'work' | 'interview';
  label: string;
  /** Null when there is not enough to go on yet. */
  score: number | null;
  basis: string;
  step: ReadinessStep;
}

export interface CompanyReadiness {
  jobId: string;
  company: string;
  role: string;
  applied: boolean;
  score: number | null;
  parts: { label: string; score: number | null }[];
  unmeasured: string[];
  missingSkills: string[];
  next: ReadinessStep;
}

export interface MeasuredReadiness {
  overall: number | null;
  areas: MeasuredArea[];
  measuredCount: number;
  next: ReadinessStep;
  companies: CompanyReadiness[];
  disclaimer: string;
}

export interface AptitudeOverview {
  sections: {
    section: Section;
    topics: { topic: string; questions: number; attempts: number; accuracy: number | null; level: 1 | 2 | 3 }[];
  }[];
  totals: { attempts: number; accuracy: number | null };
  weakTopics: { topic: string; section: Section; accuracy: number; attempts: number; lastAt: string }[];
  toRetry: number;
}

export interface PracticeQuestion {
  id: string;
  section: Section;
  topic: string;
  difficulty: number;
  stem: string;
  options: string[];
}

export interface PracticeSession {
  mode: SessionMode;
  timeLimitSec: number | null;
  /** A topic set: the student's level in the topic, 1 to 3. */
  level?: 1 | 2 | 3;
  /** A mixed test: the student's level in each section. */
  levels?: Partial<Record<Section, 1 | 2 | 3>>;
  questions: PracticeQuestion[];
}

export interface CollegeReadiness {
  students: number;
  checked: number;
  checkedPct: number;
  average: number | null;
  distribution: { label: string; count: number }[];
  areas: { key: AreaKey; label: string; average: number | null }[];
  batches: { name: string; students: number; checked: number; average: number | null }[];
}

export interface PlanTask {
  key: string;
  title: string;
  why: string;
  to: string;
  done: boolean;
}

export interface PlanWeek {
  week: number;
  phase: 'foundations' | 'practice' | 'interviews';
  phaseLabel: string;
  focus: string;
  tasks: PlanTask[];
}

export interface PrepPlan {
  days: number;
  startedAt: string;
  endsAt: string;
  basis: { sections: { section: string; percent: number }[]; overall: number | null };
  currentWeek: number;
  over: boolean;
  doneCount: number;
  taskCount: number;
  weeks: PlanWeek[];
}

export interface PlanView {
  plan: PrepPlan | null;
  /** Whether the student has finished the starting test the plan is built from. */
  startingTaken: boolean;
}

export const planApi = {
  get: () => api.get<PlanView>('/practice/plan'),
  start: (days: number) => api.post<PlanView>('/practice/plan', { days }),
  tick: (key: string, done: boolean) => api.put<PlanView>(`/practice/plan/tasks/${encodeURIComponent(key)}`, { done }),
  stop: () => api.delete<PlanView>('/practice/plan'),
};

export const practiceApi = {
  readiness: () => api.get<ReadinessView>('/practice/readiness'),
  submitCheck: (answers: Record<string, number>) => api.post<ReadinessView>('/practice/readiness', { answers }),
  aptitude: () => api.get<AptitudeOverview>('/practice/aptitude'),
  start: (input: { mode: SessionMode; section?: Section; topic?: string }) =>
    api.post<PracticeSession>('/practice/aptitude/session', input),
  answer: (questionId: string, chosenIndex: number, timeMs?: number) =>
    api.post<{ correct: boolean; answerIndex: number; explanation: string | null; level: 1 | 2 | 3; levelBefore: 1 | 2 | 3 }>('/practice/aptitude/answer', {
      questionId,
      chosenIndex,
      timeMs,
    }),
  college: () => api.get<CollegeReadiness>('/practice/college'),
};

export const SECTION_LABEL: Record<Section, string> = {
  QUANT: 'Quantitative',
  REASONING: 'Reasoning',
  VERBAL: 'Verbal',
  TECHNICAL: 'Technical',
};
