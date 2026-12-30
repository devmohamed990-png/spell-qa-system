import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button, Drawer, Field, Input } from '@/components/ui';
import type { Supplier } from '@/domain/schemas';
import { nameError, toFormValues, type SupplierFormValues } from './supplierRules';

export interface SupplierFormProps {
  open: boolean;
  onClose: () => void;
  /** the supplier being edited; omit to add a new one */
  supplier?: Supplier;
  /** all suppliers of the company (QA-17 uniqueness) */
  suppliers: Supplier[];
  saving?: boolean;
  onSubmit: (values: SupplierFormValues) => void | Promise<void>;
}

function FormBody({ supplier, suppliers, onSubmit, formId }: Pick<SupplierFormProps, 'supplier' | 'suppliers' | 'onSubmit'> & { formId: string }) {
  const { t } = useTranslation('suppliers');
  const { register, handleSubmit, formState: { errors } } = useForm<SupplierFormValues>({ defaultValues: toFormValues(supplier) });
  const nameMsg = errors.name?.message;
  return (
    <form id={formId} noValidate onSubmit={(e) => void handleSubmit((v) => onSubmit(v))(e)} className="space-y-4">
      <Field label={t('form.name')} required error={nameMsg}>
        <Input autoComplete="off" {...register('name', { validate: (v) => { const e = nameError(v, suppliers, supplier?.id); return e ? t(`form.nameError.${e}`) : true; } })} />
      </Field>
      <Field label={t('form.erpCode')} hint={t('form.erpCodeHint')}>
        <Input autoComplete="off" className="tabular" {...register('erpCode')} />
      </Field>
      <Field label={t('form.street')}>
        <Input autoComplete="off" {...register('street')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('form.city')}>
          <Input autoComplete="off" {...register('city')} />
        </Field>
        <Field label={t('form.country')}>
          <Input autoComplete="off" {...register('country')} />
        </Field>
      </div>
    </form>
  );
}

/** Add / edit supplier in a drawer (QA-17: unique name, case- and space-insensitive). */
export function SupplierForm({ open, onClose, supplier, suppliers, saving, onSubmit }: SupplierFormProps) {
  const { t } = useTranslation('suppliers');
  const formId = useId();
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={supplier ? t('form.editTitle') : t('form.addTitle')}
      description={supplier ? supplier.name : t('form.addHint')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('form.cancel')}</Button>
          <Button type="submit" form={formId} variant="primary" loading={saving}>{supplier ? t('form.save') : t('form.add')}</Button>
        </>
      }
    >
      <FormBody key={supplier?.id ?? 'new'} supplier={supplier} suppliers={suppliers} onSubmit={onSubmit} formId={formId} />
    </Drawer>
  );
}
