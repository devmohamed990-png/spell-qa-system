import { canonicalCountries, countryKey } from '@/features/dashboard/countries';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CircleCheck, PackageCheck, Plus, ShieldQuestion, Truck } from 'lucide-react';
import { Can } from '@/app/auth';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { Badge, BandBadge, Button, DataTable, EmptyState, ErrorState, FilterBar, PageHeader, Skeleton, StatCard, type Column } from '@/components/ui';
import { fmtNum } from '@/domain/dates';
import { useLocalText } from '@/i18n';
import { useQualityData } from './useQualityData';
import { SupplierEditor } from './SupplierEditor';
import type { SupplierStat } from './stats';

export function SuppliersListPage() {
  const { t } = useTranslation('suppliers');
  const lt = useLocalText();
  const nav = useNavigate();
  const q = useQualityData();
  useBreadcrumbs([{ label: t('title') }]);
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [active, setActive] = useState('');
  const [master, setMaster] = useState('');
  const [band, setBand] = useState('');
  const [adding, setAdding] = useState(false);

  const countries = useMemo(() => [...canonicalCountries(q.stats.map((s) => s.supplier.country)).values()].sort((a, b) => a.localeCompare(b)), [q.stats]);
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return q.stats.filter(
      (s) =>
        (!needle || [s.supplier.name, s.supplier.erpCode ?? '', s.supplier.city ?? ''].some((v) => v.toLowerCase().includes(needle))) &&
        (!country || countryKey(s.supplier.country) === countryKey(country)) &&
        (!active || (active === 'yes') === s.supplier.active) &&
        (!master || (master === 'yes') === s.supplier.inErpMaster) &&
        (!band || (band === 'none' ? s.band === null : s.band?.key === band)),
    );
  }, [q.stats, search, country, active, master, band]);

  const tiles = useMemo(
    () => ({
      total: q.stats.length,
      active: q.stats.filter((s) => s.supplier.active).length,
      notInMaster: q.stats.filter((s) => !s.supplier.inErpMaster).length,
      withLots: q.stats.filter((s) => s.lots > 0).length,
    }),
    [q.stats],
  );

  const columns: Column<SupplierStat>[] = [
    { key: 'name', header: t('col.name'), cell: (s) => <span className="font-medium text-fg">{s.supplier.name}</span>, sortValue: (s) => s.supplier.name },
    { key: 'erp', header: t('col.erpCode'), cell: (s) => (s.supplier.erpCode ? <span className="tabular">{s.supplier.erpCode}</span> : <Badge tone="warning" size="sm">{t('notInErp')}</Badge>), sortValue: (s) => s.supplier.erpCode, hideBelow: 'sm' },
    { key: 'city', header: t('col.city'), cell: (s) => s.supplier.city ?? '', sortValue: (s) => s.supplier.city, hideBelow: 'lg' },
    { key: 'country', header: t('col.country'), cell: (s) => s.supplier.country ?? '', sortValue: (s) => s.supplier.country, hideBelow: 'md' },
    { key: 'lots', header: t('col.lots'), numeric: true, cell: (s) => <span className="tabular">{s.lots}</span>, sortValue: (s) => s.lots },
    { key: 'rejects', header: t('col.rejects'), numeric: true, cell: (s) => <span className="tabular">{s.rejects}</span>, sortValue: (s) => s.rejects, hideBelow: 'md' },
    { key: 'avg', header: t('col.average'), numeric: true, cell: (s) => (s.average === null ? '-' : `${fmtNum(s.average, 1)}%`), sortValue: (s) => s.average },
    { key: 'band', header: t('col.band'), cell: (s) => <BandBadge band={s.band ?? undefined} size="sm" />, sortValue: (s) => s.average },
    { key: 'status', header: t('col.status'), cell: (s) => <Badge tone={s.supplier.active ? 'success' : 'neutral'} size="sm">{s.supplier.active ? t('status.active') : t('status.inactive')}</Badge>, sortValue: (s) => (s.supplier.active ? 1 : 0), hideBelow: 'sm' },
  ];

  const header = (
    <PageHeader
      title={t('title')}
      description={t('description')}
      actions={
        <Can perm="supplier.manage">
          <Button variant="primary" icon={<Plus className="size-4" aria-hidden />} onClick={() => setAdding(true)}>{t('actions.add')}</Button>
        </Can>
      }
    />
  );

  if (q.error) return <PageContainer>{header}<ErrorState error={q.error} onRetry={q.refetch} /></PageContainer>;
  if (q.loading || !q.template) {
    return (
      <PageContainer>
        {header}
        <div role="status" aria-busy aria-label={t('loading')} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
          <Skeleton className="h-96 rounded-xl" />
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="space-y-5">
      {header}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('tiles.total')} value={fmtNum(tiles.total, 0)} icon={<Truck />} tone="brand" />
        <StatCard label={t('tiles.active')} value={fmtNum(tiles.active, 0)} icon={<CircleCheck />} tone="success" />
        <StatCard label={t('tiles.notInMaster')} value={fmtNum(tiles.notInMaster, 0)} hint={t('tiles.notInMasterHint')} icon={<ShieldQuestion />} tone="warning" />
        <StatCard label={t('tiles.withLots')} value={fmtNum(tiles.withLots, 0)} icon={<PackageCheck />} tone="info" />
      </div>
      <FilterBar
        search={{ value: search, onChange: setSearch, placeholder: t('searchPlaceholder') }}
        resultCount={rows.length}
        onClear={() => { setSearch(''); setCountry(''); setActive(''); setMaster(''); setBand(''); }}
        filters={[
          { key: 'country', label: t('col.country'), value: country, onChange: setCountry, options: countries.map((c) => ({ value: c, label: c })) },
          { key: 'active', label: t('col.status'), value: active, onChange: setActive, options: [{ value: 'yes', label: t('status.active') }, { value: 'no', label: t('status.inactive') }] },
          { key: 'master', label: t('filter.master'), value: master, onChange: setMaster, options: [{ value: 'yes', label: t('filter.inMaster') }, { value: 'no', label: t('notInErp') }] },
          { key: 'band', label: t('col.band'), value: band, onChange: setBand, options: [...q.template.bands.map((b) => ({ value: b.key, label: lt(b.label) })), { value: 'none', label: t('noBand') }] },
        ]}
      />
      <DataTable
        caption={t('title')}
        columns={columns}
        rows={rows}
        rowKey={(s) => s.supplier.id}
        onRowClick={(s) => nav(`/c/${q.companyId}/suppliers/${s.supplier.id}`)}
        defaultSort={{ key: 'name', dir: 'asc' }}
        empty={<EmptyState compact title={t('empty.title')} description={t('empty.body')} />}
        rowClassName={(s) => (s.supplier.active ? undefined : 'opacity-70')}
      />
      <SupplierEditor open={adding} onClose={() => setAdding(false)} onSaved={(s) => nav(`/c/${q.companyId}/suppliers/${s.id}`)} />
    </PageContainer>
  );
}
