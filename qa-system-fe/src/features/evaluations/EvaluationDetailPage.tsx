import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, CircleDashed, Pencil, Printer, RotateCcw, Send, Trash2 } from 'lucide-react';
import { useAuth, useCompanyId } from '@/app/auth';
import { useCurrentCompany } from '@/app/company';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { useDeleteEvaluation, useEvaluation, useSaveEvaluation, useSuppliers } from '@/data/hooks';
import { isStale } from '@/data/errors';
import { allowedActions, transition } from '@/domain/evaluationFlow';
import { formatDate, formatDateTime } from '@/domain/dates';
import type { PerformanceEvaluation } from '@/domain/schemas';
import {
  Button, ButtonLink, Card, CardHeader, ConfirmDialog, Dialog, ErrorState, Field, NotFoundState, PageHeader, Skeleton, Textarea, cn, useErrorMessage, useToast,
} from '@/components/ui';
import { Callout, makeResolver, useUserName } from '@/features/consignments/lib';
import { EvaluationSheet, StatusBadge } from './lib';

type Step = { key: string; title: string; detail?: string; state: 'done' | 'current' | 'todo' | 'bad'; note?: string | null };

export function EvaluationDetailPage() {
  const { t } = useTranslation('evaluations');
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const errMsg = useErrorMessage();
  const { user } = useAuth();
  const companyId = useCompanyId();
  const company = useCurrentCompany();
  const q = useEvaluation(companyId, id);
  const suppliers = useSuppliers(companyId);
  const save = useSaveEvaluation(companyId);
  const del = useDeleteEvaluation(companyId);
  const userName = useUserName();
  const [confirm, setConfirm] = useState<'approve' | 'delete' | null>(null);
  const [returning, setReturning] = useState(false);
  const [comment, setComment] = useState('');
  const [commentError, setCommentError] = useState(false);
  const ev = q.data;
  useBreadcrumbs([{ label: t('title'), to: `/c/${companyId}/evaluations` }, { label: ev?.number ?? '...' }]);

  if (q.isError) return <PageContainer><ErrorState error={q.error} onRetry={() => void q.refetch()} /></PageContainer>;
  if (!company || q.isPending) {
    return <PageContainer><div className="space-y-4" role="status" aria-busy><Skeleton className="h-10 w-72" /><Skeleton className="h-80 w-full" /></div></PageContainer>;
  }
  if (!ev) return <PageContainer><NotFoundState actions={<ButtonLink to={`/c/${companyId}/evaluations`}>{t('detail.backToList')}</ButtonLink>} /></PageContainer>;

  const template = makeResolver(company).templateFor(ev.templateVersion);
  const band = template.bands.find((b) => b.key === ev.bandKey) ?? null;
  const supplier = suppliers.data?.find((s) => s.id === ev.supplierId);
  const actions = allowedActions(ev, user, companyId);

  const run = async (action: 'submit' | 'approve' | 'return', text?: string) => {
    if (!user) return;
    const r = transition(ev, action, user, companyId, new Date().toISOString(), text);
    if (!r.ok || !r.next) {
      if (r.code === 'COMMENT_REQUIRED') setCommentError(true);
      else toast.error(t('detail.notAllowed'));
      return;
    }
    try {
      await save.mutateAsync(r.next as PerformanceEvaluation);
      toast.success(t(`detail.done.${action}`, { number: ev.number }));
      setConfirm(null);
      setReturning(false);
      setComment('');
    } catch (e) {
      setConfirm(null);
      setReturning(false);
      if (isStale(e)) toast.warning(t('detail.staleTitle'), t('detail.staleBody'));
      else toast.error(t('detail.saveFailed'), errMsg(e));
    }
  };

  const remove = async () => {
    try {
      await del.mutateAsync(ev.id);
      toast.success(t('detail.deleted', { number: ev.number }));
      nav(`/c/${companyId}/evaluations`);
    } catch (e) {
      setConfirm(null);
      if (isStale(e)) toast.warning(t('detail.staleTitle'), t('detail.staleBody'));
      else toast.error(t('detail.saveFailed'), errMsg(e));
    }
  };

  const timeline: Step[] = [
    { key: 'draft', title: t('timeline.prepared'), detail: `${userName(ev.preparedBy)} · ${formatDateTime(ev.preparedAt)}`, state: 'done' },
    {
      key: 'submitted',
      title: t('timeline.submitted'),
      detail: ev.status === 'SUBMITTED' ? t('timeline.awaiting') : undefined,
      state: ev.status === 'DRAFT' ? 'todo' : ev.status === 'SUBMITTED' ? 'current' : 'done',
    },
    ev.status === 'APPROVED'
      ? { key: 'outcome', title: t('timeline.approved'), detail: `${userName(ev.reviewedBy)} · ${formatDateTime(ev.reviewedAt)}`, state: 'done', note: ev.reviewComment }
      : ev.status === 'RETURNED'
        ? { key: 'outcome', title: t('timeline.returned'), detail: `${userName(ev.reviewedBy)} · ${formatDateTime(ev.reviewedAt)}`, state: 'bad', note: ev.reviewComment }
        : { key: 'outcome', title: t('timeline.decision'), state: 'todo' },
  ];

  const period = [formatDate(ev.periodFrom), formatDate(ev.periodTo)].filter(Boolean).join(' - ') || t('detail.allDates');

  return (
    <PageContainer>
      <PageHeader
        title={<span className="tabular">{ev.number}</span>}
        description={`${supplier?.name ?? ev.supplierId} · ${ev.rmCode ?? t('list.allMaterials')} · ${period}`}
        meta={<StatusBadge status={ev.status} />}
        actions={
          <>
            <ButtonLink to={`/c/${companyId}/evaluations/${ev.id}/print`} variant="secondary" icon={<Printer className="size-4" aria-hidden />}>{t('detail.print')}</ButtonLink>
            {actions.includes('delete') && <Button variant="secondary" icon={<Trash2 className="size-4" aria-hidden />} onClick={() => setConfirm('delete')}>{t('detail.delete')}</Button>}
            {actions.includes('edit') && <ButtonLink to={`/c/${companyId}/evaluations/${ev.id}/edit`} variant="secondary" icon={<Pencil className="size-4" aria-hidden />}>{t('detail.edit')}</ButtonLink>}
            {actions.includes('submit') && <Button variant="primary" icon={<Send className="size-4" aria-hidden />} loading={save.isPending} onClick={() => void run('submit')}>{ev.status === 'RETURNED' ? t('detail.resubmit') : t('detail.submit')}</Button>}
            {actions.includes('return') && <Button variant="secondary" icon={<RotateCcw className="size-4" aria-hidden />} onClick={() => { setCommentError(false); setReturning(true); }}>{t('detail.return')}</Button>}
            {actions.includes('approve') && <Button variant="primary" icon={<Check className="size-4" aria-hidden />} onClick={() => setConfirm('approve')}>{t('detail.approve')}</Button>}
          </>
        }
      />

      <div className="space-y-5">
        {ev.status === 'APPROVED' && <Callout tone="success" title={t('detail.approvedTitle')}>{t('detail.approvedBody')}</Callout>}
        {ev.status === 'RETURNED' && ev.reviewComment && <Callout tone="warning" title={t('detail.returnedComment')}>{ev.reviewComment}</Callout>}
        <p className="text-xs text-fg-subtle">{t('detail.snapshotNote', { version: ev.templateVersion })}</p>
        <EvaluationSheet
          template={template}
          data={{
            lines: ev.lines,
            sumPercent: ev.sumPercent,
            batches: ev.batches,
            average: ev.batches === 0 ? null : ev.average,
            band,
            incompleteCount: ev.lines.filter((l) => !l.complete).length,
          }}
        />
        <Card>
          <CardHeader title={t('timeline.title')} />
          <ol className="space-y-4">
            {timeline.map((s) => (
              <li key={s.key} className="flex gap-3" aria-current={s.state === 'current' ? 'step' : undefined}>
                <span
                  className={cn(
                    'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border',
                    s.state === 'done' && 'border-success-line bg-success-soft text-success-ink',
                    s.state === 'current' && 'border-info-line bg-info-soft text-info-ink',
                    s.state === 'bad' && 'border-warning-line bg-warning-soft text-warning-ink',
                    s.state === 'todo' && 'border-line-strong text-fg-subtle',
                  )}
                  aria-hidden
                >
                  {s.state === 'done' ? <Check className="size-3.5" /> : s.state === 'bad' ? <RotateCcw className="size-3.5" /> : <CircleDashed className="size-3.5" />}
                </span>
                <div className="min-w-0">
                  <p className={cn('text-sm font-medium', s.state === 'todo' ? 'text-fg-subtle' : 'text-fg')}>{s.title}</p>
                  {s.detail && <p className="tabular text-xs text-fg-subtle">{s.detail}</p>}
                  {s.note && <p className="mt-1 rounded-lg bg-sunken px-3 py-2 text-sm text-fg-muted">{s.note}</p>}
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <ConfirmDialog
        open={confirm === 'approve'}
        onClose={() => setConfirm(null)}
        onConfirm={() => void run('approve')}
        title={t('detail.approveTitle')}
        description={t('detail.approveBody', { number: ev.number })}
        confirmLabel={t('detail.approve')}
        loading={save.isPending}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        onConfirm={() => void remove()}
        title={t('detail.deleteTitle')}
        description={t('detail.deleteBody', { number: ev.number })}
        confirmLabel={t('detail.delete')}
        destructive
        loading={del.isPending}
      />
      <Dialog
        open={returning}
        onClose={() => setReturning(false)}
        title={t('detail.returnTitle')}
        description={t('detail.returnBody', { number: ev.number })}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReturning(false)}>{t('detail.cancel')}</Button>
            <Button variant="primary" loading={save.isPending} onClick={() => void run('return', comment)}>{t('detail.return')}</Button>
          </>
        }
      >
        <Field label={t('detail.comment')} required error={commentError ? t('detail.commentRequired') : undefined}>
          <Textarea value={comment} onChange={(e) => { setComment(e.target.value); if (e.target.value.trim()) setCommentError(false); }} rows={4} />
        </Field>
      </Dialog>
    </PageContainer>
  );
}
