import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { isDomainError } from './errors';
import { qk } from './keys';

export function createQueryClient(): QueryClient {
  /** Global session handling: 401 UNAUTHENTICATED signs the UI out; 403 PASSWORD_CHANGE_REQUIRED refetches /me. */
  const onError = (err: unknown) => {
    if (!isDomainError(err)) return;
    if (err.status === 401 && err.code === 'UNAUTHENTICATED') qc.setQueryData(qk.me, null);
    else if (err.status === 403 && err.code === 'LICENSE_REQUIRED') void qc.invalidateQueries({ queryKey: qk.license });
    else if (err.status === 403 && err.code === 'PASSWORD_CHANGE_REQUIRED') void qc.invalidateQueries({ queryKey: qk.me });
  };
  const qc: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        refetchOnWindowFocus: true,
        retry: (count, err) => !(isDomainError(err) && err.status >= 400 && err.status < 500) && count < 2,
      },
      mutations: { retry: false },
    },
  });
  return qc;
}
