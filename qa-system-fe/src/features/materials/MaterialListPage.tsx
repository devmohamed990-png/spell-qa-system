import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useCompanyId } from '@/app/auth';
import { useCurrentCompany } from '@/app/company';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { useConsignments, useSuppliers } from '@/data/hooks';
import { fmtNum } from '@/domain/dates';
import { Badge, DataTable, EmptyState, ErrorState, FilterBar, PageHeader, Skeleton, type Column } from '@/components/ui';
import { buildRows, norm, today, TypeBadge } from '@/features/consignments/lib';
import { deriveMaterials, type MaterialSummary } from './lib';

export function MaterialListPage() {
  const { t } = useTranslation('materials');
  const nav = useNavigate();
  const companyId = useCompanyId();
  const company = useCurrentCompany();
  const consignments = useConsignments(companyId);
  const suppliers = useSuppliers(companyId);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  useBreadcrumbs([{ label: t('title') }]);

  const materials = useMemo(
    () => (company && consignments.data ? deriveMaterials(buildRows(consignments.data, suppliers.data ?? [], company, today())) : []),
    [company, consignments.data, suppliers.data],
  );
  const filtered = useMemo(() => {
    const q = norm(search).trim();
    return materials.filter((m) => (!type || m.type === type) && (!q || norm(`${m.rmCode} ${m.rmName}`).includes(q)));
  }, [materials, search, type]);

  if (!company) return <PageContainer><Skeleton className="h-64 w-full" /></PageContainer>;
  const loading = consignments.isPending;

  const columns: Column<MaterialSummary>[] = [
    { key: 'code', header: t('col.rmCode'), cell: (m) => <span className="tabular font-medium text-fg">{m.rmCode}</span>, sortValue: (m) => m.rmCode, width: '9rem' },
    { key: 'name', header: t('col.name'), cell: (m) => m.rmName, sortValue: (m) => m.rmName.toLowerCase() },
    { key: 'type', header: t('col.type'), cell: (m) => <TypeBadge type={m.type} />, sortValue: (m) => m.type, hideBelow: 'sm' },
    { key: 'lots', header: t('col.lots'), cell: (m) => <span className="tabular">{m.lots.length}</span>, sortValue: (m) => m.lots.length, numeric: true },
    { key: 'suppliers', header: t('col.suppliers'), cell: (m) => <span className="tabular">{m.supplierIds.length}</span>, sortValue: (m) => m.supplierIds.length, numeric: true, hideBelow: 'md' },
    { key: 'avg', header: t('col.average'), cell: (m) => <span className="tabular font-medium">{m.average === null ? '-' : `${fmtNum(m.average, 1)}%`}</span>, sortValue: (m) => m.average, numeric: true },
    {
      key: 'rejects',
      header: t('col.rejects'),
      cell: (m) => (m.rejects > 0 ? <Badge tone="danger" size="sm"><span className="tabular">{m.rejects}</span></Badge> : <span className="tabular text-fg-subtle">0</span>),
      sortValue: (m) => m.rejects,
      numeric: true,
    },
  ];

  return (
    <PageContainer>
      <PageHeader title={t('title')} description={t('subtitle')} />
      {consignments.isError ? (
        <ErrorState error={consignments.error} onRetry={() => void consignments.refetch()} />
      ) : (
        <div className="space-y-5">
          <FilterBar
            search={{ value: search, onChange: setSearch, placeholder: t('list.search') }}
            filters={[{ key: 'type', label: t('col.type'), value: type, onChange: setType, options: (['API', 'EXCIPIENT', 'OTHER'] as const).map((v) => ({ value: v, label: t(`type.${v}`) })) }]}
            onClear={() => { setSearch(''); setType(''); }}
            resultCount={loading ? undefined : filtered.length}
          />
          <DataTable
            caption={t('list.caption')}
            columns={columns}
            rows={filtered}
            rowKey={(m) => m.rmCode}
            onRowClick={(m) => nav(`/c/${companyId}/materials/${encodeURIComponent(m.rmCode)}`)}
            loading={loading}
            defaultSort={{ key: 'code', dir: 'asc' }}
            empty={<EmptyState compact title={materials.length === 0 ? t('list.emptyTitle') : t('list.noMatchTitle')} description={materials.length === 0 ? t('list.emptyBody') : t('list.noMatchBody')} />}
          />
        </div>
      )}
    </PageContainer>
  );
}
