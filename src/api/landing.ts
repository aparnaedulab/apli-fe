import { api } from './client';

type Tone = 'blue' | 'green' | 'orange' | 'violet';

/** What the public home page shows, straight from the database. */
export interface LandingData {
  companies: { name: string; logoUrl: string | null; tile: string; tone: Tone; sector: string | null; simulations: number; fields: string[]; line: string }[];
  simulations: { slug: string; title: string; field: string; level: string; hours: number; tasks: number; skills: string[]; company: string; logoUrl: string | null; tile: string; tone: Tone }[];
  hero: { title: string; company: string; tile: string; tone: Tone; field: string; hours: number; tasks: string[]; taskCount: number } | null;
  reviews: { stars: number; quote: string; who: string; on: string }[];
  /** Text the platform team reworded; an empty field means the page's own words. */
  text?: HomeText;
  hours: { min: number; max: number } | null;
  totals: {
    started: number;
    finished: number;
    shared: number;
    students: number;
    studentsFinished: number;
    studentsGoing: number;
    studentsNotStarted: number;
    topField: string | null;
  };
}

export const landingApi = {
  get: () => api.get<LandingData>('/public/landing'),
};

export interface HomeText {
  eyebrow: string;
  title1: string;
  title2: string;
  lede: string;
  final: string;
  tagline: string;
  notice: string;
}

export type HomeReviewStatus = 'PENDING' | 'APPROVED' | 'HIDDEN';
export interface HomeReview {
  id: string;
  stars: number;
  quote: string;
  on: string;
  who: string;
  /** The home page shows four and five stars only. */
  shown: boolean;
  updatedAt: string;
  decidedAt: string | null;
}
export interface HomeAdmin {
  text: HomeText;
  status: HomeReviewStatus;
  reviews: HomeReview[];
  counts: Record<HomeReviewStatus, number>;
}

/** The home page from the platform console. */
export const homeAdminApi = {
  get: (status: HomeReviewStatus) => api.get<HomeAdmin>(`/platform/home?status=${status}`),
  saveText: (text: HomeText) => api.put<{ text: HomeText }>('/platform/home/text', text),
  decide: (id: string, decision: HomeReviewStatus) => api.post<{ counts: HomeAdmin['counts'] }>(`/platform/home/reviews/${id}`, { decision }),
};
