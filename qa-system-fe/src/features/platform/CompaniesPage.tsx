import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Building2, Pencil, Plus, Power } from 'lucide-react';
import { useCompany, useConsignments, usePlatform, useSaveCompany } from '@/data/hooks';
import type { CompanySummary } from '@/domain/schemas';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { Badge, Button, ButtonLink, Card, CompanyMark, ConfirmDialog, DataTable, EmptyState, ErrorState, PageHeader, Skeleton, useErrorMessage, useToast, type Column } from '@/components/ui';

function LotsCount({ id }: { id: string }) {
  const q = useConsignments(id);
  return <span className="tabular">{q.data ? q.data.length : '-'}</span>;
}

function ActiveToggle({ summary }: { summary: CompanySummary }) {
  const { t } = useTranslation('platform');
  const company = useCompany(summary.id);
  const save = useSaveCompany(summary.id);
  const toast = useToast();
  const errMsg = useErrorMessage();
  const [confirm, setConfirm] = useState(false);
  const target = !summary.active;
  const run = async () => {
    if (!company.data) return;
    try {
      await save.mutateAsync({ ...company.data, active: target });
      toast.success(t(target ? 'list.activated' : 'list.deactivated', { name: summary.name }));
    } catch (e) {
      toast.error((e as { code?: string }).code === 'STALE_REVISION' ? t('list.staleTitle') : t('list.toggleFailed'), errMsg(e));
    } finally {
      setConfirm(false);
    }
  };
  return (
    <>
      <Button size="sm" variant="ghost" icon={<Power className="size-4" aria-hidden />} disabled={!company.data} aria-label={`${t(target ? 'list.activate' : 'list.deactivate')}: ${summary.name}`} onClick={() => (target ? void run() : setConfirm(true))}>
        {t(target ? 'list.activate' : 'list.deactivate')}
      </Button>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => void run()} destructive loading={save.isPending} title={t('list.deactivateTitle', { name: summary.name })} description={t('list.deactivateBody')} confirmLabel={t('list.deactivate')} />
    </>
  );
}

export function CompaniesPage() {
  const { t } = useTranslation('platform');
  const nav = useNavigate();
  const platform = usePlatform();
  useBreadcrumbs([{ label: t('title') }]);
  const companies = platform.data?.companies ?? [];
  const users = platform.data?.users ?? [];
  const usersOf = (id: string) => users.filter((u) => u.memberships.some((m) => m.companyId === id)).length;
  const open = (c: CompanySummary) => nav(`/c/${c.id}`);

  const columns: Column<CompanySummary>[] = [
    { key: 'name', header: t('list.company'), sortValue: (c) => c.name, cell: (c) => (
      <span className="flex items-center gap-3"><CompanyMark name={c.name} logoDataUrl={c.logoDataUrl} color={c.primaryColor} size="sm" /><span className="min-w-0"><span className="block truncate font-medium text-fg">{c.name}</span><span className="block truncate text-xs text-fg-subtle">{c.shortName}</span></span></span>
    ) },
    { key: 'id', header: t('list.id'), sortValue: (c) => c.id, hideBelow: 'sm', cell: (c) => <code dir="ltr" className="text-[13px]">{c.id}</code> },
    { key: 'users', header: t('list.users'), numeric: true, sortValue: (c) => usersOf(c.id), cell: (c) => <span className="tabular">{usersOf(c.id)}</span> },
    { key: 'lots', header: t('list.lots'), numeric: true, hideBelow: 'md', cell: (c) => <LotsCount id={c.id} /> },
    { key: 'active', header: t('list.status'), sortValue: (c) => (c.active ? 1 : 0), cell: (c) => <Badge tone={c.active ? 'success' : 'neutral'} size="sm">{t(c.active ? 'list.active' : 'list.inactive')}</Badge> },
    { key: 'actions', header: <span className="sr-only">{t('list.actions')}</span>, align: 'end', cell: (c) => (
      <span className="flex justify-end gap-1">
        <ButtonLink to={`/platform/companies/${encodeURIComponent(c.id)}/edit`} size="sm" variant="ghost" icon={<Pencil className="size-4" aria-hidden />} aria-label={`${t('list.edit')}: ${c.name}`} onClick={(e) => e.stopPropagation()}>{t('list.edit')}</ButtonLink>
        <Button size="sm" variant="secondary" iconEnd={<ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden />} aria-label={`${t('list.open')}: ${c.name}`} onClick={(e) => { e.stopPropagation(); open(c); }}>{t('list.open')}</Button>
        <span onClick={(e) => e.stopPropagation()}><ActiveToggle summary={c} /></span>
      </span>
    ) },
  ];

  return (
    <PageContainer>
      <PageHeader title={t('title')} description={t('subtitle')} actions={<ButtonLink to="/platform/companies/new" variant="primary" icon={<Plus className="size-4" aria-hidden />}>{t('list.new')}</ButtonLink>} />
      {platform.isError ? (
        <ErrorState error={platform.error} onRetry={() => void platform.refetch()} />
      ) : platform.isPending ? (
        <div role="status" aria-busy className="space-y-4"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</div><Skeleton className="h-64" /></div>
      ) : companies.length === 0 ? (
        <EmptyState icon={<Building2 />} title={t('list.emptyTitle')} description={t('list.emptyBody')} actions={<ButtonLink to="/platform/companies/new" variant="primary">{t('list.new')}</ButtonLink>} />
      ) : (
        <div className="space-y-6">
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label={t('list.cards')}>
            {companies.map((c) => (
              <li key={c.id}>
                <Card interactive className="relative h-full overflow-hidden">
                  <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: c.primaryColor }} />
                  <div className="flex items-start gap-4">
                    <CompanyMark name={c.name} logoDataUrl={c.logoDataUrl} color={c.primaryColor} size="lg" />
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-[15px] font-semibold text-fg">{c.name}</h2>
                      <p className="truncate text-xs text-fg-subtle" dir="ltr">{c.id}</p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <Badge tone={c.active ? 'success' : 'neutral'} size="sm">{t(c.active ? 'list.active' : 'list.inactive')}</Badge>
                        <span className="tabular text-xs text-fg-muted">{t('list.usersCount', { count: usersOf(c.id) })}</span>
                        <ButtonLink to={`/platform/companies/${encodeURIComponent(c.id)}/edit`} size="sm" variant="ghost" icon={<Pencil className="size-4" aria-hidden />} className="ms-auto" aria-label={`${t('list.edit')}: ${c.name}`}>{t('list.edit')}</ButtonLink>
                      </div>
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          <DataTable caption={t('list.table')} rows={companies} rowKey={(c) => c.id} columns={columns} onRowClick={open} pageSize={0} />
        </div>
      )}
    </PageContainer>
  );
}
