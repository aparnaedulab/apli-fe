import type { Access } from './company';
import { api } from './client';
import type { AppStatus } from './applications';
import type { CompanyInvite } from './interviewInvites';
import type { CompanyOffer } from './offers';
import type { ReviewItem } from './studentApp';
import type { FileType, HandInKind, PageDraft } from './taskPages';

/** The rebuilt company app's API: /api/company-app/... and Apli.ai's check. */

export type SimStatus = 'DRAFT' | 'SUBMITTED' | 'CHANGES_ASKED' | 'LIVE' | 'RETIRED';
export type SimLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

export type SetupKey = 'profile' | 'simulation' | 'job' | 'team';

/** A new company's first steps, worked out by the server from the account. */
export interface CompanySetup {
  steps: { key: SetupKey; done: boolean; optional?: boolean; missing?: string[] }[];
  /** The first step not done yet; null once all are. */
  next: SetupKey | null;
  done: number;
  total: number;
}

export interface CompanyOverview {
  company: { id: string; name: string; logoUrl: string | null; status: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'ON_HOLD' | 'SUSPENDED' };
  setup: CompanySetup;
  /** What the person asking may use, read fresh each time. */
  access: Access;
  simulations: { draft: number; submitted: number; live: number; retired: number; changesAsked: number };
  students: { working: number; toReview: number; verified: number; sharedWithYou: number };
  waiting: { runId: string; candidateId: string; student: string; simulation: string; submittedAt: string | null }[];
}

export interface CompanySimRow {
  id: string;
  slug: string;
  title: string;
  field: string;
  level: SimLevel;
  hours: number;
  status: SimStatus;
  reviewNote: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  tasks: number;
  /** Students who opened it, each counted once, and how many of them first did this week. */
  opened: number;
  openedThisWeek: number;
  started: number;
  /** Stopped: gave up, or did nothing for two weeks. */
  students: { working: number; toReview: number; verified: number; stopped: number };
  stoppedAt: StoppedAt | null;
  waitingSince: string | null;
  rating: number | null;
  ratings: number;
}

/** The task most of those who stopped never handed in. */
export interface StoppedAt {
  position: number;
  title: string;
  count: number;
}

/** Work handed in on one of the company's simulations, with the facts that help decide on it. */
export interface HandedIn {
  runId: string;
  status: 'IN_REVIEW' | 'NEEDS_WORK' | 'COMPLETED';
  simulation: { id: string; title: string };
  student: { id: string; name: string; email: string; college: string | null };
  submittedAt: string;
  completedAt: string | null;
  certificateCode: string | null;
  reviewNote: string | null;
  tests: { score: number; total: number } | null;
  firstTry: { score: number; total: number } | null;
  testsTaken: number;
  sawAnswers: number;
  days: number;
  usualDays: number | null;
  /** Titles of tasks answered in the same words as another student. */
  sameAsAnother: string[];
  /** Null while they are changing it. */
  work: ReviewItem | null;
}

/**
 * A picture or video on a simulation or a task. A video is one of our uploads
 * or a YouTube/Vimeo link; on a task, the caption explains what it shows.
 */
export interface MediaItem {
  kind: 'image' | 'video';
  url: string;
  caption?: string | null;
}

export const SIMULATION_MEDIA_MAX = 12;
export const TASK_MEDIA_MAX = 6;

export interface TaskDraft {
  id?: string;
  title: string;
  brief: string;
  handIn: string | null;
  learn: string[];
  /** What the student does, step by step. */
  steps: string[];
  /** Pages to read and quick checks, with the answers. */
  pages: PageDraft[];
  /** How students may hand it in. */
  handInKinds: HandInKind[];
  /** Videos and pictures that explain this task. */
  media: MediaItem[];
  /** Which files a hand-in may be, when files are allowed. */
  fileTypes: FileType[];
  minutes: number;
}

export interface CompanySim {
  id: string;
  slug: string;
  title: string;
  summary: string;
  about: string | null;
  coverUrl: string | null;
  videoUrl: string | null;
  media: MediaItem[];
  field: string;
  level: SimLevel;
  hours: number;
  skills: string[];
  status: SimStatus;
  reviewNote: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  editable: boolean;
  tasks: (TaskDraft & { id: string; position: number })[];
}

export interface SimInput {
  title: string;
  summary: string;
  about?: string | null;
  coverUrl?: string | null;
  videoUrl?: string | null;
  media?: MediaItem[];
  field: string;
  level: SimLevel;
  hours: number;
  skills: string[];
  tasks: {
    title: string;
    brief: string;
    handIn?: string | null;
    learn?: string[];
    steps?: string[];
    pages?: PageDraft[];
    handInKinds?: HandInKind[];
    media?: MediaItem[];
    fileTypes?: FileType[];
    minutes: number;
  }[];
}

export interface SharedWork {
  sharedAt: string;
  runId: string;
  student: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    city: string | null;
    college: string | null;
    course: string | null;
    batch: string | null;
    cgpa: number | null;
    /** Their recorded introduction, when they have applied to this company and made one. */
    introVideo?: { url: string; seconds: number | null } | null;
  };
  simulation: { title: string; field: string; company: string };
  certificateCode: string | null;
  completedAt: string | null;
  tasks: { title: string; answer: string | null; link: string | null; fileUrl: string | null; fileName: string | null }[];
  explainHow: string | null;
  explainChange: string | null;
}

/** A try at a test a student sent the company, every answer written out. */
export interface SentTest {
  id: string;
  runId: string;
  sentAt: string;
  takenAt: string;
  /** Which try this was, of how many they have had. */
  attempt: number;
  tries: number;
  score: number;
  total: number;
  simulation: string;
  task: string;
  test: string;
  student: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    city: string | null;
    college: string | null;
    course: string | null;
    batch: string | null;
  };
  questions: {
    prompt: string;
    kind: 'text' | 'choice' | 'sort' | 'order';
    answer: string[];
    right: string[];
    /** Null for a written answer: it is for the company to judge. */
    correct: boolean | null;
  }[];
}

/** A student's work on one simulation, in a line: for beside their name in a list. */
export interface StudentWorkLine {
  runId: string;
  candidateId: string;
  simulation: string;
  /** Whose simulation, when it is not this company's own. */
  company: string | null;
  status: RunStatus;
  score: number | null;
  total: number | null;
}

export interface StudentWork extends Omit<StudentWorkLine, 'candidateId'> {
  handedIn: boolean;
  shared: boolean;
  submittedAt: string | null;
  completedAt: string | null;
  certificateCode: string | null;
  reviewNote: string | null;
  /** What they handed in; null when the company may not read it, or it is being changed. */
  item: ReviewItem | null;
  tests: SentTest[];
}

/** Everything one student has brought to the company. Parts the person cannot open are empty. */
export interface CompanyStudent {
  student: SharedWork['student'];
  applications: {
    id: string;
    status: AppStatus;
    appliedAt: string;
    resumeUrl: string | null;
    job: { id: string; title: string; jobType: string };
  }[];
  work: StudentWork[];
  interviews: CompanyInvite[];
  offers: CompanyOffer[];
}

/** What is waiting for the company today, and where its hiring stands. */
/** The overview's pictures. Parts this person cannot open come back empty. */
export interface CompanyDashboard {
  /** Eight rolling weeks, oldest first: the last is the seven days to now. */
  weeks: { from: string; applied: number; handedIn: number; started: number }[];
  /** Where every applicant stands now. Null without Jobs. */
  stages: Record<'fresh' | 'shortlisted' | 'interviewing' | 'offered' | 'joined' | 'out', number> | null;
  applicants: number;
  /** Students who first opened a job or simulation in the last seven days. */
  openedThisWeek: number;
  /** The next seven days, soonest first. */
  comingUp: { kind: 'interview' | 'offer' | 'deadline'; at: string; title: string; line: string; to: string }[];
}

export interface HiringToday {
  applicants: { jobId: string; title: string; count: number }[];
  verdicts: { inviteId: string; student: string; role: string; round: string }[];
  /** Still to come today, soonest first. */
  interviewsToday: { inviteId: string; student: string; role: string; round: string; startsAt: string }[];
  /** In a round both sides attend, with no time set. */
  toSchedule: { inviteId: string; student: string; role: string; round: string }[];
  cleared: { inviteId: string; student: string; role: string }[];
  simulations: { id: string; title: string }[];
  interviewing: number;
  invited: number;
  offersWaiting: number;
  offersAccepted: number;
}

type Group = { rows: { label: string; count: number }[]; missing: number };
export type RunStatus = 'ACTIVE' | 'IN_REVIEW' | 'NEEDS_WORK' | 'COMPLETED' | 'LEFT';
type WrittenOut = SentTest['questions'];

/** How a simulation is being used. Counts cover everyone; names only those who chose to show the company. */
export interface SimAnalytics {
  simulation: { id: string; title: string; status: SimStatus; publishedAt: string | null };
  status: {
    opened: number;
    openedThisWeek: number;
    stoppedAt: StoppedAt | null;
    waitingSince: string | null;
    started: number;
    working: number;
    stalled: number;
    toReview: number;
    changesAsked: number;
    verified: number;
    left: number;
    completionRate: number | null;
    medianDaysToFinish: number | null;
    rating: number | null;
    ratings: number;
    stalledAfterDays: number;
  };
  weeks: { week: string; started: number; finished: number }[];
  who: { colleges: Group; courses: Group; branches: Group; cities: Group; classOf: Group; levels: Group };
  tasks: {
    id: string;
    position: number;
    title: string;
    reached: number;
    handedIn: number;
    tests: {
      id: string;
      title: string;
      graded: boolean;
      takers: number;
      firstTry: number | null;
      latest: number | null;
      averageTries: number | null;
      sawAnswers: number;
      sent: number;
      questions: { prompt: string; kind: WrittenOut[number]['kind']; firstTryRight: number | null }[];
    }[];
  }[];
  students: {
    runId: string;
    candidateId: string;
    name: string;
    email: string;
    phone: string | null;
    college: string | null;
    course: string | null;
    batch: string | null;
    city: string | null;
    status: RunStatus;
    why: 'handed-in' | 'shared' | 'sent-a-test';
    startedAt: string;
    lastActiveAt: string;
    completedAt: string | null;
    tasksDone: number;
    tasks: {
      taskId: string;
      handedInAt: string | null;
      tests: {
        pageId: string;
        title: string;
        tries: number;
        visible: { number: number; score: number; total: number; sent: boolean }[];
        latest: { score: number; total: number } | null;
        sawAnswers: boolean | null;
        answers: { number: number; questions: WrittenOut } | null;
      }[];
    }[];
  }[];
  anonymous: number;
}

export interface SimToCheck {
  id: string;
  title: string;
  summary: string;
  about: string | null;
  coverUrl: string | null;
  videoUrl: string | null;
  media: MediaItem[];
  field: string;
  level: SimLevel;
  hours: number;
  skills: string[];
  submittedAt: string | null;
  company: { id: string; name: string; status: string };
  tasks: {
    position: number;
    title: string;
    brief: string;
    handIn: string | null;
    learn: string[];
    steps: string[];
    media: MediaItem[];
    /** Pages to read and tests, with the right answers - the reviewer sees them all. */
    pages: PageDraft[];
    handInKinds: HandInKind[];
    fileTypes: FileType[];
    minutes: number;
  }[];
}

export const STATUS_LABEL: Record<SimStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'With Apli.ai',
  CHANGES_ASKED: 'Changes asked',
  LIVE: 'Live',
  RETIRED: 'Retired',
};

const base = '/company-app';

export const companyAppApi = {
  overview: () => api.get<CompanyOverview>(`${base}/overview`),
  today: () => api.get<HiringToday>(`${base}/today`),
  dashboard: () => api.get<CompanyDashboard>(`${base}/dashboard`),
  studentWork: () => api.get<{ work: StudentWorkLine[] }>(`${base}/students`).then((r) => r.work),
  student: (id: string) => api.get<CompanyStudent>(`${base}/students/${id}`),
  simulations: () => api.get<{ simulations: CompanySimRow[] }>(`${base}/simulations`).then((r) => r.simulations),
  simulation: (id: string) => api.get<CompanySim>(`${base}/simulations/${id}`),
  create: (body: SimInput) => api.post<CompanySim>(`${base}/simulations`, body),
  update: (id: string, body: SimInput) => api.put<CompanySim>(`${base}/simulations/${id}`, body),
  remove: (id: string) => api.delete(`${base}/simulations/${id}`),
  act: (id: string, action: 'submit' | 'withdraw' | 'retire') => api.post<CompanySim>(`${base}/simulations/${id}/${action}`),
  reviews: () => api.get<{ reviews: HandedIn[] }>(`${base}/reviews`).then((r) => r.reviews),
  decide: (runId: string, decision: 'approve' | 'changes', note?: string) =>
    api.post<{ reviews: HandedIn[] }>(`${base}/reviews/${runId}`, { decision, note }).then((r) => r.reviews),
  shared: () => api.get<{ shared: SharedWork[] }>(`${base}/shared`).then((r) => r.shared),
  tests: () => api.get<{ tests: SentTest[] }>(`${base}/tests`).then((r) => r.tests),
  analytics: (id: string) => api.get<SimAnalytics>(`${base}/simulations/${id}/analytics`),
  uploadCover: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api.upload<{ url: string }>(`${base}/uploads/cover`, form).then((r) => r.url);
  },
  /** A picture (up to 4 MB) or a video (up to 50 MB) for a simulation or a task. */
  uploadMedia: (kind: 'image' | 'video', file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api.upload<{ url: string }>(`${base}/uploads/media?kind=${kind}`, form).then((r) => r.url);
  },
};

export const simulationCheckApi = {
  queue: () => api.get<{ simulations: SimToCheck[] }>('/platform/simulations').then((r) => r.simulations),
  decide: (id: string, decision: 'approve' | 'changes', note?: string) =>
    api.post<{ simulations: SimToCheck[] }>(`/platform/simulations/${id}`, { decision, note }).then((r) => r.simulations),
};
