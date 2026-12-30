import type { Company, Consignment, EvaluationTemplate, PerformanceEvaluation, Supplier } from './schemas';
import { isQcNoTaken, matchesPattern } from './qcNumber';
import { resolveScores } from './scoring';

export type ConsignmentErrorCode = 'QC_NO_TAKEN' | 'QC_NO_PATTERN' | 'DATES_REQUIRED' | 'INVALID_DATES' | 'DECISION_REQUIRED' | 'SUPPLIER_REQUIRED' | 'SUPPLIER_INACTIVE';

export interface ConsignmentDraft {
  qcNo: string; mfgDate: string | null; expDate: string | null; supplierId: string; decision: string;
}

/** QA-1, QA-2: validation for a NEW or edited consignment (seed lots with unknown dates stay allowed when editing). */
export function validateConsignment(
  d: ConsignmentDraft, company: Company, existing: Consignment[], opts: { isNew: boolean; ignoreQcNo?: string; suppliers?: Supplier[] },
): Partial<Record<keyof ConsignmentDraft, ConsignmentErrorCode>> {
  const e: Partial<Record<keyof ConsignmentDraft, ConsignmentErrorCode>> = {};
  if (!matchesPattern(company.qcNoPattern, d.qcNo)) e.qcNo = 'QC_NO_PATTERN';
  else if (isQcNoTaken(existing.map((c) => c.qcNo), d.qcNo, opts.ignoreQcNo)) e.qcNo = 'QC_NO_TAKEN';
  if (opts.isNew && (!d.mfgDate || !d.expDate)) {
    e.mfgDate = !d.mfgDate ? 'DATES_REQUIRED' : undefined;
    e.expDate = !d.expDate ? 'DATES_REQUIRED' : undefined;
  }
  if (d.mfgDate && d.expDate && d.expDate <= d.mfgDate) e.expDate = 'INVALID_DATES';
  if (!d.supplierId) e.supplierId = 'SUPPLIER_REQUIRED';
  else {
    const s = opts.suppliers?.find((x) => x.id === d.supplierId);
    if (s && !s.active && opts.isNew) e.supplierId = 'SUPPLIER_INACTIVE';
  }
  if (!d.decision) e.decision = 'DECISION_REQUIRED';
  return Object.fromEntries(Object.entries(e).filter(([, v]) => v)) as typeof e;
}

/** QA-16: approved evaluations whose snapshot contains this consignment. */
export const approvedEvaluationsContaining = (evals: PerformanceEvaluation[], consignmentId: string) =>
  evals.filter((e) => e.status === 'APPROVED' && e.lines.some((l) => l.consignmentId === consignmentId));

export const nextSerial = (items: Pick<Consignment, 'serial'>[]) => items.reduce((m, c) => Math.max(m, c.serial), 0) + 1;

/** Scores after applying the decision link, ready to persist. */
export const finalScores = (t: EvaluationTemplate, decision: string, scores: Record<string, string | null>) => resolveScores(t, decision, scores);

/** QA-17: supplier name unique within the company (case- and space-insensitive). */
export const normName = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
export const isSupplierNameTaken = (suppliers: Supplier[], name: string, ignoreId?: string) =>
  suppliers.some((s) => s.id !== ignoreId && normName(s.name) === normName(name));
/** QA-18: a supplier with consignments cannot be deleted, only deactivated. */
export const canDeleteSupplier = (supplierId: string, consignments: Pick<Consignment, 'supplierId'>[]) =>
  !consignments.some((c) => c.supplierId === supplierId);
