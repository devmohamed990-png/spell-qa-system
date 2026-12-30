import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CircleAlert, ListX, Percent, Truck } from 'lucide-react';
import { Badge, CompletenessMeter, DataTable, DecisionBadge, FilterBar, StatCard, type Column } from '@/components/ui';
import { fmtNum } from '@/domain/dates';
import { useLang, useLocalText } from '@/i18n';
import type { LotInfo } from '@/features/suppliers/stats';
import type { QualityData } from '@/features/suppliers/useQualityData';
import { exportXlsx } from '@/lib/exportXlsx';
import { xlsxFileName } from '@/domain/xlsx';
import { incompleteLots, mostMissing } from './logic';
import { NoRows, ReportShell } from './common';

export function IncompleteReport({ q }: { q: QualityData }) {
  const { t } = useTranslation('reports');
  const lt = useLocalText();
  const rtl = useLang() === 'ar';
  const nav = useNavigate();
  const [supplier, setSupplier] = useState('');
  const [criterion, setCriterion] = useState('');
  const [decision, setDecision] = useState('');
  const [search, setSearch] = useState('');

  const nameOf = useMemo(() => new Map((q.suppliers ?? []).map((s) => [s.id, s.name])), [q.suppliers]);
  const criteria = q.template?.criteria ?? [];
  const labelOf = (key: string) => {
    const c = criteria.find((x) => x.key === key);
    return c ? lt(c.label) : key;
  };
  const all = useMemo(() => incompleteLots(q.lots), [q.lots]);
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return all.filter(
      (l) =>
        (!supplier || l.c.supplierId === supplier) &&
        (!criterion || l.missing.includes(criterion)) &&
        (!decision || l.c.decision === decision) &&
        (!needle || [l.c.qcNo, l.c.rmName, l.c.rmCode, nameOf.get(l.c.supplierId) ?? ''].some((v) => v.toLowerCase().includes(needle))),
    );
  }, [all, supplier, criterion, decision, search, nameOf]);
  const supplierOptions = useMemo(
    () => [...new Set(all.map((l) => l.c.supplierId))].map((id) => ({ value: id, label: nameOf.get(id) ?? id })).sort((a, b) => a.label.localeCompare(b.label)),
    [all, nameOf],
  );
  const top = mostMissing(rows);
  const share = q.lots.length ? (rows.length / q.lots.length) * 100 : 0;
  const totalCriteria = criteria.length;

  const columns: Column<LotInfo>[] = [
    { key: 'qc', header: t('col.qcNo'), cell: (l) => <span className="tabular font-medium text-fg">{l.c.qcNo}</span>, sortValue: (l) => l.c.serial },
    { key: 'rm', header: t('col.material'), cell: (l) => <><span className="block font-medium text-fg">{l.c.rmName}</span><span className="tabular text-xs text-fg-subtle">{l.c.rmCode}</span></>, sortValue: (l) => l.c.rmName },
    { key: 'supplier', header: t('col.supplier'), cell: (l) => nameOf.get(l.c.supplierId) ?? l.c.supplierId, sortValue: (l) => nameOf.get(l.c.supplierId), hideBelow: 'md' },
    { key: 'decision', header: t('col.decision'), cell: (l) => <DecisionBadge decision={l.decision} size="sm" />, sortValue: (l) => l.c.decision },
    { key: 'done', header: t('incomplete.scored'), cell: (l) => <CompletenessMeter done={Math.max(0, totalCriteria - l.missing.length)} total={totalCriteria} label={t('incomplete.scored')} />, sortValue: (l) => l.missing.length, hideBelow: 'sm' },
    {
      key: 'missing', header: t('incomplete.missing'),
      cell: (l) => (
        <span className="flex flex-wrap gap-1">
          {l.missing.map((k) => <Badge key={k} tone="warning" size="sm" dot={false}>{labelOf(k)}</Badge>)}
        </span>
      ),
    },
  ];

  const onExport = () =>
    exportXlsx({
      fileName: xlsxFileName(q.companyId, 'incomplete', q.today),
      sheetName: t('incomplete.title'),
      rtl,
      rows,
      columns: [
        { header: t('col.qcNo'), value: (l) => l.c.qcNo },
        { header: t('col.rmCode'), value: (l) => l.c.rmCode },
        { header: t('col.material'), value: (l) => l.c.rmName },
        { header: t('col.supplier'), value: (l) => nameOf.get(l.c.supplierId) ?? '' },
        { header: t('col.decision'), value: (l) => (l.decision ? lt(l.decision.label) : l.c.decision) },
        { header: t('incomplete.missingCount'), type: 'number', value: (l) => l.missing.length },
        { header: t('incomplete.missing'), width: 50, value: (l) => l.missing.map(labelOf).join('; ') },
      ],
    });

  return (
    <ReportShell
      companyId={q.companyId}
      title={t('incomplete.title')}
      description={t('incomplete.description')}
      onExport={onExport}
      exportDisabled={rows.length === 0}
      stats={
        <>
          <StatCard label={t('incomplete.statLots')} value={fmtNum(rows.length, 0)} icon={<CircleAlert />} tone="warning" />
          <StatCard label={t('incomplete.statShare')} value={`${fmtNum(share, 1)}%`} icon={<Percent />} tone="brand" />
          <StatCard label={t('incomplete.statTop')} value={top ? labelOf(top.key) : '-'} hint={top ? t('incomplete.topHint', { count: top.count }) : undefined} icon={<ListX />} tone="danger" />
          <StatCard label={t('rejects.statSuppliers')} value={fmtNum(new Set(rows.map((l) => l.c.supplierId)).size, 0)} icon={<Truck />} tone="info" />
        </>
      }
      filters={
        <FilterBar
          search={{ value: search, onChange: setSearch, placeholder: t('rejects.searchPlaceholder') }}
          resultCount={rows.length}
          onClear={() => { setSupplier(''); setCriterion(''); setDecision(''); setSearch(''); }}
          filters={[
            { key: 'criterion', label: t('incomplete.missing'), value: criterion, onChange: setCriterion, options: criteria.map((c) => ({ value: c.key, label: lt(c.label) })) },
            { key: 'decision', label: t('col.decision'), value: decision, onChange: setDecision, options: (q.template?.decisions ?? []).map((d) => ({ value: d.key, label: lt(d.label) })) },
            { key: 'supplier', label: t('col.supplier'), value: supplier, onChange: setSupplier, options: supplierOptions },
          ]}
        />
      }
    >
      <DataTable
        caption={t('incomplete.title')}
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
