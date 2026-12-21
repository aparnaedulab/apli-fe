import { api } from './client';

export type Level = 'ok' | 'warn' | 'fail';
export interface SystemCheck {
  key: 'database' | 'uploads' | 'disk' | 'backup' | 'mail';
  label: string;
  level: Level;
  detail: string;
}
export interface LastBackup {
  at: string;
  ok: boolean;
  name?: string;
  databaseBytes?: number;
  uploadsBytes?: number;
  offsite?: 'copied' | 'failed' | 'off';
  error?: string;
}
export interface SystemReport {
  checks: SystemCheck[];
  backup: LastBackup | null;
  alerts: { bell: boolean; webhook: boolean };
  uptimeSeconds: number;
  version: string | null;
}

export const systemApi = {
  get: () => api.get<SystemReport>('/platform/system'),
};
