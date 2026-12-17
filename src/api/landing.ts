import { api } from './client';

type Tone = 'blue' | 'green' | 'orange' | 'violet';

/** What the public home page shows, straight from the database. */
export interface LandingData {
  companies: { name: string; logoUrl: string | null; tile: string; tone: Tone; sector: string | null; simulations: number; fields: string[]; line: string }[];
  simulations: { slug: string; title: string; field: string; level: string; hours: number; tasks: number; skills: string[]; company: string; logoUrl: string | null; tile: string; tone: Tone }[];
  hero: { title: string; company: string; tile: string; tone: Tone; field: string; hours: number; tasks: string[]; taskCount: number } | null;
  reviews: { stars: number; quote: string; who: string; on: string }[];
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
