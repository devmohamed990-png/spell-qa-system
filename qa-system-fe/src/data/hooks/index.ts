import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Company, CompanyBundle, CompanySummary, Consignment, CreateCompanyBody, EvaluationTemplate, PerformanceEvaluation, PlatformDoc,
  RepeatGroup, Supplier,
} from '@/domain/schemas';
import { companyRepo, platformRepo } from '../repositories';
import { qk } from '../keys';
import { isStale, type DomainError } from '../errors';
import { saveItems, upsertById, useCollectionDoc, useItemsMutation } from './collection';

export { qk } from '../keys';
export * from './auth';
export * from './license';
export { createQueryClient } from '../queryClient';

/* ------------------------------------------------------------------ platform */
export function usePlatform() {
  return useQuery<PlatformDoc, DomainError>({ queryKey: qk.platform, queryFn: platformRepo.get });
}

export function useSavePlatform() {
  const qc = useQueryClient();
  return useMutation<PlatformDoc, DomainError, PlatformDoc>({
    mutationFn: platformRepo.put,
    onSuccess: (doc) => qc.setQueryData(qk.platform, doc),
    onError: (e) => {
      if (isStale(e)) void qc.invalidateQueries({ queryKey: qk.platform });
    },
  });
}

export function useCreateCompany() {
  const qc = useQueryClient();
  return useMutation<CompanySummary, DomainError, CreateCompanyBody>({
    mutationFn: async (body) => {
      const { company } = await companyRepo.create(body);
      return { id: company.id, name: company.name, shortName: company.shortName, primaryColor: company.primaryColor, logoDataUrl: company.logoDataUrl, active: company.active, hasSeed: false };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.platform }),
  });
}

/* ------------------------------------------------------------------ company */
export function useCompany(companyId: string) {
  const q = useCollectionDoc(companyId, 'company');
  return { ...q, data: q.data?.company } as Omit<typeof q, 'data'> & { data: Company | undefined };
}

export function useSaveCompany(companyId: string) {
  const qc = useQueryClient();
  return useMutation<Company, DomainError, Company>({
    mutationFn: async (company) => {
      const key = qk.collection(companyId, 'company');
      const doc = qc.getQueryData<{ revision: number }>(key) ?? (await companyRepo.get(companyId, 'company'));
      const next = await companyRepo.put(companyId, 'company', { ...doc, company });
      qc.setQueryData(key, next);
      return next.company;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.platform }),
    onError: (e) => {
      if (isStale(e)) void qc.invalidateQueries({ queryKey: qk.company(companyId) });
    },
  });
}

/** Template of a version, or the active one when `version` is omitted. */
export function useTemplate(companyId: string, version?: number): EvaluationTemplate | undefined {
  const { data } = useCompany(companyId);
  if (!data) return undefined;
  const v = version ?? data.activeTemplateVersion;
  return data.templates.find((t) => t.version === v) ?? data.templates.find((t) => t.version === data.activeTemplateVersion);
}

/* ------------------------------------------------------------------ consignments */
export function useConsignments(companyId: string) {
  const q = useCollectionDoc(companyId, 'consignments');
  return { ...q, data: q.data?.items } as Omit<typeof q, 'data'> & { data: Consignment[] | undefined };
}
export function useConsignment(companyId: string, id: string | undefined) {
  const q = useCollectionDoc(companyId, 'consignments');
  return { ...q, data: q.data?.items.find((c) => c.id === id) } as Omit<typeof q, 'data'> & { data: Consignment | undefined };
}
/** Create or update by id; resolves to the saved consignment. */
export function useSaveConsignment(companyId: string) {
  const m = useItemsMutation<'consignments', Consignment>(companyId, 'consignments', upsertById);
  return {
    ...m,
    mutate: m.mutate as (v: Consignment, o?: Parameters<typeof m.mutate>[1]) => void,
    mutateAsync: async (v: Consignment) => {
      await m.mutateAsync(v);
      return v;
    },
  };
}

/* ------------------------------------------------------------------ suppliers */
export function useSuppliers(companyId: string) {
  const q = useCollectionDoc(companyId, 'suppliers');
  return { ...q, data: q.data?.items } as Omit<typeof q, 'data'> & { data: Supplier[] | undefined };
}
export function useSaveSupplier(companyId: string) {
  return useItemsMutation<'suppliers', Supplier>(companyId, 'suppliers', upsertById);
}

/* ------------------------------------------------------------------ evaluations */
export function useEvaluations(companyId: string) {
  const q = useCollectionDoc(companyId, 'evaluations');
  return { ...q, data: q.data?.items } as Omit<typeof q, 'data'> & { data: PerformanceEvaluation[] | undefined };
}
export function useEvaluation(companyId: string, id: string | undefined) {
  const q = useCollectionDoc(companyId, 'evaluations');
  return { ...q, data: q.data?.items.find((e) => e.id === id) } as Omit<typeof q, 'data'> & { data: PerformanceEvaluation | undefined };
}
export function useSaveEvaluation(companyId: string) {
  return useItemsMutation<'evaluations', PerformanceEvaluation>(companyId, 'evaluations', upsertById);
}
/** Extra: delete a draft evaluation by id. */
export function useDeleteEvaluation(companyId: string) {
  return useItemsMutation<'evaluations', string>(companyId, 'evaluations', (items, id) => items.filter((e) => e.id !== id));
}

/* ------------------------------------------------------------------ repeat groups */
export function useRepeatGroups(companyId: string) {
  const q = useCollectionDoc(companyId, 'repeat-groups');
  return { ...q, data: q.data?.items } as Omit<typeof q, 'data'> & { data: RepeatGroup[] | undefined };
}
/** Extra: create or update a repeated-lot group. */
export function useSaveRepeatGroup(companyId: string) {
  return useItemsMutation<'repeat-groups', RepeatGroup>(companyId, 'repeat-groups', upsertById);
}

/* ------------------------------------------------------------------ data management */
/** Mutation: `mutateAsync()` resolves to the export bundle (F8). */
export function useExportCompany(companyId: string) {
  return useMutation<CompanyBundle, DomainError, void>({ mutationFn: () => companyRepo.exportBundle(companyId) });
}
export function useImportCompany(companyId: string) {
  const qc = useQueryClient();
  return useMutation<{ ok: true }, DomainError, CompanyBundle>({
    mutationFn: (bundle) => companyRepo.importBundle(companyId, bundle),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: qk.company(companyId) }), qc.invalidateQueries({ queryKey: qk.platform })]),
  });
}
export function useResetCompany(companyId: string) {
  const qc = useQueryClient();
  return useMutation<{ ok: true }, DomainError, void>({
    mutationFn: () => companyRepo.reset(companyId),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: qk.company(companyId) }), qc.invalidateQueries({ queryKey: qk.platform })]),
  });
}

/** F10: adds new suppliers first, then consignments (duplicates by id or QC number are skipped). */
export function useImportRows(companyId: string) {
  const qc = useQueryClient();
  return useMutation<{ created: number; suppliersCreated: number }, DomainError, { consignments: Consignment[]; suppliers: Supplier[] }>({
    mutationFn: async ({ consignments, suppliers }) => {
      let suppliersCreated = 0;
      let created = 0;
      if (suppliers.length > 0) {
        await saveItems(qc, companyId, 'suppliers', (items) => {
          const ids = new Set(items.map((s) => s.id));
          const fresh = suppliers.filter((s) => !ids.has(s.id));
          suppliersCreated = fresh.length;
          return [...items, ...fresh];
        });
      }
      if (consignments.length > 0) {
        await saveItems(qc, companyId, 'consignments', (items) => {
          const ids = new Set(items.map((c) => c.id));
          const qcs = new Set(items.map((c) => c.qcNo.replace(/\s+/g, ' ').trim().toLowerCase()));
          const fresh = consignments.filter((c) => !ids.has(c.id) && !qcs.has(c.qcNo.replace(/\s+/g, ' ').trim().toLowerCase()));
          created = fresh.length;
          return [...items, ...fresh];
        });
      }
      return { created, suppliersCreated };
    },
    onError: (e) => {
      if (isStale(e)) void qc.invalidateQueries({ queryKey: qk.company(companyId) });
    },
  });
}
