import { useTranslation } from 'react-i18next';
import { useSaveSupplier, useSuppliers } from '@/data/hooks';
import { isStale } from '@/data/errors';
import { useCompanyId } from '@/app/auth';
import { useErrorMessage, useToast } from '@/components/ui';
import type { Supplier } from '@/domain/schemas';
import { SupplierForm } from './SupplierForm';
import { toSupplier, type SupplierFormValues } from './supplierRules';

/** Container: saves through the hooks; on 409 STALE_REVISION shows a toast (the hook refetches the company scope). */
export function SupplierEditor({ open, onClose, supplier, onSaved }: { open: boolean; onClose: () => void; supplier?: Supplier; onSaved?: (s: Supplier) => void }) {
  const { t } = useTranslation('suppliers');
  const companyId = useCompanyId();
  const toast = useToast();
  const message = useErrorMessage();
  const suppliers = useSuppliers(companyId);
  const save = useSaveSupplier(companyId);

  const submit = async (values: SupplierFormValues) => {
    const next = toSupplier(values, suppliers.data ?? [], supplier);
    try {
      await save.mutateAsync(next);
      toast.success(supplier ? t('toast.updated', { name: next.name }) : t('toast.created', { name: next.name }));
      onSaved?.(next);
      onClose();
    } catch (e) {
      if (isStale(e)) {
        toast.warning(t('toast.staleTitle'), t('toast.staleBody'));
        onClose();
      } else toast.error(t('toast.failed'), message(e));
    }
  };

  return <SupplierForm open={open} onClose={onClose} supplier={supplier} suppliers={suppliers.data ?? []} saving={save.isPending} onSubmit={submit} />;
}
