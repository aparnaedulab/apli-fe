import { api } from './client';

/** The university's own departments, whose placement cells the university admin can open. */
export interface Department {
  id: string;
  name: string;
  code: string;
  city: string;
  students: number;
  /** Separate placement-cell logins the department already has. */
  placementTeam: number;
}

export interface DepartmentList {
  /** full: inside as the placement officer; read: as the read-only Viewer. */
  access: 'full' | 'read';
  departments: Department[];
}

export const departmentsApi = {
  list: () => api.get<DepartmentList>('/admin/departments'),
  enter: (id: string) => api.post<{ actingUnit: { collegeId: string; name: string } }>(`/admin/departments/${id}/enter`, {}),
  leave: () => api.post<{ ok: true }>('/auth/acting/leave', {}),
};
