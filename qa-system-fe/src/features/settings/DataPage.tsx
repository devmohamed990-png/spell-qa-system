import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Download, FolderOpen, RotateCcw, Upload } from 'lucide-react';
import { useConsignments, useEvaluations, useExportCompany, useImportCompany, usePlatform, useRepeatGroups, useResetCompany, useSuppliers } from '@/data/hooks';
import { qk } from '@/data/keys';
import type { CollectionName, CompanyBundle } from '@/domain/schemas';
import { Button, Card, CardHeader, ConfirmDialog, useErrorMessage, useToast } from '@/components/ui';
import { formatDateTime } from '@/domain/dates';
import { downloadJson, exportFileName, parseBundle, type BundleResult } from './lib';
import { useSettings } from './context';

const FILES: { name: CollectionName; file: string }[] = [
  { name: 'company', file: 'company.json' },
  { name: 'consignments', file: 'consignments.json' },
  { name: 'suppliers', file: 'suppliers.json' },
  { name: 'evaluations', file: 'evaluations.json' },
  { name: 'repeat-groups', file: 'repeat-groups.json' },
];

export function DataPage() {
  const { t } = useTranslation('settings');
  const { company, companyId, canManage } = useSettings();
  const qc = useQueryClient();
  const toast = useToast();
  const errMsg = useErrorMessage();
  const platform = usePlatform();
  const exportM = useExportCompany(companyId);
  const importM = useImportCompany(companyId);
  const resetM = useResetCompany(companyId);
  // these also warm the cache so file revisions can be shown
  const consignments = useConsignments(companyId);
  const suppliers = useSuppliers(companyId);
  const evaluations = useEvaluations(companyId);
  const groups = useRepeatGroups(companyId);

  const fileRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<BundleResult | null>(null);
  const [fileName, setFileName] = useState('');
  const [confirmImport, setConfirmImport] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const hasSeed = platform.data?.companies.find((c) => c.id === companyId)?.hasSeed === true;
  const counts: Record<CollectionName, number | null> = {
    company: 1,
    consignments: consignments.data?.length ?? null,
    suppliers: suppliers.data?.length ?? null,
    evaluations: evaluations.data?.length ?? null,
    'repeat-groups': groups.data?.length ?? null,
  };
  const revisionOf = (name: CollectionName) => qc.getQueryData<{ revision: number }>(qk.collection(companyId, name))?.revision;

  const doExport = async () => {
    try {
      const bundle = await exportM.mutateAsync();
      downloadJson(exportFileName(companyId), bundle);
      toast.success(t('data.exported'));
    } catch (e) {
      toast.error(t('data.exportFailed'), errMsg(e));
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setParsed(parseBundle(await file.text(), companyId));
  };

  const doImport = async (bundle: CompanyBundle) => {
    try {
      await importM.mutateAsync(bundle);
      toast.success(t('data.imported'));
      setParsed(null);
      setConfirmImport(false);
    } catch (e) {
      setConfirmImport(false);
      toast.error((e as { code?: string }).code === 'STALE_REVISION' ? t('staleTitle') : t('data.importFailed'), errMsg(e));
    }
  };
  const doReset = async () => {
    try {
      await resetM.mutateAsync();
      toast.success(t('data.resetDone'));
    } catch (e) {
      toast.error(t('data.resetFailed'), errMsg(e));
    } finally {
      setConfirmReset(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title={t('data.storage')} description={t('data.storageHint')} />
        <p className="flex items-center gap-2 text-sm text-fg"><FolderOpen className="size-4 text-fg-subtle" aria-hidden /><code dir="ltr" className="rounded bg-sunken px-1.5 py-0.5 text-[13px]" data-testid="data-folder">{`data/companies/${companyId}/`}</code></p>
        <table className="mt-4 w-full text-sm">
          <caption className="sr-only">{t('data.files')}</caption>
          <thead>
            <tr className="border-b border-line text-xs text-fg-subtle">
              <th scope="col" className="py-2 text-start font-medium">{t('data.file')}</th>
              <th scope="col" className="py-2 text-end font-medium">{t('data.records')}</th>
              <th scope="col" className="py-2 text-end font-medium">{t('data.revision')}</th>
            </tr>
          </thead>
          <tbody>
            {FILES.map((f) => (
              <tr key={f.name} className="border-b border-line last:border-0">
                <td className="py-2"><code dir="ltr" className="text-[13px]">{f.file}</code></td>
                <td className="tabular py-2 text-end text-fg-muted">{counts[f.name] ?? '-'}</td>
                <td className="tabular py-2 text-end text-fg-muted">{revisionOf(f.name) ?? '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card>
        <CardHeader title={t('data.exportTitle')} description={t('data.exportHint')} actions={<Button variant="primary" icon={<Download className="size-4" aria-hidden />} loading={exportM.isPending} onClick={() => void doExport()}>{t('data.export')}</Button>} />
        <p className="text-xs text-fg-subtle">{t('data.exportName')}: <code dir="ltr">{exportFileName(companyId)}</code></p>
      </Card>

      {canManage && (
        <Card>
          <CardHeader title={t('data.importTitle')} description={t('data.importHint')} actions={<Button icon={<Upload className="size-4" aria-hidden />} onClick={() => fileRef.current?.click()}>{t('data.chooseBundle')}</Button>} />
          <input ref={fileRef} type="file" accept="application/json,.json" data-testid="bundle-input" aria-label={t('data.chooseBundle')} className="sr-only" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
          {parsed && !parsed.ok && (
            <div role="alert" data-testid="bundle-rejected" className="rounded-lg border border-danger-line bg-danger-soft px-4 py-3 text-[13px] text-danger-ink">
              <p className="font-semibold">{t('data.rejectedTitle', { file: fileName })}</p>
              <p className="mt-0.5">{t(`data.rejected.${parsed.reason}`, { id: parsed.issues[0] ?? '', company: companyId })}</p>
              {parsed.reason === 'SCHEMA' && <ul className="mt-2 list-disc space-y-0.5 ps-5 font-mono text-xs" dir="ltr">{parsed.issues.map((i) => <li key={i}>{i}</li>)}</ul>}
              <p className="mt-2 font-medium">{t('data.nothingChanged')}</p>
            </div>
          )}
          {parsed?.ok && (
            <div data-testid="bundle-preview" className="rounded-lg border border-line bg-surface-2 p-4">
              <p className="text-sm font-semibold text-fg">{t('data.previewTitle', { file: fileName })}</p>
              <p className="text-xs text-fg-subtle">{t('data.exportedAt', { date: formatDateTime(parsed.bundle.exportedAt) })}</p>
              <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {([
                  ['consignments', parsed.bundle.consignments.items.length],
                  ['suppliers', parsed.bundle.suppliers.items.length],
                  ['evaluations', parsed.bundle.evaluations.items.length],
                  ['templates', parsed.bundle.company.company.templates.length],
                ] as const).map(([k, n]) => (
                  <div key={k}>
                    <dt className="text-xs text-fg-subtle">{t(`data.counts.${k}`)}</dt>
                    <dd className="tabular text-lg font-semibold text-fg" data-testid={`count-${k}`}>{n}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 flex gap-2">
                <Button variant="danger" onClick={() => setConfirmImport(true)}>{t('data.replace')}</Button>
                <Button variant="ghost" onClick={() => setParsed(null)}>{t('data.cancel')}</Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {canManage && hasSeed && (
        <Card>
          <CardHeader title={t('data.resetTitle')} description={t('data.resetHint')} actions={<Button variant="danger" icon={<RotateCcw className="size-4" aria-hidden />} onClick={() => setConfirmReset(true)}>{t('data.reset')}</Button>} />
        </Card>
      )}

      <ConfirmDialog
        open={confirmImport}
        onClose={() => setConfirmImport(false)}
        destructive
        loading={importM.isPending}
        title={t('data.confirmImportTitle')}
        description={t('data.confirmImportBody', { name: company.shortName })}
        confirmLabel={t('data.replace')}
        onConfirm={() => parsed?.ok && void doImport(parsed.bundle)}
      />
      <ConfirmDialog open={confirmReset} onClose={() => setConfirmReset(false)} destructive loading={resetM.isPending} title={t('data.confirmResetTitle')} description={t('data.confirmResetBody', { name: company.shortName })} confirmLabel={t('data.reset')} onConfirm={() => void doReset()} />
    </div>
  );
}
