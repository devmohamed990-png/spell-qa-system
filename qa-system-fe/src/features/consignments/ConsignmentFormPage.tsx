import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Lock, Save, TriangleAlert } from 'lucide-react';
import { useAuth, useCompanyId } from '@/app/auth';
import { useCurrentCompany } from '@/app/company';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { useConsignment, useConsignments, useEvaluations, useSaveConsignment, useSuppliers } from '@/data/hooks';
import { isStale } from '@/data/errors';
import {
  validateConsignment, approvedEvaluationsContaining, finalScores, nextSerial,
} from '@/domain/consignmentRules';
import { nextQcNo } from '@/domain/qcNumber';
import { summarize, lockedCriterion, resolveScores } from '@/domain/scoring';
import { fmtNum } from '@/domain/dates';
import type { Company, Consignment, EvaluationTemplate, PerformanceEvaluation, Supplier } from '@/domain/schemas';
import {
  Button, Card, Checkbox, CompletenessMeter, ErrorState, Field, Input, NotFoundState, PageHeader, RadioCards, ScoreRing, SearchSelect,
  Skeleton, Stepper, Textarea, useErrorMessage, useToast, ButtonLink,
} from '@/components/ui';
import { bandFor } from '@/domain/classification';
import { useLocalText } from '@/i18n';
import { Callout, makeResolver, scoreTone } from './lib';

const FIELDS = ['qcNo', 'rmCode', 'rmName', 'supplierBatchNo', 'sapBatchNo', 'supplierId', 'manufacturerName', 'manufacturerCountry', 'mfgDate', 'expDate', 'receivedDate', 'decision', 'remarks'] as const;
const STEP_FIELDS: (readonly (typeof FIELDS)[number][])[] = [
  ['qcNo', 'rmCode', 'rmName', 'supplierBatchNo', 'sapBatchNo'],
  ['supplierId', 'manufacturerName', 'manufacturerCountry', 'mfgDate', 'expDate', 'receivedDate'],
  ['decision', 'remarks'],
];

type FormValues = Record<(typeof FIELDS)[number], string> & { scores: Record<string, string | null> };

function buildSchema(company: Company, existing: Consignment[], suppliers: Supplier[], isNew: boolean, ignoreQcNo?: string) {
  return z
    .object({
      ...Object.fromEntries(FIELDS.map((f) => [f, z.string()])),
      scores: z.record(z.string(), z.string().nullable()),
    } as Record<string, z.ZodType>)
    .superRefine((raw, ctx) => {
      const v = raw as unknown as FormValues;
      const add = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      if (!v.rmCode.trim()) add('rmCode', 'REQUIRED');
      if (!v.rmName.trim()) add('rmName', 'REQUIRED');
      const errs = validateConsignment(
        { qcNo: v.qcNo.trim(), mfgDate: v.mfgDate || null, expDate: v.expDate || null, supplierId: v.supplierId, decision: v.decision },
        company,
        existing,
        { isNew, ignoreQcNo, suppliers },
      );
      for (const [k, code] of Object.entries(errs)) add(k, code);
    }) as unknown as z.ZodType<FormValues>;
}

function ConsignmentForm({
  initial, template, company, consignments, suppliers, evaluations,
}: {
  initial: Consignment | undefined;
  template: EvaluationTemplate;
  company: Company;
  consignments: Consignment[];
  suppliers: Supplier[];
  evaluations: PerformanceEvaluation[];
}) {
  const { t } = useTranslation('consignments');
  const lt = useLocalText();
  const nav = useNavigate();
  const toast = useToast();
  const errMsg = useErrorMessage();
  const { user } = useAuth();
  const companyId = useCompanyId();
  const save = useSaveConsignment(companyId);
  const isNew = !initial;
  const [step, setStep] = useState(0);
  const [newMaterial, setNewMaterial] = useState(() => !!initial && !consignments.some((c) => c.id !== initial.id && c.rmCode === initial.rmCode));

  const schema = useMemo(
    () => buildSchema(company, consignments, suppliers, isNew, initial?.qcNo),
    [company, consignments, suppliers, isNew, initial?.qcNo],
  );
  const form = useForm<FormValues>({
    resolver: zodResolver(schema as never) as never,
    mode: 'onTouched',
    defaultValues: {
      qcNo: initial?.qcNo ?? nextQcNo(company.qcNoPattern, consignments.map((c) => c.qcNo), new Date().getFullYear()),
      rmCode: initial?.rmCode ?? '',
      rmName: initial?.rmName ?? '',
      supplierBatchNo: initial?.supplierBatchNo ?? '',
      sapBatchNo: initial?.sapBatchNo ?? '',
      supplierId: initial?.supplierId ?? '',
      manufacturerName: initial?.manufacturerName ?? '',
      manufacturerCountry: initial?.manufacturerCountry ?? '',
      mfgDate: initial?.mfgDate ?? '',
      expDate: initial?.expDate ?? '',
      receivedDate: initial?.receivedDate ?? '',
      decision: initial?.decision ?? '',
      remarks: initial?.remarks ?? '',
      scores: Object.fromEntries(template.criteria.map((c) => [c.key, initial?.scores[c.key] ?? null])),
    },
  });
  const { register, control, watch, setValue, trigger, handleSubmit, formState: { errors } } = form;
  const decision = watch('decision');
  const scores = watch('scores');
  const summary = summarize(template, scores, decision);
  const locked = lockedCriterion(template, decision);
  const resolved = resolveScores(template, decision, scores);
  const band = bandFor(template, summary.percent);

  const materials = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of consignments) if (!m.has(c.rmCode)) m.set(c.rmCode, c.rmName);
    return Array.from(m, ([value, name]) => ({ value, label: `${value} - ${name}`, name })).sort((a, b) => a.value.localeCompare(b.value));
  }, [consignments]);
  const countries = useMemo(
    () => Array.from(new Set([...consignments.map((c) => c.manufacturerCountry), ...suppliers.map((s) => s.country)].filter((x): x is string => !!x))).sort(),
    [consignments, suppliers],
  );
  const supplierOptions = suppliers
    .filter((s) => s.active || s.id === initial?.supplierId)
    .map((s) => ({ value: s.id, label: s.name, hint: s.erpCode ?? undefined }));
  const approved = initial ? approvedEvaluationsContaining(evaluations, initial.id) : [];

  const err = (k: keyof FormValues) => {
    const m = errors[k]?.message;
    return typeof m === 'string' ? t(`validation.${m}`, { defaultValue: m }) : undefined;
  };

  const goNext = async () => {
    const ok = await trigger(STEP_FIELDS[step] as unknown as (keyof FormValues)[]);
    if (ok) setStep((s) => Math.min(2, s + 1));
  };

  const onSubmit = handleSubmit(async (v) => {
    const now = new Date().toISOString();
    const serial = initial?.serial ?? nextSerial(consignments);
    const record: Consignment = {
      id: initial?.id ?? `con-${String(serial).padStart(4, '0')}`,
      serial,
      qcNo: v.qcNo.trim(),
      rmCode: v.rmCode.trim(),
      rmName: v.rmName.trim(),
      supplierBatchNo: v.supplierBatchNo.trim(),
      sapBatchNo: ['', '0'].includes(v.sapBatchNo.trim()) ? null : v.sapBatchNo.trim(),
      mfgDate: v.mfgDate || null,
      expDate: v.expDate || null,
      receivedDate: v.receivedDate || null,
      supplierId: v.supplierId,
      manufacturerName: v.manufacturerName.trim(),
      manufacturerCountry: v.manufacturerCountry.trim() || null,
      decision: v.decision,
      templateVersion: initial?.templateVersion ?? template.version,
      scores: finalScores(template, v.decision, v.scores),
      remarks: v.remarks.trim() || null,
      repeatGroupId: initial?.repeatGroupId ?? null,
      createdAt: initial?.createdAt ?? now,
      updatedAt: now,
      createdBy: initial?.createdBy ?? user?.id ?? 'unknown',
      updatedBy: user?.id ?? 'unknown',
    };
    try {
      const saved = await save.mutateAsync(record);
      toast.success(t(isNew ? 'form.createdToast' : 'form.savedToast', { qcNo: saved.qcNo }));
      nav(`/c/${companyId}/consignments/${saved.id}`);
    } catch (e) {
      if (isStale(e)) toast.warning(t('form.staleTitle'), t('form.staleBody'));
      else toast.error(t('form.saveFailed'), errMsg(e));
    }
  });

  const steps = [
    { key: 'material', label: t('form.step1'), description: t('form.step1Hint') },
    { key: 'source', label: t('form.step2'), description: t('form.step2Hint') },
    { key: 'score', label: t('form.step3'), description: t('form.step3Hint') },
  ];
  const rmCode = watch('rmCode');

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (step < 2) void goNext();
        else void onSubmit(e);
      }}
      className="space-y-5"
    >
      {approved.length > 0 && (
        <Callout tone="warning" icon={<TriangleAlert />} title={t('form.qa16Title')}>
          {t('form.qa16Body', { numbers: approved.map((e) => e.number).join(', ') })}
        </Callout>
      )}
      <Card>
        <Stepper steps={steps} current={step} onStepClick={setStep} className="mb-6" />

        {step === 0 && (
          <div className="grid gap-5 md:grid-cols-2">
            <Field label={t('field.qcNo')} required error={err('qcNo')} hint={t('form.qcHint', { pattern: company.qcNoPattern })}>
              <Input {...register('qcNo')} className="tabular" autoComplete="off" />
            </Field>
            <div className="hidden md:block" />
            <div className="md:col-span-2">
              <Field label={t('form.rmPicker')} hint={newMaterial ? undefined : t('form.rmPickerHint')}>
                <SearchSelect
                  options={materials}
                  value={newMaterial ? null : materials.some((m) => m.value === rmCode) ? rmCode : null}
                  onChange={(v) => {
                    const m = materials.find((x) => x.value === v);
                    setValue('rmCode', m?.value ?? '', { shouldValidate: true, shouldDirty: true });
                    if (m) setValue('rmName', m.name, { shouldValidate: true, shouldDirty: true });
                  }}
                  placeholder={t('form.rmPickerPlaceholder')}
                  disabled={newMaterial}
                />
              </Field>
              <Checkbox
                className="mt-2"
                label={t('form.newMaterial')}
                checked={newMaterial}
                onChange={(e) => {
                  setNewMaterial(e.target.checked);
                  if (e.target.checked) { setValue('rmCode', ''); setValue('rmName', ''); }
                }}
              />
            </div>
            <Field label={t('field.rmCode')} required error={err('rmCode')}>
              <Input {...register('rmCode')} className="tabular" readOnly={!newMaterial} autoComplete="off" />
            </Field>
            <Field label={t('field.rmName')} required error={err('rmName')}>
              <Input {...register('rmName')} autoComplete="off" />
            </Field>
            <Field label={t('field.supplierBatch')} error={err('supplierBatchNo')}>
              <Input {...register('supplierBatchNo')} className="tabular" autoComplete="off" />
            </Field>
            <Field label={t('field.sapBatch')} hint={t('form.sapHint')}>
              <Input {...register('sapBatchNo')} className="tabular" inputMode="numeric" autoComplete="off" />
            </Field>
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-5 md:grid-cols-2">
            <div className="md:col-span-2">
              <Field label={t('field.supplier')} required error={err('supplierId')} hint={t('form.supplierHint')}>
                <Controller
                  control={control}
                  name="supplierId"
                  render={({ field }) => (
                    <SearchSelect options={supplierOptions} value={field.value || null} onChange={(v) => field.onChange(v ?? '')} placeholder={t('form.supplierPlaceholder')} invalid={!!errors.supplierId} />
                  )}
                />
              </Field>
            </div>
            <Field label={t('field.manufacturer')} error={err('manufacturerName')}>
              <Input {...register('manufacturerName')} autoComplete="off" />
            </Field>
            <Field label={t('field.country')}>
              <Input {...register('manufacturerCountry')} list="countries" autoComplete="off" />
              <datalist id="countries">{countries.map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
            <Field label={t('field.mfgDate')} required={isNew} error={err('mfgDate')}>
              <Input type="date" {...register('mfgDate')} className="tabular" />
            </Field>
            <Field label={t('field.expDate')} required={isNew} error={err('expDate')}>
              <Input type="date" {...register('expDate')} className="tabular" />
            </Field>
            <Field label={t('field.receivedDate')} hint={t('form.receivedHint')}>
              <Input type="date" {...register('receivedDate')} className="tabular" />
            </Field>
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-6 lg:grid-cols-[1fr_16rem]">
            <div className="space-y-6">
              <div>
                <RadioCards
                  name="decision"
                  legend={t('field.decision')}
                  columns={3}
                  value={decision}
                  onChange={(v) => setValue('decision', v, { shouldValidate: true, shouldDirty: true })}
                  options={template.decisions.map((d) => {
                    const crit = template.criteria.find((c) => c.key === d.linkedCriterion);
                    const opt = crit?.options.find((o) => o.key === d.linkedOption);
                    return {
                      value: d.key,
                      label: lt(d.label),
                      description: crit ? (opt ? t('form.decisionSets', { criterion: lt(crit.label), option: lt(opt.label), points: opt.points }) : t('form.decisionUnscored', { criterion: lt(crit.label) })) : t('form.decisionNoLink'),
                    };
                  })}
                />
                {err('decision') && <p role="alert" className="mt-1.5 text-xs font-medium text-danger-ink">{err('decision')}</p>}
              </div>
              {template.criteria.map((c) => {
                const isLocked = locked === c.key;
                return (
                  <div key={c.key}>
                    <RadioCards
                      name={`crit-${c.key}`}
                      legend={
                        <span className="inline-flex items-center gap-2">
                          {lt(c.label)} <span className="font-normal text-fg-subtle">({t('detail.weight', { weight: c.weight })})</span>
                          {isLocked && <span className="inline-flex items-center gap-1 text-xs font-medium text-fg-subtle"><Lock className="size-3" aria-hidden />{t('form.locked')}</span>}
                        </span>
                      }
                      columns={3}
                      value={resolved[c.key] ?? ''}
                      onChange={(v) => setValue('scores', { ...scores, [c.key]: v }, { shouldDirty: true })}
                      options={c.options.map((o) => ({
                        value: o.key,
                        label: lt(o.label),
                        description: t('form.points', { points: o.points }),
                        disabled: isLocked,
                      }))}
                    />
                    {isLocked && resolved[c.key] === null && <p className="mt-1.5 text-xs text-fg-subtle">{t('form.lockedUnscored')}</p>}
                  </div>
                );
              })}
              <Field label={t('field.remarks')}>
                <Textarea {...register('remarks')} />
              </Field>
            </div>
            <aside aria-label={t('form.live')} className="lg:sticky lg:top-20 lg:self-start">
              <div className="flex flex-col items-center gap-3 rounded-xl border border-line bg-surface-2 p-5 text-center">
                <ScoreRing value={summary.percent} tone={scoreTone(band)} size={128} stroke={11} label={t('detail.score')} />
                <p className="tabular text-lg font-semibold text-fg" data-testid="live-points">{summary.points} / {summary.max}</p>
                <p className="tabular text-sm text-fg-muted" data-testid="live-percent">{fmtNum(summary.percent, 1)}%</p>
                <CompletenessMeter done={summary.scored} total={summary.total} label={t('detail.completeness')} />
                {!summary.complete && <p className="text-xs text-fg-subtle">{t('form.incompleteNote')}</p>}
              </div>
            </aside>
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => (step === 0 ? nav(-1) : setStep(step - 1))} icon={<ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />}>
          {step === 0 ? t('form.cancel') : t('form.back')}
        </Button>
        {step < 2 ? (
          <Button variant="primary" onClick={() => void goNext()} iconEnd={<ArrowRight className="size-4 rtl:rotate-180" aria-hidden />}>
            {t('form.next')}
          </Button>
        ) : (
          <Button variant="primary" type="submit" loading={save.isPending} icon={<Save className="size-4" aria-hidden />}>
            {isNew ? t('form.create') : t('form.save')}
          </Button>
        )}
      </div>
    </form>
  );
}

export function ConsignmentFormPage() {
  const { t } = useTranslation('consignments');
  const { id } = useParams();
  const companyId = useCompanyId();
  const company = useCurrentCompany();
  const list = useConsignments(companyId);
  const one = useConsignment(companyId, id);
  const suppliers = useSuppliers(companyId);
  const evaluations = useEvaluations(companyId);
  useBreadcrumbs([
    { label: t('title'), to: `/c/${companyId}/consignments` },
    ...(id ? [{ label: one.data?.qcNo ?? '...', to: `/c/${companyId}/consignments/${id}` }, { label: t('form.editTitle') }] : [{ label: t('form.newTitle') }]),
  ]);

  const failed = list.error ?? suppliers.error;
  if (failed) return <PageContainer><ErrorState error={failed} onRetry={() => { void list.refetch(); void suppliers.refetch(); }} /></PageContainer>;
  if (!company || list.isPending || suppliers.isPending) {
    return <PageContainer narrow><div className="space-y-4" role="status" aria-busy><Skeleton className="h-10 w-64" /><Skeleton className="h-96 w-full" /></div></PageContainer>;
  }
  if (id && !one.data) return <PageContainer><NotFoundState actions={<ButtonLink to={`/c/${companyId}/consignments`}>{t('detail.backToList')}</ButtonLink>} /></PageContainer>;

  const { active, templateFor } = makeResolver(company);
  const template = one.data ? templateFor(one.data.templateVersion) : active;
  return (
    <PageContainer narrow>
      <PageHeader title={id ? t('form.editTitle') : t('form.newTitle')} description={id ? undefined : t('form.newHint')} />
      <ConsignmentForm
        key={one.data?.updatedAt ?? 'new'}
        initial={one.data}
        template={template}
        company={company}
        consignments={list.data ?? []}
        suppliers={suppliers.data ?? []}
        evaluations={evaluations.data ?? []}
      />
    </PageContainer>
  );
}
