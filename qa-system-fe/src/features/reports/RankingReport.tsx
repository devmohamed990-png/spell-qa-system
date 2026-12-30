import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Award, Percent, TrendingDown, Truck } from 'lucide-react';
import { BandBadge, DataTable, FilterBar, StatCard, type Column } from '@/components/ui';
import { fmtNum } from '@/domain/dates';
import { useLang, useLocalText } from '@/i18n';
import { lowestBand } from '@/features/suppliers/stats';
import type { QualityData } from '@/features/suppliers/useQualityData';
import { exportXlsx } from '@/lib/exportXlsx';
import { xlsxFileName } from '@/domain/xlsx';
import { rankSuppliers } from './logic';
import { NoRows, ReportShell } from './common';

type Row = ReturnType<typeof rankSuppliers>[number];

export function RankingReport({ q }: { q: QualityData }) {
  const { t } = useTranslation('reports');
  const lt = useLocalText();
  const rtl = useLang() === 'ar';
  const nav = useNavigate();
  const [band, setBand] = useState('');
  const [country, setCountry] = useState('');
  const [search, setSearch] = useState('');

  const ranked = useMemo(() => rankSuppliers(q.stats), [q.stats]);
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return ranked.filter(
      (s) =>
        (!band || s.band?.key === band) &&
        (!country || (s.supplier.country ?? '') === country) &&
        (!needle || [s.supplier.name, s.supplier.erpCode ?? ''].some((v) => v.toLowerCase().includes(needle))),
    );
  }, [ranked, band, country, search]);
  const countries = useMemo(() => [...new Set(ranked.map((s) => s.supplier.country).filter((c): c is string => !!c))].sort(), [ranked]);
  const low = q.template ? lowestBand(q.template) : null;
  const rated = rows.filter((s) => s.average !== null);
  const best = rated[0]?.average ?? null;
  const worst = rated.length ? rated[rated.length - 1]!.average : null;
  const inLow = low ? rows.filter((s) => s.band?.key === low.key).length : 0;

  const columns: Column<Row>[] = [
    { key: 'rank', header: t('ranking.rank'), numeric: true, cell: (s) => <span className="tabular text-fg-subtle">{s.rank}</span>, sortValue: (s) => s.rank, width: '4rem' },
    { key: 'name', header: t('col.supplier'), cell: (s) => <><span className="block font-medium text-fg">{s.supplier.name}</span><span className="tabular text-xs text-fg-subtle">{s.supplier.erpCode ?? ''}</span></>, sortValue: (s) => s.supplier.name },
    { key: 'country', header: t('col.country'), cell: (s) => s.supplier.country ?? '', sortValue: (s) => s.supplier.country, hideBelow: 'md' },
    { key: 'lots', header: t('ranking.batches'), numeric: true, cell: (s) => <span className="tabular">{s.lots}</span>, sortValue: (s) => s.lots },
    { key: 'rejects', header: t('ranking.rejects'), numeric: true, cell: (s) => <span className="tabular">{s.rejects}</span>, sortValue: (s) => s.rejects },
    { key: 'avg', header: t('ranking.average'), numeric: true, cell: (s) => (s.average === null ? '-' : `${fmtNum(s.average, 1)}%`), sortValue: (s) => s.average },
    { key: 'band', header: t('ranking.band'), cell: (s) => <BandBadge band={s.band ?? undefined} size="sm" />, sortValue: (s) => s.average },
  ];

  const onExport = () =>
    exportXlsx({
      fileName: xlsxFileName(q.companyId, 'supplier-ranking', q.today),
      sheetName: t('ranking.title'),
      rtl,
      rows,
      columns: [
        { header: t('ranking.rank'), type: 'number', value: (s) => s.rank },
        { header: t('col.supplier'), value: (s) => s.supplier.name },
        { header: t('col.erpCode'), value: (s) => s.supplier.erpCode ?? null },
        { header: t('col.country'), value: (s) => s.supplier.country ?? null },
        { header: t('ranking.batches'), type: 'number', value: (s) => s.lots },
        { header: t('ranking.rejects'), type: 'number', value: (s) => s.rejects },
        { header: t('ranking.average'), type: 'percent', value: (s) => (s.average === null ? null : s.average / 100) },
        { header: t('ranking.band'), value: (s) => (s.band ? lt(s.band.label) : null) },
      ],
    });

  return (
    <ReportShell
      companyId={q.companyId}
      title={t('ranking.title')}
      description={t('ranking.description')}
      onExport={onExport}
      exportDisabled={rows.length === 0}
      stats={
        <>
          <StatCard label={t('ranking.statRanked')} value={fmtNum(rows.length, 0)} icon={<Truck />} tone="brand" />
          <StatCard label={t('ranking.statBest')} value={best === null ? '-' : `${fmtNum(best, 1)}%`} icon={<Award />} tone="success" />
          <StatCard label={t('ranking.statWorst')} value={worst === null ? '-' : `${fmtNum(worst, 1)}%`} icon={<Percent />} tone="warning" />
          <StatCard label={t('ranking.statLow', { band: low ? lt(low.label) : '' })} value={fmtNum(inLow, 0)} icon={<TrendingDown />} tone="danger" />
        </>
      }
      filters={
        <FilterBar
          search={{ value: search, onChange: setSearch, placeholder: t('ranking.searchPlaceholder') }}
          resultCount={rows.length}
          onClear={() => { setBand(''); setCountry(''); setSearch(''); }}
          filters={[
            { key: 'band', label: t('ranking.band'), value: band, onChange: setBand, options: (q.template?.bands ?? []).map((b) => ({ value: b.key, label: lt(b.label) })) },
            { key: 'country', label: t('col.country'), value: country, onChange: setCountry, options: countries.map((c) => ({ value: c, label: c })) },
          ]}
        />
      }
    >
      <DataTable
        caption={t('ranking.title')}
        columns={columns}
        rows={rows}
        rowKey={(s) => s.supplier.id}
        onRowClick={(s) => nav(`/c/${q.companyId}/suppliers/${s.supplier.id}`)}
        empty={<NoRows />}
        defaultSort={{ key: 'rank', dir: 'asc' }}
      />
    </ReportShell>
  );
}
