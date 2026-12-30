import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarClock, CalendarX2, Hourglass, Truck } from 'lucide-react';
import { Badge, DataTable, FilterBar, StatCard, type Column } from '@/components/ui';
import { fmtNum } from '@/domain/dates';
import { formatDate, useLang, useLocalText } from '@/i18n';
import { expiryBuckets, type LotInfo } from '@/features/suppliers/stats';
import type { QualityData } from '@/features/suppliers/useQualityData';
import { exportXlsx } from '@/lib/exportXlsx';
import { xlsxFileName } from '@/domain/xlsx';
import { windowOptions } from './logic';
import { NoRows, ReportShell } from './common';

export function ExpiryReport({ q }: { q: QualityData }) {
  const { t } = useTranslation('reports');
  const lt = useLocalText();
  const rtl = useLang() === 'ar';
  const nav = useNavigate();
  const defaultDays = q.company?.expiryWarningDays ?? 0;
  const [windowValue, setWindowValue] = useState('');
  const [status, setStatus] = useState('');
  const [supplier, setSupplier] = useState('');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const days = windowValue ? Number(windowValue) : defaultDays;

  const nameOf = useMemo(() => new Map((q.suppliers ?? []).map((s) => [s.id, s.name])), [q.suppliers]);
  const buckets = useMemo(() => expiryBuckets(q.lots, q.today, days), [q.lots, q.today, days]);
  const base = useMemo(() => [...buckets.expiring, ...buckets.expired], [buckets]);
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return base.filter(
      (l) =>
        (!status || (status === 'expired') === (l.daysLeft !== null && l.daysLeft < 0)) &&
        (!supplier || l.c.supplierId === supplier) &&
        (!type || l.materialType === type) &&
        (!needle || [l.c.qcNo, l.c.rmName, l.c.rmCode, l.c.supplierBatchNo, nameOf.get(l.c.supplierId) ?? ''].some((v) => v.toLowerCase().includes(needle))),
    );
  }, [base, status, supplier, type, search, nameOf]);
  const supplierOptions = useMemo(
    () => [...new Set(base.map((l) => l.c.supplierId))].map((id) => ({ value: id, label: nameOf.get(id) ?? id })).sort((a, b) => a.label.localeCompare(b.label)),
    [base, nameOf],
  );
  const expired = rows.filter((l) => (l.daysLeft ?? 0) < 0).length;
  const expiring = rows.length - expired;
  const soonest = buckets.expiring[0]?.c.expDate ?? null;

  const state = (l: LotInfo) => ((l.daysLeft ?? 0) < 0 ? t('expiry.expired') : t('expiry.expiring'));
  const columns: Column<LotInfo>[] = [
    { key: 'qc', header: t('col.qcNo'), cell: (l) => <span className="tabular font-medium text-fg">{l.c.qcNo}</span>, sortValue: (l) => l.c.serial },
    { key: 'rm', header: t('col.material'), cell: (l) => <><span className="block font-medium text-fg">{l.c.rmName}</span><span className="tabular text-xs text-fg-subtle">{l.c.rmCode}</span></>, sortValue: (l) => l.c.rmName },
    { key: 'supplier', header: t('col.supplier'), cell: (l) => nameOf.get(l.c.supplierId) ?? l.c.supplierId, sortValue: (l) => nameOf.get(l.c.supplierId), hideBelow: 'md' },
    { key: 'batch', header: t('col.batch'), cell: (l) => <span className="tabular">{l.c.supplierBatchNo}</span>, hideBelow: 'lg' },
    { key: 'exp', header: t('col.expDate'), cell: (l) => <span className="tabular">{formatDate(l.c.expDate)}</span>, sortValue: (l) => l.c.expDate },
    {
      key: 'days', header: t('expiry.daysLeft'), numeric: true, sortValue: (l) => l.daysLeft,
      cell: (l) => <span className="tabular">{(l.daysLeft ?? 0) < 0 ? t('expiry.overdue', { count: Math.abs(l.daysLeft ?? 0) }) : t('expiry.inDays', { count: l.daysLeft ?? 0 })}</span>,
    },
    { key: 'status', header: t('col.status'), cell: (l) => <Badge tone={(l.daysLeft ?? 0) < 0 ? 'danger' : 'warning'} size="sm">{state(l)}</Badge>, sortValue: (l) => l.daysLeft },
    { key: 'decision', header: t('col.decision'), cell: (l) => (l.decision ? lt(l.decision.label) : l.c.decision), hideBelow: 'lg' },
  ];

  const onExport = () =>
    exportXlsx({
      fileName: xlsxFileName(q.companyId, `expiry-${days}d`, q.today),
      sheetName: t('expiry.title'),
      rtl,
      rows,
      columns: [
        { header: t('col.qcNo'), value: (l) => l.c.qcNo },
        { header: t('col.rmCode'), value: (l) => l.c.rmCode },
        { header: t('col.material'), value: (l) => l.c.rmName },
        { header: t('col.supplier'), value: (l) => nameOf.get(l.c.supplierId) ?? '' },
        { header: t('col.batch'), value: (l) => l.c.supplierBatchNo },
        { header: t('col.expDate'), type: 'date', value: (l) => l.c.expDate ?? null },
        { header: t('expiry.daysLeft'), type: 'number', value: (l) => l.daysLeft ?? null },
        { header: t('col.status'), value: (l) => state(l) },
        { header: t('col.decision'), value: (l) => (l.decision ? lt(l.decision.label) : l.c.decision) },
      ],
    });

  return (
    <ReportShell
      companyId={q.companyId}
      title={t('expiry.title')}
      description={t('expiry.description', { days })}
      onExport={onExport}
      exportDisabled={rows.length === 0}
      stats={
        <>
          <StatCard label={t('expiry.statExpired')} value={fmtNum(expired, 0)} icon={<CalendarX2 />} tone="danger" />
          <StatCard label={t('expiry.statExpiring', { days })} value={fmtNum(expiring, 0)} icon={<Hourglass />} tone="warning" />
          <StatCard label={t('expiry.statSoonest')} value={soonest ? formatDate(soonest) : '-'} icon={<CalendarClock />} tone="brand" />
          <StatCard label={t('rejects.statSuppliers')} value={fmtNum(new Set(rows.map((l) => l.c.supplierId)).size, 0)} icon={<Truck />} tone="info" />
        </>
      }
      filters={
        <FilterBar
          search={{ value: search, onChange: setSearch, placeholder: t('rejects.searchPlaceholder') }}
          resultCount={rows.length}
          onClear={() => { setWindowValue(''); setStatus(''); setSupplier(''); setType(''); setSearch(''); }}
          filters={[
            {
              key: 'window', label: t('expiry.window'), value: windowValue, onChange: setWindowValue,
              allLabel: t('expiry.windowDefault', { days: defaultDays }),
              options: windowOptions(defaultDays).filter((d) => d !== defaultDays).map((d) => ({ value: String(d), label: t('expiry.windowDays', { count: d }) })),
            },
            { key: 'status', label: t('col.status'), value: status, onChange: setStatus, options: [{ value: 'expiring', label: t('expiry.expiring') }, { value: 'expired', label: t('expiry.expired') }] },
            { key: 'supplier', label: t('col.supplier'), value: supplier, onChange: setSupplier, options: supplierOptions },
            { key: 'type', label: t('filter.type'), value: type, onChange: setType, options: ['API', 'EXCIPIENT', 'OTHER'].map((v) => ({ value: v, label: t(`materialType.${v}`) })) },
          ]}
        />
      }
    >
      <DataTable
        caption={t('expiry.title')}
        columns={columns}
        rows={rows}
        rowKey={(l) => l.c.id}
        onRowClick={(l) => nav(`/c/${q.companyId}/consignments/${l.c.id}`)}
        empty={<NoRows />}
        defaultSort={{ key: 'days', dir: 'asc' }}
      />
    </ReportShell>
  );
}
