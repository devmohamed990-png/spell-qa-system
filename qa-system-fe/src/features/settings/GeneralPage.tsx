import { useTranslation } from 'react-i18next';
import { Info, Plus, Trash2 } from 'lucide-react';
import { useConsignments } from '@/data/hooks';
import { matchesPattern, nextQcNo } from '@/domain/qcNumber';
import type { MaterialType } from '@/domain/schemas';
import { Button, Card, CardHeader, Field, IconButton, Input, Select } from '@/components/ui';
import { SaveBar } from './SaveBar';
import { useDraft, useSettings } from './context';

const TYPES: MaterialType[] = ['API', 'EXCIPIENT', 'OTHER'];

export function GeneralPage() {
  const { t } = useTranslation('settings');
  const { company, companyId, canManage, saving, save } = useSettings();
  const consignments = useConsignments(companyId);
  const initial = {
    name: company.name, shortName: company.shortName, department: company.department, qcNoPattern: company.qcNoPattern,
    expiryWarningDays: company.expiryWarningDays, materialTypes: company.materialTypes,
  };
  const [d, setD, dirty] = useDraft(initial);
  const set = (p: Partial<typeof d>) => setD((x) => ({ ...x, ...p }));

  const patternOk = d.qcNoPattern.includes('{n}');
  const prefixes = d.materialTypes.map((m) => m.prefix.trim());
  const errors = {
    name: d.name.trim() ? undefined : t('general.required'),
    shortName: d.shortName.trim() ? undefined : t('general.required'),
    qcNoPattern: patternOk ? undefined : t('general.patternNeedsN'),
    expiryWarningDays: Number.isInteger(d.expiryWarningDays) && d.expiryWarningDays >= 0 ? undefined : t('general.expiryInvalid'),
    materialTypes: prefixes.some((p) => !p) ? t('general.prefixEmpty') : new Set(prefixes).size !== prefixes.length ? t('general.prefixDuplicate') : undefined,
  };
  const valid = Object.values(errors).every((e) => !e);
  const existing = consignments.data?.map((c) => c.qcNo) ?? [];
  const preview = patternOk ? nextQcNo(d.qcNoPattern, existing, new Date().getFullYear()) : '';
  const patternMismatch = patternOk && existing.some((q) => !matchesPattern(d.qcNoPattern, q));

  return (
    <div className="space-y-5">
      <p className="flex items-start gap-2.5 rounded-xl border border-warning-line bg-warning-soft px-4 py-3 text-[13px] text-warning-ink" data-testid="gxp-notice">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span><strong>{t('general.gxpTitle')}</strong> {t('general.gxpBody')}</span>
      </p>
      <Card>
        <CardHeader title={t('general.company')} description={t('general.companyHint')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('general.name')} required error={errors.name}><Input value={d.name} disabled={!canManage} onChange={(e) => set({ name: e.target.value })} /></Field>
          <Field label={t('general.shortName')} required error={errors.shortName}><Input value={d.shortName} disabled={!canManage} onChange={(e) => set({ shortName: e.target.value })} /></Field>
          <Field label={t('general.department')}><Input value={d.department} disabled={!canManage} onChange={(e) => set({ department: e.target.value })} /></Field>
          <Field label={t('general.companyId')} hint={t('general.companyIdHint')}><Input dir="ltr" value={company.id} disabled readOnly /></Field>
        </div>
      </Card>
      <Card>
        <CardHeader title={t('general.numbering')} description={t('general.numberingHint')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('general.qcPattern')} required error={errors.qcNoPattern} hint={t('general.qcPatternHint')}>
            <Input data-testid="qc-pattern" value={d.qcNoPattern} disabled={!canManage} onChange={(e) => set({ qcNoPattern: e.target.value })} />
          </Field>
          <div className="rounded-lg border border-line bg-surface-2 px-4 py-3">
            <p className="text-xs text-fg-subtle">{t('general.nextPreview')}</p>
            <p className="tabular mt-1 text-lg font-semibold text-fg" dir="ltr" data-testid="qc-preview">{preview || '-'}</p>
            {patternMismatch && <p className="mt-1 text-xs text-warning-ink">{t('general.patternMismatch')}</p>}
          </div>
          <Field label={t('general.expiryDays')} required error={errors.expiryWarningDays} hint={t('general.expiryHint')}>
            <Input type="number" min={0} className="tabular max-w-40" value={Number.isFinite(d.expiryWarningDays) ? d.expiryWarningDays : ''} disabled={!canManage} onChange={(e) => set({ expiryWarningDays: e.target.value === '' ? NaN : Number(e.target.value) })} />
          </Field>
        </div>
      </Card>
      <Card>
        <CardHeader
          title={t('general.materialTypes')}
          description={t('general.materialTypesHint')}
          actions={canManage && <Button size="sm" icon={<Plus className="size-4" aria-hidden />} onClick={() => set({ materialTypes: [...d.materialTypes, { prefix: '', type: 'API' }] })}>{t('general.addPrefix')}</Button>}
        />
        {d.materialTypes.length === 0 && <p className="text-sm text-fg-subtle">{t('general.noPrefixes')}</p>}
        <ul className="space-y-2">
          {d.materialTypes.map((m, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2">
              <Input aria-label={t('general.prefix')} className="w-32" placeholder="11" value={m.prefix} disabled={!canManage} onChange={(e) => set({ materialTypes: d.materialTypes.map((x, k) => (k === i ? { ...x, prefix: e.target.value } : x)) })} />
              <Select aria-label={t('general.materialType')} className="w-44" value={m.type} disabled={!canManage} onChange={(e) => set({ materialTypes: d.materialTypes.map((x, k) => (k === i ? { ...x, type: e.target.value as MaterialType } : x)) })}>
                {TYPES.map((x) => <option key={x} value={x}>{t(`general.types.${x}`)}</option>)}
              </Select>
              {canManage && (
                <IconButton size="sm" label={`${t('general.removePrefix')} ${m.prefix}`} onClick={() => set({ materialTypes: d.materialTypes.filter((_, k) => k !== i) })} className="hover:!text-danger"><Trash2 className="size-4" aria-hidden /></IconButton>
              )}
            </li>
          ))}
        </ul>
        {errors.materialTypes && <p role="alert" className="mt-2 text-xs font-medium text-danger-ink">{errors.materialTypes}</p>}
      </Card>
      <SaveBar canManage={canManage} dirty={dirty} valid={valid} saving={saving} onSave={() => void save({ ...company, ...d, name: d.name.trim(), shortName: d.shortName.trim(), materialTypes: d.materialTypes.map((m) => ({ ...m, prefix: m.prefix.trim() })) })} onDiscard={() => setD(initial)} />
    </div>
  );
}
