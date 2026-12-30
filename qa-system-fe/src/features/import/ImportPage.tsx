import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, CircleCheck, Download } from 'lucide-react';
import { useCompany, useConsignments, useImportRows, useSuppliers } from '@/data/hooks';
import { useAuth, useCan, useCompanyId } from '@/app/auth';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { Badge, Button, ButtonLink, Card, CardHeader, ErrorState, PageHeader, Skeleton, Stepper, useErrorMessage, useToast } from '@/components/ui';
import { activeTemplate } from '@/domain/templateValidation';
import { ColumnMapper, type MapperItem } from './ColumnMapper';
import { CONSIGNMENT_FIELDS, SUPPLIER_FIELDS, autoMap, autoMapCriteria, autoMapDecisions, detectHeaderRow, distinctValues } from './mapping';
import type { SheetData } from './parse';
import { buildConsignmentRows, buildSupplierRows } from './rows';
import { DecisionsStep, PreviewStep, SheetStep, UploadStep, type ImportMode } from './steps';

type StepKey = 'upload' | 'sheet' | 'columns' | 'decisions' | 'preview' | 'summary';
const STEPS: Record<ImportMode, StepKey[]> = {
  consignments: ['upload', 'sheet', 'columns', 'decisions', 'preview', 'summary'],
  suppliers: ['upload', 'sheet', 'columns', 'preview', 'summary'],
};

interface Layout {
  sheetIdx: number;
  headerRow: number;
  fields: Record<string, number | null>;
  criteria: Record<string, number | null>;
}

export function ImportPage() {
  const { t } = useTranslation('import');
  const companyId = useCompanyId();
  const company = useCompany(companyId);
  const consignments = useConsignments(companyId);
  const suppliers = useSuppliers(companyId);
  const importRows = useImportRows(companyId);
  const { user } = useAuth();
  const canC = useCan('consignment.manage');
  const canS = useCan('supplier.manage');
  const toast = useToast();
  const errMsg = useErrorMessage();
  useBreadcrumbs([{ label: t('title') }]);

  const [mode, setMode] = useState<ImportMode>(canC ? 'consignments' : 'suppliers');
  const [fileName, setFileName] = useState('');
  const [sheets, setSheets] = useState<SheetData[]>([]);
  const [layout, setLayout] = useState<Layout>({ sheetIdx: 0, headerRow: 0, fields: {}, criteria: {} });
  const [detected, setDetected] = useState(0);
  const [decisionOverrides, setDecisionOverrides] = useState<Record<string, string>>({});
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<{ created: number; suppliersCreated: number; invalid: number; valid: number } | null>(null);

  const template = company.data ? activeTemplate(company.data) : undefined;
  const fieldDefs = mode === 'consignments' ? CONSIGNMENT_FIELDS : SUPPLIER_FIELDS;
  const keys = STEPS[mode];
  const key = keys[step]!;
  const sheet = sheets[layout.sheetIdx];
  const headers = sheet?.rows[layout.headerRow] ?? [];
  const data = useMemo(() => sheet?.rows.slice(layout.headerRow + 1) ?? [], [sheet, layout.headerRow]);

  const relayout = (sheetIdx: number, headerRow: number, m: ImportMode, all = sheets) => {
    const h = all[sheetIdx]?.rows[headerRow] ?? [];
    const fields = autoMap(h, m === 'consignments' ? CONSIGNMENT_FIELDS : SUPPLIER_FIELDS);
    const taken = new Set(Object.values(fields).filter((v): v is number => v !== null));
    setLayout({ sheetIdx, headerRow, fields, criteria: template && m === 'consignments' ? autoMapCriteria(h, template, taken) : {} });
    setDecisionOverrides({});
  };
  const onLoaded = (name: string, loaded: SheetData[]) => {
    setFileName(name);
    setSheets(loaded);
    const row = detectHeaderRow(loaded[0]!.rows, fieldDefs);
    setDetected(row);
    relayout(0, row, mode, loaded);
    setStep(1);
  };
  const onMode = (m: ImportMode) => {
    setMode(m);
    if (sheets.length) {
      const row = detectHeaderRow(sheets[layout.sheetIdx]!.rows, m === 'consignments' ? CONSIGNMENT_FIELDS : SUPPLIER_FIELDS);
      setDetected(row);
      relayout(layout.sheetIdx, row, m);
    }
  };
  const onSheet = (i: number) => {
    const row = detectHeaderRow(sheets[i]!.rows, fieldDefs);
    setDetected(row);
    relayout(i, row, mode);
  };

  const decisionCol = layout.fields.decision ?? null;
  const decisionValues = useMemo(() => (decisionCol === null ? [] : distinctValues(data, decisionCol)), [data, decisionCol]);
  const decisionMap = useMemo(() => ({ ...(template ? autoMapDecisions(decisionValues.map((v) => v.value), template) : {}), ...decisionOverrides }), [decisionValues, template, decisionOverrides]);

  const lineOffset = layout.headerRow + 2;
  const built = useMemo(() => {
    if (key !== 'preview' || !company.data || !template || !consignments.data || !suppliers.data) return null;
    if (mode === 'suppliers') {
      const r = buildSupplierRows(data, layout.fields, suppliers.data, undefined, lineOffset);
      return { rows: r.rows, consignments: [], suppliers: r.valid };
    }
    const r = buildConsignmentRows(data, { fields: layout.fields, criteria: layout.criteria, decisions: decisionMap }, {
      company: company.data, template, existing: consignments.data, suppliers: suppliers.data, userId: user?.id ?? 'import', lineOffset,
    });
    return { rows: r.rows, consignments: r.valid, suppliers: r.newSuppliers };
  }, [key, mode, data, layout, decisionMap, company.data, template, consignments.data, suppliers.data, user?.id, lineOffset]);

  const requiredMissing = fieldDefs.filter((f) => f.required && layout.fields[f.key] == null).map((f) => f.key);
  const canNext: Record<StepKey, boolean> = {
    upload: sheets.length > 0,
    sheet: headers.some((h) => h !== ''),
    columns: requiredMissing.length === 0,
    decisions: decisionValues.length > 0,
    preview: false,
    summary: false,
  };

  const reset = () => {
    setSheets([]);
    setFileName('');
    setResult(null);
    setStep(0);
    setDecisionOverrides({});
  };

  const run = async () => {
    if (!built) return;
    const invalid = built.rows.filter((r) => r.errors.length > 0).length;
    const valid = mode === 'consignments' ? built.consignments.length : built.suppliers.length;
    try {
      const res = await importRows.mutateAsync({ consignments: built.consignments, suppliers: built.suppliers });
      setResult({ ...res, invalid, valid });
      setStep(keys.indexOf('summary'));
    } catch (e) {
      const stale = (e as { code?: string }).code === 'STALE_REVISION';
      toast.error(stale ? t('staleTitle') : t('importFailed'), errMsg(e));
    }
  };

  const loading = company.isPending || consignments.isPending || suppliers.isPending;
  const failed = company.error ?? consignments.error ?? suppliers.error;
  if (loading)
    return <PageContainer><div role="status" aria-busy className="space-y-4"><Skeleton className="h-8 w-56" /><Skeleton className="h-10 w-full" /><Skeleton className="h-72" /></div></PageContainer>;
  if (failed || !company.data || !template)
    return <PageContainer><ErrorState error={failed} onRetry={() => { void company.refetch(); void consignments.refetch(); void suppliers.refetch(); }} /></PageContainer>;

  const items: MapperItem[] = fieldDefs.map((f) => ({ key: f.key, label: t(`fields.${f.key}`), required: f.required }));
  const criteriaItems: MapperItem[] = template.criteria.map((c) => ({ key: c.key, label: c.label.en || c.key, hint: t('columns.criterionHint') }));
  const sample = data.slice(0, 3);
  const validCount = built ? built.rows.filter((r) => r.errors.length === 0).length : 0;

  return (
    <PageContainer>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <Stepper className="mb-6" current={step} onStepClick={result ? undefined : setStep} steps={keys.map((k) => ({ key: k, label: t(`steps.${k}`) }))} />

      <section aria-label={t(`steps.${key}`)} className="space-y-5">
        {key === 'upload' && <UploadStep mode={mode} onMode={onMode} canConsignments={canC} canSuppliers={canS} fileName={fileName} onLoaded={onLoaded} />}
        {key === 'sheet' && sheet && <SheetStep sheets={sheets} sheetIdx={layout.sheetIdx} headerRow={layout.headerRow} detected={detected} onSheet={onSheet} onHeaderRow={(r) => relayout(layout.sheetIdx, r, mode)} />}
        {key === 'columns' && (
          <>
            <Card>
              <CardHeader title={t('columns.title')} description={t('columns.hint')} />
              <ColumnMapper caption={t('columns.title')} items={items} headers={headers} sample={sample} mapping={layout.fields} onChange={(k, c) => setLayout((l) => ({ ...l, fields: { ...l.fields, [k]: c } }))} />
              {requiredMissing.length > 0 && (
                <p role="alert" data-testid="missing-required" className="mt-3 text-[13px] font-medium text-danger-ink">{t('columns.missing', { fields: requiredMissing.map((k) => t(`fields.${k}`)).join(', ') })}</p>
              )}
            </Card>
            {mode === 'consignments' && (
              <Card>
                <CardHeader title={t('columns.criteriaTitle')} description={t('columns.criteriaHint')} />
                <ColumnMapper caption={t('columns.criteriaTitle')} items={criteriaItems} headers={headers} sample={sample} mapping={layout.criteria} onChange={(k, c) => setLayout((l) => ({ ...l, criteria: { ...l.criteria, [k]: c } }))} />
              </Card>
            )}
          </>
        )}
        {key === 'decisions' && <DecisionsStep values={decisionValues} template={template} map={decisionMap} onChange={(v, k) => setDecisionOverrides((o) => ({ ...o, [v]: k }))} />}
        {key === 'preview' && (built ? <PreviewStep rows={built.rows} mode={mode} /> : <Skeleton className="h-64" />)}
        {key === 'summary' && result && (
          <Card data-testid="import-summary">
            <div className="flex items-start gap-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-success-line bg-success-soft text-success-ink"><CircleCheck className="size-6" aria-hidden /></span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-fg">{t('summary.title')}</h2>
                <dl className="mt-4 grid gap-x-10 gap-y-3 sm:grid-cols-2">
                  <div><dt className="text-xs text-fg-subtle">{t(mode === 'consignments' ? 'summary.created' : 'summary.suppliersOnly')}</dt><dd className="tabular text-2xl font-semibold text-fg" data-testid="summary-created">{mode === 'consignments' ? result.created : result.suppliersCreated}</dd></div>
                  {mode === 'consignments' && <div><dt className="text-xs text-fg-subtle">{t('summary.suppliersCreated')}</dt><dd className="tabular text-2xl font-semibold text-fg">{result.suppliersCreated}</dd></div>}
                  <div><dt className="text-xs text-fg-subtle">{t('summary.rejected')}</dt><dd className="tabular text-2xl font-semibold text-fg">{result.invalid}</dd></div>
                  {result.valid > (mode === 'consignments' ? result.created : result.suppliersCreated) && (
                    <div><dt className="text-xs text-fg-subtle">{t('summary.skipped')}</dt><dd className="tabular text-2xl font-semibold text-fg">{result.valid - (mode === 'consignments' ? result.created : result.suppliersCreated)}</dd></div>
                  )}
                </dl>
                <div className="mt-6 flex flex-wrap gap-2">
                  <ButtonLink to={`/c/${companyId}/${mode === 'consignments' ? 'consignments' : 'suppliers'}`} variant="primary">{t(mode === 'consignments' ? 'summary.goConsignments' : 'summary.goSuppliers')}</ButtonLink>
                  <Button onClick={reset}>{t('summary.another')}</Button>
                </div>
              </div>
            </div>
          </Card>
        )}
      </section>

      {key !== 'summary' && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
          <Button variant="ghost" icon={<ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />} disabled={step === 0} onClick={() => setStep(step - 1)}>{t('back')}</Button>
          {key === 'preview' ? (
            <div className="flex items-center gap-3">
              {built && validCount < built.rows.length && <Badge tone="warning" size="sm">{t('preview.onlyValid', { count: validCount })}</Badge>}
              <Button variant="primary" icon={<Download className="size-4" aria-hidden />} loading={importRows.isPending} disabled={!built || validCount === 0} onClick={() => void run()}>{t('import', { count: validCount })}</Button>
            </div>
          ) : (
            <Button variant="primary" iconEnd={<ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />} disabled={!canNext[key]} onClick={() => setStep(step + 1)}>{t('next')}</Button>
          )}
        </div>
      )}
    </PageContainer>
  );
}
