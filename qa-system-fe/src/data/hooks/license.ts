import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LicenseStatus } from '@/domain/schemas';
import { demoRepo, licenseRepo, type DemoInfo } from '../repositories';
import { qk } from '../keys';
import type { DomainError } from '../errors';

export type { LicenseStatus } from '@/domain/schemas';

/** QA-41: license status (public). Key ['license']. */
export function useLicense() {
  return useQuery<LicenseStatus, DomainError>({ queryKey: qk.license, queryFn: licenseRepo.get, retry: false });
}

/** QA-43: activates or replaces the license key; refreshes the license and the session. */
export function useActivateLicense() {
  const qc = useQueryClient();
  return useMutation<LicenseStatus, DomainError, string>({
    mutationFn: licenseRepo.activate,
    onSuccess: (status) => {
      qc.setQueryData(qk.license, status);
      return Promise.all([qc.invalidateQueries({ queryKey: qk.license }), qc.invalidateQueries({ queryKey: qk.me })]);
    },
  });
}

export type { DemoInfo } from '../repositories';

/** D-34: demo mode and the public demo credentials (only filled when the server runs with QA_DEMO=1). */
export function useDemo() {
  return useQuery<DemoInfo, DomainError>({ queryKey: qk.demo, queryFn: demoRepo.get, staleTime: Infinity, retry: false });
}
