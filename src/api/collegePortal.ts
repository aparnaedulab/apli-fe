import { api } from './client';

/** A college's branded sign-in page, set up by its placement officer: /api/campus/portal. */
export interface CollegePortal {
  name: string;
  code: string;
  city: string;
  portalSlug: string | null;
  portalLive: boolean;
  logoUrl: string | null;
  brandColor: string | null;
  tagline: string | null;
  supportEmail: string | null;
  supportPhone: string | null;
  officeHours: string | null;
  suggestedSlug: string;
  tenant: { name: string; shortName: string | null; brandColor: string };
}
export interface PortalForm {
  portalSlug: string;
  portalLive: boolean;
  logoUrl: string;
  brandColor: string;
  tagline: string;
  supportEmail: string;
  supportPhone: string;
  officeHours: string;
}

export const collegePortalApi = {
  get: () => api.get<CollegePortal>('/campus/portal'),
  save: (f: PortalForm) => api.put<CollegePortal>('/campus/portal', f),
  logo: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api.upload<{ url: string }>('/campus/portal/logo', form);
  },
};
