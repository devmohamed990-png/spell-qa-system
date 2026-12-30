import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleCheck, FileSpreadsheet, TriangleAlert, Upload } from 'lucide-react';
import type { EvaluationTemplate } from '@/domain/schemas';
import { Badge, Button, Card, CardHeader, DataTable, Field, Input, RadioCards, Select, cn, type Column } from '@/components/ui';
import { useLocalText } from '@/i18n';
import type { PreviewRow } from './rows';
import { ReadFileError, readTable, type SheetData } from './parse';

export type ImportMode = 'consignments' | 'suppliers';

export function UploadStep({ mode, onMode, canConsignments, canSuppliers, fileName, onLoaded }: { mode: ImportMode; onMode: (m: ImportMode) => void; canConsignments: boolean; canSuppliers: boolean; fileName: string; onLoaded: (name: string, sheets: SheetData[]) => void }) {
  const { t } = useTranslation('import');
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const load = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onLoaded(file.name, await readTable(file));
    } catch (e) {
      setError(t(`upload.errors.${e instanceof ReadFileError ? e.code : 'UNREADABLE'}`));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      <RadioCards<ImportMode>
        name="import-mode"
        legend={t('upload.mode')}
        value={mode}
        onChange={onMode}
        options={[
          { value: 'consignments', label: t('upload.modeConsignments'), description: t('upload.modeConsignmentsHint'), disabled: !canConsignments },
          { value: 'suppliers', label: t('upload.modeSuppliers'), description: t('upload.modeSuppliersHint'), disabled: !canSuppliers },
        ]}
      />
      <Card>
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); void load(e.dataTransfer.files[0]); }}
          className={cn('flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors', drag ? 'border-brand bg-brand-soft' : 'border-line-strong')}
        >
          <span className="flex size-12 items-center justify-center rounded-2xl border border-brand-soft-line bg-brand-soft text-brand-ink"><FileSpreadsheet className="size-6" aria-hidden /></span>
          <p className="text-sm font-medium text-fg">{t('upload.drop')}</p>
          <p className="text-xs text-fg-subtle">{t('upload.formats')}</p>
          <Button variant="primary" icon={<Upload className="size-4" aria-hidden />} loading={busy} onClick={() => ref.current?.click()}>{t('upload.choose')}</Button>
          <input ref={ref} type="file" data-testid="import-file" aria-label={t('upload.choose')} accept=".xlsx,.xlsm,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ''; }} />
          {fileName && !error && <p className="text-xs font-medium text-success-ink" role="status">{t('upload.loaded', { name: fileName })}</p>}
          {error && <p role="alert" className="text-sm font-medium text-danger-ink">{error}</p>}
        </div>
      </Card>
    </div>
  );
}

export function SheetStep({ sheets, sheetIdx, headerRow, detected, onSheet, onHeaderRow }: { sheets: SheetData[]; sheetIdx: number; headerRow: number; detected: number; onSheet: (i: number) => void; onHeaderRow: (i: number) => void }) {
  const { t } = useTranslation('import');
  const sheet = sheets[sheetIdx]!;
  const shown = sheet.rows.slice(0, 12);
  const cols = Math.min(10, Math.max(...shown.map((r) => r.length), 1));
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title={t('sheet.title')} description={t('sheet.hint')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('sheet.sheet')}>
            <Select value={sheetIdx} onChange={(e) => onSheet(Number(e.target.value))}>
              {sheets.map((s, i) => <option key={i} value={i}>{s.name} ({t('sheet.rows', { count: s.rows.length })})</option>)}
            </Select>
          </Field>
          <Field label={t('sheet.headerRow')} hint={t('sheet.detected', { row: detected + 1 })}>
            <Input type="number" min={1} max={Math.max(1, sheet.rows.length)} className="tabular max-w-32" data-testid="header-row" value={headerRow + 1} onChange={(e) => onHeaderRow(Math.min(Math.max(0, (Number(e.target.value) || 1) - 1), Math.max(0, sheet.rows.length - 1)))} />
          </Field>
        </div>
      </Card>
      <Card padded={false}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <caption className="sr-only">{t('sheet.previewCaption')}</caption>
            <tbody>
              {shown.map((r, i) => (
                <tr key={i} className={cn('border-b border-line last:border-0', i === headerRow && 'bg-brand-soft font-semibold text-brand-ink', i < headerRow && 'text-fg-subtle')}>
                  <th scope="row" className="tabular w-10 bg-surface-2 px-2 py-1.5 text-center font-normal text-fg-subtle">{i + 1}</th>
                  {Array.from({ length: cols }, (_, c) => <td key={c} className="max-w-48 truncate px-3 py-1.5" dir="auto">{r[c] ?? ''}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function DecisionsStep({ values, template, map, onChange }: { values: { value: string; count: number }[]; template: EvaluationTemplate; map: Record<string, string>; onChange: (value: string, key: string) => void }) {
  const { t } = useTranslation('import');
  const lt = useLocalText();
  return (
    <Card>
      <CardHeader title={t('decisions.title')} description={t('decisions.hint')} />
      {values.length === 0 ? (
        <p className="text-sm text-fg-subtle">{t('decisions.none')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">{t('decisions.title')}</caption>
            <thead>
              <tr className="border-b border-line text-xs text-fg-subtle">
                <th scope="col" className="py-2 text-start font-medium">{t('decisions.source')}</th>
                <th scope="col" className="py-2 text-end font-medium">{t('decisions.rows')}</th>
                <th scope="col" className="ps-6 py-2 text-start font-medium">{t('decisions.target')}</th>
              </tr>
            </thead>
            <tbody>
              {values.map((v) => (
                <tr key={v.value} className="border-b border-line last:border-0" data-testid={`decision-${v.value}`}>
                  <td className="py-2.5 font-medium text-fg" dir="auto">{v.value}</td>
                  <td className="tabular py-2.5 text-end text-fg-muted">{v.count}</td>
                  <td className="ps-6 py-2.5">
                    <Select aria-label={`${t('decisions.target')}: ${v.value}`} className="min-w-52" value={map[v.value] ?? ''} aria-invalid={!map[v.value] || undefined} onChange={(e) => onChange(v.value, e.target.value)}>
                      <option value="">{t('decisions.unmapped')}</option>
                      {template.decisions.map((d) => <option key={d.key} value={d.key}>{lt(d.label)}</option>)}
                    </Select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function PreviewStep({ rows, mode, extra }: { rows: PreviewRow[]; mode: ImportMode; extra?: ReactNode }) {
  const { t } = useTranslation('import');
  const [filter, setFilter] = useState<'all' | 'valid' | 'errors'>('all');
  const valid = rows.filter((r) => r.errors.length === 0).length;
  const bad = rows.length - valid;
  const shown = rows.filter((r) => (filter === 'all' ? true : filter === 'valid' ? r.errors.length === 0 : r.errors.length > 0));
  const msg = (r: PreviewRow) => r.errors.map((e) => `${t(`fields.${e.field.split(':')[0]}`, { defaultValue: e.field })}: ${t(`errors.${e.code}`, { detail: e.detail ?? '' })}`);
  const columns: Column<PreviewRow>[] = [
    { key: 'line', header: t('preview.line'), numeric: true, sortValue: (r) => r.line, cell: (r) => <span className="tabular">{r.line}</span>, width: '4rem' },
    { key: 'label', header: mode === 'consignments' ? t('fields.qcNo') : t('fields.name'), sortValue: (r) => r.label, cell: (r) => <span className="font-medium text-fg" dir="auto">{r.label || '-'}</span> },
    { key: 'sub', header: mode === 'consignments' ? t('preview.material') : t('fields.code'), hideBelow: 'md', cell: (r) => <span dir="auto">{r.sub || '-'}</span> },
    { key: 'extra', header: mode === 'consignments' ? t('fields.supplier') : t('preview.location'), hideBelow: 'sm', cell: (r) => (
      <span className="flex items-center gap-1.5" dir="auto">{r.extra || '-'}{r.newSupplier && <Badge tone="info" size="sm" dot={false}>{t('preview.newSupplier')}</Badge>}</span>
    ) },
    { key: 'status', header: t('preview.status'), sortValue: (r) => r.errors.length, cell: (r) =>
      r.errors.length === 0 ? (
        <Badge tone="success" size="sm">{t('preview.valid')}</Badge>
      ) : (
        <ul className="space-y-0.5" data-testid={`row-errors-${r.line}`}>{msg(r).map((m, i) => <li key={i} className="flex items-start gap-1.5 text-xs text-danger-ink"><TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />{m}</li>)}</ul>
      ) },
  ];
  const chip = (k: typeof filter, label: string, n: number) => (
    <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={cn('rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors', filter === k ? 'border-brand bg-brand-soft text-brand-ink' : 'border-line bg-surface text-fg-muted hover:bg-sunken')}>
      {label} <span className="tabular ms-1">{n}</span>
    </button>
  );
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3" data-testid="preview-counts">
        <Card className="!p-4"><p className="text-xs text-fg-subtle">{t('preview.total')}</p><p className="tabular text-2xl font-semibold text-fg">{rows.length}</p></Card>
        <Card className="!p-4"><p className="flex items-center gap-1.5 text-xs text-success-ink"><CircleCheck className="size-3.5" aria-hidden />{t('preview.valid')}</p><p className="tabular text-2xl font-semibold text-fg" data-testid="valid-count">{valid}</p></Card>
        <Card className="!p-4"><p className="flex items-center gap-1.5 text-xs text-danger-ink"><TriangleAlert className="size-3.5" aria-hidden />{t('preview.errors')}</p><p className="tabular text-2xl font-semibold text-fg" data-testid="error-count">{bad}</p></Card>
      </div>
      {extra}
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('preview.filter')}>
        {chip('all', t('preview.all'), rows.length)}
        {chip('valid', t('preview.valid'), valid)}
        {chip('errors', t('preview.errors'), bad)}
      </div>
      <DataTable caption={t('preview.caption')} rows={shown} rowKey={(r) => String(r.line)} columns={columns} pageSize={25} density="compact" />
    </div>
  );
}
