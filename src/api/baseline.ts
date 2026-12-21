import { api } from './client';
import type { Trace } from '../lib/testTrace';

/**
 * Tests written by the platform team: the starting test offered at sign-in,
 * and mock tests students practise on. A section is whatever the author
 * named it ("Quantitative", "SEO", "Accounting"), so any field can have tests.
 */

export type TestKind = 'STARTING' | 'MOCK';
export const LEVELS = ['Beginner', 'Intermediate', 'Advanced'] as const;
export type Level = (typeof LEVELS)[number];

export interface BaselineResult {
  number: number;
  score: number;
  total: number;
  percent: number | null;
  sections: { section: string; correct: number; total: number; percent: number | null }[];
  weakest: string | null;
  finishedAt: string | null;
}

export interface BaselineStatus {
  /** There is a live test and this student has neither taken nor skipped it. */
  due: boolean;
  test: {
    id: string;
    title: string;
    intro: string | null;
    minutes: number;
    proctored?: boolean;
    questionCount: number;
    sections: { section: string; count: number }[];
  } | null;
  attempt: {
    status: 'STARTED' | 'SKIPPED' | 'COMPLETED';
    startedAt: string | null;
    result: BaselineResult | null;
  } | null;
}

/**
 * How a question is answered - the same kinds as a simulation's quick check:
 * pick one, pick several, drag each item into its group, drag into order.
 */
export type QuestionKind = 'one' | 'many' | 'sort' | 'order';

export const QUESTION_KIND_LABELS: Record<QuestionKind, { label: string; does: string }> = {
  one: { label: 'Pick one', does: 'They choose the one right option.' },
  many: { label: 'Pick several', does: 'They tick every right option.' },
  sort: { label: 'Drag into groups', does: 'They drag each item into the right group.' },
  order: { label: 'Drag into order', does: 'They drag the items into the right sequence.' },
};

/**
 * A student's answer: for pick one, the option; pick several, the options;
 * sort, the group for each item; order, the shown items in the student's order.
 */
export type Given = number | number[];
export type GivenAnswers = Record<string, Given>;

export interface SittingQuestion {
  id: string;
  section: string;
  stem: string;
  kind: QuestionKind;
  /** The options; for sort and order, the items (order's come shuffled). */
  options: string[];
  groups: string[] | null;
}

export interface BaselineSitting {
  testId: string;
  kind: TestKind;
  title: string;
  number: number;
  minutes: number;
  /** Sat in full screen, with leaving the test and pasting recorded. */
  proctored?: boolean;
  startedAt: string;
  endsAt: string;
  questions: SittingQuestion[];
}

export interface BaselineReviewItem {
  id: string;
  section: string;
  stem: string;
  kind: QuestionKind;
  options: string[];
  answerIndex: number;
  chosen: Given | null;
  right: boolean;
  /** The right answer, and what the student gave, in words; null when not answered. */
  answerText: string[];
  chosenText: string[] | null;
  explanation: string | null;
}

export interface ProctorSummary {
  tabSwitches: number;
  windowLeaves: number;
  fullscreen: boolean;
  fullscreenExits: number;
  pastes: number;
  copies: number;
  /** Seconds past the time limit, by the server's clock. */
  overtimeSec: number;
  review: boolean;
  reasons: string[];
}

/** One go, read: what the screen noted while the student answered, marked. */
export interface GoAnalysis {
  totalMs: number;
  awayCount: number;
  awayMs: number;
  endedBy: 'SUBMIT' | 'TIMEOUT';
  /** On a proctored test: what proctoring noted, and whether it wants a second look. */
  proctor: ProctorSummary | null;
  sections: { section: string; ms: number; correct: number; total: number }[];
  /** Quick or slow against this go's own middle time. */
  pace: { thresholdMs: number; quickRight: number; slowRight: number; quickWrong: number; slowWrong: number };
  changes: { questions: number; wrongToRight: number; rightToWrong: number };
  unanswered: number;
  cameBack: number;
  slowest: { n: number; section: string; ms: number; right: boolean | null }[];
}

export type Finished = {
  result: BaselineResult;
  review: (BaselineReviewItem & { ms?: number | null })[];
  /** Null for a go from before this was noted. */
  analysis?: GoAnalysis | null;
  previous?: { number: number; percent: number | null; totalMs: number | null } | null;
};

export const baselineApi = {
  status: () => api.get<BaselineStatus>('/student-app/baseline'),
  start: () => api.post<BaselineSitting>('/student-app/baseline/start'),
  submit: (answers: GivenAnswers, trace?: Trace) =>
    api.post<Finished>('/student-app/baseline/submit', { answers, trace }),
  skip: () => api.post<BaselineStatus>('/student-app/baseline/skip'),
};

/* --- mock tests, for a student --------------------------------------------- */

export interface MyRecord {
  taken: number;
  best: number | null;
  last: number | null;
  lastAt: string | null;
  inProgress: boolean;
}

export interface MockCard {
  id: string;
  title: string;
  intro: string | null;
  stream: string;
  level: Level | null;
  minutes: number;
  proctored?: boolean;
  questionCount: number;
  sections: { section: string; count: number }[];
  /** In a stream the student picked, or General. */
  forYou: boolean;
  /** Written by the student's own institution, for its students only. */
  fromInstitution: boolean;
  /** Written by the student's own college's placement cell. */
  fromCollege?: boolean;
  mine: MyRecord;
  /** Set for the student's batch by their institution, with the window to take it in. */
  scheduled?: { opensAt: string; closesAt: string; note: string | null; done: boolean } | null;
}

export interface MockDetail extends Omit<MockCard, 'forYou'> {
  attempts: { number: number; score: number; total: number; percent: number | null; totalMs: number | null; finishedAt: string | null }[];
}

const mocks = '/student-app/mock-tests';

export const mockApi = {
  list: () => api.get<{ myStreams: string[]; streams: string[]; tests: MockCard[] }>(mocks),
  get: (id: string) => api.get<MockDetail>(`${mocks}/${id}`),
  start: (id: string) => api.post<BaselineSitting>(`${mocks}/${id}/start`),
  submit: (id: string, answers: GivenAnswers, trace?: Trace) => api.post<Finished>(`${mocks}/${id}/submit`, { answers, trace }),
  attempt: (id: string, number: number) => api.get<Finished & { title: string }>(`${mocks}/${id}/attempts/${number}`),
  progress: () => api.get<MyProgress>(`${mocks}/progress`),
  testProgress: (id: string) => api.get<MyTestProgress>(`${mocks}/${id}/progress`),
};

/* --- the platform team's side -------------------------------------------- */

export interface BaselineCounts {
  started: number;
  skipped: number;
  completed: number;
  /** Different students with a finished go. */
  students: number;
}

export interface BaselineTestRow {
  id: string;
  kind: TestKind;
  title: string;
  stream: string;
  level: Level | null;
  minutes: number;
  isActive: boolean;
  /** An author who cannot publish has asked for it to be published. */
  submittedAt: string | null;
  author: string | null;
  /** Whether this person may change it: theirs and not live, or they can publish. */
  canEdit: boolean;
  questionCount: number;
  updatedAt: string;
  attempts: BaselineCounts;
}

export interface BaselineQuestion {
  id: string;
  kind: QuestionKind;
  section: string;
  stem: string;
  /** The options; for sort and order, the items - order's in the right order. */
  options: string[];
  /** For pick one, the right option. */
  answerIndex: number;
  /** For pick several, the right options; for sort, each item's group. */
  answer: number[] | null;
  /** For sort, the groups' names. */
  groups: string[] | null;
  explanation: string | null;
}

export type BaselineQuestionInput = Omit<BaselineQuestion, 'id'>;

export interface BaselineTestDetail {
  id: string;
  kind: TestKind;
  title: string;
  intro: string | null;
  stream: string;
  level: Level | null;
  minutes: number;
  proctored: boolean;
  isActive: boolean;
  submittedAt: string | null;
  author: string | null;
  /** Whether this person may change it: theirs and not live, or they can publish. */
  canEdit: boolean;
  /** A student has begun it, so its questions can no longer change. */
  locked: boolean;
  questions: BaselineQuestion[];
  attempts: BaselineCounts;
  averagePercent: number | null;
  sectionAverages: { section: string; percent: number | null }[];
  recent: {
    id: string;
    name: string;
    college: string | null;
    number: number;
    score: number;
    total: number;
    percent: number | null;
    finishedAt: string | null;
  }[];
}

export interface BaselineTestInput {
  title: string;
  intro: string | null;
  stream: string;
  level: Level | null;
  minutes: number;
  /** Proctored: full screen, with leaving the test and pasting recorded. On unless switched off. */
  proctored?: boolean;
}

export interface LibraryOptions {
  streams: string[];
  levels: Level[];
  /** Whether this person may put a test in front of students. */
  canPublish: boolean;
  /** The platform's library, seen by every student, or one institution's own. */
  library: 'PLATFORM' | 'INSTITUTION';
}

/** The same calls for every library; only where they go differs. */
export function testsApiFor(base: string) {
  return {
    list: (kind?: TestKind) => api.get<BaselineTestRow[]>(kind ? `${base}?kind=${kind}` : base),
    options: () => api.get<LibraryOptions>(`${base}/options`),
    report: (id: string) => api.get<TestReport>(`${base}/${id}/report`),
    get: (id: string) => api.get<BaselineTestDetail>(`${base}/${id}`),
    create: (data: BaselineTestInput & { kind: TestKind }) => api.post<BaselineTestDetail>(base, data),
    update: (id: string, data: BaselineTestInput) => api.put<BaselineTestDetail>(`${base}/${id}`, data),
    remove: (id: string) => api.delete<void>(`${base}/${id}`),
    submit: (id: string) => api.post<BaselineTestDetail>(`${base}/${id}/submit`),
    withdraw: (id: string) => api.post<BaselineTestDetail>(`${base}/${id}/withdraw`),
    activate: (id: string) => api.post<BaselineTestDetail>(`${base}/${id}/activate`),
    deactivate: (id: string) => api.post<BaselineTestDetail>(`${base}/${id}/deactivate`),
    addQuestion: (id: string, q: BaselineQuestionInput) => api.post<BaselineTestDetail>(`${base}/${id}/questions`, q),
    updateQuestion: (id: string, qid: string, q: BaselineQuestionInput) =>
      api.put<BaselineTestDetail>(`${base}/${id}/questions/${qid}`, q),
    deleteQuestion: (id: string, qid: string) => api.delete<BaselineTestDetail>(`${base}/${id}/questions/${qid}`),
    fromBank: (id: string, perSection: number) =>
      api.post<{ added: number; test: BaselineTestDetail }>(`${base}/${id}/questions/from-bank`, { perSection }),
  };
}

export type TestsApi = ReturnType<typeof testsApiFor>;

/** The platform's library: every student sees what is published here. */
export const baselineAdminApi = testsApiFor('/platform/baseline-tests');

/** An institution's own library, for its admin: only its students see what is published here. */
export const institutionTestsApi = testsApiFor('/admin/mock-tests');
/** A college's own tests, seen only by its students. */
export const collegeTestsApi = testsApiFor('/campus/tests/library');

/* --- content authors ------------------------------------------------------- */

export interface ContentAuthor {
  userId: string;
  name: string;
  email: string;
  isActive: boolean;
  lastLoginAt: string | null;
  tests: number;
}

export interface AuthorInvite {
  id: string;
  email: string;
  invitedName: string | null;
  expiresAt: string;
  createdAt: string;
  expired: boolean;
}

const authors = '/platform/baseline-tests/authors';

export const authorsApi = {
  list: () => api.get<{ authors: ContentAuthor[]; invites: AuthorInvite[] }>(authors),
  invite: (data: { fullName: string; email: string; sendEmail: boolean }) =>
    api.post<{ link: string; emailed: 'sent' | 'failed' | 'not asked'; reason?: string }>(authors, data),
  revoke: (inviteId: string) => api.delete<void>(`${authors}/invites/${inviteId}`),
  setActive: (userId: string, isActive: boolean) =>
    api.patch<{ authors: ContentAuthor[]; invites: AuthorInvite[] }>(`${authors}/${userId}`, { isActive }),
};

/** How a test is going, for the people who run it. No student is named. */
export interface TestReport {
  summary: {
    finished: number;
    students: number;
    inProgress: number;
    abandoned: number;
    averagePercent: number | null;
    medianPercent: number | null;
    /** Goes whose screen noted times; the time figures come from these. */
    timed: number;
    averageMs: number | null;
    timedOutShare: number | null;
    leftPageShare: number | null;
    /** Proctored goes, as counts - no student is named. Null before any. */
    proctoring: { goes: number; forReview: number; leftTheTest: number; pasted: number; late: number; notFullScreen: number } | null;
  };
  questions: {
    id: string;
    n: number;
    section: string;
    kind: QuestionKind;
    stem: string;
    goes: number;
    rightShare: number | null;
    blankShare: number | null;
    averageMs: number | null;
    changedShare: number | null;
    topWrong: { option: string; share: number | null } | null;
    strongShare: number | null;
    weakShare: number | null;
    flags: string[];
  }[];
  byCollege: { college: string; goes: number; students: number; averagePercent: number | null }[];
}

/** How a student is doing at mock tests, every go together. Theirs alone. */
export interface MyProgress {
  /** The other kinds of test: Learn checks and simulations' quick checks. */
  others: {
    learn: { checks: number; tries: number; latestPercent: number | null; bestPercent: number | null; timedTries: number };
    simulations: { checks: number; tries: number; percent: number | null };
  };
  summary: {
    goes: number;
    tests: number;
    thisWeek: number;
    averagePercent: number | null;
    bestPercent: number | null;
    /** The first few goes' average, against the latest as many: `trendWindow` of each, never overlapping. */
    trendWindow: number;
    firstPercent: number | null;
    latestPercent: number | null;
    practisedMs: number;
    startingPercent: number | null;
  };
  timeline: { testId: string; title: string; number: number; percent: number; totalMs: number | null; finishedAt: string | null }[];
  /** Weakest first. `earlier` and `recent` once there are two goes to compare. */
  sections: {
    section: string;
    goes: number;
    questions: number;
    percent: number | null;
    earlier: number | null;
    recent: number | null;
    msPerQuestion: number | null;
  }[];
  tests: { id: string; title: string; stream: string; goes: number; first: number; best: number; last: number; lastAt: string | null }[];
  habits: {
    traced: number;
    msPerQuestion: number | null;
    quickWrongShare: number | null;
    wrongToRight: number;
    rightToWrong: number;
    blanksPerGo: number | null;
    timeouts: number;
    awayGoes: number;
  };
}

/** One mock test, every go this student has had at it. Theirs alone. */
export interface MyTestProgress {
  goes: { number: number; percent: number; score: number; total: number; totalMs: number | null; endedBy: string | null; finishedAt: string | null }[];
  sections: { section: string; first: number | null; best: number | null; latest: number | null; msPerQuestion: number | null }[];
  questions: {
    id: string;
    n: number;
    section: string;
    kind: QuestionKind;
    stem: string;
    right: number;
    goes: number;
    latestRight: boolean | null;
    keepsMissing: boolean;
    nowRight: boolean;
    averageMs: number | null;
  }[];
  /** Only once at least five other students have taken it: an average, never names. */
  others: { students: number; averageBest: number; beaten: number | null } | null;
}
