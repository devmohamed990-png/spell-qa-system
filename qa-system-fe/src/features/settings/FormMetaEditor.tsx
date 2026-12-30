import { useTranslation } from 'react-i18next';
import type { FormMeta } from '@/domain/schemas';
import { Card, CardHeader, Field, Input } from '@/components/ui';

export function FormMetaEditor({ title, description, value, onChange, disabled, idPrefix }: { title: string; description?: string; value: FormMeta; onChange: (v: FormMeta) => void; disabled?: boolean; idPrefix: string }) {
  const { t } = useTranslation('settings');
  const set = (patch: Partial<FormMeta>) => onChange({ ...value, ...patch });
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('forms.formTitle')} required className="sm:col-span-2">
          <Input data-testid={`${idPrefix}-title`} value={value.title} disabled={disabled} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field label={t('forms.code')}>
          <Input data-testid={`${idPrefix}-code`} value={value.code} disabled={disabled} onChange={(e) => set({ code: e.target.value })} />
        </Field>
        <Field label={t('forms.issueNo')}>
          <Input data-testid={`${idPrefix}-issueNo`} value={value.issueNo} disabled={disabled} onChange={(e) => set({ issueNo: e.target.value })} />
        </Field>
        <Field label={t('forms.issueDate')}>
          <Input type="date" data-testid={`${idPrefix}-issueDate`} value={value.issueDate} disabled={disabled} onChange={(e) => set({ issueDate: e.target.value })} />
        </Field>
      </div>
    </Card>
  );
}
