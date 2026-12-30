import { useMemo } from 'react';
import { useCompanyId } from '@/app/auth';
import { useCompany, useConsignments, useEvaluations, useSuppliers } from '@/data/hooks';
import { toIso } from '@/domain/expiry';
import { activeTemplateOf, buildLots, buildSupplierStats } from './stats';

/** Company, consignments, suppliers and the derived lots / supplier statistics, memoized (500+ lots). */
export function useQualityData(opts: { evaluations?: boolean } = {}) {
  const companyId = useCompanyId();
  const company = useCompany(companyId);
  const consignments = useConsignments(companyId);
  const suppliers = useSuppliers(companyId);
  const evaluations = useEvaluations(companyId);
  const today = useMemo(() => toIso(new Date()), []);

  const lots = useMemo(
    () => (company.data && consignments.data ? buildLots(consignments.data, company.data, today) : []),
    [company.data, consignments.data, today],
  );
  const stats = useMemo(
    () => (company.data && suppliers.data ? buildSupplierStats(suppliers.data, lots, company.data) : []),
    [company.data, suppliers.data, lots],
  );
  const template = useMemo(() => (company.data ? activeTemplateOf(company.data) : undefined), [company.data]);

  const queries = [company, consignments, suppliers, ...(opts.evaluations ? [evaluations] : [])];
  const error = queries.find((q) => q.isError)?.error ?? null;
  return {
    companyId,
    company: company.data,
    template,
    consignments: consignments.data,
    suppliers: suppliers.data,
    evaluations: evaluations.data,
    lots,
    stats,
    today,
    loading: !error && queries.some((q) => q.isPending),
    error,
    refetch: () => {
      for (const q of queries) void q.refetch();
    },
  };
}
export type QualityData = ReturnType<typeof useQualityData>;
