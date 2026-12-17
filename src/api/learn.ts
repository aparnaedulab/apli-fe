import { api } from './client';
import type { Trace } from '../lib/testTrace';
import type { Level } from './baseline';

/* --- for a student ------------------------------------------------------------ */

export interface CourseCard {
  id: string;
  title: string;
  summary: string | null;
  stream: string;
  level: Level | null;
  lessonCount: number;
  minutes: number;
  /** Lessons this student has finished. */
  done: number;
  forYou: boolean;
  fromInstitution: boolean;
}

export interface CourseForStudent {
  id: string;
  title: string;
  summary: string | null;
  stream: string;
  level: Level | null;
  fromInstitution: boolean;
  practice: { id: string; title: string } | null;
  lessons: {
    id: string;
    section: string | null;
    title: string;
    minutes: number | null;
    hasVideo: boolean;
    questionCount: number;
    completed: boolean;
    lastPercent: number | null;
    bestPercent: number | null;
    /** Goes at the lesson's check. */
    tries: number;
  }[];
}

/** Every go at a lesson's check. */
export interface CheckRecord {
  tries: number;
  bestPercent: number | null;
}

export interface CheckResult {
  /** Present on a fresh go; the record so far, this go included. */
  record?: CheckRecord;
  score: number;
  total: number;
  percent: number | null;
  review: { id: string; stem: string; options: string[]; answerIndex: number; given: number | null; explanation: string | null }[];
}

export interface LessonForStudent {
  course: { id: string; title: string };
  id: string;
  section: string | null;
  title: string;
  videoUrl: string | null;
  notes: string | null;
  minutes: number | null;
  number: number;
  of: number;
  previousId: string | null;
  nextId: string | null;
  completed: boolean;
  questions: { id: string; stem: string; options: string[] }[];
  last: CheckResult | null;
  record: CheckRecord;
}

const learn = '/student-app/learn';

export const learnApi = {
  list: () => api.get<{ myStreams: string[]; streams: string[]; courses: CourseCard[] }>(learn),
  course: (id: string) => api.get<CourseForStudent>(`${learn}/${id}`),
  lesson: (id: string, lessonId: string) => api.get<LessonForStudent>(`${learn}/${id}/lessons/${lessonId}`),
  complete: (id: string, lessonId: string, answers: Record<string, number>, trace?: Trace) =>
    api.post<{ check: CheckResult | null }>(`${learn}/${id}/lessons/${lessonId}/complete`, { answers, trace }),
};

/* --- for authors ------------------------------------------------------------------ */

export interface CourseRow {
  id: string;
  title: string;
  stream: string;
  level: Level | null;
  isActive: boolean;
  submittedAt: string | null;
  author: string | null;
  canEdit: boolean;
  lessonCount: number;
  /** Different students who finished at least one lesson. */
  learners: number;
  updatedAt: string;
}

export interface LearnQuestion {
  id: string;
  stem: string;
  options: string[];
  answerIndex: number;
  explanation: string | null;
}
export type LearnQuestionInput = Omit<LearnQuestion, 'id'>;

export interface AuthorLesson {
  id: string;
  section: string | null;
  title: string;
  videoUrl: string | null;
  notes: string | null;
  minutes: number | null;
  completedBy: number;
  questions: LearnQuestion[];
}
export type LessonInput = Omit<AuthorLesson, 'id' | 'completedBy' | 'questions'>;

export interface CourseDetail extends Omit<CourseRow, 'lessonCount' | 'updatedAt'> {
  summary: string | null;
  practiceTest: { id: string; title: string } | null;
  lessons: AuthorLesson[];
}

export interface CourseInput {
  title: string;
  summary: string | null;
  stream: string;
  level: Level | null;
  practiceTestId: string | null;
}

export interface CourseOptions {
  streams: string[];
  levels: Level[];
  canPublish: boolean;
  library: 'PLATFORM' | 'INSTITUTION';
  practiceTests: { id: string; title: string; stream: string; isActive: boolean }[];
}

export function coursesApiFor(base: string) {
  const c = (id: string) => `${base}/${id}`;
  const l = (id: string, lessonId: string) => `${base}/${id}/lessons/${lessonId}`;
  return {
    list: () => api.get<CourseRow[]>(base),
    options: () => api.get<CourseOptions>(`${base}/options`),
    get: (id: string) => api.get<CourseDetail>(c(id)),
    create: (data: CourseInput) => api.post<CourseDetail>(base, data),
    update: (id: string, data: CourseInput) => api.put<CourseDetail>(c(id), data),
    remove: (id: string) => api.delete<void>(c(id)),
    submit: (id: string) => api.post<CourseDetail>(`${c(id)}/submit`),
    withdraw: (id: string) => api.post<CourseDetail>(`${c(id)}/withdraw`),
    activate: (id: string) => api.post<CourseDetail>(`${c(id)}/activate`),
    deactivate: (id: string) => api.post<CourseDetail>(`${c(id)}/deactivate`),
    addLesson: (id: string, data: LessonInput) => api.post<CourseDetail>(`${c(id)}/lessons`, data),
    updateLesson: (id: string, lessonId: string, data: LessonInput) => api.put<CourseDetail>(l(id, lessonId), data),
    moveLesson: (id: string, lessonId: string, by: -1 | 1) => api.post<CourseDetail>(`${l(id, lessonId)}/move`, { by }),
    deleteLesson: (id: string, lessonId: string) => api.delete<CourseDetail>(l(id, lessonId)),
    addQuestion: (id: string, lessonId: string, q: LearnQuestionInput) => api.post<CourseDetail>(`${l(id, lessonId)}/questions`, q),
    updateQuestion: (id: string, lessonId: string, qid: string, q: LearnQuestionInput) =>
      api.put<CourseDetail>(`${l(id, lessonId)}/questions/${qid}`, q),
    deleteQuestion: (id: string, lessonId: string, qid: string) => api.delete<CourseDetail>(`${l(id, lessonId)}/questions/${qid}`),
  };
}

export type CoursesApi = ReturnType<typeof coursesApiFor>;

export const platformCoursesApi = coursesApiFor('/platform/learn');
export const institutionCoursesApi = coursesApiFor('/admin/learn');
