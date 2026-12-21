import { api } from './client';

/** Email to a chosen list of people: /api/admin/mail-out. */
export type AudienceKind = 'STUDENTS' | 'PLACEMENT_CELLS' | 'UNIVERSITY_ADMINS' | 'RECRUITERS';
export interface Audience {
  kind: AudienceKind;
  tenantId?: string;
  collegeIds?: string[];
  batchIds?: string[];
  graduationYears?: number[];
}
export interface MailPreview {
  count: number;
  sample: string[];
  tooMany: boolean;
  max: number;
  mailReady: boolean;
}
export interface MailCampaign {
  id: string;
  subject: string;
  audience: Audience;
  recipients: number;
  sent: number;
  failed: number;
  status: 'SENDING' | 'DONE';
  lastError: string | null;
  createdAt: string;
  finishedAt: string | null;
  sentBy: string | null;
}

export const mailOutApi = {
  preview: (audience: Audience) => api.post<MailPreview>('/admin/mail-out/preview', { audience }),
  send: (data: { audience: Audience; subject: string; body: string }) =>
    api.post<{ campaign: { id: string; recipients: number } }>('/admin/mail-out', data),
  list: () => api.get<{ campaigns: MailCampaign[] }>('/admin/mail-out'),
};
