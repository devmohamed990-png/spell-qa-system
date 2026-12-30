import { useItemsMutation } from '@/data/hooks/collection';

/** Delete a supplier by id. Only for suppliers without consignments (QA-18); the UI enforces this. */
export function useDeleteSupplier(companyId: string) {
  return useItemsMutation<'suppliers', string>(companyId, 'suppliers', (items, id) => items.filter((s) => s.id !== id));
}
