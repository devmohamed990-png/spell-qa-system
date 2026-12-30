import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowUpRight, Building2, FileText, Info, Palette, Workflow } from 'lucide-react';
import { useCompany, useSaveCompany } from '@/data/hooks';
import type { Company } from '@/domain/schemas';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { Badge, Card, CompanyMark, ConfirmDialog, ErrorState, Skeleton, Tabs, useErrorMessage, useToast, Checkbox, ButtonLink } from '@/components/ui';
import { BrandingPage } from '@/features/settings/BrandingPage';
import { FormsPage } from '@/features/settings/FormsPage';
import { GeneralPage } from '@/features/settings/GeneralPage';
import { SettingsContext } from '@/features/settings/context';

type TabKey = 'details' | 'branding' | 'forms';

/**
 * Platform -> Companies -> Edit (BR-032 / F13). The editors are the company settings pages, mounted under a
 * SettingsContext for this company; every tab stays mounted so unsaved drafts survive tab switches.
 */
export function CompanyEditPage() {
  const { t } = useTranslation('platform');
  const { t: ts } = useTranslation('settings');
  const { companyId = '' } = useParams();
  const company = useCompany(companyId);
  const saveMut = useSaveCompany(companyId);
  const qc = useQueryClient();
  const toast = useToast();
  const errMsg = useErrorMessage();
  const [tab, setTab] = useState<TabKey>('details');
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [confirmOff, setConfirmOff] = useState(false);
  useBreadcrumbs([{ label: t('title'), to: '/platform/companies' }, { label: company.data?.shortName ?? companyId }]);

  const reportDirty = useCallback((id: string, d: boolean) => setDirty((x) => (x[id] === d ? x : { ...x, [id]: d })), []);
  const anyDirty = Object.values(dirty).some(Boolean);

  // unsaved changes: warn when the tab or window is closed or reloaded
  useEffect(() => {
    if (!anyDirty) return;
    const on = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', on);
    return () => window.removeEventListener('beforeunload', on);
  }, [anyDirty]);

  const save = useCallback(
    async (next: Company): Promise<Company | null> => {
      try {
        const saved = await saveMut.mutateAsync(next);
        toast.success(ts('saved'));
        void qc.invalidateQueries({ queryKey: ['platform'] });
        return saved;
      } catch (e) {
        const stale = (e as { code?: string }).code === 'STALE_REVISION';
        toast.error(stale ? ts('staleTitle') : ts('saveFailed'), errMsg(e));
        if (stale) void qc.invalidateQueries({ queryKey: ['company', companyId] });
        return null;
      }
    },
    [saveMut, toast, ts, qc, errMsg, companyId],
  );
  const ctx = useMemo(
    () => (company.data ? { company: company.data, companyId, canManage: true, saving: saveMut.isPending, save, reportDirty } : null),
    [company.data, companyId, saveMut.isPending, save, reportDirty],
  );

  if (company.isError) return <PageContainer><ErrorState error={company.error} onRetry={() => void company.refetch()} /></PageContainer>;
  if (!company.data || !ctx) return <PageContainer><div role="status" aria-busy className="space-y-4"><Skeleton className="h-20 w-full" /><Skeleton className="h-96 w-full" /></div></PageContainer>;
  const c = company.data;

  const toggleActive = async (next: boolean) => {
    setConfirmOff(false);
    const saved = await save({ ...c, active: next });
    if (saved) toast.success(t(next ? 'list.activated' : 'list.deactivated', { name: c.name }));
  };
  const leave = (e: React.MouseEvent) => {
    if (anyDirty && !window.confirm(ts('unsavedLeave'))) e.preventDefault();
  };

  return (
    <PageContainer>
      <Link to="/platform/companies" onClick={leave} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-fg-subtle hover:text-fg">
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
        {t('edit.back')}
      </Link>
      <Card className="mb-5">
        <div className="flex flex-wrap items-center gap-4">
          <CompanyMark name={c.name} logoDataUrl={c.logoDataUrl} color={c.primaryColor} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold tracking-tight text-fg">{c.name}</h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-fg-subtle">
              <code dir="ltr" data-testid="company-id" className="rounded bg-sunken px-1.5 py-0.5">{c.id}</code>
              <Badge tone={c.active ? 'success' : 'neutral'} size="sm">{t(c.active ? 'list.active' : 'list.inactive')}</Badge>
            </p>
            <p className="mt-1.5 flex items-start gap-1.5 text-xs text-fg-subtle"><Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />{t('edit.idNote')}</p>
          </div>
          <Checkbox
            checked={c.active}
            onChange={(e) => (e.target.checked ? void toggleActive(true) : setConfirmOff(true))}
            label={t('edit.active')}
            description={t('edit.activeHint')}
            className="max-w-xs"
          />
        </div>
      </Card>

      <SettingsContext.Provider value={ctx}>
        <Tabs
          idPrefix="company-edit"
          aria-label={t('edit.tabs')}
          value={tab}
          onChange={(k) => setTab(k as TabKey)}
          tabs={[
            { key: 'details', label: t('edit.tabDetails'), icon: <Building2 className="size-4" aria-hidden /> },
            { key: 'branding', label: t('edit.tabBranding'), icon: <Palette className="size-4" aria-hidden /> },
            { key: 'forms', label: t('edit.tabForms'), icon: <FileText className="size-4" aria-hidden /> },
          ]}
          className="mb-5"
        />
        <div id="company-edit-panel-details" role="tabpanel" aria-labelledby="company-edit-tab-details" hidden={tab !== 'details'}><GeneralPage /></div>
        <div id="company-edit-panel-branding" role="tabpanel" aria-labelledby="company-edit-tab-branding" hidden={tab !== 'branding'}><BrandingPage /></div>
        <div id="company-edit-panel-forms" role="tabpanel" aria-labelledby="company-edit-tab-forms" hidden={tab !== 'forms'}><FormsPage /></div>
      </SettingsContext.Provider>

      <Card className="mt-5">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink" aria-hidden><Workflow className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-fg">{t('edit.templateTitle')}</p>
            <p className="text-[13px] text-fg-subtle">{t('edit.templateBody')}</p>
          </div>
          <ButtonLink to={`/c/${c.id}/settings/template`} variant="secondary" iconEnd={<ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden />}>{t('edit.templateOpen')}</ButtonLink>
        </div>
      </Card>

      <ConfirmDialog
        open={confirmOff}
        onClose={() => setConfirmOff(false)}
        onConfirm={() => void toggleActive(false)}
        destructive
        loading={saveMut.isPending}
        title={t('list.deactivateTitle', { name: c.name })}
        description={t('edit.deactivateBody')}
        confirmLabel={t('list.deactivate')}
      />
    </PageContainer>
  );
}
