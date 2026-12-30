import { useTranslation } from 'react-i18next';
import { Card, CardHeader } from '@/components/ui';
import { PrintHeader } from '@/components/print';
import { resolveBrand } from '@/domain/color';
import type { Company } from '@/domain/schemas';
import { FormMetaEditor } from './FormMetaEditor';
import { SaveBar } from './SaveBar';
import { useDraft, useSettings } from './context';

export function FormsPage() {
  const { t } = useTranslation('settings');
  const { company, canManage, saving, save } = useSettings();
  const [forms, setForms, dirty] = useDraft<Company['forms']>(company.forms);
  const valid = forms.consignment.title.trim() !== '' && forms.performance.title.trim() !== '';
  const preview = { name: company.name, department: company.department, logoDataUrl: company.logoDataUrl, primaryColor: resolveBrand(company.primaryColor).color };
  return (
    <div className="space-y-5">
      <FormMetaEditor idPrefix="consignment" title={t('forms.consignment')} description={t('forms.consignmentHint')} value={forms.consignment} disabled={!canManage} onChange={(v) => setForms({ ...forms, consignment: v })} />
      <FormMetaEditor idPrefix="performance" title={t('forms.performance')} description={t('forms.performanceHint')} value={forms.performance} disabled={!canManage} onChange={(v) => setForms({ ...forms, performance: v })} />
      <Card>
        <CardHeader title={t('forms.preview')} description={t('forms.previewHint')} />
        <div className="space-y-4 overflow-x-auto rounded-lg border border-line bg-white p-3 text-black">
          <PrintHeader company={preview} form={forms.consignment} />
          <PrintHeader company={preview} form={forms.performance} />
        </div>
      </Card>
      {!valid && canManage && <p role="alert" className="text-[13px] font-medium text-danger-ink">{t('forms.titleRequired')}</p>}
      <SaveBar canManage={canManage} dirty={dirty} valid={valid} saving={saving} onSave={() => void save({ ...company, forms })} onDiscard={() => setForms(company.forms)} />
    </div>
  );
}
