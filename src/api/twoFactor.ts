import { api } from './client';

/** The signed-in person's own two-factor setting: /api/auth/two-factor. */
export interface TwoFactorState {
  enabled: boolean;
  enabledAt: string | null;
  recoveryLeft: number;
}
export const twoFactorApi = {
  state: () => api.get<TwoFactorState>('/auth/two-factor'),
  setup: () => api.post<{ key: string; uri: string }>('/auth/two-factor/setup'),
  enable: (code: string) => api.post<{ enabled: true; recovery: string[] }>('/auth/two-factor/enable', { code }),
  disable: (password: string, code: string) => api.post<{ enabled: false }>('/auth/two-factor/disable', { password, code }),
};
