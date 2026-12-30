import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { CollectionName } from '@/domain/schemas';
import { companyRepo, type CollectionTypes } from '../repositories';
import { qk } from '../keys';
import { isStale, type DomainError } from '../errors';

export function useCollectionDoc<K extends CollectionName>(companyId: string, name: K) {
  return useQuery<CollectionTypes[K], DomainError>({
    queryKey: qk.collection(companyId, name),
    queryFn: () => companyRepo.get(companyId, name),
    enabled: !!companyId,
  });
}

async function currentDoc<K extends CollectionName>(qc: QueryClient, companyId: string, name: K): Promise<CollectionTypes[K]> {
  const key = qk.collection(companyId, name);
  return (qc.getQueryData<CollectionTypes[K]>(key) ?? (await qc.fetchQuery({ queryKey: key, queryFn: () => companyRepo.get(companyId, name), staleTime: 0 }))) as CollectionTypes[K];
}

/** Read the cached doc (or fetch it), apply `update`, PUT with the revision that was read. A stale revision gives 409 STALE_REVISION. */
export async function saveItems<K extends Exclude<CollectionName, 'company'>>(
  qc: QueryClient, companyId: string, name: K, update: (items: CollectionTypes[K]['items']) => CollectionTypes[K]['items'],
): Promise<CollectionTypes[K]> {
  const doc = await currentDoc(qc, companyId, name);
  const next = await companyRepo.put(companyId, name, { ...doc, items: update(doc.items) } as CollectionTypes[K]);
  qc.setQueryData(qk.collection(companyId, name), next);
  return next;
}

export function upsertById<T extends { id: string }>(items: T[], item: T): T[] {
  return items.some((x) => x.id === item.id) ? items.map((x) => (x.id === item.id ? item : x)) : [...items, item];
}

/** Mutation helper: on 409 the whole company scope is refetched, so the UI shows the latest state. */
export function useItemsMutation<K extends Exclude<CollectionName, 'company'>, V>(
  companyId: string, name: K, apply: (items: CollectionTypes[K]['items'], value: V) => CollectionTypes[K]['items'],
) {
  const qc = useQueryClient();
  return useMutation<CollectionTypes[K], DomainError, V>({
    mutationFn: (value) => saveItems(qc, companyId, name, (items) => apply(items, value)),
    onError: (err) => {
      if (isStale(err)) void qc.invalidateQueries({ queryKey: qk.company(companyId) });
    },
  });
}
