import { api } from './client';

/** The MIS console: /api/mis. */

export type Band = 'READY' | 'NEARLY' | 'NOT_YET' | 'NOT_MEASURED';
export type AreaKey = 'aptitude' | 'subject' | 'communication' | 'work' | 'interview';

export interface ReadinessGroup {
  students: number;
  measured: number;
  average: number | null;
  ready: number;
  nearly: number;
  notYet: number;
  notMeasured: number;
  areas: Record<AreaKey, { average: number | null; measured: number }>;
}

export interface ReadinessReport {
  readyAt: number;
  nearlyAt: number;
  areaLabels: Record<AreaKey, string>;
  total: ReadinessGroup;
  /** The university's own departments come first, marked unit. */
  colleges: (ReadinessGroup & { id: string; name: string; unit: boolean })[];
  /** By course and branch, from each student's own record. */
  departments: ReadinessDepartment[];
  batches: (ReadinessGroup & { id: string; name: string; graduationYear: number | null; college: string | null })[];
}

export type ReadinessDepartment = ReadinessGroup & { course: string | null; branch: string | null };

export interface MisOptions {
  colleges: { id: string; name: string; unit?: boolean }[];
  batches: { id: string; name: string; collegeId: string | null; graduationYear: number | null; students: number }[];
  tests: { id: string; title: string; stream: string; minutes: number; proctored: boolean }[];
  drives: { id: string; title: string; status: string; scheduledAt: string | null; company: string; college: string; roles: number }[];
}

export interface Schedule {
  id: string;
  test: { id: string; title: string; stream: string; minutes: number };
  batch: { id: string; name: string; college: string | null };
  opensAt: string;
  closesAt: string;
  note: string | null;
  state: 'UPCOMING' | 'OPEN' | 'CLOSED';
  students: number;
  onTime: number;
  late: number;
  started: number;
  notStarted: number;
  averagePercent: number | null;
  setBy?: 'COLLEGE' | 'UNIVERSITY';
  /** Whether this desk set it, and so may remove it. */
  mine?: boolean;
}

export interface ScheduleDetail {
  id: string;
  test: { id: string; title: string; minutes: number; questions: number };
  batch: { id: string; name: string };
  opensAt: string;
  closesAt: string;
  students: { candidateId: string; name: string; rollNo: string | null; status: 'ON_TIME' | 'LATE' | 'STARTED' | 'NOT_STARTED'; percent: number | null }[];
  averagePercent: number | null;
  sections: { name: string; percent: number | null }[];
  hardest: { id: string; section: string; stem: string; answered: number; right: number; percent: number | null }[];
}

/** What the scheduling form offers. */
export type ScheduleOptions = Pick<MisOptions, 'colleges' | 'batches' | 'tests'>;

export interface ScheduleApi {
  list: () => Promise<Schedule[]>;
  set: (data: { testId: string; batchIds: string[]; opensAt: string; closesAt: string; note?: string }) => Promise<Schedule[]>;
  remove: (id: string) => Promise<void>;
  detail: (id: string) => Promise<ScheduleDetail>;
  file?: () => Promise<unknown>;
}

export interface DriveReadiness {
  drive: { id: string; title: string; company: string; scheduledAt: string | null };
  tests: string[];
  skills: string[];
  inSeason: number;
  eligible: number;
  ready: number;
  nearly: number;
  notYet: number;
  notMeasured: number;
  note: string | null;
  /** Students who chose to share their readiness with the college: only they are named. */
  shared: number;
  notShared: number;
  students: {
    candidateId: string;
    name: string;
    email: string;
    rollNo: string | null;
    batch: string;
    branch: string | null;
    verified: boolean;
    overall: number | null;
    score: number | null;
    band: Band;
    unmeasured: string[];
    missingSkills: string[];
    roles: string[];
  }[];
}

const q = (p: Record<string, string>) => {
  const s = new URLSearchParams(Object.entries(p).filter(([, v]) => v));
  return s.toString() ? `?${s}` : '';
};

export const misApi = {
  options: () => api.get<MisOptions>('/mis/options'),
  readiness: (f: { collegeId: string; batchId: string }) => api.get<ReadinessReport>(`/mis/readiness${q(f)}`),
  readinessFile: (f: { collegeId: string; batchId: string }) => api.download(`/mis/readiness.xlsx${q(f)}`, 'readiness.xlsx'),
  schedules: () => api.get<Schedule[]>('/mis/schedules'),
  schedulesFile: () => api.download('/mis/schedules.xlsx', 'scheduled-tests.xlsx'),
  schedule: (data: { testId: string; batchIds: string[]; opensAt: string; closesAt: string; note?: string }) =>
    api.post<Schedule[]>('/mis/schedules', data),
  unschedule: (id: string) => api.delete<void>(`/mis/schedules/${id}`),
  drive: (id: string) => api.get<DriveReadiness>(`/mis/drives/${id}`),
  driveFile: (id: string) => api.download(`/mis/drives/${id}/export`, 'drive-readiness.xlsx'),
  targets: () => api.get<TargetReport>('/mis/targets'),
  saveTargets: (t: TargetValues) => api.put<TargetReport>('/mis/targets', t),
  resetTargets: () => api.delete<TargetReport>('/mis/targets'),
  compare: (collegeIds: string[]) => api.get<Comparison>(`/mis/compare?colleges=${collegeIds.map(encodeURIComponent).join(',')}`),
};

/** The university's scheduled tests, for the shared screen. */
export const misScheduleApi: ScheduleApi = {
  list: misApi.schedules,
  set: misApi.schedule,
  remove: misApi.unschedule,
  detail: (id) => api.get<ScheduleDetail>(`/mis/schedules/${id}`),
  file: misApi.schedulesFile,
};

/** A college setting tests for its own batches: /api/campus/tests. */
export interface CampusTestOptions {
  tests: (MisOptions['tests'][number] & { ours: boolean })[];
  batches: { id: string; name: string; course: string | null; graduationYear: number | null; students: number }[];
}

export const campusTestApi = {
  options: () => api.get<CampusTestOptions>('/campus/tests/options'),
};

export const campusScheduleApi: ScheduleApi = {
  list: () => api.get<Schedule[]>('/campus/tests/schedules'),
  set: (data) => api.post<Schedule[]>('/campus/tests/schedules', data),
  remove: (id) => api.delete<void>(`/campus/tests/schedules/${id}`),
  detail: (id) => api.get<ScheduleDetail>(`/campus/tests/schedules/${id}`),
};

/** Who is ready for a company or a drive, among a college's own students: /api/campus/ready. */
export interface CampusReadyOptions {
  drives: MisOptions['drives'];
  companies: { id: string; name: string; roles: number }[];
}

export const campusReadyApi = {
  options: () => api.get<CampusReadyOptions>('/campus/ready'),
  drive: (id: string) => api.get<DriveReadiness>(`/campus/ready/drives/${id}`),
  departments: () => api.get<CollegeDepartments>('/campus/ready/departments'),
  company: (id: string) => api.get<Omit<DriveReadiness, 'drive'> & { company: { id: string; name: string }; roles: string[] }>(`/campus/ready/companies/${id}`),
};

/** Up to four colleges side by side, against the university: /api/mis/compare. */
export interface ComparePlacement {
  pool: number;
  placed: number;
  placedPct: number | null;
  medianCtc: number | null;
  recruiters: number;
  internships: number;
}
export interface CompareInterviews {
  sat: number;
  cleared: number;
  clearedPct: number | null;
  practised: number;
  practisedPct: number | null;
  sessions: number;
}
export interface Comparison {
  year: number | null;
  colleges: {
    id: string;
    name: string;
    code: string | null;
    readiness: ReadinessGroup;
    placement: ComparePlacement;
    interviews: CompareInterviews;
    gaps: { skill: string; demandPct: number; coveragePct: number | null }[];
  }[];
  university: { readiness: ReadinessGroup; placement: ComparePlacement; interviews: CompareInterviews; gaps: Comparison['colleges'][number]['gaps'] };
  areaLabels: Record<string, string>;
  readyAt: number;
}

/** A college's own measured readiness, by department and batch: /api/campus/ready/departments. */
export type CollegeDepartments = Pick<ReadinessReport, 'readyAt' | 'nearlyAt' | 'areaLabels' | 'total' | 'departments' | 'batches'>;

/** Outcome targets: /api/mis/targets. */
export type TargetKey = 'modules' | 'completions' | 'placed' | 'companies' | 'simulations';
export type TargetValues = Record<TargetKey, number> & { startsOn: string | null; dueBy: string | null };
export interface TargetReport {
  targets: TargetValues & { isDefault: boolean };
  elapsedPct: number | null;
  rows: {
    key: TargetKey;
    label: string;
    value: number;
    target: number;
    pct: number;
    note: string;
    expected: number | null;
    pace: 'DONE' | 'ON_PACE' | 'BEHIND' | null;
    platformWide: boolean;
  }[];
}

/** Engagement against performance, for a college: /api/campus/ready/engagement. */
export type EngagementGroup = 'ACTIVE_ON_TRACK' | 'ACTIVE_STRUGGLING' | 'ACTIVE_NEW' | 'QUIET_ON_TRACK' | 'QUIET_BEHIND';
export interface EngagementSummary {
  students: number;
  active: number;
  activePct: number | null;
  medianDays: number | null;
  readinessActive: number | null;
  readinessQuiet: number | null;
  counts: Record<EngagementGroup, number>;
}
export interface EngagementReport {
  windowDays: number;
  activeDays: number;
  onTrackAt: number;
  total: EngagementSummary;
  batches: (EngagementSummary & { id: string; name: string; graduationYear: number | null })[];
  named: Partial<Record<EngagementGroup, { candidateId: string; name: string; readiness: number | null }[]>>;
  sharing: number;
}
export const engagementApi = { get: () => api.get<EngagementReport>('/campus/ready/engagement') };
