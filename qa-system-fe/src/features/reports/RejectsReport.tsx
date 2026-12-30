import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Hourglass, PackageX, ShieldAlert, Truck } from 'lucide-react';
import { DataTable, DecisionBadge, FilterBar, StatCard, type Column } from '@/components/ui';
import { fmtNum } from '@/domain/dates';
import { formatDate, useLang, useLocalText } from '@/i18n';
import type { LotInfo } from '@/features/suppliers/stats';
import type { QualityData } from '@/features/suppliers/useQualityData';
import { exportXlsx } from '@/lib/exportXlsx';
import { xlsxFileName } from '@/domain/xlsx';
import { flaggedLots, type FlagKind } from './logic';
import { NoRows, ReportShell } from './common';

export function RejectsReport({ q }: { q: QualityData }) {
  const { t } = useTranslation('reports');
  const lt = useLocalText();
  const rtl = useLang() === 'ar';
  const nav = useNavigate();
  const [kind, setKind] = useState<FlagKind>('');
  const [supplier, setSupplier] = useState('');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');

  const nameOf = useMemo(() => new Map((q.suppliers ?? []).map((s) => [s.id, s.name])), [q.suppliers]);
  const all = useMemo(() => flaggedLots(q.lots, ''), [q.lots]);
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return flaggedLots(q.lots, kind).filter(
      (l) =>
        (!supplier || l.c.supplierId === supplier) &&
        (!type || l.materialType === type) &&
        (!needle || [l.c.qcNo, l.c.rmName, l.c.rmCode, l.c.supplierBatchNo, nameOf.get(l.c.supplierId) ?? ''].some((v) => v.toLowerCase().includes(needle))),
    );
  }, [q.lots, kind, supplier, type, search, nameOf]);

  const supplierOptions = useMemo(
    () => [...new Set(all.map((l) => l.c.supplierId))].map((id) => ({ value: id, label: nameOf.get(id) ?? id })).sort((a, b) => a.label.localeCompare(b.label)),
    [all, nameOf],
  );
  const rejects = rows.filter((l) => l.reject).length;
  const holds = rows.filter((l) => l.unscored).length;
  const suppliers = new Set(rows.map((l) => l.c.supplierId)).size;

  const columns: Column<LotInfo>[] = [
    { key: 'qc', header: t('col.qcNo'), cell: (l) => <span className="tabular font-medium text-fg">{l.c.qcNo}</span>, sortValue: (l) => l.c.serial },
    { key: 'rm', header: t('col.material'), cell: (l) => <><span className="block font-medium text-fg">{l.c.rmName}</span><span className="tabular text-xs text-fg-subtle">{l.c.rmCode}</span></>, sortValue: (l) => l.c.rmName },
    { key: 'supplier', header: t('col.supplier'), cell: (l) => nameOf.get(l.c.supplierId) ?? l.c.supplierId, sortValue: (l) => nameOf.get(l.c.supplierId), hideBelow: 'md' },
    { key: 'batch', header: t('col.batch'), cell: (l) => <span className="tabular">{l.c.supplierBatchNo}</span>, hideBelow: 'lg' },
    { key: 'mfg', header: t('col.mfgDate'), cell: (l) => <span className="tabular">{formatDate(l.c.mfgDate)}</span>, sortValue: (l) => l.c.mfgDate, hideBelow: 'lg' },
    { key: 'decision', header: t('col.decision'), cell: (l) => <DecisionBadge decision={l.decision} size="sm" />, sortValue: (l) => l.c.decision },
    { key: 'score', header: t('col.score'), numeric: true, cell: (l) => `${fmtNum(l.percent, 1)}%`, sortValue: (l) => l.percent },
    { key: 'remarks', header: t('col.remarks'), cell: (l) => <span className="line-clamp-2 max-w-64 text-fg-muted">{l.c.remarks ?? ''}</span>, hideBelow: 'lg' },
  ];

  const onExport = () =>
    exportXlsx({
      fileName: xlsxFileName(q.companyId, 'rejects-holds', q.today),
      sheetName: t('rejects.title'),
      rtl,
      rows,
      columns: [
        { header: t('col.qcNo'), value: (l) => l.c.qcNo },
        { header: t('col.rmCode'), value: (l) => l.c.rmCode },
        { header: t('col.material'), value: (l) => l.c.rmName },
        { header: t('col.supplier'), value: (l) => nameOf.get(l.c.supplierId) ?? '' },
        { header: t('col.batch'), value: (l) => l.c.supplierBatchNo },
        { header: t('col.mfgDate'), type: 'date', value: (l) => l.c.mfgDate ?? null },
        { header: t('col.expDate'), type: 'date', value: (l) => l.c.expDate ?? null },
        { header: t('col.decision'), value: (l) => (l.decision ? lt(l.decision.label) : l.c.decision) },
        { header: t('col.score'), type: 'percent', value: (l) => l.percent / 100 },
        { header: t('col.remarks'), width: 40, value: (l) => l.c.remarks ?? null },
      ],
    });

  return (
    <ReportShell
      companyId={q.companyId}
      title={t('rejects.title')}
      description={t('rejects.description')}
      onExport={onExport}
      exportDisabled={rows.length === 0}
      stats={
        <>
          <StatCard label={t('rejects.statTotal')} value={fmtNum(rows.length, 0)} icon={<PackageX />} tone="brand" />
          <StatCard label={t('rejects.statRejects')} value={fmtNum(rejects, 0)} icon={<ShieldAlert />} tone="danger" />
          <StatCard label={t('rejects.statHolds')} value={fmtNum(holds, 0)} icon={<Hourglass />} tone="warning" />
          <StatCard label={t('rejects.statSuppliers')} value={fmtNum(suppliers, 0)} icon={<Truck />} tone="info" />
        </>
      }
      filters={
        <FilterBar
          search={{ value: search, onChange: setSearch, placeholder: t('rejects.searchPlaceholder') }}
          resultCount={rows.length}
          onClear={() => { setKind(''); setSupplier(''); setType(''); setSearch(''); }}
          filters={[
            { key: 'kind', label: t('filter.kind'), value: kind, onChange: (v) => setKind(v as FlagKind), options: [{ value: 'reject', label: t('filter.rejects') }, { value: 'hold', label: t('filter.holds') }] },
            { key: 'supplier', label: t('col.supplier'), value: supplier, onChange: setSupplier, options: supplierOptions },
            { key: 'type', label: t('filter.type'), value: type, onChange: setType, options: ['API', 'EXCIPIENT', 'OTHER'].map((v) => ({ value: v, label: t(`materialType.${v}`) })) },
          ]}
        />
      }
    >
      <DataTable
        caption={t('rejects.title')}
        columns={columns}
        rows={rows}
        rowKey={(l) => l.c.id}
        onRowClick={(l) => nav(`/c/${q.companyId}/consignments/${l.c.id}`)}
        empty={<NoRows />}
        defaultSort={{ key: 'qc', dir: 'desc' }}
      />
    </ReportShell>
  );
}
