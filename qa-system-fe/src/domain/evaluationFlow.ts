import type { AppUser, EvaluationStatus, PerformanceEvaluation } from './schemas';
import { can } from './permissions';

export type EvaluationAction = 'submit' | 'approve' | 'return' | 'edit' | 'delete';

/** QA-15: Draft -> Submitted -> Approved | Returned; Returned -> Submitted. Approved is read-only. */
export function allowedActions(ev: PerformanceEvaluation, user: AppUser | null, companyId: string): EvaluationAction[] {
  const out: EvaluationAction[] = [];
  const manage = can(user, companyId, 'evaluation.manage');
  const approve = can(user, companyId, 'evaluation.approve');
  const s: EvaluationStatus = ev.status;
  if (manage && (s === 'DRAFT' || s === 'RETURNED')) out.push('edit', 'submit');
  if (manage && s === 'DRAFT') out.push('delete');
  if (approve && s === 'SUBMITTED') out.push('approve', 'return');
  return out;
}

export interface TransitionResult { ok: boolean; code?: 'COMMENT_REQUIRED' | 'NOT_ALLOWED'; next?: PerformanceEvaluation }

export function transition(
  ev: PerformanceEvaluation, action: 'submit' | 'approve' | 'return', user: AppUser, companyId: string, now: string, comment?: string,
): TransitionResult {
  if (!allowedActions(ev, user, companyId).includes(action)) return { ok: false, code: 'NOT_ALLOWED' };
  if (action === 'submit') return { ok: true, next: { ...ev, status: 'SUBMITTED', reviewComment: null } };
  if (action === 'return' && !comment?.trim()) return { ok: false, code: 'COMMENT_REQUIRED' };
  return {
    ok: true,
    next: {
      ...ev,
      status: action === 'approve' ? 'APPROVED' : 'RETURNED',
      reviewedBy: user.id,
      reviewedAt: now,
      reviewComment: comment?.trim() || ev.reviewComment,
    },
  };
}

export const nextEvaluationNumber = (existing: string[], year: number): string => {
  const prefix = `PE-${year}-`;
  const max = existing.filter((n) => n.startsWith(prefix)).reduce((m, n) => Math.max(m, Number(n.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
};
