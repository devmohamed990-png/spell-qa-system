import type {
  CollectionDoc, CollectionName, CompanyBundle, CompanyDoc, Consignment, CreateCompanyBody, EvaluationTemplate, PerformanceEvaluation,
  PlatformDoc, RepeatGroup, Supplier,
} from '@/domain/schemas';
import type { AdminUser, AppUser, LicenseStatus, Role } from '@/domain/schemas';
import { authRequest, request } from './api';

export interface CollectionTypes {
  company: CompanyDoc;
  consignments: CollectionDoc<Consignment>;
  suppliers: CollectionDoc<Supplier>;
  evaluations: CollectionDoc<PerformanceEvaluation>;
  'repeat-groups': CollectionDoc<RepeatGroup>;
}

const c = (id: string) => `/companies/${encodeURIComponent(id)}`;

/** Repositories: the only code that talks to /api/data. */
export const platformRepo = {
  get: () => request<PlatformDoc>('GET', '/platform'),
  put: (doc: PlatformDoc) => request<PlatformDoc>('PUT', '/platform', doc),
};

export const companyRepo = {
  get: <K extends CollectionName>(companyId: string, name: K) => request<CollectionTypes[K]>('GET', `${c(companyId)}/${name}`),
  put: <K extends CollectionName>(companyId: string, name: K, doc: CollectionTypes[K]) =>
    request<CollectionTypes[K]>('PUT', `${c(companyId)}/${name}`, doc),
  create: (body: CreateCompanyBody) => request<{ company: CompanyDoc['company'] }>('POST', '/companies', body),
  exportBundle: (companyId: string) => request<CompanyBundle>('GET', `${c(companyId)}/export`),
  importBundle: (companyId: string, bundle: CompanyBundle) => request<{ ok: true }>('POST', `${c(companyId)}/import`, bundle),
  reset: (companyId: string) => request<{ ok: true }>('POST', `${c(companyId)}/reset`),
};

export type { EvaluationTemplate };

export interface MeResponse { user: AppUser; mustChangePassword: boolean; remember?: boolean }
export interface UserDirectoryEntry { id: string; name: string; username: string }
export type Memberships = { companyId: string; role: Role }[];
export interface CreateUserBody { name: string; title: string; username: string; password: string; platformAdmin: boolean; memberships: Memberships }
export interface UpdateUserBody { id: string; name: string; title: string; platformAdmin: boolean; active: boolean }

const u = (id: string) => `/api/admin/users/${encodeURIComponent(id)}`;
export const authRepo = {
  me: () => authRequest<MeResponse>('GET', '/api/auth/me'),
  login: (body: { username: string; password: string; remember?: boolean }) => authRequest<MeResponse>('POST', '/api/auth/login', body),
  logout: () => authRequest<{ ok: true }>('POST', '/api/auth/logout'),
  changePassword: (body: { currentPassword: string; newPassword: string }) => authRequest<{ ok: true }>('POST', '/api/auth/change-password', body),
};
export const adminRepo = {
  list: () => authRequest<AdminUser[]>('GET', '/api/admin/users'),
  directory: () => authRequest<UserDirectoryEntry[]>('GET', '/api/admin/users/directory'),
  create: (body: CreateUserBody) => authRequest<AdminUser>('POST', '/api/admin/users', body),
  update: ({ id, ...body }: UpdateUserBody) => authRequest<AdminUser>('PUT', u(id), body),
  memberships: (id: string, memberships: Memberships) => authRequest<AdminUser>('PUT', `${u(id)}/memberships`, { memberships }),
  setPassword: (id: string, password: string) => authRequest<{ ok: true }>('POST', `${u(id)}/password`, { password }),
  unlock: (id: string) => authRequest<{ ok: true }>('POST', `${u(id)}/unlock`),
};

export const licenseRepo = {
  get: () => authRequest<LicenseStatus>('GET', '/api/license'),
  activate: (key: string) => authRequest<LicenseStatus>('POST', '/api/license/activate', { key }),
};

export interface DemoInfo { demo: boolean; username?: string; password?: string }
export const demoRepo = { get: () => authRequest<DemoInfo>('GET', '/api/demo') };
