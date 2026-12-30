import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Save, Send } from 'lucide-react';
import { useAuth, useCompanyId } from '@/app/auth';
import { useCurrentCompany } from '@/app/company';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { useConsignments, useEvaluation, useEvaluations, useSaveEvaluation, useSuppliers } from '@/data/hooks';
import { isStale } from '@/data/errors';
import { performance, type PerformanceResult } from '@/domain/classification';
import { nextEvaluationNumber, transition } from '@/domain/evaluationFlow';
import type { Company, PerformanceEvaluation } from '@/domain/schemas';
import {
  Button, ButtonLink, Card, CardHeader, Checkbox, ErrorState, Field, Input, NotFoundState, PageHeader, SearchSelect, Skeleton, useErrorMessage, useToast,
} from '@/components/ui';
import { Callout, makeResolver } from '@/features/consignments/lib';
import { EvaluationSheet, StatusBadge } from './lib';

function snapshotOf(r: PerformanceResult, base: Pick<PerformanceEvaluation, 'supplierId' | 'rmCode' | 'periodFrom' | 'periodTo' | 'includeUnscored' | 'templateVersion'>) {
  return {
    ...base,
    lines: r.lines,
    sumPercent: r.sumPercent,
    batches: r.batches,
    average: r.average ?? 0,
    bandKey: r.band?.key ?? null,
  };
}

function EvaluationForm({ initial, company }: { initial: PerformanceEvaluation | undefined; company: Company }) {
  const { t } = useTranslation('evaluations');
  const nav = useNavigate();
  const toast = useToast();
  const errMsg = useErrorMessage();
  const { user } = useAuth();
  const companyId = useCompanyId();
  const [params] = useSearchParams();
  const consignments = useConsignments(companyId);
  const suppliers = useSuppliers(companyId);
  const evaluations = useEvaluations(companyId);
  const save = useSaveEvaluation(companyId);
  const resolver = useMemo(() => makeResolver(company), [company]);
  const { active, templateFor } = resolver;

  const [supplierId, setSupplierId] = useState(initial?.supplierId ?? params.get('supplierId') ?? '');
  const [rmCode, setRmCode] = useState(initial ? (initial.rmCode ?? '') : (params.get('rmCode') ?? ''));
  const [periodFrom, setPeriodFrom] = useState(initial?.periodFrom ?? '');
  const [periodTo, setPeriodTo] = useState(initial?.periodTo ?? '');
  const [includeUnscored, setIncludeUnscored] = useState(initial?.includeUnscored ?? true);
  const [busy, setBusy] = useState<'draft' | 'submit' | null>(null);

  const all = useMemo(() => consignments.data ?? [], [consignments.data]);
  const supplierOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of all) counts.set(c.supplierId, (counts.get(c.supplierId) ?? 0) + 1);
    return (suppliers.data ?? [])
      .filter((s) => counts.has(s.id))
      .map((s) => ({ value: s.id, label: s.name, hint: t('form.lotsHint', { count: counts.get(s.id) }) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [all, suppliers.data, t]);
  const rmOptions = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of all) if (c.supplierId === supplierId && !m.has(c.rmCode)) m.set(c.rmCode, c.rmName);
    return Array.from(m, ([value, name]) => ({ value, label: `${value} - ${name}` })).sort((a, b) => a.value.localeCompare(b.value));
  }, [all, supplierId]);

  const result = useMemo<PerformanceResult | null>(
    () =>
      supplierId
        ? performance(all, { supplierId, rmCode: rmCode || null, periodFrom: periodFrom || null, periodTo: periodTo || null, includeUnscored }, templateFor, active)
        : null,
    [all, supplierId, rmCode, periodFrom, periodTo, includeUnscored, templateFor, active],
  );
  const dateError = periodFrom && periodTo && periodTo < periodFrom ? t('form.periodInvalid') : undefined;
  const canSave = !!result && result.batches > 0 && !dateError;

  const persist = async (submit: boolean) => {
    if (!result || !user || !canSave) return;
    setBusy(submit ? 'submit' : 'draft');
    const now = new Date().toISOString();
    const snap = snapshotOf(result, { supplierId, rmCode: rmCode || null, periodFrom: periodFrom || null, periodTo: periodTo || null, includeUnscored, templateVersion: active.version });
    let ev: PerformanceEvaluation = initial
      ? { ...initial, ...snap }
      : {
          id: `ev-${Date.now().toString(36)}`,
          number: nextEvaluationNumber((evaluations.data ?? []).map((e) => e.number), new Date().getFullYear()),
          ...snap,
          status: 'DRAFT',
          preparedBy: user.id,
          preparedAt: now,
          reviewedBy: null,
          reviewedAt: null,
          reviewComment: null,
        };
    if (submit) {
      const r = transition(ev, 'submit', user, companyId, now);
      if (!r.ok || !r.next) {
        setBusy(null);
        toast.error(t('form.notAllowed'));
        return;
      }
      ev = r.next;
    }
    try {
      await save.mutateAsync(ev);
      toast.success(t(submit ? 'form.submittedToast' : 'form.savedToast', { number: ev.number }));
      nav(`/c/${companyId}/evaluations/${ev.id}`);
    } catch (e) {
      if (isStale(e)) toast.warning(t('form.staleTitle'), t('form.staleBody'));
      else toast.error(t('form.saveFailed'), errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {initial?.status === 'RETURNED' && initial.reviewComment && (
        <Callout tone="warning" title={t('detail.returnedComment')}>{initial.reviewComment}</Callout>
      )}
      <Card>
        <CardHeader title={t('form.criteria')} description={t('form.criteriaHint')} />
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          <div className="md:col-span-2 xl:col-span-1">
            <Field label={t('form.supplier')} required>
              <SearchSelect
                options={supplierOptions}
                value={supplierId || null}
                onChange={(v) => { setSupplierId(v ?? ''); setRmCode(''); }}
                placeholder={t('form.supplierPlaceholder')}
              />
            </Field>
          </div>
          <Field label={t('form.rmCode')} hint={t('form.rmCodeHint')}>
            <SearchSelect options={rmOptions} value={rmCode || null} onChange={(v) => setRmCode(v ?? '')} placeholder={t('form.allMaterials')} clearable disabled={!supplierId} />
          </Field>
          <Field label={t('form.periodFrom')} hint={t('form.periodHint')}>
            <Input type="date" value={periodFrom} onChange={(e) => setPeriodFrom(e.target.value)} className="tabular" />
          </Field>
          <Field label={t('form.periodTo')} error={dateError}>
            <Input type="date" value={periodTo} onChange={(e) => setPeriodTo(e.target.value)} className="tabular" />
          </Field>
        </div>
        <Checkbox className="mt-4" label={t('form.includeUnscored')} description={t('form.includeUnscoredHint')} checked={includeUnscored} onChange={(e) => setIncludeUnscored(e.target.checked)} />
      </Card>

      {result ? (
        <EvaluationSheet data={result} template={active} />
      ) : (
        <Card><p className="text-sm text-fg-subtle" role="status">{t('form.pickSupplier')}</p></Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ButtonLink to={initial ? `/c/${companyId}/evaluations/${initial.id}` : `/c/${companyId}/evaluations`} variant="ghost">{t('form.cancel')}</ButtonLink>
        <div className="flex flex-wrap items-center gap-2">
          {result && result.batches === 0 && <span className="text-xs text-fg-subtle">{t('form.needBatches')}</span>}
          <Button icon={<Save className="size-4" aria-hidden />} disabled={!canSave || busy !== null} loading={busy === 'draft'} onClick={() => void persist(false)}>
            {initial ? t('form.save') : t('form.saveDraft')}
          </Button>
          <Button variant="primary" icon={<Send className="size-4" aria-hidden />} disabled={!canSave || busy !== null} loading={busy === 'submit'} onClick={() => void persist(true)}>
            {t('form.submit')}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function EvaluationFormPage() {
  const { t } = useTranslation('evaluations');
  const { id } = useParams();
  const companyId = useCompanyId();
  const company = useCurrentCompany();
  const consignments = useConsignments(companyId);
  const suppliers = useSuppliers(companyId);
  const one = useEvaluation(companyId, id);
  useBreadcrumbs([
    { label: t('title'), to: `/c/${companyId}/evaluations` },
    ...(id ? [{ label: one.data?.number ?? '...', to: `/c/${companyId}/evaluations/${id}` }, { label: t('form.editTitle') }] : [{ label: t('form.newTitle') }]),
  ]);

  const failed = consignments.error ?? suppliers.error ?? one.error;
  if (failed) return <PageContainer><ErrorState error={failed} onRetry={() => { void consignments.refetch(); void suppliers.refetch(); void one.refetch(); }} /></PageContainer>;
  if (!company || consignments.isPending || suppliers.isPending || one.isPending) {
    return <PageContainer><div className="space-y-4" role="status" aria-busy><Skeleton className="h-10 w-64" /><Skeleton className="h-40 w-full" /><Skeleton className="h-72 w-full" /></div></PageContainer>;
  }
  if (id && !one.data) return <PageContainer><NotFoundState actions={<ButtonLink to={`/c/${companyId}/evaluations`}>{t('detail.backToList')}</ButtonLink>} /></PageContainer>;
  if (one.data && (one.data.status === 'APPROVED' || one.data.status === 'SUBMITTED')) {
    return (
      <PageContainer narrow>
        <Callout tone="info" title={t('form.readOnlyTitle')}>
          <span className="inline-flex items-center gap-2"><StatusBadge status={one.data.status} size="sm" /> {t('form.readOnlyBody')}</span>
          <div className="mt-3"><ButtonLink to={`/c/${companyId}/evaluations/${one.data.id}`}>{t('detail.backToDetail')}</ButtonLink></div>
        </Callout>
      </PageContainer>
    );
  }
  return (
    <PageContainer>
      <PageHeader title={id ? t('form.editTitle') : t('form.newTitle')} description={id ? one.data?.number : t('form.newHint')} meta={one.data ? <StatusBadge status={one.data.status} /> : undefined} />
      <EvaluationForm key={one.data?.number ?? 'new'} initial={one.data} company={company} />
    </PageContainer>
  );
}
