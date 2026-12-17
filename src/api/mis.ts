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
  colleges: (ReadinessGroup & { id: string; name: string })[];
  batches: (ReadinessGroup & { id: string; name: string; graduationYear: number | null; college: string | null })[];
}

export interface MisOptions {
  colleges: { id: string; name: string }[];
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
};
