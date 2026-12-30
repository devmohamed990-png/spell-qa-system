import { DEFAULT_BRAND } from '@/domain/color';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useCreateCompany, usePlatform } from '@/data/hooks';
import { resolveBrand } from '@/domain/color';
import { LIBRARY_IDS, libraryTemplate, type LibraryId } from '@/domain/templates/library';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { Badge, Button, Card, CardHeader, ErrorState, Field, Input, PageHeader, RadioCards, Skeleton, Stepper, useErrorMessage, useToast } from '@/components/ui';
import { BrandEditor } from '@/features/settings/BrandEditor';
import { FormMetaEditor } from '@/features/settings/FormMetaEditor';
import { TemplateEditor } from '@/features/settings/TemplateEditor';
import { templateProblems } from '@/features/settings/lib';
import { UsersStep } from './UsersStep';
import { buildBody, formDefaults, suggestSlug, validateSlug, type WizardDraft } from './lib';

const STEP_KEYS = ['details', 'branding', 'template', 'forms', 'users', 'review'] as const;

export function NewCompanyPage() {
  const { t } = useTranslation('platform');
  const { t: ts } = useTranslation('settings');
  const nav = useNavigate();
  const platform = usePlatform();
  const create = useCreateCompany();
  const toast = useToast();
  const errMsg = useErrorMessage();
  useBreadcrumbs([{ label: t('title'), to: '/platform/companies' }, { label: t('wizard.title') }]);

  const [step, setStep] = useState(0);
  const [serverError, setServerError] = useState<unknown>(null);
  const [d, setD] = useState<WizardDraft>(() => ({
    name: '', shortName: '', id: '', idTouched: false, department: '', qcNoPattern: 'QC {n}/{yy}', expiryWarningDays: 180,
    logoDataUrl: null, primaryColor: DEFAULT_BRAND, libraryId: 'BLANK', template: libraryTemplate('BLANK'),
    forms: { consignment: formDefaults(t('wizard.defaultConsignmentTitle')), performance: formDefaults(t('wizard.defaultPerformanceTitle')) },
    members: [],
  }));
  const set = (p: Partial<WizardDraft>) => setD((x) => ({ ...x, ...p }));

  const existingIds = useMemo(() => platform.data?.companies.map((c) => c.id) ?? [], [platform.data]);
  const slugProblem = validateSlug(d.id, existingIds);
  const problems = templateProblems(d.template);
  const detailsErrors = {
    name: d.name.trim() ? undefined : t('wizard.required'),
    shortName: d.shortName.trim() ? undefined : t('wizard.required'),
    id: slugProblem ? t(`wizard.slug.${slugProblem}`) : undefined,
    qcNoPattern: d.qcNoPattern.includes('{n}') ? undefined : t('wizard.patternNeedsN'),
  };
  const valid: Record<(typeof STEP_KEYS)[number], boolean> = {
    details: Object.values(detailsErrors).every((e) => !e),
    branding: /^#[0-9a-fA-F]{6}$/.test(d.primaryColor),
    template: problems.length === 0,
    forms: d.forms.consignment.title.trim() !== '' && d.forms.performance.title.trim() !== '',
    users: true,
    review: true,
  };
  const key = STEP_KEYS[step]!;
  const allValid = STEP_KEYS.every((k) => valid[k]);

  const onName = (name: string) => set({ name, ...(d.idTouched ? {} : { id: suggestSlug(name) }) });

  const submit = async () => {
    setServerError(null);
    try {
      const created = await create.mutateAsync(buildBody(d));
      toast.success(t('wizard.created', { name: created.name }));
      nav(`/c/${created.id}`);
    } catch (e) {
      setServerError(e);
      toast.error(t('wizard.createFailed'), errMsg(e));
    }
  };

  if (platform.isPending) return <PageContainer narrow><div role="status" aria-busy className="space-y-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-72" /></div></PageContainer>;
  if (platform.isError) return <PageContainer narrow><ErrorState error={platform.error} onRetry={() => void platform.refetch()} /></PageContainer>;

  const brand = resolveBrand(d.primaryColor);
  const review: [string, string][] = [
    [t('wizard.review.name'), `${d.name} (${d.shortName})`],
    [t('wizard.review.id'), `data/companies/${d.id}/`],
    [t('wizard.review.department'), d.department || '-'],
    [t('wizard.review.pattern'), d.qcNoPattern],
    [t('wizard.review.color'), brand.fallback ? `${d.primaryColor} -> ${brand.color}` : d.primaryColor],
    [t('wizard.review.template'), `${d.template.name} (${d.template.criteria.length} / ${d.template.decisions.length} / ${d.template.bands.length})`],
    [t('wizard.review.forms'), `${d.forms.consignment.title}; ${d.forms.performance.title}`],
    [t('wizard.review.users'), String(d.members.length)],
  ];

  return (
    <PageContainer>
      <PageHeader title={t('wizard.title')} description={t('wizard.subtitle')} />
      <Stepper className="mb-6" current={step} onStepClick={setStep} steps={STEP_KEYS.map((k) => ({ key: k, label: t(`wizard.steps.${k}`) }))} />

      <section aria-label={t(`wizard.steps.${key}`)} className="space-y-5">
        {key === 'details' && (
          <Card>
            <CardHeader title={t('wizard.steps.details')} description={t('wizard.detailsHint')} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('wizard.name')} required error={d.name === '' ? undefined : detailsErrors.name}><Input data-testid="wiz-name" value={d.name} onChange={(e) => onName(e.target.value)} /></Field>
              <Field label={t('wizard.shortName')} required error={d.shortName === '' ? undefined : detailsErrors.shortName}><Input data-testid="wiz-short" value={d.shortName} onChange={(e) => set({ shortName: e.target.value })} /></Field>
              <Field label={t('wizard.id')} required hint={t('wizard.idHint')} error={d.id === '' ? undefined : detailsErrors.id}>
                <Input data-testid="wiz-id" value={d.id} onChange={(e) => set({ id: e.target.value, idTouched: true })} />
              </Field>
              <Field label={t('wizard.department')}><Input value={d.department} onChange={(e) => set({ department: e.target.value })} /></Field>
              <Field label={t('wizard.pattern')} required hint={t('wizard.patternHint')} error={detailsErrors.qcNoPattern}><Input value={d.qcNoPattern} onChange={(e) => set({ qcNoPattern: e.target.value })} /></Field>
              <Field label={t('wizard.expiryDays')}><Input type="number" min={0} className="tabular max-w-40" value={d.expiryWarningDays} onChange={(e) => set({ expiryWarningDays: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} /></Field>
            </div>
          </Card>
        )}
        {key === 'branding' && (
          <BrandEditor name={d.name || t('wizard.title')} shortName={d.shortName} department={d.department} logoDataUrl={d.logoDataUrl} color={d.primaryColor} form={d.forms.consignment} onChange={(p) => set(p)} />
        )}
        {key === 'template' && (
          <>
            <RadioCards<string>
              name="library"
              legend={ts('template.libraryTitle')}
              value={d.libraryId}
              onChange={(id) => set({ libraryId: id, template: libraryTemplate(id) })}
              options={LIBRARY_IDS.map((id: LibraryId) => ({ value: id, label: ts(`template.library.${id}`), description: ts(`template.libraryDesc.${id}`) }))}
            />
            <TemplateEditor hideLibrary value={d.template} onChange={(template) => set({ template })} problems={problems} />
          </>
        )}
        {key === 'forms' && (
          <div className="space-y-5">
            <FormMetaEditor idPrefix="consignment" title={ts('forms.consignment')} value={d.forms.consignment} onChange={(v) => set({ forms: { ...d.forms, consignment: v } })} />
            <FormMetaEditor idPrefix="performance" title={ts('forms.performance')} value={d.forms.performance} onChange={(v) => set({ forms: { ...d.forms, performance: v } })} />
          </div>
        )}
        {key === 'users' && <UsersStep members={d.members} users={platform.data?.users ?? []} onChange={(members) => set({ members })} />}
        {key === 'review' && (
          <Card>
            <CardHeader title={t('wizard.steps.review')} description={t('wizard.reviewHint')} />
            <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2" data-testid="wizard-review">
              {review.map(([k, v]) => (
                <div key={k}><dt className="text-xs text-fg-subtle">{k}</dt><dd className="break-words text-sm font-medium text-fg">{v}</dd></div>
              ))}
            </dl>
            {!allValid && <p role="alert" className="mt-4 text-[13px] font-medium text-danger-ink">{t('wizard.fixSteps', { steps: STEP_KEYS.filter((k) => !valid[k]).map((k) => t(`wizard.steps.${k}`)).join(', ') })}</p>}
            {serverError != null && <div className="mt-4"><ErrorState compact error={serverError} title={t('wizard.createFailed')} /></div>}
          </Card>
        )}
      </section>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <Button variant="ghost" icon={<ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />} disabled={step === 0} onClick={() => setStep(step - 1)}>{t('wizard.back')}</Button>
        <div className="flex items-center gap-3">
          {!valid[key] && <Badge tone="warning" size="sm">{t('wizard.stepIncomplete')}</Badge>}
          {key !== 'review' ? (
            <Button variant="primary" iconEnd={<ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />} disabled={!valid[key]} onClick={() => setStep(step + 1)}>{t('wizard.next')}</Button>
          ) : (
            <Button variant="primary" icon={<Check className="size-4" aria-hidden />} loading={create.isPending} disabled={!allValid} onClick={() => void submit()}>{t('wizard.create')}</Button>
          )}
        </div>
      </div>
    </PageContainer>
  );
}
