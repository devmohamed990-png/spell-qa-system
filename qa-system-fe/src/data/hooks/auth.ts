import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { AdminUser } from '@/domain/schemas';
import { adminRepo, authRepo, type CreateUserBody, type MeResponse, type Memberships, type UpdateUserBody, type UserDirectoryEntry } from '../repositories';
import { qk } from '../keys';
import { isDomainError, type DomainError } from '../errors';

/** Drops everything cached except the session query itself (a cleared `me` would orphan mounted observers). */
function resetCache(qc: QueryClient, me: MeResponse | null) {
  void qc.cancelQueries();
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
  qc.setQueryData(qk.me, me);
}

/** Current session: the user, or null when not signed in (401). Key ['auth','me']. */
export function useMe() {
  return useQuery<MeResponse | null, DomainError>({
    queryKey: qk.me,
    queryFn: async () => {
      try {
        return await authRepo.me();
      } catch (e) {
        if (isDomainError(e) && e.status === 401) return null;
        throw e;
      }
    },
    retry: false,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation<MeResponse, DomainError, { username: string; password: string; remember?: boolean }>({
    mutationFn: authRepo.login,
    onSuccess: (me) => {
      resetCache(qc, me); // nothing cached by a previous user survives a sign-in
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation<void, DomainError, void>({
    mutationFn: async () => {
      await authRepo.logout();
    },
    onSettled: () => resetCache(qc, null),
  });
}

export function useChangePassword() {
  const qc = useQueryClient();
  return useMutation<void, DomainError, { currentPassword: string; newPassword: string }>({
    mutationFn: async (body) => {
      await authRepo.changePassword(body);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.me }),
  });
}

/* ------------------------------------------------------------------ administration */
export function useAdminUsers() {
  return useQuery<AdminUser[], DomainError>({ queryKey: qk.adminUsers, queryFn: adminRepo.list });
}

/** Active users (id, name, username) for "Add member" pickers; platform admin or any QA_MANAGER. */
export function useUserDirectory() {
  return useQuery<UserDirectoryEntry[], DomainError>({ queryKey: qk.userDirectory, queryFn: adminRepo.directory });
}

function useAdminMutation<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation<R, DomainError, V>({
    mutationFn: fn,
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: qk.adminUsers }), qc.invalidateQueries({ queryKey: qk.userDirectory }), qc.invalidateQueries({ queryKey: qk.platform }), qc.invalidateQueries({ queryKey: qk.me })]),
  });
}

/** QA-35 */
export const useCreateUser = () => useAdminMutation<CreateUserBody, AdminUser>(adminRepo.create);
export const useUpdateUser = () => useAdminMutation<UpdateUserBody, AdminUser>(adminRepo.update);
/** QA-38: `memberships` is the full list of the user. */
export const useUpdateMemberships = () => useAdminMutation<{ id: string; memberships: Memberships }, AdminUser>((v) => adminRepo.memberships(v.id, v.memberships));
/** QA-36 */
export const useSetUserPassword = () => useAdminMutation<{ id: string; password: string }, void>(async (v) => { await adminRepo.setPassword(v.id, v.password); });
export const useUnlockUser = () => useAdminMutation<{ id: string }, void>(async (v) => { await adminRepo.unlock(v.id); });
